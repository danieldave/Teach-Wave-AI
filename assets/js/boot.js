// Runs before first paint (classic script): apply saved appearance and pick the view, so nothing flashes or shifts.
(function () {
  var d = document.documentElement, s = {};
  try { s = JSON.parse(localStorage.getItem("tw.settings") || "{}"); } catch (e) {}
  d.setAttribute("data-theme", s.theme || "system");
  d.setAttribute("data-size", s.size || "m");
  if (s.dyslexia) d.classList.add("dys");
  if (s.motion) d.classList.add("rm");
  if (/^#\/(?!$)/.test(location.hash)) d.classList.add("route-app");
  d.classList.add("js");
})();
