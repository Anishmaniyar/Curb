import { Router } from "express";
import authRouter from "../../../examples/auth/auth.routes.js";
import { authenticate } from "../../../examples/auth/auth.middleware.js";
import { getProducts, getProductById } from "../../../examples/ecommerce/product/product.data.js";
import { getCart, addItemToCart } from "../../../examples/ecommerce/cart/cart.data.js";
import { getOrdersForUser, createOrderFromCart } from "../../../examples/ecommerce/order/order.data.js";
import { rateLimitMiddleware } from "../rate-limit/middleware/rate-limit.middleware.js";

const routes = Router();

routes.use("/auth", authRouter);

routes.get("/health", (_req, res) => {
  res.status(200).json({ message: "Server is healthy" });
});

routes.use(authenticate);
routes.use(rateLimitMiddleware);

routes.get("/products", getProducts);
routes.get("/products/:id", getProductById);
routes.get("/cart", getCart);
routes.post("/cart/items", addItemToCart);
routes.get("/orders", getOrdersForUser);
routes.post("/orders", createOrderFromCart);

export default routes;
