import { useEffect, useRef, useState } from 'react';
import { FestiveBackdrop } from './components/FestiveBackdrop';
import { FestiveLogin } from './components/FestiveLogin';
import { ChristmasGreetingScreen } from './components/ChristmasGreetingScreen';
import { GiftDrawArena } from './components/GiftDrawArena';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminPasswordModal } from './components/AdminPasswordModal';
import {
  createOrGetPlayer,
  getPlayerById,
  subscribePlayers,
  subscribePrizes,
} from './firebase';
import { festiveAudio } from './utils/sound';
import type { AppScreen, Player, Prize } from './types';

const CURRENT_PLAYER_STORAGE_KEY = 'xmas_lucky_draw_current_player_id';

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('login');
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [currentPlayer, setCurrentPlayer] = useState<Player | null>(null);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.92);

  // Real-time subscriptions to Prizes and Players (Firestore or local fallback)
  useEffect(() => {
    const unsubPrizes = subscribePrizes((nextPrizes) => {
      setPrizes(nextPrizes);
    });
    const unsubPlayers = subscribePlayers((nextPlayers) => {
      setPlayers(nextPlayers);
    });
    return () => {
      unsubPrizes();
      unsubPlayers();
    };
  }, []);

  // Restore player session across page reloads so 1-turn limit persists
  useEffect(() => {
    const savedId = window.localStorage.getItem(CURRENT_PLAYER_STORAGE_KEY);
    if (!savedId) return;

    let cancelled = false;
    getPlayerById(savedId)
      .then((found) => {
        if (cancelled) return;
        if (found) {
          setCurrentPlayer(found);
          setScreen('arena');
        } else {
          window.localStorage.removeItem(CURRENT_PLAYER_STORAGE_KEY);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const prevPlayersCountRef = useRef(0);

  // Keep currentPlayer synced if admin resets or updates data
  useEffect(() => {
    const prevCount = prevPlayersCountRef.current;
    prevPlayersCountRef.current = players.length;

    if (!currentPlayer) return;
    const match = players.find((p) => p.id === currentPlayer.id);
    if (match) {
      setCurrentPlayer(match);
    } else if (
      prevCount > 0 &&
      players.length === 0 &&
      (screen === 'arena' || screen === 'greeting')
    ) {
      // Data was reset by Admin
      window.localStorage.removeItem(CURRENT_PLAYER_STORAGE_KEY);
      festiveAudio.stopHolidayMusic();
      setCurrentPlayer(null);
      setScreen('login');
    }
  }, [players, currentPlayer, screen]);

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      festiveAudio.setMuted(next);
      return next;
    });
  };

  const handleVolumeChange = (nextVolume: number) => {
    setVolume(nextVolume);
    festiveAudio.setVolume(nextVolume);
    if (nextVolume > 0 && isMuted) {
      setIsMuted(false);
    } else if (nextVolume === 0 && !isMuted) {
      setIsMuted(true);
      festiveAudio.setMuted(true);
    }
  };

  const handlePlayerStart = async (name: string) => {
    // Trigger cheerful Christmas background music right inside user gesture
    festiveAudio.startHolidayMusic();
    const existingId = window.localStorage.getItem(CURRENT_PLAYER_STORAGE_KEY);
    const player = await createOrGetPlayer(name, existingId);
    window.localStorage.setItem(CURRENT_PLAYER_STORAGE_KEY, player.id);
    setCurrentPlayer(player);
    setScreen('greeting');
  };

  const handleExitArena = () => {
    festiveAudio.stopHolidayMusic();
    window.localStorage.removeItem(CURRENT_PLAYER_STORAGE_KEY);
    setCurrentPlayer(null);
    setScreen('login');
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#041E17] text-white">
      {screen !== 'arena' && screen !== 'greeting' && <FestiveBackdrop />}

      {screen === 'login' && (
        <FestiveLogin
          prizeCount={prizes.length}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          onPlayerStart={handlePlayerStart}
          onOpenAdmin={() => setAdminModalOpen(true)}
        />
      )}

      {screen === 'greeting' && currentPlayer && (
        <ChristmasGreetingScreen
          playerName={currentPlayer.name}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          onContinue={() => setScreen('arena')}
        />
      )}

      {screen === 'arena' && currentPlayer && (
        <GiftDrawArena
          player={currentPlayer}
          prizes={prizes}
          isMuted={isMuted}
          volume={volume}
          onToggleMute={handleToggleMute}
          onVolumeChange={handleVolumeChange}
          onPlayerUpdated={(updated) => setCurrentPlayer(updated)}
          onExitArena={handleExitArena}
        />
      )}

      {screen === 'admin' && (
        <AdminDashboard
          prizes={prizes}
          players={players}
          onExitAdmin={() => setScreen('login')}
        />
      )}

      <AdminPasswordModal
        isOpen={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        onSuccess={() => {
          setAdminModalOpen(false);
          setScreen('admin');
        }}
      />
    </div>
  );
}
