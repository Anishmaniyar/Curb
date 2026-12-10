import type { Request, Response } from "express";

export const getOrdersForUser = (_req: Request, res: Response): void => {
  res.json({ orders: [] });
};

export const createOrderFromCart = (_req: Request, res: Response): void => {
  res.status(201).json({ success: true, message: "Order created" });
};
