const MAX_SECTIONS = 12;
const PARAGRAPH_GROUP_SIZE = 1200;
const MARKDOWN_HEADING = /^#{1,6}[ \t]+(.+)$/;

export function splitStudySections(text) {
    const blocks = text.replace(/\r\n?/g, "\n")
        .replace(/^(#{1,6}[ \t]+[^\n]+)$/gm, "\n\n$1\n\n")
        .split(/\n[ \t]*\n/).map((block) => block.trim()).filter(Boolean);
    const sections = [];
    let heading = null;
    let body = [];

    blocks.forEach((block, index) => {
        const markdown = block.match(MARKDOWN_HEADING);
        const plainHeading = block.length <= 80 && !block.includes("\n") &&
            !/[.!?;।]$/.test(block) && index < blocks.length - 1;
        if (!(markdown || plainHeading) || sections.length >= MAX_SECTIONS - 1) {
            body.push(markdown ? markdown[1] : block);
            return;
        }
        if (body.length) sections.push({ heading: heading ?? "Introduction", text: body.join("\n\n") });
        body = body.length || !heading ? [] : [heading];
        heading = markdown?.[1] ?? block;
    });
    if (body.length || heading) {
        sections.push({ heading: heading ?? "Introduction", text: body.join("\n\n") || heading });
    }
    if (sections.length !== 1 || heading || blocks.length < 2 || text.length <= PARAGRAPH_GROUP_SIZE) return sections;

    const groups = [];
    for (const paragraph of blocks) {
        const last = groups.at(-1);
        if (!last || (groups.length < MAX_SECTIONS && last.text.length + paragraph.length + 2 > PARAGRAPH_GROUP_SIZE)) {
            groups.push({ heading: `Part ${groups.length + 1}`, text: paragraph });
        } else {
            last.text += `\n\n${paragraph}`;
        }
    }
    return groups;
}
