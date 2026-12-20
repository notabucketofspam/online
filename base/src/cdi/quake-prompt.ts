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

const recentTopics: string[] = [];
const RECENT_LIMIT = 12;

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

function pickFresh(pool: string[]): string {
  const candidates = pool.filter((t) => !recentTopics.includes(t));
  const choice = pick(candidates.length > 0 ? candidates : pool);
  recentTopics.push(choice);
  if (recentTopics.length > RECENT_LIMIT) recentTopics.shift();
  return choice;
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function quakePrompt(): string {
  const prefix = pick(PATH_PREFIXES);

  // Pick 1 from each pool, plus a 30% chance of a 4th topic for extra chaos
  const topics = [
    pickFresh(TOPIC_POOLS.lore),
    pickFresh(TOPIC_POOLS.tech),
    pickFresh(TOPIC_POOLS.mundane),
  ];
  if (Math.random() < 0.3) {
    topics.push(pickFresh([...TOPIC_POOLS.lore, ...TOPIC_POOLS.tech, ...TOPIC_POOLS.mundane]));
  }

  // Shuffle topics so the first tag isn't always from the same pool
  for (let i = topics.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [topics[i], topics[j]] = [topics[j]!, topics[i]!];
  }

  const ext = prefix === "/cgi-bin" ? ".pl" : ".html";
  const slug = slugify(`${topics[0]}-${topics[2]}`);

  return `Page: ${prefix}/${slug}${ext} | Topics: ${topics.join(", ")}`;
}
