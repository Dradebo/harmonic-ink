# Harmonic Ink × Strudel

A browser instrument for composing on a Tonnetz, a triangular lattice where neighbouring notes are
related by fifths and thirds. Play it, keep what you like, refine it in an arrangement, or describe
a change in a chat and watch it happen.

**[Open the live studio](https://harmonic-ink.vercel.app/)** — no account required. The hosted version works without the local chat connector.

![The studio: a four-track arrangement above the Tonnetz editor](docs/studio.jpg)

## Author

Created and directed by **Atibuni Sean Hillary**. The design idea throughout: playing comes first, only
the ideas worth keeping move into the arrangement, and a collaborator in the chat helps with the hard
part of getting them out. Code written with AI assistance; [AUTHORS.md](AUTHORS.md) says who did what.

## What it does

- **Play surface.** Touch a note or a triangle to hear it. What you play is captured as a take, which
  you can loop, keep or discard.
- **Studio.** Four tracks (harmony, melody, loop, bass), up to 32 bars, drawn on the lattice.
- **Drums and samples.** A 16-step grid, original synthesized drum kits, and your own recordings saved in the browser.
- **Sound** through [Strudel](https://strudel.cc), with a built-in synth if it cannot load.
- **Chat control.** A local connector lets an AI agent read and edit the open song using musical
  terms: chord symbols, Roman numerals, note lengths, voice leading, swing. See [CONNECTOR.md](CONNECTOR.md).
- **Export** to MIDI and JSON.

## Run it

There is no build step. With Python 3:

```sh
python connector.py serve
```

Then open <http://localhost:8766>. Without the chat connector, any static server will do:
`python -m http.server 8080 --directory dist`. The first Play needs a connection to load Strudel.

## How it is built

Plain HTML, CSS and JavaScript, Web Audio, and a standard-library Python server for the connector.
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains the parts.

## Tests

```sh
node tests/workflow.cjs
python tests/connector_test.py
```

The first checks the music logic and the page workflow against a stand-in for the browser. The second
checks the connector, including what it refuses. Neither judges how anything sounds.

## Status

A working prototype. Not yet done: velocity in Strudel playback, drums in MIDI export, time signatures
other than 4/4, systematic testing on touch devices, and checking MIDI import in a range of DAWs.
Release notes are in [RELEASE.md](RELEASE.md).

## Licence

[GNU AGPL, version 3 or later](LICENSE). Third-party notices are in [NOTICE.md](NOTICE.md).
