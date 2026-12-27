'use client';

import React, { useState } from 'react';
import { ShieldCheck, Lock, CloudOff } from 'lucide-react';
import { useLounge } from '../../context/LoungeContext';
import { ITControlModal } from './ITControlModal';

export const AdminHeaderBar: React.FC = () => {
  const { currentRole, logout, syncStatus, forceSync } = useLounge();
  const [showITModal, setShowITModal] = useState(false);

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
              className="p-1.5 text-[#8C8C8C] hover:text-[#DEDEDE] hover:bg-[#1A1A1A] rounded-lg transition-colors cursor-pointer"
              title="IT Master control panel"
              aria-label="IT Master control panel"
            >
              <ShieldCheck className="w-4 h-4" />
            </button>
          )}
          

          {/* Lock button */}
          <button
            onClick={logout}
            className="p-1.5 text-[#8C8C8C] hover:text-[#F87171] hover:bg-[#1A1A1A] rounded-lg transition-colors cursor-pointer"
            title="Lock System / Logout"
          >
            <Lock className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showITModal && <ITControlModal onClose={() => setShowITModal(false)} />}
    </>
  );
};
