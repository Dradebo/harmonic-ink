# Driving Harmonic Ink from a chat

You need Python 3. In this folder:

```powershell
python connector.py serve
```

Open <http://localhost:8766> and leave both running. Ask for what you want in a Claude Code
session that has this folder, for example:

- "Eight bars in D dorian, 92 BPM, smooth voicing, walking down in the second half."
- "Take what I just played, put it on the melody at bar 5 and snap it to eighths."
- "Move the G in melody bar 2 up to A and push it slightly late."
- "Package this as 'first idea'."

The agent reads the song, sends actions to the open tab, and you see and hear them there.
One undo (Ctrl+Z, or ask) reverts one request.

## Commands

```
python connector.py state              the song, drums and takes as text
python connector.py help-actions       every action and its fields
python connector.py do actions.json    apply actions: all of them, or none
python connector.py play | stop | undo | redo | studio | surface
python connector.py package NAME       MIDI, JSON, Strudel code and notes
```

## Use from an ordinary Claude desktop chat (optional, not set up)

`python connector.py mcp` offers the same four operations as MCP tools. To use it, add an
entry like this to the Claude desktop app's MCP configuration, with the real path of a folder
you intend to keep, then restart the app. `serve` still has to be running.

```json
{"mcpServers": {"harmonic-ink": {"command": "python", "args": ["C:\\path\\to\\connector.py", "mcp"]}}}
```

## What is where

- The open tab holds the song. `connector-data/harmonic-ink.song.json` is a copy it keeps up to
  date; editing that file does not change the app. Use Project, Open JSON to load a file.
- `connector-data/exports/` holds packages.
- `connector-data/key` lets programs on this computer send instructions. Do not share or commit
  `connector-data`.
- With several tabs open, the one you touched last receives instructions. `localhost` and
  `127.0.0.1` are separate places with separate saved songs.

## Limits

- 4/4, up to 32 bars, four tracks, one drum bar that repeats.
- Velocity is saved and goes into MIDI, but the Strudel playback does not use it.
- MIDI packages do not include drums.
- Rewriting a drawn clip with an action turns it into written notes.
- Undo does not revert which saved sample a track uses.
- Notes longer than a bar are struck again at the bar line.
