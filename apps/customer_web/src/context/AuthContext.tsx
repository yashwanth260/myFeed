import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserProfile, Address, CustomerRegistrationData } from '../types';
import { INITIAL_ADDRESSES } from '../data/mockData';
import { AuthService } from '../services/api';
import { getCurrentDeviceGpsLocation } from '../utils/geolocation';
import { reverseGeocodeCoordinates } from '../utils/geocoding';
import { CustomerDatabase } from '../services/customerDatabase';

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  loginWithPhone: (
    phone: string,
    otp: string,
    registrationData?: {
      termsAccepted?: boolean;
      termsAcceptedAt?: string;
      policyVersion?: string;
      permissions?: any;
    }
  ) => Promise<{ success: boolean; error?: string }>;
  loginWithGoogle: () => Promise<void>;
  guestLogin: () => void;
  logout: () => void;
  updateProfile: (profile: Partial<UserProfile>) => void;
  completeRegistration: (data: CustomerRegistrationData) => Promise<{ success: boolean; error?: string }>;
  changePrimaryPhone: (newPhone: string, otp: string) => Promise<{ success: boolean; error?: string }>;
  deleteAccount: () => void;
  addresses: Address[];
  addAddress: (address: Omit<Address, 'id'>) => Address;
  editAddress: (id: string, updated: Partial<Address>) => void;
  deleteAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;
  selectedAddress: Address;
  setSelectedAddress: (address: Address) => void;
}

const DEFAULT_USER: UserProfile = {
  id: 'usr_feedo_guest',
  name: 'Harsha Jaggi',
  phone: '+91 98765 43210',
  email: 'harsha@feedo.app',
  avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
  addresses: INITIAL_ADDRESSES,
  mobileVerified: true,
  termsAccepted: true,
  termsAcceptedAt: '2026-11-01T10:00:00.000Z',
  policyVersion: 'v2.4_2026'
};

const clearAccountScopedStorage = () => {
  const keys = [
    'feedo_cart_items',
    'feedo_cart_category',
    'feedo_cart_restaurant_id',
    'feedo_cart_restaurant_name',
    'feedo_cart_coupon',
    'feedo_cart_coins_redeem',
    'feedo_cart_tip',
    'feedo_cart_tip_v2',
    'feedo_notifications',
    'feedo_fav_restaurants',
    'feedo_fav_dishes',
    'feedo_addresses',
    'feedo_selected_address',
    'feedo_customer_reg_draft',
  ];
  keys.forEach((k) => {
    try { localStorage.removeItem(k); } catch {}
  });
};

const getAccountKey = (u: UserProfile | null): string => {
  if (!u) return '';
  return (u.email || u.id || u.phone || '').trim().toLowerCase();
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem('feedo_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [addresses, setAddresses] = useState<Address[]>(() => {
    try {
      const saved = localStorage.getItem('feedo_addresses');
      const parsed = saved ? JSON.parse(saved) : null;
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_ADDRESSES;
    } catch {
      return INITIAL_ADDRESSES;
    }
  });

  const [selectedAddress, setSelectedAddress] = useState<Address>(() => {
    try {
      const savedSel = localStorage.getItem('feedo_selected_address');
      if (savedSel) return JSON.parse(savedSel);
    } catch {}
    return addresses.find(a => a.isDefault) || addresses[0] || INITIAL_ADDRESSES[0];
  });

  useEffect(() => {
    if (user) {
      const nextKey = getAccountKey(user);
      const prevKey = localStorage.getItem('feedo_active_account_key') || '';
      if (prevKey && nextKey && prevKey !== nextKey) {
        clearAccountScopedStorage();
        const nextAddresses = user.addresses && user.addresses.length > 0 ? user.addresses : INITIAL_ADDRESSES;
        setAddresses(nextAddresses);
        setSelectedAddress(nextAddresses.find((a) => a.isDefault) || nextAddresses[0] || INITIAL_ADDRESSES[0]);
        window.dispatchEvent(new Event('feedo-customer-account-reset'));
      }
      if (nextKey) {
        localStorage.setItem('feedo_active_account_key', nextKey);
      }
      localStorage.setItem('feedo_user', JSON.stringify(user));
      localStorage.setItem('feedo_customer_session', JSON.stringify({ id: user.id, name: user.name, phone: user.phone, email: user.email }));
    } else {
      localStorage.removeItem('feedo_user');
    }
  }, [user]);

  useEffect(() => {
    const syncFromStorage = () => {
      try {
        const saved = localStorage.getItem('feedo_user');
        if (saved) {
          setUser(JSON.parse(saved));
        }
      } catch {}
    };
    window.addEventListener('feedo-customer-auth-changed', syncFromStorage);
    return () => window.removeEventListener('feedo-customer-auth-changed', syncFromStorage);
  }, []);

  useEffect(() => {
    if (!user) return;
    const key = getAccountKey(user).replace(/[^a-z0-9_.-]/g, '_');
    localStorage.setItem('feedo_addresses', JSON.stringify(addresses));
    if (key) localStorage.setItem(`feedo_addresses_${key}`, JSON.stringify(addresses));
  }, [addresses, user]);

  useEffect(() => {
    if (!user || !selectedAddress) return;
    const key = getAccountKey(user).replace(/[^a-z0-9_.-]/g, '_');
    localStorage.setItem('feedo_selected_address', JSON.stringify(selectedAddress));
    if (key) localStorage.setItem(`feedo_selected_address_${key}`, JSON.stringify(selectedAddress));
  }, [selectedAddress, user]);

  const syncCustomerActivity = (u: UserProfile, action: string, loginMethod: string) => {
    try {
      const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
      const apiBase =
        (import.meta as any)?.env?.VITE_API_BASE_URL ||
        (typeof window !== 'undefined' && window.location?.protocol === 'https:'
          ? `${window.location.origin}/api/v1`
          : `http://${host}:4000/api/v1`);
      fetch(`${apiBase}/auth/activity`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: u.id,
          fullName: u.name,
          email: u.email,
          phone: u.phone,
          role: 'CUSTOMER',
          loginMethod,
          action,
          targetType: 'USER',
          targetId: u.id,
        }),
      }).catch(() => {});
    } catch {}
  };

  const loginWithPhone = async (
    phone: string,
    otp: string,
    registrationData?: {
      termsAccepted?: boolean;
      termsAcceptedAt?: string;
      policyVersion?: string;
      permissions?: any;
    }
  ) => {
    const res = await AuthService.verifyOtp(phone, otp, registrationData);
    if (res.success && res.user) {
      setUser(res.user);
      syncCustomerActivity(res.user, 'CUSTOMER_LOGIN', 'OTP');
      if (res.user.addresses && res.user.addresses.length > 0) {
        setAddresses(res.user.addresses);
        const defaultAddr = res.user.addresses.find(a => a.isDefault) || res.user.addresses[0];
        setSelectedAddress(defaultAddr);
      } else {
        getCurrentDeviceGpsLocation()
          .then(async ({ latitude, longitude }) => {
            const geo = await reverseGeocodeCoordinates(latitude, longitude).catch(() => ({} as any));
            setSelectedAddress({
              id: `gps-${Date.now()}`,
              type: 'Home',
              label: 'Current Location',
              name: res.user?.name || 'Customer',
              phone: res.user?.phone || '',
              flatNumber: geo.flatNumber || '',
              street: geo.street || geo.areaLocality || 'Current Location',
              areaLocality: geo.areaLocality || '',
              city: geo.city || 'Bengaluru',
              state: geo.state || 'Karnataka',
              pincode: geo.pincode || '560001',
              latitude,
              longitude,
              isDefault: true,
            });
          })
          .catch(() => {});
      }
      return { success: true };
    }
    return { success: false, error: res.error || 'Failed to authenticate' };
  };

  const completeRegistration = async (data: CustomerRegistrationData) => {
    const res = await AuthService.registerCustomer(data);
    if (res.success && res.user) {
      setUser(res.user);
      syncCustomerActivity(res.user, 'CUSTOMER_REGISTERED', 'REGISTRATION');
      const newAddress = res.user.addresses[0];
      if (newAddress) {
        setAddresses([newAddress, ...addresses.filter(a => a.id !== newAddress.id)]);
        setSelectedAddress(newAddress);
      }
      return { success: true };
    }
    return { success: false, error: res.error || 'Registration failed' };
  };

  const changePrimaryPhone = async (newPhone: string, otp: string) => {
    const res = await AuthService.changePrimaryPhone(newPhone, otp);
    if (res.success && res.formattedPhone && user) {
      const updated = {
        ...user,
        phone: res.formattedPhone,
        mobileVerified: true
      };
      setUser(updated);
      return { success: true };
    }
    return { success: false, error: res.error || 'Failed to verify new phone number' };
  };

  const deleteAccount = () => {
    setUser(null);
    setAddresses(INITIAL_ADDRESSES);
    setSelectedAddress(INITIAL_ADDRESSES[0]);
    clearAccountScopedStorage();
    localStorage.removeItem('feedo_user');
    localStorage.removeItem('feedo_customer_session');
    localStorage.removeItem('feedo_customer_token');
    localStorage.removeItem('feedo_customer_refresh_token');
    localStorage.removeItem('feedo_active_account_key');
    window.dispatchEvent(new Event('feedo-customer-account-reset'));
  };

  const loginWithGoogle = async () => {
    const res = await AuthService.loginWithGoogle();
    if (res.success && res.user) {
      setUser(res.user);
      syncCustomerActivity(res.user, 'CUSTOMER_LOGIN', 'GOOGLE');
    }
  };

  const guestLogin = () => {
    setUser(DEFAULT_USER);
    syncCustomerActivity(DEFAULT_USER, 'CUSTOMER_GUEST_LOGIN', 'GUEST');
  };

  const logout = () => {
    setUser(null);
    setAddresses([]);
    setSelectedAddress(INITIAL_ADDRESSES[0]);
    clearAccountScopedStorage();
    localStorage.removeItem('feedo_user');
    localStorage.removeItem('feedo_customer_session');
    localStorage.removeItem('feedo_customer_token');
    localStorage.removeItem('feedo_customer_refresh_token');
    localStorage.removeItem('feedo_active_account_key');
    window.dispatchEvent(new Event('feedo-customer-account-reset'));
  };

  const updateProfile = (data: Partial<UserProfile>) => {
    if (user) {
      const updated = { ...user, ...data };
      setUser(updated);
      CustomerDatabase.updateCustomer(user.phone, data);
    }
  };

  const addAddress = (newAddr: Omit<Address, 'id'>): Address => {
    const created: Address = {
      ...newAddr,
      id: 'addr_' + Date.now()
    };
    const updated = [created, ...addresses];
    setAddresses(updated);
    if (created.isDefault) {
      setSelectedAddress(created);
    }
    return created;
  };

  const editAddress = (id: string, updatedData: Partial<Address>) => {
    setAddresses((prev) =>
      prev.map((addr) => {
        if (addr.id === id) {
          const updated = { ...addr, ...updatedData };
          if (selectedAddress.id === id) {
            setSelectedAddress(updated);
          }
          return updated;
        }
        return addr;
      })
    );
  };

  const deleteAddress = (id: string) => {
    setAddresses((prev) => {
      const remaining = prev.filter((a) => a.id !== id);
      if (selectedAddress.id === id && remaining.length > 0) {
        setSelectedAddress(remaining[0]);
      }
      return remaining;
    });
  };

  const setDefaultAddress = (id: string) => {
    setAddresses((prev) =>
      prev.map((addr) => {
        const isTarget = addr.id === id;
        const updated = { ...addr, isDefault: isTarget };
        if (isTarget) {
          setSelectedAddress(updated);
        }
        return updated;
      })
    );
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        loginWithPhone,
        loginWithGoogle,
        guestLogin,
        logout,
        updateProfile,
        completeRegistration,
        changePrimaryPhone,
        deleteAccount,
        addresses,
        addAddress,
        editAddress,
        deleteAddress,
        setDefaultAddress,
        selectedAddress,
        setSelectedAddress
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};


export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

