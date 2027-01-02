// Room server for Down to the Rind. The host's game is still the referee; this only passes messages along,
// so nobody has to open a port. No packages needed: `node server.js`.
//   /host?v=2[&code=ABCDE&key=...]  host's control line. Gets "code ABCDE key", then "guest <token>" per friend
//   /join?v=2&c=ABCDE               a friend. Gets "ok" once the host has picked up, then game messages flow
//   /take?t=token                   the host's line to that friend
// v is Net.Ver in the game. Every version in VERS works, but a room only takes friends with the host's version. Add the number of a new one here before its release.
const http = require('http'), crypto = require('crypto');
const VERS = ['1', '2', '3', '4', '5', '6', '7', '8'], PORT = process.env.PORT || 8787, MAX = 4 << 20, QUEUE = 8 << 20, ROOMS = 300, GUESTS = 3, HOLD = +process.env.HOLD || 120000;
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ', rooms = new Map(), waiting = new Map(), tries = new Map();
const id = n => crypto.randomBytes(n).toString('hex');
function newCode() { let c; do { c = Array.from({ length: 5 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join(''); } while (rooms.has(c)); return c; }

/// One WebSocket. on.msg(data, isText), on.close()
class Line {
  constructor(sock, head) {
    this.sock = sock; this.buf = Buffer.alloc(0); this.parts = []; this.size = 0; this.text = false; this.open = true; this.seen = Date.now(); this.on = {}; all.add(this);
    sock.setNoDelay(true); sock.setTimeout(0); sock.on('data', d => this.feed(d)); sock.on('error', () => this.end()); sock.on('close', () => this.end()); if (head.length) setImmediate(() => this.feed(head));
  }
  feed(d) {
    if (!this.open) return; this.seen = Date.now(); this.chunks = this.chunks || []; this.chunks.push(d); this.have = (this.have || 0) + d.length; if (this.have < (this.need || 2)) return;
    let b = this.chunks.length === 1 ? d : Buffer.concat(this.chunks), o = 0; this.need = 2;
    while (this.open) {
      if (b.length - o < 2) break; const a = b[o], fin = a & 128, op = a & 15, masked = b[o + 1] & 128; let n = b[o + 1] & 127, h = 2;
      if (!masked || (a & 112)) return this.end(); // clients must mask; no extensions were agreed
      if (n === 126) { if (b.length - o < 4) break; n = b.readUInt16BE(o + 2); h = 4; } else if (n === 127) { if (b.length - o < 10) break; const big = b.readBigUInt64BE(o + 2); if (big > BigInt(MAX)) return this.end(); n = Number(big); h = 10; }
      if (n > MAX || (op > 7 && (n > 125 || !fin))) return this.end(); if (b.length - o < h + 4 + n) { this.need = h + 4 + n; break; }
      const m = b.subarray(o + h, o + h + 4), p = Buffer.from(b.subarray(o + h + 4, o + h + 4 + n)); for (let i = 0; i < n; i++) p[i] ^= m[i & 3]; o += h + 4 + n;
      if (op === 8) return this.end(); if (op === 9) { this.frame(10, p); continue; } if (op === 10) continue;
      if (op === 0 ? !this.parts.length : op > 2 || this.parts.length) return this.end(); if (op) this.text = op === 1;
      this.parts.push(p); this.size += n; if (this.size > MAX) return this.end();
      if (fin) { const w = this.parts.length === 1 ? p : Buffer.concat(this.parts); this.parts = []; this.size = 0; this.on.msg?.(w, this.text); }
    }
    b = b.subarray(o); this.chunks = b.length ? [b] : []; this.have = b.length;
  }
  frame(op, p) {
    if (!this.open) return; const n = p.length; let h; if (n < 126) h = Buffer.from([128 | op, n]); else if (n < 65536) { h = Buffer.alloc(4); h[0] = 128 | op; h[1] = 126; h.writeUInt16BE(n, 2); } else { h = Buffer.alloc(10); h[0] = 128 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
    this.sock.cork(); this.sock.write(h); this.sock.write(p); this.sock.uncork(); if (this.sock.writableLength > QUEUE) this.end(); // too slow to keep up
  }
  say(s) { this.frame(1, Buffer.from(s)); }
  end(why) { if (!this.open) return; if (why) this.say(why); this.frame(8, Buffer.alloc(0)); this.open = false; all.delete(this); this.sock.end(); setTimeout(() => this.sock.destroy(), 1000).unref(); this.on.close?.(); }
}
const all = new Set();

function host(line, q) {
  let r = rooms.get(q.get('code')); if (r && r.key === q.get('key')) { clearTimeout(r.gone); const old = r.line; r.line = line; if (old) old.end(); } // the same host, back after a dropped line
  else { if (rooms.size >= ROOMS) return line.end('busy'); r = { code: newCode(), key: id(12), v: q.get('v'), line, guests: new Set() }; rooms.set(r.code, r); }
  line.on.close = () => { if (r.line !== line) return; r.line = null; r.gone = setTimeout(() => rooms.delete(r.code), HOLD); };
  line.on.msg = (d, t) => { if (t && d.toString() === 'close') { rooms.delete(r.code); r.line = null; line.end(); } }; line.say('code ' + r.code + ' ' + r.key);
}
function join(line, q, ip) {
  const t = tries.get(ip) || { n: 0 }; if (t.n >= 20) return line.end('slow'); const r = rooms.get((q.get('c') || '').toUpperCase());
  if (!r || !r.line) { t.n++; tries.set(ip, t); return line.end('none'); } if (r.v !== q.get('v')) return line.end('old'); if (r.guests.size >= GUESTS) return line.end('full');
  const token = id(12), w = { line, room: r }; r.guests.add(line); waiting.set(token, w); w.timer = setTimeout(() => { if (waiting.delete(token)) line.end('none'); }, 10000);
  line.on.close = () => { r.guests.delete(line); clearTimeout(w.timer); waiting.delete(token); }; r.line.say('guest ' + token);
}
/// Passes game messages on, minus repeats, because the free plan counts every byte sent. It knows these three from Net.cs (the same in v=1, 2 and 3):
/// 3 State and 5 Foes come 20 times a second even when nothing moves. A repeat is held back, and sent just before the next change, so motion plays back the same.
/// 14 Tile is one piece of the melon, sent round and round. Some digging only reaches friends this way, so a changed piece always goes at once.
const STILL = 500, SAME = 180000;
function trim(to) {
  const last = new Map(), tiles = new Map(), pass = d => to.frame(2, d); return d => {
    const now = Date.now(), k = d[0];
    if (k === 14 && d.length === 1094) {
      const i = d.readInt32LE(1), h = crypto.createHash('sha1').update(d).digest('base64'), o = tiles.get(i); if (i < 0 || i >= 600) return pass(d);
      if (o && o.h === h && now - o.at < SAME) return; tiles.set(i, { h, at: now }); return pass(d);
    }
    const foes = k === 5 && d.length >= 6; if (!foes && !(k === 3 && d.length === 78)) return pass(d);
    const id = foes ? -1 : d[1], from = foes ? 5 : 6, o = last.get(id), same = o && d.subarray(from).equals(o.d.subarray(from)); // from: after the time stamp
    const still = foes || !(d.readFloatLE(30) || d.readFloatLE(34) || d.readFloatLE(38)); // a friend with speed is guessed ahead, so keep those coming
    if (same && still && now - o.at < STILL) { o.held = d; return; } if (o && o.held && !same) pass(o.held); last.set(id, { d, at: now }); pass(d);
  };
}
function take(line, q) {
  const w = waiting.get(q.get('t')); if (!w) return line.end('none'); waiting.delete(q.get('t')); clearTimeout(w.timer); const g = w.line;
  const up = trim(line), down = trim(g); g.on.msg = (d, t) => { if (!t) up(d); }; line.on.msg = (d, t) => { if (!t) down(d); };
  g.on.close = () => { w.room.guests.delete(g); line.end(); }; line.on.close = () => g.end(); g.say('ok');
}

const web = http.createServer((q, s) => { s.writeHead(200, { 'Content-Type': 'text/plain' }); s.end('Down to the Rind room server is awake.\n'); });
web.on('upgrade', (q, sock, head) => {
  sock.on('error', () => {}); const u = new URL(q.url, 'http://x'), key = q.headers['sec-websocket-key'], go = { '/host': host, '/join': join, '/take': take }[u.pathname];
  if (!key || !go || all.size > 2000) return sock.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
  const line = new Line(sock, head); if (u.pathname !== '/take' && !VERS.includes(u.searchParams.get('v'))) return line.end('old');
  go(line, u.searchParams, (q.headers['x-forwarded-for'] || sock.remoteAddress || '').split(',')[0].trim());
});
setInterval(() => { for (const l of all) if (Date.now() - l.seen > 60000) l.end(); else l.frame(9, Buffer.alloc(0)); }, 20000).unref(); setInterval(() => tries.clear(), 60000).unref();
web.listen(PORT, () => console.log('rooms on port ' + PORT));
