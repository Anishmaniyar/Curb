import { tokenBucket } from "../rate-limit/algorithms/token-bucket.js";
import redisClient from "../redis/client.js";

async function testTokenBucket() {
  // 1. Connect to Redis
  await redisClient.connect();

  console.log("✅ Connected to Redis");

  const policy = {
    capacity: 5,
    refillRate: 1,
  };

  console.log("\n--- Token Bucket Test ---\n");

  // 2. Run the test
  for (let i = 1; i <= 7; i++) {
    const result = await tokenBucket({
      id: "user-1",
      method: "GET",
      endpoint: "/products",
      policy,
    });

    console.log(`Request ${i}:`, result);
  }

  // 3. Disconnect from Redis
  await redisClient.quit();
}

testTokenBucket().catch((error) => {
  console.error(error);
  process.exit(1);
});
