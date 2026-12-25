import pool from "../config/db.js";
import { cleanLanguage, ENGLISH, LANGUAGES } from "../utils/languages.util.js";
import { sarvamRequest } from "../utils/sarvamRequest.js";
import { translateText } from "./translation.service.js";
import { readRecording } from "./voice.service.js";

const MAX_NOTE_CHARS = 8000;
const noteFields = "id, body AS text, language, created_at";
const queryPool = (...args) => pool.query(...args);
const invalid = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });

export const dictateEnabled = () => process.env.SARVAM_DICTATE_ENABLED === "1" && Boolean(process.env.SARVAM_API_KEY?.trim());

export const noteRecording = (body) => ({ ...readRecording(body), language: cleanLanguage(body.language) });

export async function dictateNote({ buffer, mime, extension, language }, fetchImpl = fetch) {
    const form = new FormData();
    form.append("file", new Blob([buffer], { type: mime }), `note.${extension}`);
    form.append("model", process.env.SARVAM_DICTATE_MODEL || "dictate-v1-2026-11-05");
    if (language !== ENGLISH) form.append("language_code", language === "od-IN" ? "or-IN" : language);
    const result = await sarvamRequest("/v2/dictate", { method: "POST", body: form }, { fetchImpl });
    const text = [result.text, result.transcript].find((part) => typeof part === "string" && part.trim());
    if (!text) throw invalid("No words were heard. Try recording again or type a note.", 422);
    const detected = result.language_code === "or-IN" ? "od-IN" : result.language_code;
    return {
        text: text.trim().slice(0, MAX_NOTE_CHARS),
        language: cleanLanguage(detected || language),
        degraded: Boolean(result.degraded)
    };
}

export async function listNotesPage(studentId, cursor = null, query = queryPool) {
    const { rows } = cursor
        ? await query(
            `SELECT ${noteFields} FROM study_notes
             WHERE student_id = $1 AND (created_at, id) < ($2, $3)
             ORDER BY created_at DESC, id DESC LIMIT 51`, [studentId, cursor.created_at, cursor.id])
        : await query(
            `SELECT ${noteFields} FROM study_notes WHERE student_id = $1 ORDER BY created_at DESC, id DESC LIMIT 51`,
            [studentId]);
    const notes = rows.slice(0, 50);
    const last = notes[notes.length - 1];
    return {
        notes,
        nextCursor: rows.length > 50 && last ? `${new Date(last.created_at).toISOString()}|${last.id}` : null
    };
}

export async function saveNote(studentId, body, query = queryPool) {
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text || text.length > MAX_NOTE_CHARS) throw invalid("Write a note between 1 and 8,000 characters.");
    const { rows } = await query(
        `INSERT INTO study_notes (student_id, body, language) VALUES ($1, $2, $3) RETURNING ${noteFields}`,
        [studentId, text, cleanLanguage(body.language)]
    );
    return rows[0];
}

export async function noteForTranslation(studentId, id, target, query = queryPool) {
    if (typeof target !== "string" || !Object.hasOwn(LANGUAGES, target)) throw invalid("Pick a translation language.");
    const { rows: [note] } = await query(
        `SELECT ${noteFields} FROM study_notes WHERE student_id = $1 AND id::text = $2`, [studentId, id]
    );
    if (!note) throw invalid("Note not found.", 404);
    if (note.language !== target && (note.text.length > 2000 || note.text.split("\n").filter((line) => line.trim()).length > 12)) {
        throw invalid("For translation, use a note with up to 2,000 characters on 12 non-empty lines.");
    }
    return note;
}

export async function translateNote(note, target, translate) {
    return { text: await translateText(note.text, note.language, target, translate), language: target };
}
