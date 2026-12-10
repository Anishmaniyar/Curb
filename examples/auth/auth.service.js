import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt, {} from "jsonwebtoken";
import { env } from "../../../config/env.config.js";
import { createUser, findUserByEmail, } from "./models/user.model.js";
import { createRefreshToken, findRefreshToken, revokeRefreshToken, rotateRefreshToken, } from "./models/refresh-token.model.js";
export class AuthError extends Error {
    statusCode;
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
        this.name = "AuthError";
    }
}
const invalidCredentials = "Invalid email or password";
const invalidRefreshToken = "Invalid or expired refresh token";
const hashRefreshToken = (token) => createHash("sha256").update(token).digest("hex");
const generateRefreshToken = () => randomBytes(48).toString("hex");
const refreshTokenExpiry = () => new Date(Date.now() + env.refreshTokenExpiresIn * 1000);
const signAccessToken = (userId) => {
    const options = {
        expiresIn: env.jwtAccessExpiresIn,
    };
    return jwt.sign({ sub: userId }, env.jwtAccessSecret, options);
};
const toPublicUser = ({ id, name, email, createdAt, updatedAt, }) => ({
    id,
    name,
    email,
    createdAt,
    updatedAt,
});
export async function signup({ name, email, password, }) {
    const existingUser = await findUserByEmail(email);
    if (existingUser) {
        throw new AuthError(409, "Email already registered");
    }
    const passwordHash = await bcrypt.hash(password, 10);
    return createUser({ name, email, passwordHash });
}
export async function login({ email, password, }) {
    const user = await findUserByEmail(email);
    if (!user) {
        throw new AuthError(401, invalidCredentials);
    }
    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
        throw new AuthError(401, invalidCredentials);
    }
    const refreshToken = generateRefreshToken();
    await createRefreshToken({
        userId: user.id,
        tokenHash: hashRefreshToken(refreshToken),
        expiresAt: refreshTokenExpiry(),
    });
    return {
        user: toPublicUser(user),
        accessToken: signAccessToken(user.id),
        refreshToken,
    };
}
export async function refreshAccessToken(refreshToken) {
    const tokenHash = hashRefreshToken(refreshToken);
    const storedToken = await findRefreshToken(tokenHash);
    if (!storedToken ||
        storedToken.revokedAt ||
        storedToken.expiresAt.getTime() <= Date.now()) {
        throw new AuthError(401, invalidRefreshToken);
    }
    const nextRefreshToken = generateRefreshToken();
    const rotatedToken = await rotateRefreshToken({
        currentTokenHash: tokenHash,
        nextTokenHash: hashRefreshToken(nextRefreshToken),
        expiresAt: refreshTokenExpiry(),
    });
    if (!rotatedToken) {
        throw new AuthError(401, invalidRefreshToken);
    }
    return {
        accessToken: signAccessToken(rotatedToken.userId),
        refreshToken: nextRefreshToken,
    };
}
export async function logout(refreshToken) {
    await revokeRefreshToken(hashRefreshToken(refreshToken));
}
//# sourceMappingURL=auth.service.js.map