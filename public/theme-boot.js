// Runs before the app and its CSS, so the first paint already has the user's theme.
// The CSP allows scripts from this origin only, so this lives in a file, not inline.
// Keep the key and colours in step with src/lib/theme.ts.
(function () {
  var day = false;
  try {
    day = localStorage.getItem("dcm.theme") === "day";
  } catch (e) {}
  var root = document.documentElement;
  if (!day) root.classList.add("theme-night");
  root.style.colorScheme = day ? "light" : "dark";
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", day ? "#f4f7fa" : "#183f31");
})();
