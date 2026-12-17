import { randomBytes, createHash, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';

const rnd = (n) => randomBytes(n).toString('base64url');
const sha = (s) => createHash('sha256').update(String(s)).digest();
export const same = (a, b) => timingSafeEqual(sha(a), sha(b));
const kdf = (pw, salt) => scryptSync(String(pw), salt, 32).toString('hex');

export function createStore(file, now = Date.now) {
  const db = file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { rooms: {}, links: {} };
  const save = () => {
    if (!file) return;
    writeFileSync(file + '.tmp', JSON.stringify(db), { mode: 0o600 });
    renameSync(file + '.tmp', file);
  };
  const room = (id) => Object.hasOwn(db.rooms, id) ? db.rooms[id] : null;
  return {
    room,
    createRoom({ name = 'Sala', max = 1 } = {}) {
      if (!Number.isInteger(max) || max < 1 || max > 4) throw new Error('max: 1 a 4');
      const id = rnd(9);
      db.rooms[id] = { name: String(name).slice(0, 80), max, enabled: true };
      save();
      return { id, ...db.rooms[id] };
    },
    setEnabled(id, enabled) {
      if (!room(id)) return false;
      db.rooms[id].enabled = enabled === true; save(); return true;
    },
    // ttlSeconds ausente = link permanente
    createLink(roomId, { ttlSeconds, password } = {}) {
      if (!room(roomId)) return null;
      if (ttlSeconds !== undefined && !(ttlSeconds > 0)) throw new Error('ttlSeconds inválido');
      const id = rnd(9), secret = rnd(32), salt = rnd(16);
      db.links[id] = {
        roomId, hash: sha(secret).toString('hex'),
        expires: ttlSeconds ? now() + ttlSeconds * 1000 : null,
        ...(password ? { salt, pw: kdf(password, salt) } : {}),
      };
      save();
      return { id, roomId, secret, expires: db.links[id].expires };
    },
    revoke(id) {
      if (!Object.hasOwn(db.links, id)) return false;
      delete db.links[id]; save(); return true;
    },
    verify(roomId, secret, password) {
      const hash = sha(secret).toString('hex');
      const hit = Object.entries(db.links).find(([, l]) => l.roomId === roomId && l.hash === hash);
      if (!hit || !room(roomId)?.enabled) return null;
      const [linkId, l] = hit;
      if (l.expires && now() >= l.expires) return null;
      if (l.pw && kdf(password ?? '', l.salt) !== l.pw) return null;
      return { linkId, room: room(roomId) };
    },
  };
}
