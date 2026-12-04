export type SellerAccountType =
  | 'individual'
  | 'parts_shop'
  | 'wholesale_retail'
  | 'car_dismantler'
  | 'importer_distributor';

export type PartCondition = 'جديد أصلي' | 'جديد بديل' | 'مستعمل' | 'مجدد';

export type PartOriginType = 'أصلي' | 'بديل';

export interface PartCategory {
  id: string;
  nameAr: string;
  nameFr: string;
  descriptionAr: string;
  descriptionFr: string;
  iconName: string;
  order: number;
}

export interface SellerProfile {
  id: string;
  uid: string;
  displayName: string;
  shopName?: string;
  accountType: SellerAccountType;
  isBusiness: boolean;
  isVerified: boolean;
  verificationBadge?: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  wilaya: string;
  commune: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  specialties?: string[];
  ratingAvg: number;
  reviewsCount: number;
  createdAt: any;
  updatedAt?: any;
}

export interface SparePart {
  id: string;
  userId: string;
  sellerProfileId?: string;
  sellerName: string;
  sellerPhone: string;
  sellerEmail?: string;
  sellerType: SellerAccountType;
  isBusinessSeller: boolean;
  isVerifiedSeller: boolean;
  showPhone: boolean;
  partName: string;
  title: string;
  categoryId: string;
  categoryName: string;
  brand: string;
  model: string;
  yearFrom: number;
  yearTo: number;
  engineType: string;
  engineCapacity: string;
  oemNumber?: string;
  condition: PartCondition;
  originType: PartOriginType;
  qualityGrade: string;
  conditionNotes?: string;
  hasWarranty: boolean;
  warrantyMonths?: number;
  price: number;
  isNegotiable: boolean;
  wilaya: string;
  commune: string;
  latitude?: number;
  longitude?: number;
  description: string;
  images: string[];
  compatibleVehicles?: string[];
  status: 'active' | 'sold';
  views: number;
  reportsCount?: number;
  reportedBy?: string[];
  createdAt: any;
  updatedAt?: any;
}

export interface VehicleCompatibility {
  id: string;
  oemNumber?: string;
  partName: string;
  categoryId: string;
  brand: string;
  model: string;
  yearFrom: number;
  yearTo: number;
  engineType: string;
  engineCapacity?: string;
  notes?: string;
  createdAt?: any;
}

export interface PartMessageLocation {
  wilaya: string;
  commune?: string;
  address?: string;
  lat?: number;
  lng?: number;
}

export interface PartMessage {
  id: string;
  threadId: string;
  partId: string;
  partTitle: string;
  partPrice?: number;
  partImage?: string;
  participants: string[];
  buyerId: string;
  sellerId: string;
  buyerName?: string;
  sellerName?: string;
  sellerPhone?: string;
  senderId: string;
  senderName: string;
  text: string;
  imageUrl?: string | null;
  locationData?: PartMessageLocation | null;
  readBy?: string[];
  createdAt: any;
}

export interface PartRequest {
  id: string;
  userId: string;
  requesterName: string;
  requesterPhone: string;
  partName: string;
  categoryId: string;
  brand: string;
  model: string;
  year?: number;
  engineType?: string;
  oemNumber?: string;
  conditionPreference: 'الكل' | PartCondition;
  maxBudget?: number;
  wilaya: string;
  commune?: string;
  notes: string;
  status: 'open' | 'fulfilled';
  offersCount?: number;
  createdAt: any;
}

export interface PartReview {
  id: string;
  sellerId: string;
  partId?: string;
  reviewerId: string;
  reviewerName: string;
  rating: number;
  comment: string;
  createdAt: any;
}

export interface PartSearchFilters {
  q?: string;
  categoryId?: string;
  brand?: string;
  model?: string;
  year?: string;
  engineType?: string;
  oemNumber?: string;
  minPrice?: string;
  maxPrice?: string;
  wilaya?: string;
  commune?: string;
  userWilaya?: string;
  maxDistanceKm?: string;
  conditionGroup?: '' | 'جديد' | 'مستعمل' | 'مجدد';
  exactCondition?: '' | PartCondition;
  originType?: '' | PartOriginType;
  warrantyFilter?: '' | 'yes' | 'no';
  sellerKind?: '' | 'individual' | 'business';
  verifiedOnly?: boolean;
  sortBy?: 'best_match' | 'price_asc' | 'price_desc' | 'nearest' | 'newest';
}
