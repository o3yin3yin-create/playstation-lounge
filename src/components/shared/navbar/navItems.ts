import type { ComponentType } from 'react';
import {
  Tv,
  Gamepad2,
  Coffee,
  Wallet,
  Wrench,
  Trophy,
  Users,
  ArrowLeftRight,
} from 'lucide-react';

export interface NavItem {
  href: string;
  /** Tooltip / accessibility label. */
  title: string;
  /** Short caption shown under the icon in the labelled variant. */
  short: string;
  icon: ComponentType<{ className?: string }>;
  active: boolean;
  /** The "switch to the other screen" action, kept apart from the sections. */
  switchView?: boolean;
}

export function buildNavItems(pathname: string): { items: NavItem[]; isAdminRoute: boolean } {
  const isAdminRoute = pathname.startsWith('/admin');

  if (isAdminRoute) {
    return {
      isAdminRoute,
      items: [
        { href: '/admin', title: 'Consoles & Sessions', short: 'Consoles', icon: Tv, active: pathname === '/admin' },
        { href: '/admin/cafe', title: 'Cafe POS & Orders', short: 'Cafe', icon: Coffee, active: pathname === '/admin/cafe' },
        { href: '/admin/games', title: 'Games Library', short: 'Games', icon: Gamepad2, active: pathname === '/admin/games' },
        { href: '/admin/finance', title: 'Finance & Shifts', short: 'Finance', icon: Wallet, active: pathname === '/admin/finance' },
        { href: '/admin/maintenance', title: 'Maintenance Log', short: 'Repairs', icon: Wrench, active: pathname === '/admin/maintenance' },
        { href: '/admin/tournaments', title: 'Tournaments', short: 'Cups', icon: Trophy, active: pathname === '/admin/tournaments' },
        { href: '/admin/customers', title: 'Customers & Points', short: 'Customers', icon: Users, active: pathname === '/admin/customers' },
        { href: '/', title: 'Switch to Customer Screen', short: 'Switch', icon: ArrowLeftRight, active: false, switchView: true },
      ],
    };
  }

  return {
    isAdminRoute,
    items: [
      { href: '/', title: 'Available Consoles', short: 'Consoles', icon: Tv, active: pathname === '/' || pathname === '/customer' },
      { href: '/customer/games', title: 'Browse Games', short: 'Games', icon: Gamepad2, active: pathname === '/customer/games' },
      { href: '/customer/menu', title: 'Cafe Menu', short: 'Menu', icon: Coffee, active: pathname === '/customer/menu' },
      { href: '/customer/tournaments', title: 'Tournaments', short: 'Cups', icon: Trophy, active: pathname === '/customer/tournaments' },
      { href: '/admin', title: 'Staff / Admin Access', short: 'Staff', icon: ArrowLeftRight, active: false, switchView: true },
    ],
  };
}
