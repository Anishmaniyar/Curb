import { Router } from "express";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../../config/env.config.js";

const router = Router();

router.post("/login", (req, res) => {
  const { userId } = req.body as { userId?: string };
  if (!userId) {
    res.status(400).json({ success: false, message: "userId required" });
    return;
  }

  const token = jwt.sign(
    { sub: userId },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpiresIn } as SignOptions,
  );
  res.json({ token });
});

export default router;
