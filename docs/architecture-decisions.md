# Architecture Decisions

This is the durable log for choices that shape the codebase and are expensive to reverse. Each entry uses a lightweight ADR format: context, decision, consequences, status and date. The dates record when the decision was written down; several entries are retrospective records of choices already in force.

Status values:

- **Accepted** — the current code and reviews are expected to follow it.
- **Proposed** — a choice still needs a decision; the entry records the options and criteria.
- **Superseded** — replaced by a later ADR; keep the history.
- **Deprecated** — no longer recommended, but not yet replaced.

| ADR | Status | Decision |
| --- | --- | --- |
| [ADR-001](#adr-001-keep-user-files-in-the-browser) | Accepted | Process user files only in the browser; no uploads or remote processing |
| [ADR-002](#adr-002-use-a-registry-driven-tool-catalog) | Accepted | One folder per tool, metadata and routes from the registry, shared code in `_<group>` modules |
| [ADR-003](#adr-003-keep-a-csp-allow-list-for-remote-code-and-models) | Accepted | Maintain an explicit CSP allow-list for remote code, WASM and model weights |
| [ADR-004](#adr-004-own-shared-code-by-scope) | Accepted | `src/lib` for cross-cutting code, media `_<group>` modules for domain code, no tool-to-tool imports |
| [ADR-005](#adr-005-lazy-load-heavy-engines-and-use-workers) | Accepted | Load heavy engines on demand and run blocking WASM work in workers |
| [ADR-006](#adr-006-ship-a-static-client-only-build) | Accepted | Produce a static Vite SPA with no application server runtime |
| [ADR-007](#adr-007-serve-the-production-build-as-static-files) | Accepted | Serve `dist/` from a static host with SPA fallback; no long-running preview in production |
| [ADR-008](#adr-008-use-tangled-ci) | Superseded | Run install, checks, tests and the production build in Tangled CI |
| [ADR-009](#adr-009-set-production-cache-headers) | Accepted | Cache hashed assets immutably and revalidate stable files and HTML |
| [ADR-010](#adr-010-use-github-actions-for-the-private-origin) | Superseded | Use GitHub Actions for the private repository |
| [ADR-011](#adr-011-validate-releases-locally) | Accepted | Run release checks locally |
| [ADR-012](#adr-012-load-oversized-engines-from-jsdelivr) | Accepted | Load the FFmpeg core and ONNX Runtime WASM from jsDelivr so every built file fits Cloudflare Pages |
| [ADR-013](#adr-013-send-security-headers-and-compress-on-apache) | Accepted | Send the same security headers from both hosts and compress text and WASM on Apache |

## ADR-001: Keep user files in the browser

- **Status:** Accepted
- **Date:** 2026-10-21

**Context.** These browser tools handle private documents, photos, audio, video and 3D models. A server-side conversion path would simplify some codecs and large-file handling, but it would turn every tool into a data-collection and retention problem. The product promise is local processing.

**Decision.** User file bytes and data derived from them never leave the browser. Decoding, encoding, transcoding, analysis, OCR and model inference run in the tab through JavaScript, WebAssembly, WebCodecs, WebGPU or workers. Static code, fonts, WASM binaries and model weights may be downloaded on demand from the CSP allow-list. There are no uploads, remote processing APIs, accounts, analytics or server-side fallback.

**Consequences.**

- Privacy is enforced by architecture, not by a policy promise alone.
- The browser's memory, CPU and codec support are the hard limits; large files need explicit limits and clear errors.
- Features that require a server, cross-device sync or server-side model inference are out of scope unless this ADR is superseded.
- The network boundary is verified in [the privacy report](privacy-verification.md) and summarized in [CONTEXT.md](../CONTEXT.md).

## ADR-002: Use a registry-driven tool catalog

- **Status:** Accepted
- **Date:** 2026-10-21

**Context.** The catalog contains many tools across file, video, image, PDF and 3D media. Hand-maintained routes and navigation would drift from the tool folders and make metadata inconsistent.

**Decision.** `src/tools/registry.ts` is the single source of truth for tool metadata, categories, routes and lazy component resolution. Each tool has one folder:

- File and video: `src/tools/<slug>/Tool.tsx`
- Image: `src/tools/image/<slug>/Tool.tsx`
- PDF: `src/tools/pdf/<slug>/Tool.tsx`
- 3D: `src/tools/3d/<slug>/Tool.tsx`

Code shared by a media group lives in `src/tools/<media>/_<group>/` (for example `image/_convert`, `pdf/_qpdf`, `3d/_mesh`). Tool components are resolved through `import.meta.glob` and `React.lazy`, so a route loads its tool chunk on demand. The registry contract and route shapes are documented in [CONTEXT.md](../CONTEXT.md).

**Consequences.**

- Adding a tool means adding a registry entry and exactly one matching `Tool.tsx`; ids and paths must be unique.
- The registry test validates file existence, unique ids and paths, tag shape, category/media consistency and required metadata.
- Tool folders stay independent and reviewable; shared behavior must be promoted to a `_<group>` module or `src/lib` instead of copied between tools.
- Changing the registry shape or route scheme affects navigation, search, handoff and every tool URL, so it needs its own ADR.

## ADR-003: Keep a CSP allow-list for remote code and models

- **Status:** Accepted
- **Date:** 2026-10-21

**Context.** The app needs to download model weights and some static assets, while the privacy rule forbids sending user data to remote services. The browser's Content Security Policy is one of the few enforcement points that applies to all code in the page.

**Decision.** The CSP in `index.html` is the network boundary. `default-src` is `'self'`. Scripts may use `'self'`, `'wasm-unsafe-eval'` and `blob:`; workers may use `'self'` and `blob:`; `object-src` is `'none'`. Remote `connect-src` origins are limited to:

- `https://huggingface.co`
- `https://*.huggingface.co`
- `https://*.hf.co`
- `https://cdn.jsdelivr.net`

`'self'`, `blob:` and `data:` are also present for local assets and workers. The production policy does not allow WebSocket connections because the application has no runtime WebSocket dependency. Adding a remote host, changing a directive, or introducing a new code or model source requires an update to this ADR, `index.html`, and the privacy verification.

**Consequences.**

- A new model or library CDN can fail at runtime until it is explicitly allow-listed.
- Self-hosting a WASM or model asset is preferred when it does not create a maintenance burden.
- Allow-listing a host permits connections to it; it does not make uploading user data acceptable. The privacy rule still applies.

## ADR-004: Own shared code by scope

- **Status:** Accepted
- **Date:** 2026-10-21

**Context.** Many tools need the same decoding, encoding, PDF, archive and media primitives. Copying that code creates inconsistent fixes, while a single catch-all utility layer would make ownership unclear.

**Decision.** Shared code is owned at two levels:

- `src/lib` holds cross-cutting primitives and hooks used by unrelated media types: formatting, downloads, ZIP, image helpers, FFmpeg, PDF.js, JXL, object URLs and job state.
- `src/tools/<media>/_<group>` holds code shared by a media family or a related set of tools: for example `image/_convert`, `pdf/_pages`, `pdf/_qpdf`, `pdf/_render`, `3d/_mesh`, `3d/_cad` and `3d/_ui`.
- `src/components` holds shared UI, and `src/design` holds tokens and global styles.

Tools may import shared modules. Shared modules must not import a tool folder, and a tool must not import another tool's folder. If two tools need the same behavior, promote it to the appropriate shared scope.

**Consequences.**

- A shared-module change has a wider verification surface than a tool-local change.
- Tool-specific layout and behavior stay in the tool folder; only reusable behavior moves up.
- Circular dependencies and accidental coupling are avoided by keeping the dependency direction one-way.
- Shared UI and design tokens are covered by the design-system guide.

## ADR-005: Lazy-load heavy engines and use workers

- **Status:** Accepted
- **Date:** 2026-10-21

**Context.** The app uses large clients and WASM engines: HEIC and AVIF codecs, FFmpeg, PDF.js and QPDF, ExcelJS, Three.js, OpenCASCADE, Tesseract and Transformers.js. Loading them on every route would make the first visit needlessly large and could block the UI.

**Decision.** Route components are lazy. Heavy engines are dynamically imported at the point of use. Blocking or memory-heavy WASM work runs in a dedicated worker where the engine supports it; examples include the JXL worker, QPDF worker, mesh worker, CAD worker and the FFmpeg runtime. The 3D viewer's Three.js entry is loaded only after a model is opened. Eager imports of heavy engines need a measured reason and a first-load assertion.

**Consequences.**

- First load stays small; the performance audit contains assertions that specific heavy chunks are absent before a file is chosen.
- Each worker boundary adds startup and memory cost, but keeps the main thread responsive.
- Lazy-loaded engines must expose progress and failure states instead of assuming an instant import.
- Changing the lazy-loading policy is an architecture change and should update [the performance audit](performance-verification.md).

## ADR-006: Ship a static client-only build

- **Status:** Accepted
- **Date:** 2026-10-21

**Context.** The privacy rule and the absence of a backend mean the application has no server-side runtime responsibilities. Vite already produces a static bundle.

**Decision.** `npm run build` emits static files in `dist/`. The production runtime is a client-side React SPA with client-side routing. There is no application server, API, database, server-side rendering or server-side conversion. A static host must serve the files and fall back to `index.html` for client-side routes.

**Consequences.**

- Deployments can be copied as a static directory; server secrets and server-side data stores are not part of the architecture.
- `vite preview` is a local verification server, not the production architecture.
- Browser support, memory limits and first-load size are product constraints.
- Hosting is static (ADR-007). ADR-009 specifies the production cache headers, and ADR-010 describes the hosted checks.

## ADR-007: Serve the production build as static files

- **Status:** Accepted
- **Date:** 2026-10-21

**Context.** `npm run build` already produces a self-contained `dist/` directory. The project needed to choose between serving those files statically and keeping a long-running `vite preview` process. The current development service maps `:5443` to the Vite dev server on `127.0.0.1:5300`; that is a development setup, not a production shape.

**Decision.** The production build is served as static files from `dist/` by a static host. The host must support an SPA fallback that serves `index.html` for client-side routes. A long-running Vite dev or preview server is not part of the production runtime.

**Production deployment, 2026-11-25.** One Arcane container serves the static build directly over HTTP on port 3052. A request to `/video/trim` returned the release HTML. Missing JavaScript, font and WASM URLs returned HTTP 404. [LAN site](http://192.168.0.199:3052) · [Deployment guide](deployment.md)

**Consequences.**

- Production has no Node process to supervise and no application server to patch.
- Deep links such as `/video/trim` must return `index.html` from the host, not a host-level 404.
- Publishing a release means replacing the contents of the served `dist/` directory; keep the previous artifact for rollback.
- Static hosts must implement the cache behavior in ADR-009.
- A CDN can be placed in front of the static build later. That evaluation is tracked in the backlog and must preserve the browser-only privacy boundary and the CSP allow-list.

## ADR-008: Use Tangled CI

- **Status:** Superseded by [ADR-010](#adr-010-use-github-actions-for-the-private-origin)
- **Date:** 2026-10-21

**Context.** `package.json` exposes the checks needed for a build gate: `lint`, `format:check`, `test` and `build` (which runs `tsc -b` before Vite). The repository currently has a GitHub origin and no hosted CI. Tangled CI, built on spindle pipelines, is the chosen provider.

**Decision.** Tangled CI is the automated gate for pushes and pull requests to `main`. The pipeline will live in `.tangled/workflows/` and run on the hosted spindle. The minimum gate is:

- `npm ci`
- `npm run lint`
- `npm run format:check`
- `npm test`
- `npm run build`

A Tangled remote or mirror must receive the same commits as the GitHub origin; Tangled CI triggers from the repository hosted on its knot. Browser and Playwright checks remain a manual verification step until a Tangled runner is shown to support the required browsers and memory.

**Consequences.**

- CI needs Node and enough memory for the TypeScript build and Vite bundle; the Nixery engine can provide Node from nixpkgs.
- Pushing only to GitHub will not trigger Tangled CI. Both destinations must be updated, or a mirror must be configured.
- No repository secrets are required for the checks above.
- A failing check blocks a release; the pipeline configuration and mirror setup are tracked in the CI build task.
- Pull-request checks can be added with the same workflow once the Tangled remote is active.

## ADR-009: Set production cache headers

- **Status:** Accepted
- **Date:** Proposed 2026-10-21, accepted 2026-11-25

**Context.** Vite emits content-hashed files under `assets/`. The preview server sends `Cache-Control: no-cache` for everything, so repeat visits still make conditional requests. The performance audit recommends immutable caching for hashed assets and no-cache for the HTML entry point. [Performance audit](performance-verification.md)

**Decision.** Content-hashed build assets use `Cache-Control: public, max-age=31536000, immutable`. HTML, the SPA fallback and stable URLs such as `/theme-init.js` use `Cache-Control: no-cache`. Missing files return 404 and `no-store`.

**Consequences.** Keep hashed assets available across releases so open tabs can still fetch the lazy chunks for their original release after a switch or rollback. Verify the headers at the Arcane HTTP endpoint. [Deployment guide](deployment.md)

## ADR-010: Use GitHub Actions for the private origin

- **Status:** Superseded by [ADR-011](#adr-011-validate-releases-locally)
- **Date:** 2026-11-25

**Decision.** The repository stayed on private GitHub and adopted GitHub Actions as its sole CI provider. The workflow targeted pushes and pull requests to `main`, granted read-only repository access, and used Node 24 to install locked dependencies, lint, check formatting, run unit tests and build the static site.

**Verification.** GitHub account billing blocked run 45695857625 for commit `5640701` before any workflow steps ran. The repository had no runners at the time. The release review records passing local checks. [Release review](release-review.md)

## ADR-011: Validate releases locally

- **Status:** Accepted
- **Date:** 2026-11-26

**Decision.** The repository removed its sole GitHub Actions workflow. Before publishing, run the local release checks for the commit being published. [Local validation commands](../README.md#development)

**Update, 2026-12-26.** `npm run release:check` runs these checks on a clean tree and stamps `dist/` with the commit. `deploy/publish.sh stage` refuses a build whose stamp does not match.

## ADR-012: Load oversized engines from jsDelivr

- **Status:** Accepted
- **Date:** 2026-12-09

**Context.** Cloudflare Pages rejects files larger than 25 MiB. The build emitted `ffmpeg-core.wasm` (30.7 MiB) and `ort-wasm-simd-threaded.asyncify.wasm` (25.6 MiB).

**Decision.** [src/lib/ffmpeg.ts](../src/lib/ffmpeg.ts) fetches `@ffmpeg/core` from `cdn.jsdelivr.net`, pinned to the installed version, and loads it through blob URLs. Transformers.js already loads ONNX Runtime from jsDelivr at the matching `onnxruntime-web` version, so the build omits the unused bundled copy. `cdn.jsdelivr.net` was already in `connect-src`; the CSP is unchanged.

**Consequences.** FFmpeg-backed and AI tools need network access to jsDelivr on first use, then rely on the browser cache. A unit test keeps the pinned FFmpeg core version equal to the installed package. When upgrading `@ffmpeg/core`, update `FFMPEG_CORE_VERSION`.

## ADR-013: Send security headers and compress on Apache

- **Status:** Accepted
- **Date:** 2026-12-26

**Context.** The CSP was only a meta tag, which cannot set `frame-ancestors`. Neither host sent other security headers, and Apache served every file uncompressed. On Cloudflare Pages a missing hashed asset returned the app HTML and was cached for a year.

**Decision.** Both hosts send `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, a `Permissions-Policy` that allows only the camera on this origin, and `Content-Security-Policy: frame-ancestors 'self'`. The full policy stays in [index.html](../index.html), which adds `base-uri 'none'` and `form-action 'none'`. Its remote hosts are unchanged. Apache compresses text and WASM with Brotli, or gzip as a fallback, and hides its version. Pages serves an uncached 404 for missing assets.

**Consequences.** Change the headers in both [deploy/httpd.conf](../deploy/httpd.conf) and [public/_headers](../public/_headers). A tool that needs the microphone or location must update the permissions policy. Compression costs Apache some CPU on each request.

## When to record a decision

Add a new ADR, or supersede an existing one, before merging a change that:

- changes what data can leave the browser, the CSP allow-list, or the trust boundary around a dependency;
- changes the registry shape, route scheme, tool folder layout or shared-library ownership;
- changes the build, deployment or runtime model, including cache behavior;
- changes the lazy-loading or worker policy for a heavy engine;
- adds a durable technology choice that future contributors must follow.

Small local implementation choices belong in code comments or the relevant verification document. Accepted ADRs should be superseded rather than rewritten when a decision changes, so the history remains readable.
