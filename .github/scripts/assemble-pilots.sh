#!/usr/bin/env bash
# Publish main's dist/ at the site root, and every remote pilot/* branch under /pilots/<slug>/.
# A pilot that fails to install or build is skipped. This script exits 0 unless main's dist is missing.
set -u

root="$(pwd)"
site="$root/site"
list="$(mktemp)"
trap 'rm -f "$list"' EXIT

if [[ ! -f "$root/dist/index.html" ]]; then
  echo "dist/index.html is missing. Run npm run build for main before assembling." >&2
  exit 1
fi

if [[ -z "${PAGES_BASE_PATH+x}" ]]; then
  repo_name="${GITHUB_REPOSITORY:-usr-frank/Untitled-Browser-Game}"
  repo_name="${repo_name#*/}"
  if [[ "$repo_name" == *.github.io ]]; then
    base_path=""
  else
    base_path="/${repo_name}"
  fi
else
  base_path="${PAGES_BASE_PATH}"
fi
base_path="${base_path%/}"

rm -rf "$site"
mkdir -p "$site/pilots"
cp -a "$root/dist/." "$site/"
mkdir -p "$site/pilots"

if ! git fetch --no-tags origin '+refs/heads/pilot/*:refs/remotes/origin/pilot/*'; then
  echo "::warning::Could not fetch pilot/* branches. Publishing the main build only."
fi

html_escape() {
  local s="$1"
  s="${s//&/&amp;}"
  s="${s//</&lt;}"
  s="${s//>/&gt;}"
  s="${s//\"/&quot;}"
  printf '%s' "$s"
}

pilot_title() {
  local src="$1"
  local slug="$2"
  local doc="$src/docs/pilots/${slug}.md"
  local line=""
  if [[ -f "$doc" ]]; then
    line="$(grep -m1 -E '^# ' "$doc" || true)"
    line="${line#\# }"
  fi
  # Trim surrounding whitespace.
  line="${line#"${line%%[![:space:]]*}"}"
  line="${line%"${line##*[![:space:]]}"}"
  if [[ -z "$line" ]]; then
    line="$slug"
  fi
  printf '%s' "$line"
}

while IFS= read -r ref; do
  [[ -z "$ref" ]] && continue
  slug="${ref#origin/pilot/}"
  if [[ ! "$slug" =~ ^[A-Za-z0-9._-]+$ ]]; then
    echo "::warning::Skipping pilot/${slug}: the name after pilot/ must be a single path segment (letters, numbers, dot, underscore, hyphen)."
    continue
  fi

  src="/tmp/pages-pilots/${slug}"
  rm -rf "$src"
  git worktree remove --force "$src" >/dev/null 2>&1 || true
  if ! git worktree add --detach "$src" "$ref"; then
    echo "::warning::Skipping pilot/${slug}: checkout of ${ref} failed."
    continue
  fi

  vite_base="${base_path}/pilots/${slug}/"
  echo "Building pilot/${slug} with base ${vite_base}"
  built=0
  if (
    cd "$src"
    if [[ -f package-lock.json ]]; then
      npm ci
    elif [[ -f package.json ]]; then
      npm install
    else
      echo "pilot/${slug} has no package.json" >&2
      exit 1
    fi
    npm run build -- --base "$vite_base"
  ); then
    built=1
  fi

  if [[ "$built" -eq 1 && -f "$src/dist/index.html" ]]; then
    mkdir -p "$site/pilots/$slug"
    cp -a "$src/dist/." "$site/pilots/$slug/"
    title="$(pilot_title "$src" "$slug")"
    printf '%s\t%s\n' "$slug" "$title" >> "$list"
    echo "Published pilot/${slug}"
  else
    echo "::warning::Skipping pilot/${slug}: install or build failed."
  fi

  git worktree remove --force "$src" >/dev/null 2>&1 || rm -rf "$src"
done < <(git for-each-ref --format='%(refname:short)' 'refs/remotes/origin/pilot/*' | sort)

{
  echo '<!doctype html>'
  echo '<html lang="en">'
  echo '<head>'
  echo '<meta charset="utf-8">'
  echo '<meta name="viewport" content="width=device-width, initial-scale=1">'
  echo '<title>Pilots</title>'
  echo '<style>'
  echo '  body { margin: 48px auto; max-width: 38rem; padding: 0 20px; color: #241f1a; background: #f4efe6; font: 18px/1.5 Georgia, "Iowan Old Style", serif; }'
  echo '  a { color: inherit; }'
  echo '  li { margin: 0.85rem 0; }'
  echo '  code { font: 0.85em ui-monospace, SFMono-Regular, monospace; }'
  echo '  .slug { display: block; margin-top: 0.15rem; font: 13px/1.3 ui-monospace, SFMono-Regular, monospace; color: #6b645b; }'
  echo '</style>'
  echo '</head>'
  echo '<body>'
  echo '<h1>Pilots</h1>'
  echo '<p>Each link is a <code>pilot/*</code> branch, built on its own. The game from <code>main</code> stays at the <a href="../">site root</a>.</p>'
  if [[ -s "$list" ]]; then
    echo '<ul>'
    while IFS=$'\t' read -r slug title; do
      [[ -z "$slug" ]] && continue
      echo "<li><a href=\"./${slug}/\">$(html_escape "$title")</a><span class=\"slug\">/pilots/${slug}/</span></li>"
    done < "$list"
    echo '</ul>'
  else
    echo '<p>No pilot built on this deploy.</p>'
  fi
  echo '</body>'
  echo '</html>'
} > "$site/pilots/index.html"

count=0
if [[ -s "$list" ]]; then
  count="$(wc -l < "$list" | tr -d ' ')"
fi
echo "Assembled site/ with ${count} pilot(s). Main's build is at the root."
exit 0
