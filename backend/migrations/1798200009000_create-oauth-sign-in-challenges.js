// Renumbered after 008000 and kept idempotent: deployed databases already applied
// 008000, and node-pg-migrate refuses migrations that precede an applied one.
export const up = (pgm) => {
    pgm.sql(`
        CREATE TABLE IF NOT EXISTS oauth_sign_in_challenges (
            browser_key_hash text PRIMARY KEY,
            provider text NOT NULL,
            state_hash text NOT NULL UNIQUE,
            student_id uuid REFERENCES students(id) ON DELETE CASCADE,
            session_id uuid,
            expires_at timestamptz NOT NULL
        )
    `);
    pgm.sql("CREATE INDEX IF NOT EXISTS oauth_sign_in_challenges_expires_at_idx ON oauth_sign_in_challenges (expires_at)");
};

export const down = (pgm) => {
    pgm.sql("DROP TABLE IF EXISTS oauth_sign_in_challenges");
};
