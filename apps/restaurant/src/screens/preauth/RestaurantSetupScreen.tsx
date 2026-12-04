import React, { useState, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { OpeningHour } from '../../types/restaurant';
import { restaurantApiBridge } from '../../services/apiBridge';
import {
  CheckCircle2,
  Clock,
  Store,
  Camera,
  Image,
  ArrowRight,
  ShieldCheck,
  Bike,
  Sparkles,
} from 'lucide-react';

export const RestaurantSetupScreen: React.FC = () => {
  const { restaurant, updateRestaurant, completeSetup, showToast } = useApp();

  const [hours, setHours] = useState<OpeningHour[]>(restaurant.openingHours);
  const [description, setDescription] = useState(restaurant.description);
  const [coverUrl, setCoverUrl] = useState(restaurant.coverUrl);
  const [logoUrl, setLogoUrl] = useState(restaurant.logoUrl);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const handleImagePick = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'cover' | 'logo',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Please choose an image smaller than 5 MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      if (target === 'cover') {
        setCoverUrl(dataUrl);
        updateRestaurant({ coverUrl: dataUrl });
        showToast('Cover photo updated!', 'success');
      } else {
        setLogoUrl(dataUrl);
        updateRestaurant({ logoUrl: dataUrl });
        showToast('Store logo / profile photo updated!', 'success');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const TIME_SLOTS = [
    '06:00 AM', '06:30 AM', '07:00 AM', '07:30 AM', '08:00 AM', '08:30 AM',
    '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM',
    '12:00 PM', '12:30 PM', '01:00 PM', '01:30 PM', '02:00 PM', '02:30 PM',
    '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM', '05:00 PM', '05:30 PM',
    '06:00 PM', '06:30 PM', '07:00 PM', '07:30 PM', '08:00 PM', '08:30 PM',
    '09:00 PM', '09:30 PM', '10:00 PM', '10:30 PM', '11:00 PM', '11:30 PM',
    '12:00 AM',
  ];

  const toggleDay = (dayIndex: number) => {
    const updated = [...hours];
    updated[dayIndex] = { ...updated[dayIndex], isOpen: !updated[dayIndex].isOpen };
    setHours(updated);
  };

  const updateDayTime = (dayIndex: number, field: 'openTime' | 'closeTime', value: string) => {
    const updated = [...hours];
    updated[dayIndex] = { ...updated[dayIndex], [field]: value };
    setHours(updated);
  };

  const applyMondayToAll = () => {
    const mon = hours[0];
    if (!mon) return;
    setHours(hours.map((h) => ({ ...h, openTime: mon.openTime, closeTime: mon.closeTime, isOpen: mon.isOpen })));
    showToast('Applied Monday hours to all days', 'success');
  };

  const handleFinish = async () => {
    updateRestaurant({
      openingHours: hours,
      description,
      coverUrl,
      logoUrl,
      isOnline: true,
    });
    await restaurantApiBridge.registerRestaurant({
      ...restaurant,
      description,
      coverUrl,
      logoUrl,
    });
    completeSetup();
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto bg-white rounded-3xl shadow-xl border border-slate-200 p-6 sm:p-10">
        {/* Header & Progress */}
        <div className="border-b border-slate-100 pb-6 mb-8">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                Final Restaurant Setup
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure your store operating hours and profile visuals before launching online.
              </p>
            </div>
            <span className="text-xs font-black text-feedo-600 bg-feedo-50 px-3 py-1 rounded-full border border-feedo-200">
              80% Completed
            </span>
          </div>

          {/* Progress Bar */}
          <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
            <div className="bg-gradient-to-r from-feedo-500 to-emerald-500 h-full w-4/5 rounded-full transition-all duration-500" />
          </div>
        </div>

        <div className="space-y-8">
          {/* SECTION 1: PROFILE & VISUALS */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Store className="w-4 h-4 text-feedo-500" />
              <span>1. Store Profile & Photos</span>
            </h3>

            {/* Cover photo preview */}
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleImagePick(e, 'cover')}
              className="hidden"
            />
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleImagePick(e, 'logo')}
              className="hidden"
            />

            <div className="relative h-40 w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 group">
              <img
                src={coverUrl}
                alt="Cover"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="absolute top-3 right-3 px-3 py-1.5 bg-white/95 hover:bg-white text-slate-800 text-xs font-bold rounded-xl shadow flex items-center gap-1.5 cursor-pointer border border-slate-200"
              >
                <Camera className="w-3.5 h-3.5 text-feedo-600" />
                <span>Upload Cover Photo</span>
              </button>
            </div>

            {/* Logo + Basic details */}
            <div className="flex items-start gap-4">
              <div className="relative w-20 h-20 rounded-2xl overflow-hidden border-2 border-white shadow-md -mt-10 bg-white shrink-0 group">
                <img
                  src={logoUrl}
                  alt="Logo"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  title="Upload Store Photo"
                  className="absolute bottom-1 right-1 w-7 h-7 rounded-lg bg-slate-900/85 hover:bg-slate-900 text-white flex items-center justify-center shadow cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-bold text-slate-900">{restaurant.restaurantName}</h4>
                  <p className="text-xs text-slate-500">{restaurant.cuisines.join(', ')} • {restaurant.city}</p>
                </div>
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-slate-200"
                >
                  <Image className="w-3.5 h-3.5 text-feedo-600" />
                  <span>Upload Logo / Photo</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Restaurant Description / Tagline
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:border-feedo-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* SECTION 2: OPENING HOURS */}
          <div className="space-y-4 pt-6 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-feedo-500" />
                <span>2. Weekly Opening Hours</span>
              </h3>
              <button
                type="button"
                onClick={applyMondayToAll}
                className="text-[11px] font-bold text-feedo-600 hover:text-feedo-700 bg-feedo-50 hover:bg-feedo-100 border border-feedo-200 px-2.5 py-1 rounded-lg cursor-pointer transition-colors"
              >
                Copy Monday to All
              </button>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 divide-y divide-slate-200/80">
              {hours.map((hour, idx) => (
                <div key={hour.day} className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2">
                  <div className="w-24 sm:w-28">
                    <span className="text-xs font-bold text-slate-800">{hour.day}</span>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs">
                    {hour.isOpen ? (
                      <>
                        <select
                          value={TIME_SLOTS.includes(hour.openTime) ? hour.openTime : '11:00 AM'}
                          onChange={(e) => updateDayTime(idx, 'openTime', e.target.value)}
                          aria-label={`${hour.day} opening time`}
                          className="font-mono text-slate-700 bg-white px-2 py-1 rounded-lg border border-slate-200 focus:border-feedo-500 focus:outline-hidden cursor-pointer"
                        >
                          {TIME_SLOTS.map((t) => (
                            <option key={`open-${hour.day}-${t}`} value={t}>{t}</option>
                          ))}
                        </select>
                        <span className="text-slate-400 font-bold">—</span>
                        <select
                          value={TIME_SLOTS.includes(hour.closeTime) ? hour.closeTime : '11:00 PM'}
                          onChange={(e) => updateDayTime(idx, 'closeTime', e.target.value)}
                          aria-label={`${hour.day} closing time`}
                          className="font-mono text-slate-700 bg-white px-2 py-1 rounded-lg border border-slate-200 focus:border-feedo-500 focus:outline-hidden cursor-pointer"
                        >
                          {TIME_SLOTS.map((t) => (
                            <option key={`close-${hour.day}-${t}`} value={t}>{t}</option>
                          ))}
                        </select>
                      </>
                    ) : (
                      <span className="text-slate-400 italic px-2">Closed all day</span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleDay(idx)}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      hour.isOpen
                        ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                    }`}
                  >
                    {hour.isOpen ? 'Open' : 'Closed'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* SECTION 3: DELIVERY SETTINGS */}
          <div className="space-y-3 pt-6 border-t border-slate-100">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Bike className="w-4 h-4 text-feedo-500" />
              <span>3. Delivery & Dispatch Parameters</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                <span className="font-bold text-slate-700 block mb-1">Standard Prep Time</span>
                <span className="text-slate-500">Default 15-20 minutes kitchen prep</span>
              </div>
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                <span className="font-bold text-slate-700 block mb-1">Delivery Partner Radius</span>
                <span className="text-slate-500">Up to 8.5 km radius around Koramangala</span>
              </div>
            </div>
          </div>
        </div>

        {/* Launch CTA */}
        <div className="pt-8 mt-8 border-t border-slate-100 flex items-center justify-between">
          <p className="text-xs text-slate-500">
            You can modify these settings anytime in your profile.
          </p>
          <button
            type="button"
            onClick={handleFinish}
            className="py-3.5 px-8 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-sm rounded-2xl shadow-lg shadow-emerald-600/25 flex items-center gap-2 transition-all cursor-pointer"
          >
            <span>Launch Restaurant & Go Online</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
