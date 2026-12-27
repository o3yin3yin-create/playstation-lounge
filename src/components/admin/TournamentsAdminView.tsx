'use client';

import React, { useState } from 'react';
import { formatArabicDateTime } from '@/lib/calculations';
import { Trophy, Plus, Trash2, Users, Check, Play, Flag } from 'lucide-react';
import { useLounge } from '../../context/LoungeContext';
import { NumericInput } from '../shared/NumericInput';
import { formatCurrency } from '../../lib/calculations';
import { Tournament } from '../../types';

const STATUS_LABEL: Record<Tournament['status'], string> = {
  upcoming: 'قادمة',
  ongoing: 'شغالة',
  finished: 'خلصت',
};

const STATUS_CLASS: Record<Tournament['status'], string> = {
  upcoming: 'border-white/15 text-[#A8A8A8]',
  ongoing: 'border-white/20 text-[#DEDEDE]',
  finished: 'border-white/10 text-[#777777]',
};

const fmtTournamentDate = (value?: string) => {
  if (!value) return 'التاريخ لسه';
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return formatArabicDateTime(d);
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
      <div dir="ltr" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#333333]/60">
        <div dir="ltr" className="text-left">
          <div className="flex items-baseline gap-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-baseline">
              <span dir="ltr" className="inline-block">Clash<span className="text-white">.</span></span>
            </h1>
            <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">البطولات</span>
          </div>
          <p className="text-xs text-[#8C8C8C] mt-1">
            اعمل بطولة وسجّل اللاعبين وحرّكها من قادمة لخلصت
          </p>
        </div>

        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-black/30 transition-all active:scale-95"
        >
          <Plus className="w-4 h-4" />
          <span>بطولة جديدة</span>
        </button>
      </div>

      {tournaments.length === 0 ? (
        <div className="p-10 rounded-3xl bg-[#141414] border border-dashed border-[#333333] text-center text-xs text-[#8C8C8C]">
          مفيش بطولات لسه. اعمل أول واحدة.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {tournaments.map((t) => (
            <div key={t.id} className="p-5 rounded-3xl bg-[#141414] border border-[#333333] shadow-xl space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-white" />
                    <h3 className="font-bold text-base text-white">{t.title}</h3>
                  </div>
                  <p className="text-[11px] text-[#8C8C8C] mt-1">
                    {t.game || 'أي لعبة'} · {fmtTournamentDate(t.date)} · الاشتراك {formatCurrency(t.entryFee)}
                    {t.prizePool ? ` · جائزة ${String(t.prizePool).replace(/\s*EGP\s*/gi, ' ').trim()} ج.م` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${STATUS_CLASS[t.status]}`}>
                    {STATUS_LABEL[t.status]}
                  </span>
                  <button
                    onClick={() => {
                      if (confirm(`امسح "${t.title}"؟`)) deleteTournament(t.id);
                    }}
                    className="text-[#8C8C8C] hover:text-[#F87171] p-1 transition-colors"
                    title="امسح البطولة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => updateTournamentStatus(t.id, 'upcoming')}
                  className="px-3 py-1.5 rounded-full text-[11px] font-bold border border-[#333333] bg-[#1A1A1A] text-[#DEDEDE] hover:text-white transition-colors"
                >
                  قادمة
                </button>
                <button
                  onClick={() => updateTournamentStatus(t.id, 'ongoing')}
                  className="px-3 py-1.5 rounded-full text-[11px] font-bold border border-[#333333] bg-[#1A1A1A] text-[#DEDEDE] hover:text-[#D4D4D4] transition-colors flex items-center gap-1"
                >
                  <Play className="w-3 h-3" /> ابدأ
                </button>
                <button
                  onClick={() => updateTournamentStatus(t.id, 'finished')}
                  className="px-3 py-1.5 rounded-full text-[11px] font-bold border border-[#333333] bg-[#1A1A1A] text-[#DEDEDE] hover:text-white transition-colors flex items-center gap-1"
                >
                  <Flag className="w-3 h-3" /> خلّص
                </button>
                <button
                  onClick={() => setRegisteringId(t.id)}
                  className="px-3 py-1.5 rounded-full text-[11px] font-bold border border-white/40 bg-white/5 text-white hover:bg-white/10 transition-colors flex items-center gap-1 ms-auto"
                >
                  <Plus className="w-3 h-3" /> سجّل لاعب
                </button>
              </div>

              <div className="pt-3 border-t border-[#333333]/50 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#8C8C8C]">
                  <Users className="w-3.5 h-3.5" />
                  <span>{t.participants.length}{t.maxParticipants ? ` / ${t.maxParticipants}` : ''} لاعب</span>
                </div>
                {t.participants.length > 0 && (
                  <div className="space-y-1">
                    {t.participants.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-xl bg-[#1A1A1A] border border-[#333333]/50"
                      >
                        <span className="text-white font-medium">
                          {p.name}
                          {p.phone ? <span className="text-[#8C8C8C]"> · {p.phone}</span> : null}
                        </span>
                        <button
                          onClick={() => removeTournamentParticipant(t.id, p.id)}
                          className="text-[#8C8C8C] hover:text-[#F87171]"
                          title="شيل اللاعب"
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
        <div data-modal-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="w-full max-w-md bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl p-6 space-y-4 text-[#DEDEDE]">
            <div className="flex items-center justify-between pb-3 border-b border-[#333333]/60">
              <h3 className="text-base font-bold text-white">بطولة جديدة</h3>
              <button onClick={() => setShowCreate(false)} className="text-[#8C8C8C] hover:text-white p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">الاسم:</label>
                <input
                  type="text"
                  required
                  placeholder="مثلاً كأس رمضان EA FC 25"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">اللعبة:</label>
                  <input
                    type="text"
                    placeholder="EA FC 25"
                    value={game}
                    onChange={(e) => setGame(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">التاريخ والوقت:</label>
                  <input
                    type="text"
                    placeholder="الجمعة 8 م"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">الاشتراك (ج.م):</label>                  <NumericInput
                    min={0}
                    value={entryFee}
                    onNumberChange={setEntryFee}
                    placeholder="0"
                    className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-sm font-bold focus:outline-none focus:border-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">جائزة البطولة:</label>
                  <input
                    type="text"
                    placeholder="1000 ج.م + كأس"
                    value={prizePool}
                    onChange={(e) => setPrizePool(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">أقصى عدد لاعبين:</label>
                <NumericInput
                  min={2}
                  value={maxPlayers}
                  onNumberChange={setMaxPlayers}
                  placeholder="16"
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-sm font-bold focus:outline-none focus:border-white"
                />
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="flex-1 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] text-[#8C8C8C] hover:text-white text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold shadow-md shadow-black/30"
                >
                  اعمل
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REGISTER PLAYER */}
      {registeringId && (
        <div data-modal-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="w-full max-w-sm bg-[#141414] rounded-3xl border border-[#333333] shadow-2xl p-6 space-y-4 text-[#DEDEDE]">
            <div className="flex items-center justify-between pb-3 border-b border-[#333333]/60">
              <h3 className="text-base font-bold text-white">تسجيل لاعب</h3>
              <button onClick={() => setRegisteringId(null)} className="text-[#8C8C8C] hover:text-white p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleRegister} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">اسم اللاعب:</label>
                <input
                  type="text"
                  required
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#DEDEDE] mb-1">التليفون (اختياري):</label>
                <input
                  type="tel"
                  value={playerPhone}
                  onChange={(e) => setPlayerPhone(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#1A1A1A] border border-[#333333] text-white text-xs focus:outline-none focus:border-white"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRegisteringId(null)}
                  className="flex-1 py-2.5 rounded-full border border-[#333333] bg-[#1A1A1A] text-[#8C8C8C] hover:text-white text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-white hover:bg-[#E5E5E5] text-black text-xs font-bold flex items-center justify-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" /> إضافة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
