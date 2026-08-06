import type { CartItem, OrderType } from './types';

export const peso = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
});

export function itemUnitPrice(item: CartItem) {
  const base = item.product.promoPrice ?? item.product.regularPrice;
  const variants = Object.entries(item.variantSelections).reduce((sum, [variantId, optionId]) => {
    const variant = item.product.variants.find((entry) => entry.id === variantId);
    const option = variant?.options.find((entry) => entry.id === optionId);
    return sum + (option?.priceDelta ?? 0);
  }, 0);
  const addons = Object.entries(item.addonSelections).reduce((sum, [groupId, optionIds]) => {
    const group = item.product.addons.find((entry) => entry.id === groupId);
    return (
      sum +
      optionIds.reduce((inner, optionId) => {
        const option = group?.options.find((entry) => entry.id === optionId);
        return inner + (option?.price ?? 0);
      }, 0)
    );
  }, 0);
  return base + variants + addons;
}

export function itemTotal(item: CartItem) {
  return itemUnitPrice(item) * item.quantity;
}

export function cartSubtotal(items: CartItem[]) {
  return items.reduce((sum, item) => sum + itemTotal(item), 0);
}

export function calculateTotals(items: CartItem[], orderType: OrderType, deliveryFee: number) {
  const subtotal = cartSubtotal(items);
  const discount = subtotal >= 500 ? Math.round(subtotal * 0.06) : 0;
  return {
    subtotal,
    deliveryFee: orderType === 'delivery' ? deliveryFee : 0,
    discount,
    total: subtotal + (orderType === 'delivery' ? deliveryFee : 0) - discount,
  };
}

export function displayOrderType(orderType: OrderType) {
  return {
    dine_in: 'Dine-in',
    pickup: 'Pickup',
    delivery: 'Delivery',
  }[orderType];
}
