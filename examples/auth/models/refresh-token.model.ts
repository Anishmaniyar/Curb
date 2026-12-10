import type { PoolClient } from "pg";
import pool from "../../../src/infrastructure/database/postgres.js";

export type RefreshToken = {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateRefreshTokenInput = {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
};

export type RotateRefreshTokenInput = {
  currentTokenHash: string;
  nextTokenHash: string;
  expiresAt: Date;
};

type RefreshTokenRow = {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

const columns =
  "id, user_id, token_hash, expires_at, revoked_at, created_at, updated_at";

const toRefreshToken = (row: RefreshTokenRow): RefreshToken => ({
  id: row.id,
  userId: row.user_id,
  tokenHash: row.token_hash,
  expiresAt: row.expires_at,
  revokedAt: row.revoked_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export async function createRefreshToken({
  userId,
  tokenHash,
  expiresAt,
}: CreateRefreshTokenInput): Promise<RefreshToken> {
  const result = await pool.query<RefreshTokenRow>(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)
     RETURNING ${columns}`,
    [userId, tokenHash, expiresAt],
  );

  const row = result.rows[0];

  if (!row) {
    throw new Error("Failed to store refresh token");
  }

  return toRefreshToken(row);
}

export async function findRefreshToken(
  tokenHash: string,
): Promise<RefreshToken | null> {
  const result = await pool.query<RefreshTokenRow>(
    `SELECT ${columns} FROM refresh_tokens WHERE token_hash = $1`,
    [tokenHash],
  );

  const row = result.rows[0];

  return row ? toRefreshToken(row) : null;
}

export async function revokeRefreshToken(
  tokenHash: string,
): Promise<RefreshToken | null> {
  const result = await pool.query<RefreshTokenRow>(
    `UPDATE refresh_tokens
     SET revoked_at = NOW(), updated_at = NOW()
     WHERE token_hash = $1 AND revoked_at IS NULL
     RETURNING ${columns}`,
    [tokenHash],
  );

  const row = result.rows[0];

  return row ? toRefreshToken(row) : null;
}

export async function revokeAllUserTokens(userId: string): Promise<number> {
  const result = await pool.query(
    `UPDATE refresh_tokens
     SET revoked_at = NOW(), updated_at = NOW()
     WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId],
  );

  return result.rowCount ?? 0;
}

export async function rotateRefreshToken({
  currentTokenHash,
  nextTokenHash,
  expiresAt,
}: RotateRefreshTokenInput): Promise<RefreshToken | null> {
  const client: PoolClient = await pool.connect();

  try {
    await client.query("BEGIN");

    const current = await client.query<RefreshTokenRow>(
      `SELECT ${columns}
       FROM refresh_tokens
       WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()
       FOR UPDATE`,
      [currentTokenHash],
    );

    const currentRow = current.rows[0];

    if (!currentRow) {
      await client.query("ROLLBACK");
      return null;
    }

    const revoked = await client.query<RefreshTokenRow>(
      `UPDATE refresh_tokens
       SET revoked_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND revoked_at IS NULL
       RETURNING ${columns}`,
      [currentRow.id],
    );

    if (!revoked.rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }

    const inserted = await client.query<RefreshTokenRow>(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)
       RETURNING ${columns}`,
      [currentRow.user_id, nextTokenHash, expiresAt],
    );

    const nextRow = inserted.rows[0];

    if (!nextRow) {
      throw new Error("Failed to rotate refresh token");
    }

    await client.query("COMMIT");

    return toRefreshToken(nextRow);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
