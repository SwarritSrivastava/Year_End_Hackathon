const BREAKS = [/\n+/g, /[.!?।॥]+\s+/g, /[,;:]\s+/g, /\s+/g];

const lastBreak = (text, limit) => {
    const window = text.slice(0, limit);
    for (const pattern of BREAKS) {
        let cut = 0;
        for (const match of window.matchAll(pattern)) cut = match.index + match[0].length;
        if (cut >= limit * 0.3) return cut;
    }
    const code = window.charCodeAt(limit - 1);
    return code >= 0xd800 && code <= 0xdbff ? limit - 1 : limit;
};

export const splitText = (text, limit) => {
    const parts = [];
    let rest = String(text || "");
    while (rest.length > limit) {
        const cut = lastBreak(rest, limit);
        parts.push(rest.slice(0, cut));
        rest = rest.slice(cut);
    }
    if (rest) parts.push(rest);
    return parts;
};

export const speakable = (markdown) => String(markdown || "")
    .replace(/```[\s\S]*?(```|$)/g, "\n")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/<[^>]*>/g, "")
    .replace(/^\s*(#{1,6}|[-*•]|>)\s+/gm, "")
    .replace(/(\*\*|__|`)/g, "")
    .replace(/(^|\s)[*_]([^*_\n]+)[*_](?=\s|[.,!?]|$)/g, "$1$2")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
