# Architecture — 4.0

Static HTML, CSS and classic scripts that share one global scope. No build step.

## Scripts, in load order (dist/)

| File | Role |
|---|---|
| take.js | Pure functions for takes: real notes with start, length and velocity, snapping, bar splitting. |
| music.js | Pure music engine: chord naming, lattice geometry, voicing, clip to timed events, MIDI file. |
| pattern.js | Translates a project and drum grid into Strudel code. Validates every value it writes. |
| actions.js | Pure song actions for agents: parse musical terms, apply a batch to a copy, describe a song. |
| app.js | Studio: canvas editor, drafts, arrangement, undo, storage, built-in synth. |
| drums.js | Deterministic original PCM/WAV percussion generator, compatible with existing kit IDs. |
| hybrid.js | Strudel loading and playback, drum grid, own samples (IndexedDB). |
| play.js | Play surface: touch input, immediate sound, takes. |
| agent.js | The page's end of the local connector. Does nothing on a plain static host. |
| about.js | Licence and source links. |

`connector.py` serves `dist` and relays instructions to the open tab. `tests/` holds the checks.

## Song model

A project has `bars` (1–32), `bpm` (40–220), four layers (voice, octave, level, mute, solo, clips)
and a one-bar drum grid. A clip is either **drawn** (pitch classes and lattice shape; rhythm follows
the track type) or **written** (a `notes` list of MIDI number, start and length in beats, velocity),
optionally with a `name` such as a chord symbol. `music.js` turns both into the same timed events,
which feed playback, MIDI export and Strudel.

Drafts shadow committed clips until committed. Playback includes drafts; exports do not.
Songs, drafts and takes are in localStorage; sample audio is in IndexedDB.

## Playback

Strudel runs one cycle per bar. The app writes code from the song and evaluates it again after each
change. Written notes become weighted mini-notation with parallel lanes for overlaps. If Strudel
cannot load, a Web Audio scheduler plays instead (without drums or samples).

## Chat control

An agent sends a request to the connector with a key from `connector-data/key`. The open tab picks it
up, runs it and replies. A batch of actions applies completely or not at all and is one undo step.
The tab holds the song; the connector keeps a copy on disk.

The connector listens on 127.0.0.1 only, refuses other host names and origins, and never answers
cross-origin permission checks. The agent route rejects any request that comes from a browser.

## Not shared yet

The studio buttons change the song directly rather than through `actions.js`.
