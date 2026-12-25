import jwt from "jsonwebtoken";
import crypto from "node:crypto";

import { JWT_CONFIG } from "../config/auth.config.js";

export const signAccessToken = (student) => {
    return jwt.sign(
        {
            id: student.id,
            email: student.email,
            role: student.role,
            tv: student.token_version
        },
        process.env.JWT_SECRET,
        {
            algorithm: JWT_CONFIG.ALGORITHM,
            expiresIn: JWT_CONFIG.EXPIRES_IN,
            jwtid: crypto.randomUUID()
        }
    );
};

export const verifyAccessToken = (token) => {
    return jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: [JWT_CONFIG.ALGORITHM]
    });
};

export const tokenCookieOptions = () => ({
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "1",
    sameSite: "strict"
});

export const setTokenCookie = (res, token) => {
    res.cookie("token", token, {
        ...tokenCookieOptions(),
        maxAge: JWT_CONFIG.COOKIE_MAX_AGE_MS
    });
};

export const clearTokenCookie = (res) => {
    res.clearCookie("token", tokenCookieOptions());
};

export const ADMIN_COOKIE = "lb_admin";

export const setAdminCookie = (res, token) => {
    res.cookie(ADMIN_COOKIE, token, {
        ...tokenCookieOptions(),
        maxAge: JWT_CONFIG.COOKIE_MAX_AGE_MS
    });
};

export const clearAdminCookie = (res) => {
    res.clearCookie(ADMIN_COOKIE, tokenCookieOptions());
};
