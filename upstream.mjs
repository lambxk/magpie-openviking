// lambxk fork: upstream update notice — NOTICE ONLY, never auto-update.
//
// Compares the version of the upstream npm package (@openviking/magpie-plugin)
// with the upstream release this fork was cut from (FORK_BASE). The result is
// cached in ~/.openviking/magpie/upstream.json for a few hours so hooks stay
// cheap and offline-friendly.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export const UPSTREAM_PACKAGE = "@openviking/magpie-plugin";
export const FORK_BASE = "0.2.9";
const DEFAULT_TTL_MS = 6 * 60 * 60 * 1000;

function parseVersion(value) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(value || ""));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function isNewerVersion(latest, base) {
  const a = parseVersion(latest), b = parseVersion(base);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

export function upstreamCachePath(env = process.env) {
  const dir = env.OPENVIKING_MAGPIE_UPSTREAM_DIR || join(homedir(), ".openviking", "magpie");
  return join(dir, "upstream.json");
}

export function cachedUpstream(env = process.env) {
  try { return JSON.parse(readFileSync(upstreamCachePath(env), "utf8")); }
  catch { return null; }
}

export async function checkUpstream({ env = process.env, ttlMs = DEFAULT_TTL_MS, force = false, fetchImpl = fetch, timeoutMs = 4000 } = {}) {
  const now = Date.now();
  const cached = cachedUpstream(env);
  if (!force && cached && typeof cached.checkedAt === "number" && typeof cached.latest === "string"
    && now - cached.checkedAt < ttlMs) {
    return { ...cached, fromCache: true };
  }
  try {
    const url = `https://registry.npmjs.org/${UPSTREAM_PACKAGE.replace("/", "%2F")}/latest`;
    const res = await fetchImpl(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const latest = typeof data?.version === "string" ? data.version : "";
    const record = {
      checkedAt: now,
      package: UPSTREAM_PACKAGE,
      latest,
      base: FORK_BASE,
      updateAvailable: isNewerVersion(latest, FORK_BASE),
    };
    try {
      mkdirSync(dirname(upstreamCachePath(env)), { recursive: true, mode: 0o700 });
      writeFileSync(upstreamCachePath(env), JSON.stringify(record) + "\n", { mode: 0o600 });
    } catch { /* cache write is best-effort */ }
    return record;
  } catch (error) {
    return {
      checkedAt: now,
      package: UPSTREAM_PACKAGE,
      latest: "",
      base: FORK_BASE,
      updateAvailable: false,
      error: String(error?.message || error),
    };
  }
}
