# Installing Amigurumi Designer

The app is a set of static files: HTML, JavaScript, CSS, pictures. There is no server program, no
database, no log-in and no user data on the server. Everything a user makes stays in their own
browser and in the files they save themselves.

Nobody needs a web server just to use the app on their own computer: the download zip of each
GitHub Release (`npm run build:local`) opens by double-clicking `index.html`. This guide is for
putting the app on a web server.

## 1. Build (on your own computer, not on the web server)

Needs Node.js 22 or newer with npm, and for the checks Google Chrome.

```sh
npm ci                  # exactly the package versions in package-lock.json
npm audit --omit=dev    # should say "found 0 vulnerabilities"
npm run check           # lint, format check, unit tests
npm run build           # writes dist/
npm run check:headers   # opens dist/ under the security headers below; must say "no CSP problems"
```

Before the first public build, fill in every `[[ … ]]` in `public/legal.html` (Impressum and
privacy notice, linked from ⋯ More → § Legal notice and privacy). `npm run check:headers` fails
while any is left. The build also writes `THIRD-PARTY-NOTICES.txt` with the licences of every
library in it; keep it next to `index.html`.

`npm audit` without `--omit=dev` reports problems in the developer tools (eslint). Those tools
never reach the server; only `dist/` does.

## 2. Publish

Upload **only the contents of `dist/`** (`index.html`, `legal.html`, `sw.js`,
`manifest.webmanifest`, `THIRD-PARTY-NOTICES.txt`, `assets/`, `icons/`). Never upload the source folder, `node_modules/`, `.env*` files or `.git`.

- **Give the app its own (sub)domain** if you can, e.g. `https://amigurumi.example.org/`. Browsers
  keep saved designs and the offline copy per domain: another app on the same domain could read or
  overwrite them, and a second copy of this app would share and mix them up. A sub-folder
  (`https://example.org/amigurumi/`) works too (all addresses are relative), but only if nothing else
  on that domain is untrusted.
- **HTTPS only.** Needed for offline use and "Add to Home Screen". Redirect `http://` to `https://`.
- **Never run `npm run dev` or `npm run preview` on the server.** They are developer tools: the dev
  server shows the source and, with `VITE_TRANSLATE=true`, accepts writes to the translation files.
  Normal builds contain neither (checked: no translating code in `dist/`).

### Security headers

Set these on every response of the app. `npm run check:headers` tests exactly this policy.

| Header                      | Value                                                                                                                                                                                                                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Content-Security-Policy`   | `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'` |
| `X-Content-Type-Options`    | `nosniff`                                                                                                                                                                                                                                                                                  |
| `Referrer-Policy`           | `no-referrer`                                                                                                                                                                                                                                                                              |
| `Permissions-Policy`        | `camera=(), microphone=(), geolocation=(), payment=(), usb=()`                                                                                                                                                                                                                             |
| `Strict-Transport-Security` | `max-age=31536000` (once HTTPS works for good)                                                                                                                                                                                                                                             |

`'unsafe-inline'` is only for styles (the app colours yarn dots with `style="…"`); scripts stay
`'self'` only, which is what keeps injected code from running.

### Caching

- `index.html` and `sw.js`: `Cache-Control: no-cache` (so updates are found).
- `assets/*`: file names contain a content hash: `Cache-Control: public, max-age=31536000, immutable`.
- `.webmanifest` as `application/manifest+json`.

### Example: nginx

`/etc/nginx/snippets/amigurumi-headers.conf`:

```nginx
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "no-referrer" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=()" always;
add_header Strict-Transport-Security "max-age=31536000" always;
```

The site:

```nginx
server {
  listen 443 ssl http2;
  server_name amigurumi.example.org;
  root /srv/amigurumi;          # the contents of dist/
  index index.html;
  include snippets/amigurumi-headers.conf;

  location ~ /\. { deny all; }  # no hidden files
  location ~ ^/(index\.html|sw\.js)?$ {
    add_header Cache-Control "no-cache" always;
    include snippets/amigurumi-headers.conf;
  }
  location /assets/ {
    add_header Cache-Control "public, max-age=31536000, immutable" always;
    include snippets/amigurumi-headers.conf;
  }
}
```

A `location` with its own `add_header` drops the server's ones, so the snippet is included there
again.

### Example: Apache (`.htaccess` in the uploaded folder, needs `mod_headers`)

Serving the app at the root of a site? Debian and Ubuntu map `/icons/` to Apache's own icons for
every site (`mods-available/alias.conf`), which hides the app's `icons/` folder. Add
`Alias /icons/ /path/to/the/app/icons/` to the site's `<VirtualHost>` (not possible in `.htaccess`).

```apache
Header always set Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'"
Header always set X-Content-Type-Options "nosniff"
Header always set Referrer-Policy "no-referrer"
Header always set Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
Header always set Strict-Transport-Security "max-age=31536000"
Options -Indexes
AddType application/manifest+json .webmanifest
<FilesMatch "^(index\.html|sw\.js)$">
  Header set Cache-Control "no-cache"
</FilesMatch>
<If "%{REQUEST_URI} =~ m#/assets/#">
  Header set Cache-Control "public, max-age=31536000, immutable"
</If>
```

## 3. Update

1. Build again (section 1, all checks).
2. Replace the files on the server with the new `dist/` contents and delete the old ones.
3. Every build has a new offline-copy version. Users get the new version on their next visit and
   use it from the visit after that. Their designs (in the browser and in their files) are kept.

### Release with the deploy script (optional)

For a server you reach with SSH as root, `npm run deploy` does build, checks, upload and the
check of the live site in one go. Copy `deploy.config.example.json` to `deploy.config.json` (kept
out of git) and fill in your server: the SSH host, the served folder, the folders for the
previous build and the upload, the record file (outside the served folder) and the public
address. `DEPLOY_CONFIG=<file>` uses another file.

```
node tools/deploy.mjs              # checks what the change needs, uploads, checks the live site
node tools/deploy.mjs --full       # checks everything, whatever changed
node tools/deploy.mjs --rollback   # only if needed: put the previous build back
```

`deploy.mjs` compares the sources with the record of the last release and prints the tier it runs
and why:

| Tier | When                                                                             | Checks before the upload                                                                                                    |
| ---- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| app  | only icons, other `public/` files, styles or texts changed                       | build, unit tests, the app opens without errors                                                                             |
| data | example designs (`src/core/starter*.js`) changed                                 | as app, plus the changed examples: opened in the browser, crochet check, fill check                                         |
| full | any other code changed, `--full`, or no record (first release, after a rollback) | build, unit tests, a dozen examples (also with closed panels), every example, crochet check and fill check on every example |

Every tier then runs the update check (a page of the live build is open while the new build takes
over; it must end on the new version, with every changed file in its new form), uploads, checks
the live site serves the new version, and writes the new record. Any failure stops the release.
The served folder then holds exactly the new build and nothing else (checked file by file); the
previous build is kept in its own folder, outside the served one, for `--rollback`.
`node tools/release-check.mjs` runs the browser checks alone (`--quick`, `--only a,b`, `--app-only`,
`--url <address>` for a deployed site).

## 4. Check after publishing

- Open the address: the start screen with the examples appears.
- Check the headers, e.g. `curl -sI https://amigurumi.example.org/ | grep -i -e content-security -e nosniff`,
  or a header checker such as securityheaders.com.
- Reload with the network off: the app still loads (offline copy).

## 5. Good to know

- **Shared design files are the main way in for an attacker.** A file someone sends can contain
  anything; the app checks every file it opens and shows all names only as text. The
  check `npm run smoke` opens a design made to attack and fails if anything in it becomes page code. The Content-Security-Policy is the second safety net.
- **Privacy:** the app sends nothing anywhere: no tracking, no cookies, no outside addresses. Only the
  web server's own access log sees visitors (IP address, time). In Germany a public website usually
  needs an Impressum and a privacy notice (Datenschutzerklärung) that mentions those logs; this is not
  legal advice.
- **Licence:** the app's own code is 0BSD (`LICENSE`): anyone may use it for anything, no credit
  needed. The libraries keep their own licences (`dist/THIRD-PARTY-NOTICES.txt`).
- **Updates of the libraries** (three.js, jsPDF, intl-messageformat): check `npm audit --omit=dev`
  before each publish; update only on purpose, with all checks.
