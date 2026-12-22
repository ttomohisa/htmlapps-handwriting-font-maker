# Offline Verification

Handwriting Font Maker is intended to run without runtime network access after the HTML itself has been obtained.

## Readable standalone HTML

1. Run `build-standalone.bat` on Windows.
2. Open `dist/index.html` directly.
3. Open browser developer tools and clear the Network panel.
4. Enable offline mode or disconnect the device.
5. Reload the local HTML.
6. Select a small character set such as `あの8B` using the custom-character field.
7. Draw each character with the mouse, touch, or pen.
8. Confirm Undo, Redo, Clear, and Clear → Undo work.
9. Confirm the generated-font status becomes ready and the preview changes to the generated TTF.
10. Open **Review & save / 確認・保存**. Type a drawn character twice, an unwritten selected character, a character outside the selection, and an unsupported character such as 😀. Confirm the original sentence stays visible and only the unique missing characters appear in their respective groups. A regular space is included in the font and line breaks and tabs are not counted. Activate the selected missing character with the keyboard, draw it, go back to the preview, and confirm that it no longer appears in the missing list.
11. Change the output filename, save the TTF, and confirm the filename is sanitized correctly.
12. Open the saved TTF in a font viewer or parser and confirm the completed characters are present.
13. Save an editable `.handfont.json` backup. Try importing malformed JSON, then a valid backup; cancel the replacement when prompted and verify the current work is unchanged. Confirm a valid import restores the strokes.
14. Reload the page and confirm the project is restored from local browser storage when that browser permits storage for the current origin.
15. Confirm the Network panel contains no runtime request to an external origin.

## Smartphone checks

At 320 CSS px wide and again around 360–390 CSS px, check both Japanese and English:

- no horizontal page scrolling
- drawing canvas stays inside the viewport
- the desktop character sidebar is hidden
- the character-list button opens a scrollable dialog
- the bottom workflow bar does not cover the active drawing controls
- Help fits inside the viewport, does not scroll the page behind it, and can scroll to **About this app / アプリ情報**. Open it and check the version, MIT license and actual UTC build timestamp against the build data.
- a click or tap inside Help, or a drag across its edge, does not close it; the close button, Esc and a click or tap on the backdrop do. With a keyboard, check that focus returns to the Help button.
- the full header title and controls fit without clipping

## Self-extracting variant

1. Open `dist/index.self-extract.html` directly.
2. Confirm the local unpacking screen appears briefly.
3. Confirm the normal Handwriting Font Maker UI replaces it.
4. Repeat the core write → preview → TTF save flow while offline.
5. Confirm there are no decompression or CSP errors.

`scripts/verify-self-extract.ps1` also checks that the loader is ASCII-only and restores the readable HTML byte-for-byte.

## Expected network policy

The release keeps:

```text
connect-src 'none'
```

No runtime CDN, API, analytics, telemetry, or remote font is required.
