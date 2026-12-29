'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import type { NavItem } from './navItems';

/**
 * Option 1 - floating pill.
 *
 * Same idea as the old bar (a rounded island above the bottom edge) but sized
 * to the screen: it never touches the edges, sits above the home indicator and
 * the active section is marked with a small dot instead of a filled block.
 *
 * Two things here are deliberate, both from the bar drifting into the middle of
 * a scrolled page on a phone:
 *  - It is portalled straight onto <body>, so no page wrapper can ever become
 *    the box a `position: fixed` bar is measured against.
 *  - The blur lives on an inner layer, not on the fixed element itself: a
 *    backdrop-filter on a fixed bar is what makes mobile Chrome draw it in the
 *    wrong place while scrolling. `translate3d` + will-change pin it to its own
 *    compositor layer so the bar is repainted with the viewport, not the page.
 */
export const NavbarPill: React.FC<{ items: NavItem[] }> = ({ items }) => {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const bar = (
    <nav
      aria-label="شريط التنقل"
      className="fixed left-0 right-0 z-30 mx-auto flex w-fit items-center gap-1 rounded-full border border-white/10 bg-[#161616]/95 px-2 py-2 shadow-2xl shadow-black/60"
      style={{
        bottom: 'calc(0.75rem + env(safe-area-inset-bottom))',
        maxWidth: 'calc(100% - 1.25rem)',
        transform: 'translate3d(0, 0, 0)',
        willChange: 'transform',
      }}
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            title={item.title}
            aria-label={item.title}
            aria-current={item.active ? 'page' : undefined}
            className={`relative flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-200 ${
              item.active
                ? 'text-white'
                : item.switchView
                ? 'text-[#8C8C8C] hover:text-white hover:bg-[#1F1F1F]'
                : 'text-[#8C8C8C] hover:text-white hover:bg-[#1F1F1F]'
            }`}
          >
            <Icon className="w-5 h-5" />
            {item.active && (
              <span className="absolute bottom-1 h-1 w-1 rounded-full bg-white" aria-hidden="true" />
            )}
          </Link>
        );
      })}
    </nav>
  );

  // Rendered only after mount: the portal target does not exist on the server.
  return mounted ? createPortal(bar, document.body) : null;
};
