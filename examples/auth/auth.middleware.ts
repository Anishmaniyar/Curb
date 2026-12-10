import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { env } from "../../src/config/env.config.js";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
      };
    }
  }
}

const userIdFromToken = (token: string): string | null => {
  const payload = jwt.verify(token, env.jwtAccessSecret);

  if (typeof payload === "string" || typeof payload.sub !== "string") {
    return null;
  }

  return payload.sub;
};

export const authenticate: RequestHandler = (req, res, next) => {
  try {
    const [scheme, token] = req.headers.authorization?.split(" ") ?? [];

    if (scheme !== "Bearer" || !token) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const userId = userIdFromToken(token);

    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    req.user = { id: userId };
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    next(error);
  }
};
