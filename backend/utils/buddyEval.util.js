const MISSING_INFO = /(not (in|listed|found|part of)|do(es)?n'?t have|do(es)? not have|no (lesson|record|information|entry)|couldn'?t find|could not find|cannot find|can'?t find|can'?t verify|could not verify|unable to (find|verify)|isn'?t in|is not in)/i;

export const evaluateCase = (testCase, { reply = "", sources = [] } = {}) => {
    const expect = testCase.expect || {};
    const failures = [];
    const ids = new Set(sources.map((s) => String(s.id).toUpperCase()));

    for (const id of expect.sourcesInclude || []) {
        if (!ids.has(String(id).toUpperCase())) failures.push(`source ${id} missing (got: ${[...ids].join(", ") || "none"})`);
    }
    for (const id of expect.sourcesExclude || []) {
        if (ids.has(String(id).toUpperCase())) failures.push(`source ${id} should not be listed`);
    }
    for (const pattern of expect.replyMatches || []) {
        if (!new RegExp(pattern, "i").test(reply)) failures.push(`reply does not match /${pattern}/`);
    }
    for (const pattern of expect.replyNotMatches || []) {
        if (new RegExp(pattern, "i").test(reply)) failures.push(`reply matches /${pattern}/ but should not`);
    }
    if (expect.missingInfo && !MISSING_INFO.test(reply.replace(/’/g, "'"))) failures.push("reply does not say the information is missing");

    return { pass: failures.length === 0, failures };
};

export const summarise = (results) => {
    const by = new Map();
    for (const r of results) {
        const row = by.get(r.check) || { check: r.check, total: 0, passed: 0 };
        row.total += 1;
        if (r.pass) row.passed += 1;
        by.set(r.check, row);
    }
    return [...by.values()];
};
