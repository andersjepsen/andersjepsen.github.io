(function () {
  var root = document.documentElement;
  var btn = document.getElementById("theme-toggle");
  var label = btn.querySelector(".toggle__label");
  var meta = document.querySelector('meta[name="theme-color"]');

  function apply(theme) {
    root.dataset.theme = theme;
    label.textContent = theme === "day" ? "Night" : "Day";
    btn.setAttribute("aria-pressed", theme === "night");
    meta.setAttribute("content", theme === "day" ? "#f4e6cf" : "#1b0a1c");
  }

  apply(root.dataset.theme || "day");

  btn.addEventListener("click", function () {
    var next = root.dataset.theme === "day" ? "night" : "day";
    localStorage.setItem("theme", next);
    apply(next);
  });

  document.getElementById("year").textContent = new Date().getFullYear();
})();
