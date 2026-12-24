/* Phones: music store links open in the same tab, so the app launches without leaving a blank tab behind.
   Computers keep opening them in a new window. Runs on its own, before the menu code, and also catches
   links the menu adds later (checked again at tap time). */
(function () {
  var stores = ["open.spotify.com", "music.apple.com", "music.amazon.com", "music.youtube.com", "soundcloud.com"];
  var redirects = ["/spotify/", "/apple/", "/amazon/", "/youtube-music/"];
  /* David's YouTube channel (not single videos): opens the app on phones like the stores. */
  var channels = ["/channel/ucdqz1e9ur4phyneylnmjdg", "/@melodicsubtlety", "/@relaxinginstrumentalvideos"];

  function isChannel(url) {
    var host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
    if (host !== "youtube.com") return false;
    var path = url.pathname.toLowerCase().replace(/_/g, "").replace(/\/+$/, "");
    for (var i = 0; i < channels.length; i++) {
      if (path === channels[i] || path.indexOf(channels[i] + "/") === 0) return true;
    }
    return false;
  }

  function isPhone() {
    var ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod|Android/i.test(ua)) return true;
    if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return true; /* iPadOS */
    return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  }

  function isMusicLink(a) {
    var raw = a.getAttribute("href");
    if (!raw) return false;
    var url;
    try { url = new URL(raw, location.href); } catch (err) { return false; }
    var host = url.hostname.toLowerCase();
    if (stores.indexOf(host) !== -1) return true;
    if (isChannel(url)) return true;
    if (url.origin !== location.origin) return false;
    var path = url.pathname.replace(/index\.html$/, "");
    if (path.charAt(path.length - 1) !== "/") path += "/";
    return redirects.indexOf(path) !== -1;
  }

  function sameTab(a) {
    if (a.getAttribute("target") === "_blank" && isMusicLink(a)) a.removeAttribute("target");
  }

  function sweep() {
    if (!isPhone()) return;
    var links = document.querySelectorAll("a[target=_blank]");
    for (var i = 0; i < links.length; i++) sameTab(links[i]);
  }

  /* Tap time, capture phase: runs before the browser follows the link and leaves other click handlers alone. */
  document.addEventListener("click", function (event) {
    if (!isPhone()) return;
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (a) sameTab(a);
  }, true);

  /* After the menu code below has built its links (and on sites where it re-adds new-window targets). */
  setTimeout(sweep, 0);
  window.addEventListener("load", sweep);

  /* YouTube channel taps: Meta Pixel "YouTubeTap" (where the pixel is installed) and GoatCounter event "youtube". */
  document.addEventListener("click", function (event) {
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!a) return;
    var url;
    try { url = new URL(a.getAttribute("href"), location.href); } catch (err) { return; }
    if (!isChannel(url)) return;
    try { if (typeof window.fbq === "function") window.fbq("trackCustom", "YouTubeTap"); } catch (err) {}
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({ path: "youtube", title: "youtube", event: true });
      }
    } catch (err) {}
  }, true);

  /* Spotify, Apple Music, and Amazon Music taps: GoatCounter events named
     prefix-slug (spotify|apple|amazon + kebab-case track, album, or artist).
     Capture phase for click and middle-click; never preventDefault. */
  function storePrefix(host) {
    if (host === "open.spotify.com") return "spotify";
    if (host === "music.apple.com") return "apple";
    if (host === "music.amazon.com") return "amazon";
    return "";
  }

  function kebabSlug(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/['\u2019]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function cleanStoreLabel(text) {
    var value = String(text || "").replace(/\s+/g, " ").trim();
    value = value.replace(/^(listen|open|play)\s+(on|in)\s+/i, "");
    value = value.replace(/\s+on\s+(spotify|apple music|amazon music)$/i, "");
    value = value.replace(/^(spotify|apple music|amazon music)$/i, "");
    return value.trim();
  }

  function trackNameFromList(a) {
    var li = a.closest ? a.closest("li") : null;
    if (!li) return "";
    var list = li.parentElement;
    var inTrackList = !!(list && list.classList && list.classList.contains("tracks")) ||
      !!(li.querySelector && li.querySelector(".track-links"));
    if (!inTrackList) return "";
    var clone = li.cloneNode(true);
    var drop = clone.querySelectorAll(".track-links, a");
    for (var i = 0; i < drop.length; i++) {
      if (drop[i].parentNode) drop[i].parentNode.removeChild(drop[i]);
    }
    var text = (clone.textContent || "").replace(/\s+/g, " ").trim();
    return text.replace(/\s*\d+:\d+\s*$/, "").trim();
  }

  function albumName() {
    var heading = document.querySelector("h1");
    var text = heading ? (heading.textContent || "").replace(/\s+/g, " ").trim() : "";
    if (text) return text;
    return "";
  }

  function storeSlug(a, url) {
    var fromTrack = cleanStoreLabel(trackNameFromList(a));
    if (fromTrack) return kebabSlug(fromTrack);

    var fromAria = cleanStoreLabel(a.getAttribute("aria-label") || "");
    if (fromAria) return kebabSlug(fromAria);

    var fromText = cleanStoreLabel(a.textContent || "");
    if (!fromText) {
      var img = a.querySelector ? a.querySelector("img[alt]") : null;
      if (img) fromText = cleanStoreLabel(img.getAttribute("alt") || "");
    }
    if (fromText) return kebabSlug(fromText);

    var path = (url.pathname || "").toLowerCase();
    if (/\/artists?(\/|$)/.test(path)) return "artist";

    var fromAlbum = kebabSlug(albumName());
    if (fromAlbum) return fromAlbum;

    return "artist";
  }

  function countStoreClick(event) {
    if (event.type === "auxclick" && event.button !== 1) return;
    if (event.type === "click" && typeof event.button === "number" && event.button !== 0) return;
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!a) return;
    var url;
    try { url = new URL(a.getAttribute("href"), location.href); } catch (err) { return; }
    var prefix = storePrefix(url.hostname.toLowerCase());
    if (!prefix) return;
    var slug = storeSlug(a, url);
    if (!slug) return;
    var name = prefix + "-" + slug;
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({
          path: name,
          title: name,
          referrer: window.location.pathname,
          event: true
        });
      }
    } catch (err) {}
  }

  document.addEventListener("click", countStoreClick, true);
  document.addEventListener("auxclick", countStoreClick, true);
})();

/* Site menu. Same destinations on every page: About, Scores, Subscribe, then the eight albums.
   Subscribe confirmation is not a destination. The only page-specific mark is "You're here" on this album. */
(function () {
  var pages = [
    { href: "https://lackadaisicalperfection.com/about/", label: "About", blank: true },
    { href: "https://lackadaisicalperfection.com/scores/", label: "Scores", blank: true },
    { href: "https://lackadaisicalperfection.com/subscribe/", label: "Subscribe", blank: true }
  ];

  function reducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  var button = document.createElement("button");
  button.type = "button";
  button.className = "nav-toggle";
  button.setAttribute("aria-label", "Open menu");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "site-menu");

  var img = document.createElement("img");
  img.src = "/assets/david-with-lp.jpg";
  img.srcset = "/assets/david-with-lp.jpg 1x, /assets/david-with-lp@2x.jpg 2x";
  img.width = 160;
  img.height = 160;
  img.alt = "";
  img.decoding = "async";
  button.appendChild(img);

  var list = document.createElement("ul");
  list.setAttribute("role", "list");
  pages.forEach(function (page) {
    var item = document.createElement("li");
    var link = document.createElement("a");
    link.href = page.href;
    link.textContent = page.label;
    if (page.ariaLabel) link.setAttribute("aria-label", page.ariaLabel);
    if (page.blank) {
      link.target = "_blank";
      link.rel = "noopener";
    }
    item.appendChild(link);
    list.appendChild(item);
  });

  /* Newest first. This album is not a link. The other albums open their homepages in a new tab. */
  var albums = [
    { title: "Lackadaisical Perfection", href: "https://lackadaisicalperfection.com/", host: "lackadaisicalperfection.com", slug: "lackadaisical-perfection" },
    { title: "Piano Reveries and Phantasies", href: "https://pianoreveries.com/", host: "pianoreveries.com", slug: "piano-reveries-and-phantasies" },
    { title: "Smitten with the Muses", href: "https://smittenwiththemuses.com/", host: "smittenwiththemuses.com", slug: "smitten-with-the-muses" },
    { title: "Where In The World Is Diane", href: "https://whereintheworldisdiane.com/", host: "whereintheworldisdiane.com", slug: "where-in-the-world-is-diane" },
    { title: "Clean Calm Piano", href: "https://cleancalmpiano.com/", host: "cleancalmpiano.com", slug: "clean-calm-piano" },
    { title: "Tantalizing Proof", href: "https://tantalizingproof.com/", host: "tantalizingproof.com", slug: "tantalizing-proof" },
    { title: "Piano In Colors", href: "https://pianoincolors.com/", host: "pianoincolors.com", slug: "piano-in-colors" },
    { title: "Melodic Subtlety", href: "https://melodicsubtlety.com/", host: "melodicsubtlety.com", slug: "melodic-subtlety" }
  ];

  function currentAlbumHost() {
    var host = (location.hostname || "").toLowerCase().replace(/^www\./, "");
    for (var i = 0; i < albums.length; i++) {
      if (albums[i].host === host) return host;
    }
    return "smittenwiththemuses.com";
  }

  function albumImage(slug, title) {
    var img = document.createElement("img");
    var base = "/assets/albums/" + slug;
    img.src = base + ".jpg";
    img.srcset = base + ".jpg 1x, " + base + "@2x.jpg 2x";
    img.width = 48;
    img.height = 48;
    img.alt = title ? title.split(" \u2013 ")[0].split(" – ")[0] + " album cover" : "";
    img.decoding = "async";
    return img;
  }

  var albumsWrap = document.createElement("div");
  albumsWrap.className = "menu-albums";

  var albumsLabel = document.createElement("p");
  albumsLabel.className = "menu-albums-label";
  albumsLabel.id = "menu-albums-label";
  albumsLabel.textContent = "Albums";

  var albumList = document.createElement("ul");
  albumList.setAttribute("aria-labelledby", "menu-albums-label");

  var hereHost = currentAlbumHost();
  albums.forEach(function (album) {
    var item = document.createElement("li");
    var title = document.createElement("span");
    title.className = "album-title";
    title.textContent = album.title;
    if (album.host === hereHost) {
      var row = document.createElement("div");
      row.className = "album-here";
      row.setAttribute("aria-current", "page");
      var copy = document.createElement("span");
      copy.className = "album-copy";
      var note = document.createElement("span");
      note.className = "album-note";
      note.textContent = "You're here";
      copy.appendChild(title);
      copy.appendChild(note);
      row.appendChild(albumImage(album.slug, album.title));
      row.appendChild(copy);
      item.appendChild(row);
    } else {
      var albumLink = document.createElement("a");
      albumLink.href = album.href;
      albumLink.target = "_blank";
      albumLink.rel = "noopener";
      albumLink.appendChild(albumImage(album.slug, album.title));
      albumLink.appendChild(title);
      item.appendChild(albumLink);
    }
    albumList.appendChild(item);
  });

  albumsWrap.appendChild(albumsLabel);
  albumsWrap.appendChild(albumList);

  var menu = document.createElement("nav");
  menu.id = "site-menu";
  menu.className = "site-menu";
  menu.setAttribute("aria-label", "Pages");
  menu.hidden = true;
  menu.appendChild(list);
  menu.appendChild(albumsWrap);

  document.body.appendChild(button);
  document.body.appendChild(menu);

  var generation = 0;
  var open = false;

  function setOpenState(next) {
    open = next;
    button.setAttribute("aria-expanded", next ? "true" : "false");
    button.setAttribute("aria-label", next ? "Close menu" : "Open menu");
  }

  function finishClose(gen) {
    if (gen !== generation || open) return;
    menu.hidden = true;
    if ("inert" in menu) menu.inert = true;
  }

  function openMenu() {
    generation += 1;
    menu.hidden = false;
    if ("inert" in menu) menu.inert = false;
    if (reducedMotion()) {
      menu.classList.add("is-open");
    } else {
      menu.classList.remove("is-open");
      void menu.offsetWidth;
      menu.classList.add("is-open");
    }
    setOpenState(true);
  }

  function closeMenu(restoreFocus) {
    var gen = generation += 1;
    setOpenState(false);
    menu.classList.remove("is-open");
    if ("inert" in menu) menu.inert = true;
    if (reducedMotion()) {
      finishClose(gen);
    } else {
      var timer = setTimeout(function () { finishClose(gen); }, 400);
      menu.addEventListener("transitionend", function onEnd(event) {
        if (event.target !== menu || event.propertyName !== "opacity") return;
        menu.removeEventListener("transitionend", onEnd);
        clearTimeout(timer);
        finishClose(gen);
      });
    }
    if (restoreFocus) button.focus();
  }

  button.addEventListener("click", function (event) {
    event.stopPropagation();
    if (open) closeMenu(false);
    else openMenu();
  });

  document.addEventListener("click", function (event) {
    if (!open) return;
    if (menu.contains(event.target)) return;
    closeMenu(false);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || !open) return;
    event.preventDefault();
    closeMenu(true);
  });
})();
