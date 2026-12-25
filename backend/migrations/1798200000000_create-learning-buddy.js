export const shorthands = undefined;

export const up = (pgm) => {
    const now = { type: "timestamptz", notNull: true, default: pgm.func("now()") };
    const uuid = { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") };
    const student = { type: "uuid", notNull: true, references: "students", onDelete: "CASCADE" };
    const studentKey = { ...student, primaryKey: true };

    pgm.createTable("students", {
        id: uuid,
        full_name: { type: "varchar(150)", notNull: true },
        email: { type: "varchar(255)", notNull: true, unique: true },
        password_hash: { type: "text", notNull: true },
        role: { type: "varchar(20)", notNull: true, default: "student", check: "role IN ('student', 'admin')" },
        token_version: { type: "integer", notNull: true, default: 0 },
        created_at: now
    });

    pgm.createTable("revoked_tokens", {
        jti: { type: "uuid", primaryKey: true },
        student_id: student,
        expires_at: { type: "timestamptz", notNull: true }
    });
    pgm.createIndex("revoked_tokens", "expires_at");

    pgm.createTable("student_profiles", {
        student_id: studentKey,
        persona_id: { type: "varchar(50)", unique: true },
        profile: { type: "jsonb", notNull: true },
        extras: { type: "jsonb", notNull: true, default: pgm.func("'{}'::jsonb") },
        updated_at: now
    });

    pgm.createTable("student_events", {
        id: "id",
        student_id: student,
        event: { type: "jsonb", notNull: true },
        source: { type: "varchar(30)", notNull: true },
        session_id: { type: "varchar(100)" },
        applied: { type: "boolean", notNull: true, default: false },
        created_at: now
    });
    pgm.createIndex("student_events", ["student_id", "created_at"]);

    pgm.createTable("task_checks", {
        student_id: student,
        task_key: { type: "varchar(300)", notNull: true },
        done: { type: "boolean", notNull: true, default: true },
        updated_at: now
    }, { constraints: { primaryKey: ["student_id", "task_key"] } });

    pgm.createTable("mastery_logs", {
        student_id: studentKey,
        store: { type: "jsonb", notNull: true },
        n_events: { type: "integer", notNull: true, default: 0 },
        updated_at: now
    });

    pgm.createTable("chat_conversations", {
        id: uuid,
        student_id: student,
        title: { type: "varchar(255)", notNull: true },
        created_at: now,
        updated_at: now
    });
    pgm.createIndex("chat_conversations", ["student_id", "updated_at"]);

    pgm.createTable("chat_messages", {
        id: "id",
        conversation_id: { type: "uuid", notNull: true, references: "chat_conversations", onDelete: "CASCADE" },
        role: { type: "varchar(20)", notNull: true, check: "role IN ('user', 'assistant')" },
        content: { type: "text", notNull: true },
        created_at: now
    });
    pgm.createIndex("chat_messages", ["conversation_id", "id"]);

    pgm.createTable("lesson_embeddings", {
        topic_id: { type: "varchar(50)", primaryKey: true },
        vector: { type: "float8[]", notNull: true },
        model: { type: "varchar(50)", notNull: true },
        text_hash: { type: "varchar(64)", notNull: true },
        updated_at: now
    });

    pgm.createTable("admin_audit", {
        id: "id",
        at: now,
        actor_id: { type: "uuid", references: "students", onDelete: "SET NULL" },
        actor_email: { type: "varchar(255)" },
        action: { type: "varchar(60)", notNull: true },
        target: { type: "varchar(120)" },
        status: { type: "varchar(20)", notNull: true, default: "ok", check: "status IN ('ok', 'warning', 'failed')" },
        summary: { type: "text", notNull: true, default: "" },
        details: { type: "jsonb", notNull: true, default: pgm.func("'{}'::jsonb") },
        duration_ms: { type: "integer" }
    });
    pgm.createIndex("admin_audit", "at");

    pgm.createTable("llm_calls", {
        id: "id",
        at: now,
        purpose: { type: "varchar(40)", notNull: true },
        student_id: { type: "uuid" },
        model: { type: "varchar(120)" },
        ok: { type: "boolean", notNull: true },
        latency_ms: { type: "integer", notNull: true },
        prompt_tokens: { type: "integer" },
        completion_tokens: { type: "integer" },
        error: { type: "text" }
    });
    pgm.createIndex("llm_calls", "at");
};

export const down = (pgm) => {
    for (const table of ["llm_calls", "admin_audit", "lesson_embeddings", "chat_messages", "chat_conversations", "mastery_logs",
        "task_checks", "student_events", "student_profiles", "revoked_tokens", "students"]) pgm.dropTable(table);
};
