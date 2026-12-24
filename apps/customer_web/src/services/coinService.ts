import {
  FeedoCoinWallet,
  FeedoCoinTransaction,
  FeedoCoinConfig,
  CoinWalletResponse
} from '../types';

const API_BASE =
  typeof window !== 'undefined' && window.location?.protocol === 'https:'
    ? `${window.location.origin}/api/v1/coins`
    : typeof window !== 'undefined' && window.location?.hostname
    ? `http://${window.location.hostname}:4000/api/v1/coins`
    : 'http://localhost:4000/api/v1/coins';
const LOCAL_WALLET_KEY = 'feedo_coins_wallet_v1';
const LOCAL_TX_KEY = 'feedo_coins_transactions_v1';
const LOCAL_CONFIG_KEY = 'feedo_coins_config_v1';

// Initial default configuration: 100 Feedo Coins = ₹1 (5,000 coins = ₹50)
const DEFAULT_CONFIG: FeedoCoinConfig = {
  is_active: true,
  conversion_coins_per_two_rupees: 100,
  min_order_threshold: 5000,
  coins_below_threshold: 50,
  coins_at_or_above_threshold: 50,
  rewards_enabled: true,
  redemption_enabled: true
};

// Helper: default 100 coins = ₹1 => ₹0.01 per coin (adaptable to configured coinsPerRupee)
export const coinsToRupees = (coins: number, coinsPerRupee: number = 100): number => {
  const rate = Math.max(1, Number(coinsPerRupee) || 100);
  return Number((coins / rate).toFixed(2));
};

export const rupeesToMaxCoins = (rupees: number, coinsPerRupee: number = 100): number => {
  const rate = Math.max(1, Number(coinsPerRupee) || 100);
  return Math.floor(rupees * rate);
};

// Local storage fallback state
function getLocalConfig(): FeedoCoinConfig {
  try {
    const raw = localStorage.getItem(LOCAL_CONFIG_KEY);
    return raw ? JSON.parse(raw) : DEFAULT_CONFIG;
  } catch {
    return DEFAULT_CONFIG;
  }
}

function saveLocalConfig(cfg: FeedoCoinConfig) {
  try {
    localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(cfg));
  } catch {}
}

function getLocalWallet(customerId: string = 'cust_default'): FeedoCoinWallet {
  try {
    const raw = localStorage.getItem(`${LOCAL_WALLET_KEY}_${customerId}`);
    if (raw) return JSON.parse(raw);
  } catch {}

  const newWallet: FeedoCoinWallet = {
    id: 1,
    customer_id: customerId,
    customer_name: 'Feedo Customer',
    phone: '9876543210',
    current_balance: 150, // Starter promotional balance
    rupee_value: 3.0,
    total_earned: 150,
    total_redeemed: 0,
    total_bonus: 150,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  saveLocalWallet(newWallet);
  return newWallet;
}

function saveLocalWallet(wallet: FeedoCoinWallet) {
  try {
    wallet.rupee_value = coinsToRupees(wallet.current_balance);
    wallet.updated_at = new Date().toISOString();
    localStorage.setItem(`${LOCAL_WALLET_KEY}_${wallet.customer_id}`, JSON.stringify(wallet));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('feedo_coins_updated', { detail: wallet }));
    }
  } catch {}
}

function getLocalTransactions(customerId: string = 'cust_default'): FeedoCoinTransaction[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_TX_KEY}_${customerId}`);
    if (raw) return JSON.parse(raw);
  } catch {}

  const initialTx: FeedoCoinTransaction[] = [
    {
      id: 'tx_init_1',
      wallet: 1,
      transaction_type: 'ADMIN_BONUS',
      coins: 150,
      balance_before: 0,
      balance_after: 150,
      description: 'Feedo Welcome Bonus Coins credited!',
      admin_user: 'Feedo System',
      reference_id: 'REF-WELCOME-01',
      created_at: new Date(Date.now() - 86400000).toISOString()
    }
  ];
  saveLocalTransactions(customerId, initialTx);
  return initialTx;
}

function saveLocalTransactions(customerId: string, txs: FeedoCoinTransaction[]) {
  try {
    localStorage.setItem(`${LOCAL_TX_KEY}_${customerId}`, JSON.stringify(txs));
  } catch {}
}

class CoinService {
  async getWallet(customerId: string, phone?: string, name?: string): Promise<CoinWalletResponse> {
    const safeCustId = customerId || 'cust_default';
    try {
      const token = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_customer_token') : null;
      if (token) {
        const res = await fetch(`${API_BASE}/wallet`, {
          headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const json = await res.json();
          const d = json?.data ?? json;
          const mappedWallet: FeedoCoinWallet = {
            id: 1,
            customer_id: d.userId || safeCustId,
            customer_name: name || 'Feedo Customer',
            phone: phone || '',
            current_balance: Number(d.coinsBalance ?? 0),
            rupee_value: Number(d.rupeeValue ?? 0),
            total_earned: Number(d.totalCoinsEarned ?? 0),
            total_redeemed: Number(d.totalCoinsRedeemed ?? 0),
            total_bonus: 0,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          saveLocalWallet(mappedWallet);
          const mappedTxs: FeedoCoinTransaction[] = (d.transactions || []).map((t: any, idx: number) => ({
            id: t.id || idx + 1,
            wallet: 1,
            transaction_type: t.type === 'ADMIN_ADD' ? 'ADMIN_BONUS' : Number(t.amount || 0) >= 0 ? 'EARNED_ORDER' : 'REDEEMED_ORDER',
            coins: Math.abs(Number(t.amount || 0)),
            balance_before: 0,
            balance_after: Number(d.coinsBalance ?? 0),
            order_id: t.orderId || '',
            description: t.reason || '',
            reference_id: t.orderId ? `REF-${t.orderId}` : `TX-${idx + 1}`,
            created_at: t.createdAt || new Date().toISOString(),
            expires_at: t.expiresAt || null,
            days_remaining: t.daysRemaining ?? (Number(t.amount || 0) > 0 ? 15 : null),
            is_expired: Boolean(t.isExpired),
            expiry_label: t.expiryLabel || (Number(t.amount || 0) > 0 ? '15 days' : null),
          }));
          return {
            wallet: mappedWallet,
            transactions: mappedTxs,
            daily_breakdown: Array.isArray(d.dailyBreakdown) ? d.dailyBreakdown : [],
            next_expiring: d.nextExpiring || null,
            conversion_rate: {
              coins: Number(d.coinsPerRupee || 100),
              rupees: 1,
              text: `${d.coinsPerRupee || 100} Feedo Coins = ₹1`,
            },
            rules: {
              min_order_threshold: Number(d.minRedeemCoins || 5000),
              coins_below_threshold: Number(d.coinsPerOrder || 50),
              coins_at_or_above_threshold: Number(d.coinsPerOrder || 50),
              rewards_enabled: true,
              redemption_enabled: Boolean(d.canRedeem),
            },
          };
        }
      }
    } catch {}

    // Fallback
    const wallet = getLocalWallet(safeCustId);
    const transactions = getLocalTransactions(safeCustId);
    const config = getLocalConfig();

    return {
      wallet,
      transactions,
      conversion_rate: {
        coins: config.conversion_coins_per_two_rupees,
        rupees: 1,
        text: `${config.conversion_coins_per_two_rupees} Feedo Coins = ₹1`
      },
      rules: {
        min_order_threshold: config.min_order_threshold,
        coins_below_threshold: config.coins_below_threshold,
        coins_at_or_above_threshold: config.coins_at_or_above_threshold,
        rewards_enabled: config.rewards_enabled,
        redemption_enabled: config.redemption_enabled
      }
    };
  }

  async earnCoins(
    customerId: string,
    orderId: string,
    subtotal: number,
    name?: string,
    phone?: string
  ): Promise<{ success: boolean; coins_earned: number; message: string }> {
    const safeCustId = customerId || 'cust_default';
    try {
      const res = await fetch(`${API_BASE}/earn/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: safeCustId,
          order_id: orderId,
          subtotal: subtotal.toFixed(2),
          customer_name: name || 'Feedo Customer',
          phone: phone || ''
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.wallet) saveLocalWallet(data.wallet);
        return { success: true, coins_earned: data.coins_earned, message: data.message };
      }
    } catch {}

    // Fallback logic
    const config = getLocalConfig();
    if (!config.rewards_enabled) {
      return { success: false, coins_earned: 0, message: 'Rewards are currently disabled' };
    }

    const txs = getLocalTransactions(safeCustId);
    const exists = txs.some(t => t.order_id === orderId && t.transaction_type === 'EARNED_ORDER');
    if (exists) {
      return { success: true, coins_earned: 0, message: `Order #${orderId} already rewarded` };
    }

    const maxCap = Math.min(50, Math.max(5, Number(config.coins_below_threshold || 50)));
    const coinsToAward = Math.floor(Math.random() * (maxCap - 5 + 1)) + 5;
    const expiresAt = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString();
    const wallet = getLocalWallet(safeCustId);
    const before = wallet.current_balance;
    wallet.current_balance += coinsToAward;
    wallet.total_earned += coinsToAward;
    saveLocalWallet(wallet);

    const newTx: FeedoCoinTransaction = {
      id: `tx_${Date.now()}`,
      wallet: wallet.id,
      transaction_type: 'EARNED_ORDER',
      coins: coinsToAward,
      balance_before: before,
      balance_after: wallet.current_balance,
      order_id: orderId,
      description: `Reward for Order #${orderId} (Eligible subtotal ₹${subtotal})`,
      reference_id: `REF-${orderId}`,
      created_at: new Date().toISOString(),
      expires_at: expiresAt,
      days_remaining: 15,
      is_expired: false,
      expiry_label: '15 days',
    };
    txs.unshift(newTx);
    saveLocalTransactions(safeCustId, txs);

    return {
      success: true,
      coins_earned: coinsToAward,
      message: `You earned ${coinsToAward} Feedo Coins!`
    };
  }

  async redeemCoins(
    customerId: string,
    orderId: string,
    coinsToRedeem: number,
    payableSubtotal: number
  ): Promise<{ success: boolean; coins_redeemed: number; rupee_discount: number; message?: string; error?: string }> {
    const safeCustId = customerId || 'cust_default';
    try {
      const res = await fetch(`${API_BASE}/redeem/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: safeCustId,
          order_id: orderId,
          coins_to_redeem: coinsToRedeem,
          payable_subtotal: payableSubtotal.toFixed(2)
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.wallet) saveLocalWallet(data.wallet);
        return {
          success: true,
          coins_redeemed: data.coins_redeemed,
          rupee_discount: data.rupee_discount,
          message: data.message
        };
      } else {
        const err = await res.json();
        return { success: false, coins_redeemed: 0, rupee_discount: 0, error: err.error || 'Redemption failed' };
      }
    } catch {}

    // Fallback logic
    const wallet = getLocalWallet(safeCustId);
    if (wallet.current_balance < coinsToRedeem) {
      return { success: false, coins_redeemed: 0, rupee_discount: 0, error: 'Insufficient coin balance' };
    }

    const discount = coinsToRupees(coinsToRedeem);
    if (discount > payableSubtotal) {
      return { success: false, coins_redeemed: 0, rupee_discount: 0, error: 'Discount exceeds payable amount' };
    }

    const before = wallet.current_balance;
    wallet.current_balance -= coinsToRedeem;
    wallet.total_redeemed += coinsToRedeem;
    saveLocalWallet(wallet);

    const txs = getLocalTransactions(safeCustId);
    const newTx: FeedoCoinTransaction = {
      id: `tx_${Date.now()}`,
      wallet: wallet.id,
      transaction_type: 'REDEEMED_ORDER',
      coins: -coinsToRedeem,
      balance_before: before,
      balance_after: wallet.current_balance,
      order_id: orderId,
      description: `Redeemed on Order #${orderId} (₹${discount} discount)`,
      reference_id: `RED-${orderId}`,
      created_at: new Date().toISOString()
    };
    txs.unshift(newTx);
    saveLocalTransactions(safeCustId, txs);

    return {
      success: true,
      coins_redeemed: coinsToRedeem,
      rupee_discount: discount,
      message: `Redeemed ${coinsToRedeem} coins for ₹${discount} discount`
    };
  }

  async reverseCoins(
    orderId: string,
    reason: 'REFUND' | 'CANCELLATION' = 'CANCELLATION',
    adminUser: string = 'Feedo Support'
  ): Promise<{ success: boolean; message: string }> {
    try {
      const res = await fetch(`${API_BASE}/reverse/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: orderId, reason, admin_user: adminUser })
      });
      if (res.ok) {
        const data = await res.json();
        return { success: true, message: data.message };
      }
    } catch {}

    return { success: true, message: `Reversal processed for order #${orderId}` };
  }

  async adminCreditCoins(
    target: string,
    coins: number,
    reason: string,
    adminUser: string = 'Admin'
  ): Promise<{ success: boolean; message: string; wallet?: FeedoCoinWallet }> {
    try {
      const res = await fetch(`${API_BASE}/admin/credit/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id_or_phone: target,
          coins,
          reason,
          admin_user: adminUser
        })
      });
      if (res.ok) {
        const data = await res.json();
        return { success: true, message: data.message, wallet: data.wallet };
      }
    } catch {}

    // Fallback
    const wallet = getLocalWallet(target);
    const before = wallet.current_balance;
    wallet.current_balance += coins;
    wallet.total_bonus += coins;
    saveLocalWallet(wallet);

    const txs = getLocalTransactions(target);
    txs.unshift({
      id: `tx_admin_${Date.now()}`,
      wallet: wallet.id,
      transaction_type: 'ADMIN_BONUS',
      coins,
      balance_before: before,
      balance_after: wallet.current_balance,
      admin_user: adminUser,
      description: `Admin credit by ${adminUser}: ${reason}`,
      reference_id: `ADM-${Date.now()}`,
      created_at: new Date().toISOString()
    });
    saveLocalTransactions(target, txs);

    return {
      success: true,
      message: `Successfully credited ${coins} coins!`,
      wallet
    };
  }

  async adminGetWallets(search: string = ''): Promise<FeedoCoinWallet[]> {
    try {
      const res = await fetch(`${API_BASE}/admin/wallets/?search=${encodeURIComponent(search)}`);
      if (res.ok) {
        const data = await res.json();
        return data.wallets;
      }
    } catch {}

    const wallet = getLocalWallet('cust_default');
    return [wallet];
  }

  async adminGetTransactions(search: string = '', type: string = ''): Promise<FeedoCoinTransaction[]> {
    try {
      const res = await fetch(`${API_BASE}/admin/transactions/?search=${encodeURIComponent(search)}&type=${encodeURIComponent(type)}`);
      if (res.ok) {
        const data = await res.json();
        return data.transactions;
      }
    } catch {}

    return getLocalTransactions('cust_default');
  }

  async adminGetConfig(): Promise<FeedoCoinConfig> {
    try {
      const res = await fetch(`${API_BASE}/admin/config/`);
      if (res.ok) {
        return await res.json();
      }
    } catch {}

    return getLocalConfig();
  }

  async adminUpdateConfig(updates: Partial<FeedoCoinConfig>): Promise<FeedoCoinConfig> {
    try {
      const res = await fetch(`${API_BASE}/admin/config/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      if (res.ok) {
        const data = await res.json();
        saveLocalConfig(data);
        return data;
      }
    } catch {}

    const curr = getLocalConfig();
    const updated = { ...curr, ...updates };
    saveLocalConfig(updated);
    return updated;
  }
}

export const coinService = new CoinService();

