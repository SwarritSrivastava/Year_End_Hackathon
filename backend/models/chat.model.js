import pool from "../config/db.js";

export const createConversation = async (studentId, title) =>
    (await pool.query("INSERT INTO chat_conversations (student_id, title) VALUES ($1, $2) RETURNING *", [studentId, title])).rows[0];

export const findConversationById = async (conversationId, studentId) =>
    (await pool.query("SELECT * FROM chat_conversations WHERE id::text = $1 AND student_id = $2",
        [String(conversationId), studentId])).rows[0] || null;

export const createMessage = async (conversationId, role, content) => {
    await pool.query("INSERT INTO chat_messages (conversation_id, role, content) VALUES ($1, $2, $3)", [conversationId, role, content]);
    await pool.query("UPDATE chat_conversations SET updated_at = now() WHERE id = $1", [conversationId]);
};

export const getConversationMessages = async (conversationId) =>
    (await pool.query("SELECT role, content FROM chat_messages WHERE conversation_id = $1 ORDER BY id", [conversationId])).rows;

export const deleteConversation = async (conversationId, studentId) => {
    await pool.query("DELETE FROM chat_conversations WHERE id = $1 AND student_id = $2", [conversationId, studentId]);
};
