import app from "./app.js";
import { env } from "./config/env.config.js";
import redisClient from "./infrastructure/redis/client.js";

const PORT = env.port;

async function startServer() {
  await redisClient.connect();

  console.log("✅ Redis server connected successfully");

  app.listen(env.port, () => {
    console.log(`Server is running on port ${env.port}`);
  });
}

startServer().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
