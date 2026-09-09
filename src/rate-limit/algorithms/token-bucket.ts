import redisClient from "../../redis/client.js";

interface TokenBucketOptions {
  id: string;
  method: string;
  endpoint: string;
  policy: {
    capacity: number;
    refillRate: number;
  };
}

export const tokenBucket = async ({
  id,
  method,
  endpoint,
  policy,
}: TokenBucketOptions) => {
  // Create a unique key for this user's endpoint
  const key = `${id}:${method}:${endpoint}`;

  // Check if bucket already exists
  const keyFound = await redisClient.get(key);

  // Current time
  const now = Date.now();

  // If bucket exists
  if (keyFound) {
    const tokenBucketState = JSON.parse(keyFound);

    // Calculate time passed since last refill
    const timePassed = now - tokenBucketState.lastRefill;

    // Calculate tokens generated during that time
    const tokensGenerated = (timePassed / 1000) * policy.refillRate;

    // Add generated tokens and cap at capacity
    let newTokenCount = Math.min(
      tokenBucketState.currentToken + tokensGenerated,
      policy.capacity,
    );

    // Check whether we have at least one token
    if (newTokenCount >= 1) {
      // Consume one token
      newTokenCount -= 1;

      // Create updated state
      const newState = {
        currentToken: newTokenCount,
        lastRefill: now,
      };

      // Save updated state
      await redisClient.set(key, JSON.stringify(newState));

      return {
        allowed: true,
        remaining: newTokenCount,
      };
    }

    // Not enough tokens
    return {
      allowed: false,
      remaining: 0,
    };
  }

  // Bucket doesn't exist → create a new full bucket
  const newState = {
    currentToken: policy.capacity - 1,
    lastRefill: now,
  };

  // Save initial bucket state
  await redisClient.set(key, JSON.stringify(newState), {
    EX: 3600,
  });

  return {
    allowed: true,
    remaining: newState.currentToken,
  };
};
