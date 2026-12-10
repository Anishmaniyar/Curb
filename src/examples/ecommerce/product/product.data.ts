import type { Request, Response } from "express";

const products = [
  { id: "1", name: "Laptop", price: 999 },
  { id: "2", name: "Phone", price: 599 },
  { id: "3", name: "Headphones", price: 199 },
];

export const getProducts = (_req: Request, res: Response): void => {
  res.json(products);
};

export const getProductById = (req: Request, res: Response): void => {
  const product = products.find((p) => p.id === req.params.id);
  if (!product) {
    res.status(404).json({ success: false, message: "Product not found" });
    return;
  }
  res.json(product);
};
