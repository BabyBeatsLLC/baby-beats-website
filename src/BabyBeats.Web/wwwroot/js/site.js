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

  /* --- booking form ----------------------------------------------------- */
  var form = document.getElementById("booking-form");
  if (!form) return;

  var select = form.elements.package;
  var bearsInput = document.getElementById("bears");

  /* --- running total, shown above the submit button, always before tax -- */
  var PACKAGE_PRICES = {
    "First Look": 60,
    "Reassurance Peek": 60,
    "Pink or Blue": 80,
    "Hello Soon": 90,
    "Signature Mommy Package": 135
  };
  var BEAR_PRICE = 40;
  var BEAR_INCLUDED_PACKAGE = "Signature Mommy Package"; // bundles one heartbeat bear already
  var totalBox = document.getElementById("booking-total");
  var totalAmount = document.getElementById("booking-total-amount");
  var bearsHint = document.getElementById("bears-hint");
  function updateTotal() {
    var includesBear = select.value === BEAR_INCLUDED_PACKAGE;
    if (bearsHint) {
      bearsHint.textContent = includesBear
        ? "(optional, first bear is included, $40 each after)"
        : "(optional, $40 each)";
    }
    if (bearsInput) {
      bearsInput.min = includesBear ? "1" : "0";
      var enteredBears = parseInt(bearsInput.value, 10);
      if (includesBear && (isNaN(enteredBears) || enteredBears < 1)) {
        bearsInput.value = "1";
      }
    }
    if (!totalBox) return;
    var packagePrice = PACKAGE_PRICES[select.value] || 0;
    var bearCount = bearsInput ? (parseInt(bearsInput.value, 10) || 0) : 0;
    var billableBears = includesBear ? Math.max(0, bearCount - 1) : bearCount;
    var total = packagePrice + billableBears * BEAR_PRICE;
    if (total > 0) {
      totalAmount.textContent = "$" + total;
      totalBox.hidden = false;
    } else {
      totalBox.hidden = true;
    }
  }
  select.addEventListener("change", updateTotal);

  /* Package links elsewhere on the site arrive as /contact?package=Hello%20Soon */
  var wanted = new URLSearchParams(window.location.search).get("package");
  if (wanted) {
    for (var i = 0; i < select.options.length; i++) {
      if (select.options[i].value === wanted) {
        select.selectedIndex = i;
        break;
      }
    }
  }

  /* "Add a bear" buttons elsewhere on the site arrive as /contact?bears=1 */
  if (bearsInput) {
    var wantedBears = parseInt(new URLSearchParams(window.location.search).get("bears"), 10);
    if (!isNaN(wantedBears) && wantedBears > 0) {
      bearsInput.value = String(Math.min(wantedBears, 20));
    }

    var bearsMinus = document.getElementById("bears-minus");
    var bearsPlus = document.getElementById("bears-plus");
    var stepBears = function (delta) {
      var floor = parseInt(bearsInput.min, 10) || 0;
      var current = parseInt(bearsInput.value, 10);
      if (isNaN(current)) current = floor;
      var next = Math.max(floor, Math.min(20, current + delta));
      bearsInput.value = String(next);
      updateTotal();
    };
    if (bearsMinus) bearsMinus.addEventListener("click", function () { stepBears(-1); });
    if (bearsPlus) bearsPlus.addEventListener("click", function () { stepBears(1); });
    bearsInput.addEventListener("input", updateTotal);
  }

  updateTotal();

  var status = document.getElementById("form-status");
  var submit = form.querySelector("[type=submit]");
  var submitLabel = submit ? submit.textContent : "";

  function showStatus(kind, message) {
    if (!status) return;
    status.className = "form-status is-shown form-status--" + kind;
    status.textContent = message;
    status.setAttribute("role", kind === "ok" ? "status" : "alert");
    status.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
  }

  function clearErrors() {
    form.querySelectorAll(".err.is-shown").forEach(function (el) { el.classList.remove("is-shown"); });
    form.querySelectorAll("[aria-invalid=true]").forEach(function (el) { el.removeAttribute("aria-invalid"); });
  }

  function showFieldError(name, message) {
    var input = form.elements[name];
    var slot = form.querySelector('[data-err-for="' + name + '"]');
    if (input) input.setAttribute("aria-invalid", "true");
    if (slot) {
      slot.textContent = message;
      slot.classList.add("is-shown");
    }
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    clearErrors();
    if (status) status.classList.remove("is-shown");

    var data = Object.fromEntries(new FormData(form).entries());

    if (submit) {
      submit.setAttribute("aria-busy", "true");
      submit.textContent = "Sending…";
    }

    fetch("/api/booking", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          return { status: res.status, body: body };
        });
      })
      .then(function (result) {
        if (result.status === 200) {
          form.reset();
          showStatus("ok", result.body.message ||
            "Thank you — your request is on its way. Marta will be in touch soon.");
          return;
        }

        if (result.status === 400 && result.body.errors) {
          Object.keys(result.body.errors).forEach(function (key) {
            var field = key.charAt(0).toLowerCase() + key.slice(1);
            showFieldError(field, result.body.errors[key][0]);
          });
          showStatus("bad", "Please check the highlighted fields and try again.");
          return;
        }

        if (result.status === 429) {
          showStatus("bad", "That is a few requests in a short time. Please call the studio at (575) 494-5594 and we will take care of you.");
          return;
        }

        showStatus("bad", result.body.message ||
          "We could not send that just now. Please call the studio at (575) 494-5594 and we will take care of you.");
      })
      .catch(function () {
        showStatus("bad", "Your connection dropped before we could send that. Please try again, or call (575) 494-5594.");
      })
      .finally(function () {
        if (submit) {
          submit.removeAttribute("aria-busy");
          submit.textContent = submitLabel;
        }
      });
  });
})();
