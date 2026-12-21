const API_URL = "/api/cdi/quake";
const PAGE_SIZE = 10;

let offset = 0;
let isLoading = false;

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

  const body = document.createElement("div");
  body.className = "post-body";
  // Split on blank lines so paragraphs render cleanly without innerHTML
  for (const para of post.text.split(/\n{2,}/)) {
    const p = document.createElement("p");
    p.textContent = para;
    body.appendChild(p);
  }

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
    const res = await fetch(`${API_URL}?offset=${offset}&limit=${PAGE_SIZE}`, {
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

    const frag = document.createDocumentFragment();
    for (const post of data.posts) {
      frag.appendChild(renderPost(post));
    }
    feedEl.appendChild(frag);
    offset = data.nextOffset;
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
