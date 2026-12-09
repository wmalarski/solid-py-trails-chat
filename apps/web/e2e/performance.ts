/**
 * The Core Web Vitals collected for every browser test.
 *
 * Durations are milliseconds measured from navigation start, except `cls`
 * (unitless) and `inp` (the longest interaction duration).
 */
export type WebVitals = Partial<Record<WebVitalName, number>>;

export type WebVitalName = "fcp" | "lcp" | "cls" | "inp" | "ttfb";

/** A maximum allowed value for each metric. Absent metrics are not asserted. */
export type PerformanceBudget = Partial<Record<WebVitalName, number>>;

/**
 * Defaults for the Vite dev server. They use the "good" field thresholds from
 * web.dev, but the measurement is a development build served locally, so treat
 * them as regression guards rather than field data.
 */
export const defaultPerformanceBudget: PerformanceBudget = {
  fcp: 1_800,
  lcp: 2_500,
  cls: 0.1,
  inp: 200,
  ttfb: 800,
};

/** The shape the init script stores on `window`. */
declare global {
  interface Window {
    __webVitals?: WebVitals;
  }
}

/**
 * Installed with `page.addInitScript`, before any app code runs.
 *
 * This is a dependency-free subset of `web-vitals`: it observes the buffered
 * paint, LCP, layout-shift, navigation, and event-timing entries and keeps the
 * final value for each metric on `window.__webVitals`.
 */
export const installWebVitals = () => {
  // CLS stays 0 for a page without layout shifts, so every run reports it.
  const vitals: WebVitals = { cls: 0 };
  window.__webVitals = vitals;

  const observe = (
    type: string,
    callback: (entries: PerformanceEntryList) => void,
    options: PerformanceObserverInit & { durationThreshold?: number } = {},
  ) => {
    try {
      new PerformanceObserver((list) => callback(list.getEntries())).observe({
        type,
        buffered: true,
        ...options,
      });
    } catch {
      // The browser does not expose this entry type; the metric stays absent.
    }
  };

  observe("paint", (entries) => {
    for (const entry of entries) {
      if (entry.name === "first-contentful-paint") {
        vitals.fcp = entry.startTime;
      }
    }
  });

  observe("largest-contentful-paint", (entries) => {
    const last = entries[entries.length - 1];
    if (last) {
      vitals.lcp = last.startTime;
    }
  });

  // CLS is the largest session window (a burst of shifts under 1s apart,
  // capped at 5s), not the sum of every shift on the page.
  let windowValue = 0;
  let windowStart = 0;
  let lastShift = 0;

  observe("layout-shift", (entries) => {
    for (const entry of entries) {
      const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
      if (shift.hadRecentInput) {
        continue;
      }

      const continuesWindow =
        windowValue > 0 &&
        shift.startTime - lastShift < 1_000 &&
        shift.startTime - windowStart < 5_000;

      if (continuesWindow) {
        windowValue += shift.value;
      } else {
        windowValue = shift.value;
        windowStart = shift.startTime;
      }

      lastShift = shift.startTime;
      vitals.cls = Math.max(vitals.cls ?? 0, windowValue);
    }
  });

  observe("navigation", (entries) => {
    const navigation = entries[0] as PerformanceNavigationTiming | undefined;
    if (navigation) {
      vitals.ttfb = navigation.responseStart;
    }
  });

  // INP is the 98th percentile of interactions. A test performs at most a
  // handful, so the longest one is the same value.
  observe(
    "event",
    (entries) => {
      for (const entry of entries) {
        const event = entry as PerformanceEntry & { duration: number; interactionId?: number };
        if (!event.interactionId) {
          continue;
        }
        vitals.inp = Math.max(vitals.inp ?? 0, event.duration);
      }
    },
    { durationThreshold: 16 },
  );
};
