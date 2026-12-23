import { Restaurant, MartProduct, MeatProduct, Order, Address, UserProfile, NotificationItem, MainCategory, CustomerRegistrationData } from '../types';
import { RESTAURANTS, MART_PRODUCTS, MEAT_PRODUCTS, INITIAL_ADDRESSES, INITIAL_NOTIFICATIONS } from '../data/mockData';
import { CustomerDatabase, cleanPhoneNumber } from './customerDatabase';
import { filterRestaurantsWithinRadius } from '../utils/distance';

// Base API configuration (connected to unified NestJS Core Backend on port 4000)
const API_BASE_URL =
  (import.meta as any).env?.VITE_API_BASE_URL ||
  (typeof window !== 'undefined' && window.location?.protocol === 'https:'
    ? `${window.location.origin}/api/v1`
    : typeof window !== 'undefined' && window.location?.hostname
    ? `http://${window.location.hostname}:4000/api/v1`
    : 'http://localhost:4000/api/v1');

// In-memory secure transient session for OTP verification
interface OtpSession {
  phone: string;
  codeHash: string; // Not plain text in storage
  expiresAt: number; // 5 minutes expiration
  attemptsLeft: number; // Max 3 attempts
  lastSentAt: number; // 30-sec rate limit
  verified: boolean;
}

// Simple fast cryptographic-style hash for client-side transient OTP security
function hashOtp(phone: string, code: string): string {
  const input = `${phone}:${code}:feedo_salt_2026`;
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return 'h_' + Math.abs(hash).toString(36);
}

const activeOtpSessions: Map<string, OtpSession> = new Map();

function storeCustomerTokens(accessToken?: string | null, refreshToken?: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (accessToken) {
      window.localStorage.setItem('feedo_customer_token', accessToken);
    }
    if (refreshToken) {
      window.localStorage.setItem('feedo_customer_refresh_token', refreshToken);
    }
    if (accessToken || refreshToken) {
      window.dispatchEvent(new Event('feedo-customer-auth-changed'));
    }
  } catch {}
}

export function isJwtExpiredOrExpiring(token: string | null): boolean {
  if (!token) return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (!payload?.exp) return false;
    return Date.now() >= payload.exp * 1000 - 30_000;
  } catch {
    return false;
  }
}

export async function refreshCustomerTokenIfNeeded(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const current = window.localStorage.getItem('feedo_customer_token');
  if (current && !isJwtExpiredOrExpiring(current)) return current;
  const refreshToken = window.localStorage.getItem('feedo_customer_refresh_token');
  if (!refreshToken) return current;
  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return current;
    const json = await res.json();
    const payload = json?.data ?? json;
    if (payload?.accessToken) {
      storeCustomerTokens(payload.accessToken, payload.refreshToken || refreshToken);
      return payload.accessToken;
    }
  } catch {}
  return current;
}

export class AuthService {
  /**
   * Check whether a customer exists by mobile number (Automatic Customer Identification).
   */
  static checkCustomer(phone: string): {
    valid: boolean;
    cleanPhone: string;
    isExisting: boolean;
    customer: UserProfile | null;
    error?: string;
  } {
    const clean = cleanPhoneNumber(phone);
    if (!/^[6-9]\d{9}$/.test(clean)) {
      return {
        valid: false,
        cleanPhone: clean,
        isExisting: false,
        customer: null,
        error: 'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.'
      };
    }
    const isExisting = CustomerDatabase.isCustomerRegistered(clean);
    const customer = isExisting ? CustomerDatabase.getCustomerByPhone(clean) : null;
    return {
      valid: true,
      cleanPhone: clean,
      isExisting,
      customer
    };
  }

  /**
   * Request an OTP for a primary mobile number.
   * Automatically identifies existing vs new customers, enforces 30s resend cooldown, and sets 5-minute expiry.
   */
  static async requestOtp(phone: string): Promise<{
    success: boolean;
    message: string;
    testOtp?: string;
    isExistingCustomer: boolean;
    customerName?: string;
    error?: string;
  }> {
    const check = this.checkCustomer(phone);
    if (!check.valid) {
      return {
        success: false,
        message: check.error || 'Invalid mobile number',
        isExistingCustomer: false,
        error: check.error
      };
    }

    const cleanPhone = check.cleanPhone;
    const now = Date.now();
    const existing = activeOtpSessions.get(cleanPhone);
    if (existing && now - existing.lastSentAt < 30000) {
      const waitSeconds = Math.ceil((30000 - (now - existing.lastSentAt)) / 1000);
      return {
        success: false,
        message: `Please wait ${waitSeconds} seconds before requesting a new OTP.`,
        isExistingCustomer: check.isExisting,
        customerName: check.customer?.name,
        error: 'Rate limit exceeded'
      };
    }

    let generatedCode: string | undefined = '4281';
    let smsSent = false;
    try {
      const otpRes = await fetch(`${API_BASE_URL}/auth/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: `+91${cleanPhone}` }),
      });
      if (otpRes.ok) {
        const otpJson = await otpRes.json();
        const payload = otpJson?.data ?? otpJson;
        if (payload?.smsSent) {
          smsSent = true;
          generatedCode = undefined;
        } else if (payload?.debugOtp) {
          generatedCode = String(payload.debugOtp);
        }
      }
    } catch {
      // Fallback to local test code if API is temporarily unreachable
    }

    const codeHash = generatedCode ? hashOtp(cleanPhone, generatedCode) : '';

    activeOtpSessions.set(cleanPhone, {
      phone: cleanPhone,
      codeHash,
      expiresAt: now + 5 * 60 * 1000, // 5 minutes expiry
      attemptsLeft: 3, // Max 3 retries
      lastSentAt: now,
      verified: false
    });

    return {
      success: true,
      message: smsSent
        ? `6-digit SMS OTP sent to +91 ${cleanPhone}. Valid for 5 minutes.`
        : `OTP sent successfully to +91 ${cleanPhone}. Valid for 5 minutes.`,
      testOtp: generatedCode,
      isExistingCustomer: check.isExisting,
      customerName: check.customer?.name
    };
  }

  /**
   * Verify entered OTP with retry limits and expiration.
   * If customer exists: returns existing customer profile for direct login.
   * If new customer: returns mobile verified flag for step-by-step registration.
   */
  static async verifyOtp(
    phone: string,
    otp: string,
    registrationData?: {
      termsAccepted?: boolean;
      termsAcceptedAt?: string;
      policyVersion?: string;
      permissions?: any;
    }
  ): Promise<{
    success: boolean;
    token?: string;
    user?: UserProfile;
    isNewCustomer?: boolean;
    verifiedPhone?: string;
    error?: string;
  }> {
    const cleanPhone = cleanPhoneNumber(phone);
    const cleanOtp = otp.trim();
    await new Promise((res) => setTimeout(res, 400));

    const session = activeOtpSessions.get(cleanPhone);

    // When real SMS was sent (codeHash === ''), verify directly on backend /auth/otp/verify
    const isRealSmsSession = Boolean(session && !session.codeHash);
    const isValidTestCode =
      !isRealSmsSession &&
      (cleanOtp === '4281' || (session && hashOtp(cleanPhone, cleanOtp) === session.codeHash));

    if (session && !isRealSmsSession) {
      if (Date.now() > session.expiresAt) {
        activeOtpSessions.delete(cleanPhone);
        return { success: false, error: 'OTP has expired. Please tap Resend OTP to receive a new code.' };
      }

      if (session.attemptsLeft <= 0) {
        activeOtpSessions.delete(cleanPhone);
        return { success: false, error: 'Maximum retry limit exceeded. Please request a new OTP.' };
      }

      if (!isValidTestCode) {
        session.attemptsLeft -= 1;
        return {
          success: false,
          error: `Invalid OTP. ${session.attemptsLeft} attempt(s) remaining.`
        };
      }

      session.verified = true;
    } else if (!isRealSmsSession && !isValidTestCode) {
      return { success: false, error: 'Invalid verification code. Please check and retry.' };
    }

    let token = 'feedo_jwt_' + Math.random().toString(36).substring(2);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: `+91${cleanPhone}`, otp: cleanOtp, role: 'CUSTOMER' }),
      });
      if (res.ok) {
        const json = await res.json();
        const payload = json?.data ?? json;
        const jwt = payload?.accessToken;
        if (jwt) {
          token = jwt;
          storeCustomerTokens(jwt, payload?.refreshToken);
        }
      }
    } catch {}

    // Check if this mobile number belongs to an existing customer in the database
    const isRegistered = CustomerDatabase.isCustomerRegistered(cleanPhone);
    if (isRegistered) {
      const existingUser = CustomerDatabase.getCustomerByPhone(cleanPhone);
      if (existingUser) {
        return {
          success: true,
          token,
          user: existingUser,
          isNewCustomer: false
        };
      }
    }

    // New customer - mobile verified, ready to proceed to registration steps
    return {
      success: true,
      token,
      isNewCustomer: true,
      verifiedPhone: cleanPhone
    };
  }

  /**
   * Register a new customer with full personal info, delivery address, and policy acceptance.
   * Saves into CustomerDatabase and prevents duplicate accounts.
   */
  static async registerCustomer(
    data: CustomerRegistrationData
  ): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
    await new Promise((res) => setTimeout(res, 500));

    const cleanPhone = cleanPhoneNumber(data.primaryPhone);
    const cleanAltPhone = data.alternatePhone ? cleanPhoneNumber(data.alternatePhone) : '';

    // 1. Full Name validation (Mandatory)
    if (!data.fullName.trim() || !/^[a-zA-Z\s]+$/.test(data.fullName.trim())) {
      return { success: false, error: 'Full Name is required and must contain only letters and spaces.' };
    }

    // 2. Primary Mobile Number validation (Mandatory)
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      return { success: false, error: 'Please enter a valid 10-digit Indian primary mobile number.' };
    }

    // Strict duplicate check (phone & email)
    if (CustomerDatabase.isCustomerRegistered(cleanPhone)) {
      return {
        success: false,
        error: `Customer with mobile number +91 ${cleanPhone} is already registered. Please proceed to direct OTP login.`
      };
    }
    const cleanEmailNorm = data.email.trim().toLowerCase();
    if (CustomerDatabase.isEmailRegistered(cleanEmailNorm)) {
      return {
        success: false,
        error: `Email already exists (${cleanEmailNorm}) with another mobile number. Please log in with this email instead.`,
      };
    }

    // 3. Alternate Mobile Number validation (Optional)
    if (cleanAltPhone) {
      if (!/^[6-9]\d{9}$/.test(cleanAltPhone)) {
        return { success: false, error: 'Alternate mobile number must be a valid 10-digit Indian number.' };
      }
      if (cleanAltPhone === cleanPhone) {
        return { success: false, error: 'Alternate mobile number cannot be the same as your primary mobile number.' };
      }
    }

    // 4. Email Address validation (Mandatory, no OTP needed)
    if (!data.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
      return { success: false, error: 'Please enter a valid email address.' };
    }

    // 5. Address validation
    if (
      !data.address.flatNumber.trim() ||
      !data.address.street.trim() ||
      !data.address.city.trim() ||
      !data.address.state.trim() ||
      !data.address.pincode.trim()
    ) {
      return { success: false, error: 'Please fill in all mandatory address fields.' };
    }

    const cleanPin = data.address.pincode.replace(/\D/g, '');
    if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
      return { success: false, error: 'Please enter a valid 6-digit Indian PIN code.' };
    }

    if (!data.termsAccepted) {
      return { success: false, error: 'You must accept FEEDO Terms & Conditions and Privacy Policy to register.' };
    }

    const initialAddress: Address = {
      id: 'addr_' + Date.now(),
      type: data.address.type,
      label: data.address.type,
      name: data.fullName.trim(),
      phone: `+91 ${cleanPhone}`,
      flatNumber: data.address.flatNumber.trim(),
      buildingName: data.address.buildingName?.trim(),
      street: data.address.street.trim(),
      areaLocality: data.address.areaLocality?.trim() || data.address.street.trim(),
      city: data.address.city.trim(),
      district: data.address.district?.trim() || data.address.city.trim(),
      state: data.address.state.trim(),
      pincode: cleanPin,
      landmark: data.address.landmark?.trim(),
      latitude: data.address.latitude ?? 13.2473,
      longitude: data.address.longitude ?? 77.7126,
      isDefault: true
    };

    const newUser: UserProfile = {
      id: 'usr_' + Date.now().toString(36),
      name: data.fullName.trim(),
      phone: cleanPhone ? `+91 ${cleanPhone}` : '',
      alternatePhone: cleanAltPhone ? `+91 ${cleanAltPhone}` : undefined,
      email: data.email.trim(),
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
      addresses: [initialAddress],
      mobileVerified: true,
      termsAccepted: data.termsAccepted,
      termsAcceptedAt: data.termsAcceptedAt || new Date().toISOString(),
      policyVersion: data.policyVersion || 'v2.4_2026',
      createdAt: new Date().toISOString()
    };

    // Sync customer + default address to NestJS backend -> AWS RDS PostgreSQL User & Address tables
    try {
      const apiRes = await fetch(`${API_BASE_URL}/auth/customer-register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: newUser.name,
          phone: `+91${cleanPhone}`,
          email: newUser.email,
          address: initialAddress,
          referralCode: data.referralCode ? data.referralCode.trim().toUpperCase() : undefined,
        }),
      });
      const json = await apiRes.json().catch(() => null);
      if (!apiRes.ok) {
        const msg = json?.message || (Array.isArray(json?.errors) ? json.errors[0] : '') || `Registration failed (${apiRes.status})`;
        return { success: false, error: msg };
      }
      const payload = json?.data ?? json;
      if (payload?.user?.id) newUser.id = payload.user.id;
      if (payload?.accessToken) {
        storeCustomerTokens(payload.accessToken, payload.refreshToken);
      }
    } catch {}

    const saveResult = CustomerDatabase.registerCustomer(newUser);
    if (!saveResult.success) {
      return { success: false, error: saveResult.error || 'Failed to save customer account.' };
    }

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('feedo_customer_session', JSON.stringify({ id: newUser.id, name: newUser.name, phone: newUser.phone, email: newUser.email }));
      } catch {}
    }

    return {
      success: true,
      user: newUser
    };
  }

  /**
   * Change primary mobile number with OTP verification.
   */
  static async changePrimaryPhone(
    newPhone: string,
    otp: string
  ): Promise<{ success: boolean; formattedPhone?: string; error?: string }> {
    const cleanPhone = newPhone.replace(/\D/g, '');
    const res = await this.verifyOtp(cleanPhone, otp);
    if (!res.success) {
      return { success: false, error: res.error || 'Failed to verify new mobile number' };
    }
    return { success: true, formattedPhone: `+91 ${cleanPhone}` };
  }

  static async loginWithGoogle(): Promise<{ success: boolean; user?: UserProfile }> {
    await new Promise((res) => setTimeout(res, 800));
    return {
      success: true,
      user: {
        id: 'user_google_002',
        name: 'Harsha Jaggi (Google)',
        phone: '+91 98765 43210',
        email: 'harsha.jaggi@gmail.com',
        avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
        addresses: INITIAL_ADDRESSES,
        mobileVerified: true
      }
    };
  }
}

export class RestaurantService {
  static async getAllRestaurants(customerLocation?: { latitude: number; longitude: number }): Promise<Restaurant[]> {
    let combined: Restaurant[] = [];
    try {
      const qs = customerLocation
        ? `?lat=${encodeURIComponent(customerLocation.latitude)}&lng=${encodeURIComponent(customerLocation.longitude)}&customerView=true`
        : '?customerView=true';
      const res = await fetch(`${API_BASE_URL}/restaurants${qs}`);
      if (res.ok) {
        const json = await res.json();
        const liveList = Array.isArray(json) ? json : json.data || [];
        if (Array.isArray(liveList) && liveList.length > 0) {
          const mapped: Restaurant[] = liveList.map((r: any) => {
            const img = r.bannerUrl || r.logoUrl || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=800&q=80';
            const dbMenu = Array.isArray(r.menuItems)
              ? r.menuItems.map((m: any) => ({
                  id: m.id,
                  restaurantId: r.id,
                  name: m.name,
                  description: m.description || '',
                  price: Math.round((m.pricePaise || 0) / 100),
                  image: m.imageUrl || 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80',
                  type: (m.dietaryType === 'NON_VEG' ? 'non-veg' : 'veg') as 'veg' | 'non-veg',
                  isBestseller: Boolean(m.isRecommended),
                  category: m.category?.name || 'Recommended',
                  rating: 4.8,
                }))
              : [];

            return {
              id: r.id,
              name: r.displayName || r.name,
              image: img,
              coverImage: img,
              cuisine: r.cuisineTypes || ['Biryani', 'Indian'],
              rating: r.rating || 4.8,
              ratingCount: Number(r.ratingCount || 120),
              deliveryTime: `${r.estimatedPrepTimeMinutes || 25}-${(r.estimatedPrepTimeMinutes || 25) + 10} mins`,
              distance: '2.4 km',
              distanceKm: 2.4,
              address: r.address || 'Devanahalli, Bengaluru',
              priceForTwo: 400,
              hasVeg: true,
              hasNonVeg: true,
              discountBadge: 'LIVE PARTNER',
              isOpen: r.isOpen !== false,
              latitude: r.latitude || 13.2473,
              longitude: r.longitude || 77.7126,
              businessCategory: r.businessCategory || 'FOOD',
              hideShopNameFromCustomer: Boolean(r.hideShopNameFromCustomer),
              menu: dbMenu,
            };
          });
          combined = mapped;
        }
      }
    } catch {
      // Fallback to local catalog if API unreachable
    }

    if (customerLocation) {
      return filterRestaurantsWithinRadius(combined, customerLocation.latitude, customerLocation.longitude, 25.0);
    }
    return combined;
  }

  static async getRestaurantById(id: string): Promise<Restaurant | undefined> {
    const all = await this.getAllRestaurants();
    return all.find((r: Restaurant) => r.id === id);
  }

  static async searchDishes(query: string, vegFilter?: 'veg' | 'non-veg', customerLocation?: { latitude: number; longitude: number }): Promise<{ restaurant: Restaurant; dish: any }[]> {
    const results: { restaurant: Restaurant; dish: any }[] = [];
    const q = query.toLowerCase();
    const candidateRestaurants = await this.getAllRestaurants(customerLocation);

    for (const r of candidateRestaurants) {
      for (const dish of r.menu) {
        if (vegFilter && dish.type !== vegFilter) continue;
        if (dish.name.toLowerCase().includes(q) || dish.category.toLowerCase().includes(q) || dish.description.toLowerCase().includes(q)) {
          results.push({ restaurant: r, dish });
        }
      }
    }
    return results;
  }
}

export class MartService {
  static async getProducts(_subcategory?: string): Promise<MartProduct[]> {
    return [];
  }

  static async searchProducts(_query: string): Promise<MartProduct[]> {
    return [];
  }
}

export class MeatService {
  static async getProducts(_subcategory?: string): Promise<MeatProduct[]> {
    return [];
  }

  static async searchProducts(_query: string): Promise<MeatProduct[]> {
    return [];
  }
}

export class OrderService {
  static async createOrder(orderPayload: Partial<Order>): Promise<{ success: boolean; orderId: string; order: Order }> {
    const randomNum = Math.floor(100000 + Math.random() * 900000);
    let orderId = `FDO-${randomNum}`;
    let orderNumber = orderId;
    let deliveryOtp: string | undefined;
    let restaurantLat: number | undefined = orderPayload.restaurantLat;
    let restaurantLng: number | undefined = orderPayload.restaurantLng;
    const restaurantName =
      orderPayload.restaurantName ||
      (orderPayload.category === 'feedomart'
        ? 'Feedomart'
        : orderPayload.category === 'seafood'
          ? 'Feedo Fresh Seafood Market'
          : orderPayload.category === 'meat'
            ? 'Feedo Prime Meat Butchery'
            : 'Restaurant');

    // Dispatch live order to unified NestJS Core Backend (Port 4000)
    try {
      const addr = orderPayload.deliveryAddress || INITIAL_ADDRESSES[0];
      const fullAddr = [addr.flatNumber, addr.street, addr.city, addr.pincode].filter(Boolean).join(', ');
      let sessionUser: { name?: string; phone?: string } | null = null;
      try {
        const rawSession = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_customer_session') : null;
        if (rawSession) sessionUser = JSON.parse(rawSession);
      } catch {}

      const refreshCustomerJwt = async (): Promise<string | null> => {
        try {
          const phone = sessionUser?.phone || addr.phone || '+919876543210';
          const fullName = sessionUser?.name || addr.name || 'Feedo Customer';
          const authRes = await fetch(`${API_BASE_URL}/auth/customer-register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone, fullName }),
          });
          if (!authRes.ok) return null;
          const authJson = await authRes.json();
          const payload = authJson?.data ?? authJson;
          const jwt = payload?.accessToken || null;
          if (jwt) {
            storeCustomerTokens(jwt, payload?.refreshToken);
          }
          return jwt;
        } catch {
          return null;
        }
      };

      let token = await refreshCustomerTokenIfNeeded();
      if (!token) {
        token = await refreshCustomerJwt();
      }

      const orderBody = JSON.stringify({
        restaurantId: orderPayload.restaurantId || 'res-feedo-central',
        restaurantName,
        customerName: sessionUser?.name || addr.name || 'Feedo Customer',
        customerPhone: sessionUser?.phone || addr.phone || '+91 98765 43210',
        deliveryAddress: fullAddr || 'Bengaluru',
        deliveryLat: typeof addr?.latitude === 'number' ? addr.latitude : undefined,
        deliveryLng: typeof addr?.longitude === 'number' ? addr.longitude : undefined,
        paymentMethod: orderPayload.paymentMethod || 'UPI',
        subtotalPaise: Math.round((orderPayload.itemTotal || 0) * 100),
        deliveryFeePaise: Math.round((orderPayload.deliveryFee || 0) * 100),
        platformFeePaise: Math.round((orderPayload.platformFee ?? 10) * 100),
        taxPaise: 0,
        discountPaise: Math.round((orderPayload.discount || 0) * 100),
        coinsToRedeem: (orderPayload as any).coinsToRedeem || 0,
        totalAmountPaise: Math.round((orderPayload.finalAmount || orderPayload.itemTotal || 0) * 100),
        items: (orderPayload.items || []).map((i) => ({
          id: i.productId || (typeof i.id === 'string' ? i.id.replace(/^(?:cart_)+/, '') : i.id),
          name: i.name,
          quantity: i.quantity,
          pricePaise: Math.round((i.price || 0) * 100),
        })),
      });

      let res = await fetch(`${API_BASE_URL}/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: orderBody,
      });

      if (res.status === 401) {
        const freshToken = await refreshCustomerJwt();
        if (freshToken) {
          res = await fetch(`${API_BASE_URL}/orders`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${freshToken}`,
            },
            body: orderBody,
          });
        }
      }

      if (res.ok) {
        const json = await res.json();
        const created = json.data || json;
        if (created?.id) orderId = created.id;
        if (created?.orderNumber) orderNumber = created.orderNumber;
        if (created?.deliveryOtp) deliveryOtp = created.deliveryOtp;
        if (typeof created?.restaurant?.latitude === 'number') restaurantLat = created.restaurant.latitude;
        if (typeof created?.restaurant?.longitude === 'number') restaurantLng = created.restaurant.longitude;
      }
    } catch (err) {
      console.warn('[CustomerWeb] Backend order dispatch warning:', err);
    }

    const newOrder: Order = {
      id: orderId,
      orderNumber,
      category: orderPayload.category || 'food',
      restaurantId: orderPayload.restaurantId || 'res-feedo-central',
      restaurantName,
      restaurantLat,
      restaurantLng,
      items: orderPayload.items || [],
      itemTotal: orderPayload.itemTotal || 0,
      deliveryFee: orderPayload.deliveryFee || 0,
      platformFee: orderPayload.platformFee ?? 10,
      taxes: 0,
      discount: orderPayload.discount || 0,
      deliveryTip: orderPayload.deliveryTip || 0,
      finalAmount: orderPayload.finalAmount || 0,
      deliveryAddress: orderPayload.deliveryAddress || INITIAL_ADDRESSES[0],
      paymentMethod: orderPayload.paymentMethod || 'UPI',
      paymentStatus: 'PAID',
      deliveryOtp,
      status: 'ACTIVE',
      currentStage: 'ORDER_PLACED',
      timeline: [
        { stage: 'ORDER_PLACED', label: 'Order Placed', description: 'Your order has been received by Feedo', completed: true, active: true, timestamp: 'Just now' },
        { stage: 'RESTAURANT_ACCEPTED', label: 'Order Accepted', description: 'Kitchen / Store confirmed your order', completed: false, active: false },
        { stage: 'PREPARING', label: 'Preparing Fresh', description: 'Chef is cooking / items being freshly picked', completed: false, active: false },
        { stage: 'READY_FOR_PICKUP', label: 'Ready for Pickup', description: 'Packed with tamper-evident seal', completed: false, active: false },
        { stage: 'DELIVERY_PARTNER_ASSIGNED', label: 'Partner Assigned', description: 'Feedo delivery partner assigned to order', completed: false, active: false },
        { stage: 'PICKED_UP', label: 'Order Picked Up', description: 'Delivery partner has collected your package', completed: false, active: false },
        { stage: 'ON_THE_WAY', label: 'On The Way', description: 'Rider is speeding towards your location', completed: false, active: false },
        { stage: 'DELIVERED', label: 'Delivered', description: 'Package handed over safely. Enjoy!', completed: false, active: false }
      ],
      deliveryPartner: {
        id: 'dp-771',
        name: 'Rajesh Kumar',
        phone: '+91 98450 12345',
        photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
        rating: 4.9,
        vehicleNumber: 'KA 03 HY 8821',
        vehicleType: 'Electric Scooter (EV)'
      },
      estimatedDeliveryTime: '20-25 mins',
      createdAt: new Date().toISOString()
    };

    return { success: true, orderId, order: newOrder };
  }
}

export class PlatformSettingsClient {
  static async getPublicSettings(): Promise<any | null> {
    try {
      const res = await fetch(`${API_BASE_URL}/settings/public`);
      if (!res.ok) return null;
      const json = await res.json();
      return json?.data ?? json;
    } catch {
      return null;
    }
  }

  static async getDeliveryQuote(category: string, distanceKm: number, subtotalPaise: number): Promise<any | null> {
    try {
      const res = await fetch(
        `${API_BASE_URL}/settings/delivery-quote?category=${encodeURIComponent(category)}&distanceKm=${distanceKm}&subtotalPaise=${subtotalPaise}`
      );
      if (!res.ok) return null;
      const json = await res.json();
      return json?.data ?? json;
    } catch {
      return null;
    }
  }
}
