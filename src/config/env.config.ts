import "dotenv/config";
import { z } from "zod";

const validateSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(8000),

  DATABASE_URL: z.url(),

  REDIS_URL: z.url(),

  JWT_ACCESS_SECRET: z.string().min(1),

  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),

  REFRESH_TOKEN_EXPIRES_IN: z.coerce.number().int().positive().default(604800),
});

const validateEnv = validateSchema.parse(process.env);

export const env = {
  port: validateEnv.PORT,
  databaseUrl: validateEnv.DATABASE_URL,
  redisUrl: validateEnv.REDIS_URL,
  jwtAccessSecret: validateEnv.JWT_ACCESS_SECRET,
  jwtAccessExpiresIn: validateEnv.JWT_ACCESS_EXPIRES_IN,
  refreshTokenExpiresIn: validateEnv.REFRESH_TOKEN_EXPIRES_IN,
};
