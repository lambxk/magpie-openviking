#!/usr/bin/env node
// Manual upstream update check: prints JSON, never updates anything.
import { checkUpstream } from "../upstream.mjs";

const result = await checkUpstream({ ttlMs: 0, force: true });
console.log(JSON.stringify(result, null, 2));
if (result.updateAvailable) {
  console.error(`Upstream ${result.package} ${result.latest} is newer than fork base ${result.base}. Merge when convenient.`);
  process.exitCode = 0;
}
