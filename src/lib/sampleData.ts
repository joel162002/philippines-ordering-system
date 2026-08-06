import type { Order, Product } from './types';

export const business = {
  name: 'Sora Sips Takoyaki & Ramen',
  logo: 'SORA',
  tagline: 'Fresh fruit drinks, saucy takoyaki, and comforting ramen bowls made for barkada cravings.',
  address: '123 Mabini Street, Barangay San Isidro, Quezon City',
  hours: 'Daily, 10:00 AM - 10:00 PM',
  contact: '+63 917 123 4567',
  socials: ['Facebook', 'Instagram', 'TikTok'],
  gcashName: 'Barangay Bistro PH',
  gcashMasked: '0917 *** 4567',
  minimumOrder: 150,
};

export const deliveryAreas = [
  { id: 'san-isidro', name: 'San Isidro', city: 'Quezon City', fee: 45 },
  { id: 'bagong-pagasa', name: 'Bagong Pag-asa', city: 'Quezon City', fee: 65 },
  { id: 'pinyahan', name: 'Pinyahan', city: 'Quezon City', fee: 75 },
];

export const products: Product[] = [
  {
    id: 'drink-01',
    name: 'Strawberry Yakult Cooler',
    description: 'Bright strawberry puree, Yakult, ice, and a creamy fruit foam finish.',
    category: 'Drinks',
    image: 'https://images.unsplash.com/photo-1622597467836-f3285f2131b8?auto=format&fit=crop&w=900&q=80',
    regularPrice: 115,
    promoPrice: 99,
    stock: 36,
    available: true,
    featured: true,
    variants: [
      {
        id: 'rice',
        name: 'Cup size',
        options: [
          { id: 'medium', name: 'Medium', priceDelta: 0 },
          { id: 'large', name: 'Large', priceDelta: 25 },
        ],
      },
    ],
    addons: [
      {
        id: 'drink-toppings',
        name: 'Drink toppings',
        maxSelections: 3,
        options: [
          { id: 'nata', name: 'Nata de coco', price: 15, available: true },
          { id: 'pearls', name: 'Brown sugar pearls', price: 20, available: true },
          { id: 'cream', name: 'Cheese cream', price: 25, available: true },
        ],
      },
    ],
  },
  {
    id: 'takoyaki-01',
    name: 'Classic Octobits Takoyaki',
    description: 'Eight golden takoyaki balls with octopus bits, bonito flakes, mayo, and takoyaki sauce.',
    category: 'Takoyaki',
    image: 'https://images.unsplash.com/photo-1645696301019-35adcc18fc21?auto=format&fit=crop&w=900&q=80',
    regularPrice: 138,
    stock: 42,
    available: true,
    featured: true,
    variants: [
      {
        id: 'box',
        name: 'Serving size',
        options: [
          { id: 'eight', name: '8 pieces', priceDelta: 0 },
          { id: 'twelve', name: '12 pieces', priceDelta: 55 },
        ],
      },
    ],
    addons: [
      {
        id: 'takoyaki-toppings',
        name: 'Takoyaki toppings',
        maxSelections: 4,
        options: [
          { id: 'cheese', name: 'Cheese drizzle', price: 20, available: true },
          { id: 'bonito', name: 'Extra bonito flakes', price: 15, available: true },
          { id: 'nori', name: 'Aonori', price: 10, available: true },
          { id: 'spicy-mayo', name: 'Spicy mayo', price: 15, available: true },
        ],
      },
    ],
  },
  {
    id: 'ramen-01',
    name: 'Creamy Tonkotsu Ramen',
    description: 'Rich pork broth, springy noodles, chashu, egg, scallions, corn, and sesame oil.',
    category: 'Ramen',
    image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=900&q=80',
    regularPrice: 245,
    promoPrice: 225,
    stock: 18,
    available: true,
    featured: true,
    variants: [
      {
        id: 'spice',
        name: 'Spice level',
        options: [
          { id: 'mild', name: 'Mild', priceDelta: 0 },
          { id: 'spicy', name: 'Spicy', priceDelta: 0 },
          { id: 'volcano', name: 'Volcano', priceDelta: 15 },
        ],
      },
    ],
    addons: [
      {
        id: 'ramen-toppings',
        name: 'Ramen toppings',
        maxSelections: 5,
        options: [
          { id: 'ajitama', name: 'Ajitama egg', price: 35, available: true },
          { id: 'chashu', name: 'Extra chashu', price: 65, available: true },
          { id: 'corn', name: 'Butter corn', price: 25, available: true },
          { id: 'nori', name: 'Nori sheets', price: 20, available: true },
          { id: 'noodles', name: 'Extra noodles', price: 45, available: true },
        ],
      },
    ],
  },
  {
    id: 'drink-02',
    name: 'Matcha Brown Sugar Latte',
    description: 'Earthy matcha, milk, brown sugar syrup, and optional pearls.',
    category: 'Drinks',
    image: 'https://images.unsplash.com/photo-1571934811356-5cc061b6821f?auto=format&fit=crop&w=900&q=80',
    regularPrice: 135,
    stock: 0,
    available: false,
    featured: false,
    variants: [],
    addons: [
      {
        id: 'drink-toppings',
        name: 'Toppings',
        maxSelections: 2,
        options: [
          { id: 'pearls', name: 'Brown sugar pearls', price: 20, available: true },
          { id: 'cream', name: 'Cheese cream', price: 25, available: true },
        ],
      },
    ],
  },
  {
    id: 'takoyaki-02',
    name: 'Cheesy Bacon Takoyaki',
    description: 'Takoyaki with bacon bits, cheese sauce, bonito, seaweed, and sweet-savory glaze.',
    category: 'Takoyaki',
    image: 'https://images.unsplash.com/photo-1617196035154-1e7e6e28b0db?auto=format&fit=crop&w=900&q=80',
    regularPrice: 158,
    stock: 28,
    available: true,
    featured: false,
    variants: [
      {
        id: 'box',
        name: 'Serving size',
        options: [
          { id: 'eight', name: '8 pieces', priceDelta: 0 },
          { id: 'twelve', name: '12 pieces', priceDelta: 60 },
        ],
      },
    ],
    addons: [
      {
        id: 'takoyaki-toppings',
        name: 'Extra toppings',
        maxSelections: 3,
        options: [
          { id: 'cheese', name: 'Extra cheese', price: 25, available: true },
          { id: 'bacon', name: 'Extra bacon', price: 30, available: true },
          { id: 'spicy', name: 'Spicy glaze', price: 10, available: true },
        ],
      },
    ],
  },
  {
    id: 'ramen-02',
    name: 'Shoyu Chicken Ramen',
    description: 'Clear soy broth, chicken slices, noodles, mushrooms, egg, and scallions.',
    category: 'Ramen',
    image: 'https://images.unsplash.com/photo-1618889482923-38250401a84e?auto=format&fit=crop&w=900&q=80',
    regularPrice: 215,
    stock: 21,
    available: true,
    featured: false,
    variants: [
      {
        id: 'noodle',
        name: 'Noodle texture',
        options: [
          { id: 'firm', name: 'Firm', priceDelta: 0 },
          { id: 'regular', name: 'Regular', priceDelta: 0 },
          { id: 'soft', name: 'Soft', priceDelta: 0 },
        ],
      },
    ],
    addons: [
      {
        id: 'ramen-toppings',
        name: 'Ramen toppings',
        maxSelections: 5,
        options: [
          { id: 'egg', name: 'Ajitama egg', price: 35, available: true },
          { id: 'chicken', name: 'Extra chicken', price: 55, available: true },
          { id: 'mushroom', name: 'Mushrooms', price: 25, available: true },
          { id: 'nori', name: 'Nori sheets', price: 20, available: true },
        ],
      },
    ],
  },
];

export const seedOrders: Order[] = [
  {
    id: 'ord-1',
    orderNumber: 'BB-20260806-1024',
    orderType: 'delivery',
    paymentMethod: 'gcash_manual',
    paymentStatus: 'for_verification',
    status: 'For Payment Verification',
    details: {
      name: 'Mika Santos',
      mobile: '09171234567',
      barangay: 'San Isidro',
      city: 'Quezon City',
      address: '45 Narra Street',
      landmark: 'Near chapel',
    },
    items: [],
    subtotal: 383,
    deliveryFee: 45,
    discount: 0,
    total: 428,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'ord-2',
    orderNumber: 'BB-20260806-1025',
    orderType: 'pickup',
    paymentMethod: 'cash',
    paymentStatus: 'unpaid',
    status: 'Preparing',
    details: {
      name: 'Joel Cruz',
      mobile: '09998887777',
      pickupAt: '2026-08-06T18:30',
    },
    items: [],
    subtotal: 245,
    deliveryFee: 0,
    discount: 0,
    total: 245,
    createdAt: new Date().toISOString(),
  },
];
