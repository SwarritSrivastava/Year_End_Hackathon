export const up = (pgm) => {
    pgm.createTable("code_exercise_progress", {
        student_id: { type: "uuid", notNull: true, references: "students", onDelete: "CASCADE" },
        exercise_id: { type: "varchar(60)", notNull: true },
        attempts: { type: "integer", notNull: true },
        passed_at: { type: "timestamptz" }
    }, { constraints: { primaryKey: ["student_id", "exercise_id"] } });
};
