import type { Player, PlayerFilterMode, Prize, RandomDrawResult } from '../types';

export function normalizePlayerName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function validatePlayerName(name: string): string | null {
  const cleaned = normalizePlayerName(name);
  if (!cleaned) {
    return 'Vui lòng nhập tên của bạn để bắt đầu nhận quà.';
  }
  if (cleaned.length < 2) {
    return 'Tên người chơi cần có ít nhất 2 ký tự.';
  }
  if (cleaned.length > 60) {
    return 'Tên người chơi tối đa 60 ký tự.';
  }
  return null;
}

export function reindexPrizes(prizes: Prize[]): Prize[] {
  const sorted = [...prizes].sort((a, b) => {
    if (a.index !== b.index) return a.index - b.index;
    return a.createdAt - b.createdAt;
  });
  return sorted.map((prize, idx) => ({
    ...prize,
    index: idx + 1,
  }));
}

export function selectPrizeByIndex(prizes: Prize[], targetIndex: number): Prize | null {
  if (prizes.length === 0) return null;
  const ordered = reindexPrizes(prizes);
  const exact = ordered.find((p) => p.index === targetIndex);
  if (exact) return exact;
  const boundedIdx = Math.abs(Math.floor(targetIndex) - 1) % ordered.length;
  return ordered[boundedIdx];
}

export function parseRandomOrgResponse(rawText: string, max: number): number | null {
  if (!Number.isInteger(max) || max < 1) return null;
  const trimmed = rawText.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    return null;
  }
  return parsed;
}

export function cryptoRandomInt(max: number): number {
  if (!Number.isInteger(max) || max < 1) {
    throw new Error('Max value must be a positive integer');
  }
  if (max === 1) return 1;

  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    return Math.floor(Math.random() * max) + 1;
  }

  const maxRange = 0x100000000;
  const limit = maxRange - (maxRange % max);
  const buffer = new Uint32Array(1);
  let value = 0;
  do {
    cryptoObj.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= limit);

  return (value % max) + 1;
}

export async function fetchTrueRandomIndex(
  max: number,
  fetchFn: typeof fetch = globalThis.fetch,
  timeoutMs = 3500
): Promise<RandomDrawResult> {
  if (!Number.isInteger(max) || max < 1) {
    throw new Error('Prize pool must contain at least 1 prize');
  }
  if (max === 1) {
    // Still attempt Random.org for verification badge if online, otherwise 1
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const url = `https://www.random.org/integers/?num=1&min=1&max=1&col=1&base=10&format=plain&rnd=new`;
      const res = await fetchFn(url, { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);
      if (res.ok) {
        const text = await res.text();
        const parsed = parseRandomOrgResponse(text, 1);
        if (parsed === 1) {
          return { index: 1, source: 'random.org' };
        }
      }
    } catch {
      // Fallback below
    }
    return { index: 1, source: 'crypto-fallback' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = `https://www.random.org/integers/?num=1&min=1&max=${max}&col=1&base=10&format=plain&rnd=new`;
    const response = await fetchFn(url, {
      method: 'GET',
      signal: controller.signal,
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error(`Random.org returned status ${response.status}`);
    }

    const rawText = await response.text();
    const parsed = parseRandomOrgResponse(rawText, max);
    if (parsed === null) {
      throw new Error(`Invalid Random.org integer payload: ${rawText}`);
    }

    return { index: parsed, source: 'random.org' };
  } catch {
    return {
      index: cryptoRandomInt(max),
      source: 'crypto-fallback',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function filterPlayers(
  players: Player[],
  filterMode: PlayerFilterMode,
  searchQuery: string
): Player[] {
  const query = searchQuery.trim().toLowerCase();
  return players.filter((player) => {
    if (filterMode === 'won' && (!player.hasPlayed || !player.prizeWon)) {
      return false;
    }
    if (!query) return true;
    const matchName = player.name.toLowerCase().includes(query);
    const matchPrize = (player.prizeWon ?? '').toLowerCase().includes(query);
    return matchName || matchPrize;
  });
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export function formatPlayersCsv(players: Player[]): string {
  const header = ['STT', 'Tên người chơi', 'Trạng thái', 'Số thứ tự quà', 'Tên phần quà', 'Thời gian'];
  const rows = players.map((player, idx) => {
    const status = player.hasPlayed ? 'Đã bốc thăm' : 'Đang chọn';
    const prizeIndex = player.prizeIndex !== null ? `#${player.prizeIndex}` : '-';
    const prizeName = player.prizeWon ?? '-';
    const timestamp = player.wonAt
      ? new Date(player.wonAt).toLocaleString('vi-VN')
      : new Date(player.createdAt).toLocaleString('vi-VN');

    return [
      String(idx + 1),
      player.name,
      status,
      prizeIndex,
      prizeName,
      timestamp,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return '\uFEFF' + [header.map(escapeCsvCell).join(','), ...rows].join('\n');
}
