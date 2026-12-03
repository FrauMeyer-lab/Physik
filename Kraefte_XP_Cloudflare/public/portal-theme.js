const toggle = document.querySelector("#theme-toggle");
const themeKey = document.body.dataset.themeKey || "physik-theme";
let theme = "light";
try {
  if (localStorage.getItem(themeKey) === "dark") theme = "dark";
} catch { /* The theme can still be changed for this visit. */ }

function showTheme() {
  const dark = theme === "dark";
  document.documentElement.dataset.theme = theme;
  toggle.textContent = dark ? "☀ Hellmodus" : "☾ Dunkelmodus";
  toggle.setAttribute("aria-label", dark ? "Hellmodus einschalten" : "Dunkelmodus einschalten");
  toggle.setAttribute("aria-pressed", String(dark));
}

toggle.addEventListener("click", () => {
  theme = theme === "dark" ? "light" : "dark";
  try { localStorage.setItem(themeKey, theme); } catch { /* Keep the current theme. */ }
  showTheme();
});
showTheme();
