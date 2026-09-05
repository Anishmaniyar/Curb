import express from "express";
import { errorMiddleware } from "./middleware/error.middleware.js";

const app = express();

app.use(express.json());

app.get("/products", (req, res) => {
  res.json({ message: "Products endpoint" });
});

app.use(errorMiddleware);

export default app;
