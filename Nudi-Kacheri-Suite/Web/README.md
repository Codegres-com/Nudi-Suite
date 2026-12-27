# Nudi Kacheri Web

A Kannada office editor that runs entirely in the browser: the suite's own ONLYOFFICE 10.0.0 editors
(`../sdkjs`, `../web-apps`), with ONLYOFFICE's converter compiled to WebAssembly in place of a server.

It opens, creates and saves these, with Kannada typing, Kannada menus and offline use:

| Kind | Opens | New files are |
| --- | --- | --- |
| Documents | `.docx` `.doc` `.odt` `.rtf` `.txt` | `.docx` |
| Spreadsheets | `.xlsx` `.xls` `.ods` `.csv` | `.xlsx` |
| Presentations | `.pptx` `.ppt` `.odp` | `.pptx` |
| PDFs and PDF forms | `.pdf` | `.pdf` |

A PDF opens for reading and comments. "Edit PDF" on its Home tab turns on the tools for text, pages and forms.

Not there yet: the ready-made slide designs. ONLYOFFICE's server generates them, so the Design tab of a
presentation only offers the design the file already has.

## Privacy

- There is no server part. Any static file host works.
- Documents are opened, converted and saved in the page. Edits are kept as drafts in the browser's
  IndexedDB until they are deleted on the start page or the site's data is cleared.
- A Content-Security-Policy lets pages talk only to the site itself, so the browser blocks any other
  connection. `npm run dev` and `npm run preview` send it; hosts that read `public/_headers` do too.
  **On any other host, set the headers from that file yourself.**

## Kannada

- **Typing:** phonetic (`kannaDa`) or Nudi/KGP (`kanfnw`), chosen with the button at the right end of
  the status bar, which also shows the keys. Alt+K switches between Kannada and English. Both live in
  `src/typing/engine.ts`. Search boxes, comments and the formula bar take Kannada too. In a cell that
  starts with `=`, only text in quotes does: `=LEN("ಕನ್ನಡ")`.
- **Menu language:** English unless Kannada is chosen with the switch on the start page or in the status
  bar. It does not change what the keyboard types. In the editor, switching stores the draft and loads
  the document again.
- **Menu texts:** `locale/kn.txt` holds `English = Kannada` lines. After changing it, run
  `npm run assets -- locale`. Text that is not listed stays in English.
- **Fonts:** Kannada text falls back to Noto Sans Kannada. The fonts in `fonts/` are added to those of
  `../core-fonts`. The `Nudi 01 e` kind have no Unicode Kannada; they only show old Nudi documents.

## Offline

The built site (not `npm run dev`) has a service worker, `public/sw.js`. It keeps the files that were
used, and all of them, about 209 MB, after the button on the start page (except the macro code editor and menus in
other languages). Browsers allow this only on `https://` and
on `localhost`/`127.0.0.1`. A new version is used once all tabs of the old one are closed.

## Build

Needs Node 22 or newer, the submodules checked out, and `../sdkjs` already built (`../sdkjs/deploy`).

```bash
npm install
npm run build:interface   # builds ../web-apps in a separate work folder
npm run assets            # collects the SDK, the interface and the fonts in public/editor
npm run dev               # http://127.0.0.1:5180
```

`build:interface` also joins each editor's hundreds of start-up modules into one `app.js`. Without that
they load one by one, which is slow, and the PDF editor fails. `-- --bundle-only` repeats just that step.

The first step writes tens of thousands of small files. On a slow disk, set `NUDI_BUILD_DIR` to a
folder on a faster one for both `build:interface` and `assets`.

Restart the dev server after running `assets` again: it lists those files only when it starts.

`npm run build` puts the finished site in `dist/`. `npm test` checks typing, the menu
dictionary and the font catalogue.

## Hosting

Upload everything in `dist/` to any static web host. There is nothing to install or run on the server.

- Put it at the **root** of a domain or subdomain, not in a subfolder: the paths start with `/`.
- Use `https://`, or offline use will not work. Opening `index.html` from disk does not work either.
- Send the headers in `_headers`. Hosts that ignore that file (GitHub Pages, plain nginx or Apache) need
  them in their own settings; without them the browser does not enforce "local only".
- No file is over 25 MB, the limit of Cloudflare Pages.
- Check the font licences in `NOTICE.md` first, and offer the source code: the AGPL requires it.

## Layout

| Path | What it is |
| --- | --- |
| `src/main.ts`, `src/save-ui.ts` | Start page and save messages |
| `src/editor.ts` | Opens the editor and answers its requests in the page |
| `src/engine/` | The in-page document server (see `NOTICE.md`) |
| `scripts/font-catalog.mjs` | Builds the font list; decides which font draws Kannada text |
| `src/i18n.ts` | Menu language, and the texts of the page itself |
| `src/typing/` | Kannada typing: the layouts, and the hook into the editor |
| `src/offline.ts`, `public/sw.js` | Offline use |
| `locale/kn.txt` | Kannada menu texts |
| `public/blank/` | The files that new ones start from |
| `scripts/blank-word.mjs`, `scripts/blank-slides.mjs` | Make the blank document and presentation Kannada |
| `scripts/x2t.mjs` | Runs the file converter in Node, for those two |
| `public/x2t/` | The file converter |

Licence: GNU AGPL v3. Third-party code is listed in `NOTICE.md`.
