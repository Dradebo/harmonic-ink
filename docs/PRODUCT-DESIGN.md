# Harmonic Ink — composition instrument design
2026-12-05 | v2 workflow candidate

## Research and decisions
- https://github.com/andremichelle/openDAW — browser host and SDK; AGPL/commercial licensing decision required before integration. Evaluate in a future spike, not embed a full DAW now.
- https://github.com/ryohey/signal — browser MIDI editor, multitrack note views, SoundFont playback, Standard MIDI interchange.
- https://manual.ardour.org/working-with-regions/region-editor/ — arrangement and selected region editor; region audition/loop, draw/edit tools, ghost notes.
- https://github.com/codedot/tonnetz — MIT interactive pitch lattice; note/triad illumination and MIDI flow; no copied source.
- https://github.com/gitstq/HarmonicGrid — direct browser geometry/sequencer precedent. Reference for track mute/solo, transformations, scale and MIDI/WAV export; license review before code reuse.
- https://github.com/im9/oedipa — source-available MIDI effect; deterministic harmonic walks, expressive rhythm and host clock. Reference only.

## Product boundary
An instrument/phrase editor, not full DAW. Keep existing geometry and MIDI output. Audio preview is replaceable. For future host integration, export a standard list of timed MIDI events from the gesture model. No VST claims. No source copied from references.

## Primary task
Start transport or audition; find a chord on Tonnetz; draw a progression or melody; hear it; capture into selected clip; make variations; stack layers; loop; export MIDI. Discovery must not overwrite arrangement. Drafts are held per selected slot until explicit commit/discard. Track type and selected bar visible, no marketing hero or scrolling between editor and transport. Color = track, selection = outline, playback = playhead. Clip label and note glyphs must reflect real event data.

## States & interactions
Empty slot → draft → audition → commit → placed clip. Clicking another slot preserves pending drafts in memory. Discard restores committed clip. Copy / paste / duplicate committed clips; undo/redo history; clear committed slot explicitly. Journey: drag through adjacent triangle interiors; ordered triads quantized across the bar. Chord: tap triangle, draw enclosing shape. Melody & bass: note path, loop: arpeggio. Clip inspector offers register, gate and voicing; non-destructive draft modifications. Preview current draft independently. Arrangement transport loops committed clips and highlights playing notes, timeline shows playhead. Keyboard access with arrow keys/Enter/Space for note path; global shortcuts outside input fields. Mobile timeline scrolls locally.

## Acceptance gates
1. Opening screen shows transport, bars, selected clip and canvas; no tall intro.
2. Tap a triangle → correct chord draft; timeline remains empty until Commit. Discard leaves previous clip intact.
3. Drag a chord journey across triangles → multiple ordered identified chords, each distinct time segment; MIDI matches preview structure.
4. Draw melodic line → sequence of pitch classes in stroke order.
5. Commit then duplicate to next bar; undo/redo works; selected clip remains visible.
6. Play/pause/stop and playhead update; playback note visualization; no stale held notes.
7. Project save/load preserves legacy v1 format plus new optional clip fields. Export MIDI tempo and tracks.
8. Test geometry, note event timing, UI interaction and viewport. Verification limits noted; actual sound quality and physical touch need listening/device test.

## Verification
Automated DOM-contract test: `node tests/workflow.cjs` passes draft/commit/discard, chord journey, melody trace, persistence, duplicate/undo/redo, geometry and MIDI chunk structure. Supplemental engine checks passed journey timing, gate, inversion and solo. This is not a real-browser visual or listening test. The managed browser QA tool was not available during the revision; verify on desktop and physical touch before treating this candidate as release-ready.

## v3 refinement
The approved v2 composition workflow is retained. The v3 release makes draft content visibly distinct in the arrangement, keeps pending drafts locally through a refresh, adds a commit-and-advance command, exposes the demo on an empty project, refines visual hierarchy and separates track/clip settings. Audition and transport voice groups are managed separately. See UX-RELEASE.md for the detailed polish audit and acceptance checks.
