import "dotenv/config";
import pool from "../config/db.js";

try {
  await pool.query("DROP SCHEMA IF EXISTS public CASCADE");
  await pool.query("CREATE SCHEMA public");
  console.log("Database wiped (public schema recreated).");
} catch (err) {
  console.error("Reset failed:", err);
  process.exitCode = 1;
} finally {
  await pool.end();
}
