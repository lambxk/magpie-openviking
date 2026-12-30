import { recallRequest } from "./runtime.mjs";
import { loadConfig } from "./config.mjs";
import { prepareCapture, finishCapture } from "./capture.mjs";
import { bypassedSession } from "./scope.mjs";
import { isAuxiliaryRequest } from "./conversation.mjs";
import { checkUpstream, UPSTREAM_PACKAGE, FORK_BASE } from "./upstream.mjs";

// lambxk fork: cheap, cached upstream notice. Never updates anything by itself.
let upstreamNotified = false;
function upstreamNotice() {
  if (upstreamNotified) return;
  upstreamNotified = true;
  checkUpstream().then((result) => {
    if (result.updateAvailable) {
      console.warn(`[openviking-fork] ${UPSTREAM_PACKAGE} ${result.latest} is newer than fork base ${FORK_BASE} (notice only, no auto-update)`);
    }
  }).catch(() => {});
}

export async function onRequest(body, ctx) {
  upstreamNotice();
  if (ctx.options?.memoryEnabled === false) { ctx.report?.("skipped", 0); return; }
  const startedAt = performance.now();
  if (isAuxiliaryRequest(body, ctx)) { ctx.report?.("skipped", 0); return; }
  try {
    const cfg = await loadConfig(process.env, ctx.options || {});
    if (bypassedSession(cfg, ctx)) { ctx.report?.("skipped", 0); return; }
    ctx.state ||= {};
    try { await prepareCapture(body, ctx, cfg, ctx.options); }
    catch { delete ctx.state.capture; }
    if (ctx.state.nativeOwner) { ctx.report?.("skipped", 0); return; }
    return await recallRequest(body, ctx, process.env, cfg, startedAt);
  } catch { ctx.report?.("unavailable", 0); }
}

export async function onResponse(reply, ctx) {
  if (ctx.options?.memoryEnabled === false || !ctx.state?.capture) return;
  try {
    const cfg = await loadConfig(process.env, ctx.state?.capture?.options || ctx.options || {});
    await finishCapture(reply, ctx, cfg);
  } catch { /* Capture failures retain pending snapshots and never fail model output. */ }
}
