const STOP = new Set(("a an and are as at be become becoming by can do for from get go going i im i'm in into is it " +
    "its like me my of on or so some something that the then this to want wanna will with work working would " +
    "year years after want job role career kuch banna banana hai mujhe main mai").split(" "));

const UNSURE = /\b(not sure|unsure|don'?t know|do not know|confused|no idea|undecided|exploring|pata nahi|nahi pata)\b/i;

const words = (text) => String(text || "").toLowerCase()
    .replace(/[^a-z0-9+#/ ]+/g, " ")
    .split(/[\s/]+/)
    .map((w) => (w.length > 4 && w.endsWith("ies") ? `${w.slice(0, -3)}y`
        : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
    .filter((w) => w.length >= 2 && !STOP.has(w));

export const matchGoals = (text, goals) => {
    if (UNSURE.test(text)) return "unsure";
    const query = new Set(words(text));
    const said = ` ${words(text).join(" ")} `;
    const bags = goals.map((g) => {
        const weight = new Map();
        for (const [value, w] of [[g.name, 3], [g.typical_roles.join(" "), 3], [g.description, 1], [g.what_the_work_is, 1]]) {
            for (const word of words(value)) weight.set(word, Math.max(weight.get(word) || 0, w));
        }
        const phrases = [g.name, ...g.typical_roles].map((x) => words(x).join(" ")).filter((x) => x.includes(" "));
        return { goal_id: g.goal_id, weight, phrases };
    });
    const rarity = (word) => Math.log(1 + bags.length / bags.filter((b) => b.weight.has(word)).length) / Math.log(1 + bags.length);
    const [best] = bags.map(({ goal_id, weight, phrases }) => ({
        goal_id,
        score: (phrases.some((p) => said.includes(` ${p} `)) ? 4 : 0) +
            [...query].reduce((sum, word) => sum + (weight.has(word) ? weight.get(word) * rarity(word) : 0), 0)
    })).sort((a, b) => b.score - a.score);
    return best.score >= 1.5 ? best.goal_id : "unsupported";
};
