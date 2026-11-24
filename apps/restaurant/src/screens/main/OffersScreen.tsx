import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Tag,
  Plus,
  Sparkles,
  Utensils,
  X,
  Percent,
  Calendar,
  Gift,
  CheckCircle2,
  Clock,
} from 'lucide-react';

export const OffersScreen: React.FC = () => {
  const { offers, createOffer, toggleOfferActive, showToast, setScreen } = useApp();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: '',
    code: '',
    type: 'PERCENTAGE' as 'PERCENTAGE' | 'FLAT' | 'BOGO',
    discountValue: 20,
    maxDiscount: 100,
    minOrderValue: 299,
    validTill: '31 Dec 2026',
  });

  const handleCreateOffer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code || !form.title) {
      showToast('Please enter offer title and coupon code', 'error');
      return;
    }

    createOffer({
      ...form,
      isActive: true,
      maxDiscount: form.type === 'PERCENTAGE' ? form.maxDiscount : undefined,
    });
    showToast(`Coupon ${form.code.toUpperCase()} created successfully!`, 'success');
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6 animate-in fade-in pb-24 md:pb-8">

      {/* ── 2-Tab Switch: Menu Items vs Offers & Coupons ─────────────────────── */}
      <div className="flex items-center gap-2 p-1.5 bg-[#F8F5EC] border border-[#EAE4D3] rounded-2xl w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setScreen('menu')}
          className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-[#5C5C5C] hover:text-[#1A1A1A] hover:bg-white/80 transition-all cursor-pointer"
        >
          <Utensils className="w-4 h-4 text-[#8C8C8C]" />
          <span>Menu Items</span>
        </button>
        <button
          type="button"
          className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#D4AF37] text-white shadow-xs transition-all cursor-pointer"
        >
          <Tag className="w-4 h-4" />
          <span>Offers & Coupons ({offers.length})</span>
        </button>
      </div>

      {/* ── Top Header & Actions ────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#B8860B] uppercase tracking-wider">Promotions & Growth</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]" />
            <span className="text-xs text-[#8C8C8C]">{offers.length} active campaigns</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#1A1A1A] font-heading mt-0.5">
            Discounts, Coupons & Offers
          </h1>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center justify-center gap-2 bg-[#D4AF37] hover:bg-[#B8860B] text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>+ Create Offer</span>
        </button>
      </div>

      {/* ── Featured Banner: Happy Hour Boost ───────────────────────────────── */}
      <div className="bg-gradient-to-r from-[#D4AF37] via-[#B8860B] to-[#78350f] rounded-2xl p-5 sm:p-6 text-white shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5 text-amber-200" />
            <span>Feedo Spotlight Promo</span>
          </div>
          <h2 className="text-lg sm:text-xl font-black font-heading tracking-tight">
            Rush Hour Boost: 4 PM — 7 PM Lull Buster
          </h2>
          <p className="text-xs text-amber-100 leading-relaxed">
            Auto-apply 15% OFF on starters & beverages during tea-time lull to double your off-peak order volume.
          </p>
        </div>

        <button
          onClick={() => showToast('Happy Hour Boost campaign activated for 4 PM - 7 PM slot!', 'success')}
          className="px-4 py-2.5 bg-white text-[#1A1A1A] hover:bg-amber-50 font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer shrink-0"
        >
          Activate Boost
        </button>
      </div>

      {/* ── Clean Vertical List of Offers ──────────────────────────────────── */}
      <div className="space-y-3">
        {offers.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-[#EAE4D3] shadow-xs">
            <Tag className="w-12 h-12 text-[#8C8C8C]/40 mx-auto mb-2" />
            <h3 className="text-base font-bold text-[#1A1A1A] font-heading">No promotions yet</h3>
            <p className="text-xs text-[#5C5C5C] mt-1">Create your first coupon code to attract more customers.</p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="mt-4 px-4 py-2 bg-[#D4AF37] hover:bg-[#B8860B] text-white text-xs font-bold rounded-xl shadow-xs"
            >
              + Create Offer
            </button>
          </div>
        ) : (
          offers.map((offer) => (
            <div
              key={offer.id}
              className={`bg-white rounded-2xl p-4 sm:p-5 border transition-all shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                offer.isActive ? 'border-[#EAE4D3] hover:border-[#D4AF37]' : 'border-slate-200 opacity-60'
              }`}
            >
              {/* Left: Badge + Details */}
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0 text-[#B8860B]">
                  {offer.type === 'PERCENTAGE' ? <Percent className="w-6 h-6" /> : <Gift className="w-6 h-6" />}
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-black text-xs sm:text-sm bg-[#F8F5EC] text-[#1A1A1A] border border-[#EAE4D3] px-2.5 py-0.5 rounded-lg tracking-wider">
                      {offer.code}
                    </span>
                    <span className="text-xs font-bold text-[#D4AF37]">
                      {offer.type === 'PERCENTAGE' ? `${offer.discountValue}% OFF` : `₹${offer.discountValue} FLAT OFF`}
                    </span>
                    {offer.maxDiscount && (
                      <span className="text-[10px] text-[#8C8C8C]">
                        (Up to ₹{offer.maxDiscount})
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm font-bold text-[#1A1A1A] font-heading">
                    {offer.title}
                  </h3>

                  <div className="flex items-center gap-3 text-xs text-[#8C8C8C] flex-wrap">
                    <span>Min Order: <strong className="text-[#1A1A1A]">₹{offer.minOrderValue}</strong></span>
                    <span>·</span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" /> Valid till {offer.validTill}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Active/Pause Toggle */}
              <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-0 border-[#EAE4D3] shrink-0">
                <button
                  type="button"
                  onClick={() => toggleOfferActive(offer.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-2 ${
                    offer.isActive
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${offer.isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                  <span>{offer.isActive ? 'Active Promotion' : 'Paused'}</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── Create Offer Modal ──────────────────────────────────────────────── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl border border-[#EAE4D3] shadow-xl w-full max-w-md p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#EAE4D3] pb-3">
              <h2 className="text-base font-black text-[#1A1A1A] font-heading">Create New Offer</h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-[#8C8C8C] hover:text-[#1A1A1A]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOffer} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#1A1A1A] mb-1">Offer Title</label>
                <input
                  type="text"
                  placeholder="e.g. Biryani Bonanza 20% Off"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-medium text-[#1A1A1A] focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1A1A1A] mb-1">Coupon Code</label>
                <input
                  type="text"
                  placeholder="e.g. BONANZA20"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-mono font-bold text-[#1A1A1A] focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#1A1A1A] mb-1">Discount %</label>
                  <input
                    type="number"
                    value={form.discountValue}
                    onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-mono font-medium text-[#1A1A1A] focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                    min={1}
                    max={100}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#1A1A1A] mb-1">Max Cap (₹)</label>
                  <input
                    type="number"
                    value={form.maxDiscount}
                    onChange={(e) => setForm({ ...form, maxDiscount: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-mono font-medium text-[#1A1A1A] focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                    min={0}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#1A1A1A] mb-1">Min Order (₹)</label>
                  <input
                    type="number"
                    value={form.minOrderValue}
                    onChange={(e) => setForm({ ...form, minOrderValue: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-mono font-medium text-[#1A1A1A] focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                    min={0}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#1A1A1A] mb-1">Valid Till</label>
                  <input
                    type="text"
                    value={form.validTill}
                    onChange={(e) => setForm({ ...form, validTill: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-medium text-[#1A1A1A] focus:bg-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EAE4D3]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-[#5C5C5C] hover:bg-[#F8F5EC] rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#D4AF37] hover:bg-[#B8860B] text-white text-xs font-bold rounded-xl shadow-xs"
                >
                  Create Coupon
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OffersScreen;
