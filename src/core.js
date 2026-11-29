// diffr core: line-level diffing via LCS dynamic programming.
//
// Sizes are capped because LCS is O(n*m) in time and memory; past the cap we
// degrade gracefully to a "everything removed, everything added" diff instead
// of hanging or allocating gigabytes. All output is plain data — the UI escapes.

export const MAX_LINES = 4000;

export class DiffError extends Error {}

/** Split text into lines, normalizing CRLF. Trailing newline does not create a phantom line. */
export function splitLines(text) {
  if (typeof text !== "string") throw new DiffError("input must be a string");
  const norm = text.replace(/\r\n?/g, "\n");
  if (norm === "") return [];
  const lines = norm.split("\n");
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

function isCommon(a, ai, b, bi) {
  return a[ai] === b[bi];
}

/**
 * LCS backtrack over the full table. Returns list of ops:
 * { type: "equal"|"del"|"add", text, aLine, bLine } (aLine/bLine 0-based, null when N/A)
 */
function lcsDiff(a, b) {
  const n = a.length, m = b.length;
  // dp[i][j] = LCS length of a[i..] vs b[j..]
  const dp = new Array(n + 1);
  for (let i = 0; i <= n; i++) dp[i] = new Uint32Array(m + 1);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = isCommon(a, i, b, j)
        ? dp[i + 1][j + 1] + 1
        : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (isCommon(a, i, b, j)) {
      ops.push({ type: "equal", text: a[i], aLine: i, bLine: j });
      i++; j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: "del", text: a[i], aLine: i, bLine: null });
      i++;
    } else {
      ops.push({ type: "add", text: b[j], aLine: null, bLine: j });
      j++;
    }
  }
  while (i < n) { ops.push({ type: "del", text: a[i], aLine: i, bLine: null }); i++; }
  while (j < m) { ops.push({ type: "add", text: b[j], aLine: null, bLine: j }); j++; }
  return ops;
}

/** Degenerate diff for oversized inputs: pure remove + pure add. */
function fallbackDiff(a, b) {
  return [
    ...a.map((text, aLine) => ({ type: "del", text, aLine, bLine: null })),
    ...b.map((text, bLine) => ({ type: "add", text, aLine: null, bLine })),
  ];
}

/**
 * Diff two texts line by line.
 * Returns { ops, stats: {added, removed, same, ratio}, degraded }.
 * ratio = similarity 0..1 (equal lines / max(len(a), len(b))).
 */
export function diffLines(aText, bText) {
  const a = splitLines(aText);
  const b = splitLines(bText);
  let ops, degraded = false;
  if (a.length > MAX_LINES || b.length > MAX_LINES) {
    ops = fallbackDiff(a, b);
    degraded = true;
  } else {
    ops = lcsDiff(a, b);
  }

  const stats = { added: 0, removed: 0, same: 0 };
  for (const op of ops) {
    if (op.type === "add") stats.added++;
    else if (op.type === "del") stats.removed++;
    else stats.same++;
  }
  const maxLen = Math.max(a.length, b.length, 1);
  stats.ratio = Math.round((stats.same / maxLen) * 1000) / 1000;
  return { ops, stats, degraded };
}

/**
 * Collapse adjacent del/add runs into change blocks, for friendlier rendering:
 * ops where consecutive del+add pairs become { type: "change", text, delText, addText, ... }.
 */
export function toBlocks(ops) {
  const blocks = [];
  let i = 0;
  while (i < ops.length) {
    const op = ops[i];
    if (op.type !== "del") { blocks.push(op); i++; continue; }
    // collect a del run
    let j = i;
    while (j < ops.length && ops[j].type === "del") j++;
    let k = j;
    while (k < ops.length && ops[k].type === "add") k++;
    const dels = ops.slice(i, j);
    const adds = ops.slice(j, k);
    const pairCount = Math.min(dels.length, adds.length);
    for (let p = 0; p < pairCount; p++) {
      blocks.push({ type: "change", delText: dels[p].text, addText: adds[p].text, aLine: dels[p].aLine, bLine: adds[p].bLine });
    }
    for (let p = pairCount; p < dels.length; p++) blocks.push(dels[p]);
    for (let p = pairCount; p < adds.length; p++) blocks.push(adds[p]);
    i = k;
  }
  return blocks;
}

/** Word-level highlight plan for a changed pair: common prefix/suffix trim. */
export function wordDelta(oldText, newText) {
  const split = (s) => (s === "" ? [] : s.split(/(\s+)/).filter((w) => w !== ""));
  const a = split(oldText), b = split(newText);
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  return {
    before: { same: a.slice(0, pre).join(""), removed: a.slice(pre, a.length - suf).join(""), sameAfter: a.slice(a.length - suf).join("") },
    after: { same: b.slice(0, pre).join(""), added: b.slice(pre, b.length - suf).join(""), sameAfter: b.slice(b.length - suf).join("") },
  };
}
