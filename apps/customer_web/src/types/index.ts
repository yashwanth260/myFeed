export type MainCategory = 'food' | 'feedomart' | 'meat' | 'seafood';

export type FoodType = 'veg' | 'non-veg';

export interface MenuItem {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  price: number;
  originalPrice?: number;
  image: string;
  type: FoodType;
  category: string; // e.g. "Biryani", "Pizza", "Starters", "Beverages"
  isBestseller?: boolean;
  rating?: number;
  preparationTime?: string;
}

export interface Restaurant {
  id: string;
  name: string;
  image: string;
  coverImage: string;
  cuisine: string[];
  rating: number;
  ratingCount: number;
  deliveryTime: string;
  distance: string;
  address: string;
  priceForTwo: number;
  hasVeg: boolean;
  hasNonVeg: boolean;
  isPromoted?: boolean;
  discountBadge?: string;
  menu: MenuItem[];
  latitude?: number;
  longitude?: number;
  distanceKm?: number;
  isOpen?: boolean;
  status?: string;
  verification_status?: string;
  isOnline?: boolean;
  autoAcceptOrders?: boolean;
  category?: string;
}

export interface DarkStore {
  id: string;
  name: string;
  category: 'feedomart' | 'meat' | 'seafood';
  latitude: number;
  longitude: number;
  serviceRadiusKm: number;
  isOpen: boolean;
  address: string;
  status?: string;
  verification_status?: string;
  isOnline?: boolean;
}

export interface MartProduct {
  id: string;
  name: string;
  subcategory: 'Groceries' | 'Fruits' | 'Vegetables' | 'Dairy Products' | 'Snacks' | 'Beverages' | 'Household Essentials' | 'Daily Needs';
  unit: string; // e.g., "500 g", "1 kg", "1 L", "1 pack"
  price: number;
  originalPrice?: number;
  discountPercentage?: number;
  image: string;
  inStock: boolean;
  rating?: number;
  brand?: string;
}

export interface MeatProduct {
  id: string;
  name: string;
  subcategory: 'Chicken' | 'Mutton' | 'Fish' | 'Seafood' | 'Crab' | 'Exotic' | string;
  netWeight: string; // e.g. "500g net", "1kg (Gross 1.2kg)"
  pieces?: string; // e.g. "12-14 pcs"
  serves?: string; // e.g. "2-3 people"
  price: number;
  originalPrice?: number;
  image: string;
  inStock: boolean;
  isHalalCertified?: boolean;
  freshnessGuarantee?: string;
  category?: 'meat' | 'seafood';
}

export interface CartItem {
  id: string; // unique item id
  productId: string;
  name: string;
  price: number;
  quantity: number;
  image: string;
  category: MainCategory;
  restaurantId?: string; // Present if category === 'food'
  restaurantName?: string;
  unitOrType?: string; // e.g. 'veg', 'non-veg' or '500g'
}

export interface CartState {
  items: CartItem[];
  category: MainCategory | null;
  restaurantId: string | null;
  restaurantName: string | null;
  deliveryTip: number;
  couponCode: string | null;
  discountAmount: number;
  deliveryInstructions: string;
  coinsToRedeem?: number;
  coinDiscountAmount?: number;
}

export type OrderTimelineStage = 
  | 'ORDER_PLACED'
  | 'RESTAURANT_ACCEPTED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'DELIVERY_PARTNER_ASSIGNED'
  | 'PICKED_UP'
  | 'ON_THE_WAY'
  | 'DELIVERED';

export interface OrderTimelineItem {
  stage: OrderTimelineStage;
  label: string;
  description: string;
  timestamp?: string;
  completed: boolean;
  active: boolean;
}

export interface DeliveryPartner {
  id: string;
  name: string;
  phone: string;
  photo: string;
  rating: number;
  vehicleNumber: string;
  vehicleType: string;
}

export interface Address {
  id: string;
  type: 'Home' | 'Work' | 'Other';
  label: string;
  name: string;
  phone: string;
  flatNumber: string; // House / Flat Number
  buildingName?: string; // Building / Apartment Name
  street: string; // Street / Road Name
  areaLocality?: string; // Area / Locality
  city: string; // Village / City
  district?: string; // District
  state?: string; // State
  pincode: string; // PIN Code
  landmark?: string; // Nearby Landmark
  latitude: number;
  longitude: number;
  isDefault?: boolean;
}

export interface Order {
  id: string;
  orderNumber: string; // e.g. FDO-83921
  category: MainCategory;
  restaurantId?: string;
  restaurantName?: string;
  restaurantLat?: number;
  restaurantLng?: number;
  items: CartItem[];
  itemTotal: number;
  deliveryFee: number;
  platformFee: number;
  taxes: number;
  discount: number;
  deliveryTip: number;
  finalAmount: number;
  coinsEarned?: number;
  coinsRedeemed?: number;
  coinDiscount?: number;
  deliveryAddress: Address;
  paymentMethod: 'UPI' | 'CARD' | 'NETBANKING';
  paymentStatus: 'PAID' | 'PENDING' | 'FAILED';
  status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'REJECTED';
  rejectionReason?: string;
  pickupCode?: string;
  deliveryOtp?: string;
  currentStage: OrderTimelineStage;
  timeline: OrderTimelineItem[];
  deliveryPartner?: DeliveryPartner;
  estimatedDeliveryTime: string;
  createdAt: string;
}

export interface PromoBanner {
  id: string;
  title: string;
  subtitle: string;
  badge?: string;
  imageUrl: string;
  videoUrl?: string; // Optional video preview
  isVideo?: boolean;
  targetCategory?: MainCategory;
  couponCode?: string;
  accentColor?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  phone: string;
  alternatePhone?: string;
  email: string;
  avatarUrl: string;
  addresses: Address[];
  mobileVerified?: boolean;
  termsAccepted?: boolean;
  termsAcceptedAt?: string;
  policyVersion?: string;
  createdAt?: string;
  permissions?: {
    phone?: 'granted' | 'denied' | 'prompt';
    microphone?: 'granted' | 'denied' | 'prompt';
    camera?: 'granted' | 'denied' | 'prompt';
    photos?: 'granted' | 'denied' | 'prompt';
    notifications?: 'granted' | 'denied' | 'prompt';
  };
}

export interface CustomerRegistrationData {
  fullName: string;
  primaryPhone: string;
  alternatePhone?: string;
  email: string;
  address: {
    type: 'Home' | 'Work' | 'Other';
    flatNumber: string;
    buildingName?: string;
    street: string;
    areaLocality: string;
    city: string;
    district?: string;
    state: string;
    pincode: string;
    landmark?: string;
    latitude?: number;
    longitude?: number;
  };
  termsAccepted: boolean;
  termsAcceptedAt: string;
  policyVersion: string;
  referralCode?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: 'order' | 'offer' | 'system';
  read: boolean;
  orderId?: string;
}

export const CUSTOMER_QUICK_REPLIES: readonly string[] = [
  "Where are you?",
  "I'm waiting at the entrance.",
  "Please call me.",
  "I'm sharing my location.",
  "I'll be there in 2 minutes."
] as const;

export type CoinTransactionType =
  | 'EARNED_ORDER'
  | 'REDEEMED_ORDER'
  | 'ADMIN_BONUS'
  | 'PROMOTIONAL'
  | 'REFUND_REVERSAL'
  | 'CANCELLATION_REVERSAL';

export interface FeedoCoinTransaction {
  id: number | string;
  wallet: number;
  transaction_type: CoinTransactionType;
  coins: number;
  balance_before: number;
  balance_after: number;
  order_id?: string;
  admin_user?: string;
  description: string;
  reference_id: string;
  created_at: string;
  expires_at?: string | null;
  days_remaining?: number | null;
  is_expired?: boolean;
  expiry_label?: string | null;
}

export interface FeedoCoinWallet {
  id: number;
  customer_id: string;
  customer_name: string;
  phone: string;
  current_balance: number;
  rupee_value: number | string;
  total_earned: number;
  total_redeemed: number;
  total_bonus: number;
  created_at: string;
  updated_at: string;
}

export interface FeedoCoinConfig {
  id?: number;
  is_active: boolean;
  conversion_coins_per_two_rupees: number;
  min_order_threshold: number;
  coins_below_threshold: number;
  coins_at_or_above_threshold: number;
  rewards_enabled: boolean;
  redemption_enabled: boolean;
  updated_at?: string;
  updated_by?: string;
}

export interface CoinDailyEntry {
  date: string;
  earnedTotal: number;
  remaining: number;
  valueInr: number;
  expiresAt: string;
  daysLeft: number;
}

export interface CoinWalletResponse {
  wallet: FeedoCoinWallet;
  transactions: FeedoCoinTransaction[];
  daily_breakdown?: CoinDailyEntry[];
  next_expiring?: CoinDailyEntry | null;
  conversion_rate: {
    coins: number;
    rupees: number;
    text: string;
  };
  rules: {
    min_order_threshold: number;
    coins_below_threshold: number;
    coins_at_or_above_threshold: number;
    rewards_enabled: boolean;
    redemption_enabled: boolean;
  };
}

export type DeliveryBenefitType =
  | 'FIRST_ORDER'        // Golden-yellow: FIRST ORDER – FREE DELIVERY
  | 'REFERRAL_REWARD'    // Golden-yellow: REFERRAL REWARD – FREE DELIVERY
  | 'STANDARD_FREE'      // Green: FREE DELIVERY (Threshold met: >₹249 Food/Meat, >₹199 Mart)
  | 'STANDARD_PAID';     // Below threshold: calculated at ₹6/km in background

export interface ReferralRelationshipItem {
  id: number | string;
  referral_code: string;
  status: 'PENDING' | 'COMPLETED' | 'CANCELLED';
  qualifying_order_id?: string;
  created_at: string;
  completed_at?: string;
  referee_name?: string;
  referee_phone?: string;
}

export interface DeliveryRewardItem {
  id: number | string;
  reward_type: 'FIRST_ORDER' | 'REFERRAL';
  status: 'AVAILABLE' | 'USED' | 'EXPIRED' | 'CANCELLED_REVERSED';
  order_id?: string;
  description: string;
  created_at: string;
  used_at?: string;
}

export interface ReferralProfileResponse {
  id?: number;
  customer_id: string;
  customer_name: string;
  phone: string;
  referral_code: string;
  referred_by_code?: string;
  referral_link: string;
  first_order_free_delivery_used: boolean;
  first_order_free_delivery_eligible: boolean;
  first_order_id?: string;
  available_referral_rewards: number;
  used_referral_rewards: number;
  total_referrals_count: number;
  successful_referrals_count: number;
  pending_referrals_count: number;
  referrals_list: ReferralRelationshipItem[];
  rewards_history: DeliveryRewardItem[];
}


