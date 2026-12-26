import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gradeResponse, renderFields } from "../utils/answerGrading.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const SEED_DIR = process.env.SEED_DIR || path.resolve(here, "../../seed_data");
const read = (file) => JSON.parse(fs.readFileSync(path.join(SEED_DIR, file), "utf8"));

export const skills = read("mastery/skills.json").skills;
export const goals = read("goals.json").goals;
export const resources = read("resources.json").resources;
export const demoStudents = read("demo_students.json").students;
export const lessonFile = read("lessons.json");
export const coaching = read("coaching.json");
const bank = read("mastery/items.json");
export const questions = bank.items;

const skillNames = new Map(skills.map((s) => [s.skill_id, s.name]));
export const isSkill = (id) => skillNames.has(id);
export const skillName = (id) => skillNames.get(id) || id;
export const findGoal = (id) => goals.find((g) => g.goal_id === id) || null;

export const goalSkills = (goalId) => (findGoal(goalId)?.requirements || [])
    .map((r) => ({ skill_id: r.skill_id, name: skillName(r.skill_id), required_level: r.required_level, importance: r.importance ?? 1 }))
    .sort((a, b) => b.importance - a.importance || a.skill_id.localeCompare(b.skill_id));

export const lessons = Object.entries(lessonFile.topics)
    .flatMap(([skill_id, topics]) => topics.map((t) => ({ ...t, skill_id, skill_name: skillName(skill_id) })));

const optionText = (o) => (typeof o === "string" ? o : o.text);

export const bankMeta = () => ({
    version: bank.version,
    skills,
    items: questions.map((q) => ({
        item_id: q.item_id, skill_id: q.skill_id, kc_ids: q.kc_ids, level: q.level, level_name: q.level_name, difficulty: q.difficulty,
        format: q.format, context: q.context, transfer: !!q.transfer, family_id: q.family_id, pool: q.pool,
        expected_time_sec: q.expected_time_sec, stem: "", options: [], misconception_ids: q.misconception_ids || [],
        targets_misconception: q.targets_misconception, irt: q.irt
    }))
});

const CHOICE_FORMATS = new Set(["mcq", "two_tier"]);

export const renderQuestion = (q) => ({
    question_id: q.question_id, skill_id: q.skill_id, topic_id: q.topic_id, difficulty: q.difficulty, type: q.type,
    expected_time_sec: q.expected_time_sec, stem: q.stem, options: (q.options || []).map(optionText),
    level: q.level, level_name: q.level_name, kc_ids: q.kc_ids, format: q.format, transfer: !!q.transfer,
    ...(q.code ? { code: q.code } : {}),
    ...(q.reason_options ? { reason_options: q.reason_options.map(optionText) } : {}),
    ...(q.hint ? { hint: q.hint } : {}),
    ...(CHOICE_FORMATS.has(q.format) ? {} : renderFields(q))
});

export const findQuestion = (id) => {
    const q = questions.find((x) => x.question_id === id);
    if (!q) throw Object.assign(new Error("Question not found."), { statusCode: 404 });
    return q;
};

export const gradeAnswer = (id, body = {}) => {
    const q = findQuestion(id);
    return { q, ...gradeResponse(q, body) };
};
