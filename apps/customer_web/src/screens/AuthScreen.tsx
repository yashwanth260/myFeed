import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { FeedoLogo } from '../components/common/FeedoLogo';
import { AuthService } from '../services/api';
import { cleanPhoneNumber, CustomerDatabase } from '../services/customerDatabase';
import { PolicyModal, PolicyTab } from '../components/common/PolicyModal';
import { AddressMapPicker } from '../components/common/AddressMapPicker';
import { reverseGeocodeCoordinates } from '../utils/geocoding';
import { startSupabaseGoogleSignIn, consumeSupabaseGoogleCallback, registerGoogleCallbackListener, hasPendingGoogleCallbackInUrl, GoogleOAuthUser } from '../utils/supabaseGoogleAuth';
import { getCurrentDeviceGpsLocation } from '../utils/geolocation';
import { CustomerRegistrationData, UserProfile } from '../types';
import { referralService } from '../services/referralService';
import {
  Smartphone,
  Shield,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  MapPin,
  Navigation,
  Edit2,
  Mail,
  User,
  Phone,
  Home,
  Briefcase,
  Building,
  Check,
  Lock,
  Compass,
  FileText
} from 'lucide-react';

interface AuthScreenProps {
  onSuccess: () => void;
  onSkip?: () => void;
}

const POLICY_VERSION = 'v2.4_2026';

type AuthStage =
  | 'IDENTIFY'                 // Entry point: enter mobile, auto-identify existing vs new
  | 'EXISTING_LOGIN_OTP'       // Existing Customer: direct OTP login
  | 'NEW_REG_STEP1_OTP'        // New Customer Step 1: Mobile verification OTP
  | 'NEW_REG_STEP2_PERSONAL'   // New Customer Step 2: Full Name, Alt Mobile, Email
  | 'NEW_REG_STEP3_ADDRESS'    // New Customer Step 3: Delivery Address (GPS or Manual)
  | 'NEW_REG_STEP4_REVIEW';    // New Customer Step 4 & 5: Review details & Complete Registration

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSuccess, onSkip }) => {
  const { loginWithPhone, completeRegistration, guestLogin } = useAuth();
  const [isCompletingGoogleLogin, setIsCompletingGoogleLogin] = useState<boolean>(() =>
    hasPendingGoogleCallbackInUrl(),
  );
  const [oauthError, setOauthError] = useState<string>('');

  useEffect(() => {
    const handleGoogleUser = async (gUser: GoogleOAuthUser | null) => {
      if (!gUser) {
        setIsCompletingGoogleLogin(false);
        return;
      }
      setIsCompletingGoogleLogin(true);
      setOauthError('');
      try {
        const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
        const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
        const isCapacitorLocal = isHttps && (host === 'localhost' || host === '127.0.0.1');
        const apiBase =
          (import.meta as any).env?.VITE_API_BASE_URL ||
          (isCapacitorLocal
            ? 'https://52-63-67-62.sslip.io/api/v1'
            : isHttps
              ? `${window.location.origin}/api/v1`
              : `http://${host}:4000/api/v1`);
        const res = await fetch(`${apiBase}/auth/google-session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            idToken: gUser.accessToken,
            email: gUser.email,
            fullName: gUser.name,
            role: 'CUSTOMER',
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.message || 'Google sign-in verification failed.');
        }
        const data = json?.data ?? json;
        const nextEmailKey = (data?.user?.email || gUser.email || '').trim().toLowerCase();
        const prevAccountKey = (window.localStorage.getItem('feedo_active_account_key') || '').trim().toLowerCase();
        const isSwitchingAccount = Boolean(nextEmailKey && prevAccountKey !== nextEmailKey);
        if (isSwitchingAccount) {
          [
            'feedo_customer_reg_draft',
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
          ].forEach((k) => {
            try { window.localStorage.removeItem(k); } catch {}
          });
          window.dispatchEvent(new Event('feedo-customer-account-reset'));
        }
        if (nextEmailKey) {
          window.localStorage.setItem('feedo_active_account_key', nextEmailKey);
        }

        if (data?.accessToken) {
          window.localStorage.setItem('feedo_customer_token', data.accessToken);
          if (data.refreshToken) {
            window.localStorage.setItem('feedo_customer_refresh_token', data.refreshToken);
          }
        }
        if (data?.isNewProfile || !data?.user?.phone) {
          window.localStorage.removeItem('feedo_customer_reg_draft');
          setFullName(data?.user?.fullName || gUser.name || '');
          setEmail(nextEmailKey || gUser.email || '');
          setMobileInput('');
          setVerifiedPrimaryPhone('');
          setFlatNumber('');
          setBuildingName('');
          setStreet('');
          setAreaLocality('');
          setVillageCity('');
          setDistrict('');
          setState('');
          setPincode('');
          setLandmark('');
          setReferralCodeInput('');
          setStage('NEW_REG_STEP2_PERSONAL');
          setIsCompletingGoogleLogin(false);
          return;
        }
        if (data?.user) {
          const existingProfile: UserProfile = {
            id: data.user.id,
            name: data.user.fullName || gUser.name || 'Feedo Customer',
            phone: data.user.phone || '',
            email: data.user.email || gUser.email,
            avatarUrl: data.user.avatarUrl || gUser.avatarUrl,
            addresses: Array.isArray(data.user.addresses) ? data.user.addresses : [],
            mobileVerified: true,
            termsAccepted: true,
          };
          window.localStorage.removeItem('feedo_customer_reg_draft');
          window.localStorage.setItem('feedo_user', JSON.stringify(existingProfile));
          window.dispatchEvent(new Event('feedo-customer-auth-changed'));
          setIsCompletingGoogleLogin(false);
          onSuccess();
          return;
        }
      } catch (err: any) {
        setOauthError(err?.message || 'Could not complete Google Sign-In. Please retry.');
        setIsCompletingGoogleLogin(false);
        return;
      }
      setIsCompletingGoogleLogin(false);
      guestLogin();
      onSuccess();
    };

    consumeSupabaseGoogleCallback().then(handleGoogleUser);
    return registerGoogleCallbackListener((user) => {
      setIsCompletingGoogleLogin(true);
      handleGoogleUser(user);
    });
  }, []);

  const getCustomerRegDraftKey = (overrideEmail?: string): string => {
    try {
      const raw = String(overrideEmail || window.localStorage.getItem('feedo_active_account_key') || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_.-]/g, '_');
      return raw ? `feedo_customer_reg_draft_${raw}` : 'feedo_customer_reg_draft_guest';
    } catch {
      return 'feedo_customer_reg_draft_guest';
    }
  };

  const savedCustomerRegDraft = (() => {
    try {
      if (hasPendingGoogleCallbackInUrl()) return null;
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(getCustomerRegDraftKey()) : null;
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  // Primary Auth Stage State
  const [stage, setStage] = useState<AuthStage>(() => {
    const s = savedCustomerRegDraft?.stage;
    if (s === 'NEW_REG_STEP2_PERSONAL' || s === 'NEW_REG_STEP3_ADDRESS' || s === 'NEW_REG_STEP4_REVIEW') {
      return s;
    }
    return 'IDENTIFY';
  });

  // 1. Mobile Number & Customer Identification
  const [mobileInput, setMobileInput] = useState<string>(savedCustomerRegDraft?.mobileInput || '');
  const [mobileError, setMobileError] = useState('');
  const [identifiedCustomer, setIdentifiedCustomer] = useState<UserProfile | null>(null);
  const [isCustomerExisting, setIsCustomerExisting] = useState<boolean | null>(null);

  // 2. OTP State (used for both existing login and new registration step 1)
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCountdown, setOtpCountdown] = useState(30);
  const [otpExpiryTime, setOtpExpiryTime] = useState<number>(0);
  const [otpAttemptsLeft, setOtpAttemptsLeft] = useState(3);
  const [otpHint, setOtpHint] = useState('');
  const [otpError, setOtpError] = useState('');
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);

  // 3. New Customer Registration - Personal Information (Step 2)
  const [fullName, setFullName] = useState<string>(savedCustomerRegDraft?.fullName || '');
  const [fullNameError, setFullNameError] = useState('');
  const [verifiedPrimaryPhone, setVerifiedPrimaryPhone] = useState<string>(savedCustomerRegDraft?.verifiedPrimaryPhone || '');
  const [alternatePhone, setAlternatePhone] = useState<string>(savedCustomerRegDraft?.alternatePhone || '');
  const [alternatePhoneError, setAlternatePhoneError] = useState('');
  const [email, setEmail] = useState<string>(savedCustomerRegDraft?.email || '');
  const [emailError, setEmailError] = useState('');

  // Referral Code state (Optional)
  const [referralCodeInput, setReferralCodeInput] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('ref') || '';
    }
    return '';
  });
  const [referralApplied, setReferralApplied] = useState<string | null>(null);
  const [referralError, setReferralError] = useState<string>('');
  const [isValidatingReferral, setIsValidatingReferral] = useState(false);

  // 4. New Customer Registration - Delivery Address (Step 3)
  const [addressMode, setAddressMode] = useState<'GPS' | 'MANUAL'>('GPS');
  const [isGpsLoading, setIsGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');

  const [addressType, setAddressType] = useState<'Home' | 'Work' | 'Other'>(savedCustomerRegDraft?.addressType || 'Home');
  const [flatNumber, setFlatNumber] = useState<string>(savedCustomerRegDraft?.flatNumber || '');
  const [buildingName, setBuildingName] = useState<string>(savedCustomerRegDraft?.buildingName || '');
  const [street, setStreet] = useState<string>(savedCustomerRegDraft?.street || '');
  const [areaLocality, setAreaLocality] = useState<string>(savedCustomerRegDraft?.areaLocality || '');
  const [villageCity, setVillageCity] = useState<string>(savedCustomerRegDraft?.villageCity || '');
  const [district, setDistrict] = useState<string>(savedCustomerRegDraft?.district || '');
  const [state, setState] = useState<string>(savedCustomerRegDraft?.state || '');
  const [pincode, setPincode] = useState<string>(savedCustomerRegDraft?.pincode || '');
  const [landmark, setLandmark] = useState<string>(savedCustomerRegDraft?.landmark || '');
  const [latitude, setLatitude] = useState<number>(savedCustomerRegDraft?.latitude || 12.9716);
  const [longitude, setLongitude] = useState<number>(savedCustomerRegDraft?.longitude || 77.5946);
  const [addressErrors, setAddressErrors] = useState<Record<string, string>>({});

  // 5. Terms & Review (Step 4 & 5)
  const [termsAccepted, setTermsAccepted] = useState<boolean>(Boolean(savedCustomerRegDraft?.termsAccepted));
  const [termsError, setTermsError] = useState(false);
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);
  const [policyModalTab, setPolicyModalTab] = useState<PolicyTab>('terms');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [globalError, setGlobalError] = useState('');
  const [loginSuccessGreeting, setLoginSuccessGreeting] = useState('');

  useEffect(() => {
    try {
      if (stage === 'NEW_REG_STEP2_PERSONAL' || stage === 'NEW_REG_STEP3_ADDRESS' || stage === 'NEW_REG_STEP4_REVIEW') {
        window.localStorage.setItem(
          getCustomerRegDraftKey(email),
          JSON.stringify({
            stage,
            mobileInput,
            verifiedPrimaryPhone,
            fullName,
            alternatePhone,
            email,
            addressType,
            flatNumber,
            buildingName,
            street,
            areaLocality,
            villageCity,
            district,
            state,
            pincode,
            landmark,
            latitude,
            longitude,
            termsAccepted,
          })
        );
      } else if (stage === 'IDENTIFY') {
        window.localStorage.removeItem(getCustomerRegDraftKey(email));
        window.localStorage.removeItem('feedo_customer_reg_draft');
      }
    } catch {}
  }, [
    stage,
    mobileInput,
    verifiedPrimaryPhone,
    fullName,
    alternatePhone,
    email,
    addressType,
    flatNumber,
    buildingName,
    street,
    areaLocality,
    villageCity,
    district,
    state,
    pincode,
    landmark,
    latitude,
    longitude,
    termsAccepted,
  ]);

  // Real-time automatic customer identification check as user enters mobile number
  useEffect(() => {
    const clean = cleanPhoneNumber(mobileInput);
    if (clean.length === 10 && /^[6-9]\d{9}$/.test(clean)) {
      const check = AuthService.checkCustomer(clean);
      setIsCustomerExisting(check.isExisting);
      setIdentifiedCustomer(check.customer);
      setMobileError('');
    } else {
      setIsCustomerExisting(null);
      setIdentifiedCustomer(null);
    }
  }, [mobileInput]);

  // Countdown timer for OTP resend
  useEffect(() => {
    let timer: any;
    if (otpSent && otpCountdown > 0) {
      timer = setInterval(() => {
        setOtpCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [otpSent, otpCountdown]);

  const openPolicy = (tab: PolicyTab) => {
    setPolicyModalTab(tab);
    setIsPolicyModalOpen(true);
  };

  // -------------------------------------------------------------
  // Validation Helpers
  // -------------------------------------------------------------
  const validateMobileNumber = (phone: string): boolean => {
    const clean = cleanPhoneNumber(phone);
    if (!/^[6-9]\d{9}$/.test(clean)) {
      setMobileError('Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.');
      return false;
    }
    setMobileError('');
    return true;
  };

  const validateFullName = (name: string): boolean => {
    const trimmed = name.trim();
    if (!trimmed) {
      setFullNameError('Full Name is mandatory.');
      return false;
    }
    if (!/^[a-zA-Z\s]+$/.test(trimmed)) {
      setFullNameError('Full Name must contain only letters and spaces.');
      return false;
    }
    setFullNameError('');
    return true;
  };

  const validateAlternatePhone = (alt: string, primary: string): boolean => {
    const cleanAlt = cleanPhoneNumber(alt);
    const cleanPrimary = cleanPhoneNumber(primary);

    if (!cleanAlt) {
      setAlternatePhoneError('Alternate mobile number is mandatory.');
      return false;
    }
    if (!/^[6-9]\d{9}$/.test(cleanAlt)) {
      setAlternatePhoneError('Alternate mobile number must be a valid 10-digit Indian number.');
      return false;
    }
    if (cleanAlt === cleanPrimary) {
      setAlternatePhoneError('Alternate mobile number cannot be the same as your primary mobile number.');
      return false;
    }
    setAlternatePhoneError('');
    return true;
  };

  const validateEmail = (mail: string): boolean => {
    const trimmed = mail.trim();
    if (!trimmed) {
      setEmailError('Email address is mandatory.');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError('Please enter a valid email address (e.g. name@example.com).');
      return false;
    }
    setEmailError('');
    return true;
  };

  const handleApplyReferralCode = async () => {
    const code = referralCodeInput.trim().toUpperCase();
    if (!code) {
      setReferralError('Please enter a referral code.');
      return;
    }
    setReferralError('');
    setIsValidatingReferral(true);
    try {
      const res = await referralService.validateReferralCode(
        code,
        verifiedPrimaryPhone || mobileInput
      );
      setIsValidatingReferral(false);
      if (res.valid) {
        setReferralApplied(res.message || `Referral from ${res.referrer_name || 'friend'} applied!`);
      } else {
        setReferralError(res.error || 'Invalid referral code.');
      }
    } catch {
      setIsValidatingReferral(false);
      setReferralError('Validation error. Please retry.');
    }
  };

  const validateAddressFields = (): boolean => {
    const errors: Record<string, string> = {};

    if (!flatNumber.trim()) errors.flatNumber = 'House / Flat / Building Number is mandatory.';
    if (!street.trim()) errors.street = 'Street / Area is mandatory.';
    if (!villageCity.trim()) errors.villageCity = 'Village / City is mandatory.';
    if (!district.trim()) errors.district = 'District is mandatory.';
    if (!state.trim()) errors.state = 'State is mandatory.';

    const cleanPin = pincode.replace(/\D/g, '');
    if (!cleanPin || !/^[1-9][0-9]{5}$/.test(cleanPin)) {
      errors.pincode = 'Please enter a valid 6-digit Indian PIN code.';
    }

    setAddressErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // -------------------------------------------------------------
  // Automatic Customer Identification & Proceed
  // -------------------------------------------------------------
  const handleProceedFromIdentify = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!validateMobileNumber(mobileInput)) return;

    setGlobalError('');
    setOtpError('');
    setIsSendingOtp(true);

    try {
      const clean = cleanPhoneNumber(mobileInput);
      const res = await AuthService.requestOtp(clean);
      setIsSendingOtp(false);

      if (res.success) {
        try {
          window.localStorage.removeItem('feedo_customer_reg_draft');
        } catch {}
        setOtpSent(true);
        setOtpCountdown(30);
        setOtpExpiryTime(Date.now() + 5 * 60 * 1000);
        setOtpAttemptsLeft(3);
        setOtpHint(res.testOtp ? `OTP: ${res.testOtp}` : 'Enter the 6-digit OTP sent via SMS');
        setOtpCode(res.testOtp ? String(res.testOtp) : '');

        if (res.isExistingCustomer) {
          // Existing customer -> Direct OTP login flow
          setStage('EXISTING_LOGIN_OTP');
          setIdentifiedCustomer(CustomerDatabase.getCustomerByPhone(clean));
        } else {
          // New customer -> Step 1 Mobile Verification
          setStage('NEW_REG_STEP1_OTP');
          setVerifiedPrimaryPhone(clean);
        }
      } else {
        setMobileError(res.message);
      }
    } catch {
      setIsSendingOtp(false);
      setMobileError('Failed to send verification OTP. Please try again.');
    }
  };

  // -------------------------------------------------------------
  // Existing Customer Login (Direct OTP Verification)
  // -------------------------------------------------------------
  const handleVerifyExistingLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpCode.length < 4) {
      setOtpError('Please enter the 4-digit OTP code.');
      return;
    }

    if (Date.now() > otpExpiryTime) {
      setOtpError('OTP has expired. Please tap Resend OTP.');
      return;
    }

    setIsVerifyingOtp(true);
    setOtpError('');
    const clean = cleanPhoneNumber(mobileInput);

    try {
      const res = await loginWithPhone(clean, otpCode);
      setIsVerifyingOtp(false);

      if (res.success) {
        try {
          window.localStorage.removeItem('feedo_customer_reg_draft');
        } catch {}
        setLoginSuccessGreeting(`Welcome back, ${identifiedCustomer?.name || 'Customer'}!`);
        setTimeout(() => {
          onSuccess();
        }, 600);
      } else {
        setOtpAttemptsLeft((prev) => Math.max(prev - 1, 0));
        setOtpError(res.error || 'Invalid OTP code. Please check and retry.');
      }
    } catch {
      setIsVerifyingOtp(false);
      setOtpError('Login verification failed. Please try again.');
    }
  };

  // -------------------------------------------------------------
  // New Customer Step 1: Verify Primary Mobile OTP
  // -------------------------------------------------------------
  const handleVerifyNewCustomerStep1Otp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpCode.length < 4) {
      setOtpError('Please enter the 4-digit OTP code.');
      return;
    }

    if (Date.now() > otpExpiryTime) {
      setOtpError('OTP has expired. Please tap Resend OTP.');
      return;
    }

    setIsVerifyingOtp(true);
    setOtpError('');
    const clean = cleanPhoneNumber(mobileInput);

    try {
      const res = await AuthService.verifyOtp(clean, otpCode);
      setIsVerifyingOtp(false);

      if (res.success) {
        try {
          window.localStorage.removeItem('feedo_customer_reg_draft');
        } catch {}
        setVerifiedPrimaryPhone(clean);
        setOtpSent(false);
        setOtpError('');
        // Smoothly transition to Step 2: Personal Information
        setStage('NEW_REG_STEP2_PERSONAL');
      } else {
        setOtpAttemptsLeft((prev) => Math.max(prev - 1, 0));
        setOtpError(res.error || 'Invalid OTP code. Please check and retry.');
      }
    } catch {
      setIsVerifyingOtp(false);
      setOtpError('OTP verification failed. Please try again.');
    }
  };

  // Resend OTP handler for both flows
  const handleResendOtp = async () => {
    if (otpCountdown > 0) return;
    setOtpError('');
    const clean = cleanPhoneNumber(mobileInput);
    try {
      const res = await AuthService.requestOtp(clean);
      if (res.success) {
        try {
          window.localStorage.removeItem('feedo_customer_reg_draft');
        } catch {}
        setOtpSent(true);
        setOtpCountdown(30);
        setOtpExpiryTime(Date.now() + 5 * 60 * 1000);
        setOtpAttemptsLeft(3);
        setOtpHint(res.testOtp ? `OTP: ${res.testOtp}` : 'Enter the 6-digit OTP sent via SMS');
        setOtpCode(res.testOtp ? String(res.testOtp) : '');
      } else {
        setOtpError(res.message);
      }
    } catch {
      setOtpError('Failed to resend OTP. Please try again.');
    }
  };

  // -------------------------------------------------------------
  // New Customer Step 2: Personal Information -> Step 3: Address
  // -------------------------------------------------------------
  const handleProceedToStep3Address = (e: React.FormEvent) => {
    e.preventDefault();
    setGlobalError('');

    const primaryDigits = cleanPhoneNumber(verifiedPrimaryPhone || mobileInput);
    const isPrimaryOk = /^[6-9]\d{9}$/.test(primaryDigits);
    if (!isPrimaryOk) {
      setGlobalError('Please enter a valid 10-digit primary mobile number (starting with 6-9).');
    }
    const isNameOk = validateFullName(fullName);
    const isMailOk = validateEmail(email);

    if (!isPrimaryOk || !isNameOk || !isMailOk) {
      return;
    }

    setVerifiedPrimaryPhone(primaryDigits);
    setStage('NEW_REG_STEP3_ADDRESS');
  };

  // -------------------------------------------------------------
  // GPS Location Detection (Step 3 Option A)
  // -------------------------------------------------------------
  const handleUseCurrentLocation = async () => {
    setGpsError('');
    setIsGpsLoading(true);
    try {
      const { latitude: lat, longitude: lng, source } = await getCurrentDeviceGpsLocation();
      setLatitude(lat);
      setLongitude(lng);
      if (source === 'ip') {
        setGpsError(
          'Device GPS unavailable — showing approximate network location. Enable Location permission on your phone/browser for your exact street.'
        );
      }

      const geocoded = await reverseGeocodeCoordinates(lat, lng);
      if (geocoded.flatNumber) setFlatNumber(geocoded.flatNumber);
      if (geocoded.buildingName) setBuildingName(geocoded.buildingName);
      if (geocoded.street) setStreet(geocoded.street);
      if (geocoded.areaLocality) setAreaLocality(geocoded.areaLocality);
      if (geocoded.city) setVillageCity(geocoded.city);
      if (geocoded.district) setDistrict(geocoded.district);
      if (geocoded.state) setState(geocoded.state);
      if (geocoded.pincode) setPincode(geocoded.pincode);
      setLandmark(geocoded.landmark || '');
    } catch {
      setGpsError(
        'GPS permission denied or timed out. You can still enter your delivery address manually below.'
      );
    } finally {
      setIsGpsLoading(false);
    }
  };

  const handleMapLocationChange = async (newLat: number, newLng: number) => {
    setLatitude(newLat);
    setLongitude(newLng);
    try {
      const geocoded = await reverseGeocodeCoordinates(newLat, newLng);
      if (geocoded.street) setStreet(geocoded.street);
      if (geocoded.areaLocality) setAreaLocality(geocoded.areaLocality);
      if (geocoded.city) setVillageCity(geocoded.city);
      if (geocoded.pincode) setPincode(geocoded.pincode);
    } catch {
      // Keep existing manual fields
    }
  };

  // -------------------------------------------------------------
  // New Customer Step 3: Address -> Step 4: Review
  // -------------------------------------------------------------
  const handleProceedToStep4Review = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateAddressFields()) return;
    setStage('NEW_REG_STEP4_REVIEW');
  };

  // -------------------------------------------------------------
  // New Customer Step 5: Complete Registration
  // -------------------------------------------------------------
  const handleCompleteRegistration = async () => {
    setGlobalError('');
    setTermsError(false);

    if (!termsAccepted) {
      setTermsError(true);
      setGlobalError("Please accept FEEDO's Terms & Conditions and Privacy Policy to complete your registration.");
      return;
    }

    if (!validateFullName(fullName) || !validateEmail(email) || !validateAddressFields()) {
      setGlobalError('Please review and complete all mandatory fields.');
      return;
    }

    const trimmedRefCode = referralCodeInput.trim().toUpperCase();
    if (trimmedRefCode && !referralApplied) {
      setIsValidatingReferral(true);
      const check = await referralService.validateReferralCode(trimmedRefCode, verifiedPrimaryPhone);
      setIsValidatingReferral(false);
      if (!check.valid) {
        setReferralError(check.error || 'Invalid referral code.');
        setGlobalError(check.error || 'Please enter a valid referral code or clear it to continue.');
        return;
      }
      setReferralApplied(check.message || `Verified! Referral from ${check.referrer_name || 'friend'} applied.`);
    }

    setIsSubmitting(true);
    const regPayload: CustomerRegistrationData = {
      fullName: fullName.trim(),
      primaryPhone: verifiedPrimaryPhone,
      email: email.trim(),
      address: {
        type: addressType,
        flatNumber: flatNumber.trim(),
        buildingName: buildingName.trim() || undefined,
        street: street.trim(),
        areaLocality: areaLocality.trim() || street.trim(),
        city: villageCity.trim(),
        district: district.trim() || villageCity.trim(),
        state: state.trim(),
        pincode: pincode.trim(),
        landmark: landmark.trim() || undefined,
        latitude,
        longitude
      },
      termsAccepted: true,
      termsAcceptedAt: new Date().toISOString(),
      policyVersion: POLICY_VERSION,
      referralCode: trimmedRefCode || undefined,
    };

    try {
      const res = await completeRegistration(regPayload);
      setIsSubmitting(false);
      if (res.success) {
        try {
          window.localStorage.removeItem('feedo_customer_reg_draft');
        } catch {}
        // Link referral if code was provided
        if (referralCodeInput.trim()) {
          try {
            await referralService.registerReferee(
              `usr_${verifiedPrimaryPhone}`,
              fullName.trim(),
              verifiedPrimaryPhone,
              referralCodeInput.trim().toUpperCase()
            );
          } catch (e) {
            console.warn('Referral registration linking note:', e);
          }
        }

        // Initialize newly registered customer referral profile (qualifies for first order free delivery!)
        try {
          await referralService.getProfile(`usr_${verifiedPrimaryPhone}`, verifiedPrimaryPhone, fullName.trim());
        } catch {}

        setLoginSuccessGreeting(`Welcome to Feedo, ${fullName.trim()}! Enjoy your 1st order FREE DELIVERY 🎉`);
        setTimeout(() => {
          onSuccess();
        }, 600);
      } else {
        setGlobalError(res.error || 'Failed to complete registration. Please try again.');
      }
    } catch {
      setIsSubmitting(false);
      setGlobalError('Network error while completing registration.');
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0D] flex flex-col justify-center items-center p-3 sm:p-4 pb-20">
      {isCompletingGoogleLogin && (
        <div className="fixed inset-0 z-[9999] bg-[#0A0A0D]/95 flex flex-col items-center justify-center p-6 text-center text-white">
          <div className="w-10 h-10 border-4 border-feedo-gold border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-base font-extrabold text-feedo-gold">Completing Google Sign-In...</p>
          <p className="text-xs text-gray-300 mt-1">Verifying your account and loading your profile.</p>
        </div>
      )}
      {/* Background Luxury Ambient Glows */}
      <div className="absolute top-10 left-1/2 -translate-x-1/2 w-96 h-96 bg-feedo-gold/10 rounded-full blur-[130px] pointer-events-none" />

      <div className="relative w-full max-w-xl bg-feedo-card border border-feedo-gold/30 rounded-3xl p-5 sm:p-7 shadow-2xl">
        {/* Top Branding Header */}
        <div className="text-center mb-6">
          <FeedoLogo size="lg" showTagline={true} className="justify-center" />

          {/* Dynamic Stage Title */}
          <h2 className="text-lg sm:text-xl font-extrabold text-white mt-3">
            {stage === 'IDENTIFY' && 'Customer Login & Registration'}
            {stage === 'NEW_REG_STEP2_PERSONAL' && 'Step 1: Personal Information'}
            {stage === 'NEW_REG_STEP3_ADDRESS' && 'Step 2: Delivery Address'}
            {stage === 'NEW_REG_STEP4_REVIEW' && 'Step 3: Review Registration'}
          </h2>

          <p className="text-xs text-gray-400 mt-1">
            {stage === 'IDENTIFY' && 'Sign in with Google to log in or register'}
            {stage === 'NEW_REG_STEP2_PERSONAL' && 'Tell us your name, mobile number, and email'}
            {stage === 'NEW_REG_STEP3_ADDRESS' && 'Set where your fresh meals and groceries should be delivered'}
            {stage === 'NEW_REG_STEP4_REVIEW' && 'Review your information and complete registration'}
          </p>
        </div>

        {/* Global Error Alert */}
        {globalError && (
          <div className="mb-5 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5 text-rose-300 text-xs animate-shake">
            <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
            <span>{globalError}</span>
          </div>
        )}

        {/* Success Splash Message */}
        {loginSuccessGreeting && (
          <div className="mb-5 p-4 rounded-2xl bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center gap-2.5 text-emerald-300 text-sm font-bold animate-pulse">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span>{loginSuccessGreeting} Redirecting to Feedo...</span>
          </div>
        )}

        {/* New Customer Registration Visual Progress Steps Bar */}
        {['NEW_REG_STEP2_PERSONAL', 'NEW_REG_STEP3_ADDRESS', 'NEW_REG_STEP4_REVIEW'].includes(stage) && (
          <div className="mb-6">
            <div className="flex items-center justify-between text-[10px] xs:text-[11px] font-bold text-gray-400 mb-2 px-0.5">
              <span className={stage === 'NEW_REG_STEP2_PERSONAL' ? 'text-feedo-gold font-black' : ['NEW_REG_STEP3_ADDRESS', 'NEW_REG_STEP4_REVIEW'].includes(stage) ? 'text-emerald-400' : ''}>
                1. Details
              </span>
              <span className={stage === 'NEW_REG_STEP3_ADDRESS' ? 'text-feedo-gold font-black' : stage === 'NEW_REG_STEP4_REVIEW' ? 'text-emerald-400' : ''}>
                2. Address
              </span>
              <span className={stage === 'NEW_REG_STEP4_REVIEW' ? 'text-feedo-gold font-black' : ''}>
                3. Confirm
              </span>
            </div>
            <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gold-gradient transition-all duration-300"
                style={{
                  width:
                    stage === 'NEW_REG_STEP2_PERSONAL'
                      ? '33%'
                      : stage === 'NEW_REG_STEP3_ADDRESS'
                      ? '66%'
                      : '100%'
                }}
              />
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* STAGE 0: GOOGLE SIGN-IN (Primary Auth, No OTP)                 */}
        {/* ============================================================== */}
        {stage === 'IDENTIFY' && (
          <div className="space-y-4 py-2">
            {oauthError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 text-center">
                {oauthError}
              </div>
            )}
            {isCompletingGoogleLogin ? (
              <div className="p-6 rounded-2xl bg-feedo-gold/10 border border-feedo-gold/30 text-center space-y-3">
                <div className="w-8 h-8 border-2 border-feedo-gold border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-sm font-extrabold text-feedo-gold">Completing Google Sign-In...</p>
                <p className="text-[11px] text-gray-300">Verifying your account and loading your profile.</p>
              </div>
            ) : (
              <>
                <div className="p-4 rounded-2xl bg-feedo-gold/10 border border-feedo-gold/25 text-center space-y-1.5">
                  <p className="text-xs font-bold text-feedo-gold">Fast &amp; Secure Sign-In</p>
                  <p className="text-[11px] text-gray-300">
                    Sign in with your Google account, then enter your basic delivery details.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setOauthError('');
                    setIsCompletingGoogleLogin(true);
                    startSupabaseGoogleSignIn();
                  }}
                  className="w-full py-3.5 rounded-2xl bg-gold-gradient text-black font-black text-sm shadow-gold-sm hover:opacity-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Continue with Google</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* NEW CUSTOMER STEP 2: PERSONAL INFORMATION                      */}
        {/* ============================================================== */}
        {stage === 'NEW_REG_STEP2_PERSONAL' && (
          <form onSubmit={handleProceedToStep3Address} className="space-y-4">
            {/* 1. Full Name */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-300 flex items-center justify-between">
                <span>1. Full Name</span>
                <span className="text-[10px] text-feedo-gold">Mandatory</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="e.g. Rahul Sharma"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (fullNameError) validateFullName(e.target.value);
                  }}
                  className={`w-full px-4 py-3 rounded-2xl bg-black/40 border text-white text-sm focus:outline-none transition-all ${
                    fullNameError ? 'border-rose-500' : 'border-white/10 focus:border-feedo-gold'
                  }`}
                />
                <User className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              </div>
              {fullNameError && <p className="text-[11px] text-rose-400 mt-1">{fullNameError}</p>}
            </div>

            {/* 2. Primary Mobile Number (Mandatory) */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-300 flex items-center justify-between">
                <span>2. Primary Mobile Number</span>
                <span className="text-[10px] text-feedo-gold">Mandatory</span>
              </label>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 px-3 py-3 rounded-2xl bg-black/40 border border-white/10 text-xs font-bold text-white select-none">
                  <span>🇮🇳</span>
                  <span>+91</span>
                </div>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  placeholder="Enter 10-digit mobile number"
                  value={verifiedPrimaryPhone || mobileInput}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                    setMobileInput(digits);
                    setVerifiedPrimaryPhone(digits);
                  }}
                  className="flex-1 px-4 py-3 rounded-2xl bg-black/40 border border-white/10 text-white text-sm font-mono focus:outline-none focus:border-feedo-gold"
                />
              </div>
              <p className="text-[10px] text-gray-500">
                Required — used as your Feedo login &amp; delivery contact number.
              </p>
            </div>

            {/* 3. Email Address (Mandatory, No OTP Required) */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-300 flex items-center justify-between">
                <span>3. Email Address</span>
                <span className="text-[10px] text-feedo-gold">Mandatory (No OTP Needed)</span>
              </label>
              <div className="relative">
                <input
                  type="email"
                  placeholder="e.g. rahul@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) validateEmail(e.target.value);
                  }}
                  className={`w-full px-4 py-3 rounded-2xl bg-black/40 border text-white text-sm focus:outline-none transition-all ${
                    emailError ? 'border-rose-500' : 'border-white/10 focus:border-feedo-gold'
                  }`}
                />
                <Mail className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              </div>
              {emailError ? (
                <p className="text-[11px] text-rose-400 mt-1">{emailError}</p>
              ) : (
                <p className="text-[10px] text-gray-500">
                  Used for digital invoices, order summaries & coin rewards updates.
                </p>
              )}
            </div>

            {/* 5. Referral Code (Optional) */}
            <div className="space-y-1.5 p-3 rounded-2xl bg-feedo-gold/5 border border-feedo-gold/20">
              <div className="flex items-center justify-between text-xs font-bold text-feedo-gold">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-feedo-gold" />
                  Referral Code (Optional)
                </span>
                <span className="text-[10px] text-gray-400">Earn Free Delivery</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. FDO-HARSHA-3210"
                  value={referralCodeInput}
                  onChange={(e) => {
                    setReferralCodeInput(e.target.value.toUpperCase());
                    setReferralApplied(null);
                    setReferralError('');
                  }}
                  className="flex-1 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white text-xs font-mono uppercase tracking-wider focus:outline-none focus:border-feedo-gold"
                />
                <button
                  type="button"
                  onClick={handleApplyReferralCode}
                  disabled={!referralCodeInput.trim() || isValidatingReferral}
                  className="px-3.5 py-2 rounded-xl bg-feedo-gold text-black font-extrabold text-xs hover:opacity-90 disabled:opacity-50 transition-all flex items-center gap-1"
                >
                  {isValidatingReferral ? <RefreshCw className="w-3 h-3 animate-spin" /> : 'Apply'}
                </button>
              </div>
              {referralApplied && (
                <p className="text-[11px] text-emerald-400 font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{referralApplied}</span>
                </p>
              )}
              {referralError && (
                <p className="text-[11px] text-rose-400 font-medium">{referralError}</p>
              )}
            </div>

            {/* Buttons */}
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setStage('NEW_REG_STEP1_OTP')}
                className="px-4 py-3 rounded-2xl bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-bold border border-white/10 transition-all flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>

              <button
                type="submit"
                className="flex-1 py-3.5 rounded-2xl bg-gold-gradient text-black font-black text-sm shadow-gold-sm hover:opacity-95 transition-all flex items-center justify-center gap-2"
              >
                <span>Continue to Delivery Address</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* ============================================================== */}
        {/* NEW CUSTOMER STEP 3: DELIVERY ADDRESS                          */}
        {/* ============================================================== */}
        {stage === 'NEW_REG_STEP3_ADDRESS' && (
          <form onSubmit={handleProceedToStep4Review} className="space-y-4">
            {/* Address Method Mode Switcher (Option A: GPS vs Option B: Manual) */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-black/40 rounded-2xl border border-white/10">
              <button
                type="button"
                onClick={() => setAddressMode('GPS')}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  addressMode === 'GPS'
                    ? 'bg-feedo-gold text-black shadow-gold-sm'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Option A: GPS Location</span>
              </button>

              <button
                type="button"
                onClick={() => setAddressMode('MANUAL')}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  addressMode === 'MANUAL'
                    ? 'bg-feedo-gold text-black shadow-gold-sm'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Option B: Enter Manually</span>
              </button>
            </div>

            {/* Option A: GPS Auto-Detect Button & Interactive Map */}
            {addressMode === 'GPS' && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={isGpsLoading}
                  className="w-full py-3 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-400 text-xs font-bold transition-all flex items-center justify-center gap-2"
                >
                  {isGpsLoading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
                      <span>Detecting high-precision GPS coordinates...</span>
                    </>
                  ) : (
                    <>
                      <Compass className="w-4 h-4 text-emerald-400" />
                      <span>Detect My Current GPS Location</span>
                    </>
                  )}
                </button>

                {gpsError && (
                  <p className="text-[11px] text-amber-400 bg-amber-500/10 p-2.5 rounded-xl border border-amber-500/20">
                    {gpsError}
                  </p>
                )}

                {/* Map Preview */}
                <div className="rounded-2xl overflow-hidden border border-white/10 bg-black/40 p-2">
                  <p className="text-[10px] text-gray-400 mb-1 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-feedo-gold" />
                    <span>Click anywhere on the map or drag to fine-tune pin:</span>
                  </p>
                  <AddressMapPicker
                    latitude={latitude}
                    longitude={longitude}
                    onLocationChange={handleMapLocationChange}
                  />
                </div>
              </div>
            )}

            {/* Address Type Pill Selector (Home / Work / Other) */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-300">Address Label</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'Home', icon: Home, label: 'Home' },
                  { id: 'Work', icon: Briefcase, label: 'Work' },
                  { id: 'Other', icon: Building, label: 'Other' }
                ].map((item) => {
                  const Icon = item.icon;
                  const isSelected = addressType === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setAddressType(item.id as any)}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                        isSelected
                          ? 'bg-feedo-gold text-black border-feedo-gold shadow-gold-sm'
                          : 'bg-black/40 text-gray-300 border-white/10 hover:border-white/20'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Detailed Address Inputs (House/Flat/Building, Street/Area, Landmark, Village/City, District, State, PIN Code) */}
            <div className="space-y-3 pt-1">
              {/* House/Flat/Building Number */}
              <div>
                <label className="text-[11px] font-bold text-gray-300 flex justify-between">
                  <span>House / Flat / Building Number *</span>
                  {addressErrors.flatNumber && <span className="text-rose-400">{addressErrors.flatNumber}</span>}
                </label>
                <input
                  type="text"
                  placeholder="e.g. Flat 402, Building A"
                  value={flatNumber}
                  onChange={(e) => setFlatNumber(e.target.value)}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white text-xs focus:border-feedo-gold focus:outline-none"
                />
              </div>

              {/* Street / Area */}
              <div>
                <label className="text-[11px] font-bold text-gray-300 flex justify-between">
                  <span>Street / Road / Area *</span>
                  {addressErrors.street && <span className="text-rose-400">{addressErrors.street}</span>}
                </label>
                <input
                  type="text"
                  placeholder="e.g. 12th Main Road, Indiranagar"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white text-xs focus:border-feedo-gold focus:outline-none"
                />
              </div>

              {/* Landmark */}
              <div>
                <label className="text-[11px] font-bold text-gray-300">Landmark (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Near Metro Station / Opposite Park"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white text-xs focus:border-feedo-gold focus:outline-none"
                />
              </div>

              {/* Village/City & District */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-gray-300 flex justify-between">
                    <span>Village / City *</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Bengaluru"
                    value={villageCity}
                    onChange={(e) => setVillageCity(e.target.value)}
                    className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white text-xs focus:border-feedo-gold focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-gray-300">District *</label>
                  <input
                    type="text"
                    placeholder="e.g. Bengaluru Urban"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white text-xs focus:border-feedo-gold focus:outline-none"
                  />
                </div>
              </div>

              {/* State & PIN Code */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-gray-300">State *</label>
                  <input
                    type="text"
                    placeholder="e.g. Karnataka"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white text-xs focus:border-feedo-gold focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-gray-300 flex justify-between">
                    <span>PIN Code *</span>
                    {addressErrors.pincode && <span className="text-rose-400">{addressErrors.pincode}</span>}
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="e.g. 560038"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                    className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white text-xs focus:border-feedo-gold focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Buttons */}
            <div className="flex gap-2.5 pt-3">
              <button
                type="button"
                onClick={() => setStage('NEW_REG_STEP2_PERSONAL')}
                className="px-4 py-3 rounded-2xl bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-bold border border-white/10 transition-all flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>

              <button
                type="submit"
                className="flex-1 py-3.5 rounded-2xl bg-gold-gradient text-black font-black text-sm shadow-gold-sm hover:opacity-95 transition-all flex items-center justify-center gap-2"
              >
                <span>Continue to Review Details</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* ============================================================== */}
        {/* NEW CUSTOMER STEP 4: REVIEW REGISTRATION DETAILS               */}
        {/* ============================================================== */}
        {stage === 'NEW_REG_STEP4_REVIEW' && (
          <div className="space-y-4">
            {/* Section 1: Personal Details Review with Edit */}
            <div className="p-4 rounded-2xl bg-black/40 border border-white/10 relative">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-extrabold text-feedo-gold uppercase tracking-wider flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" />
                  <span>Personal Details</span>
                </span>
                <button
                  type="button"
                  onClick={() => setStage('NEW_REG_STEP2_PERSONAL')}
                  className="text-xs font-bold text-feedo-gold hover:underline flex items-center gap-1"
                >
                  <Edit2 className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              </div>

              <div className="space-y-1.5 text-xs text-gray-300">
                <div className="flex justify-between">
                  <span className="text-gray-400">Full Name:</span>
                  <span className="font-bold text-white">{fullName}</span>
                </div>
                {verifiedPrimaryPhone && (
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400">Mobile Number:</span>
                    <span className="font-mono text-white flex items-center gap-1">
                      +91 {verifiedPrimaryPhone}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-gray-400">Email Address:</span>
                  <span className="text-white">{email}</span>
                </div>
              </div>
            </div>

            {/* Section 2: Delivery Address Review with Edit */}
            <div className="p-4 rounded-2xl bg-black/40 border border-white/10 relative">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-extrabold text-feedo-gold uppercase tracking-wider flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Delivery Address ({addressType})</span>
                </span>
                <button
                  type="button"
                  onClick={() => setStage('NEW_REG_STEP3_ADDRESS')}
                  className="text-xs font-bold text-feedo-gold hover:underline flex items-center gap-1"
                >
                  <Edit2 className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              </div>

              <div className="text-xs text-gray-300 space-y-1 leading-relaxed">
                <p className="font-bold text-white">{flatNumber}{buildingName ? `, ${buildingName}` : ''}</p>
                <p>{street}{areaLocality ? `, ${areaLocality}` : ''}</p>
                {landmark && <p className="text-gray-400">Landmark: {landmark}</p>}
                <p>{villageCity}, {district}, {state} - <strong className="text-white font-mono">{pincode}</strong></p>
              </div>
            </div>

            {/* Section 3: Terms & Policy Agreement Checkbox */}
            <div
              className={`p-3.5 rounded-2xl border transition-all ${
                termsError ? 'bg-rose-500/10 border-rose-500/40' : 'bg-black/30 border-white/10'
              }`}
            >
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => {
                    setTermsAccepted(e.target.checked);
                    if (e.target.checked) setTermsError(false);
                  }}
                  className="mt-0.5 rounded border-gray-600 text-feedo-gold focus:ring-feedo-gold w-4 h-4 cursor-pointer"
                />
                <span className="text-[11px] text-gray-300 leading-snug">
                  I agree to FEEDO's{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openPolicy('terms');
                    }}
                    className="text-feedo-gold font-bold hover:underline"
                  >
                    Terms & Conditions
                  </button>{' '}
                  and acknowledge the{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openPolicy('privacy');
                    }}
                    className="text-feedo-gold font-bold hover:underline"
                  >
                    Privacy Policy
                  </button>
                  .
                </span>
              </label>
              {termsError && (
                <p className="text-[10px] text-rose-400 mt-1 pl-6">
                  You must check this box to confirm and complete registration.
                </p>
              )}
            </div>

            {/* Step 5: Complete Registration Button */}
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setStage('NEW_REG_STEP3_ADDRESS')}
                className="px-4 py-3 rounded-2xl bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-bold border border-white/10 transition-all flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>

              <button
                type="button"
                onClick={handleCompleteRegistration}
                disabled={isSubmitting}
                className="flex-1 py-3.5 rounded-2xl bg-gold-gradient text-black font-black text-sm shadow-gold-sm hover:opacity-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Creating Customer Account...</span>
                  </>
                ) : (
                  <>
                    <span>Confirm & Complete Registration</span>
                    <CheckCircle2 className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Policy Modal Viewer */}
      <PolicyModal
        isOpen={isPolicyModalOpen}
        onClose={() => setIsPolicyModalOpen(false)}
        initialTab={policyModalTab}
      />
    </div>
  );
};
