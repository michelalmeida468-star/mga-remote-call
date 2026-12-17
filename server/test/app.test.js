import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
import { createStore } from '../src/store.js';
import { createApp } from '../src/app.js';

test('expiração, senha, sala desabilitada', () => {
  let t = 0;
  const s = createStore(null, () => t);
  const r = s.createRoom();
  const l = s.createLink(r.id, { ttlSeconds: 10, password: 'abc' });
  assert.ok(s.verify(r.id, l.secret, 'abc'));
  assert.equal(s.verify(r.id, l.secret, 'x'), null);
  s.setEnabled(r.id, false);
  assert.equal(s.verify(r.id, l.secret, 'abc'), null);
  s.setEnabled(r.id, true);
  t = 10000;
  assert.equal(s.verify(r.id, l.secret, 'abc'), null);
});

test('entrada, sinalização, limite e revogação', async (t) => {
  const token = 'x'.repeat(32);
  const server = createApp({ store: createStore(null), adminToken: token });
  server.listen(0); await once(server, 'listening');
  const all = [];
  t.after(() => { all.forEach((w) => w.terminate()); server.close(); });
  const base = `127.0.0.1:${server.address().port}`;
  const api = async (method, path, body) => (await fetch(`http://${base}${path}`, {
    method, body: body && JSON.stringify(body), headers: { authorization: `Bearer ${token}` } })).json();
  const open = async (hello) => {
    const ws = new WebSocket(`ws://${base}/ws`); all.push(ws);
    await once(ws, 'open'); ws.send(JSON.stringify(hello)); return ws;
  };
  const next = async (ws) => JSON.parse((await once(ws, 'message'))[0]);

  const room = await api('POST', '/rooms', { max: 1 });
  const link = await api('POST', `/rooms/${room.id}/links`, {});
  const host = await open({ type: 'host', room: room.id, token });
  assert.equal((await next(host)).type, 'ready');
  const joined = next(host);
  const join = { type: 'join', room: room.id, secret: link.secret };
  const guest = await open(join);
  const { id } = await next(guest);
  assert.equal((await joined).id, id);
  const got = next(host);
  guest.send(JSON.stringify({ type: 'signal', data: 'offer' }));
  assert.equal((await got).data, 'offer');
  const full = await open(join);
  assert.equal((await once(full, 'close'))[0], 4008);
  const closed = once(guest, 'close');
  await api('DELETE', `/links/${link.id}`);
  assert.equal((await closed)[0], 4003);
  const again = await open(join);
  assert.equal((await once(again, 'close'))[0], 4001);
});
