import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { createClient } from "redis";
import { checkRateLimit } from "../../src/modules/rate-limit/services/rate-limit.service.js";
import { connectRedis } from "../../src/infrastructure/redis/client.js";
import redisDefault from "../../src/infrastructure/redis/client.js";

// Single shared Redis instance (matches production architecture)
const redisClient = createClient({ url: "redis://localhost:6379" });

beforeAll(async () => {
  await redisClient.connect();
  await connectRedis();
});

afterAll(async () => {
  await redisClient.quit();
  await redisDefault.quit();
});

beforeEach(async () => {
  await redisClient.flushDb();
});

describe("Distributed Rate Limiting", () => {
  it("should share quota across requests (single Redis)", async () => {
    const userId = "distributed-user-1";

    // Make 3 requests
    for (let i = 0; i < 3; i++) {
      const result = await checkRateLimit(userId);
      expect(result.allowed).toBe(true);
    }

    // 4th request should still be allowed (capacity is 10)
    const result = await checkRateLimit(userId);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBeLessThan(7); // 10 - 4 = 6 remaining
  });

  it("should maintain consistent state in Redis", async () => {
    const userId = "distributed-user-2";

    await checkRateLimit(userId);

    const keys = await redisClient.keys("curb:*");
    expect(keys.length).toBe(1);
    expect(keys[0]).toContain(userId);

    const state = await redisClient.hGetAll(keys[0]);
    expect(state.currentToken).toBeDefined();
    expect(state.lastRefill).toBeDefined();
  });

  it("should handle independent users correctly", async () => {
    await checkRateLimit("user-a");
    await checkRateLimit("user-b");

    const keys = await redisClient.keys("curb:*");
    expect(keys.length).toBe(2);
  });

  it("should reset and allow new burst after TTL expiry", async () => {
    const userId = "distributed-user-reset";

    // Exhaust the bucket
    for (let i = 0; i < 10; i++) {
      await checkRateLimit(userId);
    }

    // Next should be rejected
    const rejected = await checkRateLimit(userId);
    expect(rejected.allowed).toBe(false);

    // Wait for TTL to expire (capacity * interval / rate = 10s, but use short wait)
    // Actually TTL is 10s, so wait 11s
    await new Promise((resolve) => setTimeout(resolve, 11000));

    // Should be allowed again
    const result = await checkRateLimit(userId);
    expect(result.allowed).toBe(true);
  }, 15000);
});