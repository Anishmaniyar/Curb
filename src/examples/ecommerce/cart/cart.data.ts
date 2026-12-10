import type { Request, Response } from "express";

export const getCart = (_req: Request, res: Response): void => {
  res.json({ items: [], total: 0 });
};

export const addItemToCart = (_req: Request, res: Response): void => {
  res.status(201).json({ success: true, message: "Item added to cart" });
};
