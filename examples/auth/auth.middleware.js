import jwt from "jsonwebtoken";
import { env } from "../../../config/env.config.js";
const userIdFromToken = (token) => {
    const payload = jwt.verify(token, env.jwtAccessSecret);
    if (typeof payload === "string" || typeof payload.sub !== "string") {
        return null;
    }
    return payload.sub;
};
export const authenticate = (req, res, next) => {
    try {
        const [scheme, token] = req.headers.authorization?.split(" ") ?? [];
        if (scheme !== "Bearer" || !token) {
            res.status(401).json({ error: "Unauthorized" });
            return;
        }
        const userId = userIdFromToken(token);
        if (!userId) {
            res.status(401).json({ error: "Unauthorized" });
            return;
        }
        req.user = { id: userId };
        next();
    }
    catch (error) {
        if (error instanceof jwt.JsonWebTokenError) {
            res.status(401).json({ error: "Unauthorized" });
            return;
        }
        next(error);
    }
};
//# sourceMappingURL=auth.middleware.js.map