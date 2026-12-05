# UX refinement and acceptance — v3
2026-12-05

## Intent
Preserve the approved v2 drawing workflow. Polish visual hierarchy and remove friction rather than adding a full DAW. Arrangement stays above the editor; transport, selected track/bar, gesture mode, note result and commit state remain visible as core landmarks.

| Finding | Decision |
| --- | --- |
| Draft indicator was a small dot on an otherwise empty clip | Draft tiles now display the actual draft note label and event mini-preview with dashed border, distinct dot, accessible name and legend. |
| Repeated commit/select split composition into separate actions | Commit + next advances to the next bar and reveals it; existing Commit remains. |
| Refresh was capable of losing pending work | Persist validated per-slot drafts across browser refresh, independently of committed project. |
| New user may not know how to get a first sound | Show Try example on empty project; succinct contextual drawing instructions. |
| Controls had inconsistent prominence | Group transport, compact arrangement toolbar, mode switches, distinct track and clip settings, clearly differentiated status badge. |
| Repeated audition stacked long tails | Replace preceding audition voice group without stopping arrangement. |
| Undo and Escape were ignored when buttons focused | Global Escape stops playback; undo/redo work outside text/select fields; canvas keeps note-entry shortcuts. |
| Selected clips could move outside visible timeline | Reveal selected slot when navigating bars, preserve focused slot on timeline rendering. |
| Mobile density | Wrap commands, locally scroll timeline, stack inspector, keep readable labels, avoid sticky header occupying small screens. |

## Acceptance test results
Automated: chord C by triangle, draft never commits implicitly, discard restores, multi-triad journey, melody path, duplication/undo/redo, four layers and event validity, 70 triangular faces, format-1 MIDI chunk consistency, project save structure, draft restoration, draft tile state, commit-and-advance, draft cleanup. Run `node tests/workflow.cjs`.

Manual QA checklist for a real desktop and touch device:
- [ ] 320px, tablet, desktop: no page-level overflow; scroll timeline, select end bar.
- [ ] Tap triad, drag journey, trace melody; compare sound, chord label and miniature score.
- [ ] Refresh pending draft, confirm state, commit + next, export and re-import JSON.
- [ ] Play, loop, stop with Escape, audition repeatedly while transport runs.
- [ ] Import MIDI into target DAW; verify tracks, tempo and note timing.
- [ ] Keyboard focus and canvas arrow/Enter/Space selection.
Manual listening and physical touch should not be inferred from Node tests.

## Live browser QA
On the initial production candidate, the desktop browser rendered the arrangement and full Tonnetz. A real pointer tap created C major (C–G–E); the arrangement showed a pending draft and refreshed successfully. Commit + next stored the clip and selected bar 2. Play and Stop changed transport state and showed appropriate status. Visual inspection exposed an important flaw: phrase/commit actions were below the fold. The final build moves those actions immediately above the lattice, compacts the arrangement and scales the drawing area. The final production URL was reloaded and the new layout verified; temporary test clip was removed. Physical listening quality, physical touch-device QA, and DAW import still await manual checks.

## v4 UX passes (not yet deployed)
- Desktop windows at least 901 x 600 fit one screen with a larger lattice; phones show the editor first, with track buttons.
- Hovering names notes and triads. Play includes drafts; MIDI and JSON export committed clips only.
- Undo restores drafts after New sketch, Load demo, Open JSON and Commit (until reload).
- Project menu closes on outside click, Escape or choosing an item. One play/stop button. Clip settings precede track settings. A key names other tracks' faint lines. The note chips show on phones only.
- Still to check by hand: sound, physical touch, MIDI import into a DAW.
