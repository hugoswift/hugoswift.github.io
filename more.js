// See more / See less inside an open project. Loaded after main.js, which opens and closes the projects themselves.
(() => {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TIME = 600, EASE = "cubic-bezier(0.45, 0, 0.1, 1)";
  // main.js asks this before Escape closes a project. Count the viewers made here too, not just the one in media.js
  Object.defineProperty(media, "viewing", { get: () => !!document.querySelector(".pswp") });
  for (const more of document.querySelectorAll(".more")) {
    const button = more.querySelector(":scope > .go"), label = button.firstElementChild, study = more.querySelector(".study");
    const fold = more.closest(".fold"), word = document.querySelector(`.word[aria-controls="${fold.id}"]`);
    let open = false, move = null;

    function set(on) {
      move?.cancel();
      move = null;
      more.classList.remove("moving");
      open = on;
      study.hidden = !on;
      label.textContent = on ? "See less" : "See more";
      button.setAttribute("aria-expanded", String(on));
    }
    function fill() {
      const t = more.querySelector("template");
      if (!t) return;
      study.append(t.content);
      t.remove();
      const viewer = (gallery, children) => new PhotoSwipeLightbox({ gallery, children, pswpModule: PhotoSwipe, bgOpacity: 1, wheelToZoom: true }).init();
      study.querySelectorAll(".gallery").forEach((g) => viewer(g, "a"));
      viewer(study, "a.zoom");
    }
    // Only the part that fits on screen is animated; the rest is out of sight either way
    function slide(from, to, done) {
      if (calm) return done?.();
      more.classList.add("moving");
      const mine = (move = study.animate({ height: [`${from}px`, `${to}px`] }, { duration: TIME, easing: EASE, fill: "both" }));
      mine.finished.then(() => { if (move !== mine) return; mine.cancel(); move = null; more.classList.remove("moving"); done?.(); }, () => {});
    }
    function expand() {
      fill();
      set(true);
      slide(0, Math.min(study.offsetHeight, innerHeight));
      try { window.goatcounter?.count({ path: `more-${fold.id}`, title: `See more ${fold.getAttribute("aria-label")}`, event: true }); } catch {}
    }
    // Close back to the short version, with the project's name at the top of the screen as it was when it opened
    function contract() {
      const shown = Math.min(study.offsetHeight, innerHeight), top = word.getBoundingClientRect().top;
      if (top < 0) scrollTo({ top: scrollY + top - 24, behavior: "instant" });
      label.textContent = "See more";
      button.setAttribute("aria-expanded", "false");
      open = false;
      if (calm) return set(false);
      slide(shown, 0, () => set(false));
    }
    button.addEventListener("click", () => { open ? contract() : expand(); button.focus({ preventScroll: true }); });

    // Clicking a project name: go back to the short version first, without moving the name that was clicked
    addEventListener("click", (e) => {
      const w = e.target.closest?.(".word");
      if (!w || study.hidden) return;
      const top = w.getBoundingClientRect().top;
      set(false);
      scrollTo({ top: scrollY + w.getBoundingClientRect().top - top, behavior: "instant" });
    }, true);
    // Escape contracts first, and closes the project the second time
    addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !open || document.querySelector(".pswp")) return;
      e.stopImmediatePropagation();
      contract();
      button.focus({ preventScroll: true });
    }, true);
  }
})();
