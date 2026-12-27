import assert from "node:assert/strict";
import test from "node:test";
import { splitStudySections } from "../utils/studySections.js";
import { reviewSource } from "../services/reviewQuestions.service.js";

const material = "A short introduction to gardening.\r\n\r\n## Watering\r\nWater deeply once the soil is dry.\r\n\r\n## Light\r\nWatch for midday sun.";
const readNote = async () => ({ rows: [{ text: material, language: "en-IN" }] });

test("the study outline preserves introductory prose and extracted headings", () => {
    assert.deepEqual(splitStudySections(material), [
        { heading: "Introduction", text: "A short introduction to gardening." },
        { heading: "Watering", text: "Water deeply once the soil is dry." },
        { heading: "Light", text: "Watch for midday sun." }
    ]);
    assert.deepEqual(splitStudySections(" \n "), []);
    assert.deepEqual(splitStudySections("First paragraph.\n\nSecond paragraph."), [
        { heading: "Introduction", text: "First paragraph.\n\nSecond paragraph." }
    ]);
});

test("short plain headings work and long outlines keep the remaining material", () => {
    assert.deepEqual(splitStudySections("Watering\n\nWater deeply."), [{ heading: "Watering", text: "Water deeply." }]);
    const sections = splitStudySections(Array.from({ length: 15 }, (_, i) => `## Topic ${i}\nContent ${i}.`).join("\n\n"));
    assert.equal(sections.length, 12);
    assert.match(sections.at(-1).text, /Topic 14\n\nContent 14\.$/);
});

test("a long headingless note gets multiple reading checkpoints without losing text", () => {
    const paragraphs = Array.from({ length: 6 }, (_, index) => `Paragraph ${index + 1} ${"with more details ".repeat(35).trim()}.`);
    const sections = splitStudySections(paragraphs.join("\n\n"));
    assert.ok(sections.length > 1);
    assert.equal(sections.map(({ text }) => text).join("\n\n"), paragraphs.join("\n\n"));
});

test("section questions use only the selected content of the student's own note", async () => {
    const section = await reviewSource("owner", { kind: "note", id: "note-1", section: 1 }, async (sql, parameters) => {
        assert.match(sql, /WHERE student_id = \$1 AND id::text = \$2/);
        assert.deepEqual(parameters, ["owner", "note-1"]);
        return readNote();
    });
    assert.deepEqual(section, { text: "Watering\n\nWater deeply once the soil is dry.", language: "en-IN" });
    await assert.rejects(reviewSource("other", { kind: "note", id: "note-1", section: 1 }, async () => ({ rows: [] })), { statusCode: 404 });
    await assert.rejects(reviewSource("owner", { kind: "note", id: "note-1", section: 99 }, readNote), { statusCode: 404 });
    await assert.rejects(reviewSource("owner", { kind: "note", id: "note-1", section: "1" }, readNote), { statusCode: 400 });
});
