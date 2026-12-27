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
        { href: '/admin', title: 'الأجهزة والجلسات', short: 'الأجهزة', icon: Tv, active: pathname === '/admin' },
        { href: '/admin/cafe', title: 'الكافيه والطلبات', short: 'الكافيه', icon: Coffee, active: pathname === '/admin/cafe' },
        { href: '/admin/games', title: 'مكتبة الألعاب', short: 'الألعاب', icon: Gamepad2, active: pathname === '/admin/games' },
        { href: '/admin/finance', title: 'الحسابات والورديات', short: 'الحسابات', icon: Wallet, active: pathname === '/admin/finance' },
        { href: '/admin/maintenance', title: 'سجل الصيانة', short: 'الصيانة', icon: Wrench, active: pathname === '/admin/maintenance' },
        { href: '/admin/tournaments', title: 'البطولات', short: 'البطولات', icon: Trophy, active: pathname === '/admin/tournaments' },
        { href: '/admin/customers', title: 'العملاء والنقاط', short: 'العملاء', icon: Users, active: pathname === '/admin/customers' },
        { href: '/', title: 'شاشة اللاعبين', short: 'اللاعبين', icon: ArrowLeftRight, active: false, switchView: true },
      ],
    };
  }

  return {
    isAdminRoute,
    items: [
      { href: '/', title: 'الأجهزة المتاحة', short: 'الأجهزة', icon: Tv, active: pathname === '/' || pathname === '/customer' },
      { href: '/customer/games', title: 'تصفح الألعاب', short: 'الألعاب', icon: Gamepad2, active: pathname === '/customer/games' },
      { href: '/customer/menu', title: 'منيو الكافيه', short: 'المنيو', icon: Coffee, active: pathname === '/customer/menu' },
      { href: '/customer/tournaments', title: 'البطولات', short: 'البطولات', icon: Trophy, active: pathname === '/customer/tournaments' },
      { href: '/admin', title: 'دخول الموظفين', short: 'الموظفين', icon: ArrowLeftRight, active: false, switchView: true },
    ],
  };
}
