#!/usr/bin/env bash
# Runs every release check on the current commit, then builds and stamps dist/ for publish.sh.
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

require_clean_tree() {
  if [[ -n "$(git status --porcelain)" ]]; then
    printf 'Commit or stash these changes first. A release must match its commit.\n' >&2
    git status --short >&2
    exit 1
  fi
}

require_clean_tree
if ! npm ls >/dev/null; then
  printf 'node_modules does not match package-lock.json. Run npm ci.\n' >&2
  exit 1
fi
npm run lint -- --max-warnings=0
npm run format:check
npm test
bash deploy/publish.test.sh
rm -rf dist
npm run build
require_clean_tree

release=$(git rev-parse HEAD)
printf '%s\n' "$release" >dist/release.txt
printf 'dist/ is ready to publish as %s\n' "$release"
