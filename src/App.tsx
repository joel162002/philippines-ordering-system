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
  Eye,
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

function statusesForOrderType(orderType: OrderType): OrderStatus[] {
  const shared: OrderStatus[] = [
    'Pending',
    'Confirmed',
    'Preparing',
  ];
  const fulfillment: Record<OrderType, OrderStatus[]> = {
    dine_in: ['Ready to Serve'],
    pickup: ['Ready for Pickup'],
    delivery: ['Out for Delivery'],
  };
  return [...shared, ...fulfillment[orderType], 'Completed', 'Cancelled', 'Refunded'];
}

function statusClassName(status: OrderStatus) {
  return status.toLowerCase().replaceAll(' ', '-');
}

const adminTabs = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', icon: ClipboardList },
  { id: 'products', label: 'Products', icon: Package },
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
  logoImage: '/sora-logo.svg',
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

function enabledPaymentMethodsForOrderType(store: StoreBrand, orderType: OrderType): PaymentMethod[] {
  const methods = enabledPaymentMethods(store);
  if (orderType === 'dine_in') return methods;
  return methods.filter((method) => method !== 'cash');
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

function isPositiveInteger(value?: string) {
  const trimmed = value?.trim() ?? '';
  return /^\d+$/.test(trimmed) && Number(trimmed) > 0;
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
  if (!enabledPaymentMethodsForOrderType(store, orderType).includes(paymentMethod)) {
    errors.push(
      orderType === 'pickup'
        ? 'Pickup orders require payment first. Cash upon pickup is not available.'
        : orderType === 'delivery'
          ? 'Delivery orders require payment first or payment arranged through the store Facebook page.'
          : 'Selected payment method is currently disabled.',
    );
  }
  if (totals.subtotal < store.minimumOrder) errors.push(`Minimum order is ${peso.format(store.minimumOrder)}.`);
  if (!isFilled(details.name)) errors.push('Customer name is required.');

  if (orderType !== 'dine_in') {
    if (!isFilled(details.email)) errors.push('Email address is required.');
    if (details.email && !isValidEmail(details.email)) errors.push('Enter a valid email address.');
    if (!isFilled(details.mobile)) errors.push('Mobile number is required.');
    if (details.mobile && !isValidPhilippineMobile(details.mobile)) errors.push('Enter a valid Philippine mobile number, like 09171234567.');
  }

  if (orderType === 'dine_in' && !isPositiveInteger(details.tableNumber)) errors.push('Table number must be a positive whole number.');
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
    return orderType === 'dine_in' ? 'Cash at Counter' : 'Pay First';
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
  const [cartClosing, setCartClosing] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutClosing, setCheckoutClosing] = useState(false);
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
      (menuFilter === 'available' && product.available) ||
      (menuFilter === 'featured' && product.featured) ||
      (menuFilter === 'promo' && Boolean(product.promoPrice));
    return categoryMatch && textMatch && filterMatch;
  });

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const trackedOrder = orders.find(
    (order) =>
      order.orderType === 'delivery' &&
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
    if (savedOrder.orderType === 'delivery') {
      setTrackingNumber(savedOrder.orderNumber);
      setTrackingName(savedOrder.details.name);
    }
    setCustomerPage('confirmation');
  }, [latestOrder, orders]);

  useEffect(() => {
    if (customerPage !== 'confirmation' || latestOrder?.orderType !== 'delivery') return undefined;

    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [customerPage, latestOrder]);

  useEffect(() => {
    window.localStorage.setItem(storeSettingsKey, JSON.stringify(store));
  }, [store]);

  useEffect(() => {
    window.localStorage.setItem(orderStateKey, JSON.stringify(orders));
  }, [orders]);

  useEffect(() => {
    window.localStorage.setItem(productStateKey, JSON.stringify(productList));
  }, [productList]);

  function addToCart(product: Product) {
    if (!product.available) return;
    const cartItem: CartItem = {
      cartId: `${product.id}-${Date.now()}`,
      product,
      quantity: 1,
      variantSelections: defaultSelections(product),
      addonSelections: {},
      instructions: '',
    };
    setCart((items) => [...items, cartItem]);
    setCartOpen(true);
  }

  function updateCartItem(cartId: string, update: Partial<CartItem>) {
    setCart((items) => items.map((item) => (item.cartId === cartId ? { ...item, ...update } : item)));
  }

  function removeCartItem(cartId: string) {
    setCart((items) => items.filter((item) => item.cartId !== cartId));
  }

  function submitOrder(orderType: OrderType, paymentMethod: PaymentMethod, details: CheckoutDetails, deliveryFee: number) {
    const errors = validateCheckout(cart, store, orderType, paymentMethod, details, deliveryFee);
    if (errors.length > 0) return errors;

    const totals = calculateTotals(cart, orderType, deliveryFee);
    const paymentStatus =
      paymentMethod === 'gcash_manual' ? 'for_verification' : paymentMethod === 'gcash_online' ? 'awaiting_gateway' : 'unpaid';
    const status =
      paymentMethod === 'gcash_manual'
        ? 'For Payment Verification'
        : paymentMethod === 'gcash_online'
          ? 'Awaiting Payment'
          : 'Pending';
    const order: Order = {
      id: crypto.randomUUID(),
      orderNumber: makeOrderNumber(),
      orderType,
      paymentMethod,
      paymentStatus,
      status,
      details,
      items: cart,
      createdAt: new Date().toISOString(),
      ...totals,
    };
    setOrders((current) => [order, ...current]);
    setLatestOrder(order);
    window.localStorage.setItem(latestOrderNumberKey, order.orderNumber);
    if (order.orderType === 'delivery') {
      setTrackingNumber(order.orderNumber);
      setTrackingName(order.details.name);
    } else {
      setTrackingNumber('');
      setTrackingName('');
    }
    setCart([]);
    setCheckoutOpen(false);
    setCartOpen(false);
    setCustomerPage('confirmation');
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 40);
    return [];
  }

  function closeCart() {
    if (cartClosing) return;
    setCartClosing(true);
    window.setTimeout(() => {
      setCartOpen(false);
      setCartClosing(false);
    }, 260);
  }

  function closeCheckout() {
    if (checkoutClosing) return;
    setCheckoutClosing(true);
    window.setTimeout(() => {
      setCheckoutOpen(false);
      setCheckoutClosing(false);
    }, 260);
  }

  function openCheckout() {
    setCheckoutOpen(true);
    closeCart();
  }

  return (
    <div className="app-shell">
      <Header mode={mode} setMode={setMode} cartCount={cartCount} onCart={() => setCartOpen(true)} store={store} />
      {mode === 'shop' ? (
        <main>
          {customerPage === 'confirmation' && latestOrder ? (
            <Confirmation
              order={latestOrder}
              store={store}
              onBackToMenu={() => {
                if (latestOrder.orderType === 'delivery' && !window.confirm('Go back to the food menu? Please make sure you saved or copied your order number first.')) return;
                setCustomerPage('shop');
                window.setTimeout(() => document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' }), 40);
              }}
              onTrackOrder={() => {
                if (!window.confirm('Open order tracking now? Your order number and name will be filled in automatically.')) return;
                setCustomerPage('shop');
                window.setTimeout(() => document.getElementById('track-order')?.scrollIntoView({ behavior: 'smooth' }), 40);
              }}
            />
          ) : (
            <>
              <Hero store={store} />
              <section className="shop-grid" id="menu">
                <aside className="menu-sidebar" aria-label="Food product filters">
                  <div className="sidebar-card">
                    <div className="sidebar-title">
                      <Package size={18} />
                      <span>Categories</span>
                    </div>
                    <div className="sidebar-group">
                      <div className="category-list" aria-label="Product categories">
                        {categories.map((entry) => (
                          <button className={entry === category ? 'chip active' : 'chip'} onClick={() => setCategory(entry)} key={entry}>
                            {entry}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </aside>
                <div className="menu-pane">
                  <div className="section-heading">
                    <span>Crispy, every bite taste</span>
                    <h2>Popular Food Items</h2>
                    <p>{filteredProducts.length} products found</p>
                  </div>
                  <div className="product-filter-bar">
                    <label className="search-box">
                      <Search size={18} />
                      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products" />
                    </label>
                    <label className="select-filter">
                      <SlidersHorizontal size={18} />
                      <select value={menuFilter} onChange={(event) => setMenuFilter(event.target.value)}>
                        <option value="all">All products</option>
                        <option value="available">Available only</option>
                        <option value="featured">Featured items</option>
                        <option value="promo">Promo price</option>
                      </select>
                    </label>
                  </div>
                  <div className="product-grid menu-animate" key={`${category}-${menuFilter}-${query}`}>
                    {filteredProducts.map((product, index) => (
                      <ProductCard product={product} onAdd={addToCart} index={index} key={product.id} />
                    ))}
                  </div>
                  <OrderTracker
                    trackingNumber={trackingNumber}
                    trackingName={trackingName}
                    setTrackingNumber={setTrackingNumber}
                    setTrackingName={setTrackingName}
                    trackedOrder={trackedOrder}
                    store={store}
                  />
                </div>
              </section>
            </>
          )}
          <BusinessFooter store={store} />
        </main>
      ) : (
        <AdminDashboard
          orders={orders}
          setOrders={setOrders}
          store={store}
          setStore={setStore}
          products={productList}
          setProducts={setProductList}
          onBackToShop={() => setMode('shop')}
        />
      )}
      {cartOpen && (
        <CartDrawer
          cart={cart}
          updateCartItem={updateCartItem}
          removeCartItem={removeCartItem}
          onClose={closeCart}
          onCheckout={openCheckout}
          store={store}
          isClosing={cartClosing}
        />
      )}
      {checkoutOpen && <CheckoutModal cart={cart} store={store} onClose={closeCheckout} onSubmit={submitOrder} isClosing={checkoutClosing} />}
    </div>
  );
}

function Header({
  mode,
  setMode,
  cartCount,
  onCart,
  store,
}: {
  mode: 'shop' | 'admin';
  setMode: (mode: 'shop' | 'admin') => void;
  cartCount: number;
  onCart: () => void;
  store: StoreBrand;
}) {
  const [activeSection, setActiveSection] = useState<'home' | 'menu' | 'track'>('home');
  const [hoveredNav, setHoveredNav] = useState<'home' | 'menu' | 'track' | 'admin' | null>(null);
  const activeNavKey = mode === 'admin' ? 'admin' : (hoveredNav ?? activeSection);
  const navRef = useRef<HTMLElement | null>(null);
  const [indicatorMetrics, setIndicatorMetrics] = useState({ left: '6px', width: '92px' });
  const navStyle = {
    '--indicator-left': indicatorMetrics.left,
    '--indicator-width': indicatorMetrics.width,
  } as CSSProperties;

  useEffect(() => {
    if (mode !== 'shop') return;

    const sectionIds = [
      ['home', 'home'],
      ['menu', 'menu'],
      ['track', 'track-order'],
    ] as const;

    function updateActiveSection() {
      const viewportPoint = window.scrollY + window.innerHeight * 0.35;
      let current: 'home' | 'menu' | 'track' = 'home';

      for (const [key, id] of sectionIds) {
        const section = document.getElementById(id);
        if (section && section.offsetTop <= viewportPoint) {
          current = key;
        }
      }

      setActiveSection(current);
    }

    updateActiveSection();
    window.addEventListener('scroll', updateActiveSection, { passive: true });
    window.addEventListener('resize', updateActiveSection);

    return () => {
      window.removeEventListener('scroll', updateActiveSection);
      window.removeEventListener('resize', updateActiveSection);
    };
  }, [mode]);

  useEffect(() => {
    function updateIndicator() {
      const nav = navRef.current;
      const activeItem = nav?.querySelector<HTMLElement>(`[data-nav-key="${activeNavKey}"]`);

      if (!activeItem) return;

      setIndicatorMetrics({
        left: `${activeItem.offsetLeft}px`,
        width: `${activeItem.offsetWidth}px`,
      });
    }

    updateIndicator();
    window.addEventListener('resize', updateIndicator);

    return () => window.removeEventListener('resize', updateIndicator);
  }, [activeNavKey, mode, cartCount]);

  return (
    <header className="topbar">
      <a className="brand" href="#">
        <LogoMark store={store} />
        <span>
          <strong>{store.name}</strong>
        </span>
      </a>
      <nav ref={navRef} className="nav-actions" aria-label="Primary" style={navStyle} onMouseLeave={() => setHoveredNav(null)}>
        <span className="nav-indicator" aria-hidden="true" />
        {mode === 'shop' && (
          <>
            <a
              data-nav-key="home"
              className={activeNavKey === 'home' ? 'nav-link nav-home is-active' : 'nav-link nav-home'}
              href="#home"
              onFocus={() => setHoveredNav('home')}
              onMouseEnter={() => setHoveredNav('home')}
            >
              <Home size={17} /> Home
            </a>
            <a
              data-nav-key="menu"
              className={activeNavKey === 'menu' ? 'nav-link nav-menu food-link is-active' : 'nav-link nav-menu food-link'}
              href="#menu"
              onFocus={() => setHoveredNav('menu')}
              onMouseEnter={() => setHoveredNav('menu')}
            >
              <Package size={17} /> Food Menu
            </a>
            <a
              data-nav-key="track"
              className={activeNavKey === 'track' ? 'nav-link nav-track is-active' : 'nav-link nav-track'}
              href="#track-order"
              onFocus={() => setHoveredNav('track')}
              onMouseEnter={() => setHoveredNav('track')}
            >
              <Search size={17} /> Track Order
            </a>
          </>
        )}
        <button
          data-nav-key="admin"
          className={activeNavKey === 'admin' ? 'admin-entry active is-active' : 'admin-entry'}
          onClick={() => setMode('admin')}
          onFocus={() => setHoveredNav('admin')}
          onMouseEnter={() => setHoveredNav('admin')}
        >
          <ShieldCheck size={17} /> Admin
        </button>
      </nav>
      {mode === 'shop' && (
        <button className="cart-button header-cart-button" onClick={onCart} aria-label={`Open cart with ${cartCount} items`}>
          <ShoppingBag size={19} />
          <span>{cartCount}</span>
        </button>
      )}
    </header>
  );
}

function LogoMark({ store }: { store: StoreBrand }) {
  return (
    <span className="logo-mark">
      {store.logoImage ? <img src={store.logoImage} alt={`${store.name} logo`} /> : store.logo}
    </span>
  );
}

function Hero({ store }: { store: StoreBrand }) {
  return (
    <section className="hero" id="home">
      <div className="floating-logo">{store.logoImage ? <img src={store.logoImage} alt={`${store.name} logo`} /> : store.logo}</div>
      <div className="hero-copy">
        <span className="eyebrow">Takoyaki, ramen, and handcrafted drinks</span>
        <h1>{store.name}</h1>
        <p>{store.tagline}</p>
        <div className="hero-actions">
          <a className="primary-action" href="#menu">
            Start order <ChevronRight size={18} />
          </a>
          <span className="status-open">Open today</span>
        </div>
      </div>
      <div className="hero-dish-panel" aria-label="Featured food">
        <div
          className="dish-card"
          style={{ '--dish-image': `url("${store.heroFeatureOneImage}")` } as CSSProperties}
        >
          <span>{store.heroFeatureOneLabel}</span>
          <strong>{store.heroFeatureOneTitle}</strong>
        </div>
        <div
          className="dish-card"
          style={{ '--dish-image': `url("${store.heroFeatureTwoImage}")` } as CSSProperties}
        >
          <span>{store.heroFeatureTwoLabel}</span>
          <strong>{store.heroFeatureTwoTitle}</strong>
        </div>
      </div>
    </section>
  );
}

function BusinessFooter({ store }: { store: StoreBrand }) {
  return (
    <footer className="business-footer">
      <div className="footer-brand">
        <LogoMark store={store} />
        <div>
          <strong>{store.name}</strong>
          <span>{store.tagline}</span>
        </div>
      </div>
      <div className="footer-info">
        <InfoItem icon={<MapPin size={19} />} label="Address" value={store.address} />
        <InfoItem icon={<Clock3 size={19} />} label="Hours" value={store.hours} />
        <InfoItem icon={<Phone size={19} />} label="Contact" value={store.contact} />
        <InfoItem icon={<Share2 size={19} />} label="Social" value={store.socials} />
      </div>
    </footer>
  );
}

function InfoItem({ icon, label, value }: { icon: JSX.Element; label: string; value: string }) {
  return (
    <div className="info-item">
      <span className="info-icon">{icon}</span>
      <div>
        <strong>{label}</strong>
        <span>{value}</span>
      </div>
    </div>
  );
}

function ProductCard({ product, onAdd, index }: { product: Product; onAdd: (product: Product) => void; index: number }) {
  const price = product.promoPrice ?? product.regularPrice;
  const discount = product.promoPrice ? Math.round(((product.regularPrice - product.promoPrice) / product.regularPrice) * 100) : 0;
  const spotlight = product.id === 'takoyaki-01' || index === 1;
  return (
    <article
      className={product.available ? (spotlight ? 'product-card spotlight' : 'product-card') : 'product-card muted'}
      style={{ '--card-index': index } as CSSProperties}
    >
      <div className="product-image">
        <img src={product.image} alt={product.name} loading="lazy" />
      </div>
      <div className="product-body">
        <div>
          <span className={product.available ? 'availability available' : 'availability unavailable'}>{product.available ? 'Available' : 'Unavailable'}</span>
          <h3>{product.name}</h3>
          <p>{product.description}</p>
        </div>
        <div className="product-footer">
          <div className="price-block">
            <div className="deal-row">
              <span className="discount-badge">{discount ? `-${discount}%` : 'New'}</span>
              <strong>{peso.format(price)}</strong>
              {product.promoPrice && <span>{peso.format(product.regularPrice)}</span>}
            </div>
            <div className="rating-row" aria-label="Rated 4 out of 5">
              {[0, 1, 2, 3, 4].map((star) => (
                <Star className={star < 4 ? 'filled' : ''} size={16} key={star} />
              ))}
            </div>
          </div>
          {product.available && (
            <button className="add-to-cart-button" onClick={() => onAdd(product)}>
              <ShoppingBasket size={17} /> Add To Cart
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function CartDrawer({
  cart,
  updateCartItem,
  removeCartItem,
  onClose,
  onCheckout,
  store,
  isClosing,
}: {
  cart: CartItem[];
  updateCartItem: (cartId: string, update: Partial<CartItem>) => void;
  removeCartItem: (cartId: string) => void;
  onClose: () => void;
  onCheckout: () => void;
  store: StoreBrand;
  isClosing: boolean;
}) {
  const totals = calculateTotals(cart, 'pickup', 0);
  const checkoutDisabled = cart.length === 0 || store.onlineClosed || enabledOrderTypes(store).length === 0 || totals.subtotal < store.minimumOrder;
  return (
    <aside className={isClosing ? 'drawer is-closing' : 'drawer'} aria-label="Shopping cart">
      <div className={isClosing ? 'drawer-panel is-closing' : 'drawer-panel'}>
        <div className="drawer-header">
          <h2>Your cart</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close cart">
            <X />
          </button>
        </div>
        <div className="cart-list">
          {cart.length === 0 ? (
            <p className="empty-state">Your cart is empty. Add a product to begin checkout.</p>
          ) : (
            cart.map((item) => (
              <CartLine item={item} updateCartItem={updateCartItem} removeCartItem={removeCartItem} key={item.cartId} />
            ))
          )}
        </div>
        <div className="total-box">
          <div>
            <span>Subtotal</span>
            <strong>{peso.format(totals.subtotal)}</strong>
          </div>
          <div>
            <span>Discount</span>
            <strong>-{peso.format(totals.discount)}</strong>
          </div>
          <div className="grand-total">
            <span>Estimated total</span>
            <strong>{peso.format(totals.total)}</strong>
          </div>
          <button className="checkout-button" disabled={checkoutDisabled} onClick={onCheckout}>
            Checkout <ChevronRight size={18} />
          </button>
          {store.onlineClosed && <p className="error-text">Online ordering is temporarily closed.</p>}
          {!store.onlineClosed && cart.length > 0 && totals.subtotal < store.minimumOrder && (
            <p className="error-text">Minimum order is {peso.format(store.minimumOrder)}.</p>
          )}
          {!store.onlineClosed && enabledOrderTypes(store).length === 0 && (
            <p className="error-text">No order type is currently enabled.</p>
          )}
        </div>
      </div>
    </aside>
  );
}

function CartLine({
  item,
  updateCartItem,
  removeCartItem,
}: {
  item: CartItem;
  updateCartItem: (cartId: string, update: Partial<CartItem>) => void;
  removeCartItem: (cartId: string) => void;
}) {
  return (
    <article className="cart-line">
      <img src={item.product.image} alt="" />
      <div className="cart-line-body">
        <strong>{item.product.name}</strong>
        <span>{peso.format(itemUnitPrice(item))} each</span>
        {item.product.variants.map((variant) => (
          <label key={variant.id}>
            {variant.name}
            <select
              value={item.variantSelections[variant.id]}
              onChange={(event) =>
                updateCartItem(item.cartId, {
                  variantSelections: { ...item.variantSelections, [variant.id]: event.target.value },
                })
              }
            >
              {variant.options.map((option) => (
                <option value={option.id} key={option.id}>
                  {option.name} {option.priceDelta ? `+${peso.format(option.priceDelta)}` : ''}
                </option>
              ))}
            </select>
          </label>
        ))}
        {item.product.addons.map((group) => (
          <fieldset key={group.id}>
            <legend>{group.name}</legend>
            {group.options.map((option) => {
              const selected = item.addonSelections[group.id]?.includes(option.id) ?? false;
              return (
                <label className="check-row" key={option.id}>
                  <input
                    type="checkbox"
                    checked={selected}
                    disabled={!option.available}
                    onChange={() => {
                      const existing = item.addonSelections[group.id] ?? [];
                      const next = selected
                        ? existing.filter((id) => id !== option.id)
                        : existing.length < group.maxSelections
                          ? [...existing, option.id]
                          : existing;
                      updateCartItem(item.cartId, { addonSelections: { ...item.addonSelections, [group.id]: next } });
                    }}
                  />
                  {option.name} {option.price ? `+${peso.format(option.price)}` : ''}
                </label>
              );
            })}
          </fieldset>
        ))}
        <label>
          Special instructions
          <textarea
            rows={2}
            value={item.instructions}
            onChange={(event) => updateCartItem(item.cartId, { instructions: event.target.value })}
            placeholder="No onions, extra sauce..."
          />
        </label>
        <div className="quantity-row">
          <button onClick={() => updateCartItem(item.cartId, { quantity: Math.max(1, item.quantity - 1) })}>
            <Minus size={15} />
          </button>
          <span>{item.quantity}</span>
          <button onClick={() => updateCartItem(item.cartId, { quantity: item.quantity + 1 })}>
            <Plus size={15} />
          </button>
          <strong>{peso.format(itemTotal(item))}</strong>
          <button className="danger-icon" onClick={() => removeCartItem(item.cartId)} aria-label="Remove item">
            <Trash2 size={16} />
          </button>
        </div>
      </div>
    </article>
  );
}

function CheckoutModal({
  cart,
  store,
  onClose,
  onSubmit,
  isClosing,
}: {
  cart: CartItem[];
  store: StoreBrand;
  onClose: () => void;
  onSubmit: (orderType: OrderType, paymentMethod: PaymentMethod, details: CheckoutDetails, deliveryFee: number) => string[];
  isClosing: boolean;
}) {
  const orderTypeOptions = enabledOrderTypes(store);
  const [orderType, setOrderType] = useState<OrderType>(orderTypeOptions[0] ?? 'pickup');
  const paymentOptions = enabledPaymentMethodsForOrderType(store, orderType);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(() => enabledPaymentMethodsForOrderType(store, orderTypeOptions[0] ?? 'pickup')[0] ?? 'gcash_manual');
  const [details, setDetails] = useState<CheckoutDetails>({ name: '', mobile: '', email: '', barangay: '', city: '' });
  const [proofUploaded, setProofUploaded] = useState(false);
  const [dineInAcknowledged, setDineInAcknowledged] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const selectedArea = deliveryAreas.find((area) => area.name.trim().toLowerCase() === details.barangay?.trim().toLowerCase()) ?? deliveryAreas[0];
  const deliveryFee = orderType === 'delivery' ? selectedArea.fee : 0;
  const totals = calculateTotals(cart, orderType, deliveryFee);
  const currentErrors = validateCheckout(cart, store, orderType, paymentMethod, details, deliveryFee);
  const proofErrors = paymentMethod === 'gcash_manual' && !proofUploaded ? ['Proof of payment is required for manual GCash.'] : [];
  const acknowledgementErrors = orderType === 'dine_in' && !dineInAcknowledged ? ['Please confirm that you will pay at the cashier before staff prepares your order.'] : [];
  const displayedErrors = errors.length > 0 ? errors : [...currentErrors, ...proofErrors, ...acknowledgementErrors];
  const canSubmit = currentErrors.length === 0 && proofErrors.length === 0 && acknowledgementErrors.length === 0;

  useEffect(() => {
    if (!orderTypeOptions.includes(orderType) && orderTypeOptions[0]) setOrderType(orderTypeOptions[0]);
    const nextPaymentOptions = enabledPaymentMethodsForOrderType(store, orderType);
    if (!nextPaymentOptions.includes(paymentMethod) && nextPaymentOptions[0]) setPaymentMethod(nextPaymentOptions[0]);
  }, [orderTypeOptions.join(','), paymentOptions.join(','), orderType, paymentMethod]);

  function updateDetail(update: Partial<CheckoutDetails>) {
    setDetails((current) => ({ ...current, ...update }));
    setErrors([]);
  }

  function placeOrder() {
    if (placingOrder) return;
    const validationErrors = validateCheckout(cart, store, orderType, paymentMethod, details, deliveryFee);
    const uploadErrors = paymentMethod === 'gcash_manual' && !proofUploaded ? ['Proof of payment is required for manual GCash.'] : [];
    const confirmErrors = orderType === 'dine_in' && !dineInAcknowledged ? ['Please confirm that you will pay at the cashier before staff prepares your order.'] : [];
    if (validationErrors.length > 0 || uploadErrors.length > 0 || confirmErrors.length > 0) {
      setErrors([...validationErrors, ...uploadErrors, ...confirmErrors]);
      return;
    }

    setPlacingOrder(true);
    window.setTimeout(() => {
      const submitErrors = onSubmit(orderType, paymentMethod, details, deliveryFee);
      setErrors(submitErrors);
      if (submitErrors.length > 0) setPlacingOrder(false);
    }, 950);
  }

  return (
    <div className={isClosing ? 'modal-backdrop is-closing' : 'modal-backdrop'}>
      <section className={isClosing ? 'checkout-modal is-closing' : 'checkout-modal'} aria-label="Checkout">
        <div className="drawer-header checkout-header">
          <div>
            <span className="checkout-kicker">
              <ReceiptText size={16} />
              Secure checkout
            </span>
            <h2>Choose how you want your order</h2>
            <p>Only the needed fields will show for dine-in, pickup, or delivery.</p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close checkout">
            <X />
          </button>
        </div>
        <div className="checkout-layout">
          <div className="checkout-form">
            <div
              className="segmented order-type-segmented"
              style={
                {
                  '--order-slider-width': `calc((100% - 12px - ${(orderTypeOptions.length - 1) * 8}px) / ${Math.max(orderTypeOptions.length, 1)})`,
                  '--order-slider-x': `calc(${Math.max(orderTypeOptions.indexOf(orderType), 0) * 100}% + ${Math.max(orderTypeOptions.indexOf(orderType), 0) * 8}px)`,
                  '--order-type-count': orderTypeOptions.length,
                } as CSSProperties
              }
            >
              {orderTypeOptions.map((type) => (
                <button className={orderType === type ? 'order-type-button active' : 'order-type-button'} onClick={() => setOrderType(type)} key={type}>
                  {type === 'dine_in' && <Home size={17} />}
                  {type === 'pickup' && <ShoppingBag size={17} />}
                  {type === 'delivery' && <Truck size={17} />}
                  <span>{displayOrderType(type)}</span>
                </button>
              ))}
            </div>
            {orderTypeOptions.length === 0 && <p className="error-text">Ordering is unavailable because no order type is enabled.</p>}
            <FormField label="Customer name" value={details.name} onChange={(name) => updateDetail({ name })} required />
            {orderType !== 'dine_in' && (
              <>
                <FormField label="Email address" type="email" value={details.email ?? ''} onChange={(email) => updateDetail({ email })} required />
                <FormField label="Mobile number" type="tel" value={details.mobile} onChange={(mobile) => updateDetail({ mobile })} required />
              </>
            )}
            {orderType === 'dine_in' && (
              <FormField
                label="Table number"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={details.tableNumber ?? ''}
                onChange={(tableNumber) => updateDetail({ tableNumber: tableNumber.replace(/[^\d]/g, '') })}
                required
              />
            )}
            {orderType === 'pickup' && (
              <FormField
                label="Preferred pickup date and time"
                type="datetime-local"
                value={details.pickupAt ?? ''}
                onChange={(pickupAt) => updateDetail({ pickupAt })}
                required
              />
            )}
            {orderType === 'delivery' && (
              <>
                <FormField label="Complete address" value={details.address ?? ''} onChange={(address) => updateDetail({ address })} required />
                <FormField label="Barangay" value={details.barangay ?? ''} onChange={(barangay) => updateDetail({ barangay })} required />
                <FormField label="City" value={details.city ?? ''} onChange={(city) => updateDetail({ city })} required />
                <FormField label="Landmark" value={details.landmark ?? ''} onChange={(landmark) => updateDetail({ landmark })} required />
                <FormField
                  label="Preferred delivery date and time"
                  type="datetime-local"
                  value={details.deliveryAt ?? ''}
                  onChange={(deliveryAt) => updateDetail({ deliveryAt })}
                  required
                />
                <label>
                  Delivery instructions
                  <textarea
                    rows={3}
                    value={details.deliveryInstructions ?? ''}
                    onChange={(event) => updateDetail({ deliveryInstructions: event.target.value })}
                  />
                </label>
              </>
            )}
            <label>
              Optional notes
              <textarea rows={3} value={details.notes ?? ''} onChange={(event) => updateDetail({ notes: event.target.value })} />
            </label>
            <h3>Payment</h3>
            {orderType !== 'dine_in' && (
              <div className="payment-guidance">
                <ShieldCheck size={18} />
                <span>
                  {orderType === 'pickup'
                    ? 'Pickup orders are pay-first only. Cash upon pickup is disabled to protect the store from unpaid or cancelled orders.'
                    : 'Delivery orders are pay-first. You may pay online, upload GCash proof, or finish the payment arrangement through the store Facebook page.'}
                </span>
              </div>
            )}
            <div className="payment-grid">
              {paymentOptions.includes('cash') && (
                <PaymentOption
                  active={paymentMethod === 'cash'}
                  icon={<WalletCards />}
                  title="Cash at Counter"
                  body="Order remains unpaid until staff collects cash."
                  onClick={() => setPaymentMethod('cash')}
                />
              )}
              {paymentOptions.includes('gcash_online') && (
                <PaymentOption
                  active={paymentMethod === 'gcash_online'}
                  icon={<CreditCard />}
                  title={orderType === 'dine_in' ? 'GCash Online' : 'Pay first with GCash'}
                  body="Test mode only. Paid status requires a verified Xendit webhook."
                  onClick={() => setPaymentMethod('gcash_online')}
                />
              )}
              {paymentOptions.includes('gcash_manual') && (
                <PaymentOption
                  active={paymentMethod === 'gcash_manual'}
                  icon={<Upload />}
                  title={orderType === 'delivery' ? 'Manual GCash / Facebook' : 'Manual GCash'}
                  body={
                    orderType === 'delivery'
                      ? 'Upload proof or complete payment instructions with the store on Facebook.'
                      : 'Upload proof. Admin must approve before it is marked paid.'
                  }
                  onClick={() => setPaymentMethod('gcash_manual')}
                />
              )}
            </div>
            {paymentOptions.length === 0 && (
              <p className="error-text">
                {orderType === 'dine_in' ? 'No payment method is currently enabled.' : 'No pay-first method is enabled for this order type.'}
              </p>
            )}
            {paymentMethod === 'gcash_manual' && (
              <div className="gcash-panel">
                <div className="qr-box">GCash QR</div>
                <div>
                  <strong>{store.gcashName}</strong>
                  <span>{store.gcashMasked}</span>
                  <label>
                    Proof of payment
                    <input type="file" accept="image/*,.pdf" required onChange={(event) => setProofUploaded(Boolean(event.target.files?.length))} />
                  </label>
                </div>
              </div>
            )}
          </div>
          <aside className="summary-panel">
            <h3>Order summary</h3>
            {cart.map((item) => (
              <div className="summary-line" key={item.cartId}>
                <span>
                  {item.quantity}x {item.product.name}
                </span>
                <strong>{peso.format(itemTotal(item))}</strong>
              </div>
            ))}
            <div className="total-box flat">
              <div>
                <span>Subtotal</span>
                <strong>{peso.format(totals.subtotal)}</strong>
              </div>
              <div>
                <span>Delivery fee</span>
                <strong>{peso.format(totals.deliveryFee)}</strong>
              </div>
              <div>
                <span>Discount</span>
                <strong>-{peso.format(totals.discount)}</strong>
              </div>
              <div className="grand-total">
                <span>Total</span>
                <strong>{peso.format(totals.total)}</strong>
              </div>
            </div>
            {orderType === 'dine_in' && (
              <label className="dine-in-confirm-card">
                <input type="checkbox" checked={dineInAcknowledged} onChange={(event) => setDineInAcknowledged(event.target.checked)} />
                <span>
                  <strong>I understand this dine-in order will be prepared after payment at the cashier.</strong>
                  <small>This helps the store avoid spam or unpaid dine-in orders.</small>
                </span>
              </label>
            )}
            <button
              className={placingOrder ? 'checkout-button order-submit-button is-placing' : 'checkout-button order-submit-button'}
              disabled={!canSubmit || placingOrder}
              onClick={placeOrder}
            >
              <span className="checkout-button-bg" aria-hidden="true" />
              <span className="checkout-button-content">
                {placingOrder ? (
                  <>
                    <span className="order-spinner" aria-hidden="true" />
                    Placing order
                  </>
                ) : (
                  <>
                    Place order <ChevronRight size={18} />
                  </>
                )}
              </span>
            </button>
            {placingOrder && (
              <div className="placing-order-panel" role="status" aria-live="polite">
                <span className="placing-orbit" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <strong>Sending your order to the kitchen</strong>
                <small>Checking totals, payment option, and order details before confirmation.</small>
              </div>
            )}
            {displayedErrors.length > 0 && (
              <div className="validation-panel" role="alert">
                <strong>Please complete these details:</strong>
                {displayedErrors.map((error) => (
                  <span key={error}>{error}</span>
                ))}
              </div>
            )}
            <p className="security-note">
              In production, Supabase RPC recalculates totals and validates menu availability before creating the order.
            </p>
          </aside>
        </div>
      </section>
    </div>
  );
}

function FormField({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  min,
  step,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  min?: string;
  step?: string;
  inputMode?: 'none' | 'text' | 'tel' | 'url' | 'email' | 'numeric' | 'decimal' | 'search';
}) {
  return (
    <label>
      {label}
      <input type={type} min={min} step={step} inputMode={inputMode} value={value} required={required} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function PaymentOption({
  active,
  icon,
  title,
  body,
  onClick,
}: {
  active: boolean;
  icon: JSX.Element;
  title: string;
  body: string;
  onClick: () => void;
}) {
  return (
    <button className={active ? 'payment-option active' : 'payment-option'} onClick={onClick}>
      {icon}
      <strong>{title}</strong>
      <span>{body}</span>
    </button>
  );
}

function OrderTracker({
  trackingNumber,
  trackingName,
  setTrackingNumber,
  setTrackingName,
  trackedOrder,
  store,
}: {
  trackingNumber: string;
  trackingName: string;
  setTrackingNumber: (value: string) => void;
  setTrackingName: (value: string) => void;
  trackedOrder?: Order;
  store: StoreBrand;
}) {
  return (
    <aside className="tracker" id="track-order">
      <div className="section-heading compact">
        <span>Track order</span>
        <h2>Delivery orders only</h2>
      </div>
      <FormField label="Order number" value={trackingNumber} onChange={setTrackingNumber} />
      <FormField label="Customer name" value={trackingName} onChange={setTrackingName} />
      {trackedOrder ? (
        <div className="tracked-order">
          <CheckCircle2 />
          <strong>{trackedOrder.status}</strong>
          <span>{trackedOrder.orderNumber}</span>
          <div className="tracked-info-grid">
            <div>
              <small>Customer</small>
              <span>{trackedOrder.details.name}</span>
              <span>{trackedOrder.details.email}</span>
              <span>{trackedOrder.details.mobile}</span>
            </div>
            <div>
              <small>Fulfillment</small>
              <span>{displayOrderType(trackedOrder.orderType)}</span>
              {trackedOrder.orderType === 'delivery' && (
                <span>{trackedOrder.details.address}, {trackedOrder.details.barangay}, {trackedOrder.details.city}</span>
              )}
              {trackedOrder.orderType === 'pickup' && <span>{trackedOrder.details.pickupAt}</span>}
              {trackedOrder.orderType === 'dine_in' && <span>Table {trackedOrder.details.tableNumber}</span>}
            </div>
          </div>
          <div className="tracked-items">
            <small>Order items</small>
            {trackedOrder.items.map((item) => (
              <span key={item.cartId}>
                {item.quantity}x {item.product.name} - {peso.format(itemTotal(item))}
              </span>
            ))}
          </div>
          <div className="tracked-total">
            <span>Total</span>
            <strong>{peso.format(trackedOrder.total)}</strong>
          </div>
        </div>
      ) : (
        <div className="tracker-help-card">
          <p className="security-note">Guest tracking is available for delivery orders using the matching order number and customer name.</p>
          <strong>Forgot your order number?</strong>
          <span>Message the store page with your name and delivery details so staff can help find it.</span>
          {store.messengerUrl.trim() && (
            <a className="secondary-button" href={store.messengerUrl} target="_blank" rel="noreferrer">
              Chat store page
            </a>
          )}
        </div>
      )}
      <div className="integration-card">
        <ShieldCheck />
        <strong>Supabase ready</strong>
        <span>{isSupabaseConfigured ? 'Connected to environment keys.' : 'Add .env keys to connect live Supabase.'}</span>
      </div>
    </aside>
  );
}

function Confirmation({
  order,
  store,
  onBackToMenu,
  onTrackOrder,
}: {
  order: Order;
  store: StoreBrand;
  onBackToMenu: () => void;
  onTrackOrder: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const messengerMessage = order.orderType === 'delivery' ? buildMessengerOrderMessage(order, store) : '';

  function copyDeliveryMessage() {
    navigator.clipboard
      ?.writeText(messengerMessage)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      })
      .catch(() => setCopied(false));
  }

  return (
    <section className="confirmation confirmation-page">
      <div className="confirmation-card-layout">
        <div className="confirmation-art" aria-hidden="true">
          <img src="/thank-you-order-transparent.png" alt="" />
        </div>
        <div className="confirmation-content">
          <span className="confirmation-status-pill">
            <ReceiptText size={16} /> Order confirmed in test ordering flow
          </span>
          <h2>{order.orderNumber}</h2>
          <p className="confirmation-lead">
            {displayOrderType(order.orderType)} order for {order.details.name}. Status: {order.status}. Total: {peso.format(order.total)}.
          </p>
          <div className="confirmation-instructions">
            <div className="instruction-title">
              <ShieldCheck size={18} />
              <strong>Important instructions</strong>
            </div>
            <div className="instruction-list">
              <span>
                <CheckCircle2 size={16} /> Save or screenshot your order number.
              </span>
              {order.orderType === 'dine_in' && (
                <span>
                  <WalletCards size={16} /> Please pay at the cashier so staff can start preparing your order.
                </span>
              )}
              {order.orderType === 'dine_in' && (
                <span>
                  <Clock3 size={16} /> Wait for staff to call your name when your order is ready.
                </span>
              )}
              {order.orderType === 'delivery' && (
                <span>
                  <Search size={16} /> Track this delivery using the order number and customer name.
                </span>
              )}
              {order.orderType === 'delivery' && (
                <span>
                  <ClipboardList size={16} /> Copy the delivery message below and send it to the store Facebook/Messenger page.
                </span>
              )}
            </div>
          </div>
          <div className="confirmation-summary-grid">
            <div className="detail-card">
              <strong>Customer info</strong>
              <span>{order.details.name}</span>
              {order.details.email && <span>{order.details.email}</span>}
              {order.details.mobile && <span>{order.details.mobile}</span>}
              {order.orderType === 'dine_in' && <span>Table {order.details.tableNumber}</span>}
            </div>
            <div className="detail-card">
              <strong>Order info</strong>
              <span>{displayOrderType(order.orderType)}</span>
              <span>{paymentLabel(order.paymentMethod, order.orderType)}</span>
              <span>{order.status}</span>
            </div>
          </div>
          <div className="detail-card confirmation-items">
            <strong>Ordered items</strong>
            {order.items.map((item) => (
              <span key={item.cartId}>
                {item.quantity}x {item.product.name} - {peso.format(itemTotal(item))}
              </span>
            ))}
          </div>
          {order.paymentMethod === 'gcash_online' && <p>Payment will remain Awaiting Payment until a verified Xendit webhook is received.</p>}
          {order.paymentMethod === 'gcash_manual' && <p>Manual GCash proof is For Verification and requires admin approval.</p>}
          {order.orderType === 'delivery' && (
            <div className="messenger-copy-card">
              <div>
                <strong>Copy this delivery order message</strong>
                <span>Send it manually to the store Facebook/Messenger page so staff can confirm the delivery details.</span>
              </div>
              <textarea value={messengerMessage} readOnly rows={12} aria-label="Compiled delivery order message" />
              <div className="messenger-copy-actions">
                <button className="checkout-button" onClick={copyDeliveryMessage}>
                  <ClipboardList size={16} /> {copied ? 'Copied!' : 'Copy message'}
                </button>
                {store.messengerUrl.trim() && (
                  <a className="secondary-button" href={store.messengerUrl} target="_blank" rel="noreferrer">
                    <Share2 size={16} /> Open Facebook page
                  </a>
                )}
              </div>
            </div>
          )}
          <div className={order.orderType === 'delivery' ? 'confirmation-actions' : 'confirmation-actions single-action'}>
            {order.orderType === 'delivery' && (
              <div className="confirmation-action-card">
                <span>Need updates?</span>
                <button className="checkout-button" onClick={onTrackOrder}>
                  <Search size={17} /> Track delivery
                </button>
              </div>
            )}
            <div className="confirmation-action-card muted">
              <span>Still hungry?</span>
              <button className="secondary-button" onClick={onBackToMenu}>
                <ShoppingBasket size={17} /> Back to food menu
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function AdminDashboard({
  orders,
  setOrders,
  store,
  setStore,
  products,
  setProducts,
  onBackToShop,
}: {
  orders: Order[];
  setOrders: (orders: Order[]) => void;
  store: StoreBrand;
  setStore: (store: StoreBrand) => void;
  products: Product[];
  setProducts: (products: Product[]) => void;
  onBackToShop: () => void;
}) {
  const [tab, setTab] = useState<AdminTab>('overview');

  function updateOrderStatus(orderId: string, status: OrderStatus) {
    setOrders(
      orders.map((order) =>
        order.id === orderId
          ? {
              ...order,
              status,
            }
          : order,
      ),
    );
  }

  function deleteOrder(orderId: string) {
    setOrders(orders.filter((order) => order.id !== orderId));
  }

  return (
    <main className="admin-shell">
      <section className="admin-login-strip">
        <LogIn />
        <div>
          <strong>Secure admin area</strong>
          <span>Designed for Supabase Auth, role claims, RLS policies, and audit logging.</span>
        </div>
        <button className="back-store-button" onClick={onBackToShop}>
          <Home size={16} /> Back to store
        </button>
      </section>
      <div className="admin-layout">
        <aside className="admin-nav">
          {adminTabs.map((entry) => {
            const Icon = entry.icon;
            return (
              <button className={tab === entry.id ? 'active' : ''} onClick={() => setTab(entry.id)} key={entry.id}>
                <Icon size={18} />
                {entry.label}
              </button>
            );
          })}
        </aside>
        <section className="admin-content">
          {tab === 'overview' && <OverviewAdmin orders={orders} products={products} updateOrderStatus={updateOrderStatus} onDelete={(order) => deleteOrder(order.id)} />}
          {tab === 'orders' && <OrderManagement orders={orders} updateOrderStatus={updateOrderStatus} onDelete={deleteOrder} />}
          {tab === 'products' && <ProductAdmin products={products} setProducts={setProducts} />}
          {tab === 'reports' && <ReportsAdmin orders={orders} products={products} />}
          {tab === 'settings' && <SettingsAdmin store={store} setStore={setStore} />}
        </section>
      </div>
    </main>
  );
}

function OverviewAdmin({
  orders,
  products,
  updateOrderStatus,
  onDelete,
}: {
  orders: Order[];
  products: Product[];
  updateOrderStatus: (id: string, status: OrderStatus) => void;
  onDelete: (order: Order) => void;
}) {
  const todayOrders = orders.filter((order) => isTodayManila(order.createdAt));
  const revenueOrders = todayOrders.filter(isRevenueOrder);
  const totalSalesToday = revenueOrders.reduce((sum, order) => sum + order.total, 0);
  const pending = todayOrders.filter((order) => ['Pending', 'Awaiting Payment', 'For Payment Verification'].includes(order.status)).length;
  const preparing = todayOrders.filter((order) => order.status === 'Preparing').length;
  const completed = todayOrders.filter((order) => order.status === 'Completed').length;
  const cancelled = todayOrders.filter((order) => order.status === 'Cancelled').length;
  const cashSales = revenueOrders.filter((order) => order.paymentMethod === 'cash').reduce((sum, order) => sum + order.total, 0);
  const gcashSales = revenueOrders.filter((order) => order.paymentMethod !== 'cash').reduce((sum, order) => sum + order.total, 0);
  const unavailableProducts = products.filter((product) => !product.available);
  const bestSellers = productSalesRows(orders).slice(0, 4);
  const orderTypeRows = ['dine_in', 'pickup', 'delivery'].map((type) => ({
    label: displayOrderType(type as OrderType),
    count: todayOrders.filter((order) => order.orderType === type).length,
  }));

  return (
    <div className="overview-dashboard">
      <section className="admin-hero-panel">
        <div>
          <span>Store pulse</span>
          <h2>Today&apos;s sales dashboard</h2>
          <p>Live numbers from saved orders and menu availability. Revenue excludes pending, cancelled, and refunded orders.</p>
        </div>
        <div className="hero-sales-card">
          <small>Sales today</small>
          <strong>{peso.format(totalSalesToday)}</strong>
          <span>{revenueOrders.length} active/completed orders</span>
        </div>
      </section>

      <div className="metric-grid metric-grid-rich">
        <Metric label="Orders today" value={todayOrders.length.toString()} icon={<ClipboardList size={18} />} tone="gold" />
        <Metric label="Pending" value={pending.toString()} icon={<Clock3 size={18} />} tone="red" />
        <Metric label="Preparing" value={preparing.toString()} icon={<Truck size={18} />} tone="gold" />
        <Metric label="Completed" value={completed.toString()} icon={<CheckCircle2 size={18} />} tone="green" />
        <Metric label="Cancelled" value={cancelled.toString()} icon={<Trash2 size={18} />} tone="muted" />
        <Metric label="Unavailable items" value={unavailableProducts.length.toString()} icon={<Package size={18} />} tone="muted" />
      </div>

      <div className="overview-grid">
        <section className="insight-card">
          <div className="insight-title">
            <WalletCards size={18} />
            <h3>Payment sales</h3>
          </div>
          <div className="split-bars">
            <ProgressRow label="Cash" value={cashSales} total={Math.max(totalSalesToday, 1)} />
            <ProgressRow label="GCash" value={gcashSales} total={Math.max(totalSalesToday, 1)} />
          </div>
        </section>

        <section className="insight-card">
          <div className="insight-title">
            <ShoppingBag size={18} />
            <h3>Order types today</h3>
          </div>
          <div className="mini-breakdown">
            {orderTypeRows.map((row) => (
              <div key={row.label}>
                <span>{row.label}</span>
                <strong>{row.count}</strong>
              </div>
            ))}
          </div>
        </section>

        <section className="insight-card">
          <div className="insight-title">
            <Star size={18} />
            <h3>Best-selling products</h3>
          </div>
          <div className="rank-list">
            {bestSellers.length > 0 ? (
              bestSellers.map((product, index) => (
                <div key={product.name}>
                  <span>{index + 1}</span>
                  <strong>{product.name}</strong>
                  <small>{product.quantity} sold · {peso.format(product.revenue)}</small>
                </div>
              ))
            ) : (
              <p>No product sales yet. Confirm an order with items to see rankings.</p>
            )}
          </div>
        </section>

        <section className="insight-card">
          <div className="insight-title">
            <Package size={18} />
            <h3>Unavailable menu items</h3>
          </div>
          <div className="rank-list compact">
            {unavailableProducts.length > 0 ? (
              unavailableProducts.slice(0, 5).map((product) => (
                <div key={product.id}>
                  <span>Off</span>
                  <strong>{product.name}</strong>
                  <small>{product.category}</small>
                </div>
              ))
            ) : (
              <p>All menu items are currently available.</p>
            )}
          </div>
        </section>
      </div>

      <section className="admin-section recent-orders-card">
        <div className="admin-title-row">
          <div>
            <h2>Recent orders</h2>
            <p>Newest customer activity across dine-in, pickup, and delivery.</p>
          </div>
        </div>
        <OrderTable orders={orders.slice(0, 5)} updateOrderStatus={updateOrderStatus} onDelete={onDelete} />
      </section>
    </div>
  );
}

function Metric({ label, value, icon, tone = 'default' }: { label: string; value: string; icon?: ReactNode; tone?: 'default' | 'gold' | 'red' | 'green' | 'muted' }) {
  return (
    <div className={`metric tone-${tone}`}>
      <div className="metric-icon-row">
        {icon && <span className="metric-icon">{icon}</span>}
        <span>{label}</span>
      </div>
      <strong>{value}</strong>
    </div>
  );
}

function ProgressRow({ label, value, total }: { label: string; value: number; total: number }) {
  const width = Math.min(100, Math.round((value / total) * 100));
  return (
    <div className="progress-row">
      <div>
        <span>{label}</span>
        <strong>{peso.format(value)}</strong>
      </div>
      <div className="progress-track" aria-hidden="true">
        <span style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function OrderManagement({
  orders,
  updateOrderStatus,
  onDelete,
}: {
  orders: Order[];
  updateOrderStatus: (id: string, status: OrderStatus) => void;
  onDelete: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [payment, setPayment] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null);
  const statusQuickFilters = [
    { label: 'Pending', value: 'Pending', tone: 'pending', icon: Clock3, match: (order: Order) => order.status === 'Pending' },
    { label: 'Confirmed', value: 'Confirmed', tone: 'confirmed', icon: CheckCircle2, match: (order: Order) => order.status === 'Confirmed' },
    { label: 'Preparing', value: 'Preparing', tone: 'preparing', icon: Truck, match: (order: Order) => order.status === 'Preparing' },
    {
      label: 'Ready',
      value: 'ready',
      tone: 'ready-for-pickup',
      icon: CheckCircle2,
      match: (order: Order) => ['Ready for Pickup', 'Ready to Serve', 'Out for Delivery'].includes(order.status),
    },
    { label: 'Completed', value: 'Completed', tone: 'completed', icon: CheckCircle2, match: (order: Order) => order.status === 'Completed' },
    {
      label: 'Cancelled',
      value: 'cancelled',
      tone: 'cancelled',
      icon: Trash2,
      match: (order: Order) => ['Cancelled', 'Refunded'].includes(order.status),
    },
  ] satisfies {
    label: string;
    value: string;
    tone: string;
    icon: typeof Clock3;
    match: (order: Order) => boolean;
  }[];
  const filteredOrders = orders.filter((order) => {
    const normalizedSearch = search.trim().toLowerCase();
    const paymentMatch = payment === 'all' || order.paymentMethod === payment;
    const statusMatch =
      status === 'all' ||
      order.status === status ||
      (status === 'ready' && ['Ready for Pickup', 'Ready to Serve', 'Out for Delivery'].includes(order.status)) ||
      (status === 'cancelled' && ['Cancelled', 'Refunded'].includes(order.status));
    const searchMatch =
      !normalizedSearch ||
      [order.orderNumber, order.details.name, order.details.mobile, order.details.email ?? ''].some((value) =>
        value.toLowerCase().includes(normalizedSearch),
      );

    return paymentMatch && statusMatch && searchMatch;
  });

  function confirmDelete() {
    if (!deleteTarget) return;
    onDelete(deleteTarget.id);
    if (selectedOrder?.id === deleteTarget.id) setSelectedOrder(null);
    setDeleteTarget(null);
  }

  return (
    <div className="admin-section order-admin-section">
      <div className="admin-title-row">
        <div>
          <h2>Order management</h2>
          <p>Search, update status, review details, and safely delete test orders.</p>
        </div>
        <button>
          <Printer size={16} /> Print receipts
        </button>
      </div>
      <div className="order-stat-row">
        <Metric label="Showing" value={filteredOrders.length.toString()} />
        <Metric label="Pending" value={orders.filter((order) => order.status === 'Pending').length.toString()} />
        <Metric label="Delivery" value={orders.filter((order) => order.orderType === 'delivery').length.toString()} />
      </div>
      <div className="status-overview-row" aria-label="Order status shortcuts">
        {statusQuickFilters.map((item) => {
          const Icon = item.icon;
          const count = orders.filter(item.match).length;
          return (
            <button
              className={status === item.value ? `status-summary-card active status-${item.tone}` : `status-summary-card status-${item.tone}`}
              onClick={() => setStatus(status === item.value ? 'all' : item.value)}
              key={item.label}
            >
              <Icon size={17} />
              <span>{item.label}</span>
              <strong>{count}</strong>
            </button>
          );
        })}
      </div>
      <div className="filter-row order-filter-row">
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search order number, customer, mobile, email" />
        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="all">All statuses</option>
          {['Pending', 'Confirmed', 'Preparing', 'Ready for Pickup', 'Ready to Serve', 'Out for Delivery', 'Completed', 'Cancelled', 'Refunded'].map((orderStatus) => (
            <option value={orderStatus} key={orderStatus}>
              {orderStatus}
            </option>
          ))}
        </select>
        <select value={payment} onChange={(event) => setPayment(event.target.value)}>
          <option value="all">All payment methods</option>
          <option value="cash">Cash</option>
          <option value="gcash_online">GCash Online</option>
          <option value="gcash_manual">Manual GCash</option>
        </select>
      </div>
      <OrderTable orders={filteredOrders} updateOrderStatus={updateOrderStatus} onView={setSelectedOrder} onDelete={setDeleteTarget} />
      {filteredOrders.length === 0 && (
        <div className="empty-state order-empty-state">
          <ClipboardList />
          <strong>No matching orders</strong>
          <span>Try another search term or clear the filters.</span>
        </div>
      )}
      {selectedOrder && <OrderDetailsModal order={selectedOrder} onClose={() => setSelectedOrder(null)} />}
      {deleteTarget && <DeleteOrderDialog order={deleteTarget} onCancel={() => setDeleteTarget(null)} onConfirm={confirmDelete} />}
    </div>
  );
}

function OrderTable({
  orders,
  updateOrderStatus,
  onView,
  onDelete,
}: {
  orders: Order[];
  updateOrderStatus: (id: string, status: OrderStatus) => void;
  onView?: (order: Order) => void;
  onDelete?: (order: Order) => void;
}) {
  return (
    <div className="table-wrap">
      <table className="order-table">
        <thead>
          <tr>
            <th>Order</th>
            <th>Customer</th>
            <th>Type</th>
            <th>Payment</th>
            <th>Total</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => {
            const editableStatuses = statusesForOrderType(order.orderType);
            const currentStatusIsEditable = editableStatuses.includes(order.status);
            return (
            <tr className={`order-row status-row-${statusClassName(order.status)}`} key={order.id}>
              <td>
                <strong>{order.orderNumber}</strong>
                <small>{new Date(order.createdAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}</small>
              </td>
              <td>
                {order.details.name}
                <small>{order.details.mobile}</small>
              </td>
              <td>{displayOrderType(order.orderType)}</td>
              <td>
                <span className={`payment-badge ${order.paymentMethod}`}>{paymentLabel(order.paymentMethod, order.orderType)}</span>
                <small>{order.paymentStatus.replace(/_/g, ' ')}</small>
              </td>
              <td>{peso.format(order.total)}</td>
              <td>
                <div className="status-control">
                  <span className={`status-pill status-${statusClassName(order.status)}`}>{order.status}</span>
                  <label className={`status-select-shell status-${statusClassName(order.status)}`}>
                    <span className="status-dot" aria-hidden="true" />
                    <select
                      className="status-select"
                      value={currentStatusIsEditable ? order.status : ''}
                      onChange={(event) => updateOrderStatus(order.id, event.target.value as OrderStatus)}
                      aria-label={`Update ${order.orderNumber} status`}
                    >
                      {!currentStatusIsEditable && <option value="">Choose next status</option>}
                      {editableStatuses.map((statusOption) => (
                        <option key={statusOption}>{statusOption}</option>
                    ))}
                    </select>
                  </label>
                </div>
              </td>
              <td>
                <div className="order-actions">
                  {onView && (
                    <button className="secondary-button order-action-button view-action" onClick={() => onView(order)}>
                      <Eye size={15} /> View
                    </button>
                  )}
                  {onDelete && (
                    <button className="danger-button order-action-button" onClick={() => onDelete(order)}>
                      <Trash2 size={15} /> Delete
                    </button>
                  )}
                </div>
              </td>
            </tr>
          )})}
        </tbody>
      </table>
    </div>
  );
}

function OrderDetailsModal({ order, onClose }: { order: Order; onClose: () => void }) {
  return (
    <div className="product-editor-backdrop" role="dialog" aria-modal="true" aria-label="Order details">
      <section className="order-details-modal">
        <div className="product-editor-header">
          <div>
            <span>Order details</span>
            <h3>{order.orderNumber}</h3>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close order details">
            <X />
          </button>
        </div>
        <div className="order-details-grid">
          <div className="detail-card">
            <strong>Customer</strong>
            <span>{order.details.name}</span>
            <span>{order.details.mobile}</span>
            {order.details.email && <span>{order.details.email}</span>}
          </div>
          <div className="detail-card">
            <strong>Fulfillment</strong>
            <span>{displayOrderType(order.orderType)}</span>
            {order.orderType === 'delivery' && <span>{order.details.address}, {order.details.barangay}, {order.details.city}</span>}
            {order.orderType === 'pickup' && <span>{order.details.pickupAt}</span>}
            {order.orderType === 'dine_in' && <span>Table {order.details.tableNumber}</span>}
          </div>
          <div className="detail-card">
            <strong>Payment</strong>
            <span>{paymentLabel(order.paymentMethod, order.orderType)}</span>
            <span>{order.paymentStatus.replace(/_/g, ' ')}</span>
          </div>
        </div>
        <div className="detail-card">
          <strong>Items</strong>
          {order.items.map((item) => (
            <span key={item.cartId}>
              {item.quantity}x {item.product.name} - {peso.format(itemTotal(item))}
            </span>
          ))}
        </div>
        <div className="total-box flat">
          <div><span>Subtotal</span><strong>{peso.format(order.subtotal)}</strong></div>
          <div><span>Delivery fee</span><strong>{peso.format(order.deliveryFee)}</strong></div>
          <div><span>Discount</span><strong>-{peso.format(order.discount)}</strong></div>
          <div className="grand-total"><span>Total</span><strong>{peso.format(order.total)}</strong></div>
        </div>
      </section>
    </div>
  );
}

function DeleteOrderDialog({ order, onCancel, onConfirm }: { order: Order; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="product-editor-backdrop" role="dialog" aria-modal="true" aria-label="Delete order confirmation">
      <section className="delete-dialog">
        <div className="danger-icon-large">
          <Trash2 />
        </div>
        <h3>Delete this order?</h3>
        <p>
          This will remove <strong>{order.orderNumber}</strong> for {order.details.name}. This action cannot be undone.
        </p>
        <div className="delete-dialog-actions">
          <button className="secondary-button" onClick={onCancel}>
            Keep order
          </button>
          <button className="danger-button solid" onClick={onConfirm}>
            Delete order
          </button>
        </div>
      </section>
    </div>
  );
}

const emptyProductDraft: Omit<Product, 'id' | 'variants' | 'addons'> = {
  name: '',
  description: '',
  category: 'Takoyaki',
  image: 'https://images.unsplash.com/photo-1645696301019-35adcc18fc21?auto=format&fit=crop&w=900&q=80',
  regularPrice: 0,
  promoPrice: undefined,
  stock: 999,
  available: true,
  featured: false,
};

function ProductAdmin({ products, setProducts }: { products: Product[]; setProducts: (products: Product[]) => void }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState(emptyProductDraft);
  const [saved, setSaved] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const editingProduct = products.find((product) => product.id === editingId);

  function startEdit(product: Product) {
    setEditingId(product.id);
    setDraft({
      name: product.name,
      description: product.description,
      category: product.category,
      image: product.image,
      regularPrice: product.regularPrice,
      promoPrice: product.promoPrice,
      stock: product.stock,
      available: product.available,
      featured: product.featured,
    });
    setSaved(false);
    setEditorOpen(true);
  }

  function resetForm() {
    setEditingId(null);
    setDraft(emptyProductDraft);
    setEditorOpen(false);
  }

  function saveProduct() {
    if (!draft.name.trim() || !draft.description.trim() || !draft.category.trim()) return;
    const cleanDraft = {
      ...draft,
      name: draft.name.trim(),
      description: draft.description.trim(),
      category: draft.category.trim(),
      promoPrice: draft.promoPrice && draft.promoPrice > 0 ? draft.promoPrice : undefined,
      regularPrice: Math.max(0, draft.regularPrice),
      stock: draft.available ? Math.max(1, Math.round(draft.stock || 999)) : 0,
    };

    if (editingProduct) {
      setProducts(products.map((product) => (product.id === editingProduct.id ? { ...product, ...cleanDraft } : product)));
    } else {
      setProducts([
        {
          id: `product-${crypto.randomUUID()}`,
          ...cleanDraft,
          variants: [],
          addons: [],
        },
        ...products,
      ]);
    }

    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
    resetForm();
  }

  function startNewProduct() {
    setEditingId(null);
    setDraft(emptyProductDraft);
    setSaved(false);
    setEditorOpen(true);
  }

  function toggleArchive(product: Product) {
    setProducts(products.map((entry) => (entry.id === product.id ? { ...entry, available: !entry.available } : entry)));
  }

  function deleteProduct(product: Product) {
    if (!window.confirm(`Delete ${product.name}? This removes it from the storefront preview.`)) return;
    setProducts(products.filter((entry) => entry.id !== product.id));
  }

  return (
    <div className="admin-section">
      <div className="admin-title-row">
        <h2>Product management</h2>
        <button onClick={startNewProduct}>
          <Plus size={16} /> New product
        </button>
      </div>
      {saved && (
        <div className="saved-banner">
          <CheckCircle2 size={18} /> Product changes saved and updated on the website.
        </div>
      )}
      {editorOpen && (
        <div className="product-editor-backdrop" role="dialog" aria-modal="true" aria-label="Product editor">
          <div className="product-editor">
            <div className="product-editor-header">
              <div>
                <span>{editingProduct ? 'Editing product' : 'New product'}</span>
                <h3>{editingProduct ? 'Update menu item' : 'Add menu item'}</h3>
              </div>
              <button className="icon-button" onClick={resetForm} aria-label="Close product editor">
                <X />
              </button>
            </div>
            <div className="product-editor-content">
              <div className="product-editor-preview">
                <img src={draft.image} alt="" />
                <span>{draft.category || 'Category'}</span>
                <strong>{draft.name || 'Product name'}</strong>
              </div>
              <div className="product-form-grid">
                <label>
                  Product name
                  <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
                </label>
                <label>
                  Category
                  <input value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} />
                </label>
                <label className="wide-field">
                  Description
                  <textarea rows={3} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
                </label>
                <label className="wide-field">
                  Image URL
                  <input value={draft.image} onChange={(event) => setDraft({ ...draft, image: event.target.value })} />
                </label>
                <label>
                  Regular price
                  <input
                    type="number"
                    min="0"
                    value={draft.regularPrice}
                    onChange={(event) => setDraft({ ...draft, regularPrice: Number(event.target.value) })}
                  />
                </label>
                <label>
                  Promo price
                  <input
                    type="number"
                    min="0"
                    value={draft.promoPrice ?? ''}
                    onChange={(event) => setDraft({ ...draft, promoPrice: event.target.value ? Number(event.target.value) : undefined })}
                  />
                </label>
                <div className="product-switches">
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={draft.available}
                      onChange={(event) => setDraft({ ...draft, available: event.target.checked })}
                    />
                    Available
                  </label>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={draft.featured}
                      onChange={(event) => setDraft({ ...draft, featured: event.target.checked })}
                    />
                    Featured
                  </label>
                </div>
                <div className="product-form-actions wide-field">
                  <button className="save-button" onClick={saveProduct}>
                    <Save size={16} /> {editingProduct ? 'Save product' : 'Add product'}
                  </button>
                  <button className="secondary-button" onClick={resetForm}>
                    <X size={16} /> Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="product-admin-grid">
        {products.map((product) => (
          <article className="mini-product" key={product.id}>
            <img src={product.image} alt="" />
            <div>
              <strong>{product.name}</strong>
              <span>{product.category}</span>
            </div>
            <span>{peso.format(product.promoPrice ?? product.regularPrice)}</span>
            <span className={product.available ? 'availability available' : 'availability unavailable'}>
              {product.available ? 'Available' : 'Archived'}
            </span>
            <div className="mini-product-actions">
              <button onClick={() => startEdit(product)} aria-label={`Edit ${product.name}`}>
                <Edit3 size={15} />
              </button>
              <button onClick={() => toggleArchive(product)}>{product.available ? 'Archive' : 'Restore'}</button>
              <button className="danger-icon" onClick={() => deleteProduct(product)} aria-label={`Delete ${product.name}`}>
                <Trash2 size={15} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function InventoryAdmin({
  products,
  logs,
  onAdjustStock,
}: {
  products: Product[];
  logs: InventoryLog[];
  onAdjustStock: (productId: string, quantity: number, reason: string) => void;
}) {
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id ?? '');
  const [quantity, setQuantity] = useState(0);
  const [reason, setReason] = useState('');
  const totalStock = products.reduce((sum, product) => sum + product.stock, 0);
  const lowStock = products.filter((product) => product.available && product.stock <= 10);
  const outOfStock = products.filter((product) => product.stock <= 0).length;
  const inventoryValue = products.reduce((sum, product) => sum + product.stock * (product.promoPrice ?? product.regularPrice), 0);

  function submitAdjustment() {
    if (!selectedProductId || quantity === 0 || !reason.trim()) {
      window.alert('Choose a product, enter a non-zero quantity, and add a reason.');
      return;
    }

    onAdjustStock(selectedProductId, Math.round(quantity), reason.trim());
    setQuantity(0);
    setReason('');
  }

  return (
    <div className="inventory-dashboard">
      <section className="admin-hero-panel inventory-hero">
        <div>
          <span>Inventory control</span>
          <h2>Stock movement and alerts</h2>
          <p>Stock updates automatically when orders are confirmed and restores when eligible orders are cancelled or refunded.</p>
        </div>
      </section>

      <div className="metric-grid metric-grid-rich">
        <Metric label="Total stock" value={totalStock.toString()} icon={<Package size={18} />} tone="gold" />
        <Metric label="Low stock" value={lowStock.length.toString()} icon={<Clock3 size={18} />} tone="red" />
        <Metric label="Out of stock" value={outOfStock.toString()} icon={<Trash2 size={18} />} tone="muted" />
        <Metric label="Stock value" value={peso.format(inventoryValue)} icon={<WalletCards size={18} />} tone="green" />
      </div>

      <div className="inventory-grid">
        <section className="insight-card stock-adjust-card">
          <div className="insight-title">
            <SlidersHorizontal size={18} />
            <h3>Manual stock adjustment</h3>
          </div>
          <label>
            Product
            <select value={selectedProductId} onChange={(event) => setSelectedProductId(event.target.value)}>
              {products.map((product) => (
                <option value={product.id} key={product.id}>
                  {product.name} · current {product.stock}
                </option>
              ))}
            </select>
          </label>
          <label>
            Quantity change
            <input type="number" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} placeholder="Use -5 or 10" />
          </label>
          <label>
            Reason
            <input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Example: supplier delivery, spoilage, recount" />
          </label>
          <button className="save-button" onClick={submitAdjustment}>
            <Save size={16} /> Save adjustment
          </button>
        </section>

        <section className="insight-card">
          <div className="insight-title">
            <Package size={18} />
            <h3>Low-stock watchlist</h3>
          </div>
          <div className="rank-list compact">
            {lowStock.length > 0 ? (
              lowStock.map((product) => (
                <div key={product.id}>
                  <span>{product.stock}</span>
                  <strong>{product.name}</strong>
                  <small>{product.category}</small>
                </div>
              ))
            ) : (
              <p>No low-stock items right now.</p>
            )}
          </div>
        </section>
      </div>

      <section className="admin-section">
        <div className="admin-title-row">
          <div>
            <h2>Product stock levels</h2>
            <p>Update products in Product Management, or use manual adjustment for stock count changes.</p>
          </div>
        </div>
        <div className="inventory-table-grid">
          {products.map((product) => {
            const stockLevel = product.stock <= 0 ? 'empty' : product.stock <= 10 ? 'low' : 'healthy';
            return (
              <article className={`stock-card stock-${stockLevel}`} key={product.id}>
                <img src={product.image} alt="" />
                <div>
                  <strong>{product.name}</strong>
                  <span>{product.category}</span>
                </div>
                <b>{product.stock}</b>
                <small>{stockLevel === 'healthy' ? 'Healthy' : stockLevel === 'low' ? 'Low stock' : 'Out of stock'}</small>
              </article>
            );
          })}
        </div>
      </section>

      <section className="admin-section">
        <div className="admin-title-row">
          <div>
            <h2>Inventory transaction history</h2>
            <p>Latest order deductions, restorations, and manual adjustments.</p>
          </div>
        </div>
        <div className="audit-list enhanced">
          {logs.length > 0 ? (
            logs.slice(0, 12).map((log) => (
              <p key={log.id}>
                <strong>{log.quantity > 0 ? `+${log.quantity}` : log.quantity}</strong>
                <span>{log.productName}</span>
                <small>{log.reason} · {new Date(log.createdAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}</small>
              </p>
            ))
          ) : (
            <p>
              <strong>0</strong>
              <span>No inventory movements yet.</span>
              <small>Confirm an order or save a manual adjustment to create history.</small>
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

function ReportsAdmin({ orders, products }: { orders: Order[]; products: Product[] }) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'custom'>('daily');
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);

  const filteredOrders = orders.filter((order) => {
    const orderDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date(order.createdAt));
    if (period === 'custom') return orderDay >= fromDate && orderDay <= toDate;
    if (period === 'daily') return orderDay === today;

    const orderTime = new Date(order.createdAt).getTime();
    const now = new Date().getTime();
    const days = period === 'weekly' ? 7 : 31;
    return orderTime >= now - days * 24 * 60 * 60 * 1000;
  });
  const revenueOrders = filteredOrders.filter(isRevenueOrder);
  const totalSales = revenueOrders.reduce((sum, order) => sum + order.total, 0);
  const cash = revenueOrders.filter((order) => order.paymentMethod === 'cash').reduce((sum, order) => sum + order.total, 0);
  const gcashOnline = revenueOrders.filter((order) => order.paymentMethod === 'gcash_online').reduce((sum, order) => sum + order.total, 0);
  const gcashManual = revenueOrders.filter((order) => order.paymentMethod === 'gcash_manual').reduce((sum, order) => sum + order.total, 0);
  const productRows = productSalesRows(filteredOrders);
  const categoryRows = categorySalesRows(filteredOrders);
  const soldProductNames = new Set(productRows.map((row) => row.name));
  const leastSellers = products
    .filter((product) => !soldProductNames.has(product.name))
    .slice(0, 4)
    .map((product) => ({ name: product.name, category: product.category, quantity: 0, revenue: 0 }));
  const orderTypeRows = ['dine_in', 'pickup', 'delivery'].map((type) => ({
    label: displayOrderType(type as OrderType),
    count: filteredOrders.filter((order) => order.orderType === type).length,
    revenue: revenueOrders.filter((order) => order.orderType === type).reduce((sum, order) => sum + order.total, 0),
  }));

  function exportCsv() {
    const header = ['Order Number', 'Date', 'Customer', 'Type', 'Payment', 'Status', 'Subtotal', 'Delivery Fee', 'Discount', 'Total'];
    const rows = filteredOrders.map((order) => [
      order.orderNumber,
      new Date(order.createdAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' }),
      order.details.name,
      displayOrderType(order.orderType),
      paymentLabel(order.paymentMethod, order.orderType),
      order.status,
      order.subtotal.toString(),
      order.deliveryFee.toString(),
      order.discount.toString(),
      order.total.toString(),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sales-report-${period}-${today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="reports-dashboard">
      <section className="admin-hero-panel report-hero">
        <div>
          <span>Sales intelligence</span>
          <h2>Reports and product performance</h2>
          <p>Filter orders by period, review payment mix, and export a CSV for bookkeeping.</p>
        </div>
        <button className="print-report-button" onClick={window.print}>
          <Printer size={16} /> Print view
        </button>
      </section>

      <section className="admin-section report-controls">
        <div className="filter-row">
          <select value={period} onChange={(event) => setPeriod(event.target.value as 'daily' | 'weekly' | 'monthly' | 'custom')}>
            <option value="daily">Today</option>
            <option value="weekly">Last 7 days</option>
            <option value="monthly">Last 31 days</option>
            <option value="custom">Custom date</option>
          </select>
          {period === 'custom' && (
            <>
              <input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
              <input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} />
            </>
          )}
          <button onClick={exportCsv}>
            <ClipboardList size={16} /> Export CSV
          </button>
        </div>
      </section>

      <div className="report-grid metric-grid-rich">
        <Metric label="Total sales" value={peso.format(totalSales)} icon={<BarChart3 size={18} />} tone="green" />
        <Metric label="Orders in report" value={filteredOrders.length.toString()} icon={<ClipboardList size={18} />} tone="gold" />
        <Metric label="Completed" value={filteredOrders.filter((order) => order.status === 'Completed').length.toString()} icon={<CheckCircle2 size={18} />} tone="green" />
        <Metric label="Cancelled/refunded" value={filteredOrders.filter((order) => ['Cancelled', 'Refunded'].includes(order.status)).length.toString()} icon={<Trash2 size={18} />} tone="red" />
      </div>

      <div className="overview-grid report-detail-grid">
        <section className="insight-card">
          <div className="insight-title">
            <WalletCards size={18} />
            <h3>Sales by payment method</h3>
          </div>
          <div className="split-bars">
            <ProgressRow label="Cash" value={cash} total={Math.max(totalSales, 1)} />
            <ProgressRow label="GCash Online" value={gcashOnline} total={Math.max(totalSales, 1)} />
            <ProgressRow label="Manual GCash" value={gcashManual} total={Math.max(totalSales, 1)} />
          </div>
        </section>

        <section className="insight-card">
          <div className="insight-title">
            <Truck size={18} />
            <h3>Sales by order type</h3>
          </div>
          <div className="report-list">
            {orderTypeRows.map((row) => (
              <div key={row.label}>
                <span>{row.label}</span>
                <strong>{row.count} orders</strong>
                <small>{peso.format(row.revenue)}</small>
              </div>
            ))}
          </div>
        </section>

        <section className="insight-card">
          <div className="insight-title">
            <Package size={18} />
            <h3>Sales by category</h3>
          </div>
          <div className="report-list">
            {categoryRows.length > 0 ? (
              categoryRows.map((row) => (
                <div key={row.category}>
                  <span>{row.category}</span>
                  <strong>{row.quantity} sold</strong>
                  <small>{peso.format(row.revenue)}</small>
                </div>
              ))
            ) : (
              <p>No category sales for this period.</p>
            )}
          </div>
        </section>

        <section className="insight-card">
          <div className="insight-title">
            <Star size={18} />
            <h3>Best and least sellers</h3>
          </div>
          <div className="rank-list">
            {productRows.slice(0, 4).map((product, index) => (
              <div key={product.name}>
                <span>{index + 1}</span>
                <strong>{product.name}</strong>
                <small>{product.quantity} sold · {peso.format(product.revenue)}</small>
              </div>
            ))}
            {productRows.length === 0 && <p>No sold products yet.</p>}
            {leastSellers.map((product) => (
              <div key={product.name}>
                <span>0</span>
                <strong>{product.name}</strong>
                <small>Least seller · {product.category}</small>
              </div>
            ))}
          </div>
        </section>
      </div>
      <div className="print-report">
        <CalendarClock />
        <span>Report period uses Asia/Manila dates. In Supabase production, these calculations should move into reporting views/RPCs for secured server-side totals.</span>
      </div>
    </div>
  );
}

function SettingsAdmin({
  store,
  setStore,
}: {
  store: StoreBrand;
  setStore: (store: StoreBrand) => void;
}) {
  const [draft, setDraft] = useState<StoreBrand>(store);
  const [saved, setSaved] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const settingsTabs = [
    { id: 'identity', label: 'Identity', icon: Settings },
    { id: 'business', label: 'Business', icon: MapPin },
    { id: 'ordering', label: 'Ordering', icon: Truck },
    { id: 'payments', label: 'Payments', icon: WalletCards },
    { id: 'hero', label: 'Hero Cards', icon: Star },
  ] as const;
  const [settingsTab, setSettingsTab] = useState<(typeof settingsTabs)[number]['id']>('identity');

  function updateDraft(update: Partial<StoreBrand>) {
    setDraft((current) => ({ ...current, ...update }));
    setSaved(false);
    setErrors([]);
  }

  function handleLogoUpload(file?: File) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setDraft((current) => ({ ...current, logoImage: String(reader.result) }));
      setSaved(false);
    };
    reader.readAsDataURL(file);
  }

  function saveSettings() {
    const validationErrors: string[] = [];
    if (!draft.name.trim()) validationErrors.push('Business name is required.');
    if (!draft.logo.trim()) validationErrors.push('Logo text is required.');
    if (!draft.tagline.trim()) validationErrors.push('Store tagline is required.');
    if (!draft.address.trim()) validationErrors.push('Address is required.');
    if (!draft.hours.trim()) validationErrors.push('Store hours are required.');
    if (!isValidPhilippineMobile(draft.contact)) validationErrors.push('Use a valid Philippine contact number, like +639171234567 or 09171234567.');
    if (draft.messengerUrl.trim() && !/^https?:\/\/.+/i.test(draft.messengerUrl.trim())) validationErrors.push('Messenger/Facebook link must start with http:// or https://.');
    if (draft.minimumOrder < 0) validationErrors.push('Minimum order cannot be negative.');
    if (!draft.enableDineIn && !draft.enablePickup && !draft.enableDelivery) validationErrors.push('Enable at least one order type.');
    if (!draft.enableCash && !draft.enableGcashOnline && !draft.enableGcashManual) validationErrors.push('Enable at least one payment method.');
    if ((draft.enableGcashManual || draft.enableGcashOnline) && !draft.gcashName.trim()) validationErrors.push('GCash account name is required when GCash is enabled.');
    if ((draft.enableGcashManual || draft.enableGcashOnline) && !draft.gcashMasked.trim()) validationErrors.push('Masked GCash number is required when GCash is enabled.');

    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    setStore(draft);
    setErrors([]);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
  }

  return (
    <div className="admin-section settings-grid">
      <div className="admin-title-row">
        <h2>System settings</h2>
        <button className="save-button" onClick={saveSettings}>
          <Save size={16} /> Save changes
        </button>
      </div>
      {saved && (
        <div className="saved-banner">
          <CheckCircle2 size={18} /> Store settings saved and applied to the customer website.
        </div>
      )}
      {errors.length > 0 && (
        <div className="validation-panel" role="alert">
          <strong>Settings need attention:</strong>
          {errors.map((error) => (
            <span key={error}>{error}</span>
          ))}
        </div>
      )}

      <div className="settings-tabs" aria-label="Settings sections">
        {settingsTabs.map((entry) => {
          const Icon = entry.icon;
          return (
            <button className={settingsTab === entry.id ? 'active' : ''} onClick={() => setSettingsTab(entry.id)} key={entry.id}>
              <Icon size={16} /> {entry.label}
            </button>
          );
        })}
      </div>

      {settingsTab === 'identity' && <div className="settings-card">
        <div className="settings-card-title">
          <Settings size={18} />
          <div>
            <strong>Store identity</strong>
            <span>These details appear in the header, hero, and footer.</span>
          </div>
        </div>
        <div className="settings-fields two-column">
          <label>
            Business name
            <input value={draft.name} onChange={(event) => updateDraft({ name: event.target.value })} required />
          </label>
          <label>
            Logo text
            <input maxLength={8} value={draft.logo} onChange={(event) => updateDraft({ logo: event.target.value.toUpperCase() })} required />
          </label>
          <label className="wide-field">
            Store tagline
            <textarea rows={3} value={draft.tagline} onChange={(event) => updateDraft({ tagline: event.target.value })} required />
          </label>
          <label className="wide-field">
            Upload logo
            <input type="file" accept="image/*" onChange={(event) => handleLogoUpload(event.target.files?.[0])} />
          </label>
        </div>
        <div className="logo-preview">
          <LogoMark store={draft} />
          <span>Live logo preview</span>
        </div>
      </div>}

      {settingsTab === 'business' && <div className="settings-card">
        <div className="settings-card-title">
          <MapPin size={18} />
          <div>
            <strong>Business information</strong>
            <span>Saved values update the customer website footer.</span>
          </div>
        </div>
        <div className="settings-fields two-column">
          <label className="wide-field">
            Address
            <input value={draft.address} onChange={(event) => updateDraft({ address: event.target.value })} required />
          </label>
          <label>
            Store hours
            <input value={draft.hours} onChange={(event) => updateDraft({ hours: event.target.value })} required />
          </label>
          <label>
            Contact number
            <input type="tel" value={draft.contact} onChange={(event) => updateDraft({ contact: event.target.value })} required />
          </label>
          <label className="wide-field">
            Social links
            <input value={draft.socials} onChange={(event) => updateDraft({ socials: event.target.value })} placeholder="Facebook / Instagram / TikTok" />
          </label>
          <label className="wide-field">
            Messenger or Facebook order link
            <input
              type="url"
              value={draft.messengerUrl}
              onChange={(event) => updateDraft({ messengerUrl: event.target.value })}
              placeholder="https://m.me/yourpage"
            />
          </label>
        </div>
      </div>}

      {settingsTab === 'ordering' && <div className="settings-card">
        <div className="settings-card-title">
          <Truck size={18} />
          <div>
            <strong>Ordering controls</strong>
            <span>Turn customer order types on or off instantly.</span>
          </div>
        </div>
        <div className="settings-fields two-column">
          <label>
            Minimum order
            <input
              type="number"
              min="0"
              value={draft.minimumOrder}
              onChange={(event) => updateDraft({ minimumOrder: Number(event.target.value) || 0 })}
            />
          </label>
          <label className="check-row strong-toggle">
            <input type="checkbox" checked={draft.onlineClosed} onChange={(event) => updateDraft({ onlineClosed: event.target.checked })} />
            Temporarily close online ordering
          </label>
        </div>
        <div className="settings-toggle-grid">
          <ToggleCard checked={draft.enableDineIn} icon={<ReceiptText size={18} />} title="Dine-in" body="Show dine-in checkout." onChange={(enableDineIn) => updateDraft({ enableDineIn })} />
          <ToggleCard checked={draft.enablePickup} icon={<ShoppingBag size={18} />} title="Pickup" body="Allow pickup orders." onChange={(enablePickup) => updateDraft({ enablePickup })} />
          <ToggleCard checked={draft.enableDelivery} icon={<Truck size={18} />} title="Delivery" body="Allow delivery orders." onChange={(enableDelivery) => updateDraft({ enableDelivery })} />
        </div>
      </div>}

      {settingsTab === 'payments' && <div className="settings-card">
        <div className="settings-card-title">
          <WalletCards size={18} />
          <div>
            <strong>Payment methods</strong>
            <span>Disabled methods are hidden from customer checkout.</span>
          </div>
        </div>
        <div className="settings-toggle-grid">
          <ToggleCard checked={draft.enableCash} icon={<WalletCards size={18} />} title="Cash" body="Cash at counter, pickup, or delivery." onChange={(enableCash) => updateDraft({ enableCash })} />
          <ToggleCard checked={draft.enableGcashOnline} icon={<CreditCard size={18} />} title="GCash online" body="Prepared for gateway test mode." onChange={(enableGcashOnline) => updateDraft({ enableGcashOnline })} />
          <ToggleCard checked={draft.enableGcashManual} icon={<Upload size={18} />} title="Manual GCash" body="Show QR and proof upload." onChange={(enableGcashManual) => updateDraft({ enableGcashManual })} />
        </div>
        <div className="settings-fields two-column">
          <label>
            GCash account name
            <input value={draft.gcashName} onChange={(event) => updateDraft({ gcashName: event.target.value })} />
          </label>
          <label>
            Masked GCash number
            <input value={draft.gcashMasked} onChange={(event) => updateDraft({ gcashMasked: event.target.value })} placeholder="0917 *** 4567" />
          </label>
        </div>
      </div>}

      {settingsTab === 'hero' && (
        <div className="settings-card">
          <div className="settings-card-title">
            <Star size={18} />
            <div>
              <strong>Hero feature cards</strong>
              <span>Customize the two featured cards shown on the customer homepage.</span>
            </div>
          </div>
          <div className="hero-settings-grid">
            <div className="hero-settings-preview">
              <div className="dish-card" style={{ '--dish-image': `url("${draft.heroFeatureOneImage}")` } as CSSProperties}>
                <span>{draft.heroFeatureOneLabel || 'Label'}</span>
                <strong>{draft.heroFeatureOneTitle || 'Feature title'}</strong>
              </div>
              <div className="settings-fields">
                <label>
                  First card label
                  <input value={draft.heroFeatureOneLabel} onChange={(event) => updateDraft({ heroFeatureOneLabel: event.target.value })} />
                </label>
                <label>
                  First card title
                  <input value={draft.heroFeatureOneTitle} onChange={(event) => updateDraft({ heroFeatureOneTitle: event.target.value })} />
                </label>
                <label>
                  First card image URL
                  <input value={draft.heroFeatureOneImage} onChange={(event) => updateDraft({ heroFeatureOneImage: event.target.value })} />
                </label>
              </div>
            </div>
            <div className="hero-settings-preview">
              <div className="dish-card" style={{ '--dish-image': `url("${draft.heroFeatureTwoImage}")` } as CSSProperties}>
                <span>{draft.heroFeatureTwoLabel || 'Label'}</span>
                <strong>{draft.heroFeatureTwoTitle || 'Feature title'}</strong>
              </div>
              <div className="settings-fields">
                <label>
                  Second card label
                  <input value={draft.heroFeatureTwoLabel} onChange={(event) => updateDraft({ heroFeatureTwoLabel: event.target.value })} />
                </label>
                <label>
                  Second card title
                  <input value={draft.heroFeatureTwoTitle} onChange={(event) => updateDraft({ heroFeatureTwoTitle: event.target.value })} />
                </label>
                <label>
                  Second card image URL
                  <input value={draft.heroFeatureTwoImage} onChange={(event) => updateDraft({ heroFeatureTwoImage: event.target.value })} />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ToggleCard({
  checked,
  icon,
  title,
  body,
  onChange,
}: {
  checked: boolean;
  icon: JSX.Element;
  title: string;
  body: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={checked ? 'toggle-card active' : 'toggle-card'}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="toggle-icon">{icon}</span>
      <strong>{title}</strong>
      <small>{body}</small>
      <em>{checked ? 'Enabled' : 'Disabled'}</em>
    </label>
  );
}

export { App };
