# Health and Environment — Standard Two

An accessible, offline-capable textbook with 42 reader pages, English and Easy Read narration, a glossary, written activities, accessible matching, and sign-language videos.

## Run locally

Install Node.js, then run `npm start` from this folder. No application packages need installing. Open <http://127.0.0.1:8766/>. Use `npm start -- --port 8767` if that port is already in use.

The reader remains a static website. The local server provides byte-range requests for media seeking; it binds only to this computer. Publishing has not been performed as part of the November repair.

## Reader behavior

- Book content reflows across phones, tablets and desktop screens. Navigation and media controls occupy their own space.
- The glossary links words to canonical entries, restores keyboard focus when closed, and provides word/definition audio. Relevant book illustrations support 31 entries.
- Written responses save on the device. Feedback acknowledges ideas without pretending to grade open-ended work. The existing six-tool matching exercise supports keyboard selections, checking, retry and cross-page persistence.
- Sign video is muted and remains at 1× speed. Green is removed during rendering. Framing is derived from all decoded frames; original video files are retained.
- Narration highlights its active text or image. Play/pause coordinates with an open sign player at page level. **Exact sentence/sign alignment is not certified:** verified object-level cues can be supplied in `content/sign-segments.json`; empty cue maps intentionally do not invent timing.
- “Reading options → Save book for offline reading” downloads pages and media. Completion is reported only after all resources have been cached. Offline video seeking supports byte ranges.

## Maintain and verify

The active reader is `assets/accessible-reader.js`, with shared styles in `assets/accessible-reader.css`. The old bundled runtime and helper sources remain available for reference but are not loaded by the book pages. Stable page and text IDs are preserved.

Run `npm run check` for content/reference audits. The browser test scripts use Playwright and installed Chrome; set `PLAYWRIGHT_MODULE` to your Playwright package path and `BOOK_URL` to the running preview if required. Local bundled defaults are provided for this workstation. The full reader test defaults to port 8766.

For narration and content maintenance, create an isolated Python environment and install `scripts/requirements-review.txt`; FFmpeg and FFprobe must be available. `scripts/repair_narration.py --dry-run` shows outstanding speech changes. The generation report records source hashes and each voice segment. English-origin given names remain English; the explicit African-origin components and requested acronym pronunciations use RehemaNeural.

After changes to pages, JSON or media, run:

```sh
node scripts/regenerate_offline_preloader.js
python3 scripts/generate_offline_manifest.py
npm run check
```

Increment the version in `assets/config.json`, page asset URLs and `reader-sw.js` together for a new release. To regenerate Tailwind styles, install the versions documented in `scripts/regenerate_reader_styles.js` in an external build folder, then run that script with the folder path.

The November review results, evidence and remaining human-review requirements are in `ACCESSIBILITY_REVIEW_REPORT.md` and `qa/`.
