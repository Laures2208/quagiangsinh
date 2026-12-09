import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cryptoRandomInt,
  fetchTrueRandomIndex,
  filterPlayers,
  formatPlayersCsv,
  normalizePlayerName,
  parseRandomOrgResponse,
  reindexPrizes,
  selectPrizeByIndex,
  validatePlayerName,
} from './drawLogic';
import type { Player, Prize } from '../types';

const samplePrizes: Prize[] = [
  { id: 'a', index: 3, name: 'Quà C', createdAt: 300 },
  { id: 'b', index: 1, name: 'Quà A', createdAt: 100 },
  { id: 'c', index: 2, name: 'Quà B', createdAt: 200 },
];

test('validatePlayerName rejects empty and overly short names', () => {
  assert.ok(validatePlayerName('   '));
  assert.ok(validatePlayerName('A'));
  assert.equal(validatePlayerName('  Minh   Anh  '), null);
  assert.equal(normalizePlayerName('  Minh   Anh  '), 'Minh Anh');
});

test('reindexPrizes sorts and assigns contiguous 1..N indices', () => {
  const ordered = reindexPrizes(samplePrizes);
  assert.deepEqual(
    ordered.map((p) => [p.index, p.name]),
    [
      [1, 'Quà A'],
      [2, 'Quà B'],
      [3, 'Quà C'],
    ]
  );
});

test('selectPrizeByIndex picks exact prize for 1..N', () => {
  const prize = selectPrizeByIndex(samplePrizes, 2);
  assert.equal(prize?.name, 'Quà B');
  assert.equal(prize?.index, 2);
});

test('parseRandomOrgResponse validates integer bounds strictly', () => {
  assert.equal(parseRandomOrgResponse('4\n', 5), 4);
  assert.equal(parseRandomOrgResponse('0', 5), null);
  assert.equal(parseRandomOrgResponse('6', 5), null);
  assert.equal(parseRandomOrgResponse('Error: quota', 5), null);
});

test('fetchTrueRandomIndex returns random.org source when API succeeds', async () => {
  const mockFetch = (async () =>
    new Response('3\n', { status: 200 })) as unknown as typeof fetch;

  const result = await fetchTrueRandomIndex(5, mockFetch);
  assert.equal(result.index, 3);
  assert.equal(result.source, 'random.org');
});

test('fetchTrueRandomIndex gracefully falls back to crypto on failure', async () => {
  const failingFetch = (async () => {
    throw new Error('Network offline');
  }) as unknown as typeof fetch;

  const result = await fetchTrueRandomIndex(5, failingFetch);
  assert.equal(result.source, 'crypto-fallback');
  assert.ok(result.index >= 1 && result.index <= 5);
});

test('cryptoRandomInt always stays within [1, max]', () => {
  for (let i = 0; i < 50; i += 1) {
    const n = cryptoRandomInt(7);
    assert.ok(Number.isInteger(n) && n >= 1 && n <= 7);
  }
});

test('filterPlayers filters winners and search query accurately', () => {
  const players: Player[] = [
    {
      id: '1',
      name: 'Nguyễn Lan',
      hasPlayed: true,
      prizeWon: 'AirPods 4',
      prizeIndex: 2,
      createdAt: 1000,
      wonAt: 2000,
    },
    {
      id: '2',
      name: 'Trần Hùng',
      hasPlayed: false,
      prizeWon: null,
      prizeIndex: null,
      createdAt: 1500,
      wonAt: null,
    },
  ];

  assert.equal(filterPlayers(players, 'all', '').length, 2);
  assert.equal(filterPlayers(players, 'won', '').length, 1);
  assert.equal(filterPlayers(players, 'all', 'hùng')[0]?.id, '2');
  assert.equal(filterPlayers(players, 'won', 'airpods')[0]?.id, '1');
});

test('formatPlayersCsv produces UTF-8 BOM CSV with Vietnamese columns', () => {
  const csv = formatPlayersCsv([
    {
      id: '1',
      name: 'Lê "Tuyết" Mai',
      hasPlayed: true,
      prizeWon: 'Bình giữ nhiệt',
      prizeIndex: 5,
      createdAt: 1700000000000,
      wonAt: 1700000005000,
    },
  ]);

  assert.ok(csv.startsWith('\uFEFF"STT","Tên người chơi","Trạng thái"'));
  assert.ok(csv.includes('"Lê ""Tuyết"" Mai"'));
  assert.ok(csv.includes('"#5"'));
});
