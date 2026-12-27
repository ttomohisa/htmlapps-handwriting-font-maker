# Handwriting Font Maker

[![GitHub Pages](https://github.com/ttomohisa/htmlapps-handwriting-font-maker/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/ttomohisa/htmlapps-handwriting-font-maker/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Single HTML](https://img.shields.io/badge/distribution-single%20HTML-16624F)](https://ttomohisa.github.io/htmlapps-handwriting-font-maker/)

[日本語版 README](README.ja.md)

Draw the characters you need with a mouse, finger, or pen and save them as a TrueType font. Your strokes stay on this device. No account or upload is needed.

## Demo

### [Open on GitHub Pages](https://ttomohisa.github.io/htmlapps-handwriting-font-maker/)

[![Handwriting Font Maker screenshot](assets/screenshot-en.png)](https://ttomohisa.github.io/htmlapps-handwriting-font-maker/)

## Features

- Choose Japanese kana, Latin letters, digits, symbols, or the unique characters in your own text.
- Draw with an optional guide and adjustable pen width. Undo or redo a stroke, and undo Clear.
- Find unfinished or flagged characters. The writing screen shows your progress and previews the actual TTF at 12, 16, 24 and 48 px.
- Keep editing through local autosave or a portable `.handfont.json` backup. Removing a character from the selection keeps its drawing for later.
- Name and download a TTF generated directly from your pen coordinates. No tracing, external fonts, or runtime downloads.

## Usage

1. Enter a font name.
2. Select character sets, or paste text into the custom-character field.
3. Press **Start writing**.
4. Draw the current character while using the faint guide character if helpful. The guide can be turned on or off.
5. Move through characters with Previous / Next or the character list. Use **All / Unfinished / Review** to focus the list without changing the project's characters or their order. Desktop and mobile share the same filter; it is not saved in project files or autosave. The progress bar still counts the whole project.
6. Check the real generated font in the preview (on mobile, open **Font check** below the drawing area). Each row is marked **OK**, **Reference** (12px only), or **Review** after the generated TTF is analyzed. A 12px-only detail loss does not count as a project warning.
7. At the last character, the main action returns to unfinished work if any remains; otherwise it becomes **Review & save**. Confirm the filename and press **Save TTF**.

Before saving, paste the text you plan to use into **Try a sentence**. The preview still shows fallback characters, but the coverage check lists what the current TTF actually lacks. Select an item under **Selected, not yet included** to open its drawing area. For **Not selected**, add the character through **Choose characters**, then draw it; **Unsupported** characters cannot be drawn or added here. The check counts each character once, ignores line breaks and tabs, and shows up to 12 examples per category with a count for the rest. Regular spaces are included automatically. The sample is not written to project files or autosave.

![Review and save, with the sample showing B as missing](assets/screenshot-review-en.png)

Use **Save editable project** in the writing screen whenever you want a portable backup. On mobile, open **Project backup** below the drawing area to find the button and filename field. Edit the backup filename beside the button; it shares the basename used for TTF output and adds `.handfont.json`. Saving does not wait for a TTF preview. Backups and autosave retain drawings for characters removed from the current selection, so reselecting them restores your work. TTF output includes only the current selection. Load the backup from the character-selection screen to resume, including on another device. Browser autosave is convenient, but clearing browser data or changing browsers may lose it.

If font generation fails, press **Retry font preview** beside the preview status. The action appears only after an error when the active selection contains handwriting, including when the currently selected character is empty. A failed preview shows **Glyph check unavailable** and **Not checked** at every size; it is not a handwriting-quality warning. Retrying keeps your drawings and editing state, and **Save editable project** remains available. There is no automatic retry.

TTF download is enabled only after at least one character has been drawn and the font for the current handwriting, pen width, and font name has successfully loaded. Editing invalidates the previous TTF immediately; an older asynchronous result cannot become downloadable after a later edit or project replacement.

Use **EN / JA** in the header to switch languages. Open **? → How to use & notes** for usage and limits. **About this app**, at the end, shows the version, MIT license and the actual UTC build time, even offline. Close Help with **×**, **Esc**, or by clicking or tapping outside it. The desktop footer links to the source; phones keep the bottom space for navigation.

## Preserving handwriting detail

The app does not rasterize handwriting and then rediscover its outline.

```text
Pointer input
  ↓
Vector stroke coordinates
  ↓
Vector outlines
  ↓
TrueType glyf
  ↓
TTF
```

In v1.0.0, each pen stroke becomes one continuous outline when that geometry stays simple. If the outline would self-intersect, the converter automatically falls back to the v0.1.0-style rounded segment contours.

Forced Boolean union and aggressive simplification are still avoided. Any future merging that could affect small counters will be introduced only with topology checks and regression coverage.

## Limitations and notes

- TTF export only; WOFF2 is not supported.
- No advanced per-character metrics, kerning, or ligatures yet.
- No contextual alternate/random glyph variants.
- No scanned template or image import.
- Characters above Unicode U+FFFF are not supported yet.
- Maximum 180 unique characters across the active selection and retained off-list drawings, with 80,000 stored points in total. A selection change that would exceed the combined character limit is rejected instead of deleting handwriting.
- Boolean outline union and aggressive Bezier optimization are intentionally deferred.

## Privacy

Processing is **fully local** after the page has loaded.

- Handwriting and stroke coordinates are not uploaded to a server.
- Font generation runs in the browser.
- No runtime CDN, external API, analytics, or telemetry is used.
- CSP keeps `connect-src 'none'`.
- Autosave data stays in browser local storage.

When using GitHub Pages, the browser naturally downloads the page itself. Creating and exporting the font does not require further external requests.

## Browser support

Primary targets:

- Google Chrome (current)
- Microsoft Edge (current)

Firefox and Safari/iOS Safari may differ because of browser API implementation details. Chrome and Edge are the primary tested targets.

## Development

Edit `src/index.template.html`. Files under `dist/` and the root `handwriting-font-maker.html` download alias are generated output and should not be edited directly.

### Build on Windows

```bat
build-standalone.bat
```

Generated files:

```text
dist/
├─ index.html
├─ index.self-extract.html
├─ dependency-manifest.json
├─ build-size-report.json
├─ self-extract-manifest.json
└─ .nojekyll
```

Normal builds also update `handwriting-font-maker.html` to match `dist/index.html` byte-for-byte. Both readable files are designed to open directly through `file://`. A custom `-OutputPath` build leaves the normal download alias unchanged.

### Repository checks

With PowerShell and Node.js 20 or newer installed, run:

```powershell
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File .\scripts\check-repository.ps1
```

This builds and verifies both release variants, runs the dependency-free handwriting, modal-layout contract, and packaging regression suites, and checks exact root-download parity. The modal contracts check source/CSS structure; real scrolling, bounds, and native dialog input still need browser verification. The existing CI workflows run the same checks. To check already-built readable files without rebuilding or repairing them, run `node scripts/test-packaging.cjs --verify-output`; a stale or missing root alias fails.

### GitHub Releases

To publish a new version, update the version in `app.config.json` and add `.github/release-notes/vX.Y.Z.md` in a pull request. After you merge it into `main`, `.github/workflows/publish-release.yml` rebuilds and verifies the standalone app. Only then does it create the `vX.Y.Z` tag at the merged commit and publish a GitHub Release. The PR itself and failed builds cannot publish a release.

Each release includes the readable standalone HTML, self-extracting HTML, a ZIP with documentation/license/source, and `SHA256SUMS.txt`. Rerunning a completed release does not duplicate it, and an existing tag cannot be moved to another commit. PR CI also verifies asset packaging before merge.

### Dependencies

The app has no third-party runtime dependencies. `dependencies.json` and `dependencies.lock.json` remain empty.

## Future candidates

- WOFF2 export
- Alternate glyph variants
- Finer spacing controls

See [APP_SPEC.md](APP_SPEC.md) for implementation details and acceptance criteria.

## License

MIT License. See [LICENSE](LICENSE).

## Version and licensing

In Help, open **About this app** for the version, UTC build time, full app license and source address. This works even in a saved HTML file with no connection. **Copy version info** copies only public build details. Input and filenames stay out of the clipboard.

## v1.2.1

Preserve the elapsed time of each stroke point when restoring an autosave or opening an editable backup. Older drawings with no recorded times still load without adding timestamps.

## v1.2.2

Autosave and reset no longer overwrite a project saved in another tab. A warning lets you save an editable copy of your work. Unreadable projects are no longer removed automatically. The character list and font preview now have separate, named regions.
