#!/usr/bin/env bash
set -euo pipefail
umask 022

action=${1:-}
release=${2:-}
sha='^([a-f0-9]{40}|[a-f0-9]{64})$'
if ! { [[ "$action" == stage && $# == 3 && "$release" =~ $sha ]] ||
  [[ "$action" == switch && $# == 2 && "$release" =~ $sha ]] ||
  [[ "$action" == prune && $# == 2 && "$release" =~ ^[1-9][0-9]*$ ]]; }; then
  printf 'Usage: bash publish.sh stage <full-git-sha> <dist> | switch <full-git-sha> | prune <releases-to-keep>\n' >&2
  exit 2
fi

project=$(realpath -- "${LOCONVERT_PROJECT_DIR:-.}")
if [[ ! -f "$project/docker-compose.yml" ]]; then
  printf 'No docker-compose.yml in %s. Run this from the project directory or set LOCONVERT_PROJECT_DIR.\n' "$project" >&2
  exit 2
fi
site=$project/site
destination="$site/releases/$release"
mkdir -p -- "$site/releases" "$site/shared/assets"
# Arcane's project directory may set inherited permissions on new directories.
chmod a+rx -- "$site" "$site/releases" "$site/shared" "$site/shared/assets"
exec 9>"$site/.publish.lock"
flock 9
# Some mounts create copies that Apache cannot read. This also repairs the ones already published.
chmod -R a+rX -- "$site/shared"

temporary=
trap 'if [[ -n "$temporary" ]]; then rm -rf -- "$temporary"; fi' EXIT

if [[ "$action" == switch ]]; then
  test -s "$destination/index.html"
  temporary=$(mktemp -d "$site/.switch.XXXXXXXX")
  ln -s "releases/$release" "$temporary/current"
  mv -Tf -- "$temporary/current" "$site/current"
  exit
fi

if [[ "$action" == prune ]]; then
  current=$(readlink -- "$site/current" || true)
  # Staging sets a release's modification time, so this lists the newest first.
  mapfile -t releases < <(ls -1t -- "$site/releases")
  for name in "${releases[@]:$release}"; do
    if [[ "releases/$name" != "$current" ]]; then
      rm -rf -- "$site/releases/$name"
      printf 'Removed release %s\n' "$name"
    fi
  done
  for shared in "$site"/shared/assets/*; do
    if [[ -f "$shared" ]] && ! compgen -G "$site/releases/*/assets/${shared##*/}" >/dev/null; then
      rm -f -- "$shared"
    fi
  done
  exit
fi

artifact=$3
test -s "$artifact/index.html"
if [[ "$(cat -- "$artifact/release.txt" 2>/dev/null)" != "$release" ]]; then
  printf '%s was not built for %s. Run npm run release:check on that commit.\n' "$artifact" "$release" >&2
  exit 1
fi
if [[ -e "$destination" ]]; then
  diff -qr -- "$artifact" "$destination"
  exit
fi

temporary=$(mktemp -d "$site/releases/.stage.XXXXXXXX")
cp -R -- "$artifact/." "$temporary/"
chmod -R a+rX -- "$temporary"

hashed_assets=()
for file in "$temporary"/assets/*; do
  name=${file##*/}
  if [[ -f "$file" && "$name" =~ -[A-Za-z0-9_-]{8}\.[A-Za-z0-9]+$ ]]; then
    hashed_assets+=("$file")
    shared="$site/shared/assets/$name"
    if [[ -e "$shared" ]]; then
      cmp -- "$file" "$shared"
    fi
  fi
done

for file in "${hashed_assets[@]}"; do
  shared="$site/shared/assets/${file##*/}"
  if [[ ! -e "$shared" ]]; then
    # A copy, so editing a release by mistake cannot change what older tabs load.
    cp -- "$file" "$temporary/.shared"
    chmod a+r -- "$temporary/.shared"
    mv -T -- "$temporary/.shared" "$shared"
  fi
done

mv -T -- "$temporary" "$destination"
