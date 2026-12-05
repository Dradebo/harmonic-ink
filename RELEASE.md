# Release notes

## 4.0 — Harmonic Ink × Strudel (2026-12-05, not deployed)

- Layout and usability passes: one-screen desktop studio, editor first on phones, names on hover,
  undo that brings back drafts.
- Playback through Strudel, with live changes while playing.
- Drum grid and own samples, saved in the browser.
- Play surface with takes: loop, keep, discard. Notes keep their own timing.
- Chat control through a local connector, with song actions written in musical terms.
- Released under the GNU AGPL, version 3 or later.

## 3.0

The drawing studio: Tonnetz editor, drafts, four-track arrangement, built-in synth, MIDI export.

## Run or deploy

Locally: `python connector.py serve`, then <http://localhost:8766>.

As a static site (for example on Vercel): deploy this folder. `vercel.json` publishes only `dist`.
The chat connector does not run there.

Before other people use a deployed copy:

- [ ] Make [the repository](https://github.com/Dradebo/harmonic-ink) public, so the app's Source code link works.
- [ ] Confirm the terms of the drum samples (see [NOTICE.md](NOTICE.md)), or replace them.
- [ ] Do not upload `connector-data`; it holds your connector key and a copy of your song.
- [ ] For a private site, set Deployment Protection and check it from a private browser window.

## Moving songs

Browser storage belongs to one address. Commit drafts, choose Project, Save JSON, then Open JSON at
the new address. Imported samples have to be added again.

## Verification

Automated tests pass for the music logic, page workflow and connector. The play surface, Strudel
playback and chat control were exercised in a desktop browser, including a phone-sized window.
Not checked: sound quality, timing accuracy of takes played along with the song, physical touch
devices, MIDI import into a DAW, and a deployed copy of this version.

## Known limits

Velocity is not applied in Strudel playback. MIDI export has no drums. Solo and mute remove tracks
from MIDI export. Drafts are not exported.
