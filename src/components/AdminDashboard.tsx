import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Clock,
  Download,
  Gift,
  LogOut,
  Music,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  addPrize,
  deletePrize,
  isFirebaseConfigured,
  resetAllData,
  updatePrize,
} from '../firebase';
import { filterPlayers, formatPlayersCsv, reindexPrizes } from '../utils/drawLogic';
import { festiveAudio } from '../utils/sound';
import { MusicPickerPanel } from './MusicPickerPanel';
import type { Player, PlayerFilterMode, Prize } from '../types';

interface AdminDashboardProps {
  prizes: Prize[];
  players: Player[];
  onExitAdmin: () => void;
}

const PRESET_ICONS = ['🎁', '📱', '🎧', '🔊', '🎫', '☕', '🍪', '🦌', '🧧', '🎄'];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  prizes,
  players,
  onExitAdmin,
}) => {
  const [activeTab, setActiveTab] = useState<'prizes' | 'players' | 'music'>('prizes');

  // Prize pool state
  const [newPrizeName, setNewPrizeName] = useState('');
  const [newPrizeIcon, setNewPrizeIcon] = useState('🎁');
  const [prizeError, setPrizeError] = useState<string | null>(null);
  const [isAddingPrize, setIsAddingPrize] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingIcon, setEditingIcon] = useState('🎁');

  // Players table state
  const [filterMode, setFilterMode] = useState<PlayerFilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const orderedPrizes = useMemo(() => reindexPrizes(prizes), [prizes]);
  const filteredPlayers = useMemo(
    () => filterPlayers(players, filterMode, searchQuery),
    [players, filterMode, searchQuery]
  );
  const winnersCount = useMemo(
    () => players.filter((p) => p.hasPlayed && Boolean(p.prizeWon)).length,
    [players]
  );

  const handleAddPrize = async (e: React.FormEvent) => {
    e.preventDefault();
    festiveAudio.playButtonTap();

    const trimmed = newPrizeName.trim();
    if (!trimmed) {
      setPrizeError('Vui lòng nhập tên phần quà.');
      return;
    }

    setPrizeError(null);
    setIsAddingPrize(true);
    try {
      await addPrize(trimmed, newPrizeIcon, orderedPrizes);
      setNewPrizeName('');
    } catch {
      setPrizeError('Không thể thêm phần quà. Vui lòng thử lại.');
    } finally {
      setIsAddingPrize(false);
    }
  };

  const handleStartEdit = (prize: Prize) => {
    setEditingId(prize.id);
    setEditingName(prize.name);
    setEditingIcon(prize.icon || '🎁');
  };

  const handleSaveEdit = async (prizeId: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;
    await updatePrize(prizeId, { name: trimmed, icon: editingIcon });
    setEditingId(null);
  };

  const handleDeletePrize = async (prizeId: string) => {
    festiveAudio.playButtonTap();
    await deletePrize(prizeId);
  };

  const handleExportCsv = () => {
    festiveAudio.playButtonTap();
    const csvContent = formatPlayersCsv(filteredPlayers);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ket-qua-giang-sinh-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleResetPlayers = async (resetPrizesToDefault: boolean) => {
    setResetting(true);
    try {
      await resetAllData({ resetPrizesToDefault });
      setConfirmResetOpen(false);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="relative z-10 min-h-screen px-4 pt-10 pb-12 sm:px-8">
      <div className="mx-auto max-w-6xl">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
              Khu vực Quản trị Giáng Sinh
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-emerald-100/80 tabular-nums">
              <span>{orderedPrizes.length} phần quà</span>
              <span aria-hidden="true">·</span>
              <span>{players.length} người chơi</span>
              <span aria-hidden="true">·</span>
              <span>{winnersCount} đã trúng quà</span>
              <span aria-hidden="true">·</span>
              <span>
                {isFirebaseConfigured ? 'Đồng bộ Firebase Firestore' : 'Chế độ lưu trữ cục bộ'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              festiveAudio.playButtonTap();
              onExitAdmin();
            }}
            className="flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <LogOut className="h-4 w-4" />
            <span>Thoát Quản trị</span>
          </button>
        </header>

        {/* Segmented Tab Navigation */}
        <div className="mt-6 flex flex-wrap items-center gap-2 rounded-2xl border border-white/20 bg-white/10 p-1.5 backdrop-blur-md sm:inline-flex">
          <button
            type="button"
            onClick={() => {
              festiveAudio.playButtonTap();
              setActiveTab('prizes');
            }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'prizes'
                ? 'bg-gradient-to-r from-[#DC2626] to-[#991B1B] text-white shadow-md'
                : 'text-emerald-100/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Gift className="h-4 w-4" />
            <span>Quản lý Phần Quà</span>
          </button>

          <button
            type="button"
            onClick={() => {
              festiveAudio.playButtonTap();
              setActiveTab('players');
            }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'players'
                ? 'bg-gradient-to-r from-[#DC2626] to-[#991B1B] text-white shadow-md'
                : 'text-emerald-100/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Danh sách Người Chơi & Trúng Thưởng</span>
          </button>

          <button
            type="button"
            onClick={() => {
              festiveAudio.playButtonTap();
              setActiveTab('music');
            }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'music'
                ? 'bg-gradient-to-r from-[#DC2626] to-[#991B1B] text-white shadow-md'
                : 'text-emerald-100/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Music className="h-4 w-4" />
            <span>Nhạc Giáng Sinh</span>
          </button>
        </div>

        {/* TAB 1: PRIZE POOL MANAGEMENT */}
        {activeTab === 'prizes' && (
          <section className="mt-6 rounded-3xl border border-white/25 bg-white/12 p-5 backdrop-blur-xl sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-semibold text-white">
                  Danh sách Phần Quà trong Hộp ({orderedPrizes.length})
                </h2>
                <p className="mt-1 text-sm text-emerald-100/75">
                  Mỗi phần quà được đánh số thứ tự liên tiếp từ #1 đến #{Math.max(orderedPrizes.length, 1)} để Random.org quay ngẫu nhiên.
                </p>
              </div>
            </div>

            {/* Add New Prize Form */}
            <form
              onSubmit={handleAddPrize}
              className="mt-6 flex flex-col gap-3 border-b border-white/15 pb-6 sm:flex-row sm:items-end"
            >
              <div>
                <label
                  htmlFor="new-prize-icon"
                  className="mb-1.5 block text-xs font-medium text-emerald-100/80"
                >
                  Biểu tượng
                </label>
                <select
                  id="new-prize-icon"
                  value={newPrizeIcon}
                  onChange={(e) => setNewPrizeIcon(e.target.value)}
                  className="h-11 rounded-xl border border-white/25 bg-[#063225] px-3 text-lg text-white focus:border-amber-300 focus:outline-none"
                >
                  {PRESET_ICONS.map((icon) => (
                    <option key={icon} value={icon}>
                      {icon}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex-1">
                <label
                  htmlFor="new-prize-name"
                  className="mb-1.5 block text-xs font-medium text-emerald-100/80"
                >
                  Tên phần quà mới
                </label>
                <input
                  id="new-prize-name"
                  type="text"
                  value={newPrizeName}
                  onChange={(e) => {
                    setNewPrizeName(e.target.value);
                    if (prizeError) setPrizeError(null);
                  }}
                  placeholder="Ví dụ: Đồng hồ thông minh Apple Watch"
                  className="h-11 w-full rounded-xl border border-white/25 bg-white/10 px-4 text-sm text-white placeholder:text-emerald-100/45 focus:border-amber-300 focus:bg-white/15 focus:outline-none"
                />
              </div>

              <motion.button
                type="submit"
                disabled={isAddingPrize}
                whileTap={{ scale: 0.95 }}
                className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 px-5 text-sm font-semibold text-emerald-950 whitespace-nowrap shrink-0 shadow-lg transition-all hover:from-amber-400 hover:to-amber-500 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                <span>Thêm phần quà</span>
              </motion.button>
            </form>

            {prizeError && (
              <p role="alert" className="mt-3 text-sm text-rose-300">
                {prizeError}
              </p>
            )}

            {/* Numbered Prize List */}
            {orderedPrizes.length === 0 ? (
              <div className="py-12 text-center">
                <Gift className="mx-auto h-10 w-10 text-amber-300/75" />
                <p className="mt-3 text-base font-medium text-white">
                  Chưa có phần quà nào trong danh sách
                </p>
                <p className="mt-1 text-sm text-emerald-100/70">
                  Hãy thêm phần quà đầu tiên ở biểu mẫu phía trên.
                </p>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-white/12">
                {orderedPrizes.map((prize) => {
                  const isEditing = editingId === prize.id;
                  return (
                    <li
                      key={prize.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="w-10 shrink-0 font-mono text-sm font-semibold text-amber-300 tabular-nums">
                          #{prize.index}
                        </span>

                        {isEditing ? (
                          <div className="flex flex-1 flex-wrap items-center gap-2">
                            <select
                              aria-label="Chọn biểu tượng quà"
                              value={editingIcon}
                              onChange={(e) => setEditingIcon(e.target.value)}
                              className="h-9 rounded-lg border border-white/25 bg-[#063225] px-2 text-base text-white"
                            >
                              {PRESET_ICONS.map((icon) => (
                                <option key={icon} value={icon}>
                                  {icon}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={editingName}
                              aria-label="Chỉnh sửa tên phần quà"
                              onChange={(e) => setEditingName(e.target.value)}
                              className="h-9 min-w-[200px] flex-1 rounded-lg border border-amber-300/50 bg-white/15 px-3 text-sm text-white focus:outline-none"
                            />
                          </div>
                        ) : (
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="text-xl" aria-hidden="true">
                              {prize.icon || '🎁'}
                            </span>
                            <span className="truncate text-sm font-medium text-white sm:text-base">
                              {prize.name}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(prize.id)}
                              aria-label={`Lưu phần quà ${prize.name}`}
                              className="flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Lưu</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label="Hủy chỉnh sửa"
                              className="flex h-9 items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>Hủy</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(prize)}
                              aria-label={`Chỉnh sửa phần quà ${prize.name}`}
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-emerald-100/80 transition-colors hover:bg-white/15 hover:text-white"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePrize(prize.id)}
                              aria-label={`Xóa phần quà ${prize.name}`}
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-400/25 bg-rose-500/10 text-rose-200 transition-colors hover:bg-rose-500/25 hover:text-white"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* TAB 2: PLAYERS & WINNERS LEADERBOARD */}
        {activeTab === 'players' && (
          <section className="mt-6 rounded-3xl border border-white/25 bg-white/12 p-5 backdrop-blur-xl sm:p-8">
            {/* Filter, Search & Actions Toolbar */}
            <div className="flex flex-col gap-4 border-b border-white/15 pb-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[260px] flex-1 sm:w-72 sm:flex-initial">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-emerald-100/55" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm theo tên hoặc phần quà..."
                    aria-label="Tìm kiếm người chơi hoặc phần quà"
                    className="h-10 w-full rounded-xl border border-white/20 bg-white/10 pr-3 pl-9 text-sm text-white placeholder:text-emerald-100/50 focus:border-amber-300 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1 rounded-xl border border-white/20 bg-black/20 p-1">
                  <button
                    type="button"
                    onClick={() => setFilterMode('all')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      filterMode === 'all'
                        ? 'bg-white text-emerald-950 shadow-xs'
                        : 'text-emerald-100/80 hover:text-white'
                    }`}
                  >
                    Tất cả người chơi
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('won')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      filterMode === 'won'
                        ? 'bg-white text-emerald-950 shadow-xs'
                        : 'text-emerald-100/80 hover:text-white'
                    }`}
                  >
                    Đã trúng quà
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={filteredPlayers.length === 0}
                  className="flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-white/20 disabled:opacity-45"
                >
                  <Download className="h-4 w-4" />
                  <span>Xuất CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmResetOpen((prev) => !prev)}
                  className="flex h-10 items-center gap-2 rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 text-xs font-semibold text-rose-100 whitespace-nowrap shrink-0 transition-colors hover:bg-rose-500/25"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Đặt lại dữ liệu</span>
                </button>
              </div>
            </div>

            {/* Inline Confirmation Banner for Resetting Data */}
            {confirmResetOpen && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/40 bg-rose-950/55 px-4 py-3 text-sm text-rose-100">
                <span>
                  Xác nhận xóa danh sách người chơi hiện tại? Hành động này không thể hoàn tác.
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={() => handleResetPlayers(false)}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap hover:bg-rose-500"
                  >
                    Xóa người chơi
                  </button>
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={() => handleResetPlayers(true)}
                    className="rounded-lg border border-amber-300/40 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 whitespace-nowrap hover:bg-amber-500/30"
                  >
                    Xóa & Khôi phục quà mẫu
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(false)}
                    className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap hover:bg-white/20"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            )}

            {/* Players Table (Desktop) & Stacked List (Mobile) */}
            {filteredPlayers.length === 0 ? (
              <div className="py-14 text-center">
                <Users className="mx-auto h-10 w-10 text-emerald-200/60" />
                <p className="mt-3 text-base font-medium text-white">
                  {players.length === 0
                    ? 'Chưa có người chơi nào tham gia'
                    : 'Không tìm thấy kết quả phù hợp'}
                </p>
                <p className="mt-1 text-sm text-emerald-100/70">
                  Danh sách sẽ tự động cập nhật ngay khi có người chơi tham gia bốc thăm.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Stacked List */}
                <ul className="mt-4 divide-y divide-white/12 md:hidden tabular-nums">
                  {filteredPlayers.map((player, idx) => (
                    <li key={player.id} className="space-y-1.5 py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-white">
                          <span className="mr-2 font-mono text-xs text-emerald-100/60">
                            {idx + 1}.
                          </span>
                          {player.name}
                        </span>
                        {player.hasPlayed ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300 shrink-0">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Đã bốc thăm</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-200 shrink-0">
                            <Clock className="h-3.5 w-3.5" />
                            <span>Đang chọn</span>
                          </span>
                        )}
                      </div>

                      <div className="text-sm text-white/90">
                        {player.prizeWon ? (
                          <>
                            <span className="mr-1.5 font-mono text-xs font-semibold text-amber-300">
                              #{player.prizeIndex ?? '-'}
                            </span>
                            <span>{player.prizeWon}</span>
                          </>
                        ) : (
                          <span className="text-xs text-emerald-100/50">Chưa mở quà</span>
                        )}
                      </div>

                      <div className="font-mono text-xs text-emerald-100/65">
                        {new Date(player.wonAt || player.createdAt).toLocaleString('vi-VN')}
                      </div>
                    </li>
                  ))}
                </ul>

                {/* Desktop Table */}
                <div className="mt-4 hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/20 text-xs font-semibold text-emerald-100/75">
                        <th className="py-3 pr-4">STT</th>
                        <th className="py-3 pr-4">Người chơi</th>
                        <th className="py-3 pr-4">Trạng thái</th>
                        <th className="py-3 pr-4">Phần quà trúng</th>
                        <th className="py-3 text-right">Thời gian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/12 tabular-nums">
                      {filteredPlayers.map((player, idx) => (
                        <tr key={player.id} className="transition-colors hover:bg-white/5">
                          <td className="py-3 pr-4 font-mono text-xs text-emerald-100/70">
                            {idx + 1}
                          </td>
                          <td className="py-3 pr-4 font-medium text-white">{player.name}</td>
                          <td className="py-3 pr-4">
                            {player.hasPlayed ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 whitespace-nowrap">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                <span>Đã bốc thăm</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-200 whitespace-nowrap">
                                <Clock className="h-3.5 w-3.5 shrink-0" />
                                <span>Đang chọn</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 pr-4">
                            {player.prizeWon ? (
                              <span className="text-white">
                                <span className="mr-1.5 font-mono text-xs font-semibold text-amber-300">
                                  #{player.prizeIndex ?? '-'}
                                </span>
                                <span>{player.prizeWon}</span>
                              </span>
                            ) : (
                              <span className="text-emerald-100/45">—</span>
                            )}
                          </td>
                          <td className="py-3 text-right font-mono text-xs text-emerald-100/75 whitespace-nowrap">
                            {new Date(player.wonAt || player.createdAt).toLocaleString('vi-VN')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        )}

        {/* TAB 3: HOLIDAY BACKGROUND MUSIC SETTINGS */}
        {activeTab === 'music' && (
          <section className="mt-6 rounded-3xl border border-white/25 bg-white/12 p-5 backdrop-blur-xl sm:p-8">
            <div className="mb-6 border-b border-white/15 pb-4">
              <h2 className="font-display text-xl font-semibold text-white">
                Cài đặt Nhạc Nền Giáng Sinh
              </h2>
              <p className="mt-1 text-sm text-emerald-100/75">
                Tải lên tệp nhạc MP3/WAV/OGG/M4A, dán đường dẫn URL, hoặc đặt tệp{' '}
                <code className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-xs text-amber-200">
                  public/music.mp3
                </code>{' '}
                trước khi triển khai Vercel để tự động phát âm lượng lớn khi người chơi vào phòng quà 3D.
              </p>
            </div>

            <div className="max-w-xl">
              <MusicPickerPanel />
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
