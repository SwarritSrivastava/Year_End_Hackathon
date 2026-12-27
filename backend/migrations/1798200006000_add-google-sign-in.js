export const up = (pgm) => {
    pgm.alterColumn("students", "password_hash", { notNull: false });
    pgm.createTable("student_auth_identities", {
        provider: { type: "text", notNull: true },
        subject: { type: "text", notNull: true },
        student_id: { type: "uuid", notNull: true, references: "students", onDelete: "CASCADE" }
    }, {
        constraints: {
            primaryKey: ["provider", "subject"],
            unique: ["student_id", "provider"]
        }
    });
    pgm.createTable("google_sign_in_challenges", {
        browser_key_hash: { type: "text", primaryKey: true },
        nonce: { type: "text", notNull: true },
        session_id: { type: "uuid" },
        expires_at: { type: "timestamptz", notNull: true }
    });
    pgm.createIndex("google_sign_in_challenges", "expires_at");
};

export const down = (pgm) => {
    pgm.alterColumn("students", "password_hash", { notNull: true });
    pgm.dropTable("google_sign_in_challenges");
    pgm.dropTable("student_auth_identities");
};
