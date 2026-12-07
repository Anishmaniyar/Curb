import redisClient from "../../../infrastructure/redis/client.js";

const luaScript = `
local maxRequests = tonumber(ARGV[1])
local windowSeconds = tonumber(ARGV[2])
local now = tonumber(ARGV[3])

-- Start of the sliding window
local windowStart = now - (windowSeconds * 1000)

-- Remove requests that are outside the window
redis.call(
    "ZREMRANGEBYSCORE",
    KEYS[1],
    "-inf",
    "(" .. windowStart
)

-- Count requests currently inside the window
local currentCount = redis.call(
    "ZCARD",
    KEYS[1]
)

-- Rate limit reached
if currentCount >= maxRequests then
    return {
        0,
        0,
        currentCount
    }
end

-- Create a unique member for this request
local member = ARGV[3] .. ":" .. ARGV[4]

-- Add the current request
redis.call(
    "ZADD",
    KEYS[1],
    now,
    member
)

-- Keep the key around for cleanup
redis.call(
    "EXPIRE",
    KEYS[1],
    windowSeconds * 2
)

local remaining = maxRequests - currentCount - 1

return {
    1,
    remaining,
    currentCount + 1
}
`;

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
  const key = `${id}:${method}:${endpoint}`;

  const now = Date.now();

  const requestId = crypto.randomUUID();

  const result = await redisClient.eval(luaScript, {
    keys: [key],
    arguments: [
      String(policy.maxRequests),
      String(policy.windowSeconds),
      String(now),
      requestId,
    ],
  });

  const [allowed, remaining, currentCount] = result as [number, number, number];

  return {
    allowed: allowed === 1,
    remaining,
    currentCount,
  };
};
