import type { Peer, DataConnection } from 'peerjs';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PRE = 'plasticjungle-modes1-', OPEN_ROOMS = 6;
export const makeCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => ABC[b % ABC.length]).join('');
const local = new URLSearchParams(location.search).get('peer'); // ?peer=localhost:9000 points tests at a broker of their own
const opts = () => { const base: any = { debug: 0, config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] } }; if (local) { const [host, port] = local.split(':'); Object.assign(base, { host, port: +port, path: '/', secure: false }); } return base; };
export const MAX_GUESTS = 3;

const noop = () => {};

/** PeerJS introduces the browsers; after that every message goes straight between them. One browser hosts. */
export class Net {
  role: 'solo' | 'host' | 'client' = 'solo'; code = ''; private peer: Peer | null = null; private conns = new Map<string, DataConnection>(); private gen = 0; private rate = new Map<string, number>(); private heard = new Map<string, number>(); private checked = 0; private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  onJoin = (_id: string, _name: string) => {}; onLeave = (_id: string) => {}; onMsg = (_id: string, _m: any) => {}; onLost = () => {};
  get count() { return this.conns.size; }
  get guests() { return [...this.conns.keys()]; }
  private async open(id?: string) {
    const { Peer } = await import('peerjs');
    return new Promise<Peer>((ok, no) => {
      const p = id ? new Peer(PRE + id, opts()) : new Peer(opts());
      const onOpen = () => { clearTimeout(t); p.off('error', onErr); ok(p); };
      const onErr = (e: any) => { clearTimeout(t); p.off('open', onOpen); try { p.destroy(); } catch { /* ignore */ } no(e); };
      const t = setTimeout(() => { p.off('open', onOpen); p.off('error', onErr); try { p.destroy(); } catch { /* ignore */ } no(new Error('timeout')); }, 9000);
      p.once('open', onOpen);
      p.once('error', onErr);
    });
  }
  /** Opens a room. A public room takes one of a few known names, so Quick match can find it without a server of ours. */
  async host(publicRoom: boolean) {
    const gen = ++this.gen; this.shut(); let p: Peer | null = null, code = ''; const tries = publicRoom ? Array.from({ length: OPEN_ROOMS }, (_, i) => 'OPEN' + (i + 1)) : [makeCode(), makeCode()];
    for (const c of tries) { try { p = await this.open(c); code = c; break; } catch (e: any) { if (gen !== this.gen) return ''; if (e?.type !== 'unavailable-id') throw e; } if (gen !== this.gen) return ''; }
    if (!p) throw new Error('rooms full');
    if (gen !== this.gen) { try { p.destroy(); } catch { /* ignore */ } return ''; }
    this.peer = p; this.role = 'host'; this.code = code;
    p.on('connection', (c) => this.greet(c));
    p.on('disconnected', () => {
      if (this.peer !== p || p.destroyed || this.reconnectTimer !== null) return;
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        if (this.peer === p && p.disconnected && !p.destroyed) {
          try { p.reconnect(); } catch { /* ignore */ }
        }
      }, 1500);
    });
    p.on('error', noop);
    return code;
  }
  private greet(c: DataConnection) {
    const id = c.peer;
    c.on('open', () => {
      if (this.conns.size >= MAX_GUESTS) {
        try { c.send(JSON.stringify({ t: 'full' })); } catch { /* ignore */ }
        setTimeout(() => { try { c.close(); } catch { /* ignore */ } }, 400);
        return;
      }
    });
    c.on('data', (d) => {
      if (typeof d !== 'string' || d.length > 4096) return;
      const n = (this.rate.get(id) || 0) + 1;
      this.rate.set(id, n);
      if (n > 90) return;
      let m: any;
      try { m = JSON.parse(d); } catch { return; }
      if (!m || typeof m.t !== 'string') return;
      this.heard.set(id, performance.now());
      if (m.t === 'bye') return gone();
      if (m.t === 'k') return;
      if (m.t === 'hello') {
        if (!this.conns.has(id) && this.conns.size < MAX_GUESTS) {
          this.conns.set(id, c);
          this.onJoin(id, String(m.n || 'Guest').replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 18) || 'Guest');
        }
        return;
      }
      if (this.conns.get(id) === c) this.onMsg(id, m);
    });
    const gone = () => {
      if (this.conns.get(id) === c) {
        this.conns.delete(id);
        this.heard.delete(id);
        this.rate.delete(id);
        this.onLeave(id);
        try { c.close(); } catch { /* ignore */ }
      } else if (!this.conns.has(id)) {
        this.heard.delete(id);
        this.rate.delete(id);
      }
    };
    this.gones.set(c, gone);
    c.on('close', gone);
    c.on('error', gone);
    c.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') gone(); });
  }
  /** Resolves once the host has let us in. */
  async join(code: string, name: string, wait = 20000) {
    const gen = ++this.gen; this.shut();
    const p = await this.open();
    if (gen !== this.gen) { try { p.destroy(); } catch { /* ignore */ } throw new Error('cancelled'); }
    this.peer = p;
    try {
      await this.dial(p, code, name, wait, gen);
    } catch (e) {
      if (this.peer === p) this.shut();
      else if (!p.destroyed) { try { p.destroy(); } catch { /* ignore */ } }
      throw e;
    }
  }
  private dial(p: Peer, code: string, name: string, wait: number, gen: number) {
    return new Promise<void>((ok, no) => {
      if (gen !== this.gen || p.destroyed) { no(new Error('cancelled')); return; }
      const c = p.connect(PRE + code, { serialization: 'raw', reliable: true });
      let up = false, settled = false;
      const cleanup = () => { clearTimeout(t); p.off('error', err); };
      const fail = (w: string) => {
        if (settled) return;
        settled = true;
        cleanup();
        try { c.close(); } catch { /* ignore */ }
        if (!up) no(new Error(w));
      };
      const err = (e: any) => fail(e?.type === 'peer-unavailable' ? 'nobody' : 'network');
      const t = setTimeout(() => fail('timeout'), wait);
      p.on('error', err);
      c.on('open', () => {
        if (gen !== this.gen || settled) { fail('cancelled'); return; }
        try { c.send(JSON.stringify({ t: 'hello', n: name })); } catch { fail('network'); }
      });
      const gone = () => {
        if (!up) { fail(gen !== this.gen ? 'cancelled' : 'nobody'); return; }
        if (this.conns.get('host') === c) {
          this.conns.delete('host');
          this.heard.delete('host');
          this.close();
          this.onLost();
        }
      };
      this.gones.set(c, gone);
      c.on('close', gone);
      c.on('error', gone);
      c.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') gone(); });
      c.on('data', (d) => {
        if (settled && !up) return;
        if (typeof d !== 'string' || d.length > 262144) return;
        let m: any;
        try { m = JSON.parse(d); } catch { return; }
        if (!m || typeof m.t !== 'string') return;
        this.heard.set('host', performance.now());
        if (m.t === 'k') return;
        if (m.t === 'bye') return gone();
        if (m.t === 'full') return fail('full');
        if (!up) {
          if (gen !== this.gen) { fail('cancelled'); return; }
          up = true;
          settled = true;
          cleanup();
          p.off('error', noop);
          p.on('error', noop);
          this.role = 'client';
          this.code = code;
          this.conns.set('host', c);
          ok();
        }
        this.onMsg('host', m);
      });
    });
  }
  /** Finds an open war, or returns false so the caller can start one. */
  async quick(name: string) {
    const gen = ++this.gen; this.shut();
    const p = await this.open();
    if (gen !== this.gen) { try { p.destroy(); } catch { /* ignore */ } throw new Error('cancelled'); }
    this.peer = p;
    for (let i = 1; i <= OPEN_ROOMS; i++) {
      if (gen !== this.gen) {
        if (this.peer === p) this.shut();
        else if (!p.destroyed) { try { p.destroy(); } catch { /* ignore */ } }
        throw new Error('cancelled');
      }
      try { await this.dial(p, 'OPEN' + i, name, 4500, gen); return true; } catch { /* empty room: try the next */ }
    }
    if (this.peer === p) this.shut();
    else if (!p.destroyed) { try { p.destroy(); } catch { /* ignore */ } }
    if (gen !== this.gen) throw new Error('cancelled');
    return false;
  }
  send(m: unknown, id?: string) {
    if (!this.conns.size) return;
    const s = JSON.stringify(m);
    for (const [k, c] of this.conns) {
      if ((!id || k === id) && c.open && (c.dataChannel?.bufferedAmount ?? 0) < 300000) {
        try { c.send(s); } catch { /* ignore closing channel */ }
      }
    }
  }
  private gones = new WeakMap<DataConnection, () => void>();
  /** Once a second, hidden tab or not: say we are here, and drop anyone silent for twelve seconds. */
  tick() { this.rate.clear(); this.send({ t: 'k' }); const now = performance.now(), slept = now - this.checked > 3000; this.checked = now; for (const [id, c] of [...this.conns]) { if (slept) this.heard.set(id, now); else if (now - (this.heard.get(id) ?? now) > 12000) this.gones.get(c)?.(); } }
  bye() { this.send({ t: 'bye' }); }
  get self() { return this.peer?.id || 'me'; }
  private shut() {
    if (this.reconnectTimer !== null) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    const hadConns = this.conns.size > 0;
    if (hadConns) this.bye();
    const p = this.peer; this.peer = null;
    const cs = [...this.conns.values()];
    this.conns.clear(); this.heard.clear(); this.rate.clear();
    const teardown = () => {
      for (const c of cs) { try { c.close(); } catch { /* ignore */ } }
      if (p && !p.destroyed) { try { p.destroy(); } catch { /* ignore */ } }
    };
    if (hadConns) setTimeout(teardown, 250);
    else teardown();
    this.role = 'solo'; this.code = '';
  }
  close() { this.gen++; this.shut(); }
}
