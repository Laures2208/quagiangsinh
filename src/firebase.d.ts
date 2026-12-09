import type { Firestore } from 'firebase/firestore';
import type { Player, Prize, RandomSource } from './types';

export const isFirebaseConfigured: boolean;
export const db: Firestore | null;
export const DEFAULT_PRIZES: Array<{ index: number; name: string; icon: string }>;

export function subscribePrizes(
  onUpdate: (prizes: Prize[]) => void,
  onError?: (error: Error) => void
): () => void;

export function subscribePlayers(
  onUpdate: (players: Player[]) => void,
  onError?: (error: Error) => void
): () => void;

export function createOrGetPlayer(
  name: string,
  existingPlayerId?: string | null
): Promise<Player>;

export function getPlayerById(playerId: string): Promise<Player | null>;

export function recordPlayerWin(
  playerId: string,
  prizeWon: string,
  prizeIndex: number,
  randomSource: RandomSource
): Promise<{ wonAt: number }>;

export function addPrize(
  name: string,
  icon?: string,
  currentPrizes?: Prize[]
): Promise<Prize>;

export function updatePrize(
  prizeId: string,
  updates: Partial<Pick<Prize, 'name' | 'icon' | 'index'>>
): Promise<void>;

export function deletePrize(prizeId: string): Promise<void>;

export function resetAllData(options?: { resetPrizesToDefault?: boolean }): Promise<void>;
