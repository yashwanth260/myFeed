import * as fs from 'fs';
import * as path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'apps/api/data');
const DB_FILE = path.join(DATA_DIR, 'feedo-db.json');

export interface LocalDbSnapshot {
  users: any[];
  activities: any[];
  deliveryPartners: any[];
  restaurants: any[];
  orders: any[];
  bankVerifications: any[];
}

let cachedSnapshot: LocalDbSnapshot | null = null;

export function loadLocalDb(): LocalDbSnapshot {
  if (cachedSnapshot) return cachedSnapshot;
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      cachedSnapshot = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        activities: Array.isArray(parsed.activities) ? parsed.activities : [],
        deliveryPartners: Array.isArray(parsed.deliveryPartners) ? parsed.deliveryPartners : [],
        restaurants: Array.isArray(parsed.restaurants) ? parsed.restaurants : [],
        orders: Array.isArray(parsed.orders)
          ? parsed.orders.map((o: any) => ({
              ...o,
              createdAt: o.createdAt ? new Date(o.createdAt) : new Date(),
              updatedAt: o.updatedAt ? new Date(o.updatedAt) : new Date(),
            }))
          : [],
        bankVerifications: Array.isArray(parsed.bankVerifications) ? parsed.bankVerifications : [],
      };
      return cachedSnapshot;
    }
  } catch (err) {
    console.warn('[LocalDB] Failed to load feedo-db.json, starting fresh:', err);
  }
  cachedSnapshot = {
    users: [],
    activities: [],
    deliveryPartners: [],
    restaurants: [],
    orders: [],
    bankVerifications: [],
  };
  return cachedSnapshot;
}

export function saveLocalDb(partial?: Partial<LocalDbSnapshot>): void {
  const snap = loadLocalDb();
  if (partial) {
    if (partial.users) snap.users = partial.users;
    if (partial.activities) snap.activities = partial.activities;
    if (partial.deliveryPartners) snap.deliveryPartners = partial.deliveryPartners;
    if (partial.restaurants) snap.restaurants = partial.restaurants;
    if (partial.orders) snap.orders = partial.orders;
    if (partial.bankVerifications) snap.bankVerifications = partial.bankVerifications;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(snap, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[LocalDB] Failed to persist feedo-db.json:', err);
  }
}
