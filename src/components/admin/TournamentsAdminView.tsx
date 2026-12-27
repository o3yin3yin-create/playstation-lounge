'use client';

import React, { useState } from 'react';
import { Trophy, Plus, Trash2, Users, Check, Play, Flag } from 'lucide-react';
import { useLounge } from '../../context/LoungeContext';
import { formatCurrency } from '../../lib/calculations';
import { Tournament } from '../../types';

const STATUS_LABEL: Record<Tournament['status'], string> = {
  upcoming: 'Upcoming',
  ongoing: 'Ongoing',
  finished: 'Finished',
};

const STATUS_CLASS: Record<Tournament['status'], string> = {
  upcoming: 'bg-sky-500/10 border-sky-500/30 text-sky-300',
  ongoing: 'bg-amber-500/10 border-amber-500/30 text-amber-300',
  finished: 'bg-zinc-800/80 border-zinc-600/60 text-zinc-300',
};

const fmtTournamentDate = (value?: string) => {
  if (!value) return 'Date TBD';
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const TournamentsAdminView: React.FC = () => {
  const {
    tournaments,
    addTournament,
    updateTournamentStatus,
    deleteTournament,
    addTournamentParticipant,
    removeTournamentParticipant,
  } = useLounge();

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [game, setGame] = useState('');
  const [date, setDate] = useState('');
  const [entryFee, setEntryFee] = useState<number>(0);
  const [prizePool, setPrizePool] = useState('');
  const [maxPlayers, setMaxPlayers] = useState<number>(16);

  const [registeringId, setRegisteringId] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState('');
  const [playerPhone, setPlayerPhone] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    addTournament({
      title: title.trim(),
      game: game.trim(),
      date: date.trim(),
      entryFee,
      prizePool: prizePool.trim(),
      maxParticipants: maxPlayers,
    });

    setTitle('');
    setGame('');
    setDate('');
    setEntryFee(0);
    setPrizePool('');
    setMaxPlayers(16);
    setShowCreate(false);
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!registeringId || !playerName.trim()) return;

    addTournamentParticipant(registeringId, playerName, playerPhone);
    setPlayerName('');
    setPlayerPhone('');
    setRegisteringId(null);
  };

  return (
    <div className="space-y-6 text-[#DEDEDE]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#4D4D4D]/60">
        <div>
          <div className="flex items-baseline gap-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-baseline">
              Clash<span className="text-[#F25623]">.</span>
            </h1>
            <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">Tournaments</span>
          </div>
          <p className="text-xs text-[#8C8C8C] mt-1">
            Create a tournament, register players, and move it from upcoming to finished
          </p>
        </div>

        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2.5 rounded-full bg-[#F25623] hover:bg-[#E04816] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-[#F25623]/25 transition-all active:scale-95"
        >
          <Plus className="w-4 h-4" />
          <span>New Tournament</span>
        </button>
      </div>

      {tournaments.length === 0 ? (
        <div className="p-10 rounded-3xl bg-[#1E1E1E] border border-dashed border-[#4D4D4D] text-center text-xs text-[#8C8C8C]">
          No tournaments yet. Create the first one.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {tournaments.map((t) => (
            <div key={t.id} className="p-5 rounded-3xl bg-[#1E1E1E] border border-[#4D4D4D] shadow-xl space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-[#F25623]" />
                    <h3 className="font-bold text-base text-white">{t.title}</h3>
                  </div>
                  <p className="text-[11px] text-[#8C8C8C] mt-1">
                    {t.game || 'Any game'} · {fmtTournamentDate(t.date)} · entry {formatCurrency(t.entryFee)}
                    {t.prizePool ? ` · prize ${t.prizePool}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${STATUS_CLASS[t.status]}`}>
                    {STATUS_LABEL[t.status]}
                  </span>
                  <button
                    onClick={() => {
                      if (confirm(`Delete "${t.title}"?`)) deleteTournament(t.id);
                    }}
                    className="text-[#8C8C8C] hover:text-rose-400 p-1 transition-colors"
                    title="Delete tournament"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => updateTournamentStatus(t.id, 'upcoming')}
                  className="px-3 py-1.5 rounded-full text-[11px] font-bold border border-[#4D4D4D] bg-[#242424] text-[#DEDEDE] hover:text-white transition-colors"
                >
                  Upcoming
                </button>
                <button
                  onClick={() => updateTournamentStatus(t.id, 'ongoing')}
                  className="px-3 py-1.5 rounded-full text-[11px] font-bold border border-[#4D4D4D] bg-[#242424] text-[#DEDEDE] hover:text-amber-300 transition-colors flex items-center gap-1"
                >
                  <Play className="w-3 h-3" /> Start
                </button>
                <button
                  onClick={() => updateTournamentStatus(t.id, 'finished')}
                  className="px-3 py-1.5 rounded-full text-[11px] font-bold border border-[#4D4D4D] bg-[#242424] text-[#DEDEDE] hover:text-emerald-300 transition-colors flex items-center gap-1"
                >
                  <Flag className="w-3 h-3" /> Finish
                </button>
                <button
                  onClick={() => setRegisteringId(t.id)}
                  className="px-3 py-1.5 rounded-full text-[11px] font-bold border border-[#F25623]/40 bg-[#F25623]/10 text-[#F25623] hover:bg-[#F25623]/20 transition-colors flex items-center gap-1 ml-auto"
                >
                  <Plus className="w-3 h-3" /> Register player
                </button>
              </div>

              <div className="pt-3 border-t border-[#4D4D4D]/50 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#8C8C8C]">
                  <Users className="w-3.5 h-3.5" />
                  <span>{t.participants.length}{t.maxParticipants ? ` / ${t.maxParticipants}` : ''} players</span>
                </div>
                {t.participants.length > 0 && (
                  <div className="space-y-1">
                    {t.participants.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-xl bg-[#242424] border border-[#4D4D4D]/50"
                      >
                        <span className="text-white font-medium">
                          {p.name}
                          {p.phone ? <span className="text-[#8C8C8C]"> · {p.phone}</span> : null}
                        </span>
                        <button
                          onClick={() => removeTournamentParticipant(t.id, p.id)}
                          className="text-[#8C8C8C] hover:text-rose-400"
                          title="Remove player"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CREATE */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="w-full max-w-md bg-[#1E1E1E] rounded-3xl border border-[#4D4D4D] shadow-2xl p-6 space-y-4 text-[#DEDEDE]">
            <div className="flex items-center justify-between pb-3 border-b border-[#4D4D4D]/60">
              <h3 className="text-base font-bold text-white">New Tournament</h3>
              <button onClick={() => setShowCreate(false)} className="text-[#8C8C8C] hover:text-white p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">Title:</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. EA FC 25 Ramadan Cup"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#242424] border border-[#4D4D4D] text-white text-xs focus:outline-none focus:border-[#F25623]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">Game:</label>
                  <input
                    type="text"
                    placeholder="EA FC 25"
                    value={game}
                    onChange={(e) => setGame(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#242424] border border-[#4D4D4D] text-white text-xs focus:outline-none focus:border-[#F25623]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">Date &amp; time:</label>
                  <input
                    type="text"
                    placeholder="Fri 8 PM"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#242424] border border-[#4D4D4D] text-white text-xs focus:outline-none focus:border-[#F25623]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">Entry fee (EGP):</label>                  <input
                    type="number"
                    min="0"
                    value={entryFee || ''}
                    onChange={(e) => setEntryFee(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl bg-[#242424] border border-[#4D4D4D] text-white text-sm font-bold focus:outline-none focus:border-[#F25623]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">Prize pool:</label>
                  <input
                    type="text"
                    placeholder="1000 EGP + trophy"
                    value={prizePool}
                    onChange={(e) => setPrizePool(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#242424] border border-[#4D4D4D] text-white text-xs focus:outline-none focus:border-[#F25623]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">Max participants:</label>
                <input
                  type="number"
                  min="2"
                  value={maxPlayers || ''}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl bg-[#242424] border border-[#4D4D4D] text-white text-sm font-bold focus:outline-none focus:border-[#F25623]"
                />
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="flex-1 py-2.5 rounded-full border border-[#4D4D4D] bg-[#242424] text-[#8C8C8C] hover:text-white text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-[#F25623] hover:bg-[#E04816] text-white text-xs font-bold shadow-md shadow-[#F25623]/25"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REGISTER PLAYER */}
      {registeringId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="w-full max-w-sm bg-[#1E1E1E] rounded-3xl border border-[#4D4D4D] shadow-2xl p-6 space-y-4 text-[#DEDEDE]">
            <div className="flex items-center justify-between pb-3 border-b border-[#4D4D4D]/60">
              <h3 className="text-base font-bold text-white">Register Player</h3>
              <button onClick={() => setRegisteringId(null)} className="text-[#8C8C8C] hover:text-white p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleRegister} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">Player name:</label>
                <input
                  type="text"
                  required
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#242424] border border-[#4D4D4D] text-white text-xs focus:outline-none focus:border-[#F25623]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">Phone (optional):</label>
                <input
                  type="tel"
                  value={playerPhone}
                  onChange={(e) => setPlayerPhone(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#242424] border border-[#4D4D4D] text-white text-xs focus:outline-none focus:border-[#F25623]"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRegisteringId(null)}
                  className="flex-1 py-2.5 rounded-full border border-[#4D4D4D] bg-[#242424] text-[#8C8C8C] hover:text-white text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-[#F25623] hover:bg-[#E04816] text-white text-xs font-bold flex items-center justify-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
