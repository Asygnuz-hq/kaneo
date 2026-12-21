import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vite-plus/test";

function renderBundle(bundle: string, key = "") {
  return execFileSync(
    "awk",
    ["-f", resolve(import.meta.dirname, "../env.awk")],
    {
      input: bundle,
      encoding: "utf8",
      env: {
        ...process.env,
        KANEO_TURNSTILE_SITE_KEY: key,
        KANEO_API_URL: "https://api.example.test",
        KANEO_CLIENT_URL: "https://app.example.test",
      },
    },
  );
}
describe("runtime environment replacement", () => {
  it("clears unset optional placeholders for every emitted literal quote", () => {
    const rendered = renderBundle(
      "globalThis.values = [\"KANEO_TURNSTILE_SITE_KEY\", 'KANEO_TURNSTILE_SITE_KEY', `KANEO_TURNSTILE_SITE_KEY`, 'https://example.test'];",
    );
    const context: { values?: string[] } = {};
    runInNewContext(rendered, context);
    expect(context.values).toEqual(["", "", "", "https://example.test"]);
  });
  it("encodes configured punctuation as literal data rather than JavaScript", () => {
    const key = '";globalThis.injected=true;//\\\n`';
    const context: { value?: string; injected?: boolean } = {};
    runInNewContext(
      renderBundle('globalThis.value = "KANEO_TURNSTILE_SITE_KEY";', key),
      context,
    );
    expect(context.value).toBe(key);
    expect(context.injected).toBeUndefined();
  });
});

describe("KANEO_FRAME_ANCESTORS (CSP frame-ancestors for embedding)", () => {
  // The exact default-value expression from env.sh, run in isolation.
  function defaultedValue(kaneoFrameAncestors?: string): string {
    return execFileSync(
      "sh",
      [
        "-c",
        `FRAME_ANCESTORS="\${KANEO_FRAME_ANCESTORS:-'self'}"; printf '%s' "$FRAME_ANCESTORS"`,
      ],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          KANEO_FRAME_ANCESTORS: kaneoFrameAncestors ?? "",
        },
      },
    );
  }

  it("defaults to 'self' when unset -- same as X-Frame-Options: SAMEORIGIN before this existed", () => {
    expect(defaultedValue(undefined)).toBe("'self'");
  });

  it("passes through a configured allowlist so another origin can embed Kaneo", () => {
    expect(defaultedValue("'self' https://app.asygnuz.com")).toBe(
      "'self' https://app.asygnuz.com",
    );
  });

  it("env.sh has the exact default-value expression this test exercises", () => {
    const entrypoint = readFileSync(
      resolve(import.meta.dirname, "../env.sh"),
      "utf8",
    );
    expect(entrypoint).toContain(
      `FRAME_ANCESTORS="\${KANEO_FRAME_ANCESTORS:-'self'}"`,
    );
  });

  it("env.sh substitutes the same placeholder the nginx conf declares", () => {
    const entrypoint = readFileSync(
      resolve(import.meta.dirname, "../env.sh"),
      "utf8",
    );
    const nginxConf = readFileSync(
      resolve(import.meta.dirname, "../nginx.kaneo.conf"),
      "utf8",
    );

    expect(entrypoint).toContain("KANEO_FRAME_ANCESTORS_PLACEHOLDER");
    expect(nginxConf).toContain("KANEO_FRAME_ANCESTORS_PLACEHOLDER");
  });
});
