const API_URL = "/api/cdi/quake";
const PAGE_SIZE = 10;

let oldestId = null;
let newestId = null;
let exhaustedHistory = false;
let isLoading = false;

const seenIds = new Set();

const dateTimeIntl = new Intl.DateTimeFormat("en-US", {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  hour12: true,
  hour: 'numeric',
  minute: 'numeric',
  calendar: 'gregory',
});

/**
 * @typedef QuakePost
 * @prop {string} id
 * @prop {string} promptHeader
 * @prop {string} text
 * @prop {number} createdAt
 */

/**
 * @param {QuakePost} post
 * @returns {HTMLArticleElement}
 */
function renderPost(post) {
  const article = document.createElement("article");
  article.className = "post-card";

  // Parse "Page: /foo/bar.html | Topics: a, b" for a clean header
  const header = document.createElement("header");
  header.className = "post-meta";
  const [pagename, topics] = post.promptHeader.split("|");
  const page_path = document.createElement("h3");
  page_path.textContent = pagename;
  const page_topics = document.createElement("h4");
  page_topics.textContent = topics;
  header.appendChild(page_path);
  header.appendChild(page_topics);
  const timestamp = document.createElement("time");
  timestamp.textContent = `${dateTimeIntl.format(new Date(post.createdAt))}`;
  timestamp.dateTime = post.createdAt;
  header.appendChild(timestamp);

  const body = renderPostBody(post.text);

  article.append(header, body);
  return article;
}

async function loadNextBatch() {
  const feedEl = document.getElementById("quake-feed");
  const sentinelEl = document.getElementById("quake-sentinel");
  if (!feedEl || !sentinelEl || !observer || isLoading)
    return;

  isLoading = true;
  sentinelEl.textContent = "Loading...";

  try {
    const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
    if (exhaustedHistory && newestId) {
      params.set("after", newestId);
    } else if (oldestId) {
      params.set("before", oldestId);
    }

    const res = await fetch(`${API_URL}?${params.toString()}`, {
      method: "GET",
      cache: "no-store",
    });
    const data = await res.json();

    // Cold start: backend is generating the first post, retry shortly
    if (res.status === 202) {
      sentinelEl.textContent = "Warming up the EVGA GTX 1080...";
      setTimeout(() => {
        isLoading = false;
        loadNextBatch();
      }, data.retryAfterMs ?? 3000);
      return;
    }

    if (!res.ok)
      throw new Error(`HTTP ${res.status}`);

    let added = 0;
    const frag = document.createDocumentFragment();
    for (const post of data.posts) {
      if (seenIds.has(post.id)) continue;
      seenIds.add(post.id);
      frag.appendChild(renderPost(post));
      added++;
    }
    feedEl.appendChild(frag);

    if (data.posts.length > 0) {
      if (exhaustedHistory) {
        // In `after` mode, posts are reversed so the last one is the newest
        newestId = data.posts.at(-1).id;
      } else {
        // In initial / `before` mode, index 0 is newest and last is oldest
        if (!newestId) newestId = data.posts[0].id;
        oldestId = data.posts.at(-1).id;
      }
    }
    if (!data.hasMoreOlder) {
      exhaustedHistory = true;
    }

    isLoading = false;

    // Re-arm observer: if the screen is tall and the sentinel is still
    // visible after appending, this immediately triggers another batch
    observer.unobserve(sentinelEl);
    observer.observe(sentinelEl);
  } catch (err) {
    console.error("Feed fetch failed:", err);
    sentinelEl.textContent = "Failed to load. Scroll or click to retry.";
    isLoading = false;
  }
}

function expandInlineList(line) {
  const startMatch = line.match(/^\s*(\d+)\.\s+/);
  if (!startMatch) return [line];

  let nextNum = Number(startMatch[1]) + 1;
  if (!new RegExp(`\\s+${nextNum}\\.\\s+`).test(line)) return [line];

  const items = [];
  let rest = line;
  while (true) {
    const idx = rest.search(new RegExp(`\\s+(?=${nextNum}\\.\\s+)`));
    if (idx === -1) {
      items.push(rest.trim());
      break;
    }
    items.push(rest.slice(0, idx).trim());
    rest = rest.slice(idx).trim();
    nextNum++;
  }
  return items;
}
function renderPostBody(text) {
  const body = document.createElement("div");
  body.className = "post-body";

  const lines = text.split(/\r?\n/).flatMap(expandInlineList);

  let currentList = null; // active <ol> or <ul>
  let currentPara = null; // active <p>

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      // Blank line ends a paragraph, but keeps a list open (handles "1. ...\n\n2. ...")
      currentPara = null;
      continue;
    }

    const olMatch = line.match(/^(\d+)[.)]\s+(.*)$/);
    const ulMatch = line.match(/^[-*•]\s+(.*)$/);

    if (olMatch) {
      currentPara = null;
      if (currentList?.tagName !== "OL") {
        currentList = document.createElement("ol");
        const start = Number(olMatch[1]);
        if (start !== 1) currentList.start = start;
        body.appendChild(currentList);
      }
      const li = document.createElement("li");
      li.textContent = olMatch[2];
      currentList.appendChild(li);
    } else if (ulMatch) {
      currentPara = null;
      if (currentList?.tagName !== "UL") {
        currentList = document.createElement("ul");
        body.appendChild(currentList);
      }
      const li = document.createElement("li");
      li.textContent = ulMatch[1];
      currentList.appendChild(li);
    } else {
      currentList = null;
      if (!currentPara) {
        currentPara = document.createElement("p");
        currentPara.textContent = line;
        body.appendChild(currentPara);
      } else {
        // Preserve single line breaks inside regular paragraphs
        currentPara.append(document.createElement("br"), line);
      }
    }
  }

  return body;
}

const observer = new IntersectionObserver(
  function (entries) {
    if (entries[0]?.isIntersecting) {
      loadNextBatch();
    }
  },
  {
    rootMargin: "0px 0px 400px 0px",
  }
);

function init_feed() {
  const sentinelEl = document.getElementById("quake-sentinel");
  const feedEl = document.getElementById("quake-feed");
  if (!sentinelEl || !feedEl)
    return;

  // Clicking the sentinel acts as a manual fallback if a fetch errors out
  sentinelEl.addEventListener("click", loadNextBatch);

  // Kicks off the initial load automatically since #sentinel starts in view
  observer.observe(sentinelEl);
}
function deinit_feed() {
  observer.disconnect();
  seenIds.clear();
  offset = 0;
  isLoading = false;
}
document.addEventListener('spam', function (ev) {
  const HERE_URL = '/online/quake';
  if (window.location.pathname.includes(HERE_URL) || ev?.detail?.url?.includes(HERE_URL)) {
    init_feed();
  } else {
    deinit_feed();
  }
});
init_feed();
