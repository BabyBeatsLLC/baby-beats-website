/* Baby Beats — "X days until Christmas" badge near the homepage promo. */
(function () {
  "use strict";

  var el = document.getElementById("xmas-countdown");
  var daysEl = document.getElementById("xmas-days");
  var labelEl = document.getElementById("xmas-days-label");
  if (!el || !daysEl || !labelEl) return;

  var now = new Date();
  var christmas = new Date(now.getFullYear(), 11, 25);
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (today > christmas) christmas = new Date(now.getFullYear() + 1, 11, 25);

  var msPerDay = 1000 * 60 * 60 * 24;
  var days = Math.round((christmas - today) / msPerDay);

  if (days === 0) {
    daysEl.textContent = "";
    labelEl.textContent = "Merry Christmas!";
  } else if (days > 0) {
    daysEl.textContent = days;
    labelEl.textContent = days === 1 ? "day until Christmas" : "days until Christmas";
  } else {
    return;
  }
  el.hidden = false;
})();
