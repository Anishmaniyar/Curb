import express from "express";
import healthRouter from "./modules/routes/health.routes.js";
const app = express();
app.use(express.json());
app.use(healthRouter);
export default app;
//# sourceMappingURL=app.js.map