'use client';

import React from 'react';
import Link from 'next/link';
import type { NavItem } from './navItems';

/**
 * Option 1 - floating pill.
 *
 * Same idea as the old bar (a rounded island above the bottom edge) but sized
 * to the screen: it never touches the edges, sits above the home indicator and
 * the active section is marked with a small dot instead of a filled block.
 */
export const NavbarPill: React.FC<{ items: NavItem[] }> = ({ items }) => (
  <nav
    aria-label="Bottom Navigation"
    className="fixed left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#4D4D4D] bg-[#1E1E1E]/95 px-2 py-2 shadow-2xl shadow-black/70 backdrop-blur-xl"
    style={{ bottom: 'calc(0.75rem + env(safe-area-inset-bottom))', maxWidth: 'calc(100% - 1.25rem)' }}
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
              ? 'text-[#8C8C8C] hover:text-[#F25623] hover:bg-[#2A2A2A]'
              : 'text-[#8C8C8C] hover:text-white hover:bg-[#2A2A2A]'
          }`}
        >
          <Icon className="w-5 h-5" />
          {item.active && (
            <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[#F25623]" aria-hidden="true" />
          )}
        </Link>
      );
    })}
  </nav>
);
