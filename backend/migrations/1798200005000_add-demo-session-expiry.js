export const up = (pgm) => {
    pgm.addColumn("students", { demo_expires_at: { type: "timestamptz" } });
    pgm.createIndex("students", "demo_expires_at", { where: "demo_expires_at IS NOT NULL" });
};

export const down = (pgm) => {
    pgm.sql("DELETE FROM students WHERE demo_expires_at IS NOT NULL");
    pgm.dropIndex("students", "demo_expires_at");
    pgm.dropColumn("students", "demo_expires_at");
};
