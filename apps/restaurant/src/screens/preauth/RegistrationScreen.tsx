import React, { useState, useEffect, useRef } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useApp } from '../../context/AppContext';
import { BusinessCategory, RestaurantType, getPartnerPanelMeta } from '../../types/restaurant';
import { restaurantApiBridge } from '../../services/apiBridge';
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
    } catch {}
    return 1;
  });
  const osmMapRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<MapLibreMap | null>(null);
  const leafletMarkerRef = useRef<Marker | null>(null);
  const [addressQuery, setAddressQuery] = useState('');
  const [addressResults, setAddressResults] = useState<any[]>([]);

  const isFreshNew = typeof window !== 'undefined' && window.sessionStorage.getItem('feedo_new_registration') === 'true';
  const [isSubmitting, setIsSubmitting] = useState(false);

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
          ? ['Dairy Products', 'Groceries']
          : (restaurant as any).businessCategory === 'MEAT'
            ? ['Chicken', 'Mutton']
            : ['Indian'])
      : (restaurant.cuisines || ['Biryani', 'South Indian', 'North Indian']),
    address: isFreshNew ? '' : (restaurant.address || ''),
    city: isFreshNew ? 'Bengaluru' : (restaurant.city || 'Bengaluru'),
    state: isFreshNew ? 'Karnataka' : (restaurant.state || 'Karnataka'),
    pincode: isFreshNew ? '' : (restaurant.pincode || ''),
    landmark: isFreshNew ? '' : (restaurant.landmark || ''),
    latitude: (restaurant as any).latitude || 12.9716,
    longitude: (restaurant as any).longitude || 77.5946,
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
    } catch {}
    return defaults;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('feedo_rest_auth_view', 'register');
      window.localStorage.setItem('feedo_rest_reg_step', String(step));
    } catch {}
  }, [step]);

  useEffect(() => {
    try {
      window.localStorage.setItem('feedo_rest_reg_draft', JSON.stringify(form));
    } catch {}
  }, [form]);

  const panelMeta = getPartnerPanelMeta(form.businessCategory);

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

  const toggleCuisine = (cuisine: string) => {
    if (form.cuisines.includes(cuisine)) {
      setForm({ ...form, cuisines: form.cuisines.filter((c) => c !== cuisine) });
    } else {
      setForm({ ...form, cuisines: [...form.cuisines, cuisine] });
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

    const rawLat = Number(form.latitude);
    const rawLng = Number(form.longitude);
    const inZone = rawLat >= 13.15 && rawLat <= 13.55 && rawLng >= 77.58 && rawLng <= 77.88;
    const lat = inZone ? rawLat : 13.3414;
    const lng = inZone ? rawLng : 77.7198;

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
        zoom: 13.5,
        minZoom: 10,
        maxBounds: [[77.58, 13.15], [77.88, 13.55]],
        attributionControl: false,
      });
      map.addControl(new NavigationControl({ showCompass: false }), 'top-right');

      const marker = new Marker({ color: '#EA4335', draggable: true })
        .setLngLat([lng, lat])
        .addTo(map);

      marker.on('dragend', () => {
        const ll = marker.getLngLat();
        setForm((prev) => ({
          ...prev,
          latitude: Number(ll.lat.toFixed(6)),
          longitude: Number(ll.lng.toFixed(6)),
        }));
      });

      map.on('click', (ev) => {
        const nextLat = Number(ev.lngLat.lat.toFixed(6));
        const nextLng = Number(ev.lngLat.lng.toFixed(6));
        marker.setLngLat([nextLng, nextLat]);
        setForm((prev) => ({ ...prev, latitude: nextLat, longitude: nextLng }));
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
        const apiRes = await fetch(`http://${host}:4000/api/v1/maps/geocode?q=${encodeURIComponent(q)}`);
        if (apiRes.ok) {
          const json = await apiRes.json();
          const payload = json?.data ?? json;
          if (Array.isArray(payload?.features)) {
            setAddressResults(payload.features);
            return;
          }
        }
      } catch {}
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
      } catch {}
    }, 350);
    return () => clearTimeout(timer);
  }, [addressQuery]);

  const handleNextStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      if (!form.ownerName || !form.ownerPhone || !form.ownerEmail) {
        showToast('Please fill all required owner details', 'error');
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (!form.restaurantName || !form.address || !form.city || !form.pincode) {
        showToast('Please fill all required restaurant details', 'error');
        return;
      }
      if (form.cuisines.length === 0) {
        showToast('Please select at least one cuisine', 'error');
        return;
      }
      setStep(3);
    } else if (step === 3) {
      if (!form.fssaiNumber || (!form.aadhaarNumber && !form.panNumber) || !form.bankAccount || !form.ifscCode) {
        showToast('Please fill all business & bank details', 'error');
        return;
      }
      setIsSubmitting(true);
      const restId =
        !isFreshNew && restaurant.id && restaurant.id !== 'a0000000-0000-0000-0000-000000000001'
          ? restaurant.id
          : `res-${Date.now()}`;
      updateRestaurant({ id: restId, regStatus: 'UNDER_REVIEW', ...form });
      try {
        window.sessionStorage.removeItem('feedo_new_registration');
        window.localStorage.setItem('feedo_rest_auth_view', 'documents');
        window.localStorage.removeItem('feedo_rest_reg_step');
        window.localStorage.removeItem('feedo_rest_reg_draft');
        const syncRes = await restaurantApiBridge.registerRestaurant({ id: restId, ...form });
        if (!syncRes.ok) {
          showToast(syncRes.error || 'Could not reach Feedo server. Please check Wi-Fi and try again.', 'error');
          return;
        }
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
                  } catch {}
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
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                  step === num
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
        <form onSubmit={handleNextStep} className="space-y-6">
          {/* STEP 1: OWNER DETAILS */}
          {step === 1 && (
            <div className="space-y-4 animate-in fade-in">
              <div className="flex items-center gap-2 text-sm font-bold text-feedo-600 bg-feedo-50 p-3 rounded-2xl border border-feedo-100">
                <User className="w-4 h-4" />
                <span>Step 1: Restaurant Owner / Partner Details</span>
              </div>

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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Primary Mobile *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.ownerPhone}
                    onChange={(e) => setForm({ ...form, ownerPhone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Alternate Phone
                  </label>
                  <input
                    type="text"
                    value={form.altPhone}
                    onChange={(e) => setForm({ ...form, altPhone: e.target.value })}
                    placeholder="+91 80 2553 4900"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden transition-all"
                  />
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

              {/* Category / Cuisine Tag Picker */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  {form.businessCategory === 'GROCERIES'
                    ? 'Store Categories (Select all that apply) *'
                    : form.businessCategory === 'MEAT'
                      ? 'Meat Categories (Select all that apply) *'
                      : 'Cuisines Served (Select all that apply) *'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {availableCuisines.map((c) => {
                    const isSelected = form.cuisines.includes(c);
                    return (
                      <button
                        type="button"
                        key={c}
                        onClick={() => toggleCuisine(c)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-feedo-500 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {isSelected ? '✓ ' : '+ '}
                        {c}
                      </button>
                    );
                  })}
                </div>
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

              {/* Free OpenStreetMap Store Location Pin */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-feedo-600" />
                    <span>Pin Store Location (OpenStreetMap)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const applyStoreCoords = (latVal: number, lngVal: number) => {
                        setForm((prev) => ({
                          ...prev,
                          latitude: Number(latVal.toFixed(6)),
                          longitude: Number(lngVal.toFixed(6)),
                        }));
                        showToast('Store GPS coordinates updated!', 'success');
                      };
                      const tryIp = async () => {
                        try {
                          const r = await fetch('https://ipwho.is/');
                          if (r.ok) {
                            const j = await r.json();
                            if (j?.success && typeof j.latitude === 'number' && typeof j.longitude === 'number') {
                              applyStoreCoords(j.latitude, j.longitude);
                              return;
                            }
                          }
                        } catch {}
                        showToast('Could not read GPS location. Tap map to pin.', 'info');
                      };
                      if (!('geolocation' in navigator)) {
                        tryIp();
                        return;
                      }
                      navigator.geolocation.getCurrentPosition(
                        (pos) => applyStoreCoords(pos.coords.latitude, pos.coords.longitude),
                        () => {
                          navigator.geolocation.getCurrentPosition(
                            (pos2) => applyStoreCoords(pos2.coords.latitude, pos2.coords.longitude),
                            () => tryIp(),
                            { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
                          );
                        },
                        { enableHighAccuracy: true, timeout: 5000, maximumAge: 30000 },
                      );
                    }}
                    className="text-[11px] font-bold text-feedo-600 hover:text-feedo-700 bg-feedo-50 border border-feedo-200 px-2.5 py-1 rounded-lg cursor-pointer"
                  >
                    Use Current GPS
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
                                  ...(label && !prev.address ? { address: label } : {}),
                                  ...(p.city ? { city: p.city } : {}),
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
                    required
                    maxLength={11}
                    value={form.ifscCode}
                    onChange={(e) => setForm({ ...form, ifscCode: e.target.value.toUpperCase() })}
                    placeholder="HDFC0000053"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-900 focus:bg-white focus:border-feedo-500 focus:outline-hidden transition-all"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Bottom CTA */}
          <div className="pt-4 flex items-center justify-between gap-4 border-t border-slate-100">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((step - 1) as 1 | 2 | 3)}
                className="px-5 py-3 text-sm font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-2xl transition-colors cursor-pointer"
              >
                Previous
              </button>
            )}

            <button
              type="submit"
              className="ml-auto py-3.5 px-6 bg-gradient-to-r from-feedo-500 to-feedo-600 hover:from-feedo-600 hover:to-feedo-700 text-white font-bold text-sm rounded-2xl shadow-lg shadow-feedo-500/25 flex items-center gap-2 transition-all cursor-pointer"
            >
              <span>{step === 3 ? 'Proceed to Document Upload' : 'Continue'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
