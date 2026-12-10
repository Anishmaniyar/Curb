import express from "express";
import authRouter from "../examples/auth/auth.routes.js";
import healthRouter from "./modules/routes/health.routes.js";
import ecommerceRouter from "../examples/ecommerce/ecommerce.routes.js";
const app = express();
app.use(express.json());
app.use("/auth", authRouter);
app.use(healthRouter);
app.use(ecommerceRouter);
export default app;
//# sourceMappingURL=app.js.map