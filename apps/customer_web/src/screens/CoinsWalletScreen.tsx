import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { coinService, coinsToRupees } from '../services/coinService';
import { FeedoCoinWallet, FeedoCoinTransaction, CoinTransactionType } from '../types';
import {
  ArrowLeft,
  Coins,
  Sparkles,
  TrendingUp,
  Gift,
  RotateCcw,
  ArrowUpRight,
  ArrowDownLeft,
  Info,
  Calendar,
  CheckCircle2,
  RefreshCw,
  ShoppingBag
} from 'lucide-react';

interface CoinsWalletScreenProps {
  onBack: () => void;
  onExploreFood: () => void;
}

export const CoinsWalletScreen: React.FC<CoinsWalletScreenProps> = ({ onBack, onExploreFood }) => {
  const { user } = useAuth();
  const [wallet, setWallet] = useState<FeedoCoinWallet | null>(null);
  const [transactions, setTransactions] = useState<FeedoCoinTransaction[]>([]);
  const [filterType, setFilterType] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchWalletData = async () => {
    try {
      const res = await coinService.getWallet(user?.id || 'cust_default', user?.phone, user?.name);
      setWallet(res.wallet);
      setTransactions(res.transactions);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchWalletData();
  }, [user]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchWalletData();
  };

  const filteredTransactions = transactions.filter((tx) => {
    if (filterType === 'ALL') return true;
    if (filterType === 'EARNED') return tx.transaction_type === 'EARNED_ORDER';
    if (filterType === 'REDEEMED') return tx.transaction_type === 'REDEEMED_ORDER';
    if (filterType === 'BONUS') return tx.transaction_type === 'ADMIN_BONUS' || tx.transaction_type === 'PROMOTIONAL';
    if (filterType === 'REVERSAL') return tx.transaction_type.includes('REVERSAL');
    return true;
  });

  const getTxBadge = (type: CoinTransactionType) => {
    switch (type) {
      case 'EARNED_ORDER':
        return { label: 'Order Reward', bg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' };
      case 'REDEEMED_ORDER':
        return { label: 'Redeemed', bg: 'bg-amber-500/10 text-amber-400 border-amber-500/20' };
      case 'ADMIN_BONUS':
        return { label: 'Bonus Credit', bg: 'bg-feedo-gold/15 text-feedo-gold border-feedo-gold/30' };
      case 'PROMOTIONAL':
        return { label: 'Promotion', bg: 'bg-purple-500/10 text-purple-400 border-purple-500/20' };
      case 'REFUND_REVERSAL':
      case 'CANCELLATION_REVERSAL':
        return { label: 'Reversal', bg: 'bg-rose-500/10 text-rose-400 border-rose-500/20' };
      default:
        return { label: 'Transaction', bg: 'bg-white/10 text-gray-300 border-white/10' };
    }
  };

  const formatTxDate = (isoStr: string) => {
    try {
      const d = new Date(isoStr);
      return d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoStr;
    }
  };

  return (
    <div className="pb-32">
      {/* Header */}
      <div className="flex items-center justify-between py-3 border-b border-white/5 mb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-black text-white flex items-center gap-2">
              Feedo Coins Wallet
              <Sparkles className="w-4 h-4 text-feedo-gold" />
            </h1>
            <p className="text-xs text-feedo-muted">Loyalty rewards & coin balance</p>
          </div>
        </div>

        <button
          onClick={handleRefresh}
          className={`w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 transition-all ${
            refreshing ? 'animate-spin text-feedo-gold' : ''
          }`}
          title="Refresh wallet"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Main Glass Balance Card */}
      <div className="relative overflow-hidden rounded-3xl p-6 mb-6 bg-gradient-to-br from-[#241f11] via-[#141416] to-[#0c0c0e] border border-feedo-gold/40 shadow-gold-glow">
        <div className="absolute top-0 right-0 -mr-8 -mt-8 w-44 h-44 rounded-full bg-feedo-gold/10 blur-2xl pointer-events-none" />

        <div className="relative z-10">
          <div className="flex items-center justify-between mb-4">
            <span className="text-[11px] font-bold text-feedo-gold uppercase tracking-wider px-3 py-1 rounded-full bg-feedo-gold/15 border border-feedo-gold/30 flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5 fill-feedo-gold" />
              Available Balance
            </span>
            <span className="text-xs text-gray-400 font-medium">Official Rate: 100c = ₹2</span>
          </div>

          <div className="flex items-baseline gap-3 mb-2">
            <h2 className="text-4xl sm:text-5xl font-black text-white tracking-tight">
              {wallet?.current_balance ?? 0}
            </h2>
            <span className="text-lg font-bold text-feedo-gold">Coins</span>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-emerald-400 mb-6">
            <span>Equivalent Value:</span>
            <span className="text-sm font-black text-emerald-300">
              ₹{coinsToRupees(wallet?.current_balance ?? 0)}
            </span>
          </div>

          {/* Quick Action Button */}
          <div className="flex gap-2">
            <button
              onClick={onExploreFood}
              className="flex-1 py-3 px-4 rounded-2xl bg-gold-gradient text-black font-extrabold text-xs shadow-gold-sm hover:opacity-95 flex items-center justify-center gap-2"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Use Coins on Next Order</span>
            </button>
          </div>
        </div>
      </div>

      {/* Wallet Cumulative Statistics */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="bg-feedo-card border border-white/10 rounded-2xl p-3.5 text-center">
          <div className="w-7 h-7 mx-auto mb-2 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-400">
            <TrendingUp className="w-4 h-4" />
          </div>
          <p className="text-[10px] text-gray-400 font-medium">Total Earned</p>
          <p className="text-base font-black text-white mt-0.5">{wallet?.total_earned ?? 0}</p>
          <p className="text-[10px] text-emerald-400 font-bold">₹{coinsToRupees(wallet?.total_earned ?? 0)}</p>
        </div>

        <div className="bg-feedo-card border border-white/10 rounded-2xl p-3.5 text-center">
          <div className="w-7 h-7 mx-auto mb-2 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-400">
            <ArrowUpRight className="w-4 h-4" />
          </div>
          <p className="text-[10px] text-gray-400 font-medium">Total Redeemed</p>
          <p className="text-base font-black text-white mt-0.5">{wallet?.total_redeemed ?? 0}</p>
          <p className="text-[10px] text-amber-400 font-bold">₹{coinsToRupees(wallet?.total_redeemed ?? 0)}</p>
        </div>

        <div className="bg-feedo-card border border-white/10 rounded-2xl p-3.5 text-center">
          <div className="w-7 h-7 mx-auto mb-2 rounded-xl bg-feedo-gold/15 flex items-center justify-center text-feedo-gold">
            <Gift className="w-4 h-4" />
          </div>
          <p className="text-[10px] text-gray-400 font-medium">Bonus & Promos</p>
          <p className="text-base font-black text-white mt-0.5">{wallet?.total_bonus ?? 0}</p>
          <p className="text-[10px] text-feedo-gold font-bold">₹{coinsToRupees(wallet?.total_bonus ?? 0)}</p>
        </div>
      </div>

      {/* Official Reward Earning Rules Card */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl p-5 mb-6">
        <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider mb-3 flex items-center gap-2">
          <Info className="w-4 h-4 text-feedo-gold" />
          How Feedo Coins Work
        </h3>

        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between p-3 rounded-2xl bg-white/5 border border-white/5">
            <div>
              <p className="font-bold text-white">Eligible order below ₹499</p>
              <p className="text-[11px] text-gray-400">Calculated on item subtotal</p>
            </div>
            <div className="text-right">
              <span className="font-extrabold text-feedo-gold text-sm">+50 Coins</span>
              <p className="text-[10px] text-emerald-400 font-medium">₹1.00 reward</p>
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-white/5 border border-white/5">
            <div>
              <p className="font-bold text-white">Eligible order ₹499 or above</p>
              <p className="text-[11px] text-gray-400">e.g. ₹500, ₹999, ₹1,500 orders</p>
            </div>
            <div className="text-right">
              <span className="font-extrabold text-feedo-gold text-sm">+100 Coins</span>
              <p className="text-[10px] text-emerald-400 font-medium">₹2.00 reward</p>
            </div>
          </div>
        </div>

        <ul className="mt-3 space-y-1 text-[11px] text-gray-400 list-disc list-inside">
          <li>Rewards credited automatically upon order delivery.</li>
          <li>Coins never expire and carry forward indefinitely.</li>
          <li>Excludes delivery charges, platform fees, and taxes from subtotal.</li>
        </ul>
      </div>

      {/* Transaction History Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-white">Transaction History</h3>
          <span className="text-xs text-gray-400 font-semibold">{filteredTransactions.length} records</span>
        </div>

        {/* Filter Pills */}
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          {[
            { id: 'ALL', label: 'All' },
            { id: 'EARNED', label: 'Earned' },
            { id: 'REDEEMED', label: 'Redeemed' },
            { id: 'BONUS', label: 'Bonus' },
            { id: 'REVERSAL', label: 'Reversals' }
          ].map((pill) => (
            <button
              key={pill.id}
              onClick={() => setFilterType(pill.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                filterType === pill.id
                  ? 'bg-feedo-gold text-black shadow-gold-sm'
                  : 'bg-white/5 text-gray-300 hover:bg-white/10 border border-white/10'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        {/* Transactions List */}
        {filteredTransactions.length === 0 ? (
          <div className="bg-feedo-card border border-white/10 rounded-3xl p-8 text-center">
            <Coins className="w-10 h-10 mx-auto mb-2 text-gray-500 opacity-60" />
            <p className="text-xs font-bold text-gray-300">No transactions found</p>
            <p className="text-[11px] text-gray-500 mt-1">Complete an order to earn Feedo Coins!</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredTransactions.map((tx) => {
              const badge = getTxBadge(tx.transaction_type);
              const isPositive = tx.coins > 0;
              return (
                <div
                  key={tx.id || tx.reference_id}
                  className="bg-feedo-card border border-white/10 rounded-2xl p-4 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 ${
                        isPositive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
                      }`}
                    >
                      {isPositive ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                    </div>

                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.bg}`}>
                          {badge.label}
                        </span>
                        {tx.order_id && (
                          <span className="text-[11px] font-bold text-feedo-gold">
                            #{tx.order_id}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-white">{tx.description}</p>
                      <div className="flex items-center gap-2 mt-1 text-[10px] text-gray-400">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {formatTxDate(tx.created_at)}
                        </span>
                        <span>•</span>
                        <span>Bal: {tx.balance_after}c</span>
                        {tx.admin_user && (
                          <>
                            <span>•</span>
                            <span className="text-feedo-gold">By {tx.admin_user}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <p className={`text-sm font-black ${isPositive ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {isPositive ? `+${tx.coins}` : tx.coins}
                    </p>
                    <p className="text-[10px] text-gray-400 font-medium">
                      ₹{coinsToRupees(Math.abs(tx.coins))}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

