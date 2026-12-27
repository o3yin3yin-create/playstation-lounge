'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { useLounge } from '../../context/LoungeContext';
import { buildNavItems } from './navbar/navItems';
import { NavbarPill } from './navbar/NavbarPill';

/**
 * The app's bottom navigation: a floating pill, inset from both edges and
 * lifted above the home indicator, with the active section marked by a dot.
 */
export const Navbar: React.FC = () => {
  const pathname = usePathname() || '/';
  const { currentRole } = useLounge();

  const { items, isAdminRoute } = buildNavItems(pathname);
  const isStaff = currentRole === 'admin' || currentRole === 'it';

  // The admin area shows the lock screen until a staff passcode is entered, so
  // a bar full of admin shortcuts makes no sense before that.
  if (isAdminRoute && !isStaff) return null;

  return <NavbarPill items={items} />;
};
