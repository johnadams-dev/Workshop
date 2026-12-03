// shirley-run-notice.js — the notice at the top of a paperwork run (Prepare a Listing,
// Contract Writer, Change a Listing, Change a Contract) while it waits: for Form
// Simplicity to answer again, or its turn on Shirley's Form Simplicity login.
// The server sends the words (listing-prep-routes.js GET /listing-prep/runs/:id:
// waitingText, line). Shown above the usual "This takes about 10 minutes" box, and
// in its place, so it's the first thing the agent reads (John Adams, 2026-12-03).
//
//   ShirleyRunNotice.show(element, run)   -> true when a notice is showing
(function () {
  const css = `
  .run-notice { margin: 0 0 14px; padding: 18px 20px; border-radius: 10px; border: 2px solid #b45309; background: #fff7ed; color: #431407; }
  .run-notice .rn-title { display: flex; gap: 10px; align-items: center; font-size: 20px; font-weight: 800; line-height: 1.3; }
  .run-notice .rn-title svg { flex: 0 0 auto; }
  .run-notice p { margin: 8px 0 0; font-size: 16px; line-height: 1.5; }
  .run-notice.rn-line { border-color: #1d4ed8; background: #eff6ff; color: #172554; }
  @media (prefers-color-scheme: dark) {
    .run-notice { background: #431407; color: #ffedd5; border-color: #f59e0b; }
    .run-notice.rn-line { background: #172554; color: #dbeafe; border-color: #60a5fa; }
  }`;
  let styled = false;
  const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const icon = (kind) => kind === "down"
    ? '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>'
    : '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>';

  function show(el, r) {
    if (!el) return false;
    if (!styled) { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); styled = true; }
    if (r && r.status === "waiting_fs") {
      el.className = "run-notice";
      el.setAttribute("role", "alert");
      el.innerHTML = `<div class="rn-title">${icon("down")}<span>Form Simplicity isn't answering right now.</span></div>
        <p>${esc(String(r.waitingText || "").replace(/^Form Simplicity isn't answering right now\.\s*/, ""))}</p>
        <p>You can close this page. Please don't start this paperwork again; it's saved.</p>`;
      el.hidden = false;
      return true;
    }
    if (r && r.status === "queued" && r.line) {
      el.className = "run-notice rn-line";
      el.setAttribute("role", "status");
      el.innerHTML = `<div class="rn-title">${icon("line")}<span>You're in line for Shirley.</span></div>
        <p>${esc(r.line)}. Shirley works on one request at a time in Form Simplicity. Yours starts on its own; you don't need to stay on this page.</p>`;
      el.hidden = false;
      return true;
    }
    el.hidden = true;
    el.innerHTML = "";
    return false;
  }
  window.ShirleyRunNotice = { show };
})();
