export const up = (pgm) => {
    pgm.createTable("lesson_dubs", {
        topic_id: { type: "text", primaryKey: true },
        provider_job_id: { type: "text", unique: true },
        status: { type: "varchar(24)", notNull: true, default: "submitting" },
        published: { type: "boolean", notNull: true, default: false },
        created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") }
    });
};
