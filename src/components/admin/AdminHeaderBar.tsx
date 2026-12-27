'use client';

import React, { useState } from 'react';
import { ShieldCheck, Lock, Palette, CloudOff } from 'lucide-react';
import { useLounge } from '../../context/LoungeContext';
import { ITControlModal } from './ITControlModal';
import { ThemeCustomizerModal } from './ThemeCustomizerModal';

export const AdminHeaderBar: React.FC = () => {
  const { currentRole, logout, syncStatus, forceSync } = useLounge();
  const [showITModal, setShowITModal] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);

  return (
    <>
      <div className="w-full flex items-center justify-between gap-2 mb-3">
        {/* Left: offline indicator only - an icon, never a badge */}
        <div className="flex items-center gap-2">
          {syncStatus === 'offline' && (
            <button
              onClick={() => forceSync()}
              className="p-1.5 text-[#8C8C8C] hover:text-[#DEDEDE] rounded-lg transition-colors cursor-pointer"
              title="Offline - tap to sync"
              aria-label="Offline - tap to sync"
            >
              <CloudOff className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Right: Theme, Lock Controls */}
        <div className="flex items-center gap-2">
          {currentRole === 'it' && (
            <button
              onClick={() => setShowITModal(true)}
              className="p-1.5 text-[#8C8C8C] hover:text-[#DEDEDE] hover:bg-[#242424] rounded-lg transition-colors cursor-pointer"
              title="IT Master control panel"
              aria-label="IT Master control panel"
            >
              <ShieldCheck className="w-4 h-4" />
            </button>
          )}
          
          {/* Theme & Colors button */}
          <button
            onClick={() => setShowThemeModal(true)}
            className="p-1.5 text-[#8C8C8C] hover:text-[#F25623] hover:bg-[#242424] rounded-lg transition-colors cursor-pointer"
            title="Customize System Colors & Theme"
          >
            <Palette className="w-4 h-4" />
          </button>

          {/* Lock button */}
          <button
            onClick={logout}
            className="p-1.5 text-[#8C8C8C] hover:text-rose-400 hover:bg-[#242424] rounded-lg transition-colors cursor-pointer"
            title="Lock System / Logout"
          >
            <Lock className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showITModal && <ITControlModal onClose={() => setShowITModal(false)} />}
      {showThemeModal && <ThemeCustomizerModal onClose={() => setShowThemeModal(false)} />}
    </>
  );
};
