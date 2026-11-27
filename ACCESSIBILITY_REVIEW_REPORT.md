# Local accessibility repair review — 27 November 2026

The project has been restored locally and the reader repairs implemented. Automated local checks passed. This is not a claim that all editorial, pronunciation or sign-language review is complete, or that the changes have been published.

Preview: http://127.0.0.1:8766/ . Restart with `npm start`. The application requires Node.js but no package installation. Work is on branch `wazirii/accessibility-review`. This report records local validation before the requested GitHub commit and push; deployment is outside this verification scope.

The restored baseline is repository commit `1a8b51062f35bf193e634e80d4614843eabaedc1`. All 1,359 restored source files were checked against their Git blob hashes before editing. The original PDF and the earlier temporary WhatsApp DOCX were unavailable during this implementation; the approved plan, supplied issue table and restored book content were used. Document comments were treated as review material, not independent operating instructions.

## Review outcomes

“Local pass” means the described implementation and local checks passed. Physical device, screen-reader and subject-language review are separate limits below.

| Issue | Implemented result | Verification and status |
|---|---|---|
| BK37-001 Page position | Wider, balanced page layout with bounded text line lengths, including pages 4 and 7. | Local pass: all 42 pages at five viewport widths. |
| BK37-002 Fit to screen | Text, instructions, tables and controls reflow. | Local pass: all pages at actual Chrome 200% and 400% zoom; no horizontal overflow. |
| BK37-003 Navigation placement | Header navigation and footer narration occupy normal layout space. | Local pass: controls remain outside learning content. |
| BK37-004 Spacing | Shared spacing for headings, instructions, media and activities. | Local pass: responsive layout checks and representative screenshots. |
| BK37-005 Video non-overlap | Sign player docks beside content on desktop and above it on narrow screens. | Local pass: all 42 video pages at desktop, tablet and phone widths. |
| BK37-006 Exercise layout | Consistent response controls, action buttons and feedback. | Local pass: 33 written activity sections and the existing matching exercise. |
| BK37-007 Glossary coverage | 108 canonical entries with definitions and word/definition narration; 31 relevant book illustrations. | Local pass for implemented entries. Full curriculum/editorial coverage still needs subject review; new sign assets were not fabricated. |
| BK37-008 Vocabulary support | Whole-word and longest-phrase linking; relevant illustrations replace generic emoji cues. | Local pass: exact linked definitions; aliases consolidated and misleading substring matches removed. |
| BK37-009 Glossary links | Terms open their exact entry; closing restores focus. | Local pass: all 108 entries, audio mappings and keyboard focus return. |
| BK37-010 Navigation access | Contents, glossary and page controls are available from text, activities and media. | Local pass: 42-page contents/search and navigation flows. |
| BK37-011 Working activities | Answers can be entered, revised, submitted and restored on the same device. | Local pass: 88 controls across 33 written sections; matching response persistence. |
| BK37-012 Question types | Existing written/practical responses and selection-based matching repaired. | Local pass within approved scope: existing textbook exercises only. No unrelated true/false or multiple-choice questions invented. |
| BK37-013 Matching/listening | Existing six-tool matching uses keyboard-accessible selects, all A–F choices, hints and retry. Instructions/narration can be replayed. | Local pass: blank, incorrect, correct, revised and cross-page saved responses. No new standalone listening assessment added. |
| BK37-014 Positive feedback | Encouraging, announced feedback, validation and retry. Open-ended answers are acknowledged without false correctness grading. | Local pass: submission and revision tests on every written section; correct/incorrect matching feedback. |
| BK37-015 Semantic structure | Main landmark, meaningful headings, native labelled controls, table scopes and live feedback. | Local pass: structural and keyboard checks. Spoken VoiceOver/NVDA review remains outstanding. |
| BK37-016 Image descriptions | 110 image narration mappings with aligned alternative text and expandable descriptions; inaccurate visual descriptions corrected. | Local pass: all image mappings audited; contact sheets and disputed images inspected. Subject reviewer should approve educational wording. |
| BK37-017 Narration accuracy | 102 narration clips generated/replaced from corrected scripts, with source hashes and segment manifests. | Partial: all 1,125 clips decode and have audible signal, but every legacy recording has not been compared line by line with the unavailable approved PDF. |
| BK37-018 Audio synchronization | Active text/image highlighting follows narration; previous, next, pause and stop manage active media. | Local pass: mappings audited across all pages; playback/highlighting checked on six representative pages. Highlighting is by learning object, not every spoken word. |
| BK37-019 Language/pronunciation | Requested voice split and pronunciation spellings applied; African-origin name components use RehemaNeural, English-origin given names use ImaniNeural. | Partial: generated source/voice manifests and playable output verified; fluent listening approval remains outstanding. |
| BK37-020 Sign synchronization | Page clips map to reader pages; playback/pause coordinate with narration at natural muted 1×. Runtime accepts verified object cues. | Partial: page-level coordination passes. Exact sentence/object sign timing needs a fluent signer to supply reviewed cue boundaries; `content/sign-segments.json` intentionally contains no invented cues. |
| BK37-021 Green background | Chroma-key rendering makes the green background transparent. | Local pass: transparency, foreground visibility and residual-green checks on all 42 clips. |
| BK37-022 Signer framing | Full-height framing uses the foreground union across every decoded frame and horizontal padding. A disconnected duplicate fragment at the left of source clip 32 is excluded. | Local technical pass: 70,771 frames analysed; source-edge anomaly visually inspected. Fluent sign legibility/expression approval remains outstanding. |
| BK37-023 Playback quality | Natural-speed playback, seeking, replay and clear loading/error/retry states. | Local pass: all 42 clips played to completion in Chrome, sought successfully and produced no recorded errors. Physical-device/network testing remains outstanding. |

## Pronunciation and content corrections

- Mikocheni: `sw-TZ-RehemaNeural`.
- TIE: spoken “tie” with `en-TZ-ImaniNeural`.
- UDSM: spoken “yudizim” with RehemaNeural.
- SUA: spoken “sua” with RehemaNeural.
- DUCE: spoken “duse” with RehemaNeural.
- Explicit African-origin name components use RehemaNeural; English-origin components retain ImaniNeural. The source/voice manifest is `qa/narration-generation.json`.
- Picture-label ranges and Roman numeral wording corrected in narration. Image descriptions corrected for the cover, bicycle warning signs, roadworks barriers, electrical safety scene, wet floor scene and the cutting-tool illustration.
- Covers, page/video numbering, column narration, answer fields and 21 cartoon speech pointers pass the retained review checks.
- The printed phrase “cyclist lane” accompanying the triangular bicycle warning illustration is retained as source text; its image description now describes the visible warning sign. Editorial approval is needed before changing the printed lesson wording.

## Evidence

| Check | Recorded result | Artifact |
|---|---|---|
| Content/reference audit | 42 pages; no missing local references, orphan media or stale timecodes | `npm run check` |
| Narration mapping audit | 556 HTML text IDs; 110 image IDs; 1,125 audio mappings; no missing mappings or alt mismatches | `node scripts/audit_audio.js` |
| Responsive reader | 210 layouts across 360, 390, 768, 1024 and 1440 CSS pixels; zero failures; additional 320px sample checks | `qa/browser-report.json` |
| Actual desktop zoom | 126 page visits: 100%, 200%, 400%; inner width 1440, 720, 360 respectively; no horizontal overflow | `qa/zoom-report.json` |
| Written responses/glossary | 33 sections, 88 controls and all 108 glossary entries passed | `qa/activities-glossary-report.json` |
| Full sign playback | 42/42 complete, 42/42 seeking, zero recorded browser errors | `qa/browser-media-report.json` |
| Video frame audit | 42 clips, 70,771 frames, approximately 47 minutes | `qa/video-decode-report.json` |
| Audio decoding | 1,125 clips; zero decode/signal failures; 102 generated sources hash-verified | `qa/audio-decode-report.json` |
| Offline flows | Navigation, narration, video and seeking with network disabled; byte-range request returned 206 with correct 100-byte body | `qa/offline-report.json` |
| Local start command | `npm start -- --port 8767` served the reader and media byte ranges | Local HTTP smoke check |
| Syntax/whitespace | Reader and service-worker syntax checks and `git diff --check` passed | Local command checks |

The flow tested was: open a page → load local content/media → read or respond → show feedback/save on this device → reload or navigate offline. This is a static reader; it does not depend on an application API, database or runtime secrets. The service worker caches book resources and supports media range responses. “Save book for offline reading” reports success only after resources are cached.

Browser evidence uses installed desktop Chrome with simulated viewport sizes. It does not establish Safari/WebKit behavior, physical tablet/mobile performance, screen-reader spoken output, constrained school-network performance or publication status. The full bulk-download button was not exercised against every device/storage quota; offline navigation and media were exercised for cached resources.

## Remaining review work

1. A fluent sign-language reviewer must identify the sentence/object boundaries for the existing videos and approve legibility. Those boundaries can then populate `content/sign-segments.json`; exact sign synchronization cannot be claimed while it is empty.
2. A fluent English/Kiswahili reviewer must listen to corrected pronunciation and compare legacy narration with an approved source copy. Technical audio validation is not linguistic validation.
3. Confirm glossary curriculum completeness, editorial image wording and the bicycle-warning label against the approved textbook.
4. Test the supplied local version on actual school tablets/phones and with the intended screen reader before final accessibility sign-off.

Original sign video sources are retained. Generated audio replaces only affected mappings. No changes have been published.
