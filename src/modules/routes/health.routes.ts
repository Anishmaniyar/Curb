import { Router } from "express";

const healthRouter = Router();

healthRouter.get("/health", (req, res) => {
  res.status(200).json({ message: "Server is healthy" });
});

export default healthRouter;
