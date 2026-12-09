import pool from "../../../src/infrastructure/database/postgres.js";

export type User = {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
};

export type UserWithPasswordHash = User & {
  passwordHash: string;
};

export type CreateUserInput = {
  name: string;
  email: string;
  passwordHash: string;
};

type UserRow = {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  created_at: Date;
  updated_at: Date;
};

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const toUser = (row: UserRow): User => ({
  id: row.id,
  name: row.name,
  email: row.email,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const toUserWithPasswordHash = (row: UserRow): UserWithPasswordHash => ({
  ...toUser(row),
  passwordHash: row.password_hash,
});

export async function createUser({
  name,
  email,
  passwordHash,
}: CreateUserInput): Promise<User> {
  const result = await pool.query<UserRow>(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, name, email, password_hash, created_at, updated_at`,
    [name, normalizeEmail(email), passwordHash],
  );

  const row = result.rows[0];

  if (!row) {
    throw new Error("Failed to create user");
  }

  return toUser(row);
}

export async function findUserByEmail(
  email: string,
): Promise<UserWithPasswordHash | null> {
  const result = await pool.query<UserRow>(
    `SELECT id, name, email, password_hash, created_at, updated_at
     FROM users
     WHERE email = $1`,
    [normalizeEmail(email)],
  );

  const row = result.rows[0];

  return row ? toUserWithPasswordHash(row) : null;
}

export async function findUserById(id: string): Promise<User | null> {
  const result = await pool.query<UserRow>(
    `SELECT id, name, email, created_at, updated_at
     FROM users
     WHERE id = $1`,
    [id],
  );

  const row = result.rows[0];

  return row ? toUser(row) : null;
}
