import { createClient } from "redis";
import { env } from "../../config/env.config.js";

const redisClient = createClient({
  url: env.redisUrl,
});

redisClient.on("error", (err) => {
  console.error("Redis Client Error:", err);
});

export default redisClient;
