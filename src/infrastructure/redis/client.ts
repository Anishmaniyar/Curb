import { createClient } from "redis";
import { env } from "../../config/env.config.js";

const redisClient = createClient({
  url: env.redisUrl,
});

redisClient.on("error", (err) => {
  console.error("Redis Client Error:", err);
});

export async function connectRedis() {
  try {
    await redisClient.connect();
    console.log("Connected to Redis");
  } catch (error) {
    console.error("Error connecting to Redis:", error);
    throw error;
  }
}

export default redisClient;
