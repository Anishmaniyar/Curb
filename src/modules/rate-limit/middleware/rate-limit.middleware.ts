import type { Request, Response, NextFunction } from "express";
import { checkRateLimit } from "../services/rate-limit.service.js";
import type { RateLimitResult } from "../types/rate-limit.types.js";

export const rateLimitMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = (req as any).user.id;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Unauthenticated",
      });
      return;
    }

    const result: RateLimitResult = await checkRateLimit(userId);

    if (result.allowed) {
      res.setHeader("X-RateLimit-Remaining", String(result.remaining));
      res.setHeader("X-RateLimit-Retry-After", String(result.retryAfter));
      next();
    } else {
      res.status(429).json({
        success: false,
        message: "Rate limit exceeded",
      });
    }
  } catch (error) {
    // Fail-open: if Redis is unavailable, allow the request rather than hanging
    console.error("Rate limit check failed, allowing request (fail-open):", error);
    res.setHeader("X-RateLimit-Remaining", "-1");
    next();
  }
};