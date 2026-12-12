import "tailwindcss";
import "../styles.css";

/**
 * Browser-mode accessibility tests use the package's real stylesheet, so
 * Tailwind utilities, theme tokens, layout, and colors match the components as
 * consumers render them. Without it, axe would see unstyled markup and could
 * not judge color contrast.
 *
 * Tailwind scans the package root automatically, so it picks up the utilities
 * used by the component sources.
 */
document.documentElement.lang = "en";

// `solid-ui.css` ships the dark tokens; mirror the app's theme so contrast
// checks run against the palette users actually get.
document.documentElement.classList.add("dark");
document.documentElement.style.colorScheme = "dark";
