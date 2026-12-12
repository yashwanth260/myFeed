import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Store,
  Clock,
  Phone,
  Mail,
  ShieldCheck,
  Award,
  ChevronRight,
  ArrowLeft,
  LogOut,
  Volume2,
  Wallet,
  Settings,
  Bell,
  CheckCircle2,
  Timer,
  Building,
  HelpCircle,
  Pencil,
  Upload,
  FileText,
  AlertCircle,
} from 'lucide-react';

export const ProfileScreen: React.FC = () => {
  const {
    restaurant,
    updateRestaurant,
    showToast,
    setScreen,
    setIsSignOutModalOpen,
    isAudioUnlocked,
    unlockAudio,
    testOrderSound,
  } = useApp();

  const [activeSection, setActiveSection] = useState<'overview' | 'timings' | 'prep' | 'bank' | 'notifications' | null>(null);

  const [form, setForm] = useState({
    name: restaurant.restaurantName,
    legalName: 'Lucky Hospitality & Foods Private Limited',
    bio: restaurant.description,
    address: restaurant.address,
    phone: restaurant.ownerPhone,
    email: restaurant.ownerEmail,
    fssaiLicense: '11223344005566',
    defaultPrepMinutes: 20,
    openingTime: '10:00 AM',
    closingTime: '11:30 PM',
    accountHolder: 'Lucky Hospitality Pvt Ltd',
    bankName: 'HDFC Bank Ltd',
    accountNumberMasked: '•••• •••• 8921',
    ifscCode: 'HDFC0001234',
  });

  const DEFAULT_WEEK_HOURS = [
    { day: 'Monday', isOpen: true, openTime: '10:00 AM', closeTime: '11:30 PM' },
    { day: 'Tuesday', isOpen: true, openTime: '10:00 AM', closeTime: '11:30 PM' },
    { day: 'Wednesday', isOpen: true, openTime: '10:00 AM', closeTime: '11:30 PM' },
    { day: 'Thursday', isOpen: true, openTime: '10:00 AM', closeTime: '11:30 PM' },
    { day: 'Friday', isOpen: true, openTime: '10:00 AM', closeTime: '11:30 PM' },
    { day: 'Saturday', isOpen: true, openTime: '10:00 AM', closeTime: '11:30 PM' },
    { day: 'Sunday', isOpen: true, openTime: '10:00 AM', closeTime: '11:30 PM' },
  ];

  const [hours, setHours] = useState(
    restaurant.openingHours && restaurant.openingHours.length > 0
      ? restaurant.openingHours
      : DEFAULT_WEEK_HOURS
  );
  const [selectedDay, setSelectedDay] = useState<string>('Monday');

  const [isEditingBank, setIsEditingBank] = useState(false);
  const [isSubmittingBank, setIsSubmittingBank] = useState(false);
  const [bankForm, setBankForm] = useState({
    bankName: form.bankName,
    accountHolder: form.accountHolder,
    accountNumber: '',
    ifscCode: form.ifscCode,
    proofDocumentName: '',
    proofDocumentDataUrl: '',
  });
  const [latestBankVerification, setLatestBankVerification] = useState<any | null>(null);

  const getApiBaseUrl = () => {
    const viteUrl = (import.meta as any)?.env?.VITE_API_BASE_URL;
    if (viteUrl) return viteUrl;
    const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
    return `http://${host}:4000/api/v1`;
  };

  useEffect(() => {
    let cancelled = false;
    const loadBankVerification = async () => {
      try {
        const token = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_restaurant_token') : null;
        const res = await fetch(
          `${getApiBaseUrl()}/restaurants/bank-verifications?restaurantId=${encodeURIComponent(restaurant.id || 'rest-1')}`,
          token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
        );
        if (!res.ok) return;
        const json = await res.json();
        const list = Array.isArray(json) ? json : (Array.isArray(json?.data) ? json.data : []);
        if (!cancelled && Array.isArray(list) && list.length > 0) {
          const latest = list[0];
          setLatestBankVerification(latest);
          if (latest.status === 'APPROVED') {
            setForm((prev) => ({
              ...prev,
              bankName: latest.bankName,
              accountHolder: latest.accountHolder,
              accountNumberMasked: latest.accountNumberMasked,
              ifscCode: latest.ifscCode,
            }));
          }
        }
      } catch {
        // ignore offline errors
      }
    };
    loadBankVerification();
    return () => {
      cancelled = true;
    };
  }, [restaurant.id, activeSection]);

  const handleBankFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      showToast('Please upload a file smaller than 4 MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setBankForm((prev) => ({
        ...prev,
        proofDocumentName: file.name,
        proofDocumentDataUrl: String(reader.result || ''),
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitBankDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankForm.bankName.trim() || !bankForm.accountHolder.trim() || !bankForm.accountNumber.trim() || !bankForm.ifscCode.trim()) {
      showToast('Please fill all bank details', 'error');
      return;
    }
    if (!bankForm.proofDocumentDataUrl || !bankForm.proofDocumentName) {
      showToast('You must upload a bank proof document (passbook / cancelled cheque)', 'error');
      return;
    }
    setIsSubmittingBank(true);
    try {
      const token = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_restaurant_token') : null;
      const res = await fetch(
        `${getApiBaseUrl()}/restaurants/${encodeURIComponent(restaurant.id || 'rest-1')}/bank-details`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            restaurantName: restaurant.restaurantName,
            bankName: bankForm.bankName.trim(),
            accountHolder: bankForm.accountHolder.trim(),
            accountNumber: bankForm.accountNumber.trim(),
            ifscCode: bankForm.ifscCode.trim().toUpperCase(),
            proofDocumentName: bankForm.proofDocumentName,
            proofDocumentDataUrl: bankForm.proofDocumentDataUrl,
          }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || (res.status === 401 ? 'Session expired. Please sign in again and retry.' : 'Failed to submit bank details'));
      }
      const rawCreated = await res.json();
      const created = rawCreated?.data ?? rawCreated;
      setLatestBankVerification(created);
      setIsEditingBank(false);
      showToast('Bank details & document submitted for Admin verification!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to submit bank details', 'error');
    } finally {
      setIsSubmittingBank(false);
    }
  };

  const to24Hour = (time12: string): string => {
    const match = time12.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!match) return '10:00';
    let h = parseInt(match[1], 10);
    const m = match[2];
    const period = match[3].toUpperCase();
    if (period === 'PM' && h !== 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${m}`;
  };

  const to12Hour = (time24: string): string => {
    const [hStr, mStr] = time24.split(':');
    let h = parseInt(hStr || '10', 10);
    const m = mStr || '00';
    const period = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${String(h).padStart(2, '0')}:${m} ${period}`;
  };

  const updateDayHour = (dayName: string, patch: Partial<{ isOpen: boolean; openTime: string; closeTime: string }>) => {
    setHours((prev) =>
      prev.map((item) => (item.day === dayName ? { ...item, ...patch } : item))
    );
  };

  const applyTimeToAllDays = (openTime: string, closeTime: string) => {
    setHours((prev) => prev.map((item) => ({ ...item, isOpen: true, openTime, closeTime })));
    showToast(`Applied ${openTime} – ${closeTime} to all 7 days`, 'info');
  };

  const handleSaveChanges = (e: React.FormEvent) => {
    e.preventDefault();
    updateRestaurant({
      restaurantName: form.name,
      description: form.bio,
      address: form.address,
      ownerPhone: form.phone,
      ownerEmail: form.email,
      openingHours: hours,
    });
    showToast('Store profile & settings saved successfully!', 'success');
  };

  return (
    <div className="space-y-6 animate-in fade-in pb-24 md:pb-8">

      {/* ── 1. Clean Restaurant Profile Header Card (hidden on mobile sub-page) ─ */}
      <div className={`${activeSection ? 'hidden lg:block ' : ''}bg-white rounded-2xl p-5 sm:p-6 border border-[#EAE4D3] shadow-xs space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-[#F8F5EC] border-2 border-[#D4AF37] shadow-xs shrink-0">
              <img
                src={restaurant.logoUrl || "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=200&q=80"}
                alt={restaurant.restaurantName}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black text-[#1A1A1A] font-heading truncate">
                  {restaurant.restaurantName || 'Lucky Family Restaurant'}
                </h1>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#F8F5EC] text-[#B8860B] border border-[#EAE4D3] px-2 py-0.5 rounded-full shrink-0">
                  ★ {restaurant.rating} Rating
                </span>
              </div>

              <p className="text-xs text-[#5C5C5C] truncate">{restaurant.address}</p>

              {/* FSSAI & Verification Badges */}
              <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  <span>FSSAI Lic. #{form.fssaiLicense}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                  <Award className="w-3 h-3 text-[#B8860B]" />
                  <span>Verified SuperPartner</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={handleSaveChanges}
              className="px-4 py-2 bg-[#D4AF37] hover:bg-[#B8860B] text-white font-bold text-xs rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer"
            >
              Save Profile
            </button>
            <button
              type="button"
              onClick={() => setIsSignOutModalOpen(true)}
              className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ── 2. Grouped Settings Navigation & Details ────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Left Column: Grouped Settings Menu Items (hidden on mobile when sub-page is open) */}
        <div className={`${activeSection ? 'hidden lg:block ' : ''}bg-white rounded-2xl p-3 border border-[#EAE4D3] shadow-xs space-y-1`}>
          <p className="text-[11px] font-bold text-[#8C8C8C] uppercase tracking-wider px-3 py-2">
            Store Management
          </p>

          {[
            { id: 'overview',      label: 'Store Information',     icon: Store,     desc: 'Name, address, bio' },
            { id: 'timings',       label: 'Store Timings',         icon: Clock,     desc: 'Daily opening & closing hours' },
            { id: 'prep',          label: 'Prep Time Defaults',    icon: Timer,     desc: 'Kitchen SLA & buffer' },
            { id: 'bank',          label: 'Payout & Bank Details', icon: Wallet,    desc: 'Direct settlement account' },
            { id: 'notifications', label: 'Sound & Alerts',        icon: Bell,      desc: 'Order chime & notifications' },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection((prev) => (prev === item.id ? null : (item.id as any)));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`w-full flex items-center justify-between p-3 rounded-xl transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#D4AF37] text-white shadow-xs'
                    : 'text-[#1A1A1A] hover:bg-[#F8F5EC]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[#F8F5EC] text-[#B8860B]'
                  }`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="text-left min-w-0">
                    <p className={`text-xs font-bold truncate ${isActive ? 'text-white' : 'text-[#1A1A1A]'}`}>
                      {item.label}
                    </p>
                    <p className={`text-[10px] truncate ${isActive ? 'text-amber-100' : 'text-[#8C8C8C]'}`}>
                      {item.desc}
                    </p>
                  </div>
                </div>
                <ChevronRight className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#8C8C8C]'}`} />
              </button>
            );
          })}

          <div className="pt-2 border-t border-[#EAE4D3] mt-2">
            <button
              type="button"
              onClick={() => setIsSignOutModalOpen(true)}
              className="w-full flex items-center gap-3 p-3 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-rose-50 flex items-center justify-center shrink-0 text-rose-600">
                <LogOut className="w-4 h-4" />
              </div>
              <span>Sign Out of Partner Portal</span>
            </button>
          </div>
        </div>

        {/* Right Column: Active Settings Editor Card (only shown when an option is selected) */}
        {activeSection ? (
          <div className="lg:col-span-2 bg-white rounded-2xl p-5 sm:p-6 border border-[#EAE4D3] shadow-xs">
            <button
              type="button"
              onClick={() => {
                setActiveSection(null);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="lg:hidden inline-flex items-center gap-1.5 text-xs font-bold text-[#B8860B] hover:text-[#1A1A1A] mb-4 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Store Management</span>
            </button>
          {activeSection === 'overview' && (
            <form onSubmit={handleSaveChanges} className="space-y-4">
              <h3 className="text-sm font-black text-[#1A1A1A] font-heading border-b border-[#EAE4D3] pb-3">
                Store Profile Information
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#1A1A1A] mb-1">Display Restaurant Name</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-medium text-[#1A1A1A] focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#1A1A1A] mb-1">Legal Entity Name</label>
                  <input
                    type="text"
                    value={form.legalName}
                    onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-medium text-[#1A1A1A] focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1A1A1A] mb-1">Full Restaurant Address</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-medium text-[#1A1A1A] focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#1A1A1A] mb-1">Owner Phone Number</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-mono font-medium text-[#1A1A1A] focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#1A1A1A] mb-1">Owner Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-medium text-[#1A1A1A] focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 bg-[#D4AF37] hover:bg-[#B8860B] text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer mt-2"
              >
                Save Changes
              </button>
            </form>
          )}

          {activeSection === 'timings' && (
            <div className="space-y-4">
              <div className="border-b border-[#EAE4D3] pb-3">
                <h3 className="text-sm font-black text-[#1A1A1A] font-heading">
                  Weekly Store Operating Timings
                </h3>
                <p className="text-xs text-[#5C5C5C] mt-1">
                  Edit opening &amp; closing hours or mark days closed across the entire week.
                </p>
              </div>

              {/* 7-Day Weekly Calendar Strip */}
              <div className="grid grid-cols-7 gap-1.5 pt-1">
                {hours.map((entry) => {
                  const isSelected = selectedDay === entry.day;
                  return (
                    <button
                      key={entry.day}
                      type="button"
                      onClick={() => setSelectedDay(entry.day)}
                      className={`py-2 px-1 rounded-xl border text-center transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#D4AF37] text-white border-[#D4AF37] shadow-xs'
                          : 'bg-[#F8F5EC] text-[#1A1A1A] border-[#EAE4D3] hover:border-[#D4AF37]'
                      }`}
                    >
                      <span className="block text-[10px] font-black uppercase tracking-wide">
                        {entry.day.slice(0, 3)}
                      </span>
                      <span
                        className={`inline-block w-2 h-2 rounded-full mt-1 ${
                          entry.isOpen
                            ? isSelected ? 'bg-white' : 'bg-emerald-500'
                            : 'bg-rose-500'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Full Week Editable Schedule List */}
              <div className="space-y-2.5">
                {hours.map((entry) => {
                  const isSelected = selectedDay === entry.day;
                  return (
                    <div
                      key={entry.day}
                      onClick={() => setSelectedDay(entry.day)}
                      className={`p-3.5 rounded-xl border transition-all space-y-2.5 ${
                        isSelected
                          ? 'bg-[#FFFBF0] border-[#D4AF37] shadow-2xs'
                          : 'bg-[#F8F5EC]/70 border-[#EAE4D3]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-[#1A1A1A]">{entry.day}</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              entry.isOpen
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {entry.isOpen ? 'Open' : 'Closed'}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {entry.isOpen && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                applyTimeToAllDays(entry.openTime, entry.closeTime);
                              }}
                              className="text-[10px] font-bold text-[#B8860B] hover:underline cursor-pointer"
                            >
                              Copy to all
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateDayHour(entry.day, { isOpen: !entry.isOpen });
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              entry.isOpen
                                ? 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
                                : 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                            }`}
                          >
                            {entry.isOpen ? 'Mark Closed' : 'Mark Open'}
                          </button>
                        </div>
                      </div>

                      {entry.isOpen && (
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-bold text-[#8C8C8C] uppercase mb-1">
                              Opening Time ({entry.openTime})
                            </label>
                            <input
                              type="time"
                              value={to24Hour(entry.openTime)}
                              onChange={(e) =>
                                updateDayHour(entry.day, { openTime: to12Hour(e.target.value) })
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-[#EAE4D3] rounded-lg text-xs font-bold text-[#1A1A1A] focus:outline-none focus:border-[#D4AF37]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-[#8C8C8C] uppercase mb-1">
                              Closing Time ({entry.closeTime})
                            </label>
                            <input
                              type="time"
                              value={to24Hour(entry.closeTime)}
                              onChange={(e) =>
                                updateDayHour(entry.day, { closeTime: to12Hour(e.target.value) })
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-[#EAE4D3] rounded-lg text-xs font-bold text-[#1A1A1A] focus:outline-none focus:border-[#D4AF37]"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  updateRestaurant({ openingHours: hours });
                  showToast('Weekly store operating timings saved!', 'success');
                }}
                className="px-5 py-2.5 bg-[#D4AF37] hover:bg-[#B8860B] text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
              >
                Update Weekly Timings
              </button>
            </div>
          )}

          {activeSection === 'prep' && (
            <div className="space-y-4">
              <h3 className="text-sm font-black text-[#1A1A1A] font-heading border-b border-[#EAE4D3] pb-3">
                Kitchen Prep Time Defaults
              </h3>
              <p className="text-xs text-[#5C5C5C]">
                Default target prep minutes assigned to new incoming orders when accepted.
              </p>

              <div className="grid grid-cols-3 gap-3 pt-2">
                {[15, 20, 25].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      setForm({ ...form, defaultPrepMinutes: mins });
                      showToast(`Default prep time set to ${mins} mins`, 'success');
                    }}
                    className={`p-4 rounded-xl border text-center transition-all cursor-pointer ${
                      form.defaultPrepMinutes === mins
                        ? 'bg-[#D4AF37] text-white border-[#D4AF37] shadow-xs'
                        : 'bg-[#F8F5EC] text-[#1A1A1A] border-[#EAE4D3] hover:border-[#D4AF37]'
                    }`}
                  >
                    <p className="text-xl font-black font-heading tabular-nums">{mins}</p>
                    <p className="text-[10px] font-bold uppercase mt-0.5">Minutes</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeSection === 'bank' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#EAE4D3] pb-3">
                <h3 className="text-sm font-black text-[#1A1A1A] font-heading">
                  Payout &amp; Bank Settlement Details
                </h3>
                {!isEditingBank && (
                  <button
                    type="button"
                    onClick={() => {
                      setBankForm({
                        bankName: latestBankVerification?.bankName || form.bankName,
                        accountHolder: latestBankVerification?.accountHolder || form.accountHolder,
                        accountNumber: '',
                        ifscCode: latestBankVerification?.ifscCode || form.ifscCode,
                        proofDocumentName: '',
                        proofDocumentDataUrl: '',
                      });
                      setIsEditingBank(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F8F5EC] hover:bg-[#EAE4D3]/60 text-[#B8860B] border border-[#EAE4D3] rounded-xl text-xs font-bold cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Bank Details</span>
                  </button>
                )}
              </div>

              {isEditingBank ? (
                <form onSubmit={handleSubmitBankDetails} className="space-y-4">
                  <p className="text-xs text-[#5C5C5C]">
                    Update your bank account and upload a valid proof document (Cancelled Cheque, Passbook, or Bank Statement) for Admin verification.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#1A1A1A] mb-1">Bank Name *</label>
                      <input
                        type="text"
                        required
                        value={bankForm.bankName}
                        onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                        placeholder="e.g. HDFC Bank Ltd"
                        className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-medium text-[#1A1A1A] focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#1A1A1A] mb-1">Account Holder Name *</label>
                      <input
                        type="text"
                        required
                        value={bankForm.accountHolder}
                        onChange={(e) => setBankForm({ ...bankForm, accountHolder: e.target.value })}
                        placeholder="Account holder / business name"
                        className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-medium text-[#1A1A1A] focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#1A1A1A] mb-1">Account Number *</label>
                      <input
                        type="text"
                        required
                        value={bankForm.accountNumber}
                        onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                        placeholder="Enter full bank account number"
                        className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-mono font-medium text-[#1A1A1A] focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#1A1A1A] mb-1">IFSC Code *</label>
                      <input
                        type="text"
                        inputMode="text"
                        autoCapitalize="characters"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={11}
                        required
                        value={bankForm.ifscCode}
                        onChange={(e) => setBankForm({ ...bankForm, ifscCode: e.target.value })}
                        onBlur={(e) => setBankForm({ ...bankForm, ifscCode: e.target.value.toUpperCase().trim() })}
                        placeholder="e.g. HDFC0001234"
                        className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-mono font-medium text-[#1A1A1A] uppercase focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>

                  {/* Mandatory Bank Proof Document Upload */}
                  <div>
                    <label className="block text-xs font-bold text-[#1A1A1A] mb-1.5">
                      Upload Bank Details Proof (Cancelled Cheque / Passbook) *
                    </label>
                    <label className="flex flex-col items-center justify-center gap-2 p-4 border-2 border-dashed border-[#D4AF37]/60 bg-[#FFFBF0] rounded-xl cursor-pointer hover:bg-[#F8F5EC] transition-colors">
                      <Upload className="w-5 h-5 text-[#B8860B]" />
                      <span className="text-xs font-bold text-[#1A1A1A]">
                        {bankForm.proofDocumentName ? `Uploaded: ${bankForm.proofDocumentName}` : 'Tap to upload bank document (Image or PDF)'}
                      </span>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        onChange={handleBankFileChange}
                        className="hidden"
                      />
                    </label>
                    {bankForm.proofDocumentDataUrl && bankForm.proofDocumentDataUrl.startsWith('data:image/') && (
                      <img
                        src={bankForm.proofDocumentDataUrl}
                        alt="Bank proof preview"
                        className="mt-2 h-24 rounded-lg border border-[#EAE4D3] object-contain bg-white p-1"
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="submit"
                      disabled={isSubmittingBank}
                      className="px-5 py-2.5 bg-[#D4AF37] hover:bg-[#B8860B] disabled:opacity-60 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
                    >
                      {isSubmittingBank ? 'Submitting...' : 'Submit for Admin Verification'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingBank(false)}
                      className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <p className="text-xs text-[#5C5C5C]">
                    Daily sales earnings are directly settled via NEFT/IMPS to this commercial account.
                  </p>

                  <div className="p-4 bg-[#F8F5EC] rounded-xl border border-[#EAE4D3] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#8C8C8C]">Bank Name</span>
                      <span className="text-xs font-black text-[#1A1A1A]">
                        {latestBankVerification?.status === 'PENDING_VERIFICATION'
                          ? latestBankVerification.bankName
                          : form.bankName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#8C8C8C]">Account Holder</span>
                      <span className="text-xs font-black text-[#1A1A1A]">
                        {latestBankVerification?.status === 'PENDING_VERIFICATION'
                          ? latestBankVerification.accountHolder
                          : form.accountHolder}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#8C8C8C]">Account Number</span>
                      <span className="text-xs font-mono font-bold text-[#1A1A1A]">
                        {latestBankVerification?.status === 'PENDING_VERIFICATION'
                          ? latestBankVerification.accountNumberMasked
                          : form.accountNumberMasked}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#8C8C8C]">IFSC Code</span>
                      <span className="text-xs font-mono font-bold text-[#1A1A1A]">
                        {latestBankVerification?.status === 'PENDING_VERIFICATION'
                          ? latestBankVerification.ifscCode
                          : form.ifscCode}
                      </span>
                    </div>
                    {latestBankVerification?.proofDocumentName && (
                      <div className="flex items-center justify-between pt-1 border-t border-[#EAE4D3]">
                        <span className="text-xs font-bold text-[#8C8C8C]">Uploaded Proof</span>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#B8860B]">
                          <FileText className="w-3.5 h-3.5" />
                          <span>{latestBankVerification.proofDocumentName}</span>
                        </span>
                      </div>
                    )}
                  </div>

                  {latestBankVerification?.status === 'PENDING_VERIFICATION' ? (
                    <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 p-3 rounded-xl border border-amber-200">
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>Pending Admin verification &amp; approval. Payouts will auto-settle once approved.</span>
                    </div>
                  ) : latestBankVerification?.status === 'REJECTED' ? (
                    <div className="flex items-center gap-2 text-xs text-rose-800 bg-rose-50 p-3 rounded-xl border border-rose-200">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>Rejected by Admin: {latestBankVerification.rejectionReason || 'Please edit and re-upload valid bank proof.'}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Bank account is verified and linked to auto-settle daily at 2:00 AM.</span>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {activeSection === 'notifications' && (
            <div className="space-y-4">
              <h3 className="text-sm font-black text-[#1A1A1A] font-heading border-b border-[#EAE4D3] pb-3">
                Sound & Kitchen Notification Preferences
              </h3>
              <p className="text-xs text-[#5C5C5C]">
                Manage audible alerts when new orders arrive or when riders arrive for pickup.
              </p>

              <div className="p-4 bg-[#F8F5EC] rounded-xl border border-[#EAE4D3] flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-xs font-bold text-[#1A1A1A]">Order Alert Chime</h4>
                  <p className="text-[11px] text-[#5C5C5C] mt-0.5">Continuous audible ring until kitchen accepts order.</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (!isAudioUnlocked) {
                      await unlockAudio();
                      showToast('Audio unlocked', 'success');
                    } else {
                      testOrderSound();
                      showToast('Chime tested', 'info');
                    }
                  }}
                  className="px-3.5 py-2 bg-[#D4AF37] hover:bg-[#B8860B] text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 shrink-0"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Test Chime</span>
                </button>
              </div>
            </div>
          )}
        </div>
        ) : (
          <div className="hidden lg:flex lg:col-span-2 bg-white rounded-2xl p-8 border border-[#EAE4D3] shadow-xs flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F8F5EC] border border-[#EAE4D3] flex items-center justify-center text-[#B8860B] mb-3">
              <Settings className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-[#1A1A1A]">Select a Store Management Option</h3>
            <p className="text-xs text-[#8C8C8C] mt-1 max-w-xs">
              Choose an option from the left menu to view or edit your store details, timings, prep times, bank details, or alerts.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProfileScreen;
