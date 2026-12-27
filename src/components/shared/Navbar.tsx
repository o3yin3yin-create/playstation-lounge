'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { useLounge } from '../../context/LoungeContext';
import { buildNavItems } from './navbar/navItems';
import { NavbarDefault } from './navbar/NavbarDefault';
import { NavbarPill } from './navbar/NavbarPill';
import { NavbarLabels } from './navbar/NavbarLabels';
import { NavbarCompact } from './navbar/NavbarCompact';

/**
 * Design review build: NEXT_PUBLIC_NAV_VARIANT picks the bar to render.
 *
 *   1 = floating pill, 2 = full-width bar with captions, 3 = compact bar.
 *
 * Unset means the bar that is live today. Once a design is chosen, delete the
 * other three files and keep the winner as the default.
 */
const VARIANT = (process.env.NEXT_PUBLIC_NAV_VARIANT || '').trim();

export const Navbar: React.FC = () => {
  const pathname = usePathname() || '/';
  const { currentRole } = useLounge();

  const { items, isAdminRoute } = buildNavItems(pathname);
  const isStaff = currentRole === 'admin' || currentRole === 'it';

  // The admin area shows the lock screen until a staff passcode is entered, so
  // a bar full of admin shortcuts makes no sense before that.
  if (isAdminRoute && !isStaff) return null;

  if (VARIANT === '1') return <NavbarPill items={items} />;
  if (VARIANT === '2') return <NavbarLabels items={items} />;
  if (VARIANT === '3') return <NavbarCompact items={items} />;
  return <NavbarDefault items={items} />;
};
