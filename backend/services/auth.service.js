import bcrypt from "bcrypt";
import pool from "../config/db.js";
import { PASSWORD_CONFIG } from "../config/auth.config.js";
import { setTokenCookie, signAccessToken, verifyAccessToken } from "../utils/token.util.js";

const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const tooLong = (password) => Buffer.byteLength(password, "utf8") > PASSWORD_CONFIG.MAX_BYTES;
const cleanEmail = (email) => String(email ?? "").trim().toLowerCase();

export const findStudentByEmail = async (email) =>
    (await pool.query("SELECT * FROM students WHERE email = $1", [cleanEmail(email)])).rows[0] || null;

export const registerStudent = async ({ name, email, password }) => {
    const fullName = typeof name === "string" ? name.trim().slice(0, 150) : "";
    const address = cleanEmail(email);
    if (!fullName) throw fail("Enter your name.", 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 255) throw fail("Enter a valid email address.", 400);
    if (typeof password !== "string" || password.length < PASSWORD_CONFIG.MIN_LENGTH) {
        throw fail(`Password must have at least ${PASSWORD_CONFIG.MIN_LENGTH} characters.`, 400);
    }
    if (tooLong(password)) throw fail(`Password must be at most ${PASSWORD_CONFIG.MAX_BYTES} bytes.`, 400);
    const hash = await bcrypt.hash(password, PASSWORD_CONFIG.BCRYPT_ROUNDS);
    const { rows } = await pool.query(
        "INSERT INTO students (full_name, email, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING *",
        [fullName, address, hash]);
    if (!rows[0]) throw fail("An account with this email already exists.", 409);
    return rows[0];
};

export const loginStudent = async ({ email, password }) => {
    if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
        throw fail("Email and password are required.", 400);
    }
    const student = tooLong(password) ? null : await findStudentByEmail(email);
    if (!student?.password_hash || student.demo_expires_at || !(await bcrypt.compare(password, student.password_hash))) {
        throw fail("Invalid email or password.", 401);
    }
    return { token: signAccessToken(student), student };
};

export function sendStudentSession(res, student, status = 200) {
    setTokenCookie(res, signAccessToken(student));
    res.status(status).json({ token: "cookie", student_id: student.id, role: student.role, name: student.full_name });
}

export const revokeSession = async (token) => {
    if (!token) return;
    let session;
    try {
        session = verifyAccessToken(token);
    } catch {
        return;
    }
    await pool.query("DELETE FROM revoked_tokens WHERE expires_at < now()");
    await pool.query(
        `INSERT INTO revoked_tokens (jti, student_id, expires_at)
         SELECT $1, id, $3 FROM students WHERE id = $2 ON CONFLICT (jti) DO NOTHING`,
        [session.jti, session.id, new Date(session.exp * 1000)]);
};
