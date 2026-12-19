# Developing Amigurumi Designer

Needs Node.js 22 or newer with npm. The browser checks need Google Chrome (or Chromium); set
`CHROME=<path>` if it isn't in a usual place.

## Commands

```sh
npm ci                   # exactly the versions in package-lock.json
npm run dev              # http://localhost:5173 ; add -- --host for a tablet or phone on the same Wi-Fi
npm run check            # lint, format check, unit tests (about 450, about 90 s)
npm run build            # the app in dist/
npm run build:local      # the download build in dist-local/: opens from disk, no server
npm run check:headers    # dist/ under the security headers of INSTALL.md
npm run smoke            # headless Chrome: the features at three sizes and in German, then every example
npm run release-check    # headless Chrome on dist/: opens every example (--quick: a dozen, --app-only: none)
npm run icons            # re-renders the PNG icons from public/icons/icon.svg
npm run eyes             # re-works out where the examples' eyes sit (src/core/starter-eyes.js)
npm run deploy           # gated release to your server (deploy.config.json), see INSTALL.md
```

`node tools/demo-check.mjs features` runs the feature checks only. To check a built copy instead
of the dev server, give its address: `APP_URL=file:///<path>/dist-local/index.html node
tools/demo-check.mjs`. Checks write pictures and logs
to `tmp/` (ignored by git). Copy `.env.example` to `.env.local` to turn on the translating setup
for `npm run dev` (never for builds people use).

## Layout

```
index.html            the page; every text comes from src/ui/strings.js
src/core/             pattern logic, project data and file format: pure, no DOM
src/core/mesh/        the surface mesh and its rounds
src/core/starter*.js  the example designs
src/ui/               the interface (panels, dialogs, 3D scene in src/ui/scene/, PDF designer)
src/ui/locales/       translations (de.json); src/ui/i18n/ the translating code
src/ui/pattern-worker.js  makes patterns in a background worker
src/sw.js             the service worker (offline copy), filled in by the build
public/               icons, manifest, legal.html (fill in its [[ … ]] before publishing)
test/                 unit tests (node --test), by area: core, ui, tools
docs/                 the README picture
.github/workflows/    CI (checks and both builds); on a tag v*, the download zip on the Release
tools/                build plugins (vite-plugin-*), browser checks, crochet and fill checks, deploy
```

## Releases

Push a tag such as `v1.0.0`. The Release workflow runs the checks, makes the download build and
attaches `amigurumi-designer-v1.0.0.zip` to the GitHub Release of that tag. The web build is
deployed separately (`npm run deploy`, see INSTALL.md).

## Rules of the code

- The project data is the single source of truth; everything else is derived from it.
- Pattern logic in `src/core/` stays pure, and every change to its behaviour comes with a test.
- Anything loaded from files or storage is untrusted and validated.
- Pattern output uses US crochet terms and the usual wording (`Rnd 3: (sc, inc) x6 (18)`).
- Mobile first.
