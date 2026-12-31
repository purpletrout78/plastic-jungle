import type { SimplePool, Event } from 'nostr-tools';

/** Only people who look for a server download this. */
const nostr = () => import('nostr-tools');

const RELAYS = [
  'wss://relay.damus.io',
  'wss://relay.primal.net',
  'wss://nos.lol',
  'wss://relay.snort.social',
];
const LOBBY_KIND = 42;
const GAME_TAG = 'plastic-jungle-modes1';
const LOBBY_TAG = 'plastic-jungle-modes1-lobby';
const SK_STORAGE_KEY = 'pj-lobby-sk';
const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
const WINDOW_SECONDS = 240;
const ANNOUNCE_TIMEOUT_MS = 5000;
const FETCH_MAX_WAIT_MS = 5500;
const FETCH_TIMEOUT_MS = 6000;

export interface PublicLobby {
  roomCode: string;
  name: string;
  hostName: string;
  players: number;
  maxPlayers: number;
  status: 'waiting' | 'playing';
  map?: string;
  updatedAt: number;
}

export interface LobbyAnnounce {
  roomCode: string;
  name: string;
  hostName: string;
  players: number;
  maxPlayers: number;
  status: 'waiting' | 'playing' | 'closed';
  map?: string;
}

const bytesToHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

const hexToBytes = (hex: string): Uint8Array => {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
};

function loadSecretKey(generateSecretKey: () => Uint8Array): Uint8Array {
  try {
    const saved = localStorage.getItem(SK_STORAGE_KEY);
    if (saved && /^[0-9a-f]{64}$/i.test(saved)) return hexToBytes(saved);
  } catch {
    // Storage unavailable (e.g. private browsing)
  }
  const sk = generateSecretKey();
  try {
    localStorage.setItem(SK_STORAGE_KEY, bytesToHex(sk));
  } catch {
    // Fall back to an in-memory key for this session
  }
  return sk;
}

function raceTimeout<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

const tagValue = (tags: string[][], key: string): string =>
  tags.find((t) => t[0] === key)?.[1] ?? '';

/** Public server directory backed by decentralized relay events with Plastic Jungle-specific tags. */
export class LobbyDirectory {
  private kit: Promise<{ pool: SimplePool; sk: Uint8Array; sign: typeof import('nostr-tools').finalizeEvent }> | null = null;
  private open() { return (this.kit ??= nostr().then((n) => ({ pool: new n.SimplePool(), sk: loadSecretKey(n.generateSecretKey), sign: n.finalizeEvent })).catch((e) => { this.kit = null; throw e; })); }

  async announce(info: LobbyAnnounce): Promise<void> {
    const roomCode = info.roomCode.trim().toUpperCase();
    if (!ROOM_CODE_RE.test(roomCode)) return;
    const name = info.name.trim().slice(0, 48) || 'Plastic Jungle';
    const hostName = info.hostName.trim().slice(0, 24) || 'Host';
    const players = Math.max(0, Math.floor(info.players));
    const maxPlayers = Math.max(1, Math.floor(info.maxPlayers));
    try {
      const tags: string[][] = [
        ['t', GAME_TAG],
        ['t', LOBBY_TAG],
        ['game', GAME_TAG],
        ['roomCode', roomCode],
        ['lobbyName', name],
        ['hostName', hostName],
        ['players', String(players)],
        ['maxPlayers', String(maxPlayers)],
        ['status', info.status],
      ];
      if (info.map) tags.push(['map', info.map]);
      const { pool, sk, sign } = await this.open();
      const event = sign(
        {
          kind: LOBBY_KIND,
          created_at: Math.floor(Date.now() / 1000),
          tags,
          content: `Plastic Jungle server "${name}" (${players}/${maxPlayers}) [${info.status}]`,
        },
        sk,
      );
      await raceTimeout(Promise.allSettled(pool.publish(RELAYS, event)), ANNOUNCE_TIMEOUT_MS, []);
    } catch {
      // Silently ignore relay failures so hosting is never blocked
    }
  }

  async fetch(excludeRoomCode?: string): Promise<PublicLobby[]> {
    let events: Event[] = [];
    try {
      const { pool } = await this.open();
      const query = pool
        .querySync(
          RELAYS,
          {
            kinds: [LOBBY_KIND],
            '#t': [LOBBY_TAG],
            since: Math.floor(Date.now() / 1000) - WINDOW_SECONDS,
            limit: 40,
          },
          { maxWait: FETCH_MAX_WAIT_MS },
        )
        .catch(() => [] as Event[]);
      events = await raceTimeout(query, FETCH_TIMEOUT_MS, [] as Event[]);
    } catch {
      return [];
    }

    const latest = new Map<string, { updatedAt: number; lobby: PublicLobby | null }>();
    for (const ev of events) {
      if (!Array.isArray(ev?.tags)) continue;
      const isPj = ev.tags.some(
        (t) => (t[0] === 'game' && t[1] === GAME_TAG) || (t[0] === 't' && t[1] === LOBBY_TAG),
      );
      if (!isPj) continue;

      const roomCode = tagValue(ev.tags, 'roomCode').trim().toUpperCase();
      if (!ROOM_CODE_RE.test(roomCode)) continue;

      const status = tagValue(ev.tags, 'status');
      if (status !== 'waiting' && status !== 'playing' && status !== 'closed') continue;

      const updatedAt = typeof ev.created_at === 'number' ? ev.created_at : 0;
      const prev = latest.get(roomCode);
      if (prev && (updatedAt < prev.updatedAt || (updatedAt === prev.updatedAt && status !== 'closed'))) {
        continue;
      }

      if (status === 'closed') {
        latest.set(roomCode, { updatedAt, lobby: null });
        continue;
      }

      const hostName = tagValue(ev.tags, 'hostName').trim().slice(0, 24) || 'Host';
      const name = tagValue(ev.tags, 'lobbyName').trim().slice(0, 48) || `${hostName}'s War`;
      const rawPlayers = Number.parseInt(tagValue(ev.tags, 'players'), 10);
      const rawMax = Number.parseInt(tagValue(ev.tags, 'maxPlayers'), 10);
      const players = Number.isFinite(rawPlayers) && rawPlayers >= 0 ? rawPlayers : 0;
      const maxPlayers = Number.isFinite(rawMax) && rawMax >= 1 ? rawMax : 4;
      const rawMap = tagValue(ev.tags, 'map').trim().toLowerCase();
      const map = rawMap === 'garden' || rawMap === 'kitchen' || rawMap === 'desk' ? rawMap : 'garden';

      latest.set(roomCode, {
        updatedAt,
        lobby: { roomCode, name, hostName, players, maxPlayers, status, map, updatedAt },
      });
    }

    const exclude = excludeRoomCode?.trim().toUpperCase();
    const out: PublicLobby[] = [];
    for (const entry of latest.values()) {
      if (!entry.lobby) continue;
      if (exclude && entry.lobby.roomCode === exclude) continue;
      out.push(entry.lobby);
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  close(): void {
    try {
      void this.kit?.then((k) => k.pool.close(RELAYS)).catch(() => {});
    } catch {
      // Ignore close errors
    }
  }
}
