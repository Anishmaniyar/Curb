import type { Request, Response } from "express";
import { getCartItems, clearCart } from "../cart/cart.data.js";
import { products } from "../product/product.data.js";
import { artificialDelay } from "../middleware/artificial-latency.js";

interface OrderItem {
  productId: string;
  quantity: number;
  price: number;
  subtotal: number;
}

interface Order {
  id: string;
  userId: string;
  items: OrderItem[];
  total: number;
  status: string;
  createdAt: string;
}

const orders = new Map<string, Order[]>();

export const getOrdersForUser = async (req: Request, res: Response) => {
  await artificialDelay(150);
  const userId = req.user!.id;
  res.status(200).json({ success: true, data: orders.get(userId) || [] });
};

export const createOrderFromCart = async (req: Request, res: Response) => {
  await artificialDelay(200);
  const userId = req.user!.id;
  const cartItems = getCartItems(userId);

  if (cartItems.length === 0) {
    res.status(400).json({ success: false, message: "Cart is empty, cannot create order" });
    return;
  }

  const orderItems: OrderItem[] = [];
  let total = 0;

  for (const item of cartItems) {
    const product = products.find((p) => p.id === item.productId);
    if (!product) {
      res.status(400).json({ success: false, message: "Cart contains invalid products" });
      return;
    }
    orderItems.push({ ...item, price: product.price, subtotal: product.price * item.quantity });
    total += product.price * item.quantity;
  }

  const order: Order = {
    id: `order_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    userId,
    items: orderItems,
    total,
    status: "pending",
    createdAt: new Date().toISOString(),
  };

  const userOrders = orders.get(userId) || [];
  userOrders.push(order);
  orders.set(userId, userOrders);
  clearCart(userId);

  res.status(201).json({ success: true, data: order });
};
