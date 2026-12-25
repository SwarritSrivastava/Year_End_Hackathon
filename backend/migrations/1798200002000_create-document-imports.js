export const up = (pgm) => {
    pgm.createTable("study_document_imports", {
        id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
        student_id: { type: "uuid", notNull: true, references: "students", onDelete: "CASCADE" },
        fingerprint: { type: "text", notNull: true },
        provider_job_id: { type: "text", unique: true },
        language: { type: "varchar(10)", notNull: true },
        status: { type: "varchar(24)", notNull: true, default: "submitting" },
        body: { type: "text" },
        created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") }
    });
    pgm.addConstraint("study_document_imports", "unique_owner_document", { unique: ["student_id", "fingerprint"] });
    pgm.createIndex("study_document_imports", ["student_id", "created_at"]);
};
