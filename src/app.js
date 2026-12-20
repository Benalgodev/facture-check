import "@fontsource-variable/archivo/wdth.css";
import "@fontsource/dm-mono/400.css";
import "@fontsource/dm-mono/500.css";
import { validate } from "./engine";
import { diagnose } from "./repair";
import { ErreurPdf, extraireXml, profil } from "./facturx";
import rules from "./rules-ubl.json";
import { SAMPLES } from "./samples";
import "./style.css";
import { one, read, txt } from "./ubl";

const $ = (i) => document.getElementById(i),
  still = matchMedia("(prefers-reduced-motion:reduce)").matches;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const wait = (ms) => new Promise((r) => setTimeout(r, still ? 0 : ms));
const money = (v) =>
  /^-?\d+(\.\d+)?$/.test(v)
    ? v.replace(
        /^(-?\d+)(\.\d+)?$/,
        (_, a, b) => a.replace(/\B(?=(\d{3})+$)/g, "\u202f") + (b ?? "").replace(".", ","),
      )
    : v;
const day = (v) => (/^\d{4}-\d\d-\d\d$/.test(v) ? v.split("-").reverse().join("/") : v);
const UNIT = { H87: "pièce", C62: "unité", HUR: "heure", DAY: "jour", KGM: "kg", MTR: "m", MTK: "m²" };
let doc,
  origin = "",
  head = "",
  result,
  causes = [],
  done = [],
  run = 0,
  active = null,
  name = "facture.xml",
  busy = false;

/* ---- Feuille 1 : la facture. k(clé, terme BT, valeur, affichage) marque un champ relié aux données. ---- */
function paper() {
  const f = read(doc),
    k = (key, bt, v, show = v) =>
      `<span data-k="${key}" data-bt="${bt}" data-v="${esc(v)}">${v ? esc(show) : "manquant"}</span>`;
  const e = (key, bt, v) => k(key, bt, v, money(v)),
    who = (p) => `${esc(p.street)}<br>${esc(p.city)}`;
  const rows = f.lines
    .slice(0, 8)
    .map(
      (
        l,
        i,
      ) => `<tr><td>${k("name" + i, "BT-153", l.name)}</td><td class="n">${k("qty" + i, "BT-129", l.qty, money(l.qty))}</td>
    <td>${k("unit" + i, "BT-130", l.unit, UNIT[l.unit] ?? l.unit)}</td><td class="n">${e("price" + i, "BT-146", l.price)}</td><td class="n">${k("rate" + i, "BT-152", l.rate, `${l.cat === "S" ? "" : l.cat + " "}${money(l.rate)} %`)}</td><td class="n">${e("net" + i, "BT-131", l.net)}</td></tr>`,
    )
    .join("");
  const less = f.acs
    .map(
      (a, i) =>
        `<dt>${esc(a.reason || (a.charge ? "Frais" : "Remise"))}</dt><dd>${a.charge ? "" : "−\u202f"}${e("ac" + i, a.charge ? "BT-99" : "BT-92", a.amount)}</dd>`,
    )
    .join("");
  const why = f.subs
    .filter((s) => !["S", "Z"].includes(s.cat))
    .map((s, i) => `TVA ${esc(s.cat)} : ${k("why" + i, "BT-120", s.why)}`)
    .join("<br>");
  $("papier").innerHTML =
    `<span class="nom">Facture</span><div class="h"><div><strong>${k("seller", "BT-27", f.seller.name)}</strong>${who(f.seller)}<br>${k("scountry", "BT-40", f.seller.country)}<br>TVA ${k("svat", "BT-31", f.seller.vat)}</div>
    <div class="r"><div class="t">${f.credit ? "Avoir" : "Facture"}</div>${k("number", "BT-1", f.number)}<br>du ${k("issue", "BT-2", f.issue, day(f.issue))}</div></div>
    <div class="client"><strong>${k("buyer", "BT-44", f.buyer.name)}</strong>${who(f.buyer)}<br>Pays : ${k("country", "BT-55", f.buyer.country)}</div>
    <table><colgroup><col style="width:31%"><col style="width:10%"><col style="width:13%"><col style="width:15%"><col style="width:14%"><col style="width:17%"></colgroup><thead><tr><th>Désignation</th><th class="n">Qté</th><th>Unité</th><th class="n">Prix</th><th class="n">TVA</th><th class="n">Total HT</th></tr></thead><tbody>${rows}</tbody></table>
    ${f.lines.length > 8 ? `<p>et ${f.lines.length - 8} autres lignes</p>` : ""}
    <div class="bas"><table><thead><tr><th>Taux</th><th class="n">Base</th><th class="n">TVA</th></tr></thead><tbody>${f.subs
      .slice(0, 5)
      .map(
        (s, i) =>
          `<tr><td>${esc(s.cat === "S" ? "" : s.cat + " ")}${esc(money(s.rate))} %</td><td class="n">${e("sub" + i, "BT-116", s.base)}</td><td class="n">${e("vat" + i, "BT-117", s.tax)}</td></tr>`,
      )
      .join("")}</tbody></table>
    <dl><dt>Total lignes</dt><dd>${e("sum", "BT-106", txt(f.sum, "LineExtensionAmount"))}</dd>${less}<dt>Total HT</dt><dd>${e("ht", "BT-109", txt(f.sum, "TaxExclusiveAmount"))}</dd><dt>TVA</dt><dd>${e("tax", "BT-110", txt(f.taxTotal, "TaxAmount"))}</dd><dt>Total TTC</dt><dd>${e("ttc", "BT-112", txt(f.sum, "TaxInclusiveAmount"))}</dd>
    <dt class="net">Net à payer</dt><dd class="net">${e("payable", "BT-115", txt(f.sum, "PayableAmount"))}</dd></dl></div>
    <div class="pied">${why ? why + "<br>" : ""}${f.due ? `À régler avant le ${k("due", "BT-9", f.due, day(f.due))}. ` : ""}${esc(f.terms)}</div><div id="faisceau"></div><div id="tampon"></div>`;
  // Clé → nœuds XML, pour rattacher une règle violée au champ affiché
  const map = new Map();
  const at = (key, ...els) => map.set(key, els.filter(Boolean));
  f.lines.forEach((l, i) => {
    at("unit" + i, l.q);
    at("rate" + i, l.tax);
    at("name" + i, l.el);
    at("net" + i, one(l.el, "LineExtensionAmount"));
  });
  f.subs.forEach((s, i) => {
    const c = one(s.el, "TaxCategory");
    at("sub" + i, c, s.el);
    at("vat" + i, s.el, one(s.el, "TaxAmount"));
  });
  f.subs
    .filter((s) => !["S", "Z"].includes(s.cat))
    .forEach((s, i) => at("why" + i, one(s.el, "TaxCategory")));
  at("payable", one(f.sum, "PayableAmount"));
  at("ttc", one(f.sum, "TaxInclusiveAmount"));
  at("country", f.buyer.addr);
  at("scountry", f.seller.addr);
  return map;
}
const field = (key) => $("papier").querySelector(`[data-k="${key}"]`);
const values = () =>
  new Map([...$("papier").querySelectorAll("[data-k]")].map((e) => [e.dataset.k, e.dataset.v]));
const spot = (el) => {
  let x = 0,
    y = 0,
    n = el;
  while (n && n !== $("papier")) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
};

// Champs touchés par une cause : d'abord ceux dont le nœud est visé, sinon tous ceux de la famille.
function fieldsOf(c, map) {
  const keys = [...map.keys()],
    out = [];
  for (const prefix of c.at) {
    const fam = keys.filter((k) => k.replace(/\d+$/, "") === prefix);
    const hit = fam.filter((k) => c.hits.some((h) => map.get(k).includes(h.node)));
    out.push(...(hit.length ? hit : fam.length === 1 ? fam : []));
  }
  if (!c.at.length)
    for (const k of keys)
      if (c.hits.some((h) => map.get(k).some((n) => n === h.node))) {
        out.push(k);
        break;
      }
  return [...new Set(out)].filter(field);
}

/* ---- Feuille 3 : une case par règle ---- */
const IDS = [...new Set(rules.patterns.flatMap((p) => p.rules.flatMap((r) => r.a.map((a) => a[0]))))];
const ORDER = (() => {
    const u = IDS.filter((i) => /^UBL/.test(i)),
      h = 243;
    return [...u.slice(0, h), ...IDS.filter((i) => !/^UBL/.test(i)), ...u.slice(h)];
  })(),
  COLS = 27;
$("mur").innerHTML = ORDER.map((i) => `<s title="${i}"></s>`).join("");
const cell = (id) => $("mur").children[ORDER.indexOf(id)];
function wall() {
  const bad = new Set(result.failures.filter((f) => !f.warning).map((f) => f.id));
  ORDER.forEach((id, i) => {
    $("mur").children[i].className = bad.has(id) ? "ko" : result.fired.has(id) ? "ok" : "";
  });
}

/* ---- Scène 3D ---- */
const GAP = 340;
let open = 0,
  aim = 1,
  tx = 0,
  ty = 0,
  threads = [],
  grow = 1,
  raf = 0;
function place() {
  const s = $("scene").getBoundingClientRect(),
    o = open,
    w = 575 + 345 * o,
    k = Math.min((s.width - 24) / w, (s.height - 100) / (820 + 150 * o));
  const g = GAP * o;
  $("pile").style.transform = `scale(${k}) rotateX(${(5 + ty) * o}deg) rotateY(${(-55 + tx) * o}deg)`;
  $("papier").style.transform = `translateZ(${g}px)`;
  $("donnees").style.transform = "translateZ(0)";
  $("regles").style.transform = `translateZ(${-g}px)`;
  document.querySelectorAll(".nom").forEach((n) => (n.style.opacity = o > 0.5 ? 1 : 0));
  threads.forEach((t) => {
    const seg = (el, a, b, f) => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        L = Math.hypot(...d) || 1;
      el.style.width = L * f + "px";
      el.style.opacity = g > 4 && f > 0 ? (active && active !== t.c.key ? 0.18 : 1) : 0;
      el.style.transform = `translate3d(${a[0]}px,${a[1]}px,${a[2]}px) rotateY(${Math.atan2(-d[2], d[0])}rad) rotateZ(${Math.asin(d[1] / L)}rad)`;
    };
    const f = Math.max(0, Math.min(1, (grow * (threads.length + 1)) / 2 - t.i / 2));
    seg(t.a, [t.x, t.y, g], [t.x, t.y, 0], Math.min(1, f * 2));
    seg(t.b, [t.x, t.y, 0], [t.rx, t.ry, -g], Math.max(0, f * 2 - 1));
  });
}
function tick() {
  raf = 0;
  const d = aim - open;
  open = Math.abs(d) < 0.002 ? aim : open + d * 0.11;
  if (still) open = aim;
  if (grow < 1) grow = Math.min(1, grow + 0.016);
  place();
  if (open !== aim || grow < 1) kick();
}
const kick = () => {
  raf ||= requestAnimationFrame(tick);
};
const ro = new ResizeObserver(place);
ro.observe($("scene"));
$("ecart").oninput = (e) => {
  aim = e.target.value / 100;
  kick();
};
$("scene").onpointermove = (e) => {
  if (still || e.pointerType === "touch") return;
  const r = $("scene").getBoundingClientRect();
  tx = ((e.clientX - r.left) / r.width - 0.5) * 12;
  ty = -((e.clientY - r.top) / r.height - 0.5) * 8;
  kick();
};
$("scene").onpointerleave = () => {
  tx = ty = 0;
  kick();
};

/* ---- Synchronise les trois feuilles avec l'état ---- */
function sync({ marks = true } = {}) {
  const map = paper(),
    red = new Set();
  threads = [];
  $("fils").textContent = "";
  if (marks)
    causes.forEach((c) =>
      fieldsOf(c, map).forEach((k) => {
        red.add(k);
        const p = spot(field(k)),
          m = cell(c.rules[0]);
        const t = {
          c,
          i: threads.length,
          x: p.x + p.w / 2,
          y: p.y + p.h / 2,
          rx: 26 + m.offsetLeft + m.offsetWidth / 2,
          ry: 26 + m.offsetTop + m.offsetHeight / 2,
          a: document.createElement("div"),
          b: document.createElement("div"),
        };
        t.a.className = t.b.className = "fil";
        $("fils").append(t.a, t.b);
        threads.push(t);
      }),
    );
  $("puces").innerHTML = [...$("papier").querySelectorAll("[data-k]")]
    .map((e) => {
      const p = spot(e),
        right = p.x > 300;
      return `<span class="d${red.has(e.dataset.k) ? " faux" : ""}" data-d="${e.dataset.k}" style="top:${p.y}px;${right ? `right:${560 - p.x - p.w}px` : `left:${p.x}px`}" title="${esc(e.dataset.v)}"><i>${right || /^(unit|sub|vat|qty)/.test(e.dataset.k) ? "" : e.dataset.bt}</i>${esc(e.dataset.v || "∅")}</span>`;
    })
    .join("");
  red.forEach((k) => field(k).classList.add("faux"));
  light();
  place();
}
function light() {
  $("papier")
    .querySelectorAll(".vu")
    .forEach((e) => e.classList.remove("vu"));
  $("liste")
    .querySelectorAll("li")
    .forEach((l) => l.classList.toggle("actif", l.dataset.c === active));
  if (active)
    threads
      .filter((t) => t.c.key === active)
      .forEach((t) => {
        const el = [...$("papier").querySelectorAll(".faux")].find((e) => {
          const p = spot(e);
          return Math.abs(p.x + p.w / 2 - t.x) < 1 && Math.abs(p.y + p.h / 2 - t.y) < 1;
        });
        el?.classList.add("vu");
      });
}

function check() {
  const t = performance.now();
  result = validate(doc, rules);
  $("ms").textContent = Math.max(1, Math.round(performance.now() - t)) + " ms";
  causes = diagnose(doc, result.failures);
}

/* ---- Panneau ---- */
const nice = (v) => (/\.\d/.test(v) ? money(v) : v);
const pairs = (c) =>
  c.diff?.length
    ? c.diff
        .slice(0, 3)
        .map(
          ([a, b]) =>
            `<div class="av"><del>${esc(a ? nice(a) : "absent")}</del><ins>${esc(b ? nice(b) : "supprimé")}</ins></div>`,
        )
        .join("")
    : "";
function panel() {
  const auto = causes.filter((c) => c.auto).length,
    n = causes.length,
    stuck = causes.filter((c) => !c.auto && !c.ask).length;
  $("titre").textContent = n ? "Cette facture serait rejetée" : "Prête à partir";
  $("sous").textContent = n
    ? `${n} problème${n > 1 ? "s" : ""}. ${auto ? `${auto} se répare${auto > 1 ? "nt" : ""} tout seul${auto > 1 ? "s" : ""}.` : stuck === n ? "À corriger dans le logiciel d'origine." : "Il manque ta réponse."}`
    : done.length
      ? "Toutes les règles européennes applicables sont respectées."
      : "Aucune erreur : les règles européennes applicables sont respectées.";
  const li = (
    c,
    ok,
  ) => `<li data-c="${esc(c.key)}" class="${ok ? "fait" : ""}"><button type="button"><h3>${esc(c.title)}<span>${ok ? "Réparé" : c.auto ? "Réparable" : c.ask ? "À toi de dire" : "Bloquant"}</span></h3>
    ${ok ? pairs(c) : `<p${c.official ? ' lang="en"' : ""}>${esc(c.why)}</p><p><code>${c.rules.slice(0, 4).map(esc).join(" ")}</code></p>`}</button>${ok || c.auto || !c.ask ? "" : ask(c)}</li>`;
  $("liste").innerHTML =
    causes
      .filter((c) => !c.auto && c.ask && !auto)
      .map((c) => li(c))
      .join("") +
    causes
      .filter((c) => c.auto || auto || !c.ask)
      .map((c) => li(c))
      .join("") +
    done.map((c) => li(c, 1)).join("");
  $("reparer").hidden = !auto;
  $("reparer").disabled = busy;
  $("reparer").textContent = auto > 1 ? `Réparer les ${auto}` : "Réparer";
  $("origine").hidden = !done.length;
  $("origine").disabled = busy;
  $("save").hidden = $("copie").hidden = !done.length || !!n;
  light();
}
const ask = (c) =>
  c.ask.type === "choice"
    ? `<div class="rep">${c.ask.options.map(([v, l]) => `<button class="btn" type="button" data-v="${v}">${l}</button>`).join("")}</div>`
    : `<form class="rep"><label for="q-${c.key}">${c.ask.label}</label><input id="q-${c.key}" required placeholder="${c.ask.hint ?? ""}"><button class="btn">Valider</button></form>`;
$("liste").onclick = (e) => {
  const li = e.target.closest("li");
  if (!li || busy) return;
  const v = e.target.closest("[data-v]"),
    c = causes.find((x) => x.key === li.dataset.c);
  if (v && c) return repair([c], v.dataset.v);
  if (e.target.closest("li>button") && c) {
    active = active === c.key ? null : c.key;
    if (active && aim < 0.4) {
      aim = 1;
      $("ecart").value = 100;
    }
    light();
    kick();
  }
};
$("liste").onsubmit = (e) => {
  e.preventDefault();
  const c = causes.find((x) => x.key === e.target.closest("li").dataset.c),
    v = e.target.querySelector("input").value.trim();
  if (v && c && !busy) repair([c], v);
};

/* ---- Réparation, cause par cause, sous les yeux ---- */
function roll(el, from, to) {
  const a = Number(from),
    b = Number(to);
  if (still || !isFinite(a) || !isFinite(b) || from === "" || a === b) return;
  const t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / 650),
      q = 1 - (1 - p) ** 3;
    el.textContent = p < 1 ? money((a + (b - a) * q).toFixed(2)) : money(to);
    if (p < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
async function repair(list, answer) {
  const me = ++run;
  busy = true;
  active = null;
  panel();
  for (const c of list) {
    if (me !== run) return;
    active = c.key;
    light();
    kick();
    $("liste").querySelector(".actif")?.scrollIntoView({ block: "nearest" });
    await wait(420);
    if (me !== run) return;
    const before = values();
    c.fix(doc, c.auto && answer === undefined ? undefined : answer);
    check();
    active = null;
    sync();
    const after = values();
    const changed = [...after].filter(([k, v]) => before.get(k) !== v),
      seen = new Set();
    c.diff = changed
      .map(([k, v]) => [before.get(k) ?? "", v])
      .filter((p) => !seen.has(p + "") && seen.add(p + ""));
    changed.forEach(([k, v]) => {
      const el = field(k);
      if (!el.classList.contains("faux")) el.classList.add("neuf");
      if (/\./.test(v)) roll(el, before.get(k) ?? "", v);
    });
    done = done.filter((d) => d.key !== c.key);
    done.unshift(c);
    wall();
    panel();
    diff();
    await wait(780);
  }
  if (me !== run) return;
  busy = false;
  panel();
  if (!causes.length) stamp(true);
}
function stamp(ok) {
  const t = $("tampon");
  t.textContent = ok ? "Conforme" : "Rejetée";
  t.style.color = ok ? "var(--encre)" : "var(--rouge)";
  t.classList.add("oui");
  if (ok) {
    aim = 0.0;
    $("ecart").value = 0;
    kick();
  }
}
$("reparer").onclick = () => repair(causes.filter((c) => c.auto));

/* ---- Différences ligne à ligne ---- */
const out = () => head + new XMLSerializer().serializeToString(doc.documentElement) + "\n";
let base = "";
function diff() {
  const a = base.split("\n"),
    b = out().split("\n"),
    n = a.length,
    m = b.length;
  if (n * m > 4e6) {
    $("dsous").textContent = "Fichier trop long pour afficher les différences ici.";
    $("lignes").hidden = true;
    return;
  }
  const T = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      T[i][j] = a[i] === b[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  const L = [];
  let i = 0,
    j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      L.push(["", a[i]]);
      i++;
      j++;
    } else if (j >= m || (i < n && T[i + 1][j] >= T[i][j + 1])) L.push(["m", a[i++]]);
    else L.push(["p", b[j++]]);
  }
  const keep = L.map((_, x) => L.slice(Math.max(0, x - 1), x + 2).some((l) => l[0])),
    plus = L.filter((l) => l[0] === "p").length,
    less = L.filter((l) => l[0] === "m").length;
  let hole = false,
    h = "";
  L.forEach(([k, s], x) => {
    if (!keep[x]) {
      if (!hole && h) h += `<div class="c">…</div>`;
      hole = true;
      return;
    }
    hole = false;
    h += `<div class="${k || "c"}">${k === "m" ? "−" : k === "p" ? "+" : " "} ${esc(s)}</div>`;
  });
  $("lignes").innerHTML = h;
  $("lignes").hidden = !(plus + less);
  $("dsous").textContent =
    plus + less
      ? `${less} ligne${less > 1 ? "s" : ""} retirée${less > 1 ? "s" : ""}, ${plus} ajoutée${plus > 1 ? "s" : ""}. Le reste du fichier est intact.`
      : "Rien n'a encore été modifié.";
}

/* ---- Ouverture d'une facture ---- */
async function load(xml, file) {
  const d = new DOMParser().parseFromString(xml.replace(/^\uFEFF/, ""), "text/xml"),
    root = d.documentElement;
  if (
    d.querySelector("parsererror") ||
    !["Invoice", "CreditNote"].includes(root?.localName) ||
    !/oasis/.test(root.namespaceURI ?? "")
  ) {
    $("note").textContent = /CrossIndustryInvoice/.test(xml)
      ? "C'est une facture CII. Ce prototype lit seulement l'UBL."
      : "Ce fichier n'est pas une facture UBL 2.1. Rien n'a été chargé.";
    return;
  }
  const me = ++run;
  busy = true;
  origin = xml;
  doc = d;
  name = file;
  head = (/^\s*<\?xml[^>]*\?>\s*/.exec(xml.replace(/^\uFEFF/, "")) ?? [""])[0];
  base = out();
  done = [];
  causes = [];
  active = null;
  $("note").textContent = "";
  try {
    check();
  } catch (e) {
    busy = false;
    $("titre").textContent = "Facture illisible";
    $("sous").textContent = "Une valeur empêche le contrôle, par exemple un montant qui n'est pas un nombre.";
    $("liste").textContent = "";
    $("reparer").hidden = true;
    return;
  }
  const found = causes;
  causes = [];
  sync({ marks: false });
  [...$("mur").children].forEach((c) => (c.className = ""));
  diff();
  $("titre").textContent = "Scan en cours";
  $("sous").textContent = `${result.fired.size} règles s'appliquent à cette facture.`;
  $("liste").textContent = "";
  for (const i of ["save", "copie", "origine"]) $(i).hidden = true;
  $("reparer").hidden = false;
  $("reparer").disabled = true;
  $("reparer").textContent = "Réparer";
  aim = 0;
  if (!still) open = Math.min(open, 0.0);
  $("ecart").value = 0;
  grow = 0;
  place();
  $("faisceau").classList.add("va");
  await wait(1150);
  if (me !== run) return;
  aim = 1;
  $("ecart").value = 100;
  kick();
  await wait(500);
  if (me !== run) return;
  wall();
  causes = found;
  grow = still ? 1 : 0;
  sync();
  kick();
  busy = false;
  panel();
  await wait(900);
  if (me !== run) return;
  if (!causes.length) {
    await wait(700);
    if (me === run) stamp(true);
  }
}
const pick = (b) =>
  document.querySelectorAll("[data-s]").forEach((x) => x.setAttribute("aria-pressed", x === b));
document.querySelectorAll("[data-s]").forEach(
  (b) =>
    (b.onclick = () => {
      pick(b);
      load(SAMPLES[b.dataset.s], b.dataset.s === "auto" ? "FA-2026-0419.xml" : "FA-2026-0418.xml");
    }),
);
/* Un PDF Factur-X : on en sort le XML, puis on le traite comme un fichier ouvert. */
const fromPdf = async (f) => {
  try {
    const { fichier, xml } = await extraireXml(new Uint8Array(await f.arrayBuffer()));
    if (/CrossIndustryInvoice/.test(xml)) {
      const p = profil(xml);
      $("note").textContent =
        `${fichier} extrait de ${f.name}${p ? ` (profil ${p})` : ""}. Le contrôle des factures CII n'est pas encore disponible. `;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([xml], { type: "application/xml" }));
      a.download = fichier;
      a.textContent = "Enregistrer le XML";
      $("note").append(a);
      return;
    }
    await load(xml, fichier);
  } catch (e) {
    $("note").textContent = e instanceof ErreurPdf ? e.message : "Ce PDF n'a pas pu être lu.";
  }
};
const take = async (f) => {
  if (f) {
    pick(null);
    if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") await fromPdf(f);
    else await load(await f.text(), f.name);
  }
};
$("file").onchange = (e) => {
  take(e.target.files[0]);
  e.target.value = "";
};
let over = 0;
addEventListener("dragenter", (e) => {
  e.preventDefault();
  over++;
  $("depot").hidden = false;
});
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("dragleave", () => {
  if (!--over) $("depot").hidden = true;
});
addEventListener("drop", (e) => {
  e.preventDefault();
  over = 0;
  $("depot").hidden = true;
  take(e.dataTransfer.files[0]);
});
$("origine").onclick = () => load(origin, name);
$("copie").onclick = async () => {
  try {
    await navigator.clipboard.writeText(out());
    $("note").textContent = "XML corrigé copié.";
  } catch {
    $("note").textContent = "La copie a été refusée par le navigateur.";
  }
};

/* ---- Téléchargement ---- */
$("save").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([out()], { type: "application/xml" }));
  a.download = name.replace(/\.xml$/i, "") + "-corrigee.xml";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  $("note").textContent = "Fichier corrigé enregistré.";
};
pick(document.querySelector("[data-s=piege]"));
load(SAMPLES.piege, "FA-2026-0418.xml");
