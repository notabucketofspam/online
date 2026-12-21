import * as cheerio from "cheerio";
import ts from "@typescript/typescript6";
import type { AnyNode } from 'domhandler';

import {
  looksLikeProse,
  cleanComment,
  humanizeIdentifier,
} from "./helpers.js";

import {
  GENERIC_WORDS,
  INLINE_TAGS,
} from "./LISTS.js";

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

  // Grab HTML comments (skip empty/filtered ones)
  const walkComments = (nodes: any[]) => {
    for (const node of nodes) {
      if (node.type === "comment" && node.data?.trim()) {
        const cleaned = cleanComment(node.data.trim());
        if (cleaned) prose.push(cleaned);
      }
      if (node.children) walkComments(node.children);
    }
  };
  walkComments($.root().contents().toArray());

  // Use <title> and headings for topics instead of CSS classes/IDs
  $("title, h1, h2, h3").each((_, el) => {
    const t = $(el).text().replace(/\s+/g, " ").trim().toLowerCase().replace(/\s*-\s*waluigi-servebeer\.com$/i, "");
    if (t.length >= 3 && t.length <= 36) tags.add(t);
  });

  // Still grab descriptive alt/title text
  $("[alt], [title]").each((_, el) => {
    const alt = $(el).attr("alt")?.trim();
    const title = $(el).attr("title")?.trim().replace(/\s*-\s*waluigi-servebeer\.com$/i, "");
    if (alt && alt.split(/\s+/).length >= 4) prose.push(alt);
    if (title && title.split(/\s+/).length >= 4) prose.push(title);
  });

  // Remove non-content elements, then extract visible block text
  $("script, style, noscript, svg, template").remove();
  const root: cheerio.Cheerio<AnyNode> = $("body").length ? $("body") : $.root();

  function walkBlocks(nodes: any[]) {
    let buf = "";
    const flush = () => {
      const text = buf.replace(/\s+/g, " ").trim();
      buf = "";
      if (text.length >= 25) prose.push(text);
    };

    for (const node of nodes) {
      if (node.type === "text") {
        buf += node.data;
      } else if (node.type === "tag") {
        const tag = node.name.toLowerCase();
        if (INLINE_TAGS.has(tag)) {
          buf += $(node).text();
        } else if (/^h[1-6]$/.test(tag) && $(node).text().trim().endsWith(":")) {
          // Re-attach heading lead-ins like "The First Bites:" to the following text
          flush();
          buf += $(node).text() + " ";
        } else {
          flush();
          if (node.children) walkBlocks(node.children);
        }
      }
    }
    flush();
  }

  walkBlocks(root.contents().toArray());

  return { prose, tags: [...tags] };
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
    // collectComments(ts.getLeadingCommentRanges(raw, node.getFullStart()));
    // collectComments(ts.getTrailingCommentRanges(raw, node.getEnd()));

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
    .split(/\r?\n\r?\n+/)
    .map((s) => s.replace(/\t/g, "").replace(/^\s*/, "").replace(/ +/g, " ").trim())
    .filter((s) => s.length >= 25 && s.includes(" "));

  return { prose, tags: [] };
}

export {
  extractFromCss,
  extractFromHtml,
  extractFromJsTs,
  extractFromPerl,
  extractPathTags,
  extractQuotedStrings,
  extractFromMarkdown,
};
