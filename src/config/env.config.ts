import "dotenv/config";

const port = Number(process.env.PORT) || 3000;
const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

export const env = {
  port,
  redisUrl,
};
