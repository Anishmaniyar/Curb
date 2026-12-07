import redisClient from "../../../infrastructure/redis/client.js";

const luaScript = `
  local count = redis.call("INCR", KEYS[1])

  local maxRequests = tonumber(ARGV[1])
  local windowSeconds = tonumber(ARGV[2])

  if count == 1 then 
    redis.call("EXPIRE", KEYS[1], windowSeconds)
  
  end

  if count <= maxRequests then
    return {
      1,
      maxRequests - count
    }
  else 
    return {0, 0}
  end
`;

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

  const result = await redisClient.eval(luaScript, {
    keys: [key],
    arguments: [String(policy.maxRequests), String(policy.windowSeconds)],
  });

  const [allowed, remainingCount] = result as [number, number];

  return {
    allowed: allowed === 1,
    remaining: remainingCount,
  };
};
