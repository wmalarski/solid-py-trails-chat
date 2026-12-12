import { readFileSync } from "node:fs";

import { describe, expect, it } from "vite-plus/test";

const headersFile = readFileSync(new URL("../../public/_headers", import.meta.url), "utf8");

const scriptSrcDirective = /script-src (?<directive>[^;]+)/u;

const headerValue = (name: string) =>
  new RegExp(`^\\s*${name}:\\s*(.+)$`, "mu").exec(headersFile)?.[1] ?? "";

describe("static asset headers", () => {
  it("serves a strict CSP for the SPA shell", () => {
    const csp = headerValue("Content-Security-Policy");
    const scriptSrc = scriptSrcDirective.exec(csp)?.groups?.directive;

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(scriptSrc).toBe("'self'");
  });

  it("disables sensitive browser features", () => {
    const policy = headerValue("Permissions-Policy");

    expect(policy).toContain("camera=()");
    expect(policy).toContain("microphone=()");
    expect(policy).toContain("geolocation=()");
  });
});
