'use client';

import React from 'react';
import Link from 'next/link';
import type { NavItem } from './navItems';

/**
 * The bar that is live today (full-width on phones, floating pill from md up).
 * Kept as the default so the design options can be compared against it.
 */
export const NavbarDefault: React.FC<{ items: NavItem[] }> = ({ items }) => {
  return (
    <nav
      aria-label="Bottom Navigation"
      className="fixed inset-x-0 bottom-0 z-30 w-full border-t border-[#4D4D4D] bg-[#1E1E1E]/95 backdrop-blur-xl shadow-2xl shadow-black/70 pb-[env(safe-area-inset-bottom)] md:inset-x-auto md:bottom-6 md:left-1/2 md:w-auto md:-translate-x-1/2 md:rounded-2xl md:border md:p-1.5"
    >
      <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-0 px-1 py-1 sm:justify-around sm:gap-0.5 sm:px-1.5 md:max-w-none md:justify-center md:gap-1 md:px-0 md:py-0">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <React.Fragment key={item.href}>
              {item.switchView && (
                <div className="hidden md:block w-[1px] h-6 bg-[#4D4D4D]/70 mx-1" aria-hidden="true" />
              )}
              <Link
                href={item.href}
                title={item.title}
                aria-label={item.title}
                aria-current={item.active ? 'page' : undefined}
                className={`flex shrink-0 items-center justify-center rounded-xl p-2 transition-all duration-200 sm:p-2.5 md:p-3 ${
                  item.active
                    ? 'bg-[#F25623] text-white shadow-md shadow-[#F25623]/30'
                    : item.switchView
                    ? 'text-[#DEDEDE]/60 hover:text-[#F25623] hover:bg-[#2A2A2A]'
                    : 'text-[#DEDEDE]/70 hover:text-white hover:bg-[#2A2A2A]'
                }`}
              >
                <Icon className="w-5 h-5" />
              </Link>
            </React.Fragment>
          );
        })}
      </div>
    </nav>
  );
};
