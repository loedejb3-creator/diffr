import { diffLines, toBlocks, wordDelta } from "./core.js";

const $left = document.getElementById("left");
const $right = document.getElementById("right");
const $diff = document.getElementById("diff");
const $stats = document.getElementById("stats");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function wordPair(delText, addText) {
  const d = wordDelta(delText, addText);
  const before = esc(d.before.same) +
    (d.before.removed ? "<del>" + esc(d.before.removed) + "</del>" : "") +
    esc(d.before.sameAfter);
  const after = esc(d.after.same) +
    (d.after.added ? "<ins>" + esc(d.after.added) + "</ins>" : "") +
    esc(d.after.sameAfter);
  return { before, after };
}

function update() {
  const r = diffLines($left.value, $right.value);
  const s = r.stats;
  $stats.textContent =
    "+" + s.added + " −" + s.removed + " · " + s.same + " unchanged · " +
    Math.round(s.ratio * 100) + "% similar" + (r.degraded ? " · degraded (input too large for LCS)" : "");

  if (!r.ops.length) {
    $diff.innerHTML = '<div class="empty">Both sides are empty.</div>';
    return;
  }

  const rows = toBlocks(r.ops).map((op) => {
    switch (op.type) {
      case "equal":
        return '<tr class="eq"><td class="ln">' + (op.aLine + 1) + '</td><td class="ln">' + (op.bLine + 1) +
          '</td><td class="cell">' + esc(op.text) + "</td><td></td></tr>";
      case "del":
        return '<tr class="rm"><td class="ln">' + (op.aLine + 1) + '</td><td class="ln"></td>' +
          '<td class="cell">− ' + esc(op.text) + "</td><td></td></tr>";
      case "add":
        return '<tr class="ad"><td class="ln"></td><td class="ln">' + (op.bLine + 1) +
          '</td><td class="cell"></td><td class="cell">+ ' + esc(op.text) + "</td></tr>";
      case "change": {
        const w = wordPair(op.delText, op.addText);
        return '<tr class="ch"><td class="ln">' + (op.aLine + 1) + '</td><td class="ln">' + (op.bLine + 1) +
          '</td><td class="cell">− ' + w.before + '</td><td class="cell">+ ' + w.after + "</td></tr>";
      }
      default:
        return "";
    }
  });

  $diff.innerHTML = "<table>" + rows.join("") + "</table>";
}

const SAMPLE_L = `# config
port = 8080
host = localhost
debug = false
workers = 4`;

const SAMPLE_R = `# config
port = 9090
host = localhost
workers = 8
log_level = info`;

$left.value = SAMPLE_L;
$right.value = SAMPLE_R;
$left.addEventListener("input", update);
$right.addEventListener("input", update);
update();
