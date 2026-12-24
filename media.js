// Shared by every site: photo viewer (PhotoSwipe, MIT) and SoundCloud players.
window.media = (() => {
  let viewer = null;
  if (document.querySelector(".gallery")) {
    viewer = new PhotoSwipeLightbox({
      gallery: ".gallery",
      children: "a",
      pswpModule: PhotoSwipe,
      bgOpacity: 1,
      wheelToZoom: true,
      padding: { top: 0, bottom: 0, left: 0, right: 0 },
    });
    viewer.init();
  }
  return {
    // True while a photo is full screen, so Escape closes the photo and not the project behind it
    get viewing() { return !!viewer?.pswp; },
    // Players load when their project opens and are removed when it closes, which also stops the music
    open(scope) {
      for (const el of scope.querySelectorAll(".player:empty"))
        el.append(Object.assign(document.createElement("iframe"), { src: el.dataset.player, title: el.dataset.title, allow: "autoplay; encrypted-media" }));
    },
    close(scope) {
      for (const el of scope.querySelectorAll(".player")) el.replaceChildren();
      for (const f of scope.querySelectorAll(".media iframe")) if (f.photo) f.replaceWith(f.photo);
      for (const b of scope.querySelectorAll(".play")) b.hidden = false;
    },
    // A .play button swaps the photo in its .detail for the video
    video() {
      document.addEventListener("click", (e) => {
        const b = e.target.closest(".detail .play");
        if (!b) return;
        const photo = b.closest(".detail").querySelector(".media").firstElementChild;
        const f = Object.assign(document.createElement("iframe"), { src: b.dataset.src, title: b.dataset.title, allow: "autoplay; fullscreen; encrypted-media", photo });
        photo.replaceWith(f);
        b.hidden = true;
        f.focus();
      });
    },
  };
})();
