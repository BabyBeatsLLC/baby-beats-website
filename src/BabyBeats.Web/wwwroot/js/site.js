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
