import * as cheerio from "cheerio";

const GENERIC_WORDS = new Set([
  "index", "main", "style", "styles", "app", "script", "scripts",
  "assets", "public", "static", "cgi", "bin", "src", "css", "js", "html",
]);

/** Splits camelCase, kebab-case, and snake_case into readable words */
function humanizeIdentifier(raw: string): string {
  return raw
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_/.]+/g, " ")
    .toLowerCase()
    .trim();
}

function extractPathTags(relPath: string): string[] {
  const withoutExt = relPath.replace(/\.[^.]+$/, "");
  return withoutExt
    .split(/[\\/]+/)
    .map(humanizeIdentifier)
    .filter((w) => w.length > 2 && !GENERIC_WORDS.has(w));
}

function extractFromHtml(raw: string): { prose: string[]; tags: string[] } {
  const $ = cheerio.load(raw);
  const prose: string[] = [];
  const tags = new Set<string>();

  // Grab HTML comments before stripping scripts/styles
  const walkComments = (nodes: any[]) => {
    for (const node of nodes) {
      if (node.type === "comment" && node.data?.trim()) {
        prose.push(node.data.trim());
      }
      if (node.children) walkComments(node.children);
    }
  };
  walkComments($.root().contents().toArray());

  // Grab class/id names and alt/title prose
  $("*").each((_, el) => {
    const cls = $(el).attr("class");
    const id = $(el).attr("id");
    if (cls) cls.split(/\s+/).forEach((c) => tags.add(humanizeIdentifier(c)));
    if (id) tags.add(humanizeIdentifier(id));

    const alt = $(el).attr("alt")?.trim();
    const title = $(el).attr("title")?.trim();
    if (alt && alt.split(/\s+/).length >= 3) prose.push(alt);
    if (title && title.split(/\s+/).length >= 3) prose.push(title);
  });

  // Remove non-content elements, then extract visible block text
  $("script, style, noscript, svg, template").remove();
  $("p, h1, h2, h3, h4, h5, h6, li, blockquote, figcaption, pre, td").each((_, el) => {
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (text.length >= 25) prose.push(text);
  });

  return { prose, tags: [...tags].filter((t) => t.length > 2) };
}

function extractFromCss(raw: string): { prose: string[]; tags: string[] } {
  const prose = [...raw.matchAll(/\/\*([\s\S]*?)\*\//g)]
    .map((m) => m[1]?.replace(/\s+/g, " ").trim() || '')
    .filter((c) => c.length >= 20);

  const tags = new Set<string>();
  for (const m of raw.matchAll(/[.#]([a-zA-Z_-][a-zA-Z0-9_-]{2,})/g)) {
    tags.add(humanizeIdentifier(m[1]||''));
  }
  return { prose, tags: [...tags] };
}

function extractFromJsTs(raw: string): { prose: string[]; tags: string[] } {
  const prose: string[] = [];
  for (const m of raw.matchAll(/\/\*([\s\S]*?)\*\//g)) {
    const clean = m[1]?.replace(/^\s*\*\s?/gm, "").replace(/\s+/g, " ").trim() || '';
    if (clean.length >= 20) prose.push(clean);
  }
  for (const m of raw.matchAll(/(?<!:)\/\/(.*)$/gm)) {
    const clean = m[1]?.trim() || '';
    if (clean.length >= 20) prose.push(clean);
  }

  const tags = new Set<string>();
  for (const m of raw.matchAll(/\b(?:function|const|let|var|class)\s+([a-zA-Z_$][a-zA-Z0-9_$]{3,})/g)) {
    tags.add(humanizeIdentifier(m[1]||''));
  }
  return { prose, tags: [...tags] };
}

function extractFromPerl(raw: string): { prose: string[]; tags: string[] } {
  const prose: string[] = [];

  // # comments (skip shebangs and short inline notes)
  for (const m of raw.matchAll(/^\s*#(?!\!)(.*)$/gm)) {
    const clean = m[1]?.trim() || '';
    if (clean.length >= 20) prose.push(clean);
  }

  // Heredocs (e.g. print <<'HTML'; ... HTML) where CGI prose usually lives
  for (const m of raw.matchAll(/<<['"]?([A-Z_][A-Z0-9_]*)['"]?;?\s*\n([\s\S]*?)\n\1\b/g)) {
    const inner = extractFromHtml(m[2]||'');
    prose.push(...inner.prose);
  }

  return { prose, tags: [] };
}

/** Groups short snippets into ~150-350 word training chunks */
function chunkProse(blocks: string[], maxWords = 280): string[] {
  const chunks: string[] = [];
  let current: string[] = [];
  let wordCount = 0;

  for (const block of blocks) {
    const words = block.split(/\s+/).length;
    if (wordCount + words > maxWords && current.length > 0) {
      chunks.push(current.join("\n\n"));
      current = [];
      wordCount = 0;
    }
    current.push(block);
    wordCount += words;
  }
  if (current.length > 0) chunks.push(current.join("\n\n"));
  return chunks;
}
export {
  extractFromCss,
	extractFromHtml,
  extractFromJsTs,
  extractFromPerl,
	extractPathTags,
  chunkProse,
  humanizeIdentifier,
};
