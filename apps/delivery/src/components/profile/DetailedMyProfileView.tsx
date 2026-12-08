import React, { useState } from 'react';
import {
  ChevronLeft,
  Star,
  Building,
  Globe,
  Languages,
  LogOut,
  ChevronRight,
  Phone,
  Calendar,
  Layers,
  MapPin,
  CheckCircle2,
  Lock,
  Edit3,
  Navigation,
  RefreshCw,
} from 'lucide-react';
import { PartnerProfile } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { deliveryApiBridge } from '../../services/apiBridge';
import { BankDetailsModal } from './BankDetailsModal';
import { LanguageSelectModal } from './LanguageSelectModal';

interface DetailedMyProfileViewProps {
  onBack: () => void;
}

export const DetailedMyProfileView: React.FC<DetailedMyProfileViewProps> = ({ onBack }) => {
  const { partner, logout, updatePartnerProfile } = useAuth();
  const [showBankModal, setShowBankModal] = useState<boolean>(false);
  const [languageModalType, setLanguageModalType] = useState<'app' | 'preferred' | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState<boolean>(false);

  // Location Editing State
  const [isEditingLocation, setIsEditingLocation] = useState<boolean>(false);
  const [editCity, setEditCity] = useState<string>(partner.city || 'Bengaluru');
  const [editZone, setEditZone] = useState<string>(partner.currentZone || 'Indiranagar Zone');
  const [editAddress, setEditAddress] = useState<string>(partner.address || '');
  const [editCoords, setEditCoords] = useState<{ lat: number; lng: number } | null>(
    typeof partner.latitude === 'number' && typeof partner.longitude === 'number'
      ? { lat: partner.latitude, lng: partner.longitude }
      : null
  );
  const [isDetectingGps, setIsDetectingGps] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locationSavedMsg, setLocationSavedMsg] = useState<string | null>(null);

  const openLocationEditor = () => {
    setEditCity(partner.city || 'Bengaluru');
    setEditZone(partner.currentZone || 'Indiranagar Zone');
    setEditAddress(partner.address || '');
    setEditCoords(
      typeof partner.latitude === 'number' && typeof partner.longitude === 'number'
        ? { lat: partner.latitude, lng: partner.longitude }
        : null
    );
    setLocationError(null);
    setLocationSavedMsg(null);
    setIsEditingLocation(true);
  };

  const handleDetectCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setLocationError('GPS is not supported in this browser. Please enter your city and zone manually.');
      return;
    }
    setIsDetectingGps(true);
    setLocationError(null);

    const onSuccess = async (pos: GeolocationPosition) => {
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      setEditCoords({ lat, lng });

      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`
        );
        if (res.ok) {
          const data = await res.json();
          const addr = data?.address || {};
          const detectedCity = addr.city || addr.town || addr.state_district || addr.county || editCity;
          const detectedArea =
            addr.suburb || addr.neighbourhood || addr.quarter || addr.village || addr.road || '';
          if (detectedCity) setEditCity(detectedCity);
          if (detectedArea) setEditZone(detectedArea.includes('Zone') ? detectedArea : `${detectedArea} Zone`);
          if (data?.display_name) setEditAddress(data.display_name);
        }
      } catch {
        // Coordinates captured even if reverse geocoding is offline
      } finally {
        setIsDetectingGps(false);
      }
    };

    const tryIpFallback = async () => {
      try {
        const ipRes = await fetch('https://ipwho.is/');
        if (ipRes.ok) {
          const ipData = await ipRes.json();
          if (ipData?.success && typeof ipData.latitude === 'number' && typeof ipData.longitude === 'number') {
            await onSuccess({ coords: { latitude: ipData.latitude, longitude: ipData.longitude } } as GeolocationPosition);
            return;
          }
        }
      } catch {}
      setIsDetectingGps(false);
      setLocationError('Unable to detect GPS location. Please allow location permission or type your city & zone.');
    };

    if (!('geolocation' in navigator)) {
      tryIpFallback();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      () => {
        // Fallback without high accuracy, then IP geolocation fallback
        navigator.geolocation.getCurrentPosition(
          onSuccess,
          () => {
            tryIpFallback();
          },
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
    );
  };

  const handleSaveLocation = async () => {
    const cleanCity = editCity.trim();
    const cleanZone = editZone.trim();
    if (!cleanCity || !cleanZone) {
      setLocationError('Please enter both City and Delivery Zone.');
      return;
    }

    const updates: Partial<PartnerProfile> = {
      city: cleanCity,
      currentZone: cleanZone,
      address: editAddress.trim() || undefined,
      ...(editCoords ? { latitude: editCoords.lat, longitude: editCoords.lng } : {}),
    };

    updatePartnerProfile(updates);
    try {
      window.localStorage.setItem('feedo_delivery_saved_location', JSON.stringify(updates));
    } catch {}

    if (editCoords) {
      deliveryApiBridge
        .recordLocation(null, { lat: editCoords.lat, lng: editCoords.lng }, partner.id)
        .catch(() => {});
    }

    setIsEditingLocation(false);
    setLocationError(null);
    setLocationSavedMsg('Location updated!');
    setTimeout(() => setLocationSavedMsg(null), 3500);
  };

  const fallbackAvatar =
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80';

  return (
    <div className="space-y-4 pb-28 md:pb-12 max-w-xl mx-auto w-full animate-fade-in font-sans">
      {/* Top Header with Back Navigation */}
      <div className="flex items-center justify-between px-1">
        <button
          onClick={onBack}
          type="button"
          className="flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-slate-950 transition-colors cursor-pointer px-3 py-1.5 rounded-full bg-white border border-slate-200/80 shadow-xs"
          aria-label="Back to Profile"
        >
          <ChevronLeft size={17} className="text-amber-600" />
          <span>Profile</span>
        </button>

        <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">My Profile</h1>

        <div className="w-8" />
      </div>

      {/* Section A — Partner Identity Card */}
      <div className="rounded-3xl bg-white border border-slate-100 p-5 sm:p-6 shadow-sm flex items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {partner.name || 'Rahul Kumar'}
            </h2>
          </div>

          <div className="text-xs text-slate-500 font-medium">
            Partner ID: <span className="font-mono font-bold text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">{partner.id || 'FD10245'}</span>
          </div>

          {partner.rating && (
            <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-xs font-black shadow-xs">
              <span>{partner.rating.toFixed(1)}</span>
              <Star size={12} fill="currentColor" />
            </div>
          )}
        </div>

        {/* Circular Profile Picture on Right */}
        <div className="relative flex-shrink-0">
          <img
            src={partner.photoUrl || fallbackAvatar}
            alt={partner.name || 'Delivery Partner'}
            className="w-18 h-18 sm:w-20 sm:h-20 rounded-full object-cover border-2 border-amber-400 shadow-sm"
            onError={(e) => {
              (e.target as HTMLImageElement).src = fallbackAvatar;
            }}
          />
          <span className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white" />
        </div>
      </div>

      {/* Section B — Personal & Work Details */}
      <div className="rounded-3xl bg-white border border-slate-100 p-5 shadow-sm space-y-3.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Personal & Work Details
          </h3>
          {!isEditingLocation && (
            <button
              type="button"
              onClick={openLocationEditor}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold cursor-pointer transition-colors"
            >
              <Edit3 size={12} />
              <span>Edit Location</span>
            </button>
          )}
        </div>

        {locationSavedMsg && (
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 size={14} />
            <span>{locationSavedMsg}</span>
          </div>
        )}

        <div className="space-y-2 text-xs">
          {/* Mobile Number */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2.5 text-slate-600">
              <Phone size={15} className="text-amber-600" />
              <span>Mobile Number</span>
            </div>
            <span className="font-mono font-bold text-slate-900">{partner.phone || '+91 99999 99999'}</span>
          </div>

          {/* Joining Date */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2.5 text-slate-600">
              <Calendar size={15} className="text-blue-500" />
              <span>Joining Date</span>
            </div>
            <span className="font-bold text-slate-900">{partner.joiningDate || partner.partnerSince || '15 March 2025'}</span>
          </div>

          {/* Order Category */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2.5 text-slate-600">
              <Layers size={15} className="text-amber-600" />
              <span>Order Category</span>
            </div>
            <span className="font-bold text-slate-900">{partner.orderCategory || 'Food & Hyperlocal'}</span>
          </div>

          {isEditingLocation ? (
            <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <MapPin size={14} className="text-amber-600" />
                  Edit Delivery Location
                </span>
                <button
                  type="button"
                  onClick={handleDetectCurrentLocation}
                  disabled={isDetectingGps}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-amber-300 text-amber-900 font-bold text-[11px] cursor-pointer disabled:opacity-60 shadow-xs"
                >
                  {isDetectingGps ? (
                    <RefreshCw size={12} className="animate-spin text-amber-600" />
                  ) : (
                    <Navigation size={12} className="text-amber-600" />
                  )}
                  <span>{isDetectingGps ? 'Detecting GPS...' : 'Detect GPS Location'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">City *</label>
                  <input
                    type="text"
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    placeholder="e.g. Chikkaballapur / Bengaluru"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-900 font-semibold text-xs focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Delivery Zone / Hub *</label>
                  <input
                    type="text"
                    value={editZone}
                    onChange={(e) => setEditZone(e.target.value)}
                    placeholder="e.g. Devanahalli Zone"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-900 font-semibold text-xs focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Area / Address (Optional)</label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  placeholder="Street, locality, landmark"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-900 text-xs focus:outline-none focus:border-amber-500"
                />
              </div>

              {editCoords && (
                <div className="text-[10px] font-mono text-slate-500">
                  GPS: {editCoords.lat.toFixed(5)}, {editCoords.lng.toFixed(5)}
                </div>
              )}

              {locationError && (
                <div className="text-[11px] font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  {locationError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsEditingLocation(false)}
                  className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveLocation}
                  className="px-4 py-2 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-slate-950 font-black text-xs shadow-sm cursor-pointer"
                >
                  Save Location
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* City */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between shadow-xs">
                <div className="flex items-center gap-2.5 text-slate-600">
                  <MapPin size={15} className="text-rose-500" />
                  <span>City</span>
                </div>
                <span className="font-bold text-slate-900">{partner.city || 'Bengaluru'}</span>
              </div>

              {/* Zone */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between shadow-xs">
                <div className="flex items-center gap-2.5 text-slate-600">
                  <MapPin size={15} className="text-emerald-600" />
                  <span>Zone</span>
                </div>
                <span className="font-bold text-slate-900">{partner.currentZone || 'Indiranagar Zone'}</span>
              </div>

              {partner.address && (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-3 shadow-xs">
                  <div className="flex items-center gap-2.5 text-slate-600 shrink-0">
                    <MapPin size={15} className="text-amber-600" />
                    <span>Area</span>
                  </div>
                  <span className="font-medium text-slate-800 text-right line-clamp-2">{partner.address}</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Section C — Account & Preferences */}
      <div className="rounded-3xl bg-white border border-slate-100 p-5 shadow-sm space-y-3.5">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">
          Account & Preferences
        </h3>

        <div className="space-y-2 text-xs">
          {/* 1. Bank Details */}
          <button
            onClick={() => setShowBankModal(true)}
            type="button"
            className="w-full p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100/70 border border-slate-200/80 hover:border-amber-300 transition-all flex items-center justify-between cursor-pointer group shadow-xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200/80 flex items-center justify-center flex-shrink-0 shadow-xs">
                <Building size={18} />
              </div>
              <div className="text-left">
                <div className="font-bold text-slate-900 text-xs sm:text-sm">Bank Details</div>
                <div className="text-[11px] text-slate-500">
                  {partner.bankDetails?.bankName || 'HDFC Bank'} ({partner.bankDetails?.accountNumberMasked || '•••• 9812'})
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-slate-400 group-hover:text-slate-900">
              <span className="text-[10px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
                Wed Payout
              </span>
              <ChevronRight size={16} />
            </div>
          </button>

          {/* 3. App Language */}
          <button
            onClick={() => setLanguageModalType('app')}
            type="button"
            className="w-full p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100/70 border border-slate-200/80 hover:border-purple-300 transition-all flex items-center justify-between cursor-pointer group shadow-xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-2xl bg-purple-50 text-purple-600 border border-purple-200/80 flex items-center justify-center flex-shrink-0 shadow-xs">
                <Globe size={18} />
              </div>
              <div className="text-left">
                <div className="font-bold text-slate-900 text-xs sm:text-sm">App Language</div>
                <div className="text-[11px] text-slate-500">Interface language selection</div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-slate-400 group-hover:text-slate-900">
              <span className="font-bold text-slate-900 text-xs">{partner.appLanguage || 'English'}</span>
              <ChevronRight size={16} />
            </div>
          </button>

          {/* 4. Preferred Language */}
          <button
            onClick={() => setLanguageModalType('preferred')}
            type="button"
            className="w-full p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100/70 border border-slate-200/80 hover:border-amber-300 transition-all flex items-center justify-between cursor-pointer group shadow-xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200/80 flex items-center justify-center flex-shrink-0 shadow-xs">
                <Languages size={18} />
              </div>
              <div className="text-left">
                <div className="font-bold text-slate-900 text-xs sm:text-sm">Preferred Language</div>
                <div className="text-[11px] text-slate-500">Communication & notifications</div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-slate-400 group-hover:text-slate-900">
              <span className="font-bold text-slate-900 text-xs">{partner.preferredLanguage || 'English'}</span>
              <ChevronRight size={16} />
            </div>
          </button>

          {/* 5. Logout */}
          <button
            onClick={() => setShowLogoutConfirm(true)}
            type="button"
            className="w-full p-3.5 rounded-2xl bg-rose-50 hover:bg-rose-100/70 border border-rose-200/80 transition-all flex items-center justify-between cursor-pointer group mt-2 shadow-xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center flex-shrink-0 shadow-xs">
                <LogOut size={18} />
              </div>
              <div className="text-left">
                <div className="font-bold text-rose-700 text-xs sm:text-sm">Logout</div>
                <div className="text-[11px] text-rose-500">End active session on this device</div>
              </div>
            </div>
            <ChevronRight size={16} className="text-rose-500 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      </div>

      {/* Sub-Modals */}
      {showBankModal && (
        <BankDetailsModal
          partner={partner}
          onClose={() => setShowBankModal(false)}
        />
      )}

      {languageModalType && (
        <LanguageSelectModal
          title={languageModalType === 'app' ? 'Select App Language' : 'Preferred Communication Language'}
          subtitle="Choose your preferred language for Feedo Partner"
          currentLanguage={
            languageModalType === 'app'
              ? partner.appLanguage || 'English'
              : partner.preferredLanguage || 'English'
          }
          onSelectLanguage={(lang) => {
            if (languageModalType === 'app') {
              updatePartnerProfile({ appLanguage: lang });
            } else {
              updatePartnerProfile({ preferredLanguage: lang });
            }
          }}
          onClose={() => setLanguageModalType(null)}
        />
      )}

      {/* Logout Confirmation Dialog */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in font-sans">
          <div className="w-full max-w-sm bg-white border border-slate-100 rounded-3xl p-5 shadow-2xl space-y-4 text-center text-slate-900">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200/80 flex items-center justify-center mx-auto shadow-xs">
              <LogOut size={22} />
            </div>

            <div>
              <h3 className="text-base font-extrabold text-slate-900">Log Out Session?</h3>
              <p className="text-xs text-slate-500 mt-1">
                You will be switched offline and delivery requests will be paused.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                onClick={() => setShowLogoutConfirm(false)}
                type="button"
                className="py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer border border-slate-200"
              >
                Cancel
              </button>
              <button
                onClick={logout}
                type="button"
                className="py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs cursor-pointer shadow-xs"
              >
                Log Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
