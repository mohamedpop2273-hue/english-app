/** Compares what the learner said/typed with the target sentence, word by word. */

const CONTRACTIONS: Record<string, string> = {
  "i'm": "i am", "you're": "you are", "we're": "we are", "they're": "they are",
  "he's": "he is", "she's": "she is", "it's": "it is", "that's": "that is",
  "there's": "there is", "what's": "what is", "i've": "i have", "you've": "you have",
  "we've": "we have", "they've": "they have", "i'll": "i will", "you'll": "you will",
  "we'll": "we will", "they'll": "they will", "he'll": "he will", "she'll": "she will",
  "i'd": "i would", "you'd": "you would", "don't": "do not", "doesn't": "does not",
  "didn't": "did not", "can't": "can not", "cannot": "can not", "won't": "will not",
  "isn't": "is not", "aren't": "are not", "wasn't": "was not", "weren't": "were not",
  "haven't": "have not", "hasn't": "has not", "hadn't": "had not", "wouldn't": "would not",
  "shouldn't": "should not", "couldn't": "could not", "let's": "let us",
};

const NUMBERS: Record<string, string> = {
  zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7",
  eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12", thirteen: "13", fourteen: "14",
  fifteen: "15", sixteen: "16", seventeen: "17", eighteen: "18", nineteen: "19", twenty: "20",
  thirty: "30", forty: "40", fifty: "50", hundred: "100",
};

/** Lower-case words, contractions expanded, numbers as digits, punctuation removed. */
export function normWords(s: string): string[] {
  const out: string[] = [];
  for (const raw of s.toLowerCase().replace(/[’`]/g, "'").split(/\s+/)) {
    const w = raw.replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "");
    if (!w) continue;
    const expanded = CONTRACTIONS[w] ?? w;
    for (const part of expanded.split(" ")) {
      const clean = part.replace(/'/g, "");
      if (clean) out.push(NUMBERS[clean] ?? clean);
    }
  }
  return out;
}

/** Visible words of the target sentence (as written), each mapped to how many normalised tokens it makes. */
function displayWords(target: string) {
  return target.split(/\s+/).filter(Boolean).map((w) => ({ w, n: Math.max(1, normWords(w).length) }));
}

/**
 * Longest-common-subsequence alignment: which target tokens were said.
 * Returns per *visible* word: true = said correctly.
 */
export function matchWords(target: string, said: string): { words: { w: string; ok: boolean }[]; score: number } {
  const t = normWords(target);
  const s = normWords(said);
  const dp: number[][] = Array.from({ length: t.length + 1 }, () => new Array(s.length + 1).fill(0));
  for (let i = t.length - 1; i >= 0; i--)
    for (let j = s.length - 1; j >= 0; j--)
      dp[i][j] = t[i] === s[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const hit = new Array(t.length).fill(false);
  let i = 0, j = 0;
  while (i < t.length && j < s.length) {
    if (t[i] === s[j]) { hit[i] = true; i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  // Map token hits back to visible words (a word is OK only if all its tokens were matched)
  const words: { w: string; ok: boolean }[] = [];
  let k = 0;
  for (const d of displayWords(target)) {
    const slice = hit.slice(k, k + d.n);
    words.push({ w: d.w, ok: slice.length > 0 && slice.every(Boolean) });
    k += d.n;
  }
  // Penalise extra words a little so random babbling doesn't score 100
  const matched = hit.filter(Boolean).length;
  const extra = Math.max(0, s.length - matched);
  const score = t.length === 0 ? 0 : Math.max(0, Math.round(((matched - extra * 0.25) / t.length) * 100));
  return { words, score: Math.min(100, score) };
}
