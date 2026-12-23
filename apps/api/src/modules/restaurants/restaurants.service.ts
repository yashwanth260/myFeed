import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { BusinessCategory } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { SearchRestaurantsDto } from './dto/search-restaurants.dto';
import { sharedRestaurants, SharedRestaurant } from './shared-restaurant-store';
import { upsertSharedUser, recordSharedActivity, saveLocalDb } from '../admin/shared-platform-store';
import { loadLocalDb, saveLocalDb as persistLocalDb } from '../admin/local-db';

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

    if (businessCategory === BusinessCategory.GROCERIES) {
      const { takenCategories } = await this.getTakenCategoriesForLocation({
        businessCategory: 'GROCERIES',
        city: dto.city,
        pincode: dto.pincode,
        lat,
        lng,
        excludeRestaurantId: restId,
      });
      const takenLower = new Set(takenCategories.map((c) => c.toLowerCase()));
      const conflicts = cuisines.filter((c: string) => takenLower.has(String(c).toLowerCase()));
      if (conflicts.length > 0) {
        throw new BadRequestException(
          `Store categories (${conflicts.join(', ')}) are already registered by another mart at this location.`
        );
      }
    }

    if (this.prisma.isDbAvailable) {
      const cleanEmail = String(ownerEmail || '').trim().toLowerCase();
      const phone10 = String(ownerPhone || '').replace(/\D/g, '').slice(-10);

      if (cleanEmail) {
        const existingEmailRest = await this.prisma.restaurant.findFirst({
          where: {
            id: { not: restId },
            businessCategory,
            ownerEmail: { equals: cleanEmail, mode: 'insensitive' },
          },
          select: { id: true, ownerPhone: true },
        });
        if (existingEmailRest) {
          throw new ConflictException(
            `Email already exists (${cleanEmail}) for another ${businessCategory} partner account. Please log in with this email instead.`,
          );
        }
      }

      if (phone10.length === 10) {
        const existingPhoneRest = await this.prisma.restaurant.findFirst({
          where: {
            id: { not: restId },
            businessCategory,
            ownerPhone: { endsWith: phone10 },
          },
          select: { id: true, ownerEmail: true },
        });
        if (existingPhoneRest) {
          throw new ConflictException(
            `A ${businessCategory} partner with mobile number ${ownerPhone} is already registered. Please proceed to login.`,
          );
        }
      }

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
      const existing = sharedRestaurants[existingIdx];
      sharedRestaurants[existingIdx] = {
        ...existing,
        ...newRestaurant,
        isApproved: existing.isApproved ?? newRestaurant.isApproved,
        isActive: existing.isActive ?? newRestaurant.isActive,
        menuItems: Array.isArray(existing.menuItems) ? existing.menuItems : [],
        _count: existing._count || newRestaurant._count,
      };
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

        if (items) return items;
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

  async submitBankDetails(
    idOrSlug: string,
    dto: {
      restaurantName?: string;
      bankName: string;
      accountHolder: string;
      accountNumber: string;
      ifscCode: string;
      proofDocumentName: string;
      proofDocumentDataUrl: string;
    },
  ) {
    const bankName = String(dto?.bankName || '').trim();
    const accountHolder = String(dto?.accountHolder || '').trim();
    const accountNumber = String(dto?.accountNumber || '').trim();
    const ifscCode = String(dto?.ifscCode || '').trim().toUpperCase();
    const proofDocumentName = String(dto?.proofDocumentName || '').trim();
    const proofDocumentDataUrl = String(dto?.proofDocumentDataUrl || '').trim();

    if (!bankName || !accountHolder || !accountNumber || !ifscCode) {
      throw new BadRequestException('All bank details (bank name, account holder, account number, IFSC) are required.');
    }
    if (!proofDocumentName || !proofDocumentDataUrl) {
      throw new BadRequestException('Please upload bank proof document (passbook / cancelled cheque / statement).');
    }

    const match = sharedRestaurants.find((r) => r.id === idOrSlug || r.slug === idOrSlug);
    const restaurantId = match?.id || idOrSlug;
    const restaurantName = match?.name || dto.restaurantName || idOrSlug;

    const db = loadLocalDb();
    const masked =
      accountNumber.length > 4
        ? `•••• •••• ${accountNumber.slice(-4)}`
        : accountNumber;

    const record = {
      id: `bank_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      restaurantId,
      restaurantName,
      bankName,
      accountHolder,
      accountNumber,
      accountNumberMasked: masked,
      ifscCode,
      proofDocumentName,
      proofDocumentDataUrl,
      status: 'PENDING_VERIFICATION' as 'PENDING_VERIFICATION' | 'APPROVED' | 'REJECTED',
      submittedAt: new Date().toISOString(),
      reviewedAt: null as string | null,
      reviewedBy: null as string | null,
      rejectionReason: null as string | null,
    };

    if (this.prisma.isDbAvailable) {
      try {
        const created = await this.prisma.bankVerification.create({
          data: {
            id: record.id,
            restaurantId,
            restaurantName,
            bankName,
            accountHolder,
            accountNumber,
            accountNumberMasked: masked,
            ifscCode,
            proofDocumentName,
            proofDocumentDataUrl,
            status: 'PENDING_VERIFICATION',
          },
        });
        record.submittedAt = created.submittedAt.toISOString();
      } catch {
        // Fallback to local JSON
      }
    }

    db.bankVerifications = [record, ...(db.bankVerifications || [])];
    persistLocalDb({ bankVerifications: db.bankVerifications });

    recordSharedActivity({
      actorId: restaurantId,
      actorName: restaurantName,
      actorRole: 'RESTAURANT',
      action: 'BANK_DETAILS_SUBMITTED',
      targetType: 'RESTAURANT',
      targetId: restaurantId,
      details: { bankName, accountNumberMasked: masked, ifscCode, proofDocumentName },
    });

    return record;
  }

  async getBankVerifications(restaurantId?: string) {
    if (this.prisma.isDbAvailable) {
      try {
        const rows = await this.prisma.bankVerification.findMany({
          where: restaurantId ? { restaurantId } : undefined,
          orderBy: { submittedAt: 'desc' },
        });
        return rows;
      } catch {
        // Fallback to local JSON
      }
    }
    const db = loadLocalDb();
    const list = Array.isArray(db.bankVerifications) ? db.bankVerifications : [];
    if (restaurantId) {
      return list.filter((b) => b.restaurantId === restaurantId);
    }
    return list;
  }

  private haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  async getTakenCategoriesForLocation(params: {
    businessCategory?: string;
    city?: string;
    pincode?: string;
    lat?: number;
    lng?: number;
    excludeRestaurantId?: string;
  }) {
    const targetCategory = this.normalizeCategory(params.businessCategory || 'GROCERIES');
    const targetPincode = String(params.pincode || '').trim();
    const targetCity = String(params.city || '').trim().toLowerCase();
    const hasCoords =
      typeof params.lat === 'number' &&
      typeof params.lng === 'number' &&
      !Number.isNaN(params.lat) &&
      !Number.isNaN(params.lng);

    const candidates: Array<{
      id: string;
      businessCategory: string;
      postalCode?: string;
      city?: string;
      latitude?: number;
      longitude?: number;
      cuisineTypes?: string[];
    }> = [];

    for (const r of sharedRestaurants as any[]) {
      candidates.push({
        id: r.id,
        businessCategory: String(r.businessCategory || 'FOOD'),
        postalCode: r.postalCode || r.pincode,
        city: r.city,
        latitude: r.latitude,
        longitude: r.longitude,
        cuisineTypes: r.cuisineTypes || r.cuisines,
      });
    }

    if (this.prisma.isDbAvailable) {
      try {
        const dbRows = await this.prisma.restaurant.findMany({
          where: { businessCategory: targetCategory },
          select: {
            id: true,
            businessCategory: true,
            postalCode: true,
            city: true,
            latitude: true,
            longitude: true,
            cuisineTypes: true,
          },
        });
        for (const row of dbRows) {
          if (!candidates.some((c) => c.id === row.id)) {
            candidates.push({
              id: row.id,
              businessCategory: String(row.businessCategory),
              postalCode: row.postalCode || undefined,
              city: row.city || undefined,
              latitude: row.latitude ?? undefined,
              longitude: row.longitude ?? undefined,
              cuisineTypes: Array.isArray(row.cuisineTypes) ? row.cuisineTypes : [],
            });
          }
        }
      } catch {
        // Fallback to sharedRestaurants
      }
    }

    const takenSet = new Set<string>();
    let matchedMartsCount = 0;

    for (const store of candidates) {
      if (params.excludeRestaurantId && store.id === params.excludeRestaurantId) continue;
      if (this.normalizeCategory(store.businessCategory) !== targetCategory) continue;

      const storePin = String(store.postalCode || '').trim();
      const storeLat = typeof store.latitude === 'number' ? store.latitude : null;
      const storeLng = typeof store.longitude === 'number' ? store.longitude : null;
      const within20Km =
        hasCoords &&
        storeLat !== null &&
        storeLng !== null &&
        this.haversineDistanceKm(params.lat!, params.lng!, storeLat, storeLng) <= 20.0;
      const samePinFallback = !hasCoords && Boolean(targetPincode && storePin && targetPincode === storePin);

      if (within20Km || samePinFallback) {
        matchedMartsCount += 1;
        for (const cat of store.cuisineTypes || []) {
          if (cat) takenSet.add(cat);
        }
      }
    }

    return {
      takenCategories: Array.from(takenSet),
      matchedMartsCount,
    };
  }

  async approveBankVerification(verificationId: string, reviewedBy?: string) {
    const reviewer = reviewedBy || 'Feedo Admin';
    let target: any = null;

    if (this.prisma.isDbAvailable) {
      try {
        target = await this.prisma.bankVerification.update({
          where: { id: verificationId },
          data: {
            status: 'APPROVED',
            reviewedAt: new Date(),
            reviewedBy: reviewer,
            rejectionReason: null,
          },
        });
        await this.prisma.restaurant.updateMany({
          where: { OR: [{ id: target.restaurantId }, { slug: target.restaurantId }] },
          data: {
            bankName: target.bankName,
            bankAccountNumber: target.accountNumber,
            bankIfscCode: target.ifscCode,
          },
        });
      } catch {
        target = null;
      }
    }

    const db = loadLocalDb();
    const list = Array.isArray(db.bankVerifications) ? db.bankVerifications : [];
    const localTarget = list.find((b) => b.id === verificationId);
    if (!target && !localTarget) {
      throw new NotFoundException(`Bank verification request ${verificationId} not found`);
    }
    if (localTarget) {
      localTarget.status = 'APPROVED';
      localTarget.reviewedAt = new Date().toISOString();
      localTarget.reviewedBy = reviewer;
      localTarget.rejectionReason = null;
    }
    const resolved = target || localTarget;

    const match = sharedRestaurants.find(
      (r) => r.id === resolved.restaurantId || r.slug === resolved.restaurantId,
    );
    if (match) {
      (match as any).bankDetails = {
        bankName: resolved.bankName,
        accountHolder: resolved.accountHolder,
        accountNumberMasked: resolved.accountNumberMasked,
        ifscCode: resolved.ifscCode,
        isVerified: true,
        verifiedAt: resolved.reviewedAt,
      };
    }

    persistLocalDb({ bankVerifications: list });
    saveLocalDb();

    recordSharedActivity({
      actorId: 'admin',
      actorName: reviewer,
      actorRole: 'ADMIN',
      action: 'BANK_DETAILS_APPROVED',
      targetType: 'RESTAURANT',
      targetId: resolved.restaurantId,
      details: {
        restaurantName: resolved.restaurantName,
        bankName: resolved.bankName,
        accountNumberMasked: resolved.accountNumberMasked,
      },
    });

    return resolved;
  }

  async rejectBankVerification(verificationId: string, reason?: string, reviewedBy?: string) {
    const reviewer = reviewedBy || 'Feedo Admin';
    const rejectionReason = reason || 'Bank document could not be verified. Please re-upload.';
    let target: any = null;

    if (this.prisma.isDbAvailable) {
      try {
        target = await this.prisma.bankVerification.update({
          where: { id: verificationId },
          data: {
            status: 'REJECTED',
            reviewedAt: new Date(),
            reviewedBy: reviewer,
            rejectionReason,
          },
        });
      } catch {
        target = null;
      }
    }

    const db = loadLocalDb();
    const list = Array.isArray(db.bankVerifications) ? db.bankVerifications : [];
    const localTarget = list.find((b) => b.id === verificationId);
    if (!target && !localTarget) {
      throw new NotFoundException(`Bank verification request ${verificationId} not found`);
    }
    if (localTarget) {
      localTarget.status = 'REJECTED';
      localTarget.reviewedAt = new Date().toISOString();
      localTarget.reviewedBy = reviewer;
      localTarget.rejectionReason = rejectionReason;
    }
    const resolved = target || localTarget;

    persistLocalDb({ bankVerifications: list });

    recordSharedActivity({
      actorId: 'admin',
      actorName: reviewer,
      actorRole: 'ADMIN',
      action: 'BANK_DETAILS_REJECTED',
      targetType: 'RESTAURANT',
      targetId: resolved.restaurantId,
      details: {
        restaurantName: resolved.restaurantName,
        reason: rejectionReason,
      },
    });

    return resolved;
  }
}
