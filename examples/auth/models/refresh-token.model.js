import pool from "../../../../infrastructure/database/postgres.js";
const columns = "id, user_id, token_hash, expires_at, revoked_at, created_at, updated_at";
const toRefreshToken = (row) => ({
    id: row.id,
    userId: row.user_id,
    tokenHash: row.token_hash,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
});
export async function createRefreshToken({ userId, tokenHash, expiresAt, }) {
    const result = await pool.query(`INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)
     RETURNING ${columns}`, [userId, tokenHash, expiresAt]);
    const row = result.rows[0];
    if (!row) {
        throw new Error("Failed to store refresh token");
    }
    return toRefreshToken(row);
}
export async function findRefreshToken(tokenHash) {
    const result = await pool.query(`SELECT ${columns} FROM refresh_tokens WHERE token_hash = $1`, [tokenHash]);
    const row = result.rows[0];
    return row ? toRefreshToken(row) : null;
}
export async function revokeRefreshToken(tokenHash) {
    const result = await pool.query(`UPDATE refresh_tokens
     SET revoked_at = NOW(), updated_at = NOW()
     WHERE token_hash = $1 AND revoked_at IS NULL
     RETURNING ${columns}`, [tokenHash]);
    const row = result.rows[0];
    return row ? toRefreshToken(row) : null;
}
export async function revokeAllUserTokens(userId) {
    const result = await pool.query(`UPDATE refresh_tokens
     SET revoked_at = NOW(), updated_at = NOW()
     WHERE user_id = $1 AND revoked_at IS NULL`, [userId]);
    return result.rowCount ?? 0;
}
export async function rotateRefreshToken({ currentTokenHash, nextTokenHash, expiresAt, }) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const current = await client.query(`SELECT ${columns}
       FROM refresh_tokens
       WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()
       FOR UPDATE`, [currentTokenHash]);
        const currentRow = current.rows[0];
        if (!currentRow) {
            await client.query("ROLLBACK");
            return null;
        }
        const revoked = await client.query(`UPDATE refresh_tokens
       SET revoked_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND revoked_at IS NULL
       RETURNING ${columns}`, [currentRow.id]);
        if (!revoked.rows[0]) {
            await client.query("ROLLBACK");
            return null;
        }
        const inserted = await client.query(`INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)
       RETURNING ${columns}`, [currentRow.user_id, nextTokenHash, expiresAt]);
        const nextRow = inserted.rows[0];
        if (!nextRow) {
            throw new Error("Failed to rotate refresh token");
        }
        await client.query("COMMIT");
        return toRefreshToken(nextRow);
    }
    catch (error) {
        await client.query("ROLLBACK");
        throw error;
    }
    finally {
        client.release();
    }
}
//# sourceMappingURL=refresh-token.model.js.map