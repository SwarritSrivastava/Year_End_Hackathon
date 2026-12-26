import { coaching, lessons } from "./content.service.js";
import { prismEnabled, rubricRevisit } from "./prismFeedback.service.js";
import { fromEnglish, translateText } from "./translation.service.js";
import { gradeResponse, MAX_TEXT } from "../utils/answerGrading.js";
import { ENGLISH } from "../utils/languages.util.js";

const invalid = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const lesson = lessons.find((item) => item.topic_id === coaching.lesson);
export const coachingLanguage = (code) => ["hi-IN", "ta-IN"].includes(code) ? code : ENGLISH;

const questionView = ({ id, stem, code, options }) => ({ id, stem, code, options: options.map(({ text }) => text) });
export const coachingStarter = () => questionView(coaching.starter);

const readChoice = (question, choice) => {
    if (!Number.isInteger(choice) || choice < 0 || choice >= question.options.length) throw invalid("Pick one answer.");
    return gradeResponse(question, { choice });
};

export const coachingChoice = (choice) => readChoice(coaching.starter, choice);

export const coachingReply = (answer) => {
    if (answer === undefined) return null;
    if (typeof answer !== "string" || !answer.trim() || answer.trim().length > MAX_TEXT) {
        throw invalid(`Write between 1 and ${MAX_TEXT} characters, or skip feedback.`);
    }
    return answer.trim();
};

const translateCoaching = async (texts, requested, localize) => {
    const target = coachingLanguage(requested);
    if (target === ENGLISH) return { texts, language: ENGLISH };
    const result = await localize(texts, target, { strict: true });
    return { texts: result.texts, language: result.translated ? target : ENGLISH };
};

export async function explainCoachingChoice(choice, language, localize = fromEnglish) {
    const { correct, misconception } = coachingChoice(choice);
    const focus = misconception ?? "transfer";
    const { text, prompt } = coaching.paths[focus];
    const localized = await translateCoaching([text, prompt], language, localize);
    return {
        correct, focus, text: localized.texts[0], prompt: localized.texts[1],
        language: localized.language, lesson: { topic_id: lesson.topic_id, title: lesson.title },
        prism_available: prismEnabled()
    };
}

export async function coachingFollowUp({ choice, answer, language }, {
    enabled = prismEnabled(), assess = rubricRevisit, translate = translateText, localize = fromEnglish
} = {}) {
    const { misconception } = coachingChoice(choice);
    const reply = coachingReply(answer);
    const path = coaching.paths[misconception ?? "transfer"];
    let next = path.next;
    let status = reply ? "unavailable" : "skipped";
    let point = "";
    if (reply && enabled) {
        try {
            const english = await translate(reply, coachingLanguage(language), ENGLISH);
            const revisit = await assess({ stem: path.prompt, points: [path.criterion], answer: english });
            if (revisit.length) point = path.criterion;
            else next = coaching.transfer_question;
            status = "prism";
        } catch {
            // The original misconception still picks a question if feedback is unavailable.
        }
    }
    const question = questionView(coaching.practice.find((item) => item.id === next));
    const localized = await translateCoaching([question.stem, point], language, localize);
    return {
        question: { ...question, stem: localized.texts[0] },
        language: localized.language,
        feedback: { status, revisit: localized.texts[1] || null }
    };
}

export function coachingPracticeGrade(id, choice) {
    const item = coaching.practice.find((question) => question.id === id);
    if (!item) throw invalid("That practice question was not found.", 404);
    const grade = readChoice(item, choice);
    return { correct: grade.correct, text: item.explanation };
}

export async function gradeCoachingFollowUp(id, choice, language, localize = fromEnglish) {
    const { correct, text } = coachingPracticeGrade(id, choice);
    const localized = await translateCoaching([text], language, localize);
    return { correct, text: localized.texts[0], language: localized.language };
}
