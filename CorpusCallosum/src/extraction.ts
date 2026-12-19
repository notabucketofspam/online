import * as cheerio from "cheerio";
import ts from "@typescript/typescript6";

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
        prose.push(cleanComment(node.data.trim()) || "");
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

  // extract from inline script tags
  $("script:not([src])").each((_, el) => {
    const js = extractFromJsTs($(el).text());
    prose.push(...js.prose);
    js.tags.forEach((t) => tags.add(t));
  });

  // Remove non-content elements, then extract visible block text
  $("script, style, noscript, svg, template").remove();
  $("p, h1, h2, h3, h4, h5, h6, li, blockquote, figcaption, pre, td").each((_, el) => {
    if ($(el).find("p, li, blockquote, pre, td").length > 0) return;
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (text.length >= 25) prose.push(text);
  });

  return { prose, tags: [...tags].filter((t) => t.length > 2) };
}

function extractFromCss(raw: string): { prose: string[]; tags: string[] } {
  const prose = [...raw.matchAll(/\/\*([\s\S]*?)\*\//g)]
    .map((m) => m[1]?.replace(/\s+/g, " ").trim() || '')
    .filter((c) => {
      const filtered = cleanComment(c);
      if (filtered) return true;
    });

  const tags = new Set<string>();
  for (const m of raw.matchAll(/[.#]([a-zA-Z_-][a-zA-Z0-9_-]{2,})/g)) {
    tags.add(humanizeIdentifier(m[1] || ''));
  }
  return { prose, tags: [...tags] };
}

function extractFromJsTs(raw: string, fileName = "file.ts"): { prose: string[]; tags: string[] } {
  const sourceFile = ts.createSourceFile(
    fileName,
    raw,
    ts.ScriptTarget.Latest,
    /* setParentNodes */ false
  );

  const prose: string[] = [];
  const tags = new Set<string>();
  const seenComments = new Set<string>();

  function collectComments(ranges: ts.CommentRange[] | undefined) {
    if (!ranges) return;
    for (const r of ranges) {
      // Multiple nested AST nodes share the same start/end offsets, so dedupe by range
      const key = `${r.pos}:${r.end}`;
      if (seenComments.has(key)) continue;
      seenComments.add(key);

      const clean = raw
        .slice(r.pos, r.end)
        .replace(/^\/\/|^\/\*|\*\/$/g, "")
        .replace(/^\s*\*\s?/gm, "")
        .replace(/\s+/g, " ")
        .trim();

      const filtered = cleanComment(clean);
      if (filtered) prose.push(filtered);
    }
  }

  function visit(node: ts.Node) {
    // 1. Comments (stored as trivia on AST nodes rather than as nodes themselves)
    collectComments(ts.getLeadingCommentRanges(raw, node.getFullStart()));
    collectComments(ts.getTrailingCommentRanges(raw, node.getEnd()));

    // 2. Standard strings & non-interpolated template literals
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const text = node.text.replace(/\s+/g, " ").trim();
      if (looksLikeProse(text)) prose.push(text);
    }

    // 3. Interpolated template literals: `head ${expr} middle ${expr} tail`
    if (ts.isTemplateExpression(node)) {
      const parts = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)];
      for (const part of parts) {
        const text = part.replace(/\s+/g, " ").trim();
        if (looksLikeProse(text)) prose.push(text);
      }
    }

    // 4. Declared function, class, method, and variable names -> topic tags
    if (
      (ts.isFunctionDeclaration(node) ||
        ts.isClassDeclaration(node) ||
        ts.isMethodDeclaration(node) ||
        ts.isVariableDeclaration(node)) &&
      node.name &&
      ts.isIdentifier(node.name) &&
      node.name.text.length > 3
    ) {
      tags.add(humanizeIdentifier(node.name.text));
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return { prose, tags: [...tags] };
}

function extractFromPerl(raw: string): { prose: string[]; tags: string[] } {
  const prose: string[] = [];

  // # comments (skip shebangs and short inline notes)
  for (const m of raw.matchAll(/^\s*#(?!\!)(.*)$/gm)) {
    const clean = m[1]?.trim() || '';
    const filtered = cleanComment(clean);
    if (filtered) prose.push(filtered);
  }

  // Heredocs (e.g. print <<'HTML'; ... HTML) where CGI prose usually lives
  for (const m of raw.matchAll(/<<['"]?([A-Z_][A-Z0-9_]*)['"]?;?\s*\n([\s\S]*?)\n\1\b/g)) {
    const inner = extractFromHtml(m[2] || '');
    prose.push(...inner.prose);
  }

  // Extract strings from the code
  const justTheStrings = raw
    .replace(/^\s*#(?!\!)(.*)$/gm, " ")
    .replace(/<<['"]?([A-Z_][A-Z0-9_]*)['"]?;?\s*\n([\s\S]*?)\n\1\b/g, " ");
  prose.push(...extractQuotedStrings(justTheStrings, false));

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

/** Filters out import paths, URLs, CSS selectors, and code-like strings */
function looksLikeProse(s: string): boolean {
  const clean = s.replace(/\s+/g, " ").trim();
  if (clean.length < 20) return false;

  const words = clean.split(" ");
  if (words.length < 4) return false; // needs at least 4 words

  // Reject URLs, file paths, template expressions, or obvious code syntax
  if (/^(https?:\/\/|\.{0,2}\/|SELECT |INSERT |UPDATE |DELETE )/i.test(clean)) return false;
  if (/[{}<>]|=>|\$\{/.test(clean)) return false;

  // Must be mostly letters and spaces (filters out regexes, hashes, selectors)
  const letters = (clean.match(/[a-zA-Z]/g) ?? []).length;
  return letters / clean.length >= 0.65;
}

/** Extracts "...", '...', and optionally `...` strings while handling escaped quotes */
function extractQuotedStrings(codeWithoutComments: string, includeBackticks = false): string[] {
  const pattern = includeBackticks
    ? /"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|`((?:\\.|[^`\\])*)`/g
    : /"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'/g;

  const results: string[] = [];
  for (const m of codeWithoutComments.matchAll(pattern)) {
    const raw = m[1] ?? m[2] ?? m[3] ?? "";
    const unescaped = raw
      .replace(/\\n/g, " ")
      .replace(/\\(['"`\\])/g, "$1")
      .replace(/\s+/g, " ")
      .trim();

    if (looksLikeProse(unescaped)) {
      results.push(unescaped);
    }
  }
  return results;
}

const JSDOC_TAG_RE =
  /(?:^|\s)@(?:param|arg|argument|returns?|type|typedef|prop|property|callback|throws|exception|deprecated|see|example|template|extends|implements|memberof|module|namespace|default|readonly|private|public|protected|override|satisfies|async|ts-ignore|ts-expect-error|ts-nocheck)\b[\s\S]*/i;

function cleanComment(raw: string): string | null {
  // Strip decorative ===, ---, ~~~ borders so funny section headers survive
  const clean = raw
    .replace(JSDOC_TAG_RE, "")   // strip JSDoc tags and everything after them
    .replace(/[=~-]{3,}/g, " ")  // strip decorative === / --- borders
    .replace(/\s+/g, " ")
    .trim();

  if (clean.length < 15) return null;

  // Drop standalone URLs and commented-out JS/TS/CSS/HTML
  if (/^https?:\/\/\S+$/.test(clean)) return null;
  if (/^(?:const|let|var|function|return|import|export|if|else|for|while|console\.\w+|await)\b/.test(clean)) return null;
  if (/^<[a-z!/]/i.test(clean)) return null;
  if (/[;{}]\s*$/.test(clean)) return null;
  if (/\w+\.\w+\s*\(/.test(clean)) return null;
  if (/^[a-z-]+\s*:\s*[^ ]+;?$/i.test(clean)) return null;

  const words = clean.split(" ");
  if (words.length < 3) return null;
  const letters = (clean.match(/[a-zA-Z]/g) ?? []).length;
  if (letters / clean.length < 0.6) return null;

  return clean;
}

function extractFromMarkdown(raw: string): { prose: string[]; tags: string[] } {
  const cleaned = raw
    // 1. Strip fenced code blocks (```...```) so shell commands/code don't leak in
    .replace(/```[\s\S]*?```/g, "")
    // 2. Strip reference-style link definitions: [id]: https://...
    .replace(/^\s*\[[^\]]+\]:\s*\S+.*$/gm, "")
    // 3. Images: ![alt](url) -> alt
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    // 4. Inline links: [text](url) -> text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    // 5. Reference links: [text][id] -> text
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
    // 6. Autolinks and bare URLs: <https://...> or https://...
    .replace(/<https?:\/\/[^>]+>/g, "")
    .replace(/\bhttps?:\/\/\S+/g, "")
    // 7. Light formatting cleanup (heading hashes, inline backticks, list markers)
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/`([^`]+)`/g, "$1");

  const prose = cleaned
    .split(/\n{2,}/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length >= 25 && s.includes(" "));

  return { prose, tags: [] };
}

export {
  extractFromCss,
  extractFromHtml,
  extractFromJsTs,
  extractFromPerl,
  extractPathTags,
  chunkProse,
  cleanComment,
  extractQuotedStrings,
  extractFromMarkdown,
  looksLikeProse,
};
