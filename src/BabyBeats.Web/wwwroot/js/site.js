/* Baby Beats — small, dependency-free behaviours. */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* --- mobile navigation ------------------------------------------------ */
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("primary-nav");

  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", String(open));
    });

    nav.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    });
  }

  /* --- header hairline once the page scrolls --------------------------- */
  var header = document.querySelector(".site-header");
  if (header) {
    var syncHeader = function () {
      header.classList.toggle("is-stuck", window.scrollY > 8);
    };
    syncHeader();
    window.addEventListener("scroll", syncHeader, { passive: true });
  }

  /* --- reveal sections on scroll --------------------------------------- */
  var revealables = document.querySelectorAll(".reveal");
  if (revealables.length) {
    if (reduceMotion || !("IntersectionObserver" in window)) {
      revealables.forEach(function (el) { el.classList.add("is-in"); });
    } else {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            observer.unobserve(entry.target);
          }
        });
      }, { rootMargin: "0px 0px -12% 0px", threshold: 0.05 });

      revealables.forEach(function (el) { observer.observe(el); });
    }
  }

  /* --- the hero heart-rate readout drifts like a real one --------------- */
  var bpm = document.querySelector("[data-bpm]");
  if (bpm && !reduceMotion) {
    var current = 152;
    setInterval(function () {
      current += Math.round((Math.random() - 0.5) * 4);
      if (current < 144) current = 144;
      if (current > 158) current = 158;
      bpm.firstChild.nodeValue = String(current);
    }, 1800);
  }

  /* --- the hero bear blows a kiss when you tap it ---------------------- */
  var heroBear = document.querySelector(".hero__art .bear");
  if (heroBear) {
    var kissTimer;
    heroBear.addEventListener("click", function () {
      heroBear.classList.remove("is-kissing");
      void heroBear.offsetWidth; /* restart the animation on repeat taps */
      heroBear.classList.add("is-kissing");
      clearTimeout(kissTimer);
      kissTimer = setTimeout(function () {
        heroBear.classList.remove("is-kissing");
      }, 1600);
    });
  }

  /* --- intro video plays when scrolled into view, pauses when it leaves - */
  var introVideo = document.querySelector(".video-feature__player");
  if (introVideo && !reduceMotion && "IntersectionObserver" in window) {
    var introVideoObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          var playPromise = introVideo.play();
          /* Browsers may still block unmuted autoplay until the visitor has interacted with
             the page. When that happens the visitor can always press play by hand. */
          if (playPromise && playPromise.catch) playPromise.catch(function () {});
        } else {
          introVideo.pause();
        }
      });
    }, { threshold: 0.5 });
    introVideoObserver.observe(introVideo);
  }

  /* --- gallery: empty state + click-to-enlarge lightbox ----------------- */
  var galleryGrid = document.getElementById("gallery-grid");
  if (galleryGrid) {
    var galleryItems = galleryGrid.querySelectorAll(".gallery-grid__item");
    var galleryEmpty = document.getElementById("gallery-empty");
    if (galleryEmpty) galleryEmpty.hidden = galleryItems.length > 0;

    if (galleryItems.length) {
      var lightbox = document.createElement("div");
      lightbox.className = "lightbox";
      lightbox.hidden = true;
      lightbox.innerHTML =
        '<button class="lightbox__close" type="button" aria-label="Close">&times;</button>' +
        '<button class="lightbox__nav lightbox__prev" type="button" aria-label="Previous photo">&lsaquo;</button>' +
        '<img alt="">' +
        '<button class="lightbox__nav lightbox__next" type="button" aria-label="Next photo">&rsaquo;</button>';
      document.body.appendChild(lightbox);
      var lightboxImg = lightbox.querySelector("img");
      var prevBtn = lightbox.querySelector(".lightbox__prev");
      var nextBtn = lightbox.querySelector(".lightbox__next");
      var currentIndex = 0;

      if (galleryItems.length < 2) {
        prevBtn.hidden = true;
        nextBtn.hidden = true;
      }

      var showAt = function (index) {
        if (index < 0) index = galleryItems.length - 1;
        if (index >= galleryItems.length) index = 0;
        currentIndex = index;
        var item = galleryItems[currentIndex];
        lightboxImg.src = item.getAttribute("href");
        lightboxImg.alt = item.querySelector("img").alt;
        lightbox.hidden = false;
      };

      var closeLightbox = function () {
        lightbox.hidden = true;
        lightboxImg.src = "";
      };

      galleryItems.forEach(function (item, index) {
        item.addEventListener("click", function (e) {
          e.preventDefault();
          showAt(index);
        });
      });

      prevBtn.addEventListener("click", function () { showAt(currentIndex - 1); });
      nextBtn.addEventListener("click", function () { showAt(currentIndex + 1); });

      lightbox.querySelector(".lightbox__close").addEventListener("click", closeLightbox);
      lightbox.addEventListener("click", function (e) {
        if (e.target === lightbox) closeLightbox();
      });
      document.addEventListener("keydown", function (e) {
        if (lightbox.hidden) return;
        if (e.key === "Escape") closeLightbox();
        if (e.key === "ArrowLeft") showAt(currentIndex - 1);
        if (e.key === "ArrowRight") showAt(currentIndex + 1);
      });
    }
  }

  /* --- booking page: show which package they picked, since Square's --------
     widget cannot be pre-filled by URL ------------------------------------ */
  var packageHint = document.getElementById("package-hint");
  if (packageHint) {
    var wantedPackage = new URLSearchParams(window.location.search).get("package");
    if (wantedPackage) {
      packageHint.textContent = "You picked “" + wantedPackage + "” — " +
        "just select that same package once you reach the calendar below.";
      packageHint.hidden = false;
    }
  }

})();
