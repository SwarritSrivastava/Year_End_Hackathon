export const PASSWORD_CONFIG = Object.freeze({ MIN_LENGTH: 8, MAX_BYTES: 72, BCRYPT_ROUNDS: 12 });

export const JWT_CONFIG = Object.freeze({
    ALGORITHM: "HS256",
    EXPIRES_IN: "7d",
    COOKIE_MAX_AGE_MS: 7 * 24 * 60 * 60 * 1000,
    MIN_SECRET_LENGTH: 32
});
