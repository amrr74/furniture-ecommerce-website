/**
 * =========================================================
 * src/services/mockStore.js
 * MOCK MODE ONLY: shared in-memory orders store between
 * the storefront (api.js) and the admin panel (adminMock.js).
 * =========================================================
 */
import { MOCK_PRODUCTS } from "./mockData";

export const mockOrders = [];

export function recordMockOrder({ items, shipping, user }) {
  const lines = items.map(({ productId, quantity }) => {
    const product = MOCK_PRODUCTS.find((p) => p.id === productId);
    return {
      productId,
      name: product.name,
      nameAr: product.nameAr,
      image: product.image,
      price: product.price,
      quantity
    };
  });

  lines.forEach((line) => {
    const product = MOCK_PRODUCTS.find((p) => p.id === line.productId);
    if (typeof product.stock === "number") {
      product.stock = Math.max(0, product.stock - line.quantity);
      product.inStock = product.stock > 0;
    }
  });

  const order = {
    id: `AUR-${Math.floor(100000 + Math.random() * 900000)}`,
    createdAt: new Date().toISOString(),
    status: "pending",
    paymentMethod: "cod",
    paymentStatus: "unpaid",
    customer: {
      id: user?.id ?? "guest",
      name: user?.name ?? "Customer",
      email: user?.email ?? "customer@example.com",
      phone: shipping.phone
    },
    shipping: {
      address: shipping.address,
      city: shipping.city,
      phone: shipping.phone
    },
    items: lines,
    total: lines.reduce((sum, l) => sum + l.price * l.quantity, 0)
  };

  mockOrders.unshift(order);
  return order;
}