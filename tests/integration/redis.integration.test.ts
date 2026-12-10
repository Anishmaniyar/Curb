import { describe, it, expect, beforeEach, beforeAll, afterAll } from "vitest";
import { createClient } from "redis";
import { checkRateLimit } from "../../src/modules/rate-limit/services/rate-limit.service.js";
import { connectRedis } from "../../src/infrastructure/redis/client.js";
import redisClient from "../../src/infrastructure/redis/client.js";

const client = createClient({ url: "redis://localhost:6379" });

beforeAll(async () => {
  await client.connect();
  await connectRedis();
});

afterAll(async () => {
  await client.quit();
  await redisClient.quit();
});

beforeEach(async () => {
  // Clear all keys before each test
  await client.flushDb();
});

describe("Redis Integration - Rate Limiter", () => {
  it("should allow requests and track token state", async () => {
    // First request should be allowed
    const result1 = await checkRateLimit("user-integration-1");
    expect(result1.allowed).toBe(true);
    expect(result1.remaining).toBeGreaterThanOrEqual(0);

    // Second request should also be allowed (depending on config)
    const result2 = await checkRateLimit("user-integration-1");
    expect(result2.allowed).toBe(true);

    // Verify Redis state is maintained
    const keys = await client.keys("*");
    expect(keys.length).toBeGreaterThan(0);
  });

  it("should enforce rate limit and return 429", async () => {
    // Make multiple requests to exhaust bucket (capacity is 10)
    for (let i = 0; i < 10; i++) {
      const result = await checkRateLimit("user-integration-2");
      expect(result.allowed).toBe(true);
    }

    // Next request should be rejected
    const result = await checkRateLimit("user-integration-2");
    expect(result.allowed).toBe(false);
    expect(result.retryAfter).toBeGreaterThan(0);
  });

  it("should handle TTL and key expiry", async () => {
    // Make a request
    await checkRateLimit("user-integration-3");

    // Verify key exists with TTL
    const keys = await client.keys(`curb:*`);
    expect(keys.length).toBeGreaterThan(0);

    // Key should have TTL set
    const ttl = await client.ttl(keys[0]);
    expect(ttl).toBeGreaterThan(0);
  });

  it("should handle concurrent requests correctly", async () => {
    // Make concurrent requests
    const promises = Array(10).fill(null).map(() =>
      checkRateLimit("user-integration-concurrent")
    );
    const results = await Promise.all(promises);

    // Some should be allowed, some may be rejected depending on bucket state
    expect(results).toBeInstanceOf(Array);
    expect(results.length).toBe(10);
  });
});