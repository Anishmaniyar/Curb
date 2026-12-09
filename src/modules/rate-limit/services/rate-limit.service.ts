import { rateLimitConfig } from "../../../config/rate-limit.config.js";
import { tokenBucket } from "../algorithms/token-bucket.js";
import type { RateLimitResult } from "../types/rate-limit.types.js";

export const checkRateLimit = async (
  userId: string,
): Promise<RateLimitResult> => {
  const redisKey = `${rateLimitConfig.keyPrefix}:${userId}`;

  const result = await tokenBucket({
    key: redisKey,
    policy: {
      capacity: rateLimitConfig.capacity,
      refillRate: rateLimitConfig.refillRate,
      refillInterval: rateLimitConfig.refillInterval,
    },
  });

  return result;
};
