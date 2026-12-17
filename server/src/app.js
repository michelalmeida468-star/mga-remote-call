import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { readFileSync } from 'node:fs';
import { same } from './store.js';

const page = (f) => readFileSync(new URL(`../../web/${f}`, import.meta.url));
const files = { '/': ['text/html; charset=utf-8', page('index.html')], '/app.js': ['text/javascript', page('app.js')] };

export function createApp({ store, adminToken, trustProxy = false, iceServers = [] }) {
  if (!adminToken || adminToken.length < 24) throw new Error('ADMIN_TOKEN: mínimo 24 caracteres');
  const fails = new Map(), hosts = new Map(), guests = new Map();
  const ipOf = (req) => (trustProxy && req.headers['x-forwarded-for']?.split(',').pop().trim()) || req.socket.remoteAddress;
  const blocked = (ip) => { const f = fails.get(ip); return f && f.until > Date.now() && f.n >= 10; };
  const fail = (ip) => {
    const f = fails.get(ip);
    if (f && f.until > Date.now()) f.n++; else fails.set(ip, { n: 1, until: Date.now() + 60000 });
  };
  const send = (ws, msg) => ws?.readyState === 1 && ws.send(JSON.stringify(msg));
  const kick = (test) => { for (const g of guests.values()) if (test(g)) g.ws.close(4003, 'removido'); };

  const server = createServer(async (req, res) => {
    const reply = (code, body) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(body ?? {}));
    const file = req.method === 'GET' && Object.hasOwn(files, req.url) && files[req.url];
    if (file) return res.writeHead(200, { 'content-type': file[0], 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'" }).end(file[1]);
    const ip = ipOf(req);
    if (blocked(ip)) return reply(429);
    if (!same(req.headers.authorization ?? '', `Bearer ${adminToken}`)) { fail(ip); return reply(401); }
    try {
      let raw = '';
      for await (const c of req) { raw += c; if (raw.length > 4096) return reply(413); }
      const body = raw ? JSON.parse(raw) : {};
      const [, a, id, b] = req.url.split('/');
      if (req.method === 'POST' && a === 'rooms' && !id) return reply(201, store.createRoom(body));
      if (req.method === 'POST' && a === 'rooms' && b === 'links') {
        const link = store.createLink(id, body);
        return reply(link ? 201 : 404, link);
      }
      if (req.method === 'PATCH' && a === 'rooms') {
        if (!store.setEnabled(id, body.enabled)) return reply(404);
        if (body.enabled !== true) kick((g) => g.roomId === id);
        return reply(200);
      }
      if (req.method === 'DELETE' && a === 'links') {
        if (!store.revoke(id)) return reply(404);
        kick((g) => g.linkId === id);
        return reply(200);
      }
      reply(404);
    } catch { reply(400); }
  });

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });
  wss.on('connection', (ws, req) => {
    const ip = ipOf(req);
    let me = null;
    const timer = setTimeout(() => ws.close(4001, 'tempo esgotado'), 10000);
    ws.on('error', () => {});
    ws.on('message', (data) => {
      let m;
      try { m = JSON.parse(data); } catch { return ws.close(4000, 'mensagem inválida'); }
      if (!m || typeof m !== 'object') return ws.close(4000, 'mensagem inválida');
      if (!me) {
        if (blocked(ip)) return ws.close(4029, 'muitas tentativas');
        if (m.type === 'host' && same(m.token ?? '', adminToken) && store.room(m.room)) {
          hosts.get(m.room)?.close(4002, 'substituído');
          hosts.set(m.room, ws);
          me = { role: 'host', roomId: m.room };
          const peers = [...guests].filter(([, g]) => g.roomId === m.room).map(([id, g]) => ({ id, name: g.name }));
          send(ws, { type: 'ready', peers });
        } else if (m.type === 'join') {
          const ok = store.verify(m.room, m.secret, m.password);
          if (!ok) { fail(ip); return ws.close(4001, 'acesso negado'); }
          if ([...guests.values()].filter((g) => g.roomId === m.room).length >= ok.room.max) return ws.close(4008, 'sala cheia');
          me = { role: 'guest', id: randomUUID(), roomId: m.room };
          const name = String(m.name ?? 'Convidado').slice(0, 60);
          guests.set(me.id, { ws, roomId: m.room, linkId: ok.linkId, name });
          send(ws, { type: 'joined', id: me.id, iceServers });
          send(hosts.get(m.room), { type: 'peer-joined', id: me.id, name });
        } else { fail(ip); return ws.close(4001, 'acesso negado'); }
        return clearTimeout(timer);
      }
      if (me.role === 'guest') {
        if (m.type === 'signal') send(hosts.get(me.roomId), { type: 'signal', from: me.id, data: m.data });
        return;
      }
      const g = guests.get(m.to);
      if (g?.roomId !== me.roomId) return;
      if (m.type === 'signal') send(g.ws, { type: 'signal', data: m.data });
      if (m.type === 'kick') g.ws.close(4003, 'removido');
    });
    ws.on('close', () => {
      clearTimeout(timer);
      if (me?.role === 'guest') {
        guests.delete(me.id);
        send(hosts.get(me.roomId), { type: 'peer-left', id: me.id });
      } else if (me && hosts.get(me.roomId) === ws) hosts.delete(me.roomId);
    });
  });
  return server;
}
