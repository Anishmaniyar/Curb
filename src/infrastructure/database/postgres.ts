import { Pool } from "pg";
import { env } from "../../config/env.config.js";

const pool = new Pool({
  connectionString: env.databaseUrl, // connection string for the PostgreSQL database
  max: 10, // maximum number of clients in the pool
  idleTimeoutMillis: 30000, // will close idle clients after 30 seconds
  connectionTimeoutMillis: 2000, // will wait 2 seconds for a connection to be established before timing out
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error);
});

export async function connectDatabase() {
  await pool.query("SELECT 1");
  console.log("Connected to PostgreSQL database");
}

export default pool;
