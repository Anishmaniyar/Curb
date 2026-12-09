import express from "express";
import authRouter from "../examples/auth/auth.routes.js";
import healthRouter from "./modules/routes/health.routes.js";

const app = express();

app.use(express.json());
app.use("/auth", authRouter);
app.use(healthRouter);

export default app;
