import { BadRequestException, Injectable, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { AuditService } from '../audit/audit.service';
import { sharedUsers, saveLocalDb } from '../admin/shared-platform-store';

const COINS_FILE = path.resolve(process.cwd(), 'apps/api/data/coins.json');

const COIN_EXPIRY_DAYS = 15;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class CoinsService implements OnModuleInit, OnModuleDestroy {
  private expiryTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
    private readonly auditService: AuditService,
  ) {}

  onModuleInit() {
    setTimeout(() => {
      this.expireStaleBatches().catch(() => {});
    }, 8000);
    // Re-check every 6 hours so expired batches are cleaned up automatically
    this.expiryTimer = setInterval(() => {
      this.expireStaleBatches().catch(() => {});
    }, 6 * 60 * 60 * 1000);
  }

  onModuleDestroy() {
    if (this.expiryTimer) {
      clearInterval(this.expiryTimer);
      this.expiryTimer = null;
    }
  }

  private computeVaryingOrderCoins(configuredMax: number): number {
    const maxCap = Math.min(50, Math.max(5, Math.round(Number(configuredMax) || 50)));
    const minCoins = Math.min(5, maxCap);
    return Math.floor(Math.random() * (maxCap - minCoins + 1)) + minCoins;
  }

  private compute15DayExpiry(fromDate: Date = new Date()): Date {
    return new Date(fromDate.getTime() + COIN_EXPIRY_DAYS * MS_PER_DAY);
  }

  private enrichTransactionsWithExpiry(transactions: any[]) {
    const now = Date.now();
    return (transactions || []).map((t) => {
      if (Number(t.amount || 0) <= 0) {
        return { ...t, expiresAt: null, daysRemaining: null, isExpired: false, expiryLabel: null };
      }
      if (!t.expiresAt) {
        // Existing coins without stored expiresAt: display expiry as 15 days
        return {
          ...t,
          expiresAt: new Date(now + COIN_EXPIRY_DAYS * MS_PER_DAY).toISOString(),
          daysRemaining: COIN_EXPIRY_DAYS,
          isExpired: false,
          expiryLabel: `${COIN_EXPIRY_DAYS} days`,
        };
      }
      const expMs = new Date(t.expiresAt).getTime();
      const diffMs = expMs - now;
      const isExpired = diffMs <= 0;
      const daysRemaining = isExpired ? 0 : Math.max(1, Math.ceil(diffMs / MS_PER_DAY));
      return {
        ...t,
        expiresAt: new Date(expMs).toISOString(),
        daysRemaining,
        isExpired,
        expiryLabel: isExpired ? 'Expired' : `${daysRemaining} day${daysRemaining === 1 ? '' : 's'}`,
      };
    });
  }

  private loadOfflineCoins(): { transactions: any[] } {
    try {
      if (fs.existsSync(COINS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(COINS_FILE, 'utf-8'));
        return { transactions: Array.isArray(parsed?.transactions) ? parsed.transactions : [] };
      }
    } catch {}
    return { transactions: [] };
  }

  private saveOfflineCoins(data: { transactions: any[] }) {
    try {
      const dir = path.dirname(COINS_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(COINS_FILE, JSON.stringify(data, null, 2), 'utf-8');
    } catch {}
  }

  async getWallet(userId: string) {
    const cfg = await this.settingsService.getConfig();
    if (!this.prisma.isDbAvailable) {
      const user = sharedUsers.find((u: any) => u.id === userId) || {
        id: userId,
        fullName: 'Feedo Customer',
        email: '',
        phone: '',
        coinsBalance: 0,
        totalCoinsEarned: 0,
        totalCoinsRedeemed: 0,
      };
      const coinsBalance = Number((user as any).coinsBalance || 0);
      const totalCoinsEarned = Number((user as any).totalCoinsEarned || 0);
      const totalCoinsRedeemed = Number((user as any).totalCoinsRedeemed || 0);
      const coinsPerRupee = Number(cfg.coinsPerRupee || 100);
      const minRedeemCoins = Number(cfg.minRedeemCoins || 5000);
      const canRedeem = coinsBalance >= minRedeemCoins;
      const coinsNeeded = canRedeem ? 0 : minRedeemCoins - coinsBalance;
      const minRedeemRupees = Math.floor(minRedeemCoins / coinsPerRupee);
      const transactions = this.enrichTransactionsWithExpiry(
        this.loadOfflineCoins()
          .transactions.filter((t) => t.userId === userId)
          .slice(0, 50),
      );
      return {
        userId: user.id,
        coinsBalance,
        totalCoinsEarned,
        totalCoinsRedeemed,
        coinsPerRupee,
        coinsPerOrder: Number(cfg.coinsPerOrder || 50),
        minRedeemCoins,
        minRedeemRupees,
        rupeeValue: Number((coinsBalance / coinsPerRupee).toFixed(2)),
        canRedeem,
        coinsNeededForRedemption: coinsNeeded,
        statusMessage: canRedeem
          ? `Congratulations! You can now redeem ₹${minRedeemRupees}.`
          : `Collect ${coinsNeeded.toLocaleString('en-IN')} more coins to unlock redemption.`,
        transactions,
      };
    }
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        coinsBalance: true,
        totalCoinsEarned: true,
        totalCoinsRedeemed: true,
      },
    });
    if (!user) throw new NotFoundException('User not found');

    const transactions = await this.prisma.coinTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const coinsPerRupee = Number(cfg.coinsPerRupee || 100);
    const minRedeemCoins = Number(cfg.minRedeemCoins || 5000);
    const canRedeem = user.coinsBalance >= minRedeemCoins;
    const coinsNeeded = canRedeem ? 0 : minRedeemCoins - user.coinsBalance;
    const minRedeemRupees = Math.floor(minRedeemCoins / coinsPerRupee);

    const { dailyBreakdown, nextExpiring } = await this.buildDailyBreakdown(userId, coinsPerRupee);

    return {
      userId: user.id,
      coinsBalance: user.coinsBalance,
      totalCoinsEarned: user.totalCoinsEarned,
      totalCoinsRedeemed: user.totalCoinsRedeemed,
      coinsPerRupee,
      coinsPerOrder: Number(cfg.coinsPerOrder || 50),
      minRedeemCoins,
      minRedeemRupees,
      rupeeValue: Number((user.coinsBalance / coinsPerRupee).toFixed(2)),
      canRedeem,
      coinsNeededForRedemption: coinsNeeded,
      statusMessage: canRedeem
        ? `Congratulations! You can now redeem ₹${minRedeemRupees}.`
        : `Collect ${coinsNeeded.toLocaleString('en-IN')} more coins to unlock redemption.`,
      dailyBreakdown,
      nextExpiring,
      transactions: this.enrichTransactionsWithExpiry(transactions),
    };
  }

  async creditOrderCoins(userId: string, orderId: string): Promise<{ credited: boolean; coins: number }> {
    const cfg = await this.settingsService.getConfig();
    const maxAllowed = Number(cfg.coinsPerOrder || 50);
    if (maxAllowed <= 0) return { credited: false, coins: 0 };
    const coinsToCredit = this.computeVaryingOrderCoins(maxAllowed);
    const expiresAt = this.compute15DayExpiry(new Date());

    if (!this.prisma.isDbAvailable) {
      const store = this.loadOfflineCoins();
      const existing = store.transactions.find((t) => t.orderId === orderId && t.type === 'EARN');
      if (existing) return { credited: false, coins: 0 };
      const rupeeValuePaise = Math.round((coinsToCredit / Number(cfg.coinsPerRupee || 100)) * 100);
      const tx = {
        id: `ctx-${Date.now()}`,
        userId,
        orderId,
        type: 'EARN',
        amount: coinsToCredit,
        rupeeValuePaise,
        reason: `Completed order reward (+${coinsToCredit} Feedo Coins)`,
        expiresAt: expiresAt.toISOString(),
        createdAt: new Date().toISOString(),
      };
      store.transactions.unshift(tx);
      this.saveOfflineCoins(store);
      const u = sharedUsers.find((usr: any) => usr.id === userId) as any;
      if (u) {
        u.coinsBalance = Number(u.coinsBalance || 0) + coinsToCredit;
        u.totalCoinsEarned = Number(u.totalCoinsEarned || 0) + coinsToCredit;
        saveLocalDb();
      }
      return { credited: true, coins: coinsToCredit };
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.coinTransaction.findUnique({
        where: { orderId_type: { orderId, type: 'EARN' } },
      });
      if (existing) {
        return { credited: false, coins: 0 };
      }

      const rupeeValuePaise = Math.round((coinsToCredit / Number(cfg.coinsPerRupee || 100)) * 100);
      const batch = await tx.coinBatch.create({
        data: {
          userId,
          orderId,
          earnedAmount: coinsToCredit,
          remaining: coinsToCredit,
          earnedDate: new Date(),
          expiresAt,
        },
      });

      await tx.coinTransaction.create({
        data: {
          userId,
          orderId,
          batchId: batch.id,
          type: 'EARN',
          amount: coinsToCredit,
          rupeeValuePaise,
          reason: `Completed order reward (+${coinsToCredit} Feedo Coins)`,
          expiresAt,
        },
      });

      await tx.user.update({
        where: { id: userId },
        data: {
          coinsBalance: { increment: coinsToCredit },
          totalCoinsEarned: { increment: coinsToCredit },
        },
      });

      await tx.order.update({
        where: { id: orderId },
        data: { coinsEarned: coinsToCredit },
      });

      return { credited: true, coins: coinsToCredit };
    });
  }

  /**
   * Idempotently credit FEEDO Coins for a validated referral reward.
   * Uses a deterministic `referralKey` (with type `'EARN'`) so duplicate claims are impossible.
   */
  async creditReferralCoins(
    userId: string,
    referralKey: string,
    coinsToCredit: number,
    reason: string,
  ): Promise<{ credited: boolean; coins: number }> {
    const amount = Math.trunc(Number(coinsToCredit));
    if (!userId || !referralKey || amount <= 0) {
      return { credited: false, coins: 0 };
    }

    const cfg = await this.settingsService.getConfig();
    const coinsPerRupee = Number(cfg.coinsPerRupee || 100);
    const rupeeValuePaise = Math.round((amount / coinsPerRupee) * 100);

    if (!this.prisma.isDbAvailable) {
      const store = this.loadOfflineCoins();
      const existing = store.transactions.find(
        (t) => t.orderId === referralKey && t.type === 'EARN',
      );
      if (existing) {
        return { credited: false, coins: 0 };
      }

      const tx = {
        id: `ctx-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        userId,
        orderId: referralKey,
        type: 'EARN',
        amount,
        rupeeValuePaise,
        reason,
        createdAt: new Date().toISOString(),
      };
      store.transactions.unshift(tx);
      this.saveOfflineCoins(store);

      const u = sharedUsers.find((usr: any) => usr.id === userId) as any;
      if (u) {
        u.coinsBalance = Number(u.coinsBalance || 0) + amount;
        u.totalCoinsEarned = Number(u.totalCoinsEarned || 0) + amount;
        saveLocalDb();
      }
      return { credited: true, coins: amount };
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.coinTransaction.findUnique({
        where: { orderId_type: { orderId: referralKey, type: 'EARN' } },
      });
      if (existing) {
        return { credited: false, coins: 0 };
      }

      const targetUser = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      if (!targetUser) {
        return { credited: false, coins: 0 };
      }

      await tx.coinTransaction.create({
        data: {
          userId,
          orderId: referralKey,
          type: 'EARN',
          amount,
          rupeeValuePaise,
          reason,
        },
      });

      await tx.user.update({
        where: { id: userId },
        data: {
          coinsBalance: { increment: amount },
          totalCoinsEarned: { increment: amount },
        },
      });

      return { credited: true, coins: amount };
    });
  }

  async redeemCoinsInTransaction(tx: any, userId: string, orderId: string, requestedCoins: number) {
    if (!requestedCoins || requestedCoins <= 0) {
      return { coinsRedeemed: 0, coinDiscountPaise: 0 };
    }
    const cfg = await this.settingsService.getConfig();
    const minRedeemCoins = Number(cfg.minRedeemCoins || 5000);
    const coinsPerRupee = Number(cfg.coinsPerRupee || 100);

    if (requestedCoins < minRedeemCoins) {
      throw new BadRequestException(`Minimum ${minRedeemCoins} Feedo Coins required to redeem.`);
    }

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { coinsBalance: true },
    });
    if (!user || user.coinsBalance < requestedCoins) {
      throw new BadRequestException('Insufficient Feedo Coins balance.');
    }

    const rupeeDiscount = Math.floor(requestedCoins / coinsPerRupee);
    const coinDiscountPaise = rupeeDiscount * 100;

    // FIFO deduction from active CoinBatch records
    const now = new Date();
    const activeBatches = await tx.coinBatch.findMany({
      where: { userId, remaining: { gt: 0 }, expiresAt: { gt: now } },
      orderBy: [{ earnedDate: 'asc' }, { createdAt: 'asc' }],
    });
    let toDeduct = requestedCoins;
    for (const batch of activeBatches) {
      if (toDeduct <= 0) break;
      const take = Math.min(batch.remaining, toDeduct);
      await tx.coinBatch.updateMany({
        where: { id: batch.id, remaining: { gte: take } },
        data: { remaining: { decrement: take } },
      });
      toDeduct -= take;
    }

    await tx.user.update({
      where: { id: userId },
      data: {
        coinsBalance: { decrement: requestedCoins },
        totalCoinsRedeemed: { increment: requestedCoins },
      },
    });

    await tx.coinTransaction.create({
      data: {
        userId,
        orderId,
        type: 'REDEEM',
        amount: -requestedCoins,
        rupeeValuePaise: coinDiscountPaise,
        reason: `Redeemed ${requestedCoins} coins for ₹${rupeeDiscount} order discount`,
      },
    });

    return { coinsRedeemed: requestedCoins, coinDiscountPaise };
  }

  async adminListCustomers(search?: string) {
    if (!this.prisma.isDbAvailable) {
      const q = (search || '').trim().toLowerCase();
      const customers = sharedUsers
        .filter((u: any) => (u.role || 'CUSTOMER') === 'CUSTOMER')
        .filter(
          (u: any) =>
            !q ||
            (u.fullName || '').toLowerCase().includes(q) ||
            (u.email || '').toLowerCase().includes(q) ||
            (u.phone || '').toLowerCase().includes(q),
        )
        .slice(0, 100)
        .map((u: any) => ({
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          phone: u.phone,
          coinsBalance: Number(u.coinsBalance || 0),
          totalCoinsEarned: Number(u.totalCoinsEarned || 0),
          totalCoinsRedeemed: Number(u.totalCoinsRedeemed || 0),
          createdAt: u.createdAt,
        }));
      const transactions = this.loadOfflineCoins().transactions.slice(0, 100);
      return { customers, transactions };
    }
    const where: any = { role: 'CUSTOMER' };
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
      ];
    }
    const customers = await this.prisma.user.findMany({
      where,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        coinsBalance: true,
        totalCoinsEarned: true,
        totalCoinsRedeemed: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    const transactions = await this.prisma.coinTransaction.findMany({
      include: {
        user: { select: { fullName: true, email: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { customers, transactions };
  }

  async adminAdjustCoins(adminId: string, userId: string, amount: number, reason: string, expiryDays: number = COIN_EXPIRY_DAYS) {
    const numAmount = Math.trunc(Number(amount));
    if (!numAmount || Number.isNaN(numAmount)) {
      throw new BadRequestException('Coin adjustment amount must be a non-zero integer.');
    }
    if (!reason || !reason.trim()) {
      throw new BadRequestException('Reason is required for manual coin adjustment.');
    }

    const cfg = await this.settingsService.getConfig();
    const coinsPerRupee = Number(cfg.coinsPerRupee || 100);

    if (!this.prisma.isDbAvailable) {
      const u = sharedUsers.find((usr: any) => usr.id === userId) as any;
      if (!u) throw new NotFoundException('Customer not found');
      const curBalance = Number(u.coinsBalance || 0);
      if (numAmount < 0 && curBalance + numAmount < 0) {
        throw new BadRequestException('Adjustment would result in negative coin balance.');
      }
      u.coinsBalance = curBalance + numAmount;
      if (numAmount > 0) {
        u.totalCoinsEarned = Number(u.totalCoinsEarned || 0) + numAmount;
      } else {
        u.totalCoinsRedeemed = Number(u.totalCoinsRedeemed || 0) + Math.abs(numAmount);
      }
      saveLocalDb();
      const store = this.loadOfflineCoins();
      const txRecord = {
        id: `ctx-${Date.now()}`,
        userId,
        type: numAmount > 0 ? 'ADMIN_ADD' : 'ADMIN_DEDUCT',
        amount: numAmount,
        rupeeValuePaise: Math.round((Math.abs(numAmount) / coinsPerRupee) * 100),
        reason: reason.trim(),
        adminId,
        user: { fullName: u.fullName, email: u.email, phone: u.phone },
        createdAt: new Date().toISOString(),
      };
      store.transactions.unshift(txRecord);
      this.saveOfflineCoins(store);
      await this.auditService.log({
        actorId: adminId,
        action: numAmount > 0 ? 'ADMIN_COINS_ADDED' : 'ADMIN_COINS_DEDUCTED',
        targetType: 'USER',
        targetId: userId,
        details: { amount: numAmount, reason: reason.trim(), newBalance: u.coinsBalance },
      });
      return {
        user: {
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          coinsBalance: u.coinsBalance,
          totalCoinsEarned: u.totalCoinsEarned || 0,
          totalCoinsRedeemed: u.totalCoinsRedeemed || 0,
        },
        transaction: txRecord,
      };
    }

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) throw new NotFoundException('Customer not found');
      if (numAmount < 0 && user.coinsBalance + numAmount < 0) {
        throw new BadRequestException('Adjustment would result in negative coin balance.');
      }

      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          coinsBalance: { increment: numAmount },
          ...(numAmount > 0 ? { totalCoinsEarned: { increment: numAmount } } : { totalCoinsRedeemed: { increment: Math.abs(numAmount) } }),
        },
        select: { id: true, fullName: true, email: true, coinsBalance: true, totalCoinsEarned: true, totalCoinsRedeemed: true },
      });

      const safeExpiryDays = Math.max(1, Math.min(365, Math.round(Number(expiryDays) || COIN_EXPIRY_DAYS)));
      const expiresAt = numAmount > 0 ? new Date(Date.now() + safeExpiryDays * MS_PER_DAY) : null;
      let createdBatchId: string | null = null;
      if (numAmount > 0 && expiresAt) {
        const batch = await tx.coinBatch.create({
          data: {
            userId,
            earnedAmount: numAmount,
            remaining: numAmount,
            earnedDate: new Date(),
            expiresAt,
          },
        });
        createdBatchId = batch.id;
      } else if (numAmount < 0) {
        const activeBatches = await tx.coinBatch.findMany({
          where: { userId, remaining: { gt: 0 }, expiresAt: { gt: new Date() } },
          orderBy: [{ earnedDate: 'asc' }, { createdAt: 'asc' }],
        });
        let rem = Math.abs(numAmount);
        for (const b of activeBatches) {
          if (rem <= 0) break;
          const take = Math.min(b.remaining, rem);
          await tx.coinBatch.updateMany({
            where: { id: b.id, remaining: { gte: take } },
            data: { remaining: { decrement: take } },
          });
          rem -= take;
        }
      }

      const txRecord = await tx.coinTransaction.create({
        data: {
          userId,
          batchId: createdBatchId,
          type: numAmount > 0 ? 'ADMIN_ADD' : 'ADMIN_DEDUCT',
          amount: numAmount,
          rupeeValuePaise: Math.round((Math.abs(numAmount) / coinsPerRupee) * 100),
          reason: reason.trim(),
          adminId,
          expiresAt,
        },
      });

      await this.auditService.log({
        actorId: adminId,
        action: numAmount > 0 ? 'ADMIN_COINS_ADDED' : 'ADMIN_COINS_DEDUCTED',
        targetType: 'USER',
        targetId: userId,
        details: { amount: numAmount, reason: reason.trim(), newBalance: updatedUser.coinsBalance },
      });

      return { user: updatedUser, transaction: txRecord };
    });
  }

  private async buildDailyBreakdown(userId: string, coinsPerRupee: number) {
    if (!this.prisma.isDbAvailable) return { dailyBreakdown: [], nextExpiring: null };
    const now = new Date();
    try {
      const activeBatches = await this.prisma.coinBatch.findMany({
        where: { userId, remaining: { gt: 0 }, expiresAt: { gt: now } },
        orderBy: [{ earnedDate: 'asc' }, { createdAt: 'asc' }],
      });
      const dailyMap = new Map<
        string,
        { date: string; earnedTotal: number; remaining: number; valueInr: number; expiresAt: string; daysLeft: number }
      >();
      for (const batch of activeBatches) {
        const dateKey = batch.earnedDate.toISOString().split('T')[0];
        const daysLeft = Math.max(1, Math.ceil((batch.expiresAt.getTime() - now.getTime()) / MS_PER_DAY));
        if (!dailyMap.has(dateKey)) {
          dailyMap.set(dateKey, {
            date: dateKey,
            earnedTotal: batch.earnedAmount,
            remaining: batch.remaining,
            valueInr: Number((batch.remaining / coinsPerRupee).toFixed(2)),
            expiresAt: batch.expiresAt.toISOString(),
            daysLeft,
          });
        } else {
          const entry = dailyMap.get(dateKey)!;
          entry.earnedTotal += batch.earnedAmount;
          entry.remaining += batch.remaining;
          entry.valueInr = Number((entry.remaining / coinsPerRupee).toFixed(2));
        }
      }
      const orderedDays = Array.from(dailyMap.values());
      return {
        dailyBreakdown: orderedDays.slice().reverse(),
        nextExpiring: orderedDays.length > 0 ? orderedDays[0] : null,
      };
    } catch {
      return { dailyBreakdown: [], nextExpiring: null };
    }
  }

  async previewRedemption(userId: string, orderSubtotalInr: number, requestedCoins?: number) {
    const cfg = await this.settingsService.getConfig();
    const coinsPerRupee = Number(cfg.coinsPerRupee || 100);
    if (!this.prisma.isDbAvailable) {
      return { available: 0, maxUsable: 0, willUse: 0, discountInr: 0, fifoBreakdown: [] };
    }
    const now = new Date();
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { coinsBalance: true } });
    const available = Number(user?.coinsBalance || 0);
    const maxForSubtotal = Math.floor(Math.max(0, orderSubtotalInr) * coinsPerRupee);
    const maxUsable = Math.max(0, Math.min(available, maxForSubtotal));
    const willUse =
      requestedCoins === undefined ? maxUsable : Math.min(maxUsable, Math.max(0, Math.floor(requestedCoins)));

    const activeBatches = await this.prisma.coinBatch.findMany({
      where: { userId, remaining: { gt: 0 }, expiresAt: { gt: now } },
      orderBy: [{ earnedDate: 'asc' }, { createdAt: 'asc' }],
    });
    let rem = willUse;
    const fifoBreakdown: { date: string; used: number; expiresAt: string }[] = [];
    for (const batch of activeBatches) {
      if (rem <= 0) break;
      const take = Math.min(batch.remaining, rem);
      fifoBreakdown.push({
        date: batch.earnedDate.toISOString().split('T')[0],
        used: take,
        expiresAt: batch.expiresAt.toISOString(),
      });
      rem -= take;
    }

    return {
      available,
      maxUsable,
      willUse,
      discountInr: Number((willUse / coinsPerRupee).toFixed(2)),
      remainingAfterOrder: available - willUse,
      fifoBreakdown,
    };
  }

  async adminGetUserBatches(userId: string) {
    if (!this.prisma.isDbAvailable) return [];
    return this.prisma.coinBatch.findMany({
      where: { userId },
      orderBy: [{ earnedDate: 'desc' }, { createdAt: 'desc' }],
      take: 50,
    });
  }

  async adminUpdateBatch(
    adminId: string,
    batchId: string,
    body: { remaining?: number; expiryDays?: number; expireNow?: boolean },
  ) {
    if (!this.prisma.isDbAvailable) {
      throw new BadRequestException('Database not available');
    }
    return this.prisma.$transaction(async (tx) => {
      const batch = await tx.coinBatch.findUnique({ where: { id: batchId } });
      if (!batch) throw new NotFoundException('Coin batch not found');

      const nextRemaining = body.expireNow
        ? 0
        : body.remaining !== undefined
          ? Math.max(0, Math.round(Number(body.remaining)))
          : batch.remaining;
      const diff = nextRemaining - batch.remaining;

      const nextExpiresAt = body.expireNow
        ? new Date()
        : body.expiryDays !== undefined
          ? new Date(Date.now() + Math.max(1, Math.min(365, Math.round(Number(body.expiryDays)))) * MS_PER_DAY)
          : batch.expiresAt;

      const updated = await tx.coinBatch.update({
        where: { id: batchId },
        data: { remaining: nextRemaining, expiresAt: nextExpiresAt },
      });

      if (diff !== 0) {
        await tx.user.update({
          where: { id: batch.userId },
          data: { coinsBalance: { increment: diff } },
        });
        await tx.coinTransaction.create({
          data: {
            userId: batch.userId,
            batchId: batch.id,
            type: body.expireNow ? 'EXPIRE' : diff > 0 ? 'ADMIN_ADD' : 'ADMIN_DEDUCT',
            amount: diff,
            rupeeValuePaise: 0,
            reason: body.expireNow
              ? `Admin expired batch (${batch.earnedDate.toISOString().split('T')[0]})`
              : `Admin updated batch remaining coins (${diff > 0 ? '+' : ''}${diff})`,
            adminId,
          },
        });
      }

      await this.auditService.log({
        actorId: adminId,
        action: 'ADMIN_COIN_BATCH_UPDATED',
        targetType: 'USER',
        targetId: batch.userId,
        details: { batchId, nextRemaining, nextExpiresAt },
      });

      return updated;
    });
  }

  async expireStaleBatches(adminId?: string) {
    if (!this.prisma.isDbAvailable) return { expiredCount: 0 };
    const now = new Date();
    const expiredBatches = await this.prisma.coinBatch.findMany({
      where: { remaining: { gt: 0 }, expiresAt: { lte: now } },
    });
    for (const batch of expiredBatches) {
      await this.prisma.$transaction(async (tx) => {
        const updated = await tx.coinBatch.updateMany({
          where: { id: batch.id, remaining: { gt: 0 } },
          data: { remaining: 0 },
        });
        if (updated.count > 0) {
          await tx.coinTransaction.create({
            data: {
              userId: batch.userId,
              batchId: batch.id,
              type: 'EXPIRE',
              amount: -batch.remaining,
              rupeeValuePaise: 0,
              reason: `Expired after 15 days (earned on ${batch.earnedDate.toISOString().split('T')[0]})`,
              adminId: adminId || null,
            },
          });
          await tx.user.updateMany({
            where: { id: batch.userId, coinsBalance: { gte: batch.remaining } },
            data: { coinsBalance: { decrement: batch.remaining } },
          });
        }
      });
    }
    return { expiredCount: expiredBatches.length };
  }
}
