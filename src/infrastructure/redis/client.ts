import { createClient } from "redis";
import { env } from "../../config/env.config.js";

const redisClient = createClient({
  url: env.redisUrl,
  socket: {
    connectTimeout: 5000,
    // Reconnect with backoff
    reconnectStrategy: (retries) => {
      if (retries > 10) return new Error("Redis reconnection failed");
      return Math.min(retries * 100, 3000);
    },
  },
  // Command timeout: fail fast if Redis doesn't respond
  commandsQueueMaxLength: 1000,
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
