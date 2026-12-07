import redisClient from "../../../infrastructure/redis/client.js";

const luaScript = `
local maxRequests = tonumber(ARGV[1])
local windowSeconds = tonumber(ARGV[2])
local currentWindow = tonumber(ARGV[3])
local windowMs = tonumber(ARGV[4])
local now = tonumber(ARGV[5])

-- Get current and previous window counts
local currentValue = redis.call("GET", KEYS[1])
local previousValue = redis.call("GET", KEYS[2])

-- Missing key means zero requests
local currentCount = 0
local previousCount = 0

if currentValue then
    currentCount = tonumber(currentValue)
end

if previousValue then
    previousCount = tonumber(previousValue)
end

-- Calculate the start of the current window
local currentWindowStart = currentWindow * windowMs

-- Calculate how far we are into the current window
local elapsedMs = now - currentWindowStart

-- Convert elapsed time into a ratio
local elapsedRatio = elapsedMs / windowMs

-- Calculate previous window's weight
local previousWeight = 1 - elapsedRatio

-- Calculate estimated sliding-window count
local weightedPreviousCount = previousCount * previousWeight

local estimatedCount = weightedPreviousCount + currentCount

-- Check rate limit
if estimatedCount >= maxRequests then
    return {0, 0, currentCount, previousCount, estimatedCount}
end

-- Request is allowed
local newCurrentCount = redis.call("INCR", KEYS[1])

-- Keep the current window key alive long enough
-- for it to potentially become the previous window
redis.call("EXPIRE", KEYS[1], windowSeconds * 2)

-- Remaining capacity
local remaining = math.max(
    0,
    maxRequests - estimatedCount - 1
)

return {
    1,
    remaining,
    newCurrentCount,
    previousCount,
    estimatedCount
}
`;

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
  const now = Date.now();

  const windowMs = policy.windowSeconds * 1000;

  const currentWindow = Math.floor(now / windowMs);

  const previousWindow = currentWindow - 1;

  const baseKey = `${id}:${method}:${endpoint}`;

  const currentKey = `${baseKey}:${currentWindow}`;

  const previousKey = `${baseKey}:${previousWindow}`;

  const result = await redisClient.eval(luaScript, {
    keys: [currentKey, previousKey],
    arguments: [
      String(policy.maxRequests),
      String(policy.windowSeconds),
      String(currentWindow),
      String(windowMs),
      String(now),
    ],
  });

  const [allowed, remaining, currentCount, previousCount, estimatedCount] =
    result as [number, number, number, number, number];

  return {
    allowed: allowed === 1,
    remaining,
    currentCount,
    previousCount,
    estimatedCount,
  };
};
