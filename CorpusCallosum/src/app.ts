import fs from "node:fs/promises";
import path from "node:path";
import {
  extractFromHtml,
  extractFromCss,
  extractFromJsTs,
  extractFromPerl,
  extractPathTags,
  chunkProse
} from "./extraction.js";

let SITE_ROOT = "./";
if (typeof process.argv[2] === 'string') {
  SITE_ROOT = path.normalize(process.argv[2]);
}

const IGNORE_GLOBS = [
  "**/node_modules/**",
  "**/.git/**",
  "**/dist/**",
  "**/build/**",
  "**/obj/**",
  "**/CorpusCallosum/**",
  "**/opm-data/**",
  "**/x64/**",
  "**/rsync-include.txt",
  "**/preview.txt",
  "**/dataset.jsonl",
  "**/*.min.js",
  "**/*.min.css",
  "**/preview.txt",
  "**/dataset.jsonl",
  "**/data/**",
];

const TEXT_EXTS = new Set([
  ".html",
  ".htm",
  ".css",
  ".js",
  ".ts",
  ".pl",
  ".cgi",
  ".txt",
  ".md"
]);

async function main() {
  const records: { text: string }[] = [];
  await fs.mkdir("./data", { recursive: true });

  for await (const entry of fs.glob("**/*", {
    cwd: SITE_ROOT,
    exclude: IGNORE_GLOBS,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue;
    const relPath = path.relative(SITE_ROOT, path.join(entry.parentPath, entry.name));
    const ext = path.extname(entry.name).toLowerCase();
    if (!TEXT_EXTS.has(ext)) continue;

    const raw = await fs.readFile(path.join(entry.parentPath, entry.name), "utf8");
    let extracted = { prose: [] as string[], tags: [] as string[] };

    if (ext === ".html" || ext === ".htm")
      extracted = extractFromHtml(raw);
    else if (ext === ".css")
      extracted = extractFromCss(raw);
    else if (ext === ".js" || ext === ".ts")
      extracted = extractFromJsTs(raw, entry.name);
    else if (ext === ".pl" || ext === ".cgi")
      extracted = extractFromPerl(raw);
    else
      extracted = {
        prose: raw.split(/\n{2,}/)
          .map((s) => s.trim())
          .filter((s) => s.length >= 25 && s.includes(" ")),
        tags: []
      };

    if (extracted.prose.length === 0) continue;

    const allTags = [...new Set([...extractPathTags(relPath), ...extracted.tags])].slice(0, 12);
    const header = `Page: /${relPath.replace(/\\/g, "/")}${allTags.length ? ` | Topics: ${allTags.join(", ")}` : ""}`;

    for (const chunk of chunkProse(extracted.prose)) {
      records.push({ text: `${header}\n\n${chunk}` });
    }
  }

  await fs.writeFile(
    "./data/dataset.jsonl",
    records.map((r) => JSON.stringify(r)).join("\n"),
    "utf8");
  await fs.writeFile(
    "./data/preview.txt",
    records.map((r) => r.text).join("\n\n---\n\n"),
    "utf8");
  console.log(`Wrote ${records.length} chunks to dataset.jsonl and preview.txt`);
}

main();

