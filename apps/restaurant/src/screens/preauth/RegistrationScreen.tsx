import React, { useState, useEffect, useRef } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useApp } from '../../context/AppContext';
import { BusinessCategory, RestaurantType, getPartnerPanelMeta } from '../../types/restaurant';
import { restaurantApiBridge } from '../../services/apiBridge';
import { authService } from '../../services/authService';
import { startSupabaseGoogleSignIn } from '../../utils/supabaseGoogleAuth';
import {
  ArrowLeft,
  ArrowRight,
  User,
  Store,
  FileCheck,
  CheckCircle2,
  Building,
  MapPin,
  Landmark,
} from 'lucide-react';

export const RegistrationScreen: React.FC = () => {
  const { setScreen, restaurant, updateRestaurant, showToast } = useApp();
  const [step, setStep] = useState<1 | 2 | 3>(() => {
    try {
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_rest_reg_step') : null;
      const parsed = saved ? parseInt(saved, 10) : 1;
      if (parsed === 1 || parsed === 2 || parsed === 3) return parsed;
    } catch { }
    return 1;
  });
  const osmMapRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<MapLibreMap | null>(null);
  const leafletMarkerRef = useRef<Marker | null>(null);
  const [addressQuery, setAddressQuery] = useState('');
  const [addressResults, setAddressResults] = useState<any[]>([]);

  const isFreshNew = typeof window !== 'undefined' && window.sessionStorage.getItem('feedo_new_registration') === 'true';
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [phoneOtp, setPhoneOtp] = useState('');
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isPhoneVerified, setIsPhoneVerified] = useState(false);
  const [otpHint, setOtpHint] = useState('');
  const [otpError, setOtpError] = useState('');

  // Form State: restore draft from localStorage if present, else clean blank form for new registration or existing details
  const [form, setForm] = useState(() => {
    const defaults = {
      ownerName: isFreshNew ? '' : (restaurant.ownerName || ''),
      ownerPhone: isFreshNew ? '' : (restaurant.ownerPhone || ''),
      ownerEmail: isFreshNew ? '' : (restaurant.ownerEmail || ''),
      altPhone: isFreshNew ? '' : (restaurant.altPhone || ''),

      businessCategory: ((restaurant as any).businessCategory || 'FOOD') as BusinessCategory,
      restaurantName:
        (restaurant as any).businessCategory === 'GROCERIES'
          ? 'Feedo Mart'
          : (restaurant as any).businessCategory === 'MEAT'
            ? 'Feedo Meat'
            : isFreshNew
              ? ''
              : (restaurant.restaurantName || ''),
      restaurantType: (isFreshNew ? 'Restaurant' : (restaurant.restaurantType || 'Restaurant')) as RestaurantType,
      cuisines: isFreshNew
        ? ((restaurant as any).businessCategory === 'GROCERIES'
          ? []
          : (restaurant as any).businessCategory === 'MEAT'
            ? ['Chicken', 'Mutton']
            : ['Indian'])
        : (restaurant.cuisines || ['Biryani', 'South Indian', 'North Indian']),
      address: isFreshNew ? '' : (restaurant.address || ''),
      city: isFreshNew ? '' : (restaurant.city || ''),
      state: isFreshNew ? '' : (restaurant.state || ''),
      pincode: isFreshNew ? '' : (restaurant.pincode || ''),
      landmark: isFreshNew ? '' : (restaurant.landmark || ''),
      latitude: (restaurant as any).latitude || 13.2473,
      longitude: (restaurant as any).longitude || 77.7126,
      password: '',

      fssaiNumber: isFreshNew ? '' : (restaurant.fssaiNumber || ''),
      panNumber: isFreshNew ? '' : (restaurant.panNumber || ''),
      aadhaarNumber: isFreshNew ? '' : (restaurant.aadhaarNumber || ''),
      gstNumber: isFreshNew ? '' : (restaurant.gstNumber || ''),
      bankAccount: isFreshNew ? '' : (restaurant.bankAccount || ''),
      bankName: isFreshNew ? '' : (restaurant.bankName || ''),
      ifscCode: isFreshNew ? '' : (restaurant.ifscCode || ''),
    };
    try {
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_rest_reg_draft') : null;
      if (saved) {
        return { ...defaults, ...JSON.parse(saved) };
      }
    } catch { }
    return defaults;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('feedo_rest_auth_view', 'register');
      window.localStorage.setItem('feedo_rest_reg_step', String(step));
    } catch { }
  }, [step]);

  useEffect(() => {
    try {
      window.localStorage.setItem('feedo_rest_reg_draft', JSON.stringify(form));
    } catch { }
  }, [form]);

  const panelMeta = getPartnerPanelMeta(form.businessCategory);
  const [takenCategories, setTakenCategories] = useState<string[]>([]);
  const [isDetectingGps, setIsDetectingGps] = useState(false);

  useEffect(() => {
    if (step !== 2 || form.businessCategory !== 'GROCERIES') {
      setTakenCategories([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const viteUrl = (import.meta as any)?.env?.VITE_API_BASE_URL;
        const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
        const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
        const apiBase = viteUrl || (isHttps ? '/api/v1' : `http://${host}:4000/api/v1`);
        const params = new URLSearchParams({
          businessCategory: form.businessCategory,
          city: form.city || '',
          pincode: form.pincode || '',
          lat: String(form.latitude || ''),
          lng: String(form.longitude || ''),
        });
        const res = await fetch(`${apiBase}/restaurants/taken-categories?${params.toString()}`);
        if (!res.ok) return;
        const json = await res.json();
        const payload = json?.data ?? json;
        const taken: string[] = Array.isArray(payload?.takenCategories) ? payload.takenCategories : [];
        if (!cancelled) {
          setTakenCategories(taken);
          if (taken.length > 0) {
            const takenLower = new Set(taken.map((t) => t.toLowerCase()));
            setForm((prev) => ({
              ...prev,
              cuisines: prev.cuisines.filter((c) => !takenLower.has(c.toLowerCase())),
            }));
          }
        }
      } catch {
        // ignore offline errors
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [step, form.businessCategory, form.city, form.pincode, form.latitude, form.longitude]);

  useEffect(() => {
    if (restaurant.ownerName || restaurant.ownerEmail) {
      setForm((prev) => ({
        ...prev,
        ownerName: prev.ownerName || restaurant.ownerName || '',
        ownerEmail: prev.ownerEmail || restaurant.ownerEmail || '',
      }));
    }
  }, [restaurant.ownerName, restaurant.ownerEmail]);

  const restaurantTypes: RestaurantType[] = [
    'Restaurant',
    'Cafe',
    'Bakery',
    'Fast Food',
    'Cloud Kitchen',
    'Sweet Shop',
    'Juice Shop',
  ];

  const availableCuisines =
    form.businessCategory === 'GROCERIES'
      ? ['Dairy Products', 'Vegetables', 'Fruits', 'Groceries', 'Snacks', 'Beverages', 'Household Essentials', 'Daily Needs']
      : form.businessCategory === 'MEAT'
        ? ['Chicken', 'Mutton', 'Exotic', 'Eggs & Marinated', 'Boneless Cuts']
        : [
          'Biryani',
          'South Indian',
          'North Indian',
          'Chinese',
          'Fast Food',
          'Snacks',
          'Beverages',
          'Desserts',
          'Tandoor',
        ];

  const [takenConflictNotice, setTakenConflictNotice] = useState<string>('');

  const toggleCuisine = (cuisine: string) => {
    const takenLower = new Set(takenCategories.map((t) => t.toLowerCase()));
    if (form.businessCategory === 'GROCERIES' && takenLower.has(cuisine.toLowerCase())) {
      const msg = `Store categories (${cuisine}) are already registered by another mart at this location.`;
      setTakenConflictNotice(msg);
      showToast(msg, 'error');
      return;
    }
    setTakenConflictNotice('');
    if (form.cuisines.includes(cuisine)) {
      setForm({ ...form, cuisines: form.cuisines.filter((c) => c !== cuisine) });
    } else {
      setForm({ ...form, cuisines: [...form.cuisines, cuisine] });
    }
  };

  const reverseGeocodeAndFill = async (latVal: number, lngVal: number) => {
    const fixedLat = Number(latVal.toFixed(6));
    const fixedLng = Number(lngVal.toFixed(6));
    setForm((prev) => ({
      ...prev,
      latitude: fixedLat,
      longitude: fixedLng,
    }));

    let filled = false;
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${fixedLat}&lon=${fixedLng}&zoom=18&addressdetails=1&accept-language=en`,
        { headers: { 'Accept-Language': 'en' } }
      );
      if (res.ok) {
        const data = await res.json();
        const addr = data?.address || {};
        const streetParts = [
          addr.house_number,
          addr.building,
          addr.road || addr.pedestrian || addr.residential,
          addr.neighbourhood || addr.suburb || addr.quarter,
        ].filter(Boolean);
        const formattedAddress =
          streetParts.length > 0
            ? streetParts.join(', ')
            : String(data?.display_name || '')
              .split(',')
              .slice(0, 3)
              .map((s: string) => s.trim())
              .filter(Boolean)
              .join(', ');
        const detectedCity = addr.city || addr.town || addr.village || addr.county || addr.state_district || '';
        const detectedState = addr.state || '';
        const detectedPin = addr.postcode ? String(addr.postcode).replace(/\D/g, '').slice(0, 6) : '';
        const detectedLandmark = addr.amenity || addr.shop || addr.suburb || addr.neighbourhood || '';

        if (formattedAddress || detectedCity || detectedPin) {
          filled = true;
          setForm((prev) => ({
            ...prev,
            latitude: fixedLat,
            longitude: fixedLng,
            ...(formattedAddress ? { address: formattedAddress } : {}),
            ...(detectedCity ? { city: detectedCity } : {}),
            ...(detectedState ? { state: detectedState } : {}),
            ...(detectedPin ? { pincode: detectedPin } : {}),
            ...(detectedLandmark ? { landmark: detectedLandmark } : {}),
          }));
          if (formattedAddress || detectedCity) {
            setAddressQuery([formattedAddress, detectedCity].filter(Boolean).join(', '));
          }
        }
      }
    } catch { }

    if (!filled) {
      try {
        const bdc = await fetch(
          `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${fixedLat}&longitude=${fixedLng}&localityLanguage=en`
        );
        if (bdc.ok) {
          const j = await bdc.json();
          const locality = j.locality || j.city || '';
          const cityName = j.city || j.principalSubdivision || '';
          const stateName = j.principalSubdivision || '';
          const pin = j.postcode ? String(j.postcode).replace(/\D/g, '').slice(0, 6) : '';
          const addrStr = [locality, cityName, stateName].filter(Boolean).join(', ');
          setForm((prev) => ({
            ...prev,
            latitude: fixedLat,
            longitude: fixedLng,
            ...(addrStr ? { address: addrStr } : {}),
            ...(cityName ? { city: cityName } : {}),
            ...(stateName ? { state: stateName } : {}),
            ...(pin ? { pincode: pin } : {}),
            ...(locality ? { landmark: locality } : {}),
          }));
          if (addrStr) setAddressQuery(addrStr);
        }
      } catch { }
    }
  };

  useEffect(() => {
    if (step !== 2 || !osmMapRef.current) {
      if (leafletMapRef.current) {
        leafletMarkerRef.current?.remove();
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        leafletMarkerRef.current = null;
      }
      return;
    }

    const lat = Number(form.latitude) || 12.9716;
    const lng = Number(form.longitude) || 77.5946;

    if (!leafletMapRef.current) {
      const map = new MapLibreMap({
        container: osmMapRef.current,
        style: {
          version: 8,
          sources: {
            'osm-street': {
              type: 'raster',
              tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
              tileSize: 256,
              maxzoom: 19,
            },
          },
          layers: [{ id: 'osm-street-layer', type: 'raster', source: 'osm-street', minzoom: 0, maxzoom: 22 }],
        },
        center: [lng, lat],
        zoom: 14,
        minZoom: 4,
        attributionControl: false,
      });
      map.addControl(new NavigationControl({ showCompass: false }), 'top-right');

      const marker = new Marker({ color: '#EA4335', draggable: true })
        .setLngLat([lng, lat])
        .addTo(map);

      marker.on('dragend', () => {
        const ll = marker.getLngLat();
        reverseGeocodeAndFill(ll.lat, ll.lng);
      });

      map.on('click', (ev) => {
        const nextLat = Number(ev.lngLat.lat.toFixed(6));
        const nextLng = Number(ev.lngLat.lng.toFixed(6));
        marker.setLngLat([nextLng, nextLat]);
        reverseGeocodeAndFill(nextLat, nextLng);
      });

      leafletMapRef.current = map;
      leafletMarkerRef.current = marker;
    } else {
      leafletMarkerRef.current?.setLngLat([lng, lat]);
      leafletMapRef.current.flyTo({ center: [lng, lat], duration: 500 });
    }
  }, [step, form.latitude, form.longitude]);

  useEffect(() => {
    const q = addressQuery.trim();
    if (q.length < 3) {
      setAddressResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
        const mapsBase =
          typeof window !== 'undefined' && window.location?.protocol === 'https:'
            ? `${window.location.origin}/api/v1/maps`
            : `http://${host}:4000/api/v1/maps`;
        const apiRes = await fetch(`${mapsBase}/geocode?q=${encodeURIComponent(q)}`);
        if (apiRes.ok) {
          const json = await apiRes.json();
          const payload = json?.data ?? json;
          if (Array.isArray(payload?.features)) {
            setAddressResults(payload.features);
            return;
          }
        }
      } catch { }
      try {
        const res = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lat=13.3414&lon=77.7198&bbox=77.58,13.15,77.88,13.55`,
        );
        if (res.ok) {
          const json = await res.json();
          const filtered = (Array.isArray(json?.features) ? json.features : []).filter((f: any) => {
            const c = f?.geometry?.coordinates;
            return (
              Array.isArray(c) &&
              c.length >= 2 &&
              Number(c[1]) >= 13.15 &&
              Number(c[1]) <= 13.55 &&
              Number(c[0]) >= 77.58 &&
              Number(c[0]) <= 77.88
            );
          });
          setAddressResults(filtered);
        }
      } catch { }
    }, 350);
    return () => clearTimeout(timer);
  }, [addressQuery]);

  const [submitError, setSubmitError] = useState<string>('');

  const handleNextStep = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (step === 1) {
      if (!form.ownerName.trim() || !form.ownerPhone.trim() || !form.ownerEmail.trim()) {
        const msg = 'Please fill all required owner details (Name, Phone, Email)';
        setSubmitError(msg);
        showToast(msg, 'error');
        return;
      }
      const phoneDigits = form.ownerPhone.replace(/\D/g, '').slice(-10);
      if (!/^[6-9]\d{9}$/.test(phoneDigits)) {
        const msg = 'Please enter a valid 10-digit Indian mobile number starting with 6-9.';
        setSubmitError(msg);
        showToast(msg, 'error');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.ownerEmail.trim())) {
        const msg = 'Please enter a valid owner email address.';
        setSubmitError(msg);
        showToast(msg, 'error');
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (!form.restaurantName.trim() || !form.address.trim() || !form.city.trim() || !form.pincode.trim()) {
        const msg = 'Please fill all required store location & address details (Address, City, Pincode)';
        setSubmitError(msg);
        showToast(msg, 'error');
        return;
      }
      let latestTaken = takenCategories;
      if (form.businessCategory === 'GROCERIES') {
        try {
          const viteUrl = (import.meta as any)?.env?.VITE_API_BASE_URL;
          const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
          const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
          const apiBase = viteUrl || (isHttps ? '/api/v1' : `http://${host}:4000/api/v1`);
          const params = new URLSearchParams({
            businessCategory: form.businessCategory,
            city: form.city || '',
            pincode: form.pincode || '',
            lat: String(form.latitude || ''),
            lng: String(form.longitude || ''),
          });
          const res = await fetch(`${apiBase}/restaurants/taken-categories?${params.toString()}`);
          if (res.ok) {
            const json = await res.json();
            const payload = json?.data ?? json;
            if (Array.isArray(payload?.takenCategories)) {
              latestTaken = payload.takenCategories;
              setTakenCategories(latestTaken);
            }
          }
        } catch {}
      }
      const latestTakenSet = new Set(latestTaken.map((t) => t.toLowerCase()));
      const validCuisines =
        form.businessCategory === 'GROCERIES'
          ? form.cuisines.filter((c) => !latestTakenSet.has(c.toLowerCase()))
          : form.cuisines;
      if (validCuisines.length !== form.cuisines.length) {
        setForm((prev) => ({ ...prev, cuisines: validCuisines }));
      }
      if (validCuisines.length === 0) {
        const msg =
          form.businessCategory === 'GROCERIES'
            ? 'Please select at least one available store category (already-taken categories at this location cannot be selected)'
            : 'Please select at least one cuisine';
        setSubmitError(msg);
        showToast(msg, 'error');
        return;
      }
      setStep(3);
    } else if (step === 3) {
      if (!form.fssaiNumber.trim() || (!form.aadhaarNumber.trim() && !form.panNumber.trim()) || !form.bankAccount.trim() || !form.ifscCode.trim()) {
        const msg = 'Please fill all required business & bank details (FSSAI, Aadhaar/PAN, Bank Account, IFSC)';
        setSubmitError(msg);
        showToast(msg, 'error');
        return;
      }
      setIsSubmitting(true);
      const restId =
        !isFreshNew && restaurant.id && restaurant.id !== 'a0000000-0000-0000-0000-000000000001'
          ? restaurant.id
          : `res-${Date.now()}`;
      try {
        const syncRes = await restaurantApiBridge.registerRestaurant({ id: restId, ...form });
        if (!syncRes.ok) {
          const msg = syncRes.error || 'Could not reach Feedo server. Please check Wi-Fi and try again.';
          if (msg.toLowerCase().includes('already registered by another mart')) {
            setTakenConflictNotice(msg);
            setStep(2);
          } else {
            setSubmitError(msg);
          }
          showToast(msg, 'error');
          return;
        }
        updateRestaurant({ id: restId, regStatus: 'UNDER_REVIEW', ...form });
        window.sessionStorage.removeItem('feedo_new_registration');
        window.localStorage.setItem('feedo_rest_auth_view', 'documents');
        window.localStorage.removeItem('feedo_rest_reg_step');
        window.localStorage.removeItem('feedo_rest_reg_draft');
      } finally {
        setIsSubmitting(false);
      }
      showToast('Registration details saved! Proceed to document upload.', 'success');
      setScreen('documents');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto bg-white rounded-3xl shadow-xl border border-slate-200 p-6 sm:p-10">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-6 mb-8">
          <div>
            <button
              onClick={() => {
                if (step > 1) setStep((step - 1) as 1 | 2 | 3);
                else {
                  try {
                    window.localStorage.removeItem('feedo_rest_auth_view');
                    window.localStorage.removeItem('feedo_rest_reg_step');
                    window.localStorage.removeItem('feedo_rest_reg_draft');
                  } catch { }
                  setScreen('login');
                }
              }}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors mb-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              {panelMeta.registrationTitle}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Step {step} of 3 • {step === 1 ? 'Owner Info' : step === 2 ? `${panelMeta.storeLabel} Details` : 'Business & Bank'}
            </p>
          </div>

          {/* Stepper Dots */}
          <div className="flex items-center gap-2">
            {[1, 2, 3].map((num) => (
              <div
                key={num}
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${step === num
                    ? 'bg-feedo-500 text-white shadow-md shadow-feedo-500/30'
                    : step > num
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-100 text-slate-400'
                  }`}
              >
                {step > num ? '✓' : num}
              </div>
            ))}
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleNextStep} noValidate className="space-y-6">
          {/* STEP 1: OWNER DETAILS */}
          {step === 1 && (
            <div className="space-y-4 animate-in fade-in">
              <div className="flex items-center gap-2 text-sm font-bold text-feedo-600 bg-feedo-50 p-3 rounded-2xl border border-feedo-100">
                <User className="w-4 h-4" />
                <span>Step 1: Restaurant Owner / Partner Details</span>
              </div>

              <button
                type="button"
                onClick={startSupabaseGoogleSignIn}
                className="w-full py-3 px-4 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl text-sm font-bold text-slate-800 flex items-center justify-center gap-2.5 shadow-sm transition-all cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/>
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"/>
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"/>
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"/>
                </svg>
                <span>Continue with Google (Auto-fill Details)</span>
              </button>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Owner Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.ownerName}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                  placeholder="e.g. Lakshmi Narayana"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden transition-all"
                />
              </div>

              <div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Primary Mobile *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={form.ownerPhone}
                      onChange={(e) => {
                        setForm({ ...form, ownerPhone: e.target.value });
                        setIsPhoneVerified(false);
                        setIsOtpSent(false);
                        setPhoneOtp('');
                        setOtpError('');
                        setOtpHint('');
                      }}
                      placeholder="+91 98765 43210"
                      className="flex-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden transition-all"
                    />
                    {isPhoneVerified ? (
                      <span className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold whitespace-nowrap">
                        <CheckCircle2 className="w-4 h-4" />
                        Verified
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isSendingOtp}
                        onClick={async () => {
                          const digits = form.ownerPhone.replace(/\D/g, '').slice(-10);
                          if (!/^[6-9]\d{9}$/.test(digits)) {
                            const msg = 'Enter a valid 10-digit Indian mobile number (starting with 6-9).';
                            setOtpError(msg);
                            showToast(msg, 'error');
                            return;
                          }
                          setIsSendingOtp(true);
                          setOtpError('');
                          try {
                            const formatted = `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
                            const res = await authService.sendOtp(formatted);
                            if (res.success) {
                              setIsOtpSent(true);
                              const code = res.data?.demoCode;
                              setOtpHint(code ? `SMS OTP sent (Code: ${code})` : '6-digit SMS OTP sent to your mobile.');
                              if (code) setPhoneOtp(String(code));
                              showToast(res.data?.message || 'OTP sent to your mobile number', 'info');
                            } else {
                              setOtpError(res.error?.message || 'Failed to send OTP.');
                            }
                          } catch {
                            setOtpError('Network error sending OTP.');
                          } finally {
                            setIsSendingOtp(false);
                          }
                        }}
                        className="px-3.5 py-2.5 rounded-xl bg-feedo-600 hover:bg-feedo-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        {isSendingOtp ? 'Sending...' : isOtpSent ? 'Resend OTP' : 'Send OTP'}
                      </button>
                    )}
                  </div>
                  {otpHint && !isPhoneVerified && (
                    <p className="text-[11px] text-emerald-600 font-semibold mt-1">{otpHint}</p>
                  )}
                  {otpError && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1">{otpError}</p>
                  )}
                  {isOtpSent && !isPhoneVerified && (
                    <div className="mt-2.5 flex gap-2">
                      <input
                        type="text"
                        maxLength={6}
                        value={phoneOtp}
                        onChange={(e) => {
                          setPhoneOtp(e.target.value.replace(/\D/g, ''));
                          setOtpError('');
                        }}
                        placeholder="Enter 6-digit OTP"
                        className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold tracking-widest text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden"
                      />
                      <button
                        type="button"
                        disabled={isVerifyingOtp}
                        onClick={async () => {
                          if (!/^\d{6}$/.test(phoneOtp.trim())) {
                            setOtpError('Please enter the 6-digit SMS OTP.');
                            return;
                          }
                          setIsVerifyingOtp(true);
                          setOtpError('');
                          try {
                            const digits = form.ownerPhone.replace(/\D/g, '').slice(-10);
                            const formatted = `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
                            const res = await authService.verifyOtp(formatted, phoneOtp.trim());
                            if (res.success) {
                              setIsPhoneVerified(true);
                              setOtpHint('');
                              showToast('Mobile number verified via SMS OTP!', 'success');
                            } else {
                              setOtpError(res.error?.message || 'Invalid or expired OTP.');
                            }
                          } catch {
                            setOtpError('Failed to verify OTP.');
                          } finally {
                            setIsVerifyingOtp(false);
                          }
                        }}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        {isVerifyingOtp ? 'Verifying...' : 'Confirm OTP'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Official Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={form.ownerEmail}
                  onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                  placeholder="owner@restaurant.com"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden transition-all"
                />
              </div>
            </div>
          )}

          {/* STEP 2: PARTNER / STORE DETAILS */}
          {step === 2 && (
            <div className="space-y-5 animate-in fade-in">
              <div className="flex items-center gap-2 text-sm font-bold text-feedo-600 bg-feedo-50 p-3 rounded-2xl border border-feedo-100">
                <Store className="w-4 h-4" />
                <span>Step 2: {panelMeta.storeLabel} & Category Profile</span>
              </div>

              {form.businessCategory === 'FOOD' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Restaurant Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.restaurantName}
                      onChange={(e) => setForm({ ...form, restaurantName: e.target.value })}
                      placeholder="e.g. Lucky Family Restaurant"
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Restaurant Type *
                    </label>
                    <select
                      value={form.restaurantType}
                      onChange={(e) => setForm({ ...form, restaurantType: e.target.value as RestaurantType })}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden transition-all"
                    >
                      {restaurantTypes.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* 1. Location & Address FIRST */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-feedo-600" />
                    <span>Pin Store Location (OpenStreetMap)</span>
                  </label>
                  <button
                    type="button"
                    disabled={isDetectingGps}
                    onClick={async () => {
                      if (isDetectingGps) return;
                      setIsDetectingGps(true);

                      const applyStoreCoords = async (latVal: number, lngVal: number) => {
                        await reverseGeocodeAndFill(latVal, lngVal);
                        showToast('Current location & address updated!', 'success');
                      };

                      const tryIp = async () => {
                        try {
                          const r = await fetch('https://ipwho.is/');
                          if (r.ok) {
                            const j = await r.json();
                            if (j?.success && typeof j.latitude === 'number' && typeof j.longitude === 'number') {
                              await applyStoreCoords(j.latitude, j.longitude);
                              return true;
                            }
                          }
                        } catch { }
                        try {
                          const r2 = await fetch('https://ipapi.co/json/');
                          if (r2.ok) {
                            const j2 = await r2.json();
                            if (typeof j2?.latitude === 'number' && typeof j2?.longitude === 'number') {
                              await applyStoreCoords(j2.latitude, j2.longitude);
                              return true;
                            }
                          }
                        } catch { }
                        try {
                          const cached = localStorage.getItem('feedo_restaurant_gps_coords');
                          if (cached) {
                            const parsed = JSON.parse(cached);
                            if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
                              await applyStoreCoords(parsed.lat, parsed.lng);
                              return true;
                            }
                          }
                        } catch { }
                        showToast('Could not read GPS location. Tap map or search area.', 'info');
                        return false;
                      };

                      try {
                        if (!('geolocation' in navigator)) {
                          await tryIp();
                          return;
                        }
                        const coords = await new Promise<{ lat: number; lng: number } | null>((resolve) => {
                          let best: GeolocationPosition | null = null;
                          let settled = false;
                          let watchId: number | null = null;

                          const finish = (pos: GeolocationPosition | null) => {
                            if (settled) return;
                            settled = true;
                            if (watchId !== null) navigator.geolocation.clearWatch(watchId);
                            if (pos) {
                              resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                            } else {
                              resolve(null);
                            }
                          };

                          const timer = setTimeout(() => {
                            if (best) {
                              finish(best);
                            } else {
                              navigator.geolocation.getCurrentPosition(
                                (p) => finish(p),
                                () => finish(null),
                                { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 }
                              );
                            }
                          }, 3500);

                          watchId = navigator.geolocation.watchPosition(
                            (pos) => {
                              if (!best || pos.coords.accuracy < best.coords.accuracy) {
                                best = pos;
                              }
                              if (pos.coords.accuracy <= 50) {
                                clearTimeout(timer);
                                finish(pos);
                              }
                            },
                            () => {
                              clearTimeout(timer);
                              navigator.geolocation.getCurrentPosition(
                                (p) => finish(p),
                                () => finish(null),
                                { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 }
                              );
                            },
                            { enableHighAccuracy: true, maximumAge: 10000 }
                          );
                        });

                        if (coords) {
                          await applyStoreCoords(coords.lat, coords.lng);
                        } else {
                          try {
                            const { getCurrentDeviceGpsLocation } = await import('../../utils/geolocation');
                            const fallback = await getCurrentDeviceGpsLocation();
                            await applyStoreCoords(fallback.latitude, fallback.longitude);
                          } catch {
                            await tryIp();
                          }
                        }
                      } finally {
                        setIsDetectingGps(false);
                      }
                    }}
                    className="text-[11px] font-bold text-feedo-600 hover:text-feedo-700 disabled:opacity-60 bg-feedo-50 border border-feedo-200 px-2.5 py-1 rounded-lg cursor-pointer"
                  >
                    {isDetectingGps ? 'Detecting...' : 'Use Current GPS'}
                  </button>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    value={addressQuery}
                    onChange={(e) => setAddressQuery(e.target.value)}
                    placeholder="Search area / landmark (e.g. Indiranagar, Bengaluru)..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden"
                  />
                  {addressResults.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-30 max-h-44 overflow-y-auto divide-y divide-slate-100">
                      {addressResults.map((feat, idx) => {
                        const p = feat.properties || {};
                        const coords = feat.geometry?.coordinates || [];
                        const label = [p.name, p.street, p.city || p.county, p.state].filter(Boolean).join(', ');
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              const [lngVal, latVal] = coords;
                              if (typeof latVal === 'number' && typeof lngVal === 'number') {
                                setForm((prev) => ({
                                  ...prev,
                                  latitude: Number(latVal.toFixed(6)),
                                  longitude: Number(lngVal.toFixed(6)),
                                  ...(label ? { address: label } : {}),
                                  ...(p.city || p.county ? { city: p.city || p.county } : {}),
                                  ...(p.state ? { state: p.state } : {}),
                                  ...(p.postcode ? { pincode: String(p.postcode).slice(0, 6) } : {}),
                                }));
                              }
                              setAddressQuery(label);
                              setAddressResults([]);
                            }}
                            className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            {label || 'Selected location'}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div
                  ref={osmMapRef}
                  className="w-full h-44 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 z-0"
                />
                <p className="text-[11px] text-slate-500">
                  Tap anywhere on the map to move pin • Coordinates: <span className="font-mono font-bold text-slate-700">{Number(form.latitude).toFixed(4)}, {Number(form.longitude).toFixed(4)}</span>
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Complete Street Address *
                </label>
                <textarea
                  rows={2}
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Shop No, Building Name, Street"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden transition-all"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">State *</label>
                  <input
                    type="text"
                    required
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Pincode *</label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={form.pincode}
                    onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Landmark</label>
                  <input
                    type="text"
                    value={form.landmark}
                    onChange={(e) => setForm({ ...form, landmark: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900"
                  />
                </div>
              </div>

              {/* 2. Category / Cuisine Tag Picker (Filtered by location for Marts) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  {form.businessCategory === 'GROCERIES'
                    ? 'Available Store Categories at Your Location *'
                    : form.businessCategory === 'MEAT'
                      ? 'Meat Categories (Select all that apply) *'
                      : 'Cuisines Served (Select all that apply) *'}
                </label>
                {(() => {
                  const takenLower = new Set(takenCategories.map((t) => t.toLowerCase()));

                  return (
                    <>
                      <div className="flex flex-wrap gap-2">
                        {availableCuisines.map((c) => {
                          const isTaken = form.businessCategory === 'GROCERIES' && takenLower.has(c.toLowerCase());
                          const isSelected = !isTaken && form.cuisines.includes(c);
                          return (
                            <button
                              type="button"
                              key={c}
                              onClick={() => toggleCuisine(c)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                isTaken
                                  ? 'bg-rose-50 text-rose-500 border border-rose-200 line-through opacity-80'
                                  : isSelected
                                    ? 'bg-feedo-500 text-white shadow-xs'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              }`}
                            >
                              {isTaken ? `✕ ${c}` : isSelected ? `✓ ${c}` : `+ ${c}`}
                            </button>
                          );
                        })}
                      </div>
                      {takenConflictNotice && (
                        <div className="mt-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                          {takenConflictNotice}
                        </div>
                      )}
                      {!takenConflictNotice && form.businessCategory === 'GROCERIES' && takenCategories.length > 0 && (
                        <p className="mt-2 text-[11px] font-semibold text-amber-700">
                          Categories marked ✕ ({takenCategories.join(', ')}) are already registered by another mart at this location and cannot be selected.
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {/* STEP 3: BUSINESS & BANK DETAILS */}
          {step === 3 && (
            <div className="space-y-4 animate-in fade-in">
              <div className="flex items-center gap-2 text-sm font-bold text-feedo-600 bg-feedo-50 p-3 rounded-2xl border border-feedo-100">
                <Landmark className="w-4 h-4" />
                <span>Step 3: Food License, Tax & Bank Payout Details</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    14-digit FSSAI License *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={14}
                    value={form.fssaiNumber}
                    onChange={(e) => setForm({ ...form, fssaiNumber: e.target.value })}
                    placeholder="21223004000891"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    12-digit Aadhaar Number *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={14}
                    value={form.aadhaarNumber}
                    onChange={(e) => setForm({ ...form, aadhaarNumber: e.target.value })}
                    placeholder="1234 5678 9012"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  GSTIN (Goods & Services Tax) <span className="text-slate-400 font-normal">(Optional for small outlets)</span>
                </label>
                <input
                  type="text"
                  maxLength={15}
                  value={form.gstNumber}
                  onChange={(e) => setForm({ ...form, gstNumber: e.target.value.toUpperCase() })}
                  placeholder="29AABCL9921D1Z5"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden transition-all"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Bank Account Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.bankAccount}
                    onChange={(e) => setForm({ ...form, bankAccount: e.target.value })}
                    placeholder="5010023489921"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    IFSC Code *
                  </label>
                  <input
                    type="text"
                    inputMode="text"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    maxLength={11}
                    value={form.ifscCode}
                    onChange={(e) => setForm({ ...form, ifscCode: e.target.value })}
                    onBlur={(e) => setForm({ ...form, ifscCode: e.target.value.toUpperCase().trim() })}
                    placeholder="HDFC0000053"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold uppercase text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden transition-all"
                  />
                </div>
              </div>
            </div>
          )}

          {submitError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
              {submitError}
            </div>
          )}

          {/* Bottom CTA */}
          <div className="pt-4 flex items-center justify-between gap-4 border-t border-slate-100">
            {step > 1 && (
              <button
                type="button"
                onClick={() => {
                  setSubmitError('');
                  setStep((step - 1) as 1 | 2 | 3);
                }}
                className="px-5 py-3 text-sm font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-2xl transition-colors cursor-pointer"
              >
                Previous
              </button>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="ml-auto py-3.5 px-6 bg-gradient-to-r from-feedo-500 to-feedo-600 hover:from-feedo-600 hover:to-feedo-700 disabled:opacity-60 text-white font-bold text-sm rounded-2xl shadow-lg shadow-feedo-500/25 flex items-center gap-2 transition-all cursor-pointer"
            >
              <span>
                {isSubmitting
                  ? 'Submitting...'
                  : step === 3
                    ? 'Proceed to Document Upload'
                    : 'Continue'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
