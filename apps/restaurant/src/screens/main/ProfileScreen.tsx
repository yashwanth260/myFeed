import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Store,
  Clock,
  Phone,
  Mail,
  ShieldCheck,
  Award,
  ChevronRight,
  LogOut,
  Volume2,
  Wallet,
  Settings,
  Bell,
  CheckCircle2,
  Timer,
  Building,
  HelpCircle,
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

  const [activeSection, setActiveSection] = useState<'overview' | 'timings' | 'prep' | 'bank' | 'notifications'>('overview');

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

  const [hours, setHours] = useState(restaurant.openingHours);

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

      {/* ── 1. Clean Restaurant Profile Header Card ─────────────────────────── */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#EAE4D3] shadow-xs space-y-4">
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

        {/* Left Column: Grouped Settings Menu Items */}
        <div className="bg-white rounded-2xl p-3 border border-[#EAE4D3] shadow-xs space-y-1">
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
                onClick={() => setActiveSection(item.id as any)}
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

        {/* Right Column: Active Settings Editor Card */}
        <div className="lg:col-span-2 bg-white rounded-2xl p-5 sm:p-6 border border-[#EAE4D3] shadow-xs">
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
              <h3 className="text-sm font-black text-[#1A1A1A] font-heading border-b border-[#EAE4D3] pb-3">
                Store Operating Timings
              </h3>
              <p className="text-xs text-[#5C5C5C]">
                Configure when your kitchen is automatically marked open on the FEEDO Customer App.
              </p>

              <div className="grid grid-cols-2 gap-4 pt-2">
                <div className="p-4 bg-[#F8F5EC] rounded-xl border border-[#EAE4D3] space-y-1">
                  <span className="text-[10px] font-bold text-[#8C8C8C] uppercase">Opening Time</span>
                  <p className="text-base font-black text-[#1A1A1A] font-heading">10:00 AM</p>
                  <span className="text-[11px] text-emerald-600 font-bold">Breakfast / Lunch Slot</span>
                </div>
                <div className="p-4 bg-[#F8F5EC] rounded-xl border border-[#EAE4D3] space-y-1">
                  <span className="text-[10px] font-bold text-[#8C8C8C] uppercase">Closing Time</span>
                  <p className="text-base font-black text-[#1A1A1A] font-heading">11:30 PM</p>
                  <span className="text-[11px] text-amber-700 font-bold">Late Night Dispatch</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => showToast('Store operating timings saved', 'success')}
                className="px-5 py-2.5 bg-[#D4AF37] hover:bg-[#B8860B] text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
              >
                Update Timings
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
              <h3 className="text-sm font-black text-[#1A1A1A] font-heading border-b border-[#EAE4D3] pb-3">
                Payout & Bank Settlement Details
              </h3>
              <p className="text-xs text-[#5C5C5C]">
                Daily sales earnings are directly settled via NEFT/IMPS to this verified commercial account.
              </p>

              <div className="p-4 bg-[#F8F5EC] rounded-xl border border-[#EAE4D3] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#8C8C8C]">Bank Name</span>
                  <span className="text-xs font-black text-[#1A1A1A]">{form.bankName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#8C8C8C]">Account Holder</span>
                  <span className="text-xs font-black text-[#1A1A1A]">{form.accountHolder}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#8C8C8C]">Account Number</span>
                  <span className="text-xs font-mono font-bold text-[#1A1A1A]">{form.accountNumberMasked}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#8C8C8C]">IFSC Code</span>
                  <span className="text-xs font-mono font-bold text-[#1A1A1A]">{form.ifscCode}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Bank account is verified and linked to auto-settle daily at 2:00 AM.</span>
              </div>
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
      </div>
    </div>
  );
};

export default ProfileScreen;
