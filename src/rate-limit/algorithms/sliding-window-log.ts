import redisClient from "../../redis/client.js";

interface SlidingWindowLogOptions {
  id: string;
  method: string;
  endpoint: string;

  policy: {
    maxRequests: number;
    windowSeconds: number;
  };
}

export const slidingWindowLog = async ({
  id,
  method,
  endpoint,
  policy,
}: SlidingWindowLogOptions) => {
  // --------------------------------------------------
  // 1. Create the Redis key
  // --------------------------------------------------

  // This identifies what we're rate limiting.
  // Example:
  // user-1:GET:/products
  const key = `${id}:${method}:${endpoint}`;

  // --------------------------------------------------
  // 2. Get the current timestamp
  // --------------------------------------------------

  // Date.now() returns milliseconds.
  const now = Date.now();

  // --------------------------------------------------
  // 3. Calculate the beginning of the sliding window
  // --------------------------------------------------

  // policy.windowSeconds is in seconds,
  // so convert it to milliseconds.
  //
  // Example:
  // now = 120 seconds
  // window = 60 seconds
  //
  // windowStart = 120 - 60
  //             = 60 seconds
  const windowStart = now - policy.windowSeconds * 1000;

  // --------------------------------------------------
  // 4. Remove requests outside the sliding window
  // --------------------------------------------------

  // Redis Sorted Set:
  //
  // score  = request timestamp
  // member = unique request identifier
  //
  // Remove every request whose timestamp is older
  // than the beginning of our sliding window.
  await redisClient.zRemRangeByScore(key, "-inf", `(${windowStart}`);

  // --------------------------------------------------
  // 5. Count requests currently inside the window
  // --------------------------------------------------

  // If the ZSET doesn't exist, Redis returns 0.
  // Therefore, we don't need to check whether the
  // key exists beforehand.
  const currentCount = await redisClient.zCard(key);

  // --------------------------------------------------
  // 6. Check whether the request is allowed
  // --------------------------------------------------

  if (currentCount >= policy.maxRequests) {
    // The sliding window already contains the maximum
    // allowed number of requests.
    return {
      allowed: false,
      remaining: 0,
    };
  }

  // --------------------------------------------------
  // 7. Add the new request to the Sorted Set
  // --------------------------------------------------

  // The timestamp is the score because we need to
  // remove old requests based on time.
  //
  // The member must be unique. Two requests can happen
  // at the same millisecond, so timestamp alone isn't
  // guaranteed to be unique.
  const member = `${now}:${Math.random()}`;

  await redisClient.zAdd(key, {
    score: now,
    value: member,
  });

  // --------------------------------------------------
  // 8. Set TTL on the entire ZSET
  // --------------------------------------------------

  // This is NOT what determines whether a request is
  // inside the sliding window.
  //
  // zRemRangeByScore() handles that.
  //
  // EXPIRE is simply cleanup so inactive users don't
  // leave their ZSET in Redis forever.
  await redisClient.expire(key, policy.windowSeconds * 2);

  // --------------------------------------------------
  // 9. Return the result
  // --------------------------------------------------

  return {
    allowed: true,
    remaining: policy.maxRequests - currentCount - 1,
  };
};
