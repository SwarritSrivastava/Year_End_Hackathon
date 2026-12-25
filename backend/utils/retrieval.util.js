const STOPWORDS = new Set([
    "what", "which", "when", "where", "whom", "whose", "that", "this", "these", "those", "about", "with", "from",
    "have", "does", "should", "would", "could", "will", "tell", "show", "give", "need", "want", "like", "into",
    "than", "then", "them", "they", "their", "there", "your", "mine", "some", "more", "most", "much", "many",
    "lesson", "lessons", "skill", "skills", "topic", "topics", "please", "help", "explain", "know", "learn", "scratch"
]);

export const keywordTerms = (question, max = 6) => {
    const words = String(question || "").toLowerCase().match(/[a-z]{4,}/g) || [];
    return [...new Set(words.filter((w) => !STOPWORDS.has(w)))].slice(0, max);
};

export const buildRetrievalQuery = (question, previousUserMessages = [], { shortBelow = 40, maxChars = 1000 } = {}) => {
    const current = String(question || "").trim();
    const prev = [...previousUserMessages].reverse().find((m) => typeof m === "string" && m.trim());
    const text = current.length < shortBelow && prev ? `${prev.trim()} ${current}` : current;
    return text.slice(-maxChars);
};

export const makeRetriever = ({ embed, nearest, keywordSearch, details, warn = () => {} }) =>
    async (question, { k = 3, previousUserMessages = [], minSimilarity = 0.25 } = {}) => {
        try {
            let hits;
            try {
                const all = await nearest(await embed(buildRetrievalQuery(question, previousUserMessages)), k);
                hits = all.length ? all.filter((h) => h.similarity >= minSimilarity) : null;
            } catch (e) {
                warn(`embedding search failed, using keywords: ${e.message}`);
                hits = null;
            }
            if (!hits) {
                const terms = keywordTerms(question);
                hits = terms.length ? await keywordSearch(terms, k) : [];
            }
            if (!hits.length) return [];
            const byId = new Map((await details(hits.map((h) => h.id))).map((r) => [r.id, r]));
            return hits.map((h) => byId.get(h.id)).filter(Boolean);
        } catch (e) {
            warn(`lesson search skipped: ${e.message}`);
            return [];
        }
    };

export const trimHistory = (messages, { maxMessages = 20, maxChars = 12000 } = {}) => {
    const kept = [];
    let chars = 0;
    for (let i = messages.length - 1; i >= 0 && kept.length < maxMessages; i--) {
        const size = String(messages[i].content || "").length;
        if (kept.length && chars + size > maxChars) break;
        kept.unshift(messages[i]);
        chars += size;
    }
    while (kept.length > 1 && kept[0].role !== "user") kept.shift();
    return kept;
};

export const matchResources = (question, resources, k = 3) => {
    const terms = keywordTerms(question, 8);
    if (!terms.length) return [];
    return resources
        .map((r) => {
            const title = String(r.title || "").toLowerCase();
            const rest = [r.provider, ...Object.keys(r.skills || {}), r.how_to_use, r.kind].join(" ").toLowerCase();
            return { r, score: terms.reduce((s, t) => s + (title.includes(t) ? 2 : 0) + (rest.includes(t) ? 1 : 0), 0) };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, k)
        .map(({ r }) => ({ resource_id: r.resource_id, title: r.title, provider: r.provider, url: r.url, level: r.level, hours: r.hours }));
};

export const buildSources = (lessons = [], resources = []) => [
    ...lessons.map((l) => ({ type: "lesson", id: l.topic_id, skill_id: l.skill_id, title: l.title, detail: `${l.skill_name}, ${l.minutes} min` })),
    ...resources.map((r) => ({ type: "resource", id: r.resource_id, title: r.title,
        detail: [r.provider, r.hours ? `${r.hours} h` : null].filter(Boolean).join(", "), url: r.url }))
];
