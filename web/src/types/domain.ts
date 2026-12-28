export type OrderStatus =
  | "Pending"
  | "Processing"
  | "Ready"
  | "Completed"
  | "Cancelled";

export type PaymentStatus =
  | "Pending"
  | "Paid"
  | "Rejected"
  | "Refunded";

export type DeliveryMethod = "delivery" | "pickup";

export type DeliveryTimeSlot = "pagi" | "siang" | "sore";

export type UserRole = "admin" | "customer";

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  whatsapp?: string;
  defaultAddress?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  description: string;
  contents?: string[];
  price: number;
  stock?: number;
  imageUrl: string;
  isAvailable: boolean;
  isFeatured?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PackagingColor {
  name: string;
  hex: string;
}

export interface Packaging {
  id: string;
  name: string;
  description?: string;
  colors: PackagingColor[];
  designs: string[];
  price: number;
  stock?: number;
  maxComponents?: number;
  imageUrl: string;
  isAvailable: boolean;
}

export interface GiftComponent {
  id: string;
  name: string;
  category: string;
  description?: string;
  price: number;
  stock: number;
  imageUrl: string;
  isAvailable: boolean;
}

export interface CardDesign {
  id: string;
  name: string;
  description?: string;
  price: number;
  imageUrl: string;
  isAvailable: boolean;
}

export interface CustomGiftSelection {
  packagingId: string;
  packagingName: string;
  packagingPrice: number;
  selectedColor: PackagingColor;
  selectedDesign: string;
  components: Array<{
    componentId: string;
    name: string;
    price: number;
    quantity: number;
  }>;
  cardDesignId: string;
  cardDesignName: string;
  cardDesignPrice: number;
  greetingMessage: string;
}

export interface ReadyMadeOrderItem {
  type: "ready_made";
  productId: string;
  name: string;
  imageUrl: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
}

export interface CustomGiftOrderItem {
  type: "custom_gift";
  name: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  customization: CustomGiftSelection;
}

export type OrderItem = ReadyMadeOrderItem | CustomGiftOrderItem;

export type CartItem =
  | {
      cartItemId: string;
      type: "ready_made";
      productId: string;
      slug: string;
      name: string;
      imageUrl: string;
      unitPrice: number;
      quantity: number;
    }
  | {
      cartItemId: string;
      type: "custom_gift";
      name: string;
      unitPrice: number;
      quantity: number;
      customization: CustomGiftSelection;
    };

export interface CustomerCheckoutInfo {
  buyerName: string;
  recipientName: string;
  whatsapp: string;
  deliveryMethod: DeliveryMethod;
  address: string;
  deliveryDate: string; // YYYY-MM-DD
  deliveryTimeSlot?: DeliveryTimeSlot;
  neededBy?: string; // YYYY-MM-DD, "" kalau tidak diisi
  notes: string;
}

export interface OrderShipment {
  courier: string;
  trackingNumber: string;
  etaStart: string; // YYYY-MM-DD
  etaEnd: string; // YYYY-MM-DD
  shippedAt: string;
}

export interface PaymentProof {
  imageUrl: string;
  senderName?: string;
  note?: string;
  uploadedAt: string;
}

export interface PaymentLog {
  id: string;
  fromStatus: PaymentStatus;
  toStatus: PaymentStatus;
  note: string;
  verifiedBy: string;
  verifiedAt: string;
}

export type PublicPaymentLog = Omit<PaymentLog, "verifiedBy">;

export interface Order {
  id: string;
  orderNumber: string; // FG-2026-0001
  accessToken: string;
  idempotencyKey: string;
  customerUid?: string;
  customer: CustomerCheckoutInfo;
  items: OrderItem[];
  totalPrice: number;
  shippingFee?: number;
  shipment?: OrderShipment;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentExpiresAt?: string;
  paymentProof?: PaymentProof;
  cancelReason?: string;
  cancelledBy?: "customer" | "admin" | "system";
  cancelledAt?: string;
  stockRestored?: boolean;
  verifiedAt?: string;
  verifiedBy?: string;
  createdAt: string;
  updatedAt: string;
}
