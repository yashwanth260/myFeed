import { Injectable, NotFoundException } from '@nestjs/common';
import { BusinessCategory } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { SearchRestaurantsDto } from './dto/search-restaurants.dto';
import { sharedRestaurants, SharedRestaurant } from './shared-restaurant-store';
import { upsertSharedUser, recordSharedActivity, saveLocalDb } from '../admin/shared-platform-store';

@Injectable()
export class RestaurantsService {
  private readonly findAllCache = new Map<string, { data: any; expiresAt: number }>();
  private readonly CACHE_TTL_MS = 30_000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
  ) { }

  private normalizeCategory(raw?: string): BusinessCategory {
    const val = String(raw || 'FOOD').trim().toUpperCase();
    if (val === 'GROCERY' || val === 'GROCERIES' || val === 'FEEDOMART') return BusinessCategory.GROCERIES;
    if (val === 'MEAT') return BusinessCategory.MEAT;
    if (val === 'SEAFOOD') return BusinessCategory.SEAFOOD;
    return BusinessCategory.FOOD;
  }

  async register(dto: any) {
    const name = dto.name || dto.restaurantName || 'My Restaurant';
    const baseSlug = name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'restaurant';
    const restId = dto.id || `res-${Date.now()}`;
    const slug = `${baseSlug}-${restId.slice(-6)}`;
    const ownerPhone = dto.ownerPhone || dto.phone || '+91 98765 43210';
    const ownerName = dto.ownerName || 'Partner Owner';
    const ownerEmail = dto.ownerEmail || '';
    const cuisines = Array.isArray(dto.cuisines) ? dto.cuisines : ['Biryani', 'Indian'];
    const businessCategory = this.normalizeCategory(dto.businessCategory || dto.category);
    const cfg = await this.settingsService.getConfig();
    const hideShopNameFromCustomer =
      businessCategory === BusinessCategory.GROCERIES || businessCategory === BusinessCategory.MEAT
        ? true
        : businessCategory === BusinessCategory.SEAFOOD
          ? Boolean(cfg.seafoodHideShopName)
          : false;
    const lat = Number(dto.latitude) || 12.9716;
    const lng = Number(dto.longitude) || 77.5946;
    const passwordHash = dto.password ? await bcrypt.hash(String(dto.password), 10) : 'OTP_MANAGED';

    if (this.prisma.isDbAvailable) {
      try {
        await this.prisma.restaurant.upsert({
          where: { id: restId },
          update: {
            name,
            description: dto.description || 'Freshly registered Feedo partner kitchen',
            address: dto.address || 'Bengaluru',
            city: dto.city || 'Bangalore',
            state: dto.state || 'Karnataka',
            postalCode: dto.pincode || '560001',
            latitude: lat,
            longitude: lng,
            cuisineTypes: cuisines,
            businessCategory,
            hideShopNameFromCustomer,
            fssaiLicenseNumber: dto.fssaiNumber || null,
            bankAccountNumber: dto.bankAccount || null,
            bankIfscCode: dto.ifscCode || null,
            bankName: dto.bankName || null,
            ownerName,
            ownerPhone,
            ownerEmail,
            panNumber: dto.panNumber || null,
            aadhaarNumber: dto.aadhaarNumber || null,
            gstNumber: dto.gstNumber || null,
            ...(dto.logoUrl ? { logoUrl: dto.logoUrl } : {}),
            ...(dto.coverUrl || dto.bannerUrl ? { bannerUrl: dto.coverUrl || dto.bannerUrl } : {}),
            ...(Array.isArray(dto.documents) ? { documents: dto.documents } : {}),
          },
          create: {
            id: restId,
            name,
            slug,
            description: dto.description || 'Freshly registered Feedo partner kitchen',
            ...(dto.logoUrl ? { logoUrl: dto.logoUrl } : {}),
            ...(dto.coverUrl || dto.bannerUrl ? { bannerUrl: dto.coverUrl || dto.bannerUrl } : {}),
            address: dto.address || 'Bengaluru',
            city: dto.city || 'Bangalore',
            state: dto.state || 'Karnataka',
            postalCode: dto.pincode || '560001',
            latitude: lat,
            longitude: lng,
            cuisineTypes: cuisines,
            businessCategory,
            hideShopNameFromCustomer,
            isApproved: false,
            isActive: true,
            isOpen: true,
            minOrderAmountPaise: businessCategory === BusinessCategory.FOOD ? 10000 : 0,
            fssaiLicenseNumber: dto.fssaiNumber || null,
            bankAccountNumber: dto.bankAccount || null,
            bankIfscCode: dto.ifscCode || null,
            bankName: dto.bankName || null,
            ownerName,
            ownerPhone,
            ownerEmail,
            panNumber: dto.panNumber || null,
            aadhaarNumber: dto.aadhaarNumber || null,
            gstNumber: dto.gstNumber || null,
            documents: Array.isArray(dto.documents) ? dto.documents : [],
          },
        });

        await this.prisma.user.upsert({
          where: { phone: ownerPhone },
          update: {
            fullName: ownerName,
            email: ownerEmail,
            ...(dto.password ? { passwordHash } : {}),
          },
          create: {
            fullName: ownerName,
            phone: ownerPhone,
            email: ownerEmail,
            passwordHash,
            role: 'RESTAURANT_OWNER',
          },
        });
      } catch (err) {
        console.warn('[RestaurantsService] PostgreSQL upsert warning:', err);
      }
    }

    const existingIdx = sharedRestaurants.findIndex((r) => r.id === restId);
    const newRestaurant: any = {
      id: restId,
      name,
      slug,
      description: dto.description || 'Freshly registered Feedo partner kitchen',
      restaurantType: dto.restaurantType || 'Restaurant',
      address: dto.address || 'Bengaluru',
      city: dto.city || 'Bangalore',
      state: dto.state || '',
      pincode: dto.pincode || '',
      landmark: dto.landmark || '',
      phone: ownerPhone,
      ownerName,
      ownerPhone,
      ownerEmail,
      altPhone: dto.altPhone || '',
      fssaiNumber: dto.fssaiNumber || '',
      panNumber: dto.panNumber || '',
      aadhaarNumber: dto.aadhaarNumber || '',
      gstNumber: dto.gstNumber || '',
      bankAccount: dto.bankAccount || '',
      bankName: dto.bankName || '',
      ifscCode: dto.ifscCode || '',
      documents: Array.isArray(dto.documents) ? dto.documents : [],
      lastLoginAt: new Date(),
      rating: 5.0,
      ratingCount: 1,
      isApproved: false, // Pending Admin Approval!
      isActive: true,
      isOpen: true,
      minOrderAmountPaise: 15000,
      baseDeliveryFeePaise: 3500,
      estimatedPrepTimeMinutes: 20,
      cuisineTypes: cuisines,
      businessCategory,
      hideShopNameFromCustomer,
      createdAt: new Date(),
      _count: { menuItems: 0, orders: 0 },
    };

    if (existingIdx >= 0) {
      sharedRestaurants[existingIdx] = { ...sharedRestaurants[existingIdx], ...newRestaurant };
    } else {
      sharedRestaurants.unshift(newRestaurant);
    }

    const user = upsertSharedUser({
      fullName: ownerName,
      email: ownerEmail,
      phone: ownerPhone,
      role: 'RESTAURANT',
      loginMethod: 'REGISTRATION',
    });

    recordSharedActivity({
      actorId: user.id,
      actorName: `${ownerName} (${name})`,
      actorRole: 'RESTAURANT',
      action: 'RESTAURANT_REGISTERED',
      targetType: 'RESTAURANT',
      targetId: newRestaurant.id,
      details: { name, city: newRestaurant.city, fssaiNumber: newRestaurant.fssaiNumber },
    });

    return newRestaurant;
  }

  async saveDocuments(restaurantId: string, documents: any[], restaurantName?: string) {
    if (this.prisma.isDbAvailable) {
      try {
        const existing = await this.prisma.restaurant.findFirst({
          where: { OR: [{ id: restaurantId }, { slug: restaurantId }] },
        });
        if (existing) {
          await this.prisma.restaurant.update({
            where: { id: existing.id },
            data: { documents: documents as any },
          });
        } else {
          await this.prisma.restaurant.create({
            data: {
              id: restaurantId,
              slug: restaurantId,
              name: restaurantName || 'Partner Kitchen',
              address: 'Bengaluru',
              city: 'Bengaluru',
              state: 'Karnataka',
              postalCode: '560001',
              latitude: 12.9716,
              longitude: 77.5946,
              isApproved: false,
              isActive: true,
              isOpen: true,
              documents: documents as any,
            },
          });
        }
      } catch (err) {
        console.warn('[RestaurantsService] PostgreSQL saveDocuments warning:', err);
      }
    }

    let match = sharedRestaurants.find((r) => r.id === restaurantId);
    if (!match && restaurantName) {
      match = sharedRestaurants.find((r) => r.name.toLowerCase() === restaurantName.toLowerCase());
    }
    if (match) {
      match.documents = documents;
      saveLocalDb();
    }

    recordSharedActivity({
      actorId: restaurantId,
      actorName: match?.name || restaurantName || restaurantId,
      actorRole: 'RESTAURANT',
      action: 'RESTAURANT_DOCUMENTS_SUBMITTED',
      targetType: 'RESTAURANT',
      targetId: restaurantId,
      details: { documentCount: documents.length, docs: documents.map((d) => `${d.name} (${d.status})`) },
    });

    return { success: true, restaurantId, documents };
  }

  async recordLoginEvent(dto: any) {
    const user = upsertSharedUser({
      id: dto.userId,
      fullName: dto.ownerName || dto.restaurantName || 'Restaurant Partner',
      email: dto.email,
      phone: dto.phone,
      role: 'RESTAURANT',
      loginMethod: dto.loginMethod || 'OTP',
    });

    const match = sharedRestaurants.find(
      (r) => (dto.restaurantId && r.id === dto.restaurantId) || (dto.phone && r.phone === dto.phone),
    );
    if (match) {
      match.lastLoginAt = new Date();
    }

    recordSharedActivity({
      actorId: user.id,
      actorName: user.fullName,
      actorRole: 'RESTAURANT',
      action: 'RESTAURANT_LOGIN',
      targetType: 'RESTAURANT',
      targetId: match?.id || user.id,
      details: { phone: dto.phone, loginMethod: dto.loginMethod || 'OTP' },
    });

    return { success: true, user };
  }

  async findAll(dto: SearchRestaurantsDto & { businessCategory?: string; category?: string; lat?: number; lng?: number; customerView?: boolean }) {
    const rawLat = dto.lat ?? dto.latitude;
    const rawLng = dto.lng ?? dto.longitude;
    const cacheKey = JSON.stringify({
      bc: dto.businessCategory || dto.category || '',
      city: dto.city || '',
      q: dto.query || '',
      p: dto.page || 1,
      l: dto.limit || 200,
      lat: rawLat !== undefined ? Number(rawLat).toFixed(2) : '',
      lng: rawLng !== undefined ? Number(rawLng).toFixed(2) : '',
      cv: Boolean(dto.customerView),
    });
    const now = Date.now();
    const cached = this.findAllCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.data;
    }

    try {
      const whereClause: any = {
        isActive: true,
        isApproved: true,
      };
      if (dto.businessCategory || dto.category) {
        whereClause.businessCategory = this.normalizeCategory(dto.businessCategory || dto.category);
      }

      if (dto.city) {
        whereClause.city = { contains: dto.city, mode: 'insensitive' };
      }

      if (dto.query) {
        whereClause.OR = [
          { name: { contains: dto.query, mode: 'insensitive' } },
          { description: { contains: dto.query, mode: 'insensitive' } },
        ];
      }

      const page = Math.max(1, Number(dto.page) || 1);
      const limit = Math.min(500, Math.max(1, Number(dto.limit) || 200));

      const restaurants = await this.prisma.restaurant.findMany({
        where: whereClause,
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          logoUrl: true,
          bannerUrl: true,
          address: true,
          city: true,
          latitude: true,
          longitude: true,
          cuisineTypes: true,
          businessCategory: true,
          hideShopNameFromCustomer: true,
          isOpen: true,
          minOrderAmountPaise: true,
          baseDeliveryFeePaise: true,
          estimatedPrepTimeMinutes: true,
          rating: true,
          ratingCount: true,
          menuItems: {
            where: { isAvailable: true },
            orderBy: { displayOrder: 'asc' },
            select: {
              id: true,
              name: true,
              description: true,
              pricePaise: true,
              imageUrl: true,
              dietaryType: true,
              isAvailable: true,
              isRecommended: true,
              category: { select: { name: true } },
            },
          },
        },
        orderBy: [{ rating: 'desc' }, { ratingCount: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      });

      if (this.prisma.isDbAvailable) {
        const cfg = await this.settingsService.getConfig();
        const userLat = rawLat !== undefined ? Number(rawLat) : null;
        const userLng = rawLng !== undefined ? Number(rawLng) : null;
        const visibilityCapKm = Number(process.env.VISIBILITY_RADIUS_KM || 6);
        const filtered = restaurants
          .map((r: any) => {
            const cat = (r.businessCategory || BusinessCategory.FOOD) as BusinessCategory;
            const cfgDist = this.settingsService.getMaxDistanceKm(cfg, cat);
            const maxDist = dto.customerView ? Math.min(cfgDist, visibilityCapKm) : cfgDist;
            const distanceKm =
              userLat !== null && userLng !== null && !Number.isNaN(userLat) && !Number.isNaN(userLng)
                ? this.settingsService.calculateDistanceKm(userLat, userLng, r.latitude, r.longitude)
                : null;
            const shouldHideName =
              cat === BusinessCategory.GROCERIES ||
              cat === BusinessCategory.MEAT ||
              (cat === BusinessCategory.SEAFOOD && Boolean(cfg.seafoodHideShopName));
            return {
              ...r,
              distanceKm,
              maxDeliveryDistanceKm: maxDist,
              hideShopNameFromCustomer: shouldHideName,
              displayName: shouldHideName && dto.customerView ? `Feedo ${cat === 'GROCERIES' ? 'Mart' : cat === 'MEAT' ? 'Fresh Meat' : 'Seafood'}` : r.name,
            };
          })
          .filter((r: any) => (r.distanceKm === null ? true : r.distanceKm <= r.maxDeliveryDistanceKm))
          .sort((a: any, b: any) => {
            if (a.distanceKm !== null && b.distanceKm !== null && a.distanceKm !== b.distanceKm) {
              return a.distanceKm - b.distanceKm;
            }
            return String(a.id).localeCompare(String(b.id));
          });
        if (this.findAllCache.size > 100) {
          this.findAllCache.clear();
        }
        this.findAllCache.set(cacheKey, { data: filtered, expiresAt: Date.now() + this.CACHE_TTL_MS });
        return filtered;
      }
    } catch {
      // Fallback to shared in-memory restaurants
    }

    return sharedRestaurants.filter((r) => r.isApproved && r.isActive);
  }

  async findBySlugOrId(identifier: string) {
    try {
      const restaurant = await this.prisma.restaurant.findFirst({
        where: {
          OR: [{ id: identifier }, { slug: identifier }],
        },
        include: {
          categories: {
            orderBy: { displayOrder: 'asc' },
            include: {
              menuItems: {
                where: { isAvailable: true },
                orderBy: { displayOrder: 'asc' },
                include: {
                  customizationGroups: {
                    include: {
                      options: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (restaurant) return restaurant;
    } catch {
      // Offline fallback
    }

    const match = sharedRestaurants.find((r) => r.id === identifier || r.slug === identifier);
    if (match) {
      return {
        ...match,
        categories: [
          {
            id: 'cat-1',
            name: 'Recommended',
            displayOrder: 1,
            menuItems: [
              {
                id: 'menu-1',
                name: 'Signature Special Dish',
                description: 'Freshly prepared chef special',
                pricePaise: 29900,
                dietaryType: 'VEG',
                isAvailable: true,
                customizationGroups: [],
              },
            ],
          },
        ],
      };
    }

    throw new NotFoundException(`Restaurant '${identifier}' not found`);
  }

  async fetchMenu(restaurantId: string) {
    if (this.prisma.isDbAvailable) {
      try {
        const items = await this.prisma.menuItem.findMany({
          where: {
            OR: [
              { restaurantId },
              { restaurant: { slug: restaurantId } },
            ],
          },
          include: {
            category: { select: { id: true, name: true } },
            customizationGroups: {
              include: { options: true },
            },
          },
          orderBy: { displayOrder: 'asc' },
        });

        if (items && items.length > 0) return items;
      } catch {
        // Offline fallback
      }
    }

    const match = sharedRestaurants.find(
      (r) => r.id === restaurantId || r.slug === restaurantId,
    );
    return match && Array.isArray(match.menuItems) ? match.menuItems : [];
  }

  async addMenuItem(restaurantIdOrSlug: string, dto: any) {
    const categoryName = dto.category || 'Recommended';
    const pricePaise = dto.pricePaise || Math.round((Number(dto.price) || 199) * 100);
    const dietaryType = dto.dietaryType || (dto.isVeg === false ? 'NON_VEG' : 'VEG');

    if (this.prisma.isDbAvailable) {
      try {
        let restaurant = await this.prisma.restaurant.findFirst({
          where: { OR: [{ id: restaurantIdOrSlug }, { slug: restaurantIdOrSlug }] },
        });

        if (!restaurant && restaurantIdOrSlug) {
          restaurant = await this.prisma.restaurant.create({
            data: {
              id: restaurantIdOrSlug,
              slug: restaurantIdOrSlug,
              name: dto.restaurantName || 'Partner Kitchen',
              address: dto.address || 'Bengaluru',
              city: dto.city || 'Bengaluru',
              state: 'Karnataka',
              postalCode: '560001',
              latitude: 12.9716,
              longitude: 77.5946,
              isApproved: false,
              isActive: true,
              isOpen: true,
            },
          });
        }

        if (restaurant) {
          let category = await this.prisma.menuCategory.findFirst({
            where: { restaurantId: restaurant.id, name: categoryName },
          });
          if (!category) {
            category = await this.prisma.menuCategory.create({
              data: { restaurantId: restaurant.id, name: categoryName, displayOrder: 0 },
            });
          }

          const created = await this.prisma.menuItem.create({
            data: {
              restaurantId: restaurant.id,
              categoryId: category.id,
              name: dto.name,
              description: dto.description || '',
              pricePaise,
              imageUrl: dto.imageUrl || '',
              dietaryType: dietaryType as any,
              isAvailable: dto.isAvailable !== false,
              isRecommended: Boolean(dto.isRecommended),
            },
            include: { category: { select: { id: true, name: true } } },
          });
          this.findAllCache.clear();
          const match = sharedRestaurants.find((r) => r.id === restaurant.id || r.id === restaurantIdOrSlug || r.slug === restaurantIdOrSlug);
          if (match) {
            if (!Array.isArray(match.menuItems)) match.menuItems = [];
            match.menuItems.unshift(created);
            match._count.menuItems = match.menuItems.length;
            saveLocalDb();
          }
          return created;
        }
      } catch (err) {
        console.warn('[RestaurantsService] PostgreSQL addMenuItem warning:', err);
      }
    }

    const createdItem = {
      id: `menu-${Date.now()}`,
      restaurantId: restaurantIdOrSlug,
      name: dto.name,
      description: dto.description || '',
      pricePaise,
      imageUrl: dto.imageUrl || '',
      dietaryType,
      isAvailable: dto.isAvailable !== false,
      isRecommended: Boolean(dto.isRecommended),
      category: { id: 'cat-1', name: categoryName },
    };

    let match = sharedRestaurants.find((r) => r.id === restaurantIdOrSlug || r.slug === restaurantIdOrSlug);
    if (!match && restaurantIdOrSlug) {
      const created = {
        id: restaurantIdOrSlug,
        slug: restaurantIdOrSlug,
        name: dto.restaurantName || 'Partner Kitchen',
        city: dto.city || 'Bengaluru',
        address: dto.address || 'Bengaluru',
        cuisines: ['Indian'],
        cuisineTypes: ['Indian'],
        isApproved: false,
        isOpen: true,
        isActive: true,
        phone: '+91 98765 43210',
        minOrderAmountPaise: 9900,
        baseDeliveryFeePaise: 4000,
        rating: 4.5,
        ratingCount: 0,
        estimatedPrepTimeMinutes: 25,
        menuItems: [] as any[],
        _count: { menuItems: 0, orders: 0 },
        createdAt: new Date(),
      };
      sharedRestaurants.unshift(created);
      match = created;
    } else if (match && dto.restaurantName && match.name === 'Partner Kitchen') {
      match.name = dto.restaurantName;
      if (dto.address) match.address = dto.address;
      if (dto.city) match.city = dto.city;
    }
    if (match) {
      if (!Array.isArray(match.menuItems)) match.menuItems = [];
      match.menuItems.unshift(createdItem);
      if (!match._count) match._count = { menuItems: 0, orders: 0 };
      match._count.menuItems = match.menuItems.length;
      saveLocalDb();
    }

    return createdItem;
  }

  async toggleItemStock(restaurantId: string, itemId: string, isAvailable: boolean) {
    if (this.prisma.isDbAvailable) {
      try {
        const item = await this.prisma.menuItem.findFirst({
          where: {
            id: itemId,
            OR: [
              { restaurantId },
              { restaurant: { slug: restaurantId } },
            ],
          },
        });

        if (item) {
          const updated = await this.prisma.menuItem.update({
            where: { id: item.id },
            data: { isAvailable },
          });
          const match = sharedRestaurants.find((r) => r.id === restaurantId || r.slug === restaurantId);
          const sharedItem = match?.menuItems?.find((m: any) => m.id === itemId);
          if (sharedItem) {
            sharedItem.isAvailable = isAvailable;
            saveLocalDb();
          }
          return updated;
        }
      } catch {
        // Offline fallback
      }
    }

    const match = sharedRestaurants.find((r) => r.id === restaurantId || r.slug === restaurantId);
    const sharedItem = match?.menuItems?.find((m: any) => m.id === itemId);
    if (!sharedItem) {
      throw new NotFoundException(`Menu item ${itemId} not found for restaurant ${restaurantId}`);
    }
    sharedItem.isAvailable = isAvailable;
    saveLocalDb();
    return sharedItem;
  }
}
