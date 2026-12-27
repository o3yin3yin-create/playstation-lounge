import { Device, Game, MenuItem, GameSession, Expense, Shift, CustomerLoyalty, MaintenanceItem, Tournament } from '../types';

export const initialGames: Game[] = [];

export const initialDevices: Device[] = [
  {
    id: "dev-1789767509526",
    name: "screen 1",
    type: "PS4",
    games: [],
    notes: "55 inch",
    status: "available",
    hourlyRateMulti: 35,
    controllersCount: 2,
    hourlyRateSingle: 25
  },
  {
    id: "dev-1789767546092",
    name: "screen 2",
    type: "VIP_ROOM",
    games: [],
    notes: "70 inch",
    status: "available",
    vipConsoleType: "PS4",
    hourlyRateMulti: 50,
    controllersCount: 2,
    hourlyRateSingle: 35
  },
  {
    id: "dev-1789768860803",
    name: "screen3",
    type: "VIP_ROOM",
    games: [],
    notes: "55",
    status: "available",
    vipConsoleType: "PS4",
    hourlyRateMulti: 50,
    controllersCount: 2,
    hourlyRateSingle: 35
  }
];

export const initialMenuItems: MenuItem[] = [
  { id: 'menu-espresso-single', name: 'إسبريسو سنجل', nameEn: 'Espresso Single', category: 'hot', price: 30, available: true },
  { id: 'menu-espresso-double', name: 'إسبريسو دبل', nameEn: 'Espresso Double', category: 'hot', price: 40, available: true },
  { id: 'menu-americano', name: 'أمريكانو', nameEn: 'Americano', category: 'hot', price: 45, available: true },
  { id: 'menu-cappuccino', name: 'كابتشينو', nameEn: 'Cappuccino', category: 'hot', price: 45, available: true },
  { id: 'menu-latte', name: 'لاتيه', nameEn: 'Café Latte', category: 'hot', price: 45, available: true },
  { id: 'menu-spanish-latte', name: 'لاتيه سبانيش', nameEn: 'Spanish Latte', category: 'hot', price: 50, available: true },
  { id: 'menu-mocha', name: 'موكا', nameEn: 'Mocha', category: 'hot', price: 45, available: true },
  { id: 'menu-caramel-latte', name: 'لاتيه كراميل', nameEn: 'Caramel Latte', category: 'hot', price: 45, available: true },
  { id: 'menu-vanilla-latte', name: 'لاتيه فانيلا', nameEn: 'Vanilla Latte', category: 'hot', price: 50, available: true },
  { id: 'menu-hazelnut-latte', name: 'لاتيه بندق', nameEn: 'Hazelnut Latte', category: 'hot', price: 50, available: true },
  { id: 'menu-salted-caramel-latte', name: 'لاتيه سولتد كراميل', nameEn: 'Salted Caramel Latte', category: 'hot', price: 50, available: true },
  { id: 'menu-chocolate-latte', name: 'لاتيه شوكولاته', nameEn: 'Chocolate Latte', category: 'hot', price: 50, available: true },
  { id: 'menu-iced-americano', name: 'آيس أمريكانو', nameEn: 'Iced Americano', category: 'cold', price: 40, available: true },
  { id: 'menu-iced-latte', name: 'آيس لاتيه', nameEn: 'Iced Latte', category: 'cold', price: 45, available: true },
  { id: 'menu-iced-spanish-latte', name: 'آيس سبانيش لاتيه', nameEn: 'Iced Spanish Latte', category: 'cold', price: 50, available: true },
  { id: 'menu-iced-mocha', name: 'آيس موكا', nameEn: 'Iced Mocha', category: 'cold', price: 50, available: true },
  { id: 'menu-iced-vanilla-latte', name: 'آيس لاتيه فانيلا', nameEn: 'Iced Vanilla Latte', category: 'cold', price: 50, available: true },
  { id: 'menu-iced-hazelnut-latte', name: 'آيس لاتيه بندق', nameEn: 'Iced Hazelnut Latte', category: 'cold', price: 50, available: true },
  { id: 'menu-iced-caramel-latte', name: 'آيس لاتيه كراميل', nameEn: 'Iced Caramel Latte', category: 'cold', price: 50, available: true },
  { id: 'menu-iced-salted-caramel-latte', name: 'آيس لاتيه سولتد كراميل', nameEn: 'Iced Salted Caramel Latte', category: 'cold', price: 50, available: true },
  { id: 'menu-iced-chocolate-latte', name: 'آيس لاتيه شوكولاته', nameEn: 'Iced Chocolate Latte', category: 'cold', price: 50, available: true },
  { id: 'menu-turkish-coffee', name: 'قهوة تركي', nameEn: 'Turkish Coffee', category: 'hot', price: 25, available: true },
  { id: 'menu-hazelnut-turkish-coffee', name: 'قهوة بندق', nameEn: 'Hazelnut Turkish Coffee', category: 'hot', price: 35, available: true },
  { id: 'menu-caramel-turkish-coffee', name: 'قهوة كراميل', nameEn: 'Caramel Turkish Coffee', category: 'hot', price: 35, available: true },
  { id: 'menu-french-coffee-single', name: 'قهوة فرنسي سنجل', nameEn: 'French Coffee Single', category: 'hot', price: 30, available: true },
  { id: 'menu-french-coffee-double', name: 'قهوة فرنسي دبل', nameEn: 'French Coffee Double', category: 'hot', price: 35, available: true },
  { id: 'menu-tea', name: 'شاي', nameEn: 'Tea', category: 'hot', price: 10, available: true },
  { id: 'menu-tea-with-milk', name: 'شاي بحليب', nameEn: 'Tea with Milk', category: 'hot', price: 15, available: true },
  { id: 'menu-mint-tea', name: 'شاي بالنعناع', nameEn: 'Mint Tea', category: 'hot', price: 10, available: true },
  { id: 'menu-nana-mint', name: 'نعناع', nameEn: 'Nana Mint', category: 'hot', price: 10, available: true },
  { id: 'menu-anise', name: 'ينسون', nameEn: 'Anise', category: 'hot', price: 10, available: true },
  { id: 'menu-hibiscus', name: 'كركديه', nameEn: 'Hibiscus', category: 'hot', price: 10, available: true },
  { id: 'menu-sting', name: 'ستينج', nameEn: 'Sting', category: 'cold', price: 15, available: true },
  { id: 'menu-schweppes', name: 'شويبس', nameEn: 'Schweppes', category: 'cold', price: 15, available: true },
  { id: 'menu-water-small', name: 'مياه صغيرة', nameEn: 'Water Small', category: 'cold', price: 10, available: true },
  { id: 'menu-pepsi', name: 'بيبسي', nameEn: 'Pepsi', category: 'cold', price: 15, available: true },
  { id: 'menu-7up', name: '7UP', nameEn: '7UP', category: 'cold', price: 15, available: true },
  { id: 'menu-mirinda', name: 'ميرندا', nameEn: 'Mirinda', category: 'cold', price: 15, available: true },
];

export const initialSessions: GameSession[] = [];

export const initialExpenses: Expense[] = [];

export const initialCustomers: CustomerLoyalty[] = [];

export const initialMaintenance: MaintenanceItem[] = [];

export const initialTournaments: Tournament[] = [];

export const initialShift: Shift = {
  id: 'shift-1',
  openedAt: new Date().toISOString(),
  cashierName: 'Admin',
  startingCash: 0,
  status: 'open'
};
