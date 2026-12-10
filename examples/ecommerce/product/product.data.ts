import type { Request, Response } from "express";
import { artificialDelay } from "../middleware/artificial-latency.js";

export const products = [
  {
    id: "prod_001",
    name: "Wireless Mouse",
    description: "Ergonomic wireless mouse",
    price: 999,
    category: "Electronics",
    stock: 25,
  },
  {
    id: "prod_002",
    name: "Mechanical Keyboard",
    description: "RGB mechanical gaming keyboard",
    price: 1999,
    category: "Electronics",
    stock: 15,
  },
  {
    id: "prod_003",
    name: "Gaming Monitor",
    description: "27-inch FHD gaming monitor",
    price: 4999,
    category: "Electronics",
    stock: 8,
  },
  {
    id: "prod_004",
    name: "Running Shoes",
    description: "Breathable running shoes for marathon",
    price: 3499,
    category: "Footwear",
    stock: 50,
  },
  {
    id: "prod_005",
    name: "T-Shirt",
    description: "Cotton regular-fit t-shirt",
    price: 799,
    category: "Clothing",
    stock: 100,
  },
  {
    id: "prod_006",
    name: "Smartwatch",
    description: "Feature-rich smartwatch with health tracking",
    price: 2499,
    category: "Electronics",
    stock: 20,
  },
  {
    id: "prod_007",
    name: "Coffee Mug",
    description: "Ceramic coffee mug with lid",
    price: 299,
    category: "Kitchen",
    stock: 30,
  },
];

export const getProducts = async (_req: Request, res: Response) => {
  await artificialDelay(50);
  res.status(200).json({ success: true, data: products });
};

export const getProductById = async (req: Request, res: Response) => {
  await artificialDelay(50);
  const product = products.find((p) => p.id === req.params.id);

  if (!product) {
    res.status(404).json({ success: false, message: "Product not found" });
    return;
  }

  res.status(200).json({ success: true, data: product });
};