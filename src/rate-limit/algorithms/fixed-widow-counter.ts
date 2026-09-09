import redisClient from "../../redis/client.js";

interface FixedWindowCounterOptions {
  id: string;
  method: string;
  endpoint: string;
  policy: {
    maxRequests: number;
    windowSeconds: number;
  };
}

export const fixedWindowCounter = async ({
  id,
  method,
  endpoint,
  policy,
}: FixedWindowCounterOptions) => {
  // Create a unique key for this user's endpoint
  const key = `${id}:${method}:${endpoint}`;

  // Increment the request counter
  const count = await redisClient.incr(key);

  // First request means a new fixed window has started
  if (count === 1) {
    await redisClient.expire(key, policy.windowSeconds);
  }

  // Check whether request is within the limit
  if (count <= policy.maxRequests) {
    return {
      allowed: true,
      remaining: policy.maxRequests - count,
    };
  }

  // Rate limit exceeded
  return {
    allowed: false,
    remaining: 0,
  };
};
