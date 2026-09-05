import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  PORT: z.coerce.number().int().min(1).max(65535).default(3000),

  DATABASE_URL: z.string(),

  REDIS_URL: z.string(),

  JW_SECRET: z.string().min(32),

  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(10),

  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment configurations:");
  console.error(parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;
