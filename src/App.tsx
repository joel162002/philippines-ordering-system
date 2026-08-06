import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock3,
  ClipboardList,
  CreditCard,
  Edit3,
  Heart,
  Home,
  LayoutDashboard,
  LogIn,
  Minus,
  Package,
  Plus,
  Printer,
  ReceiptText,
  Save,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  MapPin,
  Phone,
  Share2,
  ShoppingBag,
  ShoppingBasket,
  Star,
  Trash2,
  Truck,
  Upload,
  WalletCards,
  X,
} from 'lucide-react';
import { business, deliveryAreas, products as seedProducts, seedOrders } from './lib/sampleData';
import { calculateTotals, displayOrderType, itemTotal, itemUnitPrice, peso } from './lib/pricing';
import { isSupabaseConfigured } from './lib/supabase';
import type { CartItem, CheckoutDetails, Order, OrderStatus, OrderType, PaymentMethod, Product } from './lib/types';

const orderStatuses: OrderStatus[] = [
  'Pending',
  'Awaiting Payment',
  'For Payment Verification',
  'Confirmed',
  'Preparing',
  'Ready for Pickup',
  'Ready to Serve',
  'Out for Delivery',
  'Completed',
  'Cancelled',
  'Refunded',
];

const adminTabs = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', icon: ClipboardList },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'inventory', label: 'Inventory', icon: Truck },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const;

type AdminTab = (typeof adminTabs)[number]['id'];
type StoreBrand = {
  name: string;
  logo: string;
  tagline: string;
  logoImage?: string;
  heroFeatureOneLabel: string;
  heroFeatureOneTitle: string;
  heroFeatureOneImage: string;
  heroFeatureTwoLabel: string;
  heroFeatureTwoTitle: string;
  heroFeatureTwoImage: string;
  address: string;
  hours: string;
  contact: string;
  socials: string;
  messengerUrl: string;
  gcashName: string;
  gcashMasked: string;
  minimumOrder: number;
  enableDineIn: boolean;
  enablePickup: boolean;
  enableDelivery: boolean;
  enableCash: boolean;
  enableGcashOnline: boolean;
  enableGcashManual: boolean;
  onlineClosed: boolean;
};
const storeSettingsKey = 'sora-store-settings';
const orderStateKey = 'sora-order-state';
const productStateKey = 'sora-product-state';
const latestOrderNumberKey = 'sora-latest-order-number';
const inventoryLogKey = 'sora-inventory-log';

type InventoryLog = {
  id: string;
  productName: string;
  quantity: number;
  type: 'order_confirmed' | 'order_restored' | 'manual_adjustment';
  reason: string;
  createdAt: string;
};

const defaultStore: StoreBrand = {
  name: business.name,
  logo: business.logo,
  tagline: business.tagline,
  heroFeatureOneLabel: 'Signature',
  heroFeatureOneTitle: 'Cheesy Takoyaki',
  heroFeatureOneImage: 'https://images.unsplash.com/photo-1645696301019-35adcc18fc21?auto=format&fit=crop&w=900&q=80',
  heroFeatureTwoLabel: 'Hot bowl',
  heroFeatureTwoTitle: 'Tonkotsu Ramen',
  heroFeatureTwoImage: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=900&q=80',
  address: business.address,
  hours: business.hours,
  contact: business.contact,
  socials: business.socials.join(' / '),
  messengerUrl: 'https://m.me/sorasips',
  gcashName: business.gcashName,
  gcashMasked: business.gcashMasked,
  minimumOrder: business.minimumOrder,
  enableDineIn: true,
  enablePickup: true,
  enableDelivery: true,
  enableCash: true,
  enableGcashOnline: true,
  enableGcashManual: true,
  onlineClosed: false,
};

function loadSavedStore() {
  try {
    const saved = window.localStorage.getItem(storeSettingsKey);
    return saved ? { ...defaultStore, ...JSON.parse(saved) } : defaultStore;
  } catch {
    return defaultStore;
  }
}

function loadSavedOrders() {
  try {
    const saved = window.localStorage.getItem(orderStateKey);
    return saved ? (JSON.parse(saved) as Order[]) : seedOrders;
  } catch {
    return seedOrders;
  }
}

function loadSavedProducts() {
  try {
    const saved = window.localStorage.getItem(productStateKey);
    return saved ? (JSON.parse(saved) as Product[]) : seedProducts;
  } catch {
    return seedProducts;
  }
}

function loadSavedInventoryLog() {
  try {
    const saved = window.localStorage.getItem(inventoryLogKey);
    return saved ? (JSON.parse(saved) as InventoryLog[]) : [];
  } catch {
    return [];
  }
}

function isTodayManila(isoDate: string) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date(isoDate)) === formatter.format(new Date());
}

function isRevenueOrder(order: Order) {
  return !['Pending', 'Awaiting Payment', 'For Payment Verification', 'Cancelled', 'Refunded'].includes(order.status);
}

function shouldDeductInventory(status: OrderStatus) {
  return ['Confirmed', 'Preparing', 'Ready for Pickup', 'Ready to Serve', 'Out for Delivery', 'Completed'].includes(status);
}

function shouldRestoreInventory(status: OrderStatus) {
  return ['Cancelled', 'Refunded'].includes(status);
}

function productSalesRows(orders: Order[]) {
  const rows = new Map<string, { name: string; category: string; quantity: number; revenue: number }>();
  orders.filter(isRevenueOrder).forEach((order) => {
    order.items.forEach((item) => {
      const row = rows.get(item.product.id) ?? {
        name: item.product.name,
        category: item.product.category,
        quantity: 0,
        revenue: 0,
      };
      row.quantity += item.quantity;
      row.revenue += itemTotal(item);
      rows.set(item.product.id, row);
    });
  });

  return [...rows.values()].sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue);
}

function categorySalesRows(orders: Order[]) {
  const rows = new Map<string, { category: string; quantity: number; revenue: number }>();
  productSalesRows(orders).forEach((product) => {
    const row = rows.get(product.category) ?? { category: product.category, quantity: 0, revenue: 0 };
    row.quantity += product.quantity;
    row.revenue += product.revenue;
    rows.set(product.category, row);
  });

  return [...rows.values()].sort((a, b) => b.revenue - a.revenue);
}

function defaultSelections(product: Product) {
  return Object.fromEntries(product.variants.map((variant) => [variant.id, variant.options[0]?.id ?? '']));
}

function makeOrderNumber() {
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(new Date())
    .replaceAll('-', '');
  const token = crypto.getRandomValues(new Uint16Array(1))[0].toString().padStart(5, '0');
  return `BB-${date}-${token}`;
}

function enabledOrderTypes(store: StoreBrand): OrderType[] {
  return [
    store.enableDineIn ? 'dine_in' : null,
    store.enablePickup ? 'pickup' : null,
    store.enableDelivery ? 'delivery' : null,
  ].filter(Boolean) as OrderType[];
}

function enabledPaymentMethods(store: StoreBrand): PaymentMethod[] {
  return [
    store.enableCash ? 'cash' : null,
    store.enableGcashOnline ? 'gcash_online' : null,
    store.enableGcashManual ? 'gcash_manual' : null,
  ].filter(Boolean) as PaymentMethod[];
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(email.trim());
}

function isValidPhilippineMobile(mobile: string) {
  return /^(09\d{9}|\+639\d{9})$/.test(mobile.replace(/[\s-]/g, ''));
}

function isFilled(value?: string) {
  return Boolean(value?.trim());
}

function validateCheckout(
  cart: CartItem[],
  store: StoreBrand,
  orderType: OrderType,
  paymentMethod: PaymentMethod,
  details: CheckoutDetails,
  deliveryFee: number,
) {
  const errors: string[] = [];
  const totals = calculateTotals(cart, orderType, deliveryFee);

  if (store.onlineClosed) errors.push('Online ordering is temporarily closed.');
  if (cart.length < 1) errors.push('Your cart is empty.');
  if (!enabledOrderTypes(store).includes(orderType)) errors.push(`${displayOrderType(orderType)} is currently disabled.`);
  if (!enabledPaymentMethods(store).includes(paymentMethod)) errors.push('Selected payment method is currently disabled.');
  if (totals.subtotal < store.minimumOrder) errors.push(`Minimum order is ${peso.format(store.minimumOrder)}.`);
  if (!isFilled(details.name)) errors.push('Customer name is required.');

  if (orderType !== 'dine_in') {
    if (!isFilled(details.email)) errors.push('Email address is required.');
    if (details.email && !isValidEmail(details.email)) errors.push('Enter a valid email address.');
    if (!isFilled(details.mobile)) errors.push('Mobile number is required.');
    if (details.mobile && !isValidPhilippineMobile(details.mobile)) errors.push('Enter a valid Philippine mobile number, like 09171234567.');
  }

  if (orderType === 'dine_in' && !isFilled(details.tableNumber)) errors.push('Table number is required for dine-in orders.');
  if (orderType === 'pickup' && !isFilled(details.pickupAt)) errors.push('Preferred pickup date and time is required.');
  if (orderType === 'delivery') {
    if (!isFilled(details.address)) errors.push('Complete delivery address is required.');
    if (!isFilled(details.barangay)) errors.push('Barangay is required.');
    if (!isFilled(details.city)) errors.push('City is required.');
    if (!isFilled(details.landmark)) errors.push('Landmark is required.');
    if (!isFilled(details.deliveryAt)) errors.push('Preferred delivery date and time is required.');
  }

  return errors;
}

function paymentLabel(paymentMethod: PaymentMethod, orderType: OrderType) {
  if (paymentMethod === 'cash') {
    return orderType === 'delivery' ? 'Cash on Delivery' : orderType === 'pickup' ? 'Cash upon Pickup' : 'Cash at Counter';
  }

  return paymentMethod === 'gcash_online' ? 'GCash Online' : 'Manual GCash';
}

function buildMessengerOrderMessage(order: Order, store: StoreBrand) {
  const lines = [
    `New ${displayOrderType(order.orderType)} Order`,
    `Order No: ${order.orderNumber}`,
    `Store: ${store.name}`,
    '',
    'Customer Details',
    `Name: ${order.details.name}`,
    `Email: ${order.details.email ?? ''}`,
    `Mobile: ${order.details.mobile}`,
  ];

  if (order.orderType === 'dine_in') {
    lines.push(`Table: ${order.details.tableNumber}`);
  }

  if (order.orderType === 'pickup') {
    lines.push(`Pickup time: ${order.details.pickupAt}`);
  }

  if (order.orderType === 'delivery') {
    lines.push(
      '',
      'Delivery Details',
      `Address: ${order.details.address}`,
      `Barangay: ${order.details.barangay}`,
      `City: ${order.details.city}`,
      `Landmark: ${order.details.landmark}`,
      `Delivery time: ${order.details.deliveryAt}`,
      `Instructions: ${order.details.deliveryInstructions || 'None'}`,
    );
  }

  lines.push('', 'Order Items');
  order.items.forEach((item) => {
    lines.push(`- ${item.quantity}x ${item.product.name} - ${peso.format(itemTotal(item))}`);
    const selectedVariants = item.product.variants
      .map((variant) => {
        const option = variant.options.find((itemOption) => itemOption.id === item.variantSelections[variant.id]);
        return option ? `${variant.name}: ${option.name}` : '';
      })
      .filter(Boolean);
    const selectedAddons = item.product.addons
      .flatMap((addon) => (item.addonSelections[addon.id] ?? []).map((optionId) => addon.options.find((option) => option.id === optionId)?.name))
      .filter(Boolean);
    if (selectedVariants.length > 0) lines.push(`  Variants: ${selectedVariants.join(', ')}`);
    if (selectedAddons.length > 0) lines.push(`  Add-ons: ${selectedAddons.join(', ')}`);
    if (item.instructions) lines.push(`  Item note: ${item.instructions}`);
  });

  lines.push(
    '',
    'Totals',
    `Subtotal: ${peso.format(order.subtotal)}`,
    `Delivery fee: ${peso.format(order.deliveryFee)}`,
    `Discount: ${peso.format(order.discount)}`,
    `Total: ${peso.format(order.total)}`,
    `Payment: ${paymentLabel(order.paymentMethod, order.orderType)}`,
    `Status: ${order.status}`,
  );

  if (order.details.notes) lines.push('', `Customer notes: ${order.details.notes}`);
  return lines.join('\n');
}

function App() {
  const [mode, setMode] = useState<'shop' | 'admin'>('shop');
  const [store, setStore] = useState<StoreBrand>(() => loadSavedStore());
  const [productList, setProductList] = useState<Product[]>(() => loadSavedProducts());
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [menuFilter, setMenuFilter] = useState('all');
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [customerPage, setCustomerPage] = useState<'shop' | 'confirmation'>('shop');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>(() => loadSavedOrders());
  const [latestOrder, setLatestOrder] = useState<Order | null>(null);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [trackingName, setTrackingName] = useState('');

  const categories = useMemo(() => ['All', ...new Set(productList.map((product) => product.category))], [productList]);

  const filteredProducts = productList.filter((product) => {
    const categoryMatch = category === 'All' || product.category === category;
    const textMatch = `${product.name} ${product.description}`.toLowerCase().includes(query.toLowerCase());
    const filterMatch =
      menuFilter === 'all' ||
      (menuFilter === 'available' && product.available && product.stock > 0) ||
      (menuFilter === 'featured' && product.featured) ||
      (menuFilter === 'promo' && Boolean(product.promoPrice));
    return categoryMatch && textMatch && filterMatch;
  });

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const trackedOrder = orders.find(
    (order) =>
      order.orderNumber.toLowerCase() === trackingNumber.trim().toLowerCase() &&
      order.details.name.trim().toLowerCase() === trackingName.trim().toLowerCase(),
  );

  useEffect(() => {
    if (latestOrder) return;
    const savedLatestOrderNumber = window.localStorage.getItem(latestOrderNumberKey);
    if (!savedLatestOrderNumber) return;
    const savedOrder = orders.find((order) => order.orderNumber === savedLatestOrderNumber);
    if (!savedOrder) return;

    setLatestOrder(savedOrder);
    setTrackingNumber(savedOrder.orderNumber);
    setTrackingName(savedOrder.details.name);
    setCustomerPage('confirmation');
  }, [latestOrder, orders]);

  useEffect(() => {
    if (customerPage !== 'confirmation' || !latestOrder) return undefined;

    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeÛ¾;æÚ$z{-®éÜj×–ç6–v‡BÖ6&B#à¢ÆF—b6Æ74æÖSÒ&–ç6–v‡B×F—FÆR#à¢Å6¶vR6—¦S×³‡Òóà¢Æƒ3å6ÆW2'’6FVv÷'“Âöƒ3à¢ÂöF—cà¢ÆF—b6Æ74æÖSÒ'&W÷'BÖÆ—7B#à¢¶6FVv÷'•&÷w2æÆVæwF‚âò€¢6FVv÷'•&÷w2æÖ‚‡&÷r’Óâ€¢ÆF—b¶W“×·&÷ræ6FVv÷'—Óà¢Ç7ãç·&÷ræ6FVv÷'—ÓÂ÷7ãà¢Ç7G&öæsç·&÷rçVçF—G—Ò6öÆCÂ÷7G&öæsà¢Ç6ÖÆÃç·W6òæf÷&ÖB‡&÷rç&WfVçVR—ÓÂ÷6ÖÆÃà¢ÂöF—cà¢’¢’¢€¢Çäæò6FVv÷'’6ÆW2f÷"F†—2W&–öBãÂ÷à¢—Ğ¢ÂöF—cà¢Â÷6V7F–öãà ¢Ç6V7F–öâ6Æ74æÖSÒ&–ç6–v‡BÖ6&B#à¢ÆF—b6Æ74æÖSÒ&–ç6–v‡B×F—FÆR#à¢Å7F"6—¦S×³‡Òóà¢Æƒ3ä&W7BæBÆV7B6VÆÆW'3Âöƒ3à¢ÂöF—cà¢ÆF—b6Æ74æÖSÒ'&æ²ÖÆ—7B#à¢·&öGV7E&÷w2ç6Æ–6RƒÂB’æÖ‚‡&öGV7BÂ–æFW‚’Óâ€¢ÆF—b¶W“×·&öGV7BææÖWÓà¢Ç7ãç¶–æFW‚²ÓÂ÷7ãà¢Ç7G&öæsç·&öGV7BææÖWÓÂ÷7G&öæsà¢Ç6ÖÆÃç·&öGV7BçVçF—G—Ò6öÆB+r·W6òæf÷&ÖB‡&öGV7Bç&WfVçVR—ÓÂ÷6ÖÆÃà¢ÂöF—cà¢’—Ğ¢·&öGV7E&÷w2æÆVæwF‚ÓÓÒbbÇäæò6öÆB&öGV7G2–WBãÂ÷çĞ¢¶ÆV7E6VÆÆW'2æÖ‚‡&öGV7B’Óâ€¢ÆF—b¶W“×·&öGV7BææÖWÓà¢Ç7ããÂ÷7ãà¢Ç7G&öæsç·&öGV7BææÖWÓÂ÷7G&öæsà¢Ç6ÖÆÃäÆV7B6VÆÆW"+r·&öGV7Bæ6FVv÷'—ÓÂ÷6ÖÆÃà¢ÂöF—cà¢’—Ğ¢ÂöF—cà¢Â÷6V7F–öãà¢ÂöF—cà¢ÆF—b6Æ74æÖSÒ'&–çB×&W÷'B#à¢Ä6ÆVæF$6Æö6²óà¢Ç7ãå&W÷'BW&–öBW6W26–ôÖæ–ÆFFW2â–â7W&6R&öGV7F–öâÂF†W6R6Æ7VÆF–öç26†÷VÆBÖ÷fR–çFò&W÷'F–ærf–Ww2õ%72f÷"6V7W&VB6W'fW"×6–FRF÷FÇ2ãÂ÷7ãà¢ÂöF—cà¢ÂöF—cà¢“°§Ğ ¦gVæ7F–öâ6WGF–æw4FÖ–â‡°¢7F÷&RÀ¢6WE7F÷&RÀ§Ó¢°¢7F÷&S¢7F÷&T'&æC°¢6WE7F÷&S¢‡7F÷&S¢7F÷&T'&æB’Óâfö–C°§Ò’°¢6öç7B¶G&gBÂ6WDG&gEÒÒW6U7FFSÅ7F÷&T'&æCâ‡7F÷&R“°¢6öç7B·6fVBÂ6WE6fVEÒÒW6U7FFR†fÇ6R“°¢6öç7B¶W'&÷'2Â6WDW'&÷'5ÒÒW6U7FFSÇ7G&–æuµÓâ…µÒ“°¢6öç7B6WGF–æw5F'2Ò°¢²–C¢v–FVçF—G’rÂÆ&VÃ¢t–FVçF—G’rÂ–6öã¢6WGF–æw2ÒÀ¢²–C¢v'W6–æW72rÂÆ&VÃ¢t'W6–æW72rÂ–6öã¢Ö–âÒÀ¢²–C¢v÷&FW&–ærrÂÆ&VÃ¢t÷&FW&–ærrÂ–6öã¢G'V6²ÒÀ¢²–C¢w–ÖVçG2rÂÆ&VÃ¢u–ÖVçG2rÂ–6öã¢vÆÆWD6&G2ÒÀ¢²–C¢v†W&òrÂÆ&VÃ¢t†W&ò6&G2rÂ–6öã¢7F"ÒÀ¢Ò26öç7C°¢6öç7B·6WGF–æw5F"Â6WE6WGF–æw5F%ÒÒW6U7FFSÂ‡G—Vöb6WGF–æw5F'2•¶çVÖ&W%Õ²v–BuÓâ‚v–FVçF—G’r“° ¢gVæ7F–öâWFFTG&gB‡WFFS¢'F–ÃÅ7F÷&T'&æCâ’°¢6WDG&gB‚†7W'&VçB’Óâ‡²ââæ7W'&VçBÂââçWFFRÒ’“°¢6WE6fVB†fÇ6R“°¢6WDW'&÷'2…µÒ“°¢Ğ ¢gVæ7F–öâ†æFÆTÆövõWÆöB†f–ÆSó¢f–ÆR’°¢–b‚f–ÆR’&WGW&ã°¢6öç7B&VFW"ÒæWrf–ÆU&VFW"‚“°¢&VFW"æöæÆöBÒ‚’Óâ°¢6WDG&gB‚†7W'&VçB’Óâ‡²ââæ7W'&VçBÂÆövô–ÖvS¢7G&–ær‡&VFW"ç&W7VÇB’Ò’“°¢6WE6fVB†fÇ6R“°¢Ó°¢&VFW"ç&VD4FFU$Â†f–ÆR“°¢Ğ ¢gVæ7F–öâ6fU6WGF–æw2‚’°¢6öç7BfÆ–FF–öäW'&÷'3¢7G&–æuµÒÒµÓ°¢–b‚G&gBææÖRçG&–Ò‚’’fÆ–FF–öäW'&÷'2çW6‚‚t'W6–æW72æÖR—2&WV—&VBâr“°¢–b‚G&gBæÆövòçG&–Ò‚’’fÆ–FF–öäW'&÷'2çW6‚‚tÆövòFW‡B—2&WV—&VBâr“°¢–b‚G&gBçFvÆ–æRçG&–Ò‚’’fÆ–FF–öäW'&÷'2çW6‚‚u7F÷&RFvÆ–æR—2&WV—&VBâr“°¢–b‚G&gBæFG&W72çG&–Ò‚’’fÆ–FF–öäW'&÷'2çW6‚‚tFG&W72—2&WV—&VBâr“°¢–b‚G&gBæ†÷W'2çG&–Ò‚’’fÆ–FF–öäW'&÷'2çW6‚‚u7F÷&R†÷W'2&R&WV—&VBâr“°¢–b‚—5fÆ–E†–Æ—–æTÖö&–ÆR†G&gBæ6öçF7B’’fÆ–FF–öäW'&÷'2çW6‚‚uW6RfÆ–B†–Æ—–æR6öçF7BçVÖ&W"ÂÆ–¶R³c3“s#3CScr÷"“s#3CScrâr“°¢–b†G&gBæÖW76VævW%W&ÂçG&–Ò‚’bbõæ‡GG3ó¥ÂõÂòâ²ö’çFW7B†G&gBæÖW76VævW%W&ÂçG&–Ò‚’’’fÆ–FF–öäW'&÷'2çW6‚‚tÖW76VævW"ôf6V&öö²Æ–æ²×W7B7F'Bv—F‚‡GG¢òò÷"‡GG3¢òòâr“°¢–b†G&gBæÖ–æ–×VÔ÷&FW"Â’fÆ–FF–öäW'&÷'2çW6‚‚tÖ–æ–×VÒ÷&FW"6ææ÷B&RæVvF—fRâr“°¢–b‚G&gBæVæ&ÆTF–æT–âbbG&gBæVæ&ÆU–6·WbbG&gBæVæ&ÆTFVÆ—fW'’’fÆ–FF–öäW'&÷'2çW6‚‚tVæ&ÆRBÆV7BöæR÷&FW"G—Râr“°¢–b‚G&gBæVæ&ÆT66‚bbG&gBæVæ&ÆTv66„öæÆ–æRbbG&gBæVæ&ÆTv66„ÖçVÂ’fÆ–FF–öäW'&÷'2çW6‚‚tVæ&ÆRBÆV7BöæR–ÖVçBÖWF†öBâr“°¢–b‚†G&gBæVæ&ÆTv66„ÖçVÂÇÂG&gBæVæ&ÆTv66„öæÆ–æR’bbG&gBæv66„æÖRçG&–Ò‚’’fÆ–FF–öäW'&÷'2çW6‚‚tt66‚66÷VçBæÖR—2&WV—&VBv†Vât66‚—2Væ&ÆVBâr“°¢–b‚†G&gBæVæ&ÆTv66„ÖçVÂÇÂG&gBæVæ&ÆTv66„öæÆ–æR’bbG&gBæv66„Ö6¶VBçG&–Ò‚’’fÆ–FF–öäW'&÷'2çW6‚‚tÖ6¶VBt66‚çVÖ&W"—2&WV—&VBv†Vât66‚—2Væ&ÆVBâr“° ¢–b‡fÆ–FF–öäW'&÷'2æÆVæwF‚â’°¢6WDW'&÷'2‡fÆ–FF–öäW'&÷'2“°¢&WGW&ã°¢Ğ ¢6WE7F÷&R†G&gB“°¢6WDW'&÷'2…µÒ“°¢6WE6fVB‡G'VR“°¢v–æF÷rç6WEF–ÖV÷WB‚‚’Óâ6WE6fVB†fÇ6R’Â##“°¢Ğ ¢&WGW&â€¢ÆF—b6Æ74æÖSÒ&FÖ–â×6V7F–öâ6WGF–æw2Öw&–B#à¢ÆF—b6Æ74æÖSÒ&FÖ–â×F—FÆR×&÷r#à¢Æƒ#å7—7FVÒ6WGF–æw3Âöƒ#à¢Æ'WGFöâ6Æ74æÖSÒ'6fRÖ'WGFöâ"öä6Æ–6³×·6fU6WGF–æw7Óà¢Å6fR6—¦S×³gÒóâ6fR6†ævW0¢Âö'WGFöãà¢ÂöF—cà¢·6fVBbb€¢ÆF—b6Æ74æÖSÒ'6fVBÖ&ææW"#à¢Ä6†V6´6—&6ÆS"6—¦S×³‡Òóâ7F÷&R6WGF–æw26fVBæBÆ–VBFòF†R7W7FöÖW"vV'6—FRà¢ÂöF—cà¢—Ğ¢¶W'&÷'2æÆVæwF‚âbb€¢ÆF—b6Æ74æÖSÒ'fÆ–FF–öâ×æVÂ"&öÆSÒ&ÆW'B#à¢Ç7G&öæså6WGF–æw2æVVBGFVçF–öã£Â÷7G&öæsà¢¶W'&÷'2æÖ‚†W'&÷"’Óâ€¢Ç7â¶W“×¶W'&÷'Óç¶W'&÷'ÓÂ÷7ãà¢’—Ğ¢ÂöF—cà¢—Ğ ¢ÆF—b6Æ74æÖSÒ'6WGF–æw2×F'2"&–ÖÆ&VÃÒ%6WGF–æw26V7F–öç2#à¢·6WGF–æw5F'2æÖ‚†VçG'’’Óâ°¢6öç7B–6öâÒVçG'’æ–6öã°¢&WGW&â€¢Æ'WGFöâ6Æ74æÖS×·6WGF–æw5F"ÓÓÒVçG'’æ–Bòv7F—fRr¢rwÒöä6Æ–6³×²‚’Óâ6WE6WGF–æw5F"†VçG'’æ–B—Ò¶W“×¶VçG'’æ–GÓà¢Ä–6öâ6—¦S×³gÒóâ¶VçG'’æÆ&VÇĞ¢Âö'WGFöãà¢“°¢Ò—Ğ¢ÂöF—cà ¢·6WGF–æw5F"ÓÓÒv–FVçF—G’rbbÆF—b6Æ74æÖSÒ'6WGF–æw2Ö6&B#à¢ÆF—b6Æ74æÖSÒ'6WGF–æw2Ö6&B×F—FÆR#à¢Å6WGF–æw26—¦S×³‡Òóà¢ÆF—cà¢Ç7G&öæså7F÷&R–FVçF—G“Â÷7G&öæsà¢Ç7ãåF†W6RFWF–Ç2V"–âF†R†VFW"Â†W&òÂæBfö÷FW"ãÂ÷7ãà¢ÂöF—cà¢ÂöF—cà¢ÆF—b6Æ74æÖSÒ'6WGF–æw2Öf–VÆG2GvòÖ6öÇVÖâ#à¢ÆÆ&VÃà¢'W6–æW72æÖP¢Æ–çWBfÇVS×¶G&gBææÖWÒöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²æÖS¢WfVçBçF&vWBçfÇVRÒ—Ò&WV—&VBóà¢ÂöÆ&VÃà¢ÆÆ&VÃà¢ÆövòFW‡@¢Æ–çWBÖ„ÆVæwFƒ×³‡ÒfÇVS×¶G&gBæÆöv÷Òöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²Æövó¢WfVçBçF&vWBçfÇVRçFõWW$66R‚’Ò—Ò&WV—&VBóà¢ÂöÆ&VÃà¢ÆÆ&VÂ6Æ74æÖSÒ'v–FRÖf–VÆB#à¢7F÷&RFvÆ–æP¢ÇFW‡F&V&÷w3×³7ÒfÇVS×¶G&gBçFvÆ–æWÒöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²FvÆ–æS¢WfVçBçF&vWBçfÇVRÒ—Ò&WV—&VBóà¢ÂöÆ&VÃà¢ÆÆ&VÂ6Æ74æÖSÒ'v–FRÖf–VÆB#à¢WÆöBÆövğ¢Æ–çWBG—SÒ&f–ÆR"66WCÒ&–ÖvRò¢"öä6†ævS×²†WfVçB’Óâ†æFÆTÆövõWÆöB†WfVçBçF&vWBæf–ÆW3òå³Ò—Òóà¢ÂöÆ&VÃà¢ÂöF—cà¢ÆF—b6Æ74æÖSÒ&Æövò×&Wf–Wr#à¢ÄÆövôÖ&²7F÷&S×¶G&gGÒóà¢Ç7ãäÆ—fRÆövò&Wf–WsÂ÷7ãà¢ÂöF—cà¢ÂöF—cçĞ ¢·6WGF–æw5F"ÓÓÒv'W6–æW72rbbÆF—b6Æ74æÖSÒ'6WGF–æw2Ö6&B#à¢ÆF—b6Æ74æÖSÒ'6WGF–æw2Ö6&B×F—FÆR#à¢ÄÖ–â6—¦S×³‡Òóà¢ÆF—cà¢Ç7G&öæsä'W6–æW72–æf÷&ÖF–öãÂ÷7G&öæsà¢Ç7ãå6fVBfÇVW2WFFRF†R7W7FöÖW"vV'6—FRfö÷FW"ãÂ÷7ãà¢ÂöF—cà¢ÂöF—cà¢ÆF—b6Æ74æÖSÒ'6WGF–æw2Öf–VÆG2GvòÖ6öÇVÖâ#à¢ÆÆ&VÂ6Æ74æÖSÒ'v–FRÖf–VÆB#à¢FG&W70¢Æ–çWBfÇVS×¶G&gBæFG&W77Òöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²FG&W73¢WfVçBçF&vWBçfÇVRÒ—Ò&WV—&VBóà¢ÂöÆ&VÃà¢ÆÆ&VÃà¢7F÷&R†÷W'0¢Æ–çWBfÇVS×¶G&gBæ†÷W'7Òöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²†÷W'3¢WfVçBçF&vWBçfÇVRÒ—Ò&WV—&VBóà¢ÂöÆ&VÃà¢ÆÆ&VÃà¢6öçF7BçVÖ&W ¢Æ–çWBG—SÒ'FVÂ"fÇVS×¶G&gBæ6öçF7GÒöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²6öçF7C¢WfVçBçF&vWBçfÇVRÒ—Ò&WV—&VBóà¢ÂöÆ&VÃà¢ÆÆ&VÂ6Æ74æÖSÒ'v–FRÖf–VÆB#à¢6ö6–ÂÆ–æ·0¢Æ–çWBfÇVS×¶G&gBç6ö6–Ç7Òöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²6ö6–Ç3¢WfVçBçF&vWBçfÇVRÒ—ÒÆ6V†öÆFW#Ò$f6V&öö²ò–ç7Fw&ÒòF–µFö²"óà¢ÂöÆ&VÃà¢ÆÆ&VÂ6Æ74æÖSÒ'v–FRÖf–VÆB#à¢ÖW76VævW"÷"f6V&öö²÷&FW"Æ–æ°¢Æ–çW@¢G—SÒ'W&Â ¢fÇVS×¶G&gBæÖW76VævW%W&ÇĞ¢öä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²ÖW76VævW%W&Ã¢WfVçBçF&vWBçfÇVRÒ—Ğ¢Æ6V†öÆFW#Ò&‡GG3¢òöÒæÖR÷–÷W'vR ¢óà¢ÂöÆ&VÃà¢ÂöF—cà¢ÂöF—cçĞ ¢·6WGF–æw5F"ÓÓÒv÷&FW&–ærrbbÆF—b6Æ74æÖSÒ'6WGF–æw2Ö6&B#à¢ÆF—b6Æ74æÖSÒ'6WGF–æw2Ö6&B×F—FÆR#à¢ÅG'V6²6—¦S×³‡Òóà¢ÆF—cà¢Ç7G&öæsä÷&FW&–ær6öçG&öÇ3Â÷7G&öæsà¢Ç7ãåGW&â7W7FöÖW"÷&FW"G—W2öâ÷"öfb–ç7FçFÇ’ãÂ÷7ãà¢ÂöF—cà¢ÂöF—cà¢ÆF—b6Æ74æÖSÒ'6WGF–æw2Öf–VÆG2GvòÖ6öÇVÖâ#à¢ÆÆ&VÃà¢Ö–æ–×VÒ÷&FW ¢Æ–çW@¢G—SÒ&çVÖ&W" ¢Ö–ãÒ# ¢fÇVS×¶G&gBæÖ–æ–×VÔ÷&FW'Ğ¢öä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²Ö–æ–×VÔ÷&FW#¢çVÖ&W"†WfVçBçF&vWBçfÇVR’ÇÂÒ—Ğ¢óà¢ÂöÆ&VÃà¢ÆÆ&VÂ6Æ74æÖSÒ&6†V6²×&÷r7G&öær×FövvÆR#à¢Æ–çWBG—SÒ&6†V6¶&÷‚"6†V6¶VC×¶G&gBæöæÆ–æT6Æ÷6VGÒöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²öæÆ–æT6Æ÷6VC¢WfVçBçF&vWBæ6†V6¶VBÒ—Òóà¢FV×÷&&–Ç’6Æ÷6RöæÆ–æR÷&FW&–æp¢ÂöÆ&VÃà¢ÂöF—cà¢ÆF—b6Æ74æÖSÒ'6WGF–æw2×FövvÆRÖw&–B#à¢ÅFövvÆT6&B6†V6¶VC×¶G&gBæVæ&ÆTF–æT–çÒ–6öã×³Å&V6V—EFW‡B6—¦S×³‡ÒóçÒF—FÆSÒ$F–æRÖ–â"&öG“Ò%6†÷rF–æRÖ–â6†V6¶÷WBâ"öä6†ævS×²†Væ&ÆTF–æT–â’ÓâWFFTG&gB‡²Væ&ÆTF–æT–âÒ—Òóà¢ÅFövvÆT6&B6†V6¶VC×¶G&gBæVæ&ÆU–6·WÒ–6öã×³Å6†÷–æt&r6—¦S×³‡ÒóçÒF—FÆSÒ%–6·W"&öG“Ò$ÆÆ÷r–6·W÷&FW'2â"öä6†ævS×²†Væ&ÆU–6·W’ÓâWFFTG&gB‡²Væ&ÆU–6·WÒ—Òóà¢ÅFövvÆT6&B6†V6¶VC×¶G&gBæVæ&ÆTFVÆ—fW'—Ò–6öã×³ÅG'V6²6—¦S×³‡ÒóçÒF—FÆSÒ$FVÆ—fW'’"&öG“Ò$ÆÆ÷rFVÆ—fW'’÷&FW'2â"öä6†ævS×²†Væ&ÆTFVÆ—fW'’’ÓâWFFTG&gB‡²Væ&ÆTFVÆ—fW'’Ò—Òóà¢ÂöF—cà¢ÂöF—cçĞ ¢·6WGF–æw5F"ÓÓÒw–ÖVçG2rbbÆF—b6Æ74æÖSÒ'6WGF–æw2Ö6&B#à¢ÆF—b6Æ74æÖSÒ'6WGF–æw2Ö6&B×F—FÆR#à¢ÅvÆÆWD6&G26—¦S×³‡Òóà¢ÆF—cà¢Ç7G&öæså–ÖVçBÖWF†öG3Â÷7G&öæsà¢Ç7ãäF—6&ÆVBÖWF†öG2&R†–FFVâg&öÒ7W7FöÖW"6†V6¶÷WBãÂ÷7ãà¢ÂöF—cà¢ÂöF—cà¢ÆF—b6Æ74æÖSÒ'6WGF–æw2×FövvÆRÖw&–B#à¢ÅFövvÆT6&B6†V6¶VC×¶G&gBæVæ&ÆT66‡Ò–6öã×³ÅvÆÆWD6&G26—¦S×³‡ÒóçÒF—FÆSÒ$66‚"&öG“Ò$66‚B6÷VçFW"Â–6·WÂ÷"FVÆ—fW'’â"öä6†ævS×²†Væ&ÆT66‚’ÓâWFFTG&gB‡²Væ&ÆT66‚Ò—Òóà¢ÅFövvÆT6&B6†V6¶VC×¶G&gBæVæ&ÆTv66„öæÆ–æWÒ–6öã×³Ä7&VF—D6&B6—¦S×³‡ÒóçÒF—FÆSÒ$t66‚öæÆ–æR"&öG“Ò%&W&VBf÷"vFWv’FW7BÖöFRâ"öä6†ævS×²†Væ&ÆTv66„öæÆ–æR’ÓâWFFTG&gB‡²Væ&ÆTv66„öæÆ–æRÒ—Òóà¢ÅFövvÆT6&B6†V6¶VC×¶G&gBæVæ&ÆTv66„ÖçVÇÒ–6öã×³ÅWÆöB6—¦S×³‡ÒóçÒF—FÆSÒ$ÖçVÂt66‚"&öG“Ò%6†÷r"æB&ööbWÆöBâ"öä6†ævS×²†Væ&ÆTv66„ÖçVÂ’ÓâWFFTG&gB‡²Væ&ÆTv66„ÖçVÂÒ—Òóà¢ÂöF—cà¢ÆF—b6Æ74æÖSÒ'6WGF–æw2Öf–VÆG2GvòÖ6öÇVÖâ#à¢ÆÆ&VÃà¢t66‚66÷VçBæÖP¢Æ–çWBfÇVS×¶G&gBæv66„æÖWÒöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²v66„æÖS¢WfVçBçF&vWBçfÇVRÒ—Òóà¢ÂöÆ&VÃà¢ÆÆ&VÃà¢Ö6¶VBt66‚çVÖ&W ¢Æ–çWBfÇVS×¶G&gBæv66„Ö6¶VGÒöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²v66„Ö6¶VC¢WfVçBçF&vWBçfÇVRÒ—ÒÆ6V†öÆFW#Ò#“r¢¢¢CScr"óà¢ÂöÆ&VÃà¢ÂöF—cà¢ÂöF—cçĞ ¢·6WGF–æw5F"ÓÓÒv†W&òrbb€¢ÆF—b6Æ74æÖSÒ'6WGF–æw2Ö6&B#à¢ÆF—b6Æ74æÖSÒ'6WGF–æw2Ö6&B×F—FÆR#à¢Å7F"6—¦S×³‡Òóà¢ÆF—cà¢Ç7G&öæsä†W&òfVGW&R6&G3Â÷7G&öæsà¢Ç7ãä7W7FöÖ—¦RF†RGvòfVGW&VB6&G26†÷vâöâF†R7W7FöÖW"†öÖWvRãÂ÷7ãà¢ÂöF—cà¢ÂöF—cà¢ÆF—b6Æ74æÖSÒ&†W&ò×6WGF–æw2Öw&–B#à¢ÆF—b6Æ74æÖSÒ&†W&ò×6WGF–æw2×&Wf–Wr#à¢ÆF—b6Æ74æÖSÒ&F—6‚Ö6&B"7G–ÆS×·²rÒÖF—6‚Ö–ÖvRs¢W&Â‚"G¶G&gBæ†W&ôfVGW&TöæT–ÖvWÒ"–Ò2555&÷W'F–W7Óà¢Ç7ãç¶G&gBæ†W&ôfVGW&TöæTÆ&VÂÇÂtÆ&VÂwÓÂ÷7ãà¢Ç7G&öæsç¶G&gBæ†W&ôfVGW&TöæUF—FÆRÇÂtfVGW&RF—FÆRwÓÂ÷7G&öæsà¢ÂöF—cà¢ÆF—b6Æ74æÖSÒ'6WGF–æw2Öf–VÆG2#à¢ÆÆ&VÃà¢f—'7B6&BÆ&VÀ¢Æ–çWBfÇVS×¶G&gBæ†W&ôfVGW&TöæTÆ&VÇÒöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²†W&ôfVGW&TöæTÆ&VÃ¢WfVçBçF&vWBçfÇVRÒ—Òóà¢ÂöÆ&VÃà¢ÆÆ&VÃà¢f—'7B6&BF—FÆP¢Æ–çWBfÇVS×¶G&gBæ†W&ôfVGW&TöæUF—FÆWÒöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²†W&ôfVGW&TöæUF—FÆS¢WfVçBçF&vWBçfÇVRÒ—Òóà¢ÂöÆ&VÃà¢ÆÆ&VÃà¢f—'7B6&B–ÖvRU$À¢Æ–çWBfÇVS×¶G&gBæ†W&ôfVGW&TöæT–ÖvWÒöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²†W&ôfVGW&TöæT–ÖvS¢WfVçBçF&vWBçfÇVRÒ—Òóà¢ÂöÆ&VÃà¢ÂöF—cà¢ÂöF—cà¢ÆF—b6Æ74æÖSÒ&†W&ò×6WGF–æw2×&Wf–Wr#à¢ÆF—b6Æ74æÖSÒ&F—6‚Ö6&B"7G–ÆS×·²rÒÖF—6‚Ö–ÖvRs¢W&Â‚"G¶G&gBæ†W&ôfVGW&UGvô–ÖvWÒ"–Ò2555&÷W'F–W7Óà¢Ç7ãç¶G&gBæ†W&ôfVGW&UGvôÆ&VÂÇÂtÆ&VÂwÓÂ÷7ãà¢Ç7G&öæsç¶G&gBæ†W&ôfVGW&UGvõF—FÆRÇÂtfVGW&RF—FÆRwÓÂ÷7G&öæsà¢ÂöF—cà¢ÆF—b6Æ74æÖSÒ'6WGF–æw2Öf–VÆG2#à¢ÆÆ&VÃà¢6V6öæB6&BÆ&VÀ¢Æ–çWBfÇVS×¶G&gBæ†W&ôfVGW&UGvôÆ&VÇÒöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²†W&ôfVGW&UGvôÆ&VÃ¢WfVçBçF&vWBçfÇVRÒ—Òóà¢ÂöÆ&VÃà¢ÆÆ&VÃà¢6V6öæB6&BF—FÆP¢Æ–çWBfÇVS×¶G&gBæ†W&ôfVGW&UGvõF—FÆWÒöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²†W&ôfVGW&UGvõF—FÆS¢WfVçBçF&vWBçfÇVRÒ—Òóà¢ÂöÆ&VÃà¢ÆÆ&VÃà¢6V6öæB6&B–ÖvRU$À¢Æ–çWBfÇVS×¶G&gBæ†W&ôfVGW&UGvô–ÖvWÒöä6†ævS×²†WfVçB’ÓâWFFTG&gB‡²†W&ôfVGW&UGvô–ÖvS¢WfVçBçF&vWBçfÇVRÒ—Òóà¢ÂöÆ&VÃà¢ÂöF—cà¢ÂöF—cà¢ÂöF—cà¢ÂöF—cà¢—Ğ¢ÂöF—cà¢“°§Ğ ¦gVæ7F–öâFövvÆT6&B‡°¢6†V6¶VBÀ¢–6öâÀ¢F—FÆRÀ¢&öG’À¢öä6†ævRÀ§Ó¢°¢6†V6¶VC¢&ööÆVã°¢–6öã¢¥5‚äVÆVÖVçC°¢F—FÆS¢7G&–æs°¢&öG“¢7G&–æs°¢öä6†ævS¢†6†V6¶VC¢&ööÆVâ’Óâfö–C°§Ò’°¢&WGW&â€¢ÆÆ&VÂ6Æ74æÖS×¶6†V6¶VBòwFövvÆRÖ6&B7F—fRr¢wFövvÆRÖ6&BwÓà¢Æ–çWBG—SÒ&6†V6¶&÷‚"6†V6¶VC×¶6†V6¶VGÒöä6†ævS×²†WfVçB’Óâöä6†ævR†WfVçBçF&vWBæ6†V6¶VB—Òóà¢Ç7â6Æ74æÖSÒ'FövvÆRÖ–6öâ#ç¶–6öçÓÂ÷7ãà¢Ç7G&öæsç·F—FÆWÓÂ÷7G&öæsà¢Ç6ÖÆÃç¶&öG—ÓÂ÷6ÖÆÃà¢ÆVÓç¶6†V6¶VBòtVæ&ÆVBr¢tF—6&ÆVBwÓÂöVÓà¢ÂöÆ&VÃà¢“°§Ğ ¦W‡÷'B²Ó°