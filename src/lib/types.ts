export type OrderType = 'dine_in' | 'pickup' | 'delivery';
export type PaymentMethod = 'cash' | 'gcash_online' | 'gcash_manual';
export type PaymentStatus = 'unpaid' | 'awaiting_gateway' | 'for_verification' | 'paid' | 'rejected' | 'refunded';
export type OrderStatus =
  | 'Pending'
  | 'Awaiting Payment'
  | 'For Payment Verification'
  | 'Confirmed'
  | 'Preparing'
  | 'Ready for Pickup'
  | 'Ready to Serve'
  | 'Out for Delivery'
  | 'Completed'
  | 'Cancelled'
  | 'Refunded';

export type ProductVariant = {
  id: string;
  name: string;
  options: { id: string; name: string; priceDelta: number; stock?: number }[];
};

export type AddonGroup = {
  id: string;
  name: string;
  maxSelections: number;
  options: { id: string; name: string; price: number; available: boolean }[];
};

export type Product = {
  id: string;
  name: string;
  description: string;
  category: string;
  image: string;
  regularPrice: number;
  promoPrice?: number;
  stock: number;
  available: boolean;
  featured: boolean;
  variants: ProductVariant[];
  addons: AddonGroup[];
};

export type CartItem = {
  cartId: string;
  product: Product;
  quantity: number;
  variantSelections: Record<string, string>;
  addonSelections: Record<string, string[]>;
  instructions: string;
};

export type CheckoutDetails = {
  name: string;
  mobile: string;
  email?: string;
  tableNumber?: string;
  pickupAt?: string;
  deliveryAt?: string;
  address?: string;
  barangay?: string;
  city?: string;
  landmark?: string;
  notes?: string;
  deliveryInstructions?: string;
};

export type Order = {
  id: string;
  orderNumber: string;
  orderType: OrderType;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  details: CheckoutDetails;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  createdAt: string;
  inventoryDeducted?: boolean;
};
