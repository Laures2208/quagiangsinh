export type RandomSource = 'random.org' | 'crypto-fallback';

export type GiftTheme = 'crimson-gold' | 'pine-crimson' | 'snow-pine';

export interface Prize {
  id: string;
  index: number;
  name: string;
  icon?: string;
  createdAt: number;
}

export interface Player {
  id: string;
  name: string;
  hasPlayed: boolean;
  prizeWon: string | null;
  prizeIndex: number | null;
  randomSource?: RandomSource | null;
  createdAt: number;
  wonAt: number | null;
}

export interface RandomDrawResult {
  index: number;
  source: RandomSource;
}

export type PlayerFilterMode = 'all' | 'won';

export type AppScreen = 'login' | 'greeting' | 'arena' | 'admin';
