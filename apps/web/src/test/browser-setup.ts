import "~/styles.css";

/**
 * Browser-mode accessibility tests use the app's real stylesheet, so Tailwind
 * utilities, theme tokens, layout, and colors match production. Without it,
 * axe would see unstyled markup and could not judge color contrast.
 */
document.documentElement.lang = "en";

// `apps/web/src/Document.tsx` ships the dark tokens; mirror that so contrast
// checks run against the theme users actually get.
document.documentElement.classList.add("dark");
document.documentElement.style.colorScheme = "dark";
