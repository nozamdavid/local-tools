# Static deployment

Arcane runs one Compose project, `loconvert`, from `/mnt/appdata/apps/arcane/projects/loconvert`. Apache serves the prebuilt Vite `dist/` at `http://192.168.0.199:3052`. The Compose mounts use the Docker host’s absolute project path so Arcane can recreate the service from inside its own container. Set `LOCONVERT_PROJECT_DIR` when installing elsewhere.

The direct LAN endpoint uses plain HTTP. Use the localhost SSH forward below or an HTTPS reverse proxy on an untrusted network. User files remain in the browser, while optional AI and OCR tools download public model assets from their allow-listed origins.

## Install the project files

On the Arcane host, set `repo` to the absolute path of the repository checkout. Run these commands as an operator with write access to the project directory. The publish script uses Bash, GNU coreutils, and `flock`.

```bash
repo=/path/to/loconvert
project=/mnt/appdata/apps/arcane/projects/loconvert

mkdir -p "$project"
cd "$project"
install -m 0644 "$repo/deploy/docker-compose.yml" "$repo/deploy/httpd.conf" "$project/"
```

## Stage and publish

On the build machine, commit your work and run `npm run release:check`. It needs a clean working tree, and the same Bash, GNU coreutils and `flock` as the publish script, because it runs `deploy/publish.test.sh`. It runs every check, builds `dist/` and writes the commit to `dist/release.txt`. Then copy `dist/` to the Arcane host.

Run from the project directory, or set `LOCONVERT_PROJECT_DIR` to it. Set `artifact` to the transferred `dist/` directory and `release` to the full Git commit SHA of that artifact.

```bash
artifact=/path/to/dist
release=FULL_GIT_COMMIT_SHA

bash "$repo/deploy/publish.sh" stage "$release" "$artifact"
```

Staging refuses an artifact that was not built for that SHA, then copies it to `./site/releases/<git sha>`. Staging the same SHA again checks that the artifact matches the recorded release. Vite outputs with eight-character content hashes are retained in `./site/shared/assets` so tabs opened before a deploy can still load their chunks. An existing hash filename must match byte for byte. Apache runs as user 65534, so every publish command makes the shared assets readable by all users, including any left unreadable by an earlier run. Keep release directories for rollback and retain shared hashes for as long as tabs might still request them.

Record the current target before switching an existing site. Switch only after staging succeeds.

```bash
readlink ./site/current  # On an existing site, record releases/<git sha>.
bash "$repo/deploy/publish.sh" switch "$release"
```

The switch atomically replaces `./site/current` with a relative symlink to `releases/<git sha>`. After the first switch, start the app in Arcane or run this command from the same project directory. Later release switches take effect without restarting Apache.

```bash
docker compose -p loconvert up -d
```

## Roll back

Use the SHA from the previously recorded symlink target.

```bash
bash "$repo/deploy/publish.sh" switch "$previous_release"
```

A release staged before December 26, 2026 still switches normally. Only staging checks the stamp.

## Remove old releases

Keep the newest releases and delete the rest. This also deletes shared assets that no remaining release uses, so tabs opened on a deleted release may need a reload. The current release is always kept.

```bash
bash "$repo/deploy/publish.sh" prune 5
```

## Verify HTTP responses

Check that `/video/trim` serves the release HTML with HTTP 200 and `Cache-Control: no-cache`. Check that `/theme-init.js` returns 200 with `no-cache`, a Vite hashed asset returns 200 with `public, max-age=31536000, immutable`, and `/assets/missing.js` and `/missing.js` return 404. Every response carries the security headers from [ADR-013](architecture-decisions.md#adr-013-send-security-headers-and-compress-on-apache), and text and WASM are compressed when the browser accepts it. From a tab opened before publishing, open a tool it has yet to load to check that retained chunks still work.

## Use camera and secure browser APIs

Browsers treat the LAN HTTP address as an insecure context, so features that require a secure context, such as camera access through `getUserMedia()`, are unavailable there. From your workstation, forward a localhost port through SSH to the Arcane host using your SSH account.

```bash
ssh -N -L 127.0.0.1:3052:192.168.0.199:3052 your-user@192.168.0.199
```

Keep the SSH session open and visit `http://localhost:3052`. Browsers treat localhost as a secure context and can prompt for camera or image clipboard access there. On the direct LAN HTTP address, **Copy** opens the finished image so you can right-click or press and hold it and choose **Copy Image**.

## Cloudflare Pages

The same `dist/` deploys to Cloudflare Pages. `public/_headers` sets the cache headers from ADR-009 and the security headers from ADR-013. Pages serves `index.html` for client-side routes. `public/assets/404.html` makes a missing asset return an uncached 404 instead of that page. A root `404.html` would break the routes, so a missing file outside `/assets/`, such as `/missing.js`, still returns the app with `no-cache`. Disable Web Analytics, Rocket Loader and email obfuscation for the project, because the CSP blocks injected scripts and the app has no analytics.

```bash
npm run release:check
npx wrangler pages deploy dist --project-name local-tools --branch main
```

Unlike the Apache release layout, each Pages deployment serves only its own hashed assets, so a tab opened before a deploy may fail to load a tool it has not opened yet until it reloads.
