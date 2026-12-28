import pool from "../config/db.js";
import { verifyAccessToken, ADMIN_COOKIE } from "../utils/token.util.js";

export const ROLES = ["student", "admin"];

const unauthorized = (res, message) =>
    res.status(401).json({
        success: false,
        message
    });

const authFrom = (cookieNames) => async (req, res, next) => {
    const token = cookieNames.map((name) => req.cookies?.[name]).find(Boolean);

    if (!token) {
        return unauthorized(res, "Authentication required. Please log in.");
    }

    let decoded;

    try {
        decoded = verifyAccessToken(token);
    } catch (error) {
        return unauthorized(res, "Invalid or expired authentication token");
    }

    if (!Number.isInteger(decoded.tv) || typeof decoded.jti !== "string") {
        return unauthorized(res, "Your session has expired. Please log in again.");
    }

    try {
        const result = await pool.query(
            `
                SELECT
                    s.role,
                    s.full_name AS name,
                    s.token_version,
                    (s.demo_expires_at IS NOT NULL OR EXISTS (
                        SELECT 1 FROM student_profiles p WHERE p.student_id = s.id AND p.persona_id IS NOT NULL
                    )) AS demo,
                    EXISTS (
                        SELECT 1
                        FROM revoked_tokens r
                        WHERE r.jti = $2
                    ) AS revoked
                FROM students s
                WHERE s.id = $1
                  AND (s.demo_expires_at IS NULL OR s.demo_expires_at > now())
            `,
            [decoded.id, decoded.jti]
        );

        const account = result.rows[0];

        if (!account) {
            return unauthorized(res, "Account no longer exists. Please log in again.");
        }

        if (account.revoked || account.token_version !== decoded.tv) {
            return unauthorized(res, "Your session has ended. Please log in again.");
        }

        req.user = {
            id: decoded.id,
            email: decoded.email,
            role: account.role,
            name: account.name,
            demo: account.demo,
            jti: decoded.jti,
            exp: decoded.exp
        };

        next();

    } catch (error) {
        next(error);
    }
};

export const requireAuth = authFrom(["token"]);

export const authenticateStudent = requireAuth;

export const requireRole = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user?.id) {
            return unauthorized(res, "Authentication required. Please log in.");
        }

        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: "You do not have permission to perform this action"
            });
        }

        next();
    };
};

export const requireAdmin = [authFrom([ADMIN_COOKIE, "token"]), requireRole("admin")];
