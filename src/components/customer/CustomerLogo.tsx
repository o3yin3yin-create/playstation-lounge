'use client';

import React, { useRef } from 'react';
import { useRouter } from 'next/navigation';

/** Five taps on the wordmark, no faster than this apart, open the staff sign-in. */
const TAPS = 5;
const BETWEEN_MS = 2500;

/**
 * The Clash wordmark on the player screens.
 *
 * It is only a logo: no link, no icon, no label and no hint that a staff area
 * exists, because a customer should never feel shut out of a door they can see.
 * The people who work here know the way in — five quick taps on the wordmark
 * land on the staff sign-in, which still asks for the passcode.
 */
export const CustomerLogo: React.FC<{ size?: 'md' | 'lg' }> = ({ size = 'md' }) => {
  const router = useRouter();
  const taps = useRef<number[]>([]);

  const handleTap = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((at) => now - at < BETWEEN_MS), now];
    if (taps.current.length >= TAPS) {
      taps.current = [];
      router.push('/admin');
    }
  };

  return (
    <h1
      className={
        size === 'lg'
          ? 'text-3xl sm:text-4xl font-black tracking-tight text-white flex items-baseline select-none'
          : 'text-2xl sm:text-3xl font-black tracking-tight text-white flex items-baseline select-none'
      }
      onClick={handleTap}
      style={{ WebkitTapHighlightColor: 'transparent', cursor: 'default' }}
    >
      <span dir="ltr" className="inline-block">
        Clash<span className="text-white ms-0.5">.</span>
      </span>
    </h1>
  );
};
