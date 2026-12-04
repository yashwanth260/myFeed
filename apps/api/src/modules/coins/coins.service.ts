import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class CoinsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
    private readonly auditService: AuditService,
  ) {}

  async getWallet(userId: string) {
    const cfg = await this.settingsService.getConfig();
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
      transactions,
    };
  }

  async creditOrderCoins(userId: string, orderId: string): Promise<{ credited: boolean; coins: number }> {
    const cfg = await this.settingsService.getConfig();
    const coinsToCredit = Number(cfg.coinsPerOrder || 50);
    if (coinsToCredit <= 0) return { credited: false, coins: 0 };

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.coinTransaction.findUnique({
        where: { orderId_type: { orderId, type: 'EARN' } },
      });
      if (existing) {
        return { credited: false, coins: 0 };
      }

      const rupeeValuePaise = Math.round((coinsToCredit / Number(cfg.coinsPerRupee || 100)) * 100);
      await tx.coinTransaction.create({
        data: {
          userId,
          orderId,
          type: 'EARN',
          amount: coinsToCredit,
          rupeeValuePaise,
          reason: `Completed order reward (+${coinsToCredit} Feedo Coins)`,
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

  async adminAdjustCoins(adminId: string, userId: string, amount: number, reason: string) {
    const numAmount = Math.trunc(Number(amount));
    if (!numAmount || Number.isNaN(numAmount)) {
      throw new BadRequestException('Coin adjustment amount must be a non-zero integer.');
    }
    if (!reason || !reason.trim()) {
      throw new BadRequestException('Reason is required for manual coin adjustment.');
    }

    const cfg = await this.settingsService.getConfig();
    const coinsPerRupee = Number(cfg.coinsPerRupee || 100);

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

      const txRecord = await tx.coinTransaction.create({
        data: {
          userId,
          type: numAmount > 0 ? 'ADMIN_ADD' : 'ADMIN_DEDUCT',
          amount: numAmount,
          rupeeValuePaise: Math.round((Math.abs(numAmount) / coinsPerRupee) * 100),
          reason: reason.trim(),
          adminId,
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
}
