const DAY_MS = 86400000;
const BLOCK_TAG = /<\/?(?:lessons|open_resources|goal_catalogue|student|plan|recent_tests|plan_changes|memory|earlier_chats|screen)(?:\s[^<>]*)?>/gi;
const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]+`)/;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export const withoutBlockTags = (text) => String(text ?? "").split(CODE)
    .map((part, i) => (i % 2 ? part : part.replace(BLOCK_TAG, "").replace(/(\S) {2,}/g, "$1 ").replace(/ +([.,;!?])/g, "$1")))
    .join("").trim();

export const upcomingDays = (today, count = 31) => Array.from({ length: count }, (_, i) => {
    const day = new Date(Date.parse(`${today}T00:00:00Z`) + i * DAY_MS);
    const label = i === 0 ? " (today)" : i === 1 ? " (tomorrow)" : "";
    return `${day.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })} ${day.toISOString().slice(0, 10)}${label}`;
}).join("\n");

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const weekdayFrom = (iso, name, offset) => {
    const from = Date.parse(`${iso}T00:00:00Z`) + offset * DAY_MS;
    const ahead = (WEEKDAYS.indexOf(name.toLowerCase()) - new Date(from).getUTCDay() + 7) % 7;
    return new Date(from + ahead * DAY_MS).toISOString().slice(0, 10);
};

export const withNamedDays = (action, message, today) => {
    if (action?.type !== "life_event") return action;
    const name = `(${WEEKDAYS.join("|")})\\b`;
    const text = String(message);
    const first = text.match(new RegExp(`\\b(?:from|starting|between)\\s+(?:this\\s+)?${name}`, "i"))?.[1];
    const last = text.match(new RegExp(`\\b(?:until|till|til|through|thru|to${first ? "|and" : ""})\\s+(?:this\\s+)?${name}`, "i"))?.[1];
    const startsLater = /\b(?:tomorrow|from|start\w*|begin\w*|next|after|on|between)\b|\d/i.test(text);
    const start = first ? weekdayFrom(today, first, 0) : action.start > today && !(last && !startsLater) ? action.start : today;
    return { ...action, ...(first || last ? { start } : {}), ...(last ? { until: weekdayFrom(start, last, 1), days: null } : {}) };
};

export const mentionsOtherDate = (text, start, days) => {
    const allowed = new Set(Array.from({ length: days }, (_, i) =>
        new Date(Date.parse(`${start}T00:00:00Z`) + i * DAY_MS).toISOString().slice(5, 10)));
    const found = [...String(text).matchAll(/\b\d{4}-(\d{2}-\d{2})\b/g)].map((m) => m[1]);
    const month = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
    const add = (day, name) => found.push(`${String(MONTHS.indexOf(name.toLowerCase()) + 1).padStart(2, "0")}-${day.padStart(2, "0")}`);
    for (const m of String(text).matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${month}\\b`, "gi"))) add(m[1], m[2]);
    for (const m of String(text).matchAll(new RegExp(`\\b${month}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, "gi"))) add(m[2], m[1]);
    const lengths = [...String(text).matchAll(/\b(\d{1,2})[ -]days?\b/gi)].map((m) => Number(m[1]));
    return found.some((date) => !allowed.has(date)) || lengths.some((length) => length !== days);
};

export const mentionsOtherHours = (text, allowed) =>
    [...String(text).matchAll(/\b(\d+(?:\.\d+)?|one|two|three|four|five)[ -]?(?:h|hrs?|hours?)\b(?:\s*(?:\/|per|a|each)\s*(day|daily)\b)?/gi)]
        .some(([, amount, daily]) => daily || !allowed.includes(Number(amount)));

export const closeJson = (text) => {
    const input = String(text ?? "").trim();
    const start = input.indexOf("{");
    if (start < 0) return null;
    const body = input.slice(start).replace(/[\s,]+$/, "");
    const open = [];
    let quoted = false;
    for (let i = 0; i < body.length; i++) {
        const c = body[i];
        if (quoted) {
            if (c === "\\") i++;
            else if (c === '"') quoted = false;
        } else if (c === '"') quoted = true;
        else if (c === "{") open.push("}");
        else if (c === "[") open.push("]");
        else if (c === "}" || c === "]") open.pop();
    }
    if (quoted || !open.length) return null;
    try {
        return JSON.parse(body + open.reverse().join(""));
    } catch {
        return null;
    }
};
