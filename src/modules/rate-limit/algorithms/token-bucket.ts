import redisClient from "../../../infrastructure/redis/client.js";

const luaScript = `
local capacity = tonumber(ARGV[1])
local refillRate = tonumber(ARGV[2])
local now = tonumber(ARGV[3])
local TTL = capacity / refillRate 

-- Check whether the bucket exists
local currentToken = redis.call("HGET", KEYS[1], "currentToken")
local lastRefill = redis.call("HGET", KEYS[1], "lastRefill")

-- Bucket does not exist
if currentToken == false then
    currentToken = capacity - 1

    redis.call(
        "HSET",
        KEYS[1],
        "currentToken", currentToken,
        "lastRefill", now
    )

    redis.call("EXPIRE", KEYS[1], TTL)

    return {1, currentToken}
end

-- Convert Redis strings to numbers
currentToken = tonumber(currentToken)
lastRefill = tonumber(lastRefill)

-- Calculate time passed since last refill
local timePassed = now - lastRefill

-- Calculate tokens generated
local tokensGenerated = (timePassed / 1000) * refillRate

-- Add generated tokens and cap at capacity
local newTokenCount = math.min(
    currentToken + tokensGenerated,
    capacity
)

-- Check whether we have at least one token
if newTokenCount >= 1 then

    -- Consume one token
    newTokenCount = newTokenCount - 1

    -- Update bucket state
    redis.call(
        "HSET",
        KEYS[1],
        "currentToken", newTokenCount,
        "lastRefill", now
    )

    return {1, newTokenCount}
end

-- Not enough tokens
return {0, 0}
`;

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
  const key = `${id}:${method}:${endpoint}`;

  const result = await redisClient.eval(luaScript, {
    keys: [key],
    arguments: [
      String(policy.capacity),
      String(policy.refillRate),
      String(Date.now()),
    ],
  });

  const [allowed, remaining] = result as [number, number];

  return {
    allowed: allowed === 1,
    remaining,
  };
};
