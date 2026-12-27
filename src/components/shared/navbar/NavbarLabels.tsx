'use client';

import React from 'react';
import Link from 'next/link';
import type { NavItem } from './navItems';

/**
 * Option 2 - full-width bar with captions.
 *
 * Edge to edge, smaller icons, a short label under each one, and the active
 * section marked by a thin orange line on the top edge of the bar instead of
 * a large filled button.
 */
export const NavbarLabels: React.FC<{ items: NavItem[] }> = ({ items }) => (
  <nav
    aria-label="Bottom Navigation"
    className="fixed inset-x-0 bottom-0 z-30 border-t border-[#4D4D4D]/80 bg-[#141414]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl shadow-[0_-8px_24px_rgba(0,0,0,0.45)]"
  >
    <div className="mx-auto flex w-full max-w-2xl items-stretch justify-around px-1">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            title={item.title}
            aria-label={item.title}
            aria-current={item.active ? 'page' : undefined}
            className={`relative flex flex-1 flex-col items-center gap-1 py-2 transition-colors duration-200 ${
              item.active
                ? 'text-[#F25623]'
                : item.switchView
                ? 'text-[#7A7A7A] hover:text-[#F25623]'
                : 'text-[#8C8C8C] hover:text-white'
            }`}
          >
            {item.active && (
              <span
                className="absolute top-0 h-[2px] w-6 rounded-full bg-[#F25623]"
                aria-hidden="true"
              />
            )}
            <Icon className="w-[18px] h-[18px]" />
            <span className="text-[10px] font-semibold leading-none tracking-tight">
              {item.short}
            </span>
          </Link>
        );
      })}
    </div>
  </nav>
);
