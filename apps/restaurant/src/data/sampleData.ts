import { RestaurantDetails, VerificationDocument } from '../types/restaurant';

export const initialDocuments: VerificationDocument[] = [
  {
    id: 'doc-fssai',
    name: 'FSSAI Certificate',
    description: '14-digit Food Safety and Standards Authority of India license',
    isRequired: true,
    status: 'NOT_UPLOADED',
  },
  {
    id: 'doc-aadhaar',
    name: 'Aadhaar Card',
    description: 'Proprietor or Authorized Signatory 12-digit UIDAI Aadhaar Card',
    isRequired: true,
    status: 'NOT_UPLOADED',
  },
  {
    id: 'doc-gst',
    name: 'GST Certificate',
    description: 'Goods and Services Tax registration document (Optional for small outlets)',
    isRequired: false,
    status: 'NOT_UPLOADED',
  },
  {
    id: 'doc-bank',
    name: 'Bank Passbook',
    description: 'First page copy of bank passbook with account number, name & IFSC',
    isRequired: true,
    status: 'NOT_UPLOADED',
  },
  {
    id: 'doc-address',
    name: 'Restaurant Address Proof',
    description: 'Electricity bill / Rent agreement / Trade license copy',
    isRequired: true,
    status: 'NOT_UPLOADED',
  },
  {
    id: 'doc-photos',
    name: 'Restaurant Photos (Kitchen & Facade)',
    description: 'Front signboard facade & clean kitchen hygiene photos',
    isRequired: true,
    status: 'NOT_UPLOADED',
  },
];

export const initialRestaurantDetails: RestaurantDetails = {
  id: '',
  ownerName: '',
  ownerPhone: '',
  ownerEmail: '',
  altPhone: '',
  
  restaurantName: '',
  restaurantType: 'Restaurant',
  cuisines: [],
  address: '',
  city: '',
  state: '',
  pincode: '',
  landmark: '',
  
  fssaiNumber: '',
  panNumber: '',
  aadhaarNumber: '',
  gstNumber: '',
  bankAccount: '',
  bankName: '',
  ifscCode: '',
  
  logoUrl: '',
  coverUrl: '',
  description: '',
  rating: 0,
  totalReviews: 1248,
  
  isOnline: true,
  autoAcceptOrders: true,
  newOrderSound: true,
  regStatus: 'DRAFT',
  commissionRate: 18,
  isSuspended: false,
  openingHours: [
    { day: 'Monday', isOpen: true, openTime: '11:00 AM', closeTime: '11:00 PM' },
    { day: 'Tuesday', isOpen: true, openTime: '11:00 AM', closeTime: '11:00 PM' },
    { day: 'Wednesday', isOpen: true, openTime: '11:00 AM', closeTime: '11:00 PM' },
    { day: 'Thursday', isOpen: true, openTime: '11:00 AM', closeTime: '11:00 PM' },
    { day: 'Friday', isOpen: true, openTime: '11:00 AM', closeTime: '11:30 PM' },
    { day: 'Saturday', isOpen: true, openTime: '11:00 AM', closeTime: '11:30 PM' },
    { day: 'Sunday', isOpen: true, openTime: '11:00 AM', closeTime: '11:30 PM' },
  ],
};
