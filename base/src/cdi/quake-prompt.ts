import { pool_paths, pool_topics } from "./poolrooms.ts";
import { rember, gamble } from "../util_dump.ts";

const recentTopics: string[] = [];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

function pickFresh(pool: string[]): string {
  const candidates = pool.filter((t) => !recentTopics.includes(t));
  const choice = rember(candidates.length > 0 ? candidates : pool);
  recentTopics.push(choice);
  const RECENT_LIMIT = (pool_paths.length + pool_topics.length) / 10;
  if (recentTopics.length > RECENT_LIMIT)
    recentTopics.shift();
  return choice;
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function quakePrompt(): string {
  let prefix = rember(pool_paths);
  if (gamble(1)) {
    prefix = `/html/page/${slugify(pickFresh(pool_topics))}`;
  }

  // Pick five (5) topics
  const topics = [
    pickFresh(pool_topics),
    pickFresh(pool_topics),
    pickFresh(pool_topics),
    pickFresh(pool_topics),
    pickFresh(pool_topics),
  ];

  const ext = prefix === "/cgi-bin" ? ".pl" : ".html";
  const slug = slugify(`${pickFresh(pool_topics)}`);

  return `Page: ${prefix}/${slug}${ext} | Topics: ${topics.join(", ")}`;
}
