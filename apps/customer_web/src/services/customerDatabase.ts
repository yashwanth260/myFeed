import { UserProfile } from '../types';
import { INITIAL_ADDRESSES } from '../data/mockData';

const CUSTOMERS_STORAGE_KEY = 'feedo_registered_customers';

// Clean standard 10-digit Indian mobile number
export function cleanPhoneNumber(phone: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  // If number starts with 91 and has 12 digits, extract last 10 digits
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  // Return last 10 digits if longer, or digits as is
  return digits.length > 10 ? digits.slice(-10) : digits;
}

// Initial seeded registered customer
const SEED_CUSTOMERS: UserProfile[] = [
  {
    id: 'usr_feedo_harsha',
    name: 'Harsha Jaggi',
    phone: '+91 98765 43210',
    alternatePhone: '+91 91234 56789',
    email: 'harsha@feedo.app',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
    addresses: INITIAL_ADDRESSES,
    mobileVerified: true,
    termsAccepted: true,
    termsAcceptedAt: '2026-11-01T10:00:00.000Z',
    policyVersion: 'v2.4_2026',
    createdAt: '2026-11-01T10:00:00.000Z'
  }
];

export class CustomerDatabase {
  private static loadCustomers(): UserProfile[] {
    try {
      const stored = localStorage.getItem(CUSTOMERS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.error('Failed to load customers from storage', e);
    }
    // Initialize with seed customer
    this.persistCustomers(SEED_CUSTOMERS);
    return SEED_CUSTOMERS;
  }

  private static persistCustomers(customers: UserProfile[]): void {
    try {
      localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(customers));
    } catch (e) {
      console.error('Failed to persist customers to storage', e);
    }
  }

  /**
   * Check if a mobile number is already registered in the customer database.
   */
  static isCustomerRegistered(phone: string): boolean {
    const clean = cleanPhoneNumber(phone);
    if (!clean) return false;
    const customers = this.loadCustomers();
    return customers.some((c) => cleanPhoneNumber(c.phone) === clean);
  }

  /**
   * Check if an email address is already registered with a different mobile number.
   */
  static isEmailRegistered(email: string): boolean {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || cleanEmail.endsWith('@feedo.local')) return false;
    const customers = this.loadCustomers();
    return customers.some((c) => String(c.email || '').trim().toLowerCase() === cleanEmail);
  }

  /**
   * Retrieve a customer by their unique registered mobile number.
   */
  static getCustomerByPhone(phone: string): UserProfile | null {
    const clean = cleanPhoneNumber(phone);
    if (!clean) return null;
    const customers = this.loadCustomers();
    const found = customers.find((c) => cleanPhoneNumber(c.phone) === clean);
    return found ? { ...found } : null;
  }

  /**
   * Register a new customer in the database.
   * Strictly prevents duplicate accounts using the same verified mobile number.
   */
  static registerCustomer(customer: UserProfile): { success: boolean; error?: string } {
    const clean = cleanPhoneNumber(customer.phone);
    if (!clean) {
      return { success: false, error: 'A valid mobile number is required.' };
    }

    const customers = this.loadCustomers();
    const existingIndex = customers.findIndex((c) => cleanPhoneNumber(c.phone) === clean);
    if (existingIndex !== -1) {
      return {
        success: false,
        error: `Customer with mobile number +91 ${clean} is already registered. Please proceed to direct OTP login.`
      };
    }

    const cleanEmail = String(customer.email || '').trim().toLowerCase();
    if (cleanEmail && !cleanEmail.endsWith('@feedo.local')) {
      const existingEmail = customers.find(
        (c) => String(c.email || '').trim().toLowerCase() === cleanEmail && cleanPhoneNumber(c.phone) !== clean,
      );
      if (existingEmail) {
        return {
          success: false,
          error: `Email already exists (${cleanEmail}) with another mobile number. Please log in with this email instead.`,
        };
      }
    }

    const updated = [customer, ...customers];
    this.persistCustomers(updated);
    return { success: true };
  }

  /**
   * Update an existing customer's profile without overwriting their registered phone.
   */
  static updateCustomer(phone: string, updates: Partial<UserProfile>): { success: boolean; customer?: UserProfile } {
    const clean = cleanPhoneNumber(phone);
    const customers = this.loadCustomers();
    const index = customers.findIndex((c) => cleanPhoneNumber(c.phone) === clean);
    if (index === -1) {
      return { success: false };
    }

    const updatedCustomer: UserProfile = {
      ...customers[index],
      ...updates,
      phone: customers[index].phone // Never overwrite registered primary phone
    };

    customers[index] = updatedCustomer;
    this.persistCustomers(customers);
    return { success: true, customer: updatedCustomer };
  }

  /**
   * Get all registered customers.
   */
  static getAllCustomers(): UserProfile[] {
    return this.loadCustomers();
  }
}
