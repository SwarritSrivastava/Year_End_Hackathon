export const up = (pgm) => {
    pgm.addColumn("study_document_imports", {
        attempts: { type: "integer", notNull: true, default: 0 },
        submitted_at: { type: "timestamptz" },
        last_polled_at: { type: "timestamptz" }
    });
    pgm.sql("UPDATE study_document_imports SET submitted_at = created_at WHERE submitted_at IS NULL");
    pgm.alterColumn("study_document_imports", "submitted_at", { notNull: true });
    pgm.sql(`WITH ranked AS (
        SELECT id, row_number() OVER (
            PARTITION BY student_id ORDER BY (provider_job_id IS NOT NULL) DESC, created_at DESC, id DESC
        ) AS priority
        FROM study_document_imports WHERE status IN ('submitting', 'pending')
    )
    UPDATE study_document_imports AS imports
    SET status = CASE WHEN imports.provider_job_id IS NULL THEN 'unknown' ELSE 'expired' END
    FROM ranked WHERE imports.id = ranked.id AND ranked.priority > 1`);
    pgm.sql(`CREATE UNIQUE INDEX study_document_imports_one_active
             ON study_document_imports (student_id) WHERE status IN ('submitting', 'pending')`);
};

export const down = (pgm) => {
    pgm.sql("DROP INDEX study_document_imports_one_active");
    pgm.dropColumn("study_document_imports", "last_polled_at");
    pgm.dropColumn("study_document_imports", "submitted_at");
    pgm.dropColumn("study_document_imports", "attempts");
};
