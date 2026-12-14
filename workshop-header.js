// ════════════════════════════════════════════════════════════════════════
// workshop-header.js — the one Workshop header (John Adams, 2026-12-13)
//
// Draws the navy top bar every staff and agent tool shares, so the links
// people rely on are always in the same place:
//   [AC]  Adams Cameron / <page title>      <page buttons> ← Tools  ← Parent  Feedback  (person ▾)
// On a phone the links and the person fold into a ☰ menu.
//
// A page adds, near the top of <body class="ws">:
//   <header id="ws-header"
//           data-title="Daily Desk"                 (default: the <title> before " — ")
//           data-feedback="daily-desk"              (Feedback ?tool= slug; "off" hides it)
//           data-parent-href="./pathfinder.html"    (optional parent hub, e.g. Pathfinder)
//           data-parent-label="Pathfinder"
//           data-tools="off"                        (optional: hide "← Tools", e.g. on the Tools page)
//           data-tools-href="./index.html?view=tools" (optional: where "← Tools" goes; then it's
//                                                    "← Tools" in the phone app too, e.g. on Agent Hub)
//           data-signout="off"                      (optional: no Sign out in the person menu)
//           data-kicker="Terrie O'Connor Realtors"  (optional: the small line above the title)
//           data-mark="off"                         (optional: no "AC" square, e.g. for invited outsiders)
//           data-brand-href="./partner.html">       (optional: where the brand goes; "off" = not a link)
//     <button class="ws-btn sm gold">…</button>     (optional page buttons, kept on the right;
//                                                    give one class "ws-fold" and on a phone it
//                                                    moves into the ☰ menu instead)
//   </header>
//   <script src="workshop-header.js?v=1" defer></script>
// Any data- setting can be changed later; call WorkshopHeader.refresh() after.
//
// Inside the phone app (Capacitor) the home page is Agent Hub, so "← Tools"
// becomes "← Agent Hub". The signed-in person comes from auth.js (the
// "auth:user" event, or Auth.user once known); pages not on auth.js can call
// WorkshopHeader.setUser({ name, email, picture }). Styles: workshop.css.
// ════════════════════════════════════════════════════════════════════════
(function () {
  if (window.WorkshopHeader) return;

  const inApp = () => { try { return !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()); } catch (e) { return false; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let host = null, user = null;

  function links(cfg) {
    const out = [];
    if (cfg.toolsHref) out.push({ href: cfg.toolsHref, label: '← Tools' });
    else if (cfg.tools !== 'off') out.push(inApp() ? { href: './agent-hub.html', label: '← Agent Hub' } : { href: './index.html', label: '← Tools' });
    if (cfg.parentHref) out.push({ href: cfg.parentHref, label: '← ' + (cfg.parentLabel || 'Back') });
    if (cfg.feedback !== 'off') out.push({ href: './feedback.html?tool=' + encodeURIComponent(cfg.feedback || 'workshop'), label: 'Feedback' });
    return out;
  }

  function userHtml() {
    if (!user || !user.email) return '';
    const name = user.name || user.email;
    const face = user.picture
      ? `<img src="${esc(user.picture)}" alt="" referrerpolicy="no-referrer">`
      : `<span class="ws-user-initial">${esc((name.trim()[0] || '?').toUpperCase())}</span>`;
    return `<button type="button" class="ws-user" data-ws-menu aria-haspopup="true">${face}<span>${esc(name.split(' ')[0])}</span></button>`;
  }

  function render() {
    if (!host) return;
    const cfg = host.dataset;
    const title = cfg.title || (document.title || '').split(/\s+[—–|-]\s+/)[0] || 'Workshop';
    const ls = links(cfg);
    const canSignOut = cfg.signout !== 'off' && window.Auth && typeof Auth.signOut === 'function';

    host.querySelector('.ws-brand-title').textContent = title;
    host.querySelector('.ws-brand-kicker').textContent = cfg.kicker || 'Adams Cameron';
    host.querySelector('.ws-brand-mark').style.display = cfg.mark === 'off' ? 'none' : '';
    const brand = host.querySelector('.ws-brand');
    if (cfg.brandHref === 'off') brand.removeAttribute('href');
    else brand.setAttribute('href', cfg.brandHref || (inApp() ? './agent-hub.html' : './index.html'));
    host.querySelector('.ws-top-links').innerHTML =
      ls.map(l => `<a class="ws-toplink" href="${esc(l.href)}">${esc(l.label)}</a>`).join('') + userHtml();

    host.querySelector('.ws-menu').innerHTML =
      (user && user.email ? `<div class="ws-menu-who">Signed in as<br><strong>${esc(user.name || user.email)}</strong><br>${esc(user.email)}</div>` : '') +
      ls.map(l => `<a class="ws-menu-wide" href="${esc(l.href)}">${esc(l.label)}</a>`).join('') +
      (user && user.email && canSignOut ? `<button type="button" data-ws-signout>Sign out</button>` : '');
  }

  // Page buttons marked .ws-fold: on a phone they're hidden from the bar
  // (workshop.css) and offered in the ☰ menu, built each time it opens so a
  // button the page has shown, hidden or relabelled since is current.
  function foldMenu() {
    const menu = host.querySelector('.ws-menu');
    menu.querySelectorAll('.ws-menu-fold').forEach(n => n.remove());
    const folds = [...host.querySelectorAll('.ws-topbar-slot .ws-fold')];
    const html = folds.map((el, i) => (el.style.display === 'none' || !el.textContent.trim()) ? ''
      : `<button type="button" class="ws-menu-wide ws-menu-fold" data-ws-fold="${i}">${esc(el.textContent.trim())}</button>`).join('');
    const after = menu.querySelector('.ws-menu-who');
    if (after) after.insertAdjacentHTML('afterend', html); else menu.insertAdjacentHTML('afterbegin', html);
  }

  function mount() {
    host = document.getElementById('ws-header');
    if (!host || host.dataset.wsMounted) return;
    host.dataset.wsMounted = '1';

    // Anything the page put inside the header stays, on the right.
    const slot = document.createElement('div');
    slot.className = 'ws-topbar-slot';
    while (host.firstChild) slot.appendChild(host.firstChild);

    host.classList.add('ws-topbar');
    host.setAttribute('role', 'banner');
    host.innerHTML = `
      <a class="ws-brand" href="${inApp() ? './agent-hub.html' : './index.html'}" aria-label="Workshop home">
        <span class="ws-brand-mark">AC</span>
        <span class="ws-brand-text"><span class="ws-brand-kicker">${esc(host.dataset.kicker || 'Adams Cameron')}</span><span class="ws-brand-title"></span></span>
      </a>
      <div class="ws-topbar-right">
        <span class="ws-top-links" style="display:contents"></span>
        <button type="button" class="ws-toplink ws-menu-btn" data-ws-menu aria-label="Menu" aria-haspopup="true">☰</button>
      </div>
      <div class="ws-menu" role="menu"></div>`;
    const right = host.querySelector('.ws-topbar-right');
    if (slot.childNodes.length) right.insertBefore(slot, right.firstChild);

    host.addEventListener('click', async e => {
      const menu = host.querySelector('.ws-menu');
      if (e.target.closest('[data-ws-menu]')) { foldMenu(); menu.classList.toggle('open'); return; }
      const proxy = e.target.closest('[data-ws-fold]');
      if (proxy) { menu.classList.remove('open'); const el = host.querySelectorAll('.ws-topbar-slot .ws-fold')[+proxy.dataset.wsFold]; if (el) el.click(); return; }
      if (e.target.closest('[data-ws-signout]')) {
        menu.classList.remove('open');
        try { await Auth.signOut(); } catch (_) {}
        location.reload();
      }
    });
    document.addEventListener('click', e => { if (host && !host.contains(e.target)) host.querySelector('.ws-menu').classList.remove('open'); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && host) host.querySelector('.ws-menu').classList.remove('open'); });

    if (!user && window.Auth && Auth.user) user = Auth.user;
    render();
  }

  window.WorkshopHeader = {
    setUser(u) { user = u && u.email ? u : null; render(); },
    refresh: render,
  };
  document.addEventListener('auth:user', e => window.WorkshopHeader.setUser(e.detail));

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
