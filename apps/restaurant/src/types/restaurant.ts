export type RestaurantRegStatus = 
  | 'UNREGISTERED' 
  | 'DOCS_SUBMITTED' 
  | 'UNDER_REVIEW' 
  | 'APPROVED' 
  | 'ACTIVE';

export type BusinessCategory = 'FOOD' | 'GROCERIES' | 'MEAT';

export interface PartnerPanelMeta {
  category: BusinessCategory;
  badgeLabel: string;
  shortLabel: string;
  registrationTitle: string;
  storeLabel: string;
  menuNavLabel: string;
  badgeClass: string;
}

export function getPartnerPanelMeta(category?: string): PartnerPanelMeta {
  if (category === 'GROCERIES') {
    return {
      category: 'GROCERIES',
      badgeLabel: 'Feedo Mart Partner',
      shortLabel: 'Feedo Mart',
      registrationTitle: 'Feedo Mart Registration',
      storeLabel: 'Mart / Store',
      menuNavLabel: 'Mart Inventory',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    };
  }
  if (category === 'MEAT') {
    return {
      category: 'MEAT',
      badgeLabel: 'Feedo Meat Partner',
      shortLabel: 'Feedo Meat',
      registrationTitle: 'Feedo Meat Registration',
      storeLabel: 'Meat Shop',
      menuNavLabel: 'Meat Catalog',
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    };
  }
  return {
    category: 'FOOD',
    badgeLabel: 'Restaurant Partner',
    shortLabel: 'Partner',
    registrationTitle: 'Restaurant Registration',
    storeLabel: 'Restaurant',
    menuNavLabel: 'Restaurant Menu',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
  };
}

export type RestaurantType = 
  | 'Restaurant' 
  | 'Cafe' 
  | 'Bakery' 
  | 'Fast Food' 
  | 'Cloud Kitchen' 
  | 'Sweet Shop' 
  | 'Juice Shop';

export interface OpeningHour {
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
  isOpen: boolean;
  openTime: string; // e.g. "11:00 AM"
  closeTime: string; // e.g. "11:00 PM"
}

export interface UploadedFileItem {
  name: string;
  size: string;
  url: string;
  path?: string;
  mimeType?: string;
  label?: string; // e.g. 'Kitchen' or 'Facade'
}

export interface VerificationDocument {
  id: string;
  name: string;
  description: string;
  isRequired: boolean;
  status: 'NOT_UPLOADED' | 'UPLOADED' | 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED';
  fileName?: string;
  fileSize?: string;
  uploadedAt?: string;
  previewUrl?: string;
  filePath?: string;
  mimeType?: string;
  files?: UploadedFileItem[];
}

export interface RestaurantDetails {
  id?: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  altPhone?: string;
  
  restaurantName: string;
  businessCategory?: BusinessCategory;
  restaurantType: RestaurantType;
  cuisines: string[];
  address: string;
  city: string;
  state: string;
  pincode: string;
  landmark: string;
  
  fssaiNumber: string;
  panNumber: string;
  aadhaarNumber?: string;
  gstNumber?: string;
  bankAccount: string;
  bankName: string;
  ifscCode: string;
  
  logoUrl: string;
  coverUrl: string;
  description: string;
  rating: number;
  totalReviews: number;
  
  isOnline: boolean;
  autoAcceptOrders: boolean;
  newOrderSound: boolean;
  openingHours: OpeningHour[];
  regStatus: RestaurantRegStatus;
  commissionRate?: number;
  isSuspended?: boolean;
}
