import { createClient } from "redis";
import dotenv from "dotenv";
dotenv.config();
const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
// create redis client instance
const redisClient = createClient({
    url: redisUrl,
});
// log potential conncetion errors transperantly
redisClient.on("error", (err) => console.error("Redis Client Error:", err));
// automatically initiate the asynchronous database connection lifecycle
(async () => {
    if (!redisClient.isOpen) {
        await redisClient.connect();
        console.log("Successfully connected to Docker Redis cache server");
    }
})();
export default redisClient;
//# sourceMappingURL=client.js.map