(() => {
  const words = [...document.querySelectorAll(".word")];
  const foldOf = (w) => document.getElementById(w.getAttribute("aria-controls"));
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let open = null;

  /* Browsers justify by stretching spaces alone, which leaves holes in type this large. This sets the
     block as print software does: weigh every way of breaking the lines, take the most even, and
     spread most of the slack thinly between letters. Lengths are in ems until the size is chosen. */
  const main = document.querySelector("main"), sentence = document.querySelector(".sentence");
  for (const n of [...sentence.childNodes]) {
    if (n.nodeType !== Node.TEXT_NODE) continue;
    n.replaceWith(...n.textContent.split(/(\s+)/).filter(Boolean).map((t) => (t.trim() ? Object.assign(document.createElement("span"), { className: "keep", textContent: t }) : " ")));
  }
  const tokens = [...sentence.querySelectorAll(":scope > .keep")];
  const GAP = 0.23, TIGHT = -0.012, LOOSE = innerWidth < 640 ? 0.045 : 0.032;   // ideal word gap; how far letter spacing may move
  let size, space;
  function measure() {
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre;font-size:100px;letter-spacing:-0.03em;font-weight:700";
    document.body.append(probe);
    const width = (t) => { probe.textContent = t; return probe.getBoundingClientRect().width / 100; };
    for (const t of tokens) { t.len = t.textContent.length; t.w = width(t.textContent); }
    space = width("a a") - width("aa");
    probe.remove();
  }
  // Cost and letter spacing of setting tokens i..j-1 as one line of width col
  function line(i, j, col) {
    let w = 0, chars = 0;
    for (let k = i; k < j; k++) { w += tokens[k].w; chars += tokens[k].len; }
    const n = j - i - 1;
    if (!n) return null;
    const ls = Math.min(LOOSE, Math.max(TIGHT, (col - w - n * GAP) / chars));
    const gap = (col - w - chars * ls) / n;
    if (gap < space + 0.01) return null;
    if (tokens[j] && n * (gap - space) > space + tokens[j].w + tokens[j].len * TIGHT) return null;  // the next word would jump up
    return { ls, gap, cost: ((gap - GAP) / 0.12) ** 2 + (ls / 0.03) ** 2 * 0.4 };
  }
  // Best breaks for tokens from start on. A ragged last line may fall short of the right edge.
  function compose(col, start = 0, ragged = false) {
    const best = [], end = tokens.length;
    best[start] = { cost: 0 };
    for (let j = start + 1; j <= end; j++)
      for (let i = Math.max(start, j - 12); i < j; i++) {
        if (!best[i]) continue;
        let l = line(i, j, col);
        if (ragged && j === end) {
          const natural = tokens.slice(i, j).reduce((n, t) => n + t.w + space, -space);
          l = natural <= col ? { cost: 0, ls: 0 } : null;
        }
        if (l && !(best[j]?.cost <= best[i].cost + l.cost)) best[j] = { cost: best[i].cost + l.cost, from: i, ls: l.ls, gap: l.gap };
      }
    return best[end] && best;
  }
  const stopAfter = (t) => t.after(Object.assign(document.createElement("br"), { className: "stop" }));
  function apply(set, start = 0) {
    for (let j = tokens.length; j > start; j = set[j].from) {
      // Below an open project a line that cannot be filled evenly ends early instead of stretching
      const short = start > 0 && set[j].gap > 0.42;
      for (let k = set[j].from; k < j; k++) tokens[k].style.letterSpacing = `${((short ? 0 : set[j].ls) - 0.03).toFixed(4)}em`;
      if (short) stopAfter(tokens[j - 1]);
    }
  }
  // Put the page straight into its finished state, with w open or (null) everything closed
  let base = null;
  function arrange(w) {
    for (const x of words) {
      foldOf(x).classList.toggle("open", x === w);
      x.setAttribute("aria-expanded", String(x === w));
    }
    document.body.classList.toggle("reading", !!w);
    sentence.querySelectorAll(".stop").forEach((b) => b.remove());
    if (base) apply(base);
    if (!w) return;
    const at = tokens.findIndex((t) => t.contains(w));
    stopAfter(tokens[at]);
    // The text after an opened word starts a new line, so it needs its own breaks
    const set = base && compose((sentence.clientWidth - 0.5) / size, at + 1, true);
    if (set) apply(set, at + 1);
  }
  function pin() {
    main.classList.remove("pinned");
    main.style.setProperty("--top", `${sentence.getBoundingClientRect().top + scrollY}px`);
    main.classList.add("pinned");
  }
  function fit() {
    base = null;
    arrange(null);
    // A variant can ask for larger, left-aligned text on phones, where few words fit on a line
    const ragged = innerWidth < 640 && !!getComputedStyle(sentence).getPropertyValue("--phone-size").trim();
    sentence.classList.toggle("ragged", ragged);
    if (ragged) {
      sentence.classList.remove("full");
      for (const t of tokens) t.style.letterSpacing = "";
      return pin();
    }
    const width = sentence.clientWidth, ideal = innerWidth < 640 ? 11.5 : 14.5;
    let pick = null;
    for (let col = ideal * 0.84; col < ideal * 1.6; col += 0.05) {
      const set = compose(col);
      if (!set) continue;
      let rows = 0;
      for (let j = tokens.length; j; j = set[j].from) rows++;
      if ((rows * 1.12 * width) / col > innerHeight - 80 && col < ideal * 1.5) continue;
      const cost = set[tokens.length].cost / rows + ((col / ideal - 1) * (innerWidth < 640 ? 7 : 3)) ** 2;
      if (!pick || cost < pick.cost) pick = { cost, col, set };
    }
    sentence.classList.toggle("full", !!pick);
    size = pick ? (width - 0.5) / pick.col : width / ideal;
    base = pick?.set ?? null;
    if (base) apply(base);
    sentence.style.setProperty("--size", `${size}px`);
    pin();
  }
  function relayout() {
    const y = scrollY;
    settle();
    fit();
    if (open) { arrange(open); scrollTo({ top: y, behavior: "instant" }); }
  }

  /* Opening and closing. The finished layout and scroll position are set at once, then everything
     glides there from where it was, on one clock. Nothing is left to correct afterwards, so nothing jumps. */
  const TIME = 700, EASE = "cubic-bezier(0.45, 0, 0.1, 1)";
  const hiddenPart = (f) => parseFloat(getComputedStyle(f).clipPath.match(/^inset\(\S+ \S+ ([\d.]+)px/)?.[1] ?? 0);
  let moves = [];
  function settle() {
    moves.forEach((a) => a.cancel());
    moves = [];
    for (const w of words) {
      const f = foldOf(w);
      if (f.classList.contains("closing")) { f.classList.remove("closing"); f.style.cssText = ""; }
      if (w !== open) media.close(f);
    }
  }
  function toggle(w, animate = !calm) {
    const next = open === w ? null : w;
    // Where everything is now, part way through a move or not
    const box = (el) => el.getBoundingClientRect();
    const was = tokens.map(box), faded = tokens.map((t) => getComputedStyle(t).opacity);
    const seen = new Map(words.map(foldOf).filter((f) => f.matches(".open, .closing")).map((f) => [f, { box: box(f), cut: hiddenPart(f) }]));
    const token = tokens.findIndex((t) => t.contains(w));

    moves.forEach((a) => a.cancel());
    moves = [];
    words.map(foldOf).forEach((f) => { f.classList.remove("closing"); f.style.cssText = ""; });
    open = next;
    arrange(open);
    if (open) media.open(foldOf(open));
    try { if (open) window.goatcounter?.count({ path: `open-${foldOf(open).id}`, title: `Opened ${foldOf(open).getAttribute("aria-label")}`, event: true }); } catch {}   // never let blocked or half-loaded tracking break the page
    scrollTo({ top: scrollY + box(tokens[token]).top - (open ? 24 : was[token].top), behavior: "instant" });
    document.documentElement.style.setProperty("--bg", open ? `var(--${w.dataset.ink})` : "#fff");
    try { history.replaceState(null, "", open ? "#" + foldOf(w).id : location.pathname); } catch {}   // not allowed in some sandboxed previews
    if (!animate) return settle();

    const now = tokens.map(box), home = box(sentence), row = 1.12 * parseFloat(getComputedStyle(sentence).fontSize);
    const go = (el, frames) => moves.push(el.animate(frames, { duration: TIME, easing: EASE, fill: "both" }));
    const from = (a, b) => `translate(${a.left - b.left}px, ${a.top - b.top}px)`;
    // Text between projects moves as a block. If its lines break differently afterwards it dissolves
    // from the old breaks to the new ones on the way, because sliding words between lines tangles them.
    const blocks = [];
    tokens.forEach((t, i) => (i && !tokens[i - 1].querySelector(".word") ? blocks.at(-1).push(i) : blocks.push([i])));
    for (const b of blocks) {
      const y = now[b[0]].top - was[b[0]].top;
      const same = b.every((i) => Math.abs(now[i].top - was[i].top - y) < 2 && Math.abs(now[i].left - was[i].left) < row);
      for (const i of b) {
        const x = was[i].left - now[i].left, up = was[i].top - now[i].top;
        const wide = `scaleX(${was[i].width / now[i].width})`;   // the old letter spacing, near enough
        go(tokens[i], same
          ? [{ transform: `translate(${x}px, ${up}px) ${wide}`, opacity: faded[i] }, { transform: "none", opacity: 1 }]
          : [{ transform: `translate(${x}px, ${up}px) ${wide}`, opacity: faded[i] },
             { offset: 0.35, transform: `translate(${x}px, ${up + 0.35 * y}px) ${wide}`, opacity: 0 },
             { offset: 0.35, transform: `translate(0px, ${-0.65 * y}px)`, opacity: 0 },
             { offset: 0.95, transform: `translate(0px, ${-0.05 * y}px)`, opacity: 1 },
             { transform: "none", opacity: 1 }]);
      }
    }
    // A project is uncovered or covered from below, in step with the text that follows it
    for (const f of words.map(foldOf)) {
      const old = seen.get(f), i = tokens.indexOf(f.previousElementSibling.matches(".stop") ? f.previousElementSibling.previousElementSibling : f.previousElementSibling);
      if (open && f === foldOf(open)) {
        const end = box(f), shut = f.offsetHeight + row;
        go(f, { transform: [old ? from(old.box, end) : from(was[i], now[i]), "none"], clipPath: [`inset(0px 0px ${old ? old.cut : shut}px)`, "inset(0px 0px 0px)"] });
      } else if (old) {
        // Out of the layout already, so lay it over the page where it is heading
        f.classList.add("closing");
        f.style.width = `${old.box.width}px`;
        f.style.left = `${old.box.left - was[i].left + now[i].left - home.left}px`;
        f.style.top = `${old.box.top - was[i].top + now[i].top - home.top}px`;
        go(f, { transform: [from(was[i], now[i]), "none"], clipPath: [`inset(0px 0px ${old.cut}px)`, `inset(0px 0px ${old.box.height + row}px)`] });
      }
    }
    const mine = moves;
    Promise.all(mine.map((a) => a.finished)).then(() => { if (moves === mine) settle(); }, () => {});  // rejected when interrupted
  }

  measure(); fit();
  document.fonts.load('700 100px "Inter Tight"').then(() => { measure(); relayout(); });
  let wide = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== wide || matchMedia("(hover: hover)").matches) { wide = innerWidth; relayout(); } });  // phone toolbars change only the height

  for (const w of words) {
    w.addEventListener("click", () => toggle(w));
    // Fetch the photos as the pointer arrives, so they are there when the project opens
    for (const type of ["pointerenter", "focus"]) w.addEventListener(type, () => foldOf(w).querySelectorAll("img").forEach((i) => (i.loading = "eager")), { once: true });
  }
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !media.viewing && open) { const w = open; toggle(w); w.focus({ preventScroll: true }); } });
  media.video();
  const start = words.find((w) => "#" + foldOf(w).id === location.hash);
  if (start) addEventListener("load", () => setTimeout(() => toggle(start, false), 60));  // after the browser has done its own jump to the #link
})();
