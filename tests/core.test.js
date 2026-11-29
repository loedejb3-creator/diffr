import { test } from "node:test";
import assert from "node:assert/strict";
import { splitLines, diffLines, toBlocks, wordDelta, MAX_LINES, DiffError } from "../src/core.js";

const types = (ops) => ops.map((o) => o.type).join(",");
const texts = (ops, type) => ops.filter((o) => o.type === type).map((o) => o.text);

test("splitLines normalizes CRLF and drops trailing newline", () => {
  assert.deepEqual(splitLines("a\nb\nc"), ["a", "b", "c"]);
  assert.deepEqual(splitLines("a\r\nb\r\nc\r\n"), ["a", "b", "c"]);
  assert.deepEqual(splitLines(""), []);
  assert.deepEqual(splitLines("\n"), [""]);  // a single blank line
});

test("splitLines rejects non-strings", () => {
  assert.throws(() => splitLines(42), DiffError);
});

test("identical texts: all equal ops", () => {
  const r = diffLines("a\nb", "a\nb");
  assert.equal(types(r.ops), "equal,equal");
  assert.equal(r.stats.added, 0);
  assert.equal(r.stats.removed, 0);
  assert.equal(r.stats.ratio, 1);
  assert.equal(r.degraded, false);
});

test("pure addition and pure removal", () => {
  const r1 = diffLines("a\nb", "a\nb\nc\nd");
  assert.deepEqual(texts(r1.ops, "equal"), ["a", "b"]);
  assert.deepEqual(texts(r1.ops, "add"), ["c", "d"]);

  const r2 = diffLines("a\nb\nc", "a");
  assert.deepEqual(texts(r2.ops, "del"), ["b", "c"]);
  assert.deepEqual(texts(r2.ops, "equal"), ["a"]);
});

test("classic edit in the middle keeps common prefix/suffix", () => {
  const r = diffLines("the quick\nbrown fox\njumps", "the quick\nred fox\njumps");
  assert.deepEqual(texts(r.ops, "equal"), ["the quick", "jumps"]);
  assert.deepEqual(texts(r.ops, "del"), ["brown fox"]);
  assert.deepEqual(texts(r.ops, "add"), ["red fox"]);
  assert.equal(r.stats.same, 2);
});

test("empty vs non-empty", () => {
  const r = diffLines("", "x\ny");
  assert.deepEqual(texts(r.ops, "add"), ["x", "y"]);
  assert.equal(r.stats.added, 2);
  const r2 = diffLines("x", "");
  assert.deepEqual(texts(r2.ops, "del"), ["x"]);
});

test("ops preserve original line numbers", () => {
  const r = diffLines("a\nb\nc", "a\nc\nb");
  const b = r.ops.find((o) => o.type === "equal" && o.text === "a");
  const c = r.ops.find((o) => o.type === "equal" && o.text === "c");
  assert.equal(b.aLine, 0);
  assert.equal(b.bLine, 0);
  assert.equal(c.aLine, 2);
  assert.equal(c.bLine, 1);
});

test("completely different texts produce add+del", () => {
  const r = diffLines("x\ny", "1\n2\n3");
  assert.deepEqual(texts(r.ops, "del"), ["x", "y"]);
  assert.deepEqual(texts(r.ops, "add"), ["1", "2", "3"]);
  assert.equal(r.stats.same, 0);
  assert.equal(r.stats.ratio, 0);
});

test("toBlocks pairs adjacent del+add into change blocks", () => {
  const r = diffLines("a\nX\nb", "a\nY\nb");
  const blocks = toBlocks(r.ops);
  const change = blocks.find((o) => o.type === "change");
  assert.ok(change, "has change block");
  assert.equal(change.delText, "X");
  assert.equal(change.addText, "Y");
  assert.equal(change.aLine, 1);
  assert.equal(change.bLine, 1);
});

test("toBlocks keeps unpaired dels and adds as-is", () => {
  const blocks = toBlocks([
    { type: "equal", text: "a", aLine: 0, bLine: 0 },
    { type: "del", text: "x", aLine: 1, bLine: null },
    { type: "add", text: "p", aLine: null, bLine: 1 },
    { type: "add", text: "q", aLine: null, bLine: 2 },
  ]);
  assert.equal(blocks.filter((b) => b.type === "change").length, 1);
  assert.deepEqual(blocks.filter((b) => b.type === "add").map((b) => b.text), ["q"]);
});

test("oversized input degrades instead of hanging", () => {
  const big = Array.from({ length: MAX_LINES + 1 }, (_, i) => "l" + i).join("\n");
  const r = diffLines(big, "only");
  assert.equal(r.degraded, true);
  assert.deepEqual(texts(r.ops, "del").length, MAX_LINES + 1);
  assert.deepEqual(texts(r.ops, "add"), ["only"]);
});

test("wordDelta trims common prefix/suffix", () => {
  const d = wordDelta("the quick brown fox", "the quick red fox");
  assert.equal(d.before.removed, "brown");
  assert.equal(d.after.added, "red");
  assert.equal(d.before.same, "the quick ");  // separator space kept as common prefix
  assert.equal(d.before.sameAfter, " fox");
});

test("wordDelta with no commonality", () => {
  const d = wordDelta("alpha", "beta");
  assert.equal(d.before.removed, "alpha");
  assert.equal(d.after.added, "beta");
  assert.equal(d.before.same, "");
  assert.equal(d.after.sameAfter, "");
});

test("wordDelta with identical words", () => {
  const d = wordDelta("same", "same");
  assert.equal(d.before.removed, "");
  assert.equal(d.after.added, "");
  assert.equal(d.before.same, "same");
});

test("similarity ratio rounds to 3 decimals", () => {
  const r = diffLines("a\nb\nc\nd", "a\nb\nc\ne"); // 3/4 same
  assert.equal(r.stats.ratio, 0.75);
});
