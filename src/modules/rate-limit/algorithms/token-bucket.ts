import redisClient from "../../../infrastructure/redis/client.js";

const luaScript = `
local capacity = tonumber(ARGV[1])
local refillRate = tonumber(ARGV[2])
local refillInterval = tonumber(ARGV[3])
local now = tonumber(ARGV[4])
local TTL = math.ceil(capacity * refillInterval / refillRate / 1000)

local allowed = 0
local retryAfter = 0
local currentToken = redis.call("HGET", KEYS[1], "currentToken")

if currentToken == false then
    currentToken = capacity - 1
    allowed = 1
else
    currentToken = tonumber(currentToken)
    local lastRefill = tonumber(redis.call("HGET", KEYS[1], "lastRefill"))
    local timePassed = now - lastRefill
    local tokensGenerated = (timePassed / refillInterval) * refillRate

    currentToken = math.min(currentToken + tokensGenerated, capacity)

    if currentToken >= 1 then
        currentToken = currentToken - 1
        allowed = 1
    else
        retryAfter = math.ceil((1 - currentToken) * refillInterval / refillRate)
    end
end

redis.call(
    "HSET",
    KEYS[1],
    "currentToken", currentToken,
    "lastRefill", now
)
redis.call("EXPIRE", KEYS[1], TTL)

return {allowed, currentToken, retryAfter}
`;

interface TokenBucketOptions {
  key: string;
  policy: {
    capacity: number;
    refillRate: number;
    refillInterval: number;
  };
}

export const tokenBucket = async ({ key, policy }: TokenBucketOptions) => {
  const timeoutMs = 1000;
  const evalPromise = redisClient.eval(luaScript, {
    keys: [key],
    arguments: [
      String(policy.capacity),
      String(policy.refillRate),
      String(policy.refillInterval),
      String(Date.now()),
    ],
  });

  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error("Redis command timeout")), timeoutMs)
  );

  const result = await Promise.race([evalPromise, timeoutPromise]);

  const [allowed, remaining, retryAfter] = result as [number, number, number];

  return {
    allowed: allowed === 1,
    remaining,
    retryAfter,
  };
};
