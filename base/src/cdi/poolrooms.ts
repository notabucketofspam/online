import { loadPoolsFromJsonl } from "./parse_jsonl.ts";
import { loadTopicsFromModule } from "./parse_johns.ts";
import { adj, noun } from "./banquet.ts"

const pool_topics: string[] = [];
const pool_paths: string[] = [];

function miniature(s: string) {
  return s.toLowerCase().trim();
}
function somefilter(arr: Set<string>): string[] {
  return [...arr].filter((t) => t.length > 2);
}

export async function init_poolrooms() {
  const __pool_topics = new Set<string>();
  const __pool_paths = new Set<string>();

  // load the corpus that we exported earlier
  try {
    const corpusPools = await loadPoolsFromJsonl("./keys/corpo.jsonl");
    const { prefixes, topics } = corpusPools;
    for (const p of prefixes)
      __pool_paths.add(miniature(p));
    for (const t of topics)
      __pool_topics.add(miniature(t));
  } catch (err) {
    console.error("CANNOT LOAD corpo.jsonl", err);
  }

  // load the items from the john generator
  try {
    const lickables = await loadTopicsFromModule(
      "/httpd/waluigi_servebeer/html/dist/page/john/lickable-items.js",
      "items",
      (r) => `${r[0] === "-" ? "" : r[0]} ${r[1]}`
    );
    for (const l of lickables)
      __pool_topics.add(miniature(l));

  } catch (err) {
    console.error("unable to find lickable-items", err);
  }

  // load the banquet words
  try {
    const banquet_nouns = adj.map(function (a, i) {
      return (a[i] && noun[i]) ? miniature(`${a} ${noun[i]}`) : noun[i] ? miniature(noun[i]) : "";
    });
    for (const n of banquet_nouns)
      __pool_topics.add(n);
  } catch (err) {
    // this shouldnt even happen tbh
  }
  const filtered_topics = somefilter(__pool_topics);
  const filtered_paths = somefilter(__pool_paths);

  pool_topics.push(...filtered_topics);
  pool_paths.push(...filtered_paths);
}

export {
  pool_topics,
  pool_paths,
};
