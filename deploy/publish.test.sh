#!/usr/bin/env bash
# Checks that Apache, which runs as another user, can read everything publish.sh writes.
# It works in a temporary directory, with a cp that drops access for others as some mounts do.
set -euo pipefail
umask 022

script=$(realpath -- "$(dirname -- "${BASH_SOURCE[0]}")/publish.sh")
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
site=$work/project/site

mkdir -- "$work/bin" "$work/project"
touch "$work/project/docker-compose.yml"
printf '#!/usr/bin/env bash\n%q "$@" && chmod -R o-rwx -- "${@: -1}"\n' "$(command -v cp)" >"$work/bin/cp"
chmod +x "$work/bin/cp"

publish() {
  PATH="$work/bin:$PATH" LOCONVERT_PROJECT_DIR="$work/project" bash "$script" "$@"
}

build() {
  mkdir -p -- "$work/$1/assets"
  printf '%s\n' "$1" >"$work/$1/release.txt"
  printf 'page %s\n' "$1" >"$work/$1/index.html"
  printf 'own\n' >"$work/$1/assets/index-$2.js"
  printf 'common\n' >"$work/$1/assets/vendor-Cc3dEe4f.css"
  printf 'missing\n' >"$work/$1/assets/404.html"
}

fail() {
  printf 'publish.test.sh: %s\n' "$1" >&2
  exit 1
}

assert_readable() {
  local hidden
  hidden=$(find "$site" ! -name .publish.lock \( -type f ! -perm -o=r -o -type d ! -perm -o=rx \) -print)
  [[ -z "$hidden" ]] || fail "after $1, others cannot read: $hidden"
}

first=$(printf 'a%.0s' {1..40})
second=$(printf 'b%.0s' {1..40})
build "$first" Aa1bBb2c
build "$second" Dd4eEe5f

publish stage "$first" "$work/$first"
assert_readable 'the first stage'
publish switch "$first"

chmod o-r -- "$site"/shared/assets/*
publish stage "$first" "$work/$first"
assert_readable 'staging the same release again'

publish stage "$second" "$work/$second"
assert_readable 'the second stage'

chmod o-r -- "$site"/shared/assets/*
publish switch "$second"
assert_readable 'a switch'
[[ "$(readlink -- "$site/current")" == "releases/$second" ]] || fail 'switch did not move current'

publish switch "$first"
publish prune 1
[[ -d "$site/releases/$first" && -d "$site/releases/$second" ]] || fail 'prune removed a release it must keep'

publish switch "$second"
publish prune 1
assert_readable 'prune'
[[ ! -e "$site/releases/$first" && ! -e "$site/shared/assets/index-Aa1bBb2c.js" ]] || fail 'prune kept old files'
[[ -f "$site/shared/assets/index-Dd4eEe5f.js" && -f "$site/shared/assets/vendor-Cc3dEe4f.css" ]] ||
  fail 'prune removed shared assets still in use'

printf 'publish.sh keeps published files readable.\n'
