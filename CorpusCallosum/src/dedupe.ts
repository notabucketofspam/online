function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getShingles(norm: string, k = 3): Set<string> {
  const words = norm.split(" ");
  const out = new Set<string>();
  for (let i = 0; i <= words.length - k; i++) {
    out.add(words.slice(i, i + k).join(" "));
  }
  return out;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let intersection = 0;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  for (const item of smaller) {
    if (larger.has(item)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export class Deduplicator {
  private exactSeen = new Set<string>();
  private longShingles: Set<string>[] = [];
  public droppedExact = 0;
  public droppedNear = 0;

  constructor(
    private similarityThreshold = 0.8, // 0.8 = 80%+ overlapping 3-word phrases
    private minWordsForNear = 12       // only fuzzy-match blocks with 12+ words
  ) {}

  filter(blocks: string[]): string[] {
    const kept: string[] = [];

    for (const block of blocks) {
      const norm = normalize(block);
      if (!norm) continue;

      // 1. Exact (normalized) check
      if (this.exactSeen.has(norm)) {
        this.droppedExact++;
        continue;
      }

      // 2. Near-duplicate check for longer paragraphs
      const wordCount = norm.split(" ").length;
      if (wordCount >= this.minWordsForNear) {
        const shingles = getShingles(norm);
        let isNearDup = false;

        for (const existing of this.longShingles) {
          // Fast length-ratio bound before computing intersection
          const minSize = Math.min(shingles.size, existing.size);
          const maxSize = Math.max(shingles.size, existing.size);
          if (maxSize > 0 && minSize / maxSize < this.similarityThreshold) continue;

          if (jaccard(shingles, existing) >= this.similarityThreshold) {
            isNearDup = true;
            break;
          }
        }

        if (isNearDup) {
          this.droppedNear++;
          continue;
        }
        this.longShingles.push(shingles);
      }

      this.exactSeen.add(norm);
      kept.push(block);
    }

    return kept;
  }
}
