import redisClient from "../../redis/client.js";

interface SlidingWindowCounterOptions {
  id: string;
  method: string;
  endpoint: string;

  policy: {
    maxRequests: number;
    windowSeconds: number;
  };
}

export const slidingWindowCounter = async ({
  id,
  method,
  endpoint,
  policy,
}: SlidingWindowCounterOptions) => {
  // --------------------------------------------------
  // 1. Get the current time
  // --------------------------------------------------

  const now = Date.now();

  // Convert window duration from seconds to milliseconds.
  const windowMs = policy.windowSeconds * 1000;

  // --------------------------------------------------
  // 2. Identify the current time window
  // --------------------------------------------------

  // Example:
  // windowMs = 60 seconds
  // If we're at 145 seconds:
  //
  // floor(145 / 60) = 2
  //
  // So we're inside window #2.
  const currentWindow = Math.floor(now / windowMs);

  // The window immediately before the current one.
  const previousWindow = currentWindow - 1;

  // --------------------------------------------------
  // 3. Create the Redis keys
  // --------------------------------------------------

  // The identity identifies WHAT we're rate limiting.
  const baseKey = `${id}:${method}:${endpoint}`;

  // The window identifies WHICH time bucket the
  // requests belong to.
  const currentKey = `${baseKey}:${currentWindow}`;
  const previousKey = `${baseKey}:${previousWindow}`;

  // --------------------------------------------------
  // 4. Get the counters from Redis
  // --------------------------------------------------

  // Redis returns null if the key doesn't exist.
  // A missing window simply means 0 requests.
  const currentValue = await redisClient.get(currentKey);
  const previousValue = await redisClient.get(previousKey);

  const currentCount = currentValue ? Number(currentValue) : 0;
  const previousCount = previousValue ? Number(previousValue) : 0;

  // --------------------------------------------------
  // 5. Calculate how far we are into the current window
  // --------------------------------------------------

  // Find the exact start timestamp of the current window.
  const currentWindowStart = currentWindow * windowMs;

  // How much time has passed since the current window started?
  const elapsedMs = now - currentWindowStart;

  // Convert that into a ratio between 0 and 1.
  //
  // Example:
  // 48 seconds elapsed in a 60 second window
  // 48 / 60 = 0.8
  //
  // So we're 80% through the current window.
  const elapsedRatio = elapsedMs / windowMs;

  // --------------------------------------------------
  // 6. Calculate the previous-window weight
  // --------------------------------------------------

  // If we're 80% through the current window,
  // only 20% of the previous window is relevant.
  //
  // Therefore:
  //
  // previousWeight = 1 - elapsedRatio
  //
  // 1 - 0.8 = 0.2
  const previousWeight = 1 - elapsedRatio;

  // --------------------------------------------------
  // 7. Calculate the estimated sliding-window count
  // --------------------------------------------------

  // Only a weighted portion of the previous window
  // contributes to our current sliding window.
  const weightedPreviousCount = previousCount * previousWeight;

  // Add the complete current-window count.
  const estimatedCount = weightedPreviousCount + currentCount;

  // --------------------------------------------------
  // 8. Check the rate limit
  // --------------------------------------------------

  if (estimatedCount >= policy.maxRequests) {
    // Request would exceed the allowed rate.
    return {
      allowed: false,
      remaining: 0,
    };
  }

  // --------------------------------------------------
  // 9. Request is allowed
  // --------------------------------------------------

  // Increment the current window counter.
  //
  // If the key doesn't exist, Redis creates it with 1.
  const newCurrentCount = await redisClient.incr(currentKey);

  // Give the current window a TTL so old window keys
  // eventually disappear from Redis.
  //
  // We keep it for slightly longer than one window because
  // the previous window is still needed by the calculation.
  await redisClient.expire(currentKey, policy.windowSeconds * 2);

  return {
    allowed: true,

    // This is the approximate remaining capacity based
    // on the estimated sliding-window count.
    remaining: Math.max(0, policy.maxRequests - estimatedCount - 1),

    currentCount: newCurrentCount,
    previousCount,
    estimatedCount,
  };
};
