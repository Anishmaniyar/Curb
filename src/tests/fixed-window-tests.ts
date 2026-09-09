import { fixedWindowCounter } from "../rate-limit/algorithms/fixed-widow-counter.js";
import redisClient from "../redis/client.js";

async function testFixedWindow() {
  await redisClient.connect();

  console.log("✅ Connected to Redis");
  console.log("\n--- Fixed Window Counter Test ---\n");

  const policy = {
    maxRequests: 5,
    windowSeconds: 60,
  };

  for (let i = 1; i <= 7; i++) {
    const result = await fixedWindowCounter({
      id: "user-1",
      method: "GET",
      endpoint: "/products",
      policy,
    });

    console.log(`Request ${i}:`, result);
  }

  await redisClient.quit();
}

testFixedWindow().catch((error) => {
  console.error(error);
  process.exit(1);
});
