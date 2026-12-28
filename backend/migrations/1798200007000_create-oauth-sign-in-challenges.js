export const up = (pgm) => {
    pgm.createTable("oauth_sign_in_challenges", {
        browser_key_hash: { type: "text", primaryKey: true },
        provider: { type: "text", notNull: true },
        state_hash: { type: "text", notNull: true },
        student_id: { type: "uuid", references: "students", onDelete: "CASCADE" },
        session_id: { type: "uuid" },
        expires_at: { type: "timestamptz", notNull: true }
    }, {
        constraints: {
            unique: ["state_hash"]
        }
    });
    pgm.createIndex("oauth_sign_in_challenges", "expires_at");
};

export const down = (pgm) => {
    pgm.dropTable("oauth_sign_in_challenges");
};
