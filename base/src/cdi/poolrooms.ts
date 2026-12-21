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

// some of the junk that gemini came up with. it's okay i guess.
const PATH_PREFIXES = [
  "/html/page/reviews",
  "/html/page/legal",
  "/html/page/food-time",
  "/html/page/intel",
  "/html/page/meat-substrate",
  "/html/page/personality-exam",
  "/html/page/bargain-bin",
  "/html/page/newsletter",
  "/cgi-bin",
];

const TOPIC_POOLS = {
  lore: [
    "waluigi", "steak zone", "new coal", "copium", "banquet", "wolf jerkey",
    "cowtools", "bar stool committee", "lizard time", "cookizza", "goobo",
    "punch", "sloppo", "pumpkin soup", "backrooms",
  ],
  tech: [
    "xeon", "lga 2069", "14nm", "udp", "redis", "windows xp", "ffmpeg",
    "gtx 1080", "printer", "bios", "firmware", "ipv6", "hdmi", "ethernet",
    "captcha", "localstorage", "socket",
  ],
  mundane: [
    "lawsuit", "walmart", "tax audit", "parking lot", "microwave", "hoa",
    "plumbing", "drywall", "commute", "coupon", "rebate", "warranty",
    "breakfast", "dentist", "furniture", "insurance", "osha", "recall",
  ],
};

const BAD_PATH_RE = /\/(js|dist|src|scripts?|cgi-bin|soundboard|john)\b/i;

export async function init_poolrooms() {
  const __pool_topics = new Set<string>();
  const __pool_paths = new Set<string>();

  // load the corpus that we exported earlier
  try {
    const corpusPools = await loadPoolsFromJsonl("./keys/corpo.jsonl");
    const { prefixes, topics } = corpusPools;
    for (const p of prefixes) {
      const clean = miniature(p);
      if (!BAD_PATH_RE.test(clean))
        __pool_paths.add(clean);
    }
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

  // load some of the things in the top of this file that gemini came up with
  try {
    for (const p of PATH_PREFIXES)
      __pool_paths.add(miniature(p));
    const mixed_topics = [...TOPIC_POOLS.lore, ...TOPIC_POOLS.tech, ...TOPIC_POOLS.mundane];
    for (const t of mixed_topics)
      __pool_topics.add(miniature(t));
  } catch (err) {
    // this also shouldnt happen
  }

  // filter those pools
  const filtered_topics = somefilter(__pool_topics);
  const filtered_paths = somefilter(__pool_paths);

  // add them to the exported pools
  pool_topics.push(...filtered_topics);
  pool_paths.push(...filtered_paths);

  // console.log(`init_poolrooms: loaded ${pool_topics.length} topics and ${pool_paths.length} paths`);
}

export {
  pool_topics,
  pool_paths,
};
