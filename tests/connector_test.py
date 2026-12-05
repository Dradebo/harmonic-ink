# SPDX-License-Identifier: AGPL-3.0-or-later
"""Run with: python tests/connector_test.py"""
import base64
import http.client
import io
import json
import sys
import tempfile
import threading
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import connector  # noqa: E402

with tempfile.TemporaryDirectory() as temp:
    data = Path(temp)
    connector.POLL_SECONDS = 1
    server = connector.make_server(0, data)
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    key = json.loads((data / 'key').read_text())['key']
    app = {'X-HI-App': '1'}

    def hit(method, path, headers=None, body=None):
        c = http.client.HTTPConnection('127.0.0.1', port, timeout=20)
        c.request(method, path, None if body is None else json.dumps(body), headers or {})
        r = c.getresponse()
        raw = r.read()
        c.close()
        return r.status, raw

    assert hit('GET', '/index.html')[0] == 200
    assert hit('GET', '/app/hello', app)[0] == 200
    assert hit('GET', '/app/hello')[0] == 403, 'app routes need the app header'
    assert hit('GET', '/app/hello', {**app, 'Origin': 'http://evil.example'})[0] == 403
    assert hit('GET', '/index.html', {'Host': 'evil.example'})[0] == 403, 'foreign host name'
    assert hit('POST', '/agent', {}, {'op': 'state'})[0] == 403
    assert hit('POST', '/agent', {'X-HI-Key': 'wrong'}, {'op': 'state'})[0] == 403
    assert hit('POST', '/agent', {'X-HI-Key': key, 'Origin': f'http://localhost:{port}'}, {'op': 'state'})[0] == 403, 'browsers may not instruct'
    for secret in ('/../connector-data/key', '/%2e%2e/connector.py', '/connector.py'):
        assert hit('GET', secret)[0] == 404, secret
    print('PASS: refuses other hosts, other origins, missing key; serves only the app folder')

    assert 'No Harmonic Ink tab' in connector.call(data, {'op': 'state'})['error']

    stop = threading.Event()

    def tab(name, claimed):
        while not stop.is_set():
            job = json.loads(hit('GET', f'/app/next?client={name}&claimed={claimed}', app)[1])
            if job.get('id'):
                op = job['request']['op']
                result = {'ok': True, 'text': f'{name} did {op}'}
                if op == 'package':
                    result = {'ok': True, 'files': {'midi': base64.b64encode(b'MThd').decode(), 'json': '{}', 'strudel': '', 'text': 'x'}}
                hit('POST', '/app/result', app, {'id': job['id'], 'result': result})

    for name, claimed in (('old', 1), ('new', 2)):
        threading.Thread(target=tab, args=(name, claimed), daemon=True).start()
    threading.Event().wait(.5)
    for _ in range(3):
        assert connector.call(data, {'op': 'state'}) == {'ok': True, 'text': 'new did state'}
    assert hit('POST', '/app/song', app, {'client': 'old', 'project': {'bpm': 1}})[0] == 409
    assert hit('POST', '/app/song', app, {'client': 'new', 'project': {'bpm': 99}})[0] == 200
    assert json.loads((data / 'harmonic-ink.song.json').read_text()) == {'bpm': 99}
    for _ in range(2):
        reply = connector.call(data, {'op': 'package', 'name': '../../My song!'})
        assert reply['ok'], reply
    assert sorted(p.name for p in (data / 'exports').iterdir()) == ['My song', 'My song 2']
    assert (data / 'exports' / 'My song' / 'song.mid').read_bytes() == b'MThd'
    print('PASS: instructions reach the last-touched tab; song file and packages are written inside the data folder')

    lines = [{'jsonrpc': '2.0', 'id': 1, 'method': 'initialize', 'params': {}}, {'jsonrpc': '2.0', 'method': 'notifications/initialized'},
             {'jsonrpc': '2.0', 'id': 2, 'method': 'tools/list'},
             {'jsonrpc': '2.0', 'id': 3, 'method': 'tools/call', 'params': {'name': 'harmonic_ink_apply', 'arguments': {'actions': []}}},
             {'jsonrpc': '2.0', 'id': 4, 'method': 'tools/call', 'params': {'name': 'nope'}}]
    out = io.StringIO()
    connector.mcp(data, [json.dumps(x) for x in lines] + ['not json'], out)
    got = [json.loads(x) for x in out.getvalue().splitlines()]
    assert [g['id'] for g in got] == [1, 2, 3, 4]
    assert [t['name'] for t in got[1]['result']['tools']] == ['harmonic_ink_state', 'harmonic_ink_apply', 'harmonic_ink_control', 'harmonic_ink_package']
    assert got[2]['result']['content'][0]['text'] == 'new did apply' and got[2]['result']['isError'] is False
    assert got[3]['error']['code'] == -32601
    print('PASS: MCP handshake, tool list and tool call')
    stop.set()
    threading.Event().wait(1.5)
    server.shutdown()
    server.server_close()
