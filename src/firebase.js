import { initializeApp, getApps } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  query,
  orderBy,
  writeBatch,
} from 'firebase/firestore';

/**
 * Firebase Configuration via Vite Environment Variables.
 * Copy `.env.example` to `.env` (or configure in Vercel Project Settings -> Environment Variables)
 * and fill in your Firebase Web App credentials to enable real-time multi-device Firestore sync.
 *
 * If Firebase environment variables are omitted, the app automatically falls back to a
 * synchronized localStorage + BroadcastChannel mock store so previews work out of the box.
 */
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId &&
    !String(firebaseConfig.apiKey).startsWith('MY_')
);

let db = null;
if (isFirebaseConfigured) {
  try {
    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    db = getFirestore(app);
  } catch (error) {
    console.warn('Không thể khởi tạo Firebase, chuyển sang chế độ lưu trữ cục bộ:', error);
    db = null;
  }
}

export { db };

export const DEFAULT_PRIZES = [
  { index: 1, name: 'iPhone 16 Pro Max 256GB', icon: '📱' },
  { index: 2, name: 'Tai nghe Apple AirPods 4', icon: '🎧' },
  { index: 3, name: 'Loa Bluetooth Marshall Emberton II', icon: '🔊' },
  { index: 4, name: 'Voucher Mua Sắm 2.000.000đ', icon: '🎫' },
  { index: 5, name: 'Bình Giữ Nhiệt Giáng Sinh Limited', icon: '☕' },
  { index: 6, name: 'Hộp Quà Bánh Quy Bơ & Trà Ấm Mùa Đông', icon: '🍪' },
  { index: 7, name: 'Gối Ôm Tuần Lộc & Tất Giáng Sinh', icon: '🦌' },
  { index: 8, name: 'Bao Lì Xì May Mắn 500.000đ', icon: '🧧' },
];

const LS_PRIZES_KEY = 'xmas_lucky_draw_prizes_v1';
const LS_PLAYERS_KEY = 'xmas_lucky_draw_players_v1';
const CHANNEL_NAME = 'xmas_lucky_draw_realtime_sync';

const prizeListeners = new Set();
const playerListeners = new Set();
let broadcastChannel = null;

if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
  try {
    broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
    broadcastChannel.onmessage = (event) => {
      if (event?.data?.type === 'prizes_updated') notifyLocalPrizes();
      if (event?.data?.type === 'players_updated') notifyLocalPlayers();
    };
  } catch {
    broadcastChannel = null;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === LS_PRIZES_KEY) notifyLocalPrizes();
    if (event.key === LS_PLAYERS_KEY) notifyLocalPlayers();
  });
}

function generateLocalId(prefix) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function readLocalPrizes() {
  if (typeof window === 'undefined') return [];
  const raw = window.localStorage.getItem(LS_PRIZES_KEY);
  if (!raw) {
    const now = Date.now();
    const seeded = DEFAULT_PRIZES.map((p, idx) => ({
      id: generateLocalId('prize'),
      index: p.index,
      name: p.name,
      icon: p.icon,
      createdAt: now + idx,
    }));
    window.localStorage.setItem(LS_PRIZES_KEY, JSON.stringify(seeded));
    return seeded;
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? sortAndNormalizePrizes(parsed) : [];
  } catch {
    return [];
  }
}

function writeLocalPrizes(prizes) {
  if (typeof window === 'undefined') return;
  const normalized = sortAndNormalizePrizes(prizes);
  window.localStorage.setItem(LS_PRIZES_KEY, JSON.stringify(normalized));
  notifyLocalPrizes();
  broadcastChannel?.postMessage({ type: 'prizes_updated' });
}

function readLocalPlayers() {
  if (typeof window === 'undefined') return [];
  const raw = window.localStorage.getItem(LS_PLAYERS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? [...parsed].sort((a, b) => (b.wonAt || b.createdAt) - (a.wonAt || a.createdAt))
      : [];
  } catch {
    return [];
  }
}

function writeLocalPlayers(players) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LS_PLAYERS_KEY, JSON.stringify(players));
  notifyLocalPlayers();
  broadcastChannel?.postMessage({ type: 'players_updated' });
}

function sortAndNormalizePrizes(prizes) {
  return [...prizes]
    .sort((a, b) => {
      if ((a.index ?? 0) !== (b.index ?? 0)) return (a.index ?? 0) - (b.index ?? 0);
      return (a.createdAt ?? 0) - (b.createdAt ?? 0);
    })
    .map((p, idx) => ({
      ...p,
      index: idx + 1,
    }));
}

function notifyLocalPrizes() {
  const data = readLocalPrizes();
  prizeListeners.forEach((cb) => cb(data));
}

function notifyLocalPlayers() {
  const data = readLocalPlayers();
  playerListeners.forEach((cb) => cb(data));
}

/**
 * Subscribe to real-time prize pool changes (`prizes` collection).
 */
export function subscribePrizes(onUpdate, onError) {
  if (db) {
    const prizesRef = collection(db, 'prizes');
    const q = query(prizesRef, orderBy('index', 'asc'));
    let seededOnce = false;

    return onSnapshot(
      q,
      async (snapshot) => {
        if (snapshot.empty && !seededOnce) {
          seededOnce = true;
          try {
            const batch = writeBatch(db);
            const now = Date.now();
            DEFAULT_PRIZES.forEach((p, idx) => {
              const ref = doc(collection(db, 'prizes'));
              batch.set(ref, {
                index: p.index,
                name: p.name,
                icon: p.icon,
                createdAt: now + idx,
              });
            });
            await batch.commit();
            return;
          } catch (err) {
            if (onError) onError(err);
          }
        }

        const list = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        }));
        onUpdate(sortAndNormalizePrizes(list));
      },
      (error) => {
        if (onError) onError(error);
      }
    );
  }

  prizeListeners.add(onUpdate);
  onUpdate(readLocalPrizes());
  return () => {
    prizeListeners.delete(onUpdate);
  };
}

/**
 * Subscribe to real-time players & winners (`players` collection).
 */
export function subscribePlayers(onUpdate, onError) {
  if (db) {
    const playersRef = collection(db, 'players');
    const q = query(playersRef, orderBy('createdAt', 'desc'));
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        }));
        list.sort((a, b) => (b.wonAt || b.createdAt) - (a.wonAt || a.createdAt));
        onUpdate(list);
      },
      (error) => {
        if (onError) onError(error);
      }
    );
  }

  playerListeners.add(onUpdate);
  onUpdate(readLocalPlayers());
  return () => {
    playerListeners.delete(onUpdate);
  };
}

/**
 * Create a new player session or resume an existing player by name/id.
 */
export async function createOrGetPlayer(name, existingPlayerId = null) {
  const cleanName = name.trim().replace(/\s+/g, ' ');

  if (db) {
    const playersRef = collection(db, 'players');
    const snapshot = await getDocs(playersRef);
    const allPlayers = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

    if (existingPlayerId) {
      const byId = allPlayers.find((p) => p.id === existingPlayerId);
      if (byId) return byId;
    }

    const byName = allPlayers.find(
      (p) => String(p.name || '').trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (byName) return byName;

    const payload = {
      name: cleanName,
      hasPlayed: false,
      prizeWon: null,
      prizeIndex: null,
      randomSource: null,
      createdAt: Date.now(),
      wonAt: null,
    };
    const docRef = await addDoc(playersRef, payload);
    return { id: docRef.id, ...payload };
  }

  const players = readLocalPlayers();
  if (existingPlayerId) {
    const byId = players.find((p) => p.id === existingPlayerId);
    if (byId) return byId;
  }
  const byName = players.find(
    (p) => p.name.trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (byName) return byName;

  const newPlayer = {
    id: generateLocalId('player'),
    name: cleanName,
    hasPlayed: false,
    prizeWon: null,
    prizeIndex: null,
    randomSource: null,
    createdAt: Date.now(),
    wonAt: null,
  };
  writeLocalPlayers([newPlayer, ...players]);
  return newPlayer;
}

/**
 * Fetch a player record by ID (used on page reload to sync turn state).
 */
export async function getPlayerById(playerId) {
  if (!playerId) return null;

  if (db) {
    const snapshot = await getDocs(collection(db, 'players'));
    const match = snapshot.docs.find((d) => d.id === playerId);
    return match ? { id: match.id, ...match.data() } : null;
  }

  const players = readLocalPlayers();
  return players.find((p) => p.id === playerId) || null;
}

/**
 * Save a player's lucky draw win atomically.
 */
export async function recordPlayerWin(playerId, prizeWon, prizeIndex, randomSource) {
  const wonAt = Date.now();

  if (db) {
    const playerRef = doc(db, 'players', playerId);
    await updateDoc(playerRef, {
      hasPlayed: true,
      prizeWon,
      prizeIndex,
      randomSource,
      wonAt,
    });
    return { wonAt };
  }

  const players = readLocalPlayers();
  const updated = players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          hasPlayed: true,
          prizeWon,
          prizeIndex,
          randomSource,
          wonAt,
        }
      : p
  );
  writeLocalPlayers(updated);
  return { wonAt };
}

/**
 * Add a prize with the next sequential index (1..N).
 */
export async function addPrize(name, icon = '🎁', currentPrizes = []) {
  const cleanName = name.trim();
  const nextIndex = currentPrizes.length + 1;
  const payload = {
    index: nextIndex,
    name: cleanName,
    icon: icon || '🎁',
    createdAt: Date.now(),
  };

  if (db) {
    const ref = await addDoc(collection(db, 'prizes'), payload);
    return { id: ref.id, ...payload };
  }

  const prizes = readLocalPrizes();
  const created = { id: generateLocalId('prize'), ...payload, index: prizes.length + 1 };
  writeLocalPrizes([...prizes, created]);
  return created;
}

/**
 * Update an existing prize's name or icon.
 */
export async function updatePrize(prizeId, updates) {
  if (db) {
    await updateDoc(doc(db, 'prizes', prizeId), updates);
    return;
  }

  const prizes = readLocalPrizes();
  const updated = prizes.map((p) => (p.id === prizeId ? { ...p, ...updates } : p));
  writeLocalPrizes(updated);
}

/**
 * Delete a prize and re-index remaining prizes cleanly from 1..N.
 */
export async function deletePrize(prizeId) {
  if (db) {
    await deleteDoc(doc(db, 'prizes', prizeId));
    const snapshot = await getDocs(query(collection(db, 'prizes'), orderBy('index', 'asc')));
    const batch = writeBatch(db);
    snapshot.docs.forEach((docSnap, idx) => {
      batch.update(docSnap.ref, { index: idx + 1 });
    });
    await batch.commit();
    return;
  }

  const prizes = readLocalPrizes().filter((p) => p.id !== prizeId);
  writeLocalPrizes(prizes);
}

/**
 * Reset all player records (and optionally restore default prizes).
 */
export async function resetAllData({ resetPrizesToDefault = false } = {}) {
  if (db) {
    const playerSnap = await getDocs(collection(db, 'players'));
    const batch = writeBatch(db);
    playerSnap.docs.forEach((d) => batch.delete(d.ref));

    if (resetPrizesToDefault) {
      const prizeSnap = await getDocs(collection(db, 'prizes'));
      prizeSnap.docs.forEach((d) => batch.delete(d.ref));
      const now = Date.now();
      DEFAULT_PRIZES.forEach((p, idx) => {
        const ref = doc(collection(db, 'prizes'));
        batch.set(ref, {
          index: p.index,
          name: p.name,
          icon: p.icon,
          createdAt: now + idx,
        });
      });
    }

    await batch.commit();
    return;
  }

  writeLocalPlayers([]);
  if (resetPrizesToDefault) {
    const now = Date.now();
    const seeded = DEFAULT_PRIZES.map((p, idx) => ({
      id: generateLocalId('prize'),
      index: p.index,
      name: p.name,
      icon: p.icon,
      createdAt: now + idx,
    }));
    writeLocalPrizes(seeded);
  }
}
