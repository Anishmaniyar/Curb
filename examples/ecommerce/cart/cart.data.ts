import type { Request, Response } from "express";
import { products } from "../product/product.data.js";
import { artificialDelay } from "../middleware/artificial-latency.js";

interface CartItem {
  productId: string;
  quantity: number;
  price: number;
  subtotal: number;
}

const carts = new Map<string, CartItem[]>();

export const getCartItems = (userId: string): CartItem[] => carts.get(userId) || [];

const getCartTotal = (userId: string): number =>
  getCartItems(userId).reduce((total, item) => total + item.subtotal, 0);

export const getCart = async (req: Request, res: Response) => {
  await artificialDelay(100);
  const userId = req.user!.id;
  const items = getCartItems(userId);

  res.status(200).json({
    success: true,
    data: { userId, items, total: getCartTotal(userId) },
  });
};

export const addItemToCart = async (req: Request, res: Response) => {
  await artificialDelay(100);
  const userId = req.user!.id;
  const { productId, quantity } = req.body;

  if (!productId || quantity === undefined) {
    res.status(400).json({ success: false, message: "productId and quantity are required" });
    return;
  }

  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty <= 0) {
    res.status(400).json({ success: false, message: "Quantity must be a positive integer" });
    return;
  }

  const product = products.find((p) => p.id === productId);
  if (!product) {
    res.status(404).json({ success: false, message: "Product not found" });
    return;
  }

  const items = getCartItems(userId);
  const existing = items.find((item) => item.productId === productId);
  const newQuantity = (existing?.quantity ?? 0) + qty;

  if (newQuantity > product.stock) {
    res.status(400).json({ success: false, message: "Requested quantity exceeds available stock" });
    return;
  }

  if (existing) {
    existing.quantity = newQuantity;
    existing.subtotal = product.price * newQuantity;
  } else {
    carts.set(userId, [
      ...items,
      { productId, quantity: qty, price: product.price, subtotal: product.price * qty },
    ]);
  }

  res.status(201).json({
    success: true,
    data: { userId, items: getCartItems(userId), total: getCartTotal(userId) },
  });
};

export const clearCart = (userId: string) => carts.delete(userId);
