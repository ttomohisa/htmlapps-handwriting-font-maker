# APP_SPEC.md

## v1.2.0 — Trial-text character coverage

- Use the actual code points from the current generated TTF mapping. A glyph removed from the active selection is not included, even if its strokes are retained in the project. The Characters in TTF count includes the automatically mapped regular space but excludes the unmapped .notdef glyph.
- For each distinct missing code point, distinguish selected characters without an output glyph, supported characters not selected, and unsupported code points. Offer direct navigation only for the first group, never auto-editing the selection or glyph data.
- Treat U+0020 as an automatically mapped space; ignore tabs and line breaks as layout. Scan all text in a single pass and render at most 12 examples per group with an overflow count.
- Do not show stale coverage while the font is generating, errored, or absent. Preserve a typed or intentionally empty sample through a language switch and view changes. The sample is reset on project replacement and is never serialized.
- This is a code-point coverage check, not a guarantee about shaping or rendering in every external application. Unmapped code points can still display in the browser's fallback font. TTF generation and project schema do not change.

## v1.1.1 — Browser Kitty workspace and Help

- Enter character selection directly. Retain the local-processing badge at the upper right of the desktop work area, the three-step navigation, and the smartphone drawing controls and file picker.
- Show correct preset sizes (21 common symbols); visual specimens must not become input or accessible label text.
- Use the same header title typography in Japanese and English without cutting off names at 320 CSS pixels. The header shows the target language and Help, not the version.
- Keep keyboard-focused controls clear of the fixed header and workflow actions on phones, including 320 CSS px and short landscape screens.
- Keep project schema v1, storage keys, TTF geometry and local/standalone behavior unchanged.

## v1.1.0 — Mobile handwriting workflow

- Refine smartphone navigation so character choice, drawing, and TTF export remain distinct steps.
- Keep the full-size, square canvas while placing Undo / Clear / Redo above it and Previous / Next above the mobile bottom tabs.
- Keep the Next unfinished and Review shortcuts in stable layout slots while their availability changes.
- Move mobile font-check details and project backup into collapsible sections without hiding review warnings or removing backup actions.
- Hide the local-processing badge on narrow screens and simplify Japanese and English examples and introduction copy.
- Preserve font geometry, local-only processing, undo/redo, project data schema v1, and the desktop workflow.


## v1.0.4 — Reachable Help and responsive handwriting

- Allocate Help's scrolling body from the dialog's actual remaining height, including its 760px desktop cap, and keep its header/Close button visible.
- Describe handwriting-to-TTF creation in the header. Remove the redundant language-switch instruction; derive Help's displayed version from app metadata and keep capability descriptions version-independent.
- Paint newly received pen segments without redrawing saved strokes or the guide on each move. Defer automatic project serialization while a pointer stroke is active; explicit backup and lifecycle flush still commit and save immediately.
- Run the unchanged TTF writer and geometric-gap checks in an embedded, network-free Blob worker. Cancel obsolete jobs when edits invalidate the generation. If workers are unavailable, use the existing conversion core after a deferred current-generation check and retain all error/retry guards.
- Yield rendered-font quality checks between small time-bounded batches, reject obsolete batches, and keep exports disabled until the entire current result succeeds. Preserve coordinates, pressure, geometry, quality thresholds, and schema-v1 data.

## v1.0.3 — Contained modal scrolling

- Lock root and body scrolling while a native modal is open, including Help.
- Keep confirmation and character-picker headers outside their shrinkable scrolling bodies, so all actions and final glyphs remain reachable on short screens.
- Preserve the existing Help shell, backdrop, dismissal behavior, font generation, drawing, and schema-v1 project data.

## v1.0.2 — Icon normalization

- Canonical background and matching artwork green: `#16624f`; background x/y radii exactly 25% of their respective dimensions.
- Preserve artwork, padding, app behavior, and synchronized header/favicon/download/loader representations.

## 1. Product identity

- **Name:** Handwriting Font Maker / 手書きフォントメーカー
- **Version:** 1.2.2
- **One-sentence purpose:** Write selected characters in the browser and export them as a TrueType font without uploading handwriting data.
- **Primary users:** People who want a small personal handwriting font for documents, labels, prototypes, or web experiments.
- **Release artifacts:** `dist/index.html` and `dist/index.self-extract.html`, with the root `handwriting-font-maker.html` generated as an exact readable-download alias

## 2. Problem and outcome

Existing handwriting-font tools can visually alter narrow gaps or small loops during image binarization, contour tracing, or aggressive outline simplification. This app keeps the original pen coordinates as vector data and generates filled TrueType contours directly from those strokes.

For v1.0.0, success means the released app is understandable before download: the actual generated TTF is shown at 12 / 16 / 24 / 48px, review warnings focus on rendered topology changes at 16 / 24px compared with 48px, 12px is advisory-only, and release documentation/distribution metadata match the implemented behavior:

1. Choose characters.
2. Write them with mouse, touch, or pen.
3. Keep stroke data as normalized vector points.
4. Build a real TTF locally.
5. Load that generated TTF back through `FontFace` for a real-font preview.
6. Download the TTF with an editable filename.

v1.0.0 is the first formal release. It keeps the dependency-free conversion core, the boundary-data fixes introduced during the release-candidate cycle, size-by-size review UX, explicit project backup, and single-HTML distribution.

## 3. Core user flow

1. Open the page directly or through a static host.
2. Enter a font name.
3. Choose one or more character sets or enter custom text; duplicates are removed.
4. Start writing.
5. Draw the current character in the square guide. A faint system-font reference character is shown by default and can be turned on or off. Use Undo, Redo, or Clear when needed.
6. Move between characters from Previous / Next or the character list. Filter the list by All / Unfinished / Review on desktop or in the mobile drawer without changing the project order. Show completion progress continuously; offer direct unfinished/review shortcuts when they are useful rather than constantly duplicating the next action.
7. At the final character, route to the next unfinished glyph when one remains; otherwise change the primary action to Review & save. Confirm that completed characters render using the generated TTF in the preview.
8. Open the Save step, edit the output filename, and download the `.ttf` file.
9. Save an editable `.handfont.json` backup directly from the writing step, including while TTF generation is pending or failed. Load the backup to resume; alternatively reload from local autosave when browser storage is available.

## 4. Functional requirements

### Character selection

- Font name input.
- Presets: basic hiragana, basic katakana, uppercase Latin, lowercase Latin, digits, common punctuation.
- Custom text field. Extract unique supported BMP characters while preserving first-seen order.
- Space is generated automatically and is not drawn.
- Limit the project to 180 unique characters across the active selection and retained off-list drawings in v1.0.0 to keep the initial implementation responsive and local-storage friendly.
- Changing the active selection retains existing off-list drawings for later reselection, autosave, and project backup; only active characters enter the TTF. Reject a selection change exceeding the combined character cap with clear guidance rather than silently deleting handwriting.
- Supplementary Unicode characters above U+FFFF are not supported in v1.0.0 and must be reported clearly instead of silently mis-encoding them.

### Drawing

- Pointer Events for mouse, touch, and pen.
- Logical drawing coordinates are normalized to 1000×1000 independent of device pixel ratio.
- Store x, y, pressure, and time for each point.
- Use coalesced pointer events when available.
- Constant-width fallback for mouse/touch; pen pressure influences width when meaningful pressure is available.
- Pen-width control with a useful default.
- Character-local Undo / Redo at stroke granularity.
- Clear current character is reversible through the canonical toast Undo action.
- Clear Undo is scoped to the original project, glyph, and edit revision; it cannot overwrite newer strokes or a replaced project, and point totals must remain equal to the stored points.
- Redo and Clear Undo respect the 80,000-point project limit before restoring any data. A rejected restoration must preserve existing handwriting and point totals.
- An active pointer stroke is bound to the glyph and project where it began. Navigation, workflow-step changes, modal opening, pointer cancellation, and lost pointer capture commit the collected points to that original glyph; cancellation must not invent an endpoint. Source replacement must never commit old input into the replacement project.
- Character list states: current, completed, empty.
- Offer All / Unfinished / Review character-list filters with one shared transient selection for desktop and the mobile drawer. Filtering does not alter the selected character, project character order, navigation order, or whole-project progress.
- Recompute visible list membership after edits and current-font quality results; provide a localized empty result state. Review uses the existing quality warning criteria, including the advisory-only treatment of 12px.
- Show the current target character faintly behind the drawing area by default. The guide is visual-only, can be toggled on/off, and its state is autosaved.
- Show writing completion as both `done / total` and a percentage progress bar.
- Provide a direct jump to the next unfinished glyph only when it is meaningfully different from the ordinary Next action.
- Provide a direct jump to another glyph marked for review when review warnings exist.
- On the final glyph, the primary Next action must go to unfinished work if present, otherwise to Review & save.

### Font generation

- No raster image, thresholding, or image contour tracing is used.
- v1.0.0 uses an internal dependency-free stroke-outline generator. A simplified pen stroke becomes one continuous rounded outline when that contour is non-self-intersecting. If the contour would self-intersect or become degenerate, generation automatically falls back to the v0.1.0 capsule-per-segment representation. Inter-stroke overlaps are intentionally not force-unioned.
- Each output point is an on-curve TrueType point.
- Generate a standards-oriented TrueType font with `glyf`, `loca`, `cmap`, `head`, `hhea`, `hmtx`, `maxp`, `name`, `OS/2`, and `post` tables.
- `unitsPerEm` is 2048.
- Japanese-style full-width glyphs keep a full-width advance in v1.0.0, while Latin / digit glyphs use simple per-glyph advance widths and horizontal placement tuning.
- Generate `.notdef` and space automatically.
- Build a fresh TTF after a completed stroke or character edit with a short debounce.
- Font-name and pen-width changes also invalidate the old TTF immediately and schedule regeneration. Only a generation matching the current project revision may install preview bytes, FontFace, quality results, or export-ready state.
- After a generation failure, offer a localized Retry font preview button next to the preview status when any active character has strokes. Use the existing immediate generation scheduler and synchronously enter the generating state to prevent repeated queued activations; do not retry automatically. Hide and disable the button in all other states, including projects with off-list handwriting only. If the focused retry button disappears, move focus to the adjacent status without stealing focus from other controls.
- Failed generation shows a neutral Glyph check unavailable card and Not checked badges for all four sizes on drawn characters. Empty characters still hide the card and use dashes. Generation failure is not a quality warning; suggest retry or editable backup without asking users to redraw. Pending and successful quality behavior remain unchanged.
- Load the generated binary via the `FontFace` API. The preview must show the actual generated font, not a canvas imitation.
- Check the loaded font at 12 / 16 / 24 / 48px. Use 48px as the reference topology; 16 / 24px report Review when separate rendered components merge or enclosed spaces disappear. A conservative inter-stroke clearance check may additionally flag 16px. The 12px row is advisory-only and never creates an overall warning by itself.

### Export

- `.ttf` download.
- Editable output filename before export.
- Invalid Windows filename characters are sanitized.
- Empty filename falls back to `handwriting-font`.
- Do not enable TTF download until at least one drawable glyph exists and the generated TTF for the current project revision has successfully loaded. Pending, failed, superseded, or replaced-project generations cannot supply downloadable bytes.
- Keep editable-project export independent of TTF readiness, including from the writing step.
- Provide a visible editable backup filename in the writing step, synchronized with the existing output basename. Apply existing filename sanitization and append `.handfont.json` for project backups.

### Persistence

- Autosave the project to localStorage when available.
- Save font name, selected set options, custom text, pen width, guide visibility, character order, and vector strokes.
- Keep the existing schema version 1 and limits unchanged. Character-list filters and runtime revision tokens are transient and are not serialized in project backups or autosave.
- Preserve valid stored drawings that are not in the active character list when restoring autosave or importing a backup. Enforce the 180-character cap over the union of active characters and retained drawing characters, and count every retained stroke toward the 80,000-point cap.
- If saved data is invalid or too large, recover to a clean state and explain that autosave could not be restored.
- Preserve valid strokes longer than 4,000 points; the project-wide 80,000-point limit is the authoritative point cap.
- Deduplicate imported character lists before glyph generation.
- Explicit project import must reject data above the current character or point limits rather than silently truncating handwriting.
- "New project" is destructive and uses the canonical confirmation component.

### Language

- Japanese / English switch without reload.
- Font name and user-entered content are not modified by language switching.

## 5. Data and privacy

- Handwriting coordinates remain in browser memory and local browser storage only.
- Font generation happens entirely in the browser.
- No runtime network request, CDN, analytics, telemetry, remote font, or API request.
- CSP keeps `connect-src 'none'`.
- Download occurs only after the user presses the save button.

## 6. Non-goals for v1.0.0

- WOFF2 output.
- Contextual alternates / multiple variants per character.
- Ligatures and kerning editor.
- Raster-image or scanned-template import.
- AI handwriting correction.
- Forced inter-stroke polygon union / topology-changing simplification.
- Manual Bezier node editing.
- TrueType hinting generation.
- Supplementary Unicode cmap format 12.

## 7. UX and accessibility

- Desktop and smartphone are first-class.
- Desktop writing view uses character navigation + drawing area + actual-font preview.
- Smartphone does not simply stack the desktop columns. It shows one focused writing surface; the character list opens as a drawer/dialog-like panel and a bottom workflow bar keeps the three main steps reachable.
- Main touch targets are at least about 44 px tall.
- The drawing area disables touch scrolling only while drawing inside the canvas.
- Controls have visible labels and accessible names.
- The header language button displays the target language: `EN` in Japanese and `JA` in English, with matching localized accessible names and tooltips. Help keeps a localized name and tooltip. The header tagline describes handwriting-to-TTF creation; the separate Japanese privacy badge reads `完全ローカル処理`.
- Visible focus styles are required.
- Reduced-motion preference is respected.
- Status changes use `aria-live`.
- The help dialog remains scrollable within the viewport.
- Help, confirmation, and character-list dialogs prevent background scrolling while open. Confirmation and character-list bodies use the height remaining below their nonshrinking headers; their final buttons or glyphs are reachable by internal scrolling, including at 393×252 px. Existing Close, Escape, and backdrop dismissal behavior is preserved.

## 8. Performance expectations

- Initial UI is interactive with no network access.
- Drawing remains smooth for ordinary handwriting strokes on current desktop and mobile browsers.
- Downsample stored points by minimum logical distance while preserving endpoints.
- Font generation runs after stroke completion, not on every pointer move.
- v1.0.0 cap: 180 unique active or retained drawing characters and 80,000 stored points total. When exceeded, stop accepting additional points/characters and show a clear message.

## 9. Browser target

- Current Chromium desktop/mobile.
- Current Firefox desktop/mobile where APIs permit.
- Current Safari / iOS Safari where direct file storage and FontFace behavior permit.
- `dist/index.html` must open directly through `file://`.

## 10. States

- `setup`: select characters and font name.
- `writing-empty`: writing step active, current glyph empty.
- `writing-ready`: current glyph has strokes and preview generation is idle.
- `generating`: building and loading TTF preview.
- `font-ready`: generated font is loaded.
- `font-error`: generation or FontFace load failed; download disabled, glyph/size checks unavailable, and manual retry available when active handwriting exists.
- `export-ready`: save step with a valid generated TTF.

Async font generations use a monotonically increasing generation id invalidated at the edit or project-replacement boundary, before the debounce. A slower prior build must never replace a newer edit, reset, or imported project. Export readiness belongs only to the current revision; editable-project backup is available independently of these font states.

## 11. Acceptance criteria

- Template placeholders are replaced only by the builder.
- `dependencies.json` remains empty in v1.0.0.
- Direct `file://` open works with no external runtime request.
- CSP includes `connect-src 'none'`.
- Japanese and English UI fit at 360 px without horizontal page scrolling.
- Mouse/touch/pen can add strokes.
- The faint target-character guide is on by default, can be switched off/on, never enters font geometry, and its state is persisted.
- Undo / Redo work per current character.
- Clear offers Undo.
- Clear, draw, then activate the earlier Undo action: newer handwriting remains intact and the point counter matches stored points. The same protection applies after project replacement.
- Redo cannot restore strokes beyond the 80,000-point cap and does not discard the pending redo on rejection.
- Starting a stroke on one glyph and navigating before pointer release never adds it to the newly selected glyph.
- Desktop and mobile character-list filters stay synchronized; edits update membership without changing selection, navigation order, or project progress. Empty filter results are localized.
- Filters are omitted from schema-v1 backups and autosave; loading a backup does not require a schema migration.
- At least the regression characters `あ`, `の`, `8`, and `B` can be generated, loaded with FontFace, previewed, and exported into one TTF. Simple strokes use continuous contours; self-intersecting cases fall back without invalidating the font.
- The preview rows show OK / Reference / Review after font generation. 12px can only be Reference; the warning summary names only 16 / 24px sizes that genuinely need review.
- The output filename is editable and sanitized.
- A failed preview can be retried without changing strokes, Undo/Redo, filters, selection, filenames, or schema-v1 backups. Repeated clicks schedule only one generation, and stale retry success/failure after a later edit or project replacement cannot change the current result. Retry remains available after another failure without any automatic loop.
- TTF download is disabled immediately after any font-affecting edit and stays disabled until the current generation succeeds.
- A late FontFace success after a newer edit, New project, or project import cannot restore stale preview or download state.
- Renaming the font regenerates its TTF; the downloaded font's name table matches the current font name.
- Save editable project works from the writing step while font generation is pending or failed and round-trips existing schema-v1 data.
- The writing-step backup filename is editable, stays synchronized with the output basename, and produces a sanitized `.handfont.json` filename.
- Draw a character, remove it from the active selection, save or autosave, reload, then reselect it: its points are preserved. Reject combined active/stored character or point overflow without replacing the active project or silently dropping drawings.
- Reload restores autosaved work when localStorage is available.
- A legitimate single stroke with more than 4,000 points round-trips through project data without truncation.
- Duplicate characters in edited project JSON are deduplicated before TTF generation.
- Project data above 180 combined active/stored drawing characters or 80,000 valid points is rejected instead of partially loaded.
- New project asks for confirmation.
- At desktop and short mobile heights in Japanese and English, modal outside-wheel input does not move the page. Help's final note, both New project actions, and the final character-list row can be reached by internal scrolling, with the Close control remaining visible. Closing a modal restores normal page scrolling. Verify native bounds and input separately from source/CSS contract tests.
- No starter text remains in visible UI or help.
- The default build refreshes the root readable-download alias, including when missing; explicit custom-output builds leave it unchanged. Repository checks include dependency-free behavior and packaging suites, and direct output verification fails on a stale or missing root alias.

## 12. Future candidates

- WOFF2 output.
- Alternate glyph variants.
- Finer spacing controls.

## 13. Explicit project backup

- Save the editable project as `*.handfont.json`.
- Expose Save editable project in the writing step without requiring a valid or completed TTF generation. Keep TTF export and project backup clearly distinguished.
- Include character selection, font name, pen width, guide visibility, current character, and raw stroke points.
- Validate imported JSON before changing the active project.
- If handwriting already exists, including retained off-list drawings or an active stroke, ask for confirmation before replacing it.
- Never upload the project file; reading and writing stay in the browser.

## Shared mobile footer and Help metadata

- Hide only the informational page footer at 820px and below; preserve functional actions and navigation.
- End the Help scroll body with the Browser Kitty “About this app” disclosure: version read from the app configuration, MIT License with its full text, and the actual UTC timestamp from the embedded build manifest (never the page-open time).
- Clicking or tapping outside Help, pressing Escape or activating Close returns focus to Help. Clicking inside About or dragging across the dialog boundary must not dismiss it.
- On desktop, the footer shows the version and license on the left and the public source link on the right. No additional app or build information is needed in the header.

## Offline application information

- Keep the app title, language switch and Help in the header. Use the desktop footer for the version, the app license and the configured GitHub link. At 820 CSS pixels or less hide the informational footer, preserving controls and operational notices.
- Finish Help with a collapsed **アプリ情報 / About this app** section. Show the same release version, a UTC build timestamp and the original license. Keep the source address readable offline. A repository link opens only at the user's request.
- Copy only the public app name, version, build time, variant and source revision when available. If clipboard access fails, offer the same text for manual copying. Never read the clipboard or include file paths or user input in this operation.
- Test both languages with a keyboard, a narrow viewport and a clean offline browser. Verify the last line of the license is reachable, Escape closes Help and keyboard focus returns to the trigger.
- Keep `src/app-info.json` aligned with `LICENSE`, the repository configuration and the actual distributed components. The builder reads these files locally through `scripts/expand-app-info.ps1`. Review the original attribution, license, notice, applicable source and distribution terms before changing a component or its recorded digest. Bundled text hashes use UTF-8 without BOM, trimmed and with LF line endings.

## v1.2.1 — Interaction requirements

Preserve the elapsed time of each stroke point when restoring an autosave or opening an editable backup. Older drawings with no recorded times still load without adding timestamps.
- Keep finite nonnegative elapsed milliseconds in the optional schema-v1 point field `t` across autosave and file import, including retained off-list glyphs. Preserve zero. Keep untimed points when time is absent or invalid. TTF geometry and project limits are unchanged.

## v1.2.2 — Interaction requirements

Autosave and reset no longer overwrite a project saved in another tab. A warning lets you save an editable copy of your work. Unreadable projects are no longer removed automatically. The character list and font preview now have separate, named regions.
