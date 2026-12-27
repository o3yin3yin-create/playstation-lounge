'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Tv,
  Gamepad2,
  Coffee,
  Wallet,
  Wrench,
  Trophy,
  Users,
  ArrowLeftRight
} from 'lucide-react';
import { useLounge } from '../../context/LoungeContext';

interface NavItem {
  href: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
  /** Rendered after a divider, and styled as the "switch screen" action. */
  switchView?: boolean;
}

export const Navbar: React.FC = () => {
  const pathname = usePathname() || '/';
  const { currentRole } = useLounge();

  const isAdminRoute = pathname.startsWith('/admin');
  const isStaff = currentRole === 'admin' || currentRole === 'it';

  // The admin area shows the lock screen until a staff passcode is entered, so
  // a bar full of admin shortcuts makes no sense before that.
  if (isAdminRoute && !isStaff) return null;

  const items: NavItem[] = isAdminRoute
    ? [
        { href: '/admin', title: 'Consoles & Sessions', icon: Tv, active: pathname === '/admin' },
        { href: '/admin/cafe', title: 'Cafe POS & Orders', icon: Coffee, active: pathname === '/admin/cafe' },
        { href: '/admin/games', title: 'Games Library', icon: Gamepad2, active: pathname === '/admin/games' },
        { href: '/admin/finance', title: 'Finance & Shifts', icon: Wallet, active: pathname === '/admin/finance' },
        { href: '/admin/maintenance', title: 'Maintenance Log', icon: Wrench, active: pathname === '/admin/maintenance' },
        { href: '/admin/tournaments', title: 'Tournaments', icon: Trophy, active: pathname === '/admin/tournaments' },
        { href: '/admin/customers', title: 'Customers & Points', icon: Users, active: pathname === '/admin/customers' },
        { href: '/', title: 'Switch to Customer Screen', icon: ArrowLeftRight, active: false, switchView: true },
      ]
    : [
        { href: '/', title: 'Available Consoles', icon: Tv, active: pathname === '/' || pathname === '/customer' },
        { href: '/customer/games', title: 'Browse Games', icon: Gamepad2, active: pathname === '/customer/games' },
        { href: '/customer/menu', title: 'Cafe Menu', icon: Coffee, active: pathname === '/customer/menu' },
        { href: '/customer/tournaments', title: 'Tournaments', icon: Trophy, active: pathname === '/customer/tournaments' },
        { href: '/admin', title: 'Staff / Admin Access', icon: ArrowLeftRight, active: false, switchView: true },
      ];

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
