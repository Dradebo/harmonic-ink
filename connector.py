# SPDX-License-Identifier: AGPL-3.0-or-later
"""Local connector for Harmonic Ink. Standard library only.

    python connector.py serve              serve the app and wait for instructions
    python connector.py state              print the song as the open tab has it
    python connector.py do actions.json    apply a list of actions (or - for stdin)
    python connector.py play|stop|undo|redo|studio|surface
    python connector.py package NAME       save MIDI, JSON, Strudel code and notes
    python connector.py mcp                the same, as tools for an MCP client

It listens on this computer only. Instructions need the key in connector-data/key,
so a web page you visit cannot drive the app.
"""
import argparse
import base64
import hmac
import json
import os
import queue
import re
import secrets
import sys
import threading
import time
import urllib.error
import urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parent
CONTROLS = ('play', 'stop', 'undo', 'redo', 'studio', 'surface')
MAX_BODY = 4_000_000
POLL_SECONDS = 10


def write_atomic(path, data):
    temp = path.with_name(path.name + '.part')
    temp.write_bytes(data)
    os.replace(temp, path)


class Relay:
    """Hands one instruction at a time to the tab that was touched last."""

    def __init__(self, data):
        self.data = data
        self.key = secrets.token_urlsafe(32)
        self.jobs = queue.Queue()
        self.waiting = {}
        self.tabs = {}  # client -> (claimed, last seen)
        self.lock = threading.Lock()
        self.turn = threading.Lock()
        self.count = 0

    def seen(self, client, claimed):
        with self.lock:
            self.tabs[client] = (claimed, time.time())

    def active(self):
        with self.lock:
            live = {c: t for c, t in self.tabs.items() if time.time() - t[1] < POLL_SECONDS + 5}
            return max(live, key=lambda c: live[c][0]) if live else None

    def next_job(self, client):
        end = time.time() + POLL_SECONDS
        while time.time() < end:
            if self.active() == client:
                try:
                    return self.jobs.get(timeout=.25)
                except queue.Empty:
                    continue
            time.sleep(.25)
        return None

    def ask(self, request, timeout=30):
        with self.turn:
            if not self.active():
                return {'ok': False, 'error': 'No Harmonic Ink tab is connected. Open the app address printed by "serve" and keep it open.'}
            with self.lock:
                self.count += 1
                job = {'id': self.count, 'request': request}
                done = self.waiting[self.count] = {'event': threading.Event(), 'result': None}
            self.jobs.put(job)
            answered = done['event'].wait(timeout)
            with self.lock:
                self.waiting.pop(job['id'], None)
            if answered:
                return done['result']
            while not self.jobs.empty():
                self.jobs.get_nowait()
            return {'ok': False, 'error': 'The tab did not answer in time. Check the song before repeating the instruction.'}

    def answer(self, job_id, result):
        with self.lock:
            done = self.waiting.get(job_id)
        if done:
            done['result'] = result
            done['event'].set()

    def save_package(self, name, files):
        folder = self.data / 'exports' / (re.sub(r'[^A-Za-z0-9 _-]', '', name).strip()[:60] or 'song')
        base, n = folder, 1
        while folder.exists():
            n += 1
            folder = base.with_name(f'{base.name} {n}')
        folder.mkdir(parents=True)
        (folder / 'song.mid').write_bytes(base64.b64decode(files['midi']))
        (folder / 'song.json').write_text(files['json'], encoding='utf-8')
        (folder / 'song.strudel.js').write_text(files['strudel'], encoding='utf-8')
        (folder / 'notes.txt').write_text(files['text'], encoding='utf-8')
        return folder


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, relay, **kwargs):
        self.relay = relay
        super().__init__(*args, **kwargs)

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def reply(self, status, value):
        body = json.dumps(value).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def local_host(self):
        """Refuses other host names, so a web page cannot reach us through its own domain."""
        port = self.server.server_address[1]
        return self.headers.get('Host') in (f'localhost:{port}', f'127.0.0.1:{port}')

    def from_app(self):
        # The custom header cannot be sent cross-site without a permission check that we never grant.
        origin = self.headers.get('Origin')
        return self.headers.get('X-HI-App') == '1' and origin in (None, 'http://' + self.headers.get('Host', ''))

    def body(self):
        length = int(self.headers.get('Content-Length') or 0)
        if not 0 < length <= MAX_BODY:
            raise ValueError('bad length')
        value = json.loads(self.rfile.read(length))
        if not isinstance(value, dict):
            raise ValueError('not an object')
        return value

    def do_GET(self):
        if not self.local_host():
            return self.reply(403, {'error': 'refused'})
        url = urlsplit(self.path)
        if not url.path.startswith('/app/'):
            return super().do_GET()
        if not self.from_app():
            return self.reply(403, {'error': 'refused'})
        if url.path == '/app/hello':
            return self.reply(200, {'connector': 'harmonic-ink'})
        if url.path == '/app/next':
            query = parse_qs(url.query)
            client = query.get('client', [''])[0][:40]
            try:
                claimed = float(query.get('claimed', ['0'])[0])
            except ValueError:
                claimed = 0.0
            self.relay.seen(client, claimed)
            job = self.relay.next_job(client) or {}
            self.relay.seen(client, claimed)
            return self.reply(200, {**job, 'active': self.relay.active() == client})
        return self.reply(404, {'error': 'unknown'})

    def do_POST(self):
        if not self.local_host():
            return self.reply(403, {'error': 'refused'})
        path = urlsplit(self.path).path
        if path == '/agent':
            given = (self.headers.get('X-HI-Key') or '').encode()
            if self.headers.get('Origin') is not None or not hmac.compare_digest(given, self.relay.key.encode()):
                return self.reply(403, {'ok': False, 'error': 'refused'})
        elif not (path.startswith('/app/') and self.from_app()):
            return self.reply(403, {'error': 'refused'})
        try:
            value = self.body()
            if path == '/agent':
                result = self.relay.ask(value)
                if value.get('op') == 'package' and result.get('ok'):
                    folder = self.relay.save_package(str(value.get('name', 'song')), result['files'])
                    result = {'ok': True, 'text': f'Saved MIDI, JSON, Strudel code and notes to {folder}'}
                return self.reply(200, result)
            if path == '/app/result':
                self.relay.answer(value['id'], value['result'])
                return self.reply(200, {})
            if path == '/app/song':
                if value.get('client') != self.relay.active():
                    return self.reply(409, {'error': 'another tab is active'})
                write_atomic(self.relay.data / 'harmonic-ink.song.json', json.dumps(value['project'], indent=1).encode())
                return self.reply(200, {})
        except (ValueError, KeyError, TypeError):
            return self.reply(400, {'ok': False, 'error': 'bad request'})
        return self.reply(404, {'error': 'unknown'})


def make_server(port, data, app=ROOT / 'dist'):
    data.mkdir(parents=True, exist_ok=True)
    relay = Relay(data)
    server = ThreadingHTTPServer(('127.0.0.1', port), partial(Handler, directory=str(app), relay=relay))
    server.daemon_threads = True
    # Written only after the port is ours, so a second copy cannot replace a running one's key.
    write_atomic(data / 'key', json.dumps({'port': server.server_address[1], 'key': relay.key}).encode())
    return server


def call(data, request):
    try:
        info = json.loads((data / 'key').read_text(encoding='utf-8'))
        web = urllib.request.Request(f"http://127.0.0.1:{info['port']}/agent", json.dumps(request).encode(),
                                     {'Content-Type': 'application/json', 'X-HI-Key': info['key']})
        # No proxy: this must never leave the computer.
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(web, timeout=45) as reply:
            return json.load(reply)
    except (OSError, ValueError, KeyError, urllib.error.URLError):
        return {'ok': False, 'error': 'The connector is not running. Start it with: python connector.py serve'}


ACTION_HELP = """Apply actions to the song open in Harmonic Ink. All succeed or none do, and one undo reverts the call.
Tracks: harmony, melody, loop, bass. Bars count from 1. 4/4 only. Actions:
{"action":"newSong"} | {"action":"set","bpm":84,"bars":16}
{"action":"track","track":"bass","instrument":"felt|glass|warm|pluck|bass","octave":2,"level":70,"mute":false,"solo":false,"sample":"name or empty"}
{"action":"chords","bar":1,"chords":["Am7","Dm7 G7","Cmaj7"],"voicing":"close|spread|first|second|smooth","gate":0.95} (add "key":"A minor" to use Roman numerals)
{"action":"arpeggio","bar":1,"chords":[...],"rate":"e","shape":"up|down|updown"} | {"action":"bassline","bar":1,"chords":[...],"style":"root|root-fifth|octaves"}
{"action":"notes","track":"melody","bar":1,"notes":"E5:q G5:e r:e [C4 E4]:h | A5@1+0.5 C6@2.5+1.5v0.6"}
{"action":"drums","kit":909,"rows":{"kick":"x...x...x...x...","snare":"....x.......x..."},"clear":false}
{"action":"edit","track":"melody","bar":2,"pitch":"G5","beat":3,"toPitch":"A5","toBeat":3.5,"nudge":0.02,"length":0.5,"velocity":0.6,"remove":false}
{"action":"transpose","semitones":-2,"track":"all","bars":[1,8]} | {"action":"quantize","grid":"1/16","strength":0.7} | {"action":"swing","amount":0.62,"unit":"1/8"}
{"action":"copy","bars":[1,4],"to":5,"times":1,"track":"all"} | {"action":"clear","track":"melody","bars":[5,8]}
{"action":"keepTake","take":2,"track":"melody","bar":1,"snap":"1/16"}"""

TOOLS = [
    {'name': 'harmonic_ink_state', 'description': 'Read the song, drums and takes from the open Harmonic Ink tab. Call before changing anything.',
     'inputSchema': {'type': 'object', 'properties': {}}},
    {'name': 'harmonic_ink_apply', 'description': ACTION_HELP,
     'inputSchema': {'type': 'object', 'properties': {'actions': {'type': 'array', 'items': {'type': 'object'}}}, 'required': ['actions']}},
    {'name': 'harmonic_ink_control', 'description': 'Play, stop, undo, redo, or switch between the studio and the play surface.',
     'inputSchema': {'type': 'object', 'properties': {'command': {'type': 'string', 'enum': list(CONTROLS)}}, 'required': ['command']}},
    {'name': 'harmonic_ink_package', 'description': 'Save the committed song as MIDI, JSON, Strudel code and readable notes in a new folder.',
     'inputSchema': {'type': 'object', 'properties': {'name': {'type': 'string'}}, 'required': ['name']}},
]


def mcp(data, lines=None, out=None):
    """A minimal MCP server over standard input and output."""
    lines, out = lines or sys.stdin, out or sys.stdout
    ops = {'harmonic_ink_state': 'state', 'harmonic_ink_apply': 'apply', 'harmonic_ink_control': 'control', 'harmonic_ink_package': 'package'}
    for line in lines:
        try:
            message = json.loads(line)
        except ValueError:
            continue
        method, ident = message.get('method'), message.get('id')
        if ident is None:
            continue
        params = message.get('params') or {}
        response = {'jsonrpc': '2.0', 'id': ident}
        if method == 'initialize':
            response['result'] = {'protocolVersion': params.get('protocolVersion', '2025-06-18'), 'capabilities': {'tools': {}},
                                  'serverInfo': {'name': 'harmonic-ink', 'version': '1'}}
        elif method == 'ping':
            response['result'] = {}
        elif method == 'tools/list':
            response['result'] = {'tools': TOOLS}
        elif method == 'tools/call' and params.get('name') in ops:
            result = call(data, {**(params.get('arguments') or {}), 'op': ops[params['name']]})
            response['result'] = {'content': [{'type': 'text', 'text': result.get('text') or result.get('error', 'Done')}], 'isError': not result.get('ok')}
        else:
            response['error'] = {'code': -32601, 'message': 'Unknown method'}
        out.write(json.dumps(response) + '\n')
        out.flush()


def main():
    for stream in (sys.stdin, sys.stdout):
        stream.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser(description='Harmonic Ink local connector')
    parser.add_argument('command', choices=('serve', 'state', 'do', 'package', 'mcp', 'help-actions') + CONTROLS)
    parser.add_argument('argument', nargs='?')
    parser.add_argument('--port', type=int, default=8766)
    parser.add_argument('--data', type=Path, default=ROOT / 'connector-data')
    args = parser.parse_args()
    if args.command == 'serve':
        server = make_server(args.port, args.data)
        print(f'Harmonic Ink: http://localhost:{args.port}\nKeep this running. Press Ctrl+C to stop.', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        return 0
    if args.command == 'mcp':
        mcp(args.data)
        return 0
    if args.command == 'help-actions':
        print(ACTION_HELP)
        return 0
    if args.command == 'state':
        request = {'op': 'state'}
    elif args.command == 'do':
        if not args.argument:
            parser.error('do needs a JSON file, or - for stdin')
        text = sys.stdin.read() if args.argument == '-' else Path(args.argument).read_text(encoding='utf-8-sig')
        request = {'op': 'apply', 'actions': json.loads(text.lstrip('﻿'))}
    elif args.command == 'package':
        request = {'op': 'package', 'name': args.argument or 'song'}
    else:
        request = {'op': 'control', 'command': args.command}
    result = call(args.data, request)
    print(result.get('text') or result.get('error', 'Done'))
    return 0 if result.get('ok') else 1


if __name__ == '__main__':
    sys.exit(main())
