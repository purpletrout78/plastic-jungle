import type { Peer, DataConnection } from 'peerjs';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PRE = 'plasticjungle-modes1-', OPEN_ROOMS = 6;
export const makeCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => ABC[b % ABC.length]).join('');
const local = new URLSearchParams(location.search).get('peer'); // ?peer=localhost:9000 points tests at a broker of their own
const opts = () => { const base: any = { debug: 0, config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] } }; if (local) { const [host, port] = local.split(':'); Object.assign(base, { host, port: +port, path: '/', secure: false }); } return base; };
export const MAX_GUESTS = 3;

/** PeerJS introduces the browsers; after that every message goes straight between them. One browser hosts. */
export class Net {
  role: 'solo' | 'host' | 'client' = 'solo'; code = ''; private peer: Peer | null = null; private conns = new Map<string, DataConnection>(); private gen = 0; private rate = new Map<string, number>(); private heard = new Map<string, number>(); private checked = 0;
  onJoin = (_id: string, _name: string) => {}; onLeave = (_id: string) => {}; onMsg = (_id: string, _m: any) => {}; onLost = () => {};
  get count() { return this.conns.size; }
  get guests() { return [...this.conns.keys()]; }
  private async open(id?: string) { const { Peer } = await import('peerjs'); return new Promise<Peer>((ok, no) => { const p = id ? new Peer(PRE + id, opts()) : new Peer(opts()), t = setTimeout(() => { p.destroy(); no(new Error('timeout')); }, 9000); p.once('open', () => { clearTimeout(t); ok(p); }); p.once('error', (e: any) => { clearTimeout(t); p.destroy(); no(e); }); }); }
  /** Opens a room. A public room takes one of a few known names, so Quick match can find it without a server of ours. */
  async host(publicRoom: boolean) {
    const gen = ++this.gen; this.shut(); let p: Peer | null = null, code = ''; const tries = publicRoom ? Array.from({ length: OPEN_ROOMS }, (_, i) => 'OPEN' + (i + 1)) : [makeCode(), makeCode()];
    for (const c of tries) { try { p = await this.open(c); code = c; break; } catch (e: any) { if (e?.type !== 'unavailable-id') throw e; } if (gen !== this.gen) return ''; } if (!p) throw new Error('rooms full'); if (gen !== this.gen) { p.destroy(); return ''; }
    this.peer = p; this.role = 'host'; this.code = code; p.on('connection', (c) => this.greet(c)); p.on('disconnected', () => { if (this.peer === p && !p!.destroyed) setTimeout(() => { if (this.peer === p && p!.disconnected && !p!.destroyed) p!.reconnect(); }, 1500); }); p.on('error', () => {}); return code;
  }
  private greet(c: DataConnection) {
    const id = c.peer; c.on('open', () => { if (this.conns.size >= MAX_GUESTS) { c.send(JSON.stringify({ t: 'full' })); setTimeout(() => c.close(), 400); return; } });
    c.on('data', (d) => { if (typeof d !== 'string' || d.length > 4096) return; const n = (this.rate.get(id) || 0) + 1; this.rate.set(id, n); if (n > 90) return; let m: any; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m.t !== 'string') return; this.heard.set(id, performance.now()); if (m.t === 'bye') return gone(); if (m.t === 'k') return; if (m.t === 'hello') { if (!this.conns.has(id) && this.conns.size < MAX_GUESTS) { this.conns.set(id, c); this.onJoin(id, String(m.n || 'Guest').replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 18) || 'Guest'); } return; } if (this.conns.get(id) === c) this.onMsg(id, m); });
    const gone = () => { if (this.conns.get(id) === c) { this.conns.delete(id); this.onLeave(id); c.close(); } }; this.gones.set(c, gone); c.on('close', gone); c.on('error', gone); c.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') gone(); });
  }
  /** Resolves once the host has let us in. */
  async join(code: string, name: string, wait = 20000) {
    const gen = ++this.gen; this.shut(); const p = this.peer = await this.open(); if (gen !== this.gen) { p.destroy(); throw new Error('cancelled'); } await this.dial(p, code, name, wait, gen);
  }
  private dial(p: Peer, code: string, name: string, wait: number, gen: number) {
    return new Promise<void>((ok, no) => { const c = p.connect(PRE + code, { serialization: 'raw', reliable: true }); let up = false; const fail = (w: string) => { clearTimeout(t); p.off('error', err); if (!up) { c.close(); no(new Error(w)); } }, t = setTimeout(() => fail('timeout'), wait), err = (e: any) => fail(e?.type === 'peer-unavailable' ? 'nobody' : 'network'); p.on('error', err);
      c.on('open', () => c.send(JSON.stringify({ t: 'hello', n: name }))); const gone = () => { if (!up) return fail('nobody'); if (this.conns.get('host') === c) { this.conns.delete('host'); this.close(); this.onLost(); } }; this.gones.set(c, gone); c.on('close', gone); c.on('error', gone); c.on('iceStateChanged', (s) => { if (s === 'failed') gone(); });
      c.on('data', (d) => { if (typeof d !== 'string') return; let m: any; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m.t !== 'string') return; this.heard.set('host', performance.now()); if (m.t === 'k') return; if (m.t === 'bye') return gone(); if (m.t === 'full') return fail('full'); if (!up) { if (gen !== this.gen) { c.close(); return; } up = true; clearTimeout(t); p.off('error', err); p.on('error', () => {}); this.role = 'client'; this.code = code; this.conns.set('host', c); ok(); } this.onMsg('host', m); }); });
  }
  /** Finds an open war, or returns false so the caller can start one. */
  async quick(name: string) { const gen = ++this.gen; this.shut(); const p = this.peer = await this.open(); for (let i = 1; i <= OPEN_ROOMS; i++) { if (gen !== this.gen) { p.destroy(); throw new Error('cancelled'); } try { await this.dial(p, 'OPEN' + i, name, 4500, gen); return true; } catch { /* empty room: try the next */ } } return false; }
  send(m: unknown, id?: string) { const s = JSON.stringify(m); for (const [k, c] of this.conns) if ((!id || k === id) && c.open && (c.dataChannel?.bufferedAmount ?? 0) < 300000) c.send(s); }
  private gones = new WeakMap<DataConnection, () => void>();
  /** Once a second, hidden tab or not: say we are here, and drop anyone silent for twelve seconds. */
  tick() { this.rate.clear(); this.send({ t: 'k' }); const now = performance.now(), slept = now - this.checked > 3000; this.checked = now; for (const [id, c] of [...this.conns]) { if (slept) this.heard.set(id, now); else if (now - (this.heard.get(id) ?? now) > 12000) this.gones.get(c)?.(); } }
  bye() { this.send({ t: 'bye' }); }
  get self() { return this.peer?.id || 'me'; }
  private shut() { if (this.conns.size) this.bye(); const p = this.peer; this.peer = null; const cs = [...this.conns.values()]; this.conns.clear(); this.heard.clear(); setTimeout(() => { cs.forEach((c) => c.close()); p?.destroy(); }, cs.length ? 250 : 0); this.role = 'solo'; this.code = ''; }
  close() { this.gen++; this.shut(); }
}
