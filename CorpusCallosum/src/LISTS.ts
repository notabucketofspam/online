export const GENERIC_WORDS = new Set([
  "index", "main", "style", "styles", "app", "script", "scripts",
  "assets", "public", "static", "cgi", "bin", "src", "css", "js", "html",
  "page", "basic"
]);

export const JSDOC_TAG_RE =
  /(?:^|\s)@(?:param|arg|argument|returns?|type|typedef|prop|property|callback|throws|exception|deprecated|see|example|template|extends|implements|memberof|module|namespace|default|readonly|private|public|protected|override|satisfies|async|ts-ignore|ts-expect-error|ts-nocheck)\b[\s\S]*/i;

export const TEXT_EXTS = new Set([
  ".html",
  ".htm",
  // ".css",
  ".js",
  ".ts",
  ".pl",
  ".cgi",
  ".txt",
  ".md",
]);

export const INLINE_TAGS = new Set([
  "a", "abbr", "b", "cite", "code", "del", "em", "i", "ins",
  "kbd", "mark", "q", "s", "samp", "small", "span", "strong",
  "sub", "sup", "time", "u", "var",
]);

export const IGNORE_GLOBS = [
  "**/node_modules/**",
  "**/.git/**",
  "**/.vs/**",
  "**/assets/**",
  "**/dist/**",
  "**/distsc/**",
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
  "**/*.json",
  "**/preview.txt",
  "**/dataset.jsonl",
  "**/data/**",
  "**/keys/**",
  "**/notkeys/**",
  "**/transcripts/**",
  "**/parakeet_model/**",
  "**/.vscode/**",
  "**/opodes/**",
  "**/LICENSE.txt",
  "**/CMakeLists.txt",
  "**/zapper/src/all-in-one.ts",
  "**/bank*.txt",
  "**/junk/eprom/**",
  "**/junk/wiring/**",
  "**/*firmware/lib/**",
  "**/extern/**",
  "**/sitemap.txt",
  "**/party-og.js",
  "**/*.component.*",
  "**/time_notes.txt",
  "**/pumpkin-soup.md",
  "**/cgi-bin/fact.js",
  "**/win97/src/livekit.ts",
  "**/oldstuff/banquet.js",
  "**/oldstuff/banquet-low.js",
  "**/readme.md",
  "**/pseudo-cookies.txt",
  "**/analysis.txt",
  "**/page/john/**/*",
  "**/bargain-bin/linktargets.html",
  "**/oldstuff/banquet_freemium.js",
  "**/bargain-bin/linktargets.html",
  "**/not-cookies.txt",
  "**/bargain-bin/poverty.html",
];

export const DATA_DIR = "./data";
export const PRINT_OUTPUT = false;
