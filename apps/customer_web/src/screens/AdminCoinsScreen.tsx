import React, { useState, useEffect } from 'react';
import { coinService, coinsToRupees } from '../services/coinService';
import { FeedoCoinWallet, FeedoCoinTransaction, FeedoCoinConfig } from '../types';
import { FeedoCoinIcon } from '../components/common/FeedoCoinIcon';
import {
  ArrowLeft,
  ShieldCheck,
  UserCheck,
  Search,
  PlusCircle,
  Settings,
  History,
  CheckCircle2,
  AlertCircle,
  Save,
  Users,
  Calendar,
  Sparkles
} from 'lucide-react';

interface AdminCoinsScreenProps {
  onBack: () => void;
}

export const AdminCoinsScreen: React.FC<AdminCoinsScreenProps> = ({ onBack }) => {
  const [activeTab, setActiveTab] = useState<'CREDIT' | 'WALLETS' | 'CONFIG' | 'AUDIT'>('CREDIT');

  // Manual Credit Form State
  const [targetIdOrPhone, setTargetIdOrPhone] = useState('');
  const [coinsToAdd, setCoinsToAdd] = useState<number>(100);
  const [creditReason, setCreditReason] = useState('Customer appreciation & loyalty bonus');
  const [adminName, setAdminName] = useState('Admin Manager');
  const [creditSuccessMsg, setCreditSuccessMsg] = useState<string | null>(null);
  const [creditErrorMsg, setCreditErrorMsg] = useState<string | null>(null);
  const [isSubmittingCredit, setIsSubmittingCredit] = useState(false);

  // Wallets Search State
  const [walletSearch, setWalletSearch] = useState('');
  const [wallets, setWallets] = useState<FeedoCoinWallet[]>([]);
  const [walletsLoading, setWalletsLoading] = useState(false);

  // Audit Logs State
  const [auditLogs, setAuditLogs] = useState<FeedoCoinTransaction[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditTypeFilter, setAuditTypeFilter] = useState('');

  // Reward Config State
  const [config, setConfig] = useState<FeedoCoinConfig>({
    is_active: true,
    conversion_coins_per_two_rupees: 100,
    min_order_threshold: 499,
    coins_below_threshold: 50,
    coins_at_or_above_threshold: 100,
    rewards_enabled: true,
    redemption_enabled: true
  });
  const [configSuccess, setConfigSuccess] = useState<string | null>(null);

  // Load Wallets
  const loadWallets = async (q: string = '') => {
    setWalletsLoading(true);
    try {
      const data = await coinService.adminGetWallets(q);
      setWallets(data);
    } catch {
    } finally {
      setWalletsLoading(false);
    }
  };

  // Load Audit
  const loadAudit = async (q: string = '', t: string = '') => {
    try {
      const data = await coinService.adminGetTransactions(q, t);
      setAuditLogs(data);
    } catch {}
  };

  // Load Config
  const loadConfig = async () => {
    try {
      const data = await coinService.adminGetConfig();
      setConfig(data);
    } catch {}
  };

  useEffect(() => {
    if (activeTab === 'WALLETS') loadWallets(walletSearch);
    if (activeTab === 'AUDIT') loadAudit(auditSearch, auditTypeFilter);
    if (activeTab === 'CONFIG') loadConfig();
  }, [activeTab]);

  const handleManualCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetIdOrPhone.trim()) {
      setCreditErrorMsg('Please provide a customer ID or registered mobile number.');
      return;
    }
    if (coinsToAdd <= 0) {
      setCreditErrorMsg('Number of coins must be greater than zero.');
      return;
    }

    setIsSubmittingCredit(true);
    setCreditErrorMsg(null);
    setCreditSuccessMsg(null);

    try {
      const res = await coinService.adminCreditCoins(
        targetIdOrPhone.trim(),
        coinsToAdd,
        creditReason.trim(),
        adminName.trim()
      );
      if (res.success) {
        setCreditSuccessMsg(`Successfully credited ${coinsToAdd} Feedo Coins (₹${coinsToRupees(coinsToAdd)}) to ${targetIdOrPhone}!`);
        setTargetIdOrPhone('');
      } else {
        setCreditErrorMsg('Failed to credit coins. Please check inputs.');
      }
    } catch {
      setCreditErrorMsg('Network error while processing credit.');
    } finally {
      setIsSubmittingCredit(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const updated = await coinService.adminUpdateConfig({
        ...config,
        updated_by: adminName
      });
      setConfig(updated);
      setConfigSuccess('Reward program configuration updated successfully!');
      setTimeout(() => setConfigSuccess(null), 4000);
    } catch {
      alert('Failed to save configuration.');
    }
  };

  return (
    <div className="pb-32">
      {/* Header */}
      <div className="flex items-center gap-3 py-3 border-b border-white/5 mb-4">
        <button
          onClick={onBack}
          className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2">
            Feedo Coins Management
            <ShieldCheck className="w-4 h-4 text-feedo-gold" />
          </h1>
          <p className="text-xs text-feedo-muted">Admin control center for rewards & customer wallets</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 p-1.5 rounded-2xl bg-white/5 border border-white/10 mb-6 overflow-x-auto scrollbar-none">
        <button
          onClick={() => setActiveTab('CREDIT')}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
            activeTab === 'CREDIT' ? 'bg-feedo-gold text-black shadow-gold-sm' : 'text-gray-300 hover:text-white'
          }`}
        >
          <PlusCircle className="w-4 h-4" />
          <span>Manual Credit</span>
        </button>

        <button
          onClick={() => setActiveTab('WALLETS')}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
            activeTab === 'WALLETS' ? 'bg-feedo-gold text-black shadow-gold-sm' : 'text-gray-300 hover:text-white'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Customer Wallets</span>
        </button>

        <button
          onClick={() => setActiveTab('CONFIG')}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
            activeTab === 'CONFIG' ? 'bg-feedo-gold text-black shadow-gold-sm' : 'text-gray-300 hover:text-white'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>Reward Rules</span>
        </button>

        <button
          onClick={() => setActiveTab('AUDIT')}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
            activeTab === 'AUDIT' ? 'bg-feedo-gold text-black shadow-gold-sm' : 'text-gray-300 hover:text-white'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Audit Ledger</span>
        </button>
      </div>

      {/* TAB 1: MANUAL CREDIT */}
      {activeTab === 'CREDIT' && (
        <div className="bg-feedo-card border border-feedo-gold/30 rounded-3xl p-6 shadow-gold-sm">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-white/10">
            <FeedoCoinIcon className="w-6 h-6" />
            <div>
              <h2 className="text-sm font-black text-white">Manually Credit Feedo Coins</h2>
              <p className="text-[11px] text-gray-400">Award bonus coins with full administrative audit tracking</p>
            </div>
          </div>

          {creditSuccessMsg && (
            <div className="mb-4 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{creditSuccessMsg}</span>
            </div>
          )}

          {creditErrorMsg && (
            <div className="mb-4 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{creditErrorMsg}</span>
            </div>
          )}

          <form onSubmit={handleManualCredit} className="space-y-4 text-xs">
            <div>
              <label className="block text-gray-300 font-bold mb-1.5">
                Customer ID or Registered Mobile Number <span className="text-feedo-gold">*</span>
              </label>
              <input
                type="text"
                value={targetIdOrPhone}
                onChange={(e) => setTargetIdOrPhone(e.target.value)}
                placeholder="e.g. 9876543210 or cust_feedo_01"
                className="w-full bg-[#121217] border border-white/10 rounded-2xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold"
                required
              />
            </div>

            <div>
              <label className="block text-gray-300 font-bold mb-1.5">
                Coins to Add <span className="text-feedo-gold">*</span> (Equivalent: ₹{coinsToRupees(coinsToAdd)})
              </label>
              <div className="flex gap-2 mb-2">
                {[50, 100, 250, 500, 1000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCoinsToAdd(preset)}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all border ${
                      coinsToAdd === preset
                        ? 'bg-feedo-gold text-black border-feedo-gold shadow-gold-sm'
                        : 'bg-white/5 text-gray-300 border-white/10 hover:border-white/20'
                    }`}
                  >
                    +{preset}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min="1"
                value={coinsToAdd}
                onChange={(e) => setCoinsToAdd(Number(e.target.value))}
                className="w-full bg-[#121217] border border-white/10 rounded-2xl px-4 py-2.5 text-white focus:outline-none focus:border-feedo-gold"
              />
            </div>

            <div>
              <label className="block text-gray-300 font-bold mb-1.5">
                Reason for Credit <span className="text-feedo-gold">*</span>
              </label>
              <textarea
                rows={2}
                value={creditReason}
                onChange={(e) => setCreditReason(e.target.value)}
                placeholder="e.g. Compensation for order delay, VIP bonus, customer milestone"
                className="w-full bg-[#121217] border border-white/10 rounded-2xl px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold"
                required
              />
            </div>

            <div>
              <label className="block text-gray-300 font-bold mb-1.5">
                Admin Authorized By
              </label>
              <input
                type="text"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                className="w-full bg-[#121217] border border-white/10 rounded-2xl px-4 py-2.5 text-white focus:outline-none focus:border-feedo-gold"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmittingCredit}
              className="w-full py-3.5 rounded-2xl bg-gold-gradient text-black font-extrabold text-sm shadow-gold-glow hover:opacity-95 transition-all flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4 fill-black" />
              <span>{isSubmittingCredit ? 'Processing...' : `Confirm & Credit ${coinsToAdd} Feedo Coins`}</span>
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: CUSTOMER WALLETS */}
      {activeTab === 'WALLETS' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-4 top-3.5" />
            <input
              type="text"
              value={walletSearch}
              onChange={(e) => {
                setWalletSearch(e.target.value);
                loadWallets(e.target.value);
              }}
              placeholder="Search by customer name, phone number, or ID..."
              className="w-full bg-feedo-card border border-white/10 rounded-2xl pl-11 pr-4 py-3 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold"
            />
          </div>

          <div className="space-y-3">
            {walletsLoading ? (
              <p className="text-xs text-gray-400 text-center py-8">Loading customer wallets...</p>
            ) : wallets.length === 0 ? (
              <div className="bg-feedo-card border border-white/10 rounded-3xl p-8 text-center text-xs text-gray-400">
                No customer wallets found matching search criteria.
              </div>
            ) : (
              wallets.map((w) => (
                <div
                  key={w.id || w.customer_id}
                  className="bg-feedo-card border border-white/10 rounded-3xl p-5 hover:border-feedo-gold/40 transition-colors"
                >
                  <div className="flex items-start justify-between mb-3 pb-3 border-b border-white/10">
                    <div>
                      <h4 className="text-sm font-bold text-white">{w.customer_name}</h4>
                      <p className="text-xs text-feedo-gold font-medium">
                        {w.phone ? `+91 ${w.phone}` : w.customer_id}
                      </p>
                      <span className="text-[10px] text-gray-500">ID: {w.customer_id}</span>
                    </div>

                    <div className="text-right">
                      <span className="text-xs text-gray-400">Available</span>
                      <p className="text-xl font-black text-feedo-gold">{w.current_balance}c</p>
                      <p className="text-[10px] text-emerald-400 font-bold">₹{coinsToRupees(w.current_balance)}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="p-2 rounded-xl bg-white/5 border border-white/5">
                      <span className="text-[10px] text-gray-400">Total Earned</span>
                      <p className="font-bold text-emerald-400">{w.total_earned}c</p>
                    </div>
                    <div className="p-2 rounded-xl bg-white/5 border border-white/5">
                      <span className="text-[10px] text-gray-400">Total Redeemed</span>
                      <p className="font-bold text-amber-400">{w.total_redeemed}c</p>
                    </div>
                    <div className="p-2 rounded-xl bg-white/5 border border-white/5">
                      <span className="text-[10px] text-gray-400">Bonus & Promo</span>
                      <p className="font-bold text-feedo-gold">{w.total_bonus}c</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: REWARD CONFIG */}
      {activeTab === 'CONFIG' && (
        <div className="bg-feedo-card border border-white/10 rounded-3xl p-6">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-white/10">
            <Settings className="w-5 h-5 text-feedo-gold" />
            <div>
              <h2 className="text-sm font-black text-white">Feedo Coins Configuration</h2>
              <p className="text-[11px] text-gray-400">Configure thresholds, reward amounts, and conversion rate</p>
            </div>
          </div>

          {configSuccess && (
            <div className="mb-4 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{configSuccess}</span>
            </div>
          )}

          <form onSubmit={handleSaveConfig} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-gray-300 font-bold mb-1">
                  Conversion Coins per ₹2 Discount
                </label>
                <input
                  type="number"
                  value={config.conversion_coins_per_two_rupees}
                  onChange={(e) => setConfig({ ...config, conversion_coins_per_two_rupees: Number(e.target.value) })}
                  className="w-full bg-[#121217] border border-white/10 rounded-2xl px-4 py-2.5 text-white"
                />
                <span className="text-[10px] text-gray-400">Official standard: 100 coins = ₹2</span>
              </div>

              <div>
                <label className="block text-gray-300 font-bold mb-1">
                  Order Subtotal Threshold (₹)
                </label>
                <input
                  type="number"
                  value={config.min_order_threshold}
                  onChange={(e) => setConfig({ ...config, min_order_threshold: Number(e.target.value) })}
                  className="w-full bg-[#121217] border border-white/10 rounded-2xl px-4 py-2.5 text-white"
                />
                <span className="text-[10px] text-gray-400">Official standard: ₹499</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-gray-300 font-bold mb-1">
                  Coins Awarded Below Threshold
                </label>
                <input
                  type="number"
                  value={config.coins_below_threshold}
                  onChange={(e) => setConfig({ ...config, coins_below_threshold: Number(e.target.value) })}
                  className="w-full bg-[#121217] border border-white/10 rounded-2xl px-4 py-2.5 text-white"
                />
                <span className="text-[10px] text-gray-400">Official: 50 coins (₹1 reward)</span>
              </div>

              <div>
                <label className="block text-gray-300 font-bold mb-1">
                  Coins Awarded At/Above Threshold
                </label>
                <input
                  type="number"
                  value={config.coins_at_or_above_threshold}
                  onChange={(e) => setConfig({ ...config, coins_at_or_above_threshold: Number(e.target.value) })}
                  className="w-full bg-[#121217] border border-white/10 rounded-2xl px-4 py-2.5 text-white"
                />
                <span className="text-[10px] text-gray-400">Official: 100 coins (₹2 reward)</span>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <label className="flex items-center justify-between p-3 rounded-2xl bg-white/5 border border-white/5 cursor-pointer">
                <span className="font-bold text-white">Enable Customer Coin Earning on Orders</span>
                <input
                  type="checkbox"
                  checked={config.rewards_enabled}
                  onChange={(e) => setConfig({ ...config, rewards_enabled: e.target.checked })}
                  className="w-4 h-4 accent-feedo-gold rounded"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-2xl bg-white/5 border border-white/5 cursor-pointer">
                <span className="font-bold text-white">Enable Customer Coin Redemption at Checkout</span>
                <input
                  type="checkbox"
                  checked={config.redemption_enabled}
                  onChange={(e) => setConfig({ ...config, redemption_enabled: e.target.checked })}
                  className="w-4 h-4 accent-feedo-gold rounded"
                />
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-gold-gradient text-black font-extrabold text-sm shadow-gold-glow hover:opacity-95 transition-all flex items-center justify-center gap-2 mt-4"
            >
              <Save className="w-4 h-4" />
              <span>Save Feedo Coins Configuration</span>
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: AUDIT LEDGER */}
      {activeTab === 'AUDIT' && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-4 top-3.5" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => {
                  setAuditSearch(e.target.value);
                  loadAudit(e.target.value, auditTypeFilter);
                }}
                placeholder="Search order ID, reason, admin user..."
                className="w-full bg-feedo-card border border-white/10 rounded-2xl pl-11 pr-4 py-3 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold"
              />
            </div>

            <select
              value={auditTypeFilter}
              onChange={(e) => {
                setAuditTypeFilter(e.target.value);
                loadAudit(auditSearch, e.target.value);
              }}
              className="bg-feedo-card border border-white/10 rounded-2xl px-3 py-2 text-xs text-white focus:outline-none focus:border-feedo-gold"
            >
              <option value="">All Types</option>
              <option value="EARNED_ORDER">Earned</option>
              <option value="REDEEMED_ORDER">Redeemed</option>
              <option value="ADMIN_BONUS">Admin Bonus</option>
              <option value="CANCELLATION_REVERSAL">Cancellation</option>
              <option value="REFUND_REVERSAL">Refund</option>
            </select>
          </div>

          <div className="space-y-2.5">
            {auditLogs.length === 0 ? (
              <div className="bg-feedo-card border border-white/10 rounded-3xl p-8 text-center text-xs text-gray-400">
                No ledger transactions found.
              </div>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id || log.reference_id}
                  className="bg-feedo-card border border-white/10 rounded-2xl p-4 text-xs"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-extrabold text-feedo-gold">{log.transaction_type}</span>
                    <span className={`font-black ${log.coins > 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {log.coins > 0 ? `+${log.coins}` : log.coins} Coins
                    </span>
                  </div>
                  <p className="text-white font-medium mb-1">{log.description}</p>
                  <div className="flex items-center justify-between text-[10px] text-gray-400 pt-1.5 border-t border-white/5">
                    <span>Ref: {log.reference_id}</span>
                    <span>Admin: {log.admin_user || 'system'}</span>
                    <span>{new Date(log.created_at).toLocaleString()}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

