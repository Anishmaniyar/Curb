import pool from "../../../src/infrastructure/database/postgres.js";
const normalizeEmail = (email) => email.trim().toLowerCase();
const toUser = (row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
});
const toUserWithPasswordHash = (row) => ({
    ...toUser(row),
    passwordHash: row.password_hash,
});
export async function createUser({ name, email, passwordHash, }) {
    const result = await pool.query(`INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, name, email, password_hash, created_at, updated_at`, [name, normalizeEmail(email), passwordHash]);
    const row = result.rows[0];
    if (!row) {
        throw new Error("Failed to create user");
    }
    return toUser(row);
}
export async function findUserByEmail(email) {
    const result = await pool.query(`SELECT id, name, email, password_hash, created_at, updated_at
     FROM users
     WHERE email = $1`, [normalizeEmail(email)]);
    const row = result.rows[0];
    return row ? toUserWithPasswordHash(row) : null;
}
export async function findUserById(id) {
    const result = await pool.query(`SELECT id, name, email, created_at, updated_at
     FROM users
     WHERE id = $1`, [id]);
    const row = result.rows[0];
    return row ? toUser(row) : null;
}
//# sourceMappingURL=user.model.js.map