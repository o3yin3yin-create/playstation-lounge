'use client';

import React, { useState } from 'react';
import { Search, Plus, Trash2, Users } from 'lucide-react';
import { useLounge } from '../../../context/LoungeContext';
import { Game } from '../../../types';

export default function AdminGamesPage() {
  const { games, devices, addGame, deleteGame } = useLounge();
  const [searchQuery, setSearchQuery] = useState('');

  // Add game modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [title, setTitle] = useState('');
  const [psVersion, setPsVersion] = useState<Game['psVersion']>('Both');
  const [playersCount, setPlayersCount] = useState('1 - 4 Players');

  const filteredGames = games.filter((game) =>
    game.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleAddGameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    addGame({
      title: title.trim(),
      genre: '',
      psVersion,
      playersCount,
      image: '',
      isPopular: false,
    });

    setTitle('');
    setShowAddModal(false);
  };

  return (
    <div className="space-y-6 text-[#DEDEDE]">
      {/* Header */}
      <div dir="ltr" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#333333]/60">
        <div dir="ltr" className="text-left">
          <div className="flex items-baseline gap-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-baseline">
              <span dir="ltr" className="inline-block">Clash<span className="text-white">.</span></span>
            </h1>
            <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">مكتبة الألعاب</span>
          </div>
          <p className="text-xs text-[#8C8C8C] mt-1">
            إدارة مكتبة الألعاب وتسطيبها على الأجهزة
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-black/30 transition-all active:scale-95"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة لعبة جديدة</span>
        </button>
      </div>

      {/* Search Input (No Category Tabs) */}
      <div className="relative w-full">
        <Search className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-3" />
        <input
          type="text"
          placeholder="دور على لعبة..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pr-3 pl-10 py-2.5 rounded-xl bg-[#141414] border border-[#333333] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-white transition-colors"
        />
      </div>

      {/* Games List (Minimal Cards Without Images) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredGames.map((game) => {
          const devicesWithGame = devices.filter((d) => d.games.includes(game.id));

          return (
            <div
              key={game.id}
              className="p-5 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl flex flex-col justify-between space-y-4 hover:border-[#8C8C8C] transition-all"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-base text-white">{game.title}</h3>
                    <div className="flex items-center gap-2 text-xs text-[#8C8C8C] mt-1">
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#8C8C8C]" />
                        {game.playersCount}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#1A1A1A] border border-[#333333] text-[#DEDEDE] font-semibold whitespace-nowrap">
                      {game.psVersion === 'Both' ? 'الاتنين' : game.psVersion}
                    </span>
                    <button
                      onClick={() => {
                        if (confirm(`Are you sure you want to delete "${game.title}"?`)) {
                          deleteGame(game.id);
                        }
                      }}
                      title="حذف اللعبة"
                      className="text-[#8C8C8C] hover:text-rose-500 p-1 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#333333]/50 space-y-1.5 text-xs">
                <div className="text-[#8C8C8C] font-semibold">متسطّبة على ({devicesWithGame.length}):</div>
                <div className="flex flex-wrap gap-1.5">
                  {devicesWithGame.length === 0 ? (
                    <span className="text-[#8C8C8C]/60 text-[11px]">مش متاحة</span>
                  ) : (
                    devicesWithGame.map((d) => (
                      <span
                        key={d.id}
                        className="text-[11px] px-2.5 py-0.5 rounded-xl bg-[#1A1A1A] border border-[#333333]/60 text-white font-medium"
                      >
                        {d.name.split('(')[0].trim()}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* MODAL: ADD GAME */}
      {showAddModal && (
        <div data-modal-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl p-6 space-y-4 text-[#DEDEDE]">
            <div className="flex items-center justify-between pb-3 border-b border-[#333333]/60">
              <h3 className="text-base font-bold text-white">إضافة لعبة جديدة</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-[#8C8C8C] hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddGameSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">اسم اللعبة:</label>
                <input
                  type="text"
                  required
                  placeholder="مثلاً EA SPORTS FC 25، GTA V..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">التوافق:</label>
                  <select
                    value={psVersion}
                    onChange={(e) => setPsVersion(e.target.value as Game['psVersion'])}
                    className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                  >
                    <option value="Both">الاتنين (PS4 و PS5)</option>
                    <option value="PS5">PlayStation 5 بس</option>
                    <option value="PS4">PlayStation 4 بس</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">عدد اللاعبين:</label>
                  <input
                    type="text"
                    required
                    placeholder="مثلاً من 1 لـ 4 لاعبين"
                    value={playersCount}
                    onChange={(e) => setPlayersCount(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs placeholder-[#8C8C8C] focus:outline-none focus:border-white"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] text-[#8C8C8C] hover:text-white text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold shadow-md shadow-black/30"
                >
                  إضافة لعبة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
