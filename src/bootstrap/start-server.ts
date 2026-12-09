import app from "../app.js";
import { env } from "../config/env.config.js";
import { connectRedis } from "../infrastructure/redis/client.js";
import { connectDatabase } from "../infrastructure/database/postgres.js";

export async function startServer() {
  try {
    await connectRedis();
    await connectDatabase();

    app.listen(env.port);
    console.log(`Server is running on port ${env.port}`);
  } catch (error) {
    console.error("Error starting the server:", error);
    process.exit(1);
  }
}
