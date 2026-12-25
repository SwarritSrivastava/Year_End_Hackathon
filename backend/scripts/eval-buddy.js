import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pool from "../config/db.js";
import { deleteConversation } from "../models/chat.model.js";
import { buddyChat } from "../services/buddyAgent.service.js";
import { evaluateCase, summarise } from "../utils/buddyEval.util.js";

const evalDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../eval");
const { cases } = JSON.parse(fs.readFileSync(path.join(evalDir, "buddy_questions.json"), "utf8"));
const only = process.argv[2];
const selected = cases.filter((c) => !only || c.check === only || c.id === only);
if (!selected.length) {
    console.error(`No cases for "${only}". Checks: ${[...new Set(cases.map((c) => c.check))].join(", ")}`);
    process.exit(1);
}

const { rows } = await pool.query("SELECT student_id FROM student_profiles WHERE persona_id = 'demo_data'");
if (!rows[0]) throw new Error("Demo students are not loaded. Run npm run seed first.");
const studentId = rows[0].student_id;

const runCase = async (testCase) => {
    let conversationId = null;
    let last = null;
    try {
        for (const turn of testCase.turns) {
            last = await buddyChat(studentId, { message: turn.say, conversationId });
            conversationId = last.conversation_id;
        }
        const verdict = evaluateCase(testCase, last);
        return { id: testCase.id, check: testCase.check, ...verdict, reply: last.reply, sources: last.sources.map((s) => s.id) };
    } catch (error) {
        return { id: testCase.id, check: testCase.check, pass: false, failures: [`error: ${error.detail || error.message}`] };
    } finally {
        if (conversationId) await deleteConversation(conversationId, studentId);
    }
};

const results = [];
const queue = [...selected];
await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length) {
        const result = await runCase(queue.shift());
        results.push(result);
        console.log(`${result.pass ? "PASS" : "FAIL"}  ${result.id}${result.pass ? "" : `  ${result.failures.join("; ")}\n      ${result.reply || ""}\n      sources: ${result.sources}`}`);
    }
}));
await pool.end();

const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed} / ${results.length} passed`);
for (const row of summarise(results)) console.log(`  ${row.check.padEnd(16)} ${row.passed} / ${row.total}`);
process.exitCode = passed === results.length ? 0 : 1;
