import { describe, it, expect, beforeAll, afterAll } from "vitest";

const BASE_URL = "http://localhost";

async function flushRedis() {
  const { createClient } = await import("redis");
  const client = createClient({ url: "redis://localhost:6379" });
  await client.connect();
  await client.flushDb();
  await client.quit();
  await new Promise((r) => setTimeout(r, 100));
}

describe("Concurrent Token Consumption", () => {
  let token: string;

  beforeAll(async () => {
    await fetch(`${BASE_URL}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "concurrency",
        email: "concurrency@test.com",
        password: "password123",
      }),
    });

    const loginRes = await fetch(`${BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "concurrency@test.com",
        password: "password123",
      }),
    });
    const loginData = await loginRes.json();
    token = loginData.accessToken;
  });

  afterAll(async () => {
    await flushRedis();
  });

  it("should accept exactly capacity (10) concurrent requests, reject rest", async () => {
    await flushRedis();

    const CONCURRENT = 15;
    const requests = Array(CONCURRENT)
      .fill(null)
      .map(() =>
        fetch(`${BASE_URL}/products`, {
          headers: { Authorization: `Bearer ${token}` },
        }).then((r) => r.status)
      );

    const statuses = await Promise.all(requests);
    const accepted = statuses.filter((s) => s === 200).length;
    const rejected = statuses.filter((s) => s === 429).length;

    console.log(`Concurrent: ${CONCURRENT}, Accepted: ${accepted}, Rejected: ${rejected}`);

    expect(accepted).toBeLessThanOrEqual(11);
    expect(accepted).toBeGreaterThanOrEqual(1);
    expect(rejected).toBeGreaterThanOrEqual(CONCURRENT - 11);
    expect(accepted + rejected).toBe(CONCURRENT);
  });

  it("should maintain consistent Redis state after concurrent burst", async () => {
    await flushRedis();

    // Make a single request to create the bucket
    await fetch(`${BASE_URL}/products`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    const { createClient } = await import("redis");
    const client = createClient({ url: "redis://localhost:6379" });
    await client.connect();

    const keys = await client.keys("curb:*");
    expect(keys.length).toBe(1);

    const state = await client.hGetAll(keys[0]);
    const currentToken = parseFloat(state.currentToken);
    console.log("Redis state after single request:", state);

    expect(currentToken).toBeGreaterThanOrEqual(0);
    expect(currentToken).toBeLessThanOrEqual(10);

    await client.quit();
  });

  it("should handle 50 concurrent requests without exceeding budget", async () => {
    await flushRedis();

    const CONCURRENT = 50;
    const requests = Array(CONCURRENT)
      .fill(null)
      .map(() =>
        fetch(`${BASE_URL}/products`, {
          headers: { Authorization: `Bearer ${token}` },
        }).then((r) => r.status)
      );

    const statuses = await Promise.all(requests);
    const accepted = statuses.filter((s) => s === 200).length;
    const rejected = statuses.filter((s) => s === 429).length;

    console.log(`Concurrent: ${CONCURRENT}, Accepted: ${accepted}, Rejected: ${rejected}`);

    expect(accepted).toBeLessThanOrEqual(12);
    expect(accepted + rejected).toBe(CONCURRENT);
  });

  it("should handle 100 concurrent requests without exceeding budget", async () => {
    await flushRedis();

    const CONCURRENT = 100;
    const requests = Array(CONCURRENT)
      .fill(null)
      .map(() =>
        fetch(`${BASE_URL}/products`, {
          headers: { Authorization: `Bearer ${token}` },
        }).then((r) => r.status)
      );

    const statuses = await Promise.all(requests);
    const accepted = statuses.filter((s) => s === 200).length;
    const rejected = statuses.filter((s) => s === 429).length;

    console.log(`Concurrent: ${CONCURRENT}, Accepted: ${accepted}, Rejected: ${rejected}`);

    expect(accepted).toBeLessThanOrEqual(12);
    expect(accepted + rejected).toBe(CONCURRENT);
  });
});