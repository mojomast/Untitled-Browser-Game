import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url);
const { chromium } = require('playwright');
const STEP_TIMEOUT_MS = 240_000; // sealed arenas run at game speed, which is slow under software rendering
const target = process.argv[2];

async function playthrough(url) {
  const pageErrors = [];
  const consoleErrors = [];
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
      args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
    });
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });

    const assertNoBrowserErrors = () => {
      if (pageErrors.length > 0 || consoleErrors.length > 0) throw new Error('Browser errors detected');
    };
    const readState = () => page.evaluate(() => window.__pkE2E.state());
    const visitArea = async (area, x, z) => {
      const entered = await page.evaluate(({ where, px, pz }) => window.__pkE2E.teleport(where, px, pz), { where: area, px: x, pz: z });
      assert.ok(entered, `teleport failed: ${area}`);
      await page.waitForFunction((id) => window.__pkE2E.state().area === id, area, { timeout: STEP_TIMEOUT_MS });
      return readState();
    };
    const waitForQuestAdvance = async (before, questId) => {
      const deadline = Date.now() + STEP_TIMEOUT_MS;
      let latest = await readState();
      while (Date.now() < deadline) {
        assertNoBrowserErrors();
        latest = await readState();
        if (latest.questIndex > before) return latest;
        if (latest.ended) break;
        if (latest.enemiesAlive > 0) await page.evaluate(() => window.__pkE2E.defeatAll());
        await page.waitForTimeout(100);
      }
      throw new Error(`Quest step did not advance: ${questId}; state=${JSON.stringify(latest)}`);
    };
    const collectGear = async (area, x, z, item, label) => {
      await visitArea(area, x, z);
      await page.waitForFunction((id) => window.__pkE2E.state().items.includes(id), item, { timeout: STEP_TIMEOUT_MS });
      const collected = await readState();
      assert.equal(collected.area, area);
      assert.ok(collected.items.includes(item), `${label} was not collected`);
      console.log(JSON.stringify({ type: 'pickup', area, item, label, state: collected }));
    };
    const runGaleWing = async () => {
      await visitArea('gale-aerie');
      await page.evaluate(() => window.__pkE2E.defeatAll());
      await page.waitForFunction(() => {
        const state = window.__pkE2E.state();
        return state.bossesDefeated.includes('Gale Harrier') && state.roomCleared;
      }, null, { timeout: STEP_TIMEOUT_MS });
      const aerie = await readState();
      assert.equal(aerie.area, 'gale-aerie');
      assert.equal(aerie.enemiesAlive, 0);
      assert.ok(aerie.bossesDefeated.includes('Gale Harrier'), 'Gale Harrier is not in bossesDefeated');
      console.log(JSON.stringify({ type: 'gale-boss', boss: 'Gale Harrier', state: aerie }));

      await collectGear('gale-loft', -6.4, 5.4, 'dash-strike', 'Gale Dash');
      const beforeCache = await readState();
      if (!beforeCache.verbs.includes('grapple')) {
        const granted = await page.evaluate(() => window.__pkE2E.grant('grapple'));
        assert.ok(granted, 'grapple grant failed');
      }
      await collectGear('saltglass-cache', -5.4, 4.8, 'charm-slot', 'Heart Locket');
    };

    const address = new URL(url);
    address.searchParams.set('e2e', '1');
    await page.goto(address.toString(), { waitUntil: 'domcontentloaded', timeout: STEP_TIMEOUT_MS });
    await page.evaluate(() => localStorage.clear());
    await page.waitForFunction(() => Boolean(window.__pkE2E), null, { timeout: STEP_TIMEOUT_MS });
    await page.evaluate(() => {
      window.__pkE2E.skipDialogue = true;
    });
    await page.locator('#play-btn').click();
    await page.waitForFunction(() => window.__pkE2E.state().mode !== 'title', null, { timeout: STEP_TIMEOUT_MS });
    const intro = page.locator('.pk-ends-screen[aria-label="Introduction"]');
    if (await intro.count()) {
      await page.keyboard.press('Escape');
      await intro.waitFor({ state: 'detached', timeout: STEP_TIMEOUT_MS });
    }

    let galeComplete = false;
    let questSteps = 0;
    while (true) {
      const current = await readState();
      assertNoBrowserErrors();
      if (current.ended || current.questId === null) break;
      if (current.questId === 'sovereign' && !galeComplete) {
        await runGaleWing();
        galeComplete = true;
      }
      const stepped = await readState();
      const before = stepped.questIndex;
      const questId = stepped.questId;
      const action = await page.evaluate(() => window.__pkE2E.autoStep());
      assert.equal(action.before, before);
      const after = await waitForQuestAdvance(before, questId);
      console.log(JSON.stringify({ type: 'quest', questId, before, after: after.questIndex, action, state: after }));
      questSteps += 1;
    }

    assert.ok(galeComplete, 'Gale wing did not run before the final boss');
    assert.ok(questSteps > 0, 'No quest steps ran');
    await page.waitForFunction(() => window.__pkE2E.state().ended, null, { timeout: STEP_TIMEOUT_MS });
    await page.locator('.pk-ends-screen[aria-label="Ending"]').waitFor({ state: 'visible', timeout: STEP_TIMEOUT_MS });
    await page.keyboard.press('Escape');
    await page.locator('.pk-ends-screen[aria-label="Credits"]').waitFor({ state: 'visible', timeout: STEP_TIMEOUT_MS });
    await page.keyboard.press('Escape');
    await page.locator('.pk-ends-results-screen').waitFor({ state: 'visible', timeout: STEP_TIMEOUT_MS });
    const ended = await readState();
    assert.equal(ended.ended, true, 'Ending/credits/results were not reached');
    assert.equal(ended.questId, null);
    assertNoBrowserErrors();
    console.log(JSON.stringify({ type: 'ending', ended: true, results: true, state: ended }));
  } catch (error) {
    console.error(JSON.stringify({
      type: 'failure',
      message: error instanceof Error ? error.message : String(error),
      pageErrors,
      consoleErrors,
    }));
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
  }
}

if (!target) {
  console.error('Usage: node scripts/e2e-playthrough.mjs <url>');
  process.exitCode = 1;
} else {
  await playthrough(target);
}
