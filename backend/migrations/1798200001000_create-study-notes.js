export const up = (pgm) => {
    pgm.createTable("study_notes", {
        id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
        student_id: { type: "uuid", notNull: true, references: "students", onDelete: "CASCADE" },
        body: { type: "text", notNull: true, check: "char_length(body) BETWEEN 1 AND 8000" },
        language: { type: "varchar(10)", notNull: true },
        created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") }
    });
    pgm.createIndex("study_notes", ["student_id", "created_at", "id"]);
};
