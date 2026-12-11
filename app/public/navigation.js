// Shared navigation across Manicule pages.
const navigationItems = [
  { href: "/", label: "Home" },
  { href: "/library", label: "Library" },
  { href: "/groups", label: "My Groups" },
  { href: "/upload", label: "Upload" },
];

function renderNavigation() {
  const container = document.getElementById("site-navigation");

  if (!container) return;

  const brand = document.createElement("a");
  brand.href = "/";
  brand.className = "site-brand";

  const symbol = document.createElement("span");
  symbol.className = "brand-symbol";
  symbol.textContent = "☞";
  symbol.setAttribute("aria-hidden", "true");

  brand.append(symbol, document.createTextNode(" Manicule"));

  const nav = document.createElement("nav");
  nav.className = "global-nav";
  nav.setAttribute("aria-label", "Main navigation");

  const currentPath = window.location.pathname;

  for (const item of navigationItems) {
    const anchor = document.createElement("a");

    anchor.href = item.href;
    anchor.textContent = item.label;

    const active =
      currentPath === item.href ||
      (
        item.href !== "/" &&
        currentPath.startsWith(`${item.href}/`)
      ) ||
      (
        item.href === "/library" &&
        currentPath === "/add-text"
      );

    if (active) {
      anchor.setAttribute("aria-current", "page");
    }

    nav.append(anchor);
  }

  container.replaceChildren(brand, nav);
}

renderNavigation();