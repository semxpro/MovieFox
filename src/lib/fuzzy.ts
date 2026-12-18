/** Small typo-tolerant search helpers (no external API). */

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = new Array<number>(b.length + 1);
  const cur = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}

export type Searchable = {
  title: string;
  genres?: string[] | null;
  description?: string | null;
  year?: number | null;
  languages?: string[] | null;
};

/** Returns a positive score if the item matches the query (substring or fuzzy on words). 0 = no match. */
export function fuzzyScore(item: Searchable, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const title = item.title.toLowerCase();
  if (title === q) return 100;
  if (title.startsWith(q)) return 90;
  if (title.includes(q)) return 75;
  const hay = `${title} ${(item.genres ?? []).join(" ").toLowerCase()} ${(item.languages ?? []).join(" ").toLowerCase()} ${item.year ?? ""}`;
  if (hay.includes(q)) return 60;
  // word-level fuzzy match: allows small typos ("thiler" -> "thriller", "avengr" -> "avengers")
  const qWords = q.split(/\s+/).filter(Boolean);
  const words = `${title} ${(item.genres ?? []).join(" ").toLowerCase()}`.split(/\s+/).filter(Boolean);
  let total = 0;
  for (const qw of qWords) {
    let best = 0;
    for (const w of words) {
      const d = levenshtein(qw, w);
      const maxLen = Math.max(qw.length, w.length);
      const sim = 1 - d / maxLen;
      const threshold = qw.length <= 3 ? 0.99 : qw.length <= 5 ? 0.7 : 0.65;
      if (sim >= threshold) best = Math.max(best, sim);
      if (w.length > 3 && qw.length > 3 && (w.startsWith(qw) || qw.startsWith(w))) best = Math.max(best, 0.85);
    }
    total += best;
  }
  const avg = total / qWords.length;
  return avg >= 0.62 ? Math.round(avg * 55) : 0;
}

export type MoodId = "late-night-thriller" | "feel-good";

export const MOODS: { id: MoodId; label: string; description: string; genres: string[] }[] = [
  {
    id: "late-night-thriller",
    label: "Late-Night Thriller",
    description: "Dark, tense and mysterious films",
    genres: ["Thriller", "Mystery", "Crime", "Horror", "Suspense", "Film-Noir"],
  },
  {
    id: "feel-good",
    label: "Feel-Good",
    description: "Light, warm and cheerful picks",
    genres: ["Comedy", "Family", "Romance", "Animation", "Music", "Adventure"],
  },
];

export function moodGenres(id: string | null | undefined): string[] {
  return MOODS.find((m) => m.id === id)?.genres ?? [];
}
