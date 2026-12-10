import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../../src/config/env.config.js";
import {
  createUser,
  findUserByEmail,
  type User,
  type UserWithPasswordHash,
} from "./models/user.model.js";
import {
  createRefreshToken,
  findRefreshToken,
  revokeRefreshToken,
  rotateRefreshToken,
} from "./models/refresh-token.model.js";

export class AuthError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export type SignupInput = {
  name: string;
  email: string;
  password: string;
};

export type LoginInput = {
  email: string;
  password: string;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
};

export type LoginResult = AuthTokens & {
  user: User;
};

const invalidCredentials = "Invalid email or password";
const invalidRefreshToken = "Invalid or expired refresh token";

const hashRefreshToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

const generateRefreshToken = () => randomBytes(48).toString("hex");

const refreshTokenExpiry = () =>
  new Date(Date.now() + env.refreshTokenExpiresIn * 1000);

const signAccessToken = (userId: string) => {
  const options: SignOptions = {
    expiresIn: env.jwtAccessExpiresIn as NonNullable<
      SignOptions["expiresIn"]
    >,
  };

  return jwt.sign({ sub: userId }, env.jwtAccessSecret, options);
};

const toPublicUser = ({
  id,
  name,
  email,
  createdAt,
  updatedAt,
}: UserWithPasswordHash): User => ({
  id,
  name,
  email,
  createdAt,
  updatedAt,
});

export async function signup({
  name,
  email,
  password,
}: SignupInput): Promise<User> {
  const existingUser = await findUserByEmail(email);

  if (existingUser) {
    throw new AuthError(409, "Email already registered");
  }

  const passwordHash = await bcrypt.hash(password, 10);

  return createUser({ name, email, passwordHash });
}

export async function login({
  email,
  password,
}: LoginInput): Promise<LoginResult> {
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

export async function refreshAccessToken(
  refreshToken: string,
): Promise<AuthTokens> {
  const tokenHash = hashRefreshToken(refreshToken);
  const storedToken = await findRefreshToken(tokenHash);

  if (
    !storedToken ||
    storedToken.revokedAt ||
    storedToken.expiresAt.getTime() <= Date.now()
  ) {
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

export async function logout(refreshToken: string): Promise<void> {
  await revokeRefreshToken(hashRefreshToken(refreshToken));
}
