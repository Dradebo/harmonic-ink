# Release notes

## 4.0 — Harmonic Ink × Strudel (2026-12-05, deployed)

- Layout and usability passes: one-screen desktop studio, editor first on phones, names on hover,
  undo that brings back drafts.
- Playback through Strudel, with live changes while playing.
- Drum grid with original procedural drum kits and custom samples saved in the browser.
- Play surface with takes: loop, keep, discard. Notes keep their own timing.
- Chat control through a local connector, with song actions written in musical terms.
- Released under the GNU AGPL, version 3 or later.

## 3.0

The drawing studio: Tonnetz editor, drafts, four-track arrangement, built-in synth, MIDI export.

## Run or deploy

Locally: `python connector.py serve`, then <http://localhost:8766>.

As a static site (for example on Vercel): deploy this folder. `vercel.json` publishes only `dist`.
The chat connector does not run there.

Production: <https://harmonic-ink.vercel.app/> (public, no sign-in required).

Release checks and deployment precautions:

- [x] Make [the repository](https://github.com/Dradebo/harmonic-ink) public, so the app's Source code link works.
- [x] Replaced unverified external drum recordings with original procedural percussion (see [NOTICE.md](NOTICE.md)).
- [ ] Do not upload `connector-data`; it holds your connector key and a copy of your song.
- [ ] For a private site, set Deployment Protection and check it from a private browser window.

## Updating the live site

1. Run both tests; they must pass: `node tests/workflow.cjs`, `python tests/connector_test.py`.
2. Note the current production deployment, to roll back to. Back up songs saved on the site.
3. Link the existing Vercel project (`vercel link`), deploy a preview (`vercel deploy`), check it, then
   `vercel deploy --prod`. The owner signs in; do not commit `.vercel`.
4. Check: the play surface opens first, `/play.js` and `/LICENSE.txt` load, `/connector.py` is not found,
   and a take can be kept.
5. Connecting the repository for automatic deployment, or making it public, needs the owner's yes.

Account and project identifiers are kept outside this repository, in the owner's private handoff
document.

## Moving songs

Browser storage belongs to one address. Commit drafts, choose Project, Save JSON, then Open JSON at
the new address. Imported samples have to be added again.

## Verification

Automated tests pass for the music logic, page workflow and connector. The play surface, Strudel
playback and chat control were exercised in a desktop browser, including a phone-sized window.
Not checked: sound quality, timing accuracy of takes played along with the song, physical touch
devices, or MIDI import into a DAW. The deployed production play surface was opened without sign-in; a chord gesture produced a take, and loop, stop and discard responded correctly.

## Known limits

Velocity is not applied in Strudel playback. MIDI export has no drums. Solo and mute remove tracks
from MIDI export. Drafts are not exported.
