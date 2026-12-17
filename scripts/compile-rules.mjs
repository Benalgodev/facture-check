// Schematron officiel EN 16931 (prétraité) → JSON compact exécutable dans le navigateur.
import { readFileSync, writeFileSync } from "node:fs";
import { DOMParser } from "@xmldom/xmldom";
const doc = new DOMParser().parseFromString(readFileSync(process.argv[2], "utf8"), "text/xml");
const els = (p, n) => Array.from(p.childNodes).filter((c) => c.nodeType === 1 && (!n || c.localName === n));
const ws = (s) => s.replace(/\s+/g, " ").trim();
// Découpe une union XPath de premier niveau : a[x|y] | b → [a[x|y], b]
function union(x) {
  const out = [];
  let d = 0,
    q = "",
    cur = "";
  for (const c of x) {
    if (q) {
      if (c === q) q = "";
    } else if (c === "'" || c === '"') q = c;
    else if ("[(".includes(c)) d++;
    else if ("])".includes(c)) d--;
    else if (c === "|" && !d) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  return [...out, cur].map((s) => s.trim());
}
const root = doc.documentElement;
const ns = Object.fromEntries(els(root, "ns").map((n) => [n.getAttribute("prefix"), n.getAttribute("uri")]));
const lets = (p) => els(p, "let").map((l) => [l.getAttribute("name"), ws(l.getAttribute("value"))]);
const patterns = els(root, "pattern").map((p) => ({
  lets: lets(p),
  rules: els(p, "rule").map((r) => ({
    c: union(ws(r.getAttribute("context")))
      .map((s) => (s.startsWith("/") ? s : "//" + s))
      .join(" | "),
    lets: lets(r),
    a: els(r, "assert").map((a) => [
      a.getAttribute("id"),
      a.getAttribute("flag") === "warning" ? 1 : 0,
      ws(a.getAttribute("test")),
      ws(a.textContent).replace(/^\[[^\]]*\]\s*-?\s*/, ""),
    ]),
  })),
}));
const version = /Schematron version ([\d.]+)/.exec(readFileSync(process.argv[2], "utf8"))[1];
writeFileSync(process.argv[3], JSON.stringify({ version, ns, lets: lets(root), patterns }));
console.log(
  version,
  patterns.length,
  "patterns",
  patterns.flatMap((p) => p.rules).length,
  "rules",
  patterns.flatMap((p) => p.rules.flatMap((r) => r.a)).length,
  "asserts",
);
