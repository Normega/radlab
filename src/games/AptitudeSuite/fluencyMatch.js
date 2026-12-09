// Matches a typed category answer to a word on the category's list.
//
// In order: the answer exactly, then its singular ("mangoes" → mango,
// "cherries" → cherry, "shelves" → shelf), then a one-letter typo of either
// ("colour"/"color", "aligator"). Exact matches are tried across the whole
// list before any typo, so "rat" is rat, not a typo of "cat".

export function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

export function normalize(raw) {
  return raw.trim().toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');
}

// The answer itself, then the singular forms it could be a plural of.
function forms(guess) {
  const out = [guess];
  if (guess.endsWith('ies')) out.push(guess.slice(0, -3) + 'y');
  if (guess.endsWith('ves')) out.push(guess.slice(0, -3) + 'f', guess.slice(0, -3) + 'fe');
  if (guess.endsWith('es')) out.push(guess.slice(0, -2));
  if (guess.endsWith('s')) out.push(guess.slice(0, -1));
  return out;
}

// Returns the list word the answer counts as, or null.
export function matchCategoryWord(raw, words) {
  const guess = normalize(raw);
  if (!guess) return null;
  const candidates = forms(guess);
  for (const c of candidates) {
    if (words.includes(c)) return c;
  }
  // no typo allowance below three letters: "os" is not a typo of "ox"
  for (const c of candidates.filter(c => c.length >= 3)) {
    const hit = words.find(w => levenshtein(c, w) <= 1);
    if (hit) return hit;
  }
  return null;
}
