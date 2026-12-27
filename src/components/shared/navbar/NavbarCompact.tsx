'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MoreHorizontal, X } from 'lucide-react';
import type { NavItem } from './navItems';

/**
 * Option 3 - compact bar.
 *
 * The four sections a shift touches constantly stay on the bar; everything
 * else (repairs, tournaments, customers, switching screens) moves into a small
 * sheet behind "More", so the bar never crowds.
 */
export const NavbarCompact: React.FC<{ items: NavItem[] }> = ({ items }) => {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Close the sheet whenever the route changes.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const primary = items.slice(0, 4);
  const overflow = items.slice(4);

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-30 bg-black/50" onClick={() => setOpen(false)} aria-hidden="true" />
      )}

      <nav
        aria-label="Bottom Navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#4D4D4D]/80 bg-[#141414]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl shadow-[0_-8px_24px_rgba(0,0,0,0.45)]"
      >
        {open && (
          <div
            className="absolute bottom-full left-1/2 mb-3 w-[min(20rem,calc(100%-1.5rem))] -translate-x-1/2 overflow-hidden rounded-2xl border border-[#4D4D4D] bg-[#1E1E1E] shadow-2xl shadow-black/70"
            role="menu"
          >
            <div className="flex items-center justify-between border-b border-[#4D4D4D]/60 px-4 py-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C8C8C]">More</span>
              <button
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-[#8C8C8C] hover:bg-[#2A2A2A] hover:text-white"
                aria-label="Close menu"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {overflow.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 px-4 py-3 text-sm font-semibold transition-colors ${
                    item.active
                      ? 'bg-[#F25623]/10 text-[#F25623]'
                      : 'text-[#DEDEDE] hover:bg-[#2A2A2A]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.title}</span>
                </Link>
              );
            })}
          </div>
        )}

        <div className="mx-auto flex w-full max-w-lg items-stretch justify-around px-2">
          {primary.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.title}
                aria-label={item.title}
                aria-current={item.active ? 'page' : undefined}
                className={`relative flex flex-1 items-center justify-center py-3.5 transition-colors duration-200 ${
                  item.active ? 'text-[#F25623]' : 'text-[#8C8C8C] hover:text-white'
                }`}
              >
                {item.active && (
                  <span className="absolute top-0 h-[2px] w-8 rounded-full bg-[#F25623]" aria-hidden="true" />
                )}
                <Icon className="w-[22px] h-[22px]" />
              </Link>
            );
          })}

          <button
            onClick={() => setOpen((v) => !v)}
            aria-label="More sections"
            aria-expanded={open}
            className={`relative flex flex-1 items-center justify-center py-3.5 transition-colors duration-200 ${
              open || overflow.some((i) => i.active) ? 'text-[#F25623]' : 'text-[#8C8C8C] hover:text-white'
            }`}
          >
            <MoreHorizontal className="w-[22px] h-[22px]" />
          </button>
        </div>
      </nav>
    </>
  );
};
