// ════════════════════════════════════════════════════════════════════════
// auth.js — shared sign-in for Workshop pages (added 2026-10-18)
//
// Replaces the sign-in block each page used to carry. One Google sign-in
// gives a per-person session (POST /auth/session on mls-proxy, see
// server/auth-sessions.js); every API call then carries it as
// "Authorization: Bearer …" and the server takes the caller's identity from
// the session, not from the x-user-email header.
//
// Usage — the page keeps its own sign-in screen markup:
//
//   <script src="auth.js"></script>
//   Auth.ready({ tool: 'Floor Time',                         // Tool Usage name
//                button: document.getElementById('g-signin-btn'),
//                status: document.getElementById('auth-status') })
//     .then(user => { hideGate(); start(user); });       // { email, name, picture }
//
// Pages usable without signing in: Auth.ready({ optional: true }) resolves
// with the saved session's person or null, without prompting; call
// Auth.ready({ button }) when a feature needs an account.
//
// onSignInNeeded (optional) runs only when there's no valid session, before
// the Google button is drawn — for pages that show their sign-in screen only
// when it's needed.
//
// prompt: false draws the button without Google's One Tap pop-up, for pages
// the public also opens (our Google sign-in refuses other accounts).
//
// `tool` records the visit in the Tool Usage report (ac_activity_log) as
// part of the session check, so a page on auth.js drops its separate
// POST /log/visit script tag.
//
//   const data = await Auth.api('/floor/my-access');           // GET, JSON back
//   await Auth.api('/notices', { method: 'POST', body: {...} });
//   fetch(Auth.API + '/x', { headers: Auth.headers() });      // raw fetch
//
// Changeover: pages are moved to this file one at a time. Until all are,
// it also keeps the legacy localStorage keys (ac_proxy_key, ac_user_email,
// ac_pathfinder_session) up to date and sends the legacy headers, so going
// between moved and unmoved pages never asks anyone to sign in twice.
// Plan: server/docs/web-hosting-and-agent-app-plan.md.
// ════════════════════════════════════════════════════════════════════════

(function () {
  'use strict';

  const API = 'https://mls-proxy-975684028597.us-east1.run.app';
  const GOOGLE_CLIENT_ID = '205198562122-ruhu1eemehs3nfgss3d1jdah47m8eadf.apps.googleusercontent.com';
  const K = {
    token: 'ac_session_token',
    profile: 'ac_session_profile',
    proxyKey: 'ac_proxy_key',
    email: 'ac_user_email',
    pathfinder: 'ac_pathfinder_session',
  };

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };

  let user = null;
  let readyPromise = null;

  // Tells the page (and workshop-header.js) who is signed in: detail is
  // { email, name, picture }, or null after signing out.
  function announce(profile) {
    try { document.dispatchEvent(new CustomEvent('auth:user', { detail: profile || null })); } catch {}
  }

  function readProfile() {
    try { return JSON.parse(store.get(K.profile) || 'null'); } catch { return null; }
  }

  // Legacy keys for pages not yet on auth.js.
  function writeLegacy(profile, proxyKey) {
    if (proxyKey) store.set(K.proxyKey, proxyKey);
    store.set(K.email, profile.email);
    store.set(K.pathfinder, JSON.stringify({
      email: profile.email, name: profile.name, picture: profile.picture,
      exp: Date.now() + 8 * 3600 * 1000,
    }));
  }

  function clearAll() {
    Object.values(K).forEach(store.del);
    user = null;
    readyPromise = null; // the next Auth.ready() signs in afresh
  }

  function headers(extra) {
    const h = { 'Content-Type': 'application/json' };
    const token = store.get(K.token);
    if (token) h.Authorization = 'Bearer ' + token;
    // Changeover: routes still on the legacy check need these.
    const key = store.get(K.proxyKey);
    if (key) h['x-proxy-key'] = key;
    if (user) h['x-user-email'] = user.email;
    return Object.assign(h, extra || {});
  }

  async function api(path, opts) {
    opts = opts || {};
    const r = await fetch(API + path, {
      method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'),
      headers: headers(opts.headers),
      body: opts.body === undefined ? undefined
        : (typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body)),
    });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && store.get(K.token)) {
      // Session expired or revoked: back to the sign-in screen.
      clearAll();
      location.reload();
    }
    if (!r.ok) {
      const err = new Error(data.error || r.statusText || ('HTTP ' + r.status));
      err.status = r.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  // Checks a stored session with the server. Returns the profile or null.
  // `tool` also records this page visit in the Tool Usage report.
  async function checkSession(tool) {
    if (!store.get(K.token)) return null;
    try {
      const q = tool ? '?tool=' + encodeURIComponent(tool) : '';
      const r = await fetch(API + '/auth/me' + q, { headers: headers() });
      if (r.status === 401) { clearAll(); return null; }
      if (!r.ok) return readProfile(); // server hiccup: trust what we have
      const me = await r.json();
      const profile = { email: me.email, name: me.name, picture: me.picture };
      store.set(K.profile, JSON.stringify(profile));
      writeLegacy(profile, me.proxyKey);
      return profile;
    } catch {
      return readProfile(); // offline: let the page try
    }
  }

  function loadGoogle() {
    return new Promise((resolve) => {
      if (window.google?.accounts?.id) return resolve();
      if (!document.querySelector('script[src*="accounts.google.com/gsi/client"]')) {
        const s = document.createElement('script');
        s.src = 'https://accounts.google.com/gsi/client';
        s.async = true;
        document.head.appendChild(s);
      }
      const t = setInterval(() => {
        if (window.google?.accounts?.id) { clearInterval(t); resolve(); }
      }, 100);
    });
  }

  // button / status may be elements or functions returning one (for pages
  // that build their sign-in screen in onSignInNeeded).
  const el = x => (typeof x === 'function' ? x() : x);
  function setStatus(status, text) { const e = el(status); if (e) e.textContent = text; }

  // Inside the phone app (agent-app repo, Capacitor; iPhone and Android) Google
  // blocks its web sign-in, so the app's native Google sign-in gives the ID token
  // instead. On Android the token's audience is the web client (GOOGLE_CLIENT_ID);
  // Google checks the app's package and signing key against the Android client.
  const IOS_CLIENT_ID = '205198562122-t5095la0lqq9rd2mj9ip8vf8680kvkcc.apps.googleusercontent.com';
  function nativeApp() {
    try { return !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()); } catch { return false; }
  }
  // 'ios' or 'android' inside the app (the session's platform), else 'web'
  function appPlatform() {
    try { return nativeApp() ? (Capacitor.getPlatform() === 'android' ? 'android' : 'ios') : 'web'; } catch { return 'web'; }
  }
  function socialLogin() {
    try { return window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.SocialLogin; } catch { return null; }
  }
  let nativeInit = null;
  function initNative() {
    const sl = socialLogin();
    if (!sl) return Promise.reject(new Error('This version of the app can’t sign in. Please update it.'));
    if (!nativeInit) {
      nativeInit = sl.initialize({
        google: { iOSClientId: IOS_CLIENT_ID, iOSServerClientId: GOOGLE_CLIENT_ID, webClientId: GOOGLE_CLIENT_ID,
                  mode: 'online', hostedDomain: 'adamscameron.com', skipAuthOnlyAuthorizationAfterSignIn: true },
      }).catch(e => { nativeInit = null; throw e; });
    }
    return nativeInit;
  }

  // Exchanges a Google ID token for a Workshop session.
  async function startSession(idToken, platform, opts) {
    const r = await fetch(API + '/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken, platform, tool: opts.tool || null }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const err = new Error(data.error || 'Sign-in failed. Please try again.');
      err.fromServer = true; // shown as it is
      throw err;
    }
    const profile = { email: data.email, name: data.name, picture: data.picture };
    store.set(K.token, data.sessionToken);
    store.set(K.profile, JSON.stringify(profile));
    writeLegacy(profile, data.proxyKey);
    try { sessionStorage.setItem('ac_unlocked', String(Date.now())); } catch {} // just signed in: no Face ID right away
    return profile;
  }

  function signInNative(opts) {
    return new Promise((resolve) => {
      const go = async () => {
        setStatus(opts.status, 'Signing in…');
        try {
          await initNative();
          // Android's plugin refuses a scopes list (email and profile come anyway)
          const options = appPlatform() === 'android' ? {} : { scopes: ['email', 'profile'] };
          const res = await socialLogin().login({ provider: 'google', options });
          const idToken = res && res.result && res.result.idToken;
          if (!idToken) throw new Error('Google didn’t return a sign-in. Please try again.');
          resolve(await startSession(idToken, appPlatform(), opts));
        } catch (e) {
          const msg = String((e && e.message) || e || '');
          if (/cancel/i.test(msg)) setStatus(opts.status, 'Sign in with your @adamscameron.com account.');
          else setStatus(opts.status, e && e.fromServer ? msg : 'Sign-in error: ' + msg);
        }
      };
      const button = el(opts.button);
      if (button) {
        button.innerHTML = '';
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = 'Sign in with Google';
        b.style.cssText = 'font:600 16px -apple-system,system-ui,sans-serif;padding:11px 22px;border-radius:8px;'
          + 'border:1px solid #c8ccd2;background:#fff;color:#1f1f1f;cursor:pointer';
        b.addEventListener('click', go);
        button.appendChild(b);
      }
      setStatus(opts.status, 'Sign in with your @adamscameron.com account.');
    });
  }

  // Shows Google sign-in in opts.button and resolves once signed in.
  function signIn(opts) {
    if (opts.onSignInNeeded) opts.onSignInNeeded();
    if (nativeApp()) return signInNative(opts);
    return new Promise((resolve) => {
      loadGoogle().then(() => {
        google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          // Offer the company account first (like AccountChooser?hd=):
          // Google's chooser and One Tap list adamscameron.com accounts.
          // The server still refuses any other domain (/auth/session).
          hd: 'adamscameron.com',
          auto_select: true,
          callback: async (cred) => {
            setStatus(opts.status, 'Signing in…');
            try {
              resolve(await startSession(cred.credential, 'web', opts));
            } catch (e) {
              setStatus(opts.status, e.fromServer ? e.message : 'Sign-in error: ' + e.message);
            }
          },
        });
        // Only reached when there's no session, so One Tap is wanted here
        // (see "Always gate google.accounts.id.prompt()" in CLAUDE.md).
        if (opts.prompt !== false) google.accounts.id.prompt();
        const button = el(opts.button);
        if (button) {
          google.accounts.id.renderButton(button, {
            theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular',
          });
        }
        setStatus(opts.status, 'Sign in with your @adamscameron.com account.');
      });
    });
  }

  // ── App notifications (iPhone app; server push.js; 2026-12-03) ──────────
  // Once someone is signed in inside the app: ask iOS for permission (only the
  // first time — iOS remembers the answer), register this phone's token with
  // the server for that person, and re-send it at most weekly. A tapped
  // notification opens its page. Signing out stops notifications to the phone.
  const PUSH_KEY = 'ac_push_device';
  function pushPlugin() {
    try { return nativeApp() && Capacitor.Plugins && Capacitor.Plugins.PushNotifications; } catch { return null; }
  }
  let pushStarted = false;
  function setupPush() {
    const pn = pushPlugin();
    if (!pn || pushStarted || !store.get(K.token) || !user) return;
    pushStarted = true;
    (async () => {
      try {
        let perm = await pn.checkPermissions();
        if (/^prompt/.test(perm.receive)) perm = await pn.requestPermissions();
        if (perm.receive !== 'granted') return;
        await pn.addListener('registration', async (t) => {
          const token = t && t.value;
          if (!token) return;
          let saved = {};
          try { saved = JSON.parse(store.get(PUSH_KEY) || '{}'); } catch {}
          if (saved.token === token && saved.email === user.email && Date.now() - (saved.at || 0) < 7 * 864e5) return;
          const r = await fetch(API + '/push/devices', { method: 'POST', headers: headers(), body: JSON.stringify({ token, platform: appPlatform() }) });
          if (r.ok) store.set(PUSH_KEY, JSON.stringify({ token, email: user.email, at: Date.now() }));
        });
        await pn.addListener('registrationError', (e) => console.warn('[push] registration:', e && e.error));
        await pn.register();
      } catch (e) { console.warn('[push]', e && e.message); }
    })();
  }
  // A tapped notification opens its page (only pages on our own site)
  (function () {
    const pn = pushPlugin();
    if (!pn) return;
    try {
      pn.addListener('pushNotificationActionPerformed', (a) => {
        const url = a && a.notification && a.notification.data && a.notification.data.url;
        if (url && /^https:\/\/(www\.)?johnadams\.org\//.test(url)) location.href = url;
      });
      // While the app is open iOS doesn't show it (2026-12-03, John's test), so
      // draw our own banner at the top; tapping it opens the notification's page.
      pn.addListener('pushNotificationReceived', (n) => {
        const url = n && n.data && n.data.url;
        const b = document.createElement('div');
        b.setAttribute('role', 'alert');
        b.style.cssText = 'position:fixed;left:10px;right:10px;top:calc(10px + env(safe-area-inset-top,0px));z-index:2147483001;'
          + 'background:#0f2942;color:#fff;border:1px solid #c9a84c;border-radius:14px;padding:12px 14px;'
          + 'font:15px/1.35 -apple-system,system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);cursor:pointer;'
          + 'transition:opacity .3s,transform .3s;transform:translateY(-8px);opacity:0';
        const t = document.createElement('div'); t.style.fontWeight = '700'; t.textContent = (n && n.title) || 'Adams Cameron Workshop';
        const m = document.createElement('div'); m.style.opacity = '.85'; m.textContent = (n && n.body) || '';
        b.append(t, m);
        const close = () => { b.style.opacity = '0'; setTimeout(() => b.remove(), 300); };
        b.addEventListener('click', () => {
          close();
          if (url && /^https:\/\/(www\.)?johnadams\.org\//.test(url)) location.href = url;
        });
        document.body.appendChild(b);
        requestAnimationFrame(() => { b.style.opacity = '1'; b.style.transform = 'none'; });
        setTimeout(close, 6000);
      });
    } catch {}
  })();
  // ── Android's Back button (2026-12-05) ───────────────────────────────────
  // Goes back a page like a browser; on the first page it puts the app in the
  // background instead of closing it. Registered once per page load.
  if (appPlatform() === 'android') {
    try {
      Capacitor.Plugins.App.addListener('backButton', (e) => {
        if (e && e.canGoBack) history.back();
        else Capacitor.Plugins.App.minimizeApp();
      });
    } catch {}
  }

  // ── Face ID lock (iPhone app; 2026-12-03) ─────────────────────────────────
  // Signed in inside the app: Face ID — or the phone's passcode — opens it when
  // it starts, and again after 5 minutes away. Moving between pages doesn't ask
  // (sessionStorage lasts while the app runs). A phone with no Face ID, Touch ID
  // or passcode set up, or an app build without the plugin, isn't locked.
  const LOCK_AFTER_MS = 5 * 60e3;
  const sess = {
    get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch {} },
  };
  function biometric() {
    try { return nativeApp() && Capacitor.Plugins && Capacitor.Plugins.NativeBiometric; } catch { return null; }
  }
  let lockEl = null, unlocking = false;
  function showLock() {
    if (lockEl) return;
    lockEl = document.createElement('div');
    lockEl.style.cssText = 'position:fixed;inset:0;z-index:2147483002;background:#0f2942;color:#fff;display:flex;flex-direction:column;'
      + 'align-items:center;justify-content:center;gap:14px;font:16px -apple-system,system-ui,sans-serif;text-align:center;padding:24px';
    lockEl.innerHTML = '<img src="/images/apple-touch-icon-plain.png" alt="" style="width:72px;height:72px;border-radius:16px;background:#fff">'
      + '<div style="font-weight:700;font-size:20px">Adams Cameron Workshop</div>'
      + '<div data-lock-msg style="opacity:.8">Locked</div>'
      + '<button type="button" data-lock-btn style="font:600 16px -apple-system,system-ui,sans-serif;padding:12px 28px;border-radius:10px;border:0;background:#c9a84c;color:#0f2942">Unlock</button>';
    (document.body || document.documentElement).appendChild(lockEl);
    lockEl.querySelector('[data-lock-btn]').addEventListener('click', unlock);
  }
  function hideLock() { if (lockEl) { lockEl.remove(); lockEl = null; } }
  async function unlock() {
    const bio = biometric();
    if (!bio) { hideLock(); return; }
    if (unlocking) return;
    unlocking = true;
    try {
      await bio.verifyIdentity({ reason: 'Unlock the Workshop', title: 'Unlock the Workshop', useFallback: true });
      sess.set('ac_unlocked', String(Date.now()));
      sess.set('ac_away', '');
      hideLock();
    } catch {
      const m = lockEl && lockEl.querySelector('[data-lock-msg]');
      if (m) m.textContent = 'Tap Unlock to try again.';
    } finally { unlocking = false; }
  }
  async function lockIfNeeded() {
    const bio = biometric();
    if (!bio || !store.get(K.token)) return;
    const away = Number(sess.get('ac_away') || 0);
    if (sess.get('ac_unlocked') && !(away && Date.now() - away > LOCK_AFTER_MS)) return;
    showLock(); // cover the page at once; taken away if this phone can't lock
    try {
      const a = await bio.isAvailable({ useFallback: true });
      if (!a || !a.isAvailable) { sess.set('ac_unlocked', String(Date.now())); hideLock(); return; }
    } catch { hideLock(); return; }
    unlock();
  }
  if (biometric()) {
    lockIfNeeded();
    try {
      Capacitor.Plugins.App.addListener('appStateChange', (s) => {
        if (!s.isActive) { if (!lockEl) sess.set('ac_away', String(Date.now())); }
        else lockIfNeeded();
      });
    } catch {}
  }

  async function forgetPushDevice() {
    let saved = {};
    try { saved = JSON.parse(store.get(PUSH_KEY) || '{}'); } catch {}
    if (!saved.token) return;
    try { await fetch(API + '/push/devices', { method: 'DELETE', headers: headers(), body: JSON.stringify({ token: saved.token }) }); } catch {}
    store.del(PUSH_KEY);
  }

  // Resolves with { email, name, picture } once the person is signed in.
  // With { optional: true } it never prompts: it resolves with the saved
  // session's person, or null — for pages usable without signing in, which
  // call Auth.ready({ button }) later, when a feature needs an account.
  function ready(opts) {
    opts = opts || {};
    if (opts.optional) {
      if (readyPromise) return readyPromise;
      return checkSession(opts.tool).then(profile => {
        if (profile) { user = profile; readyPromise = Promise.resolve(profile); setupPush(); announce(profile); }
        return profile;
      });
    }
    if (!readyPromise) {
      readyPromise = checkSession(opts.tool)
        .then(profile => profile || signIn(opts))
        .then(profile => { user = profile; setupPush(); announce(profile); return profile; });
    }
    return readyPromise;
  }

  // Takes on a sign-in the server granted another way — e.g. the texted
  // check-in link (GET /checkin/auth/:token returns the same shape as
  // POST /auth/session). Replaces any saved session; call Auth.ready()
  // afterwards to confirm it. Without a sessionToken (server fell back),
  // only the legacy keys are set.
  function adopt(data) {
    const profile = { email: String(data.email || '').toLowerCase(), name: data.name || '', picture: data.picture || null };
    if (data.sessionToken) store.set(K.token, data.sessionToken); else store.del(K.token);
    store.set(K.profile, JSON.stringify(profile));
    writeLegacy(profile, data.proxyKey);
    user = profile;
    readyPromise = null;
    announce(profile);
    return profile;
  }

  async function signOut() {
    await forgetPushDevice();
    try { await fetch(API + '/auth/sign-out', { method: 'POST', headers: headers() }); } catch {}
    clearAll();
    try { google.accounts.id.disableAutoSelect(); } catch {}
    if (nativeApp() && socialLogin()) {
      try { await initNative(); await socialLogin().logout({ provider: 'google' }); } catch {}
    }
    announce(null);
  }

  window.Auth = {
    API,
    ready,
    api,
    headers,
    adopt,
    signOut,
    get hasSession() { return !!store.get(K.token); },
    get user() { return user; },
    get email() { return user ? user.email : ''; },
    get proxyKey() { return store.get(K.proxyKey) || ''; },
  };
})();

// The Back button for pages opened as a home-screen app (app-back.js, 2026-11-22),
// loaded from here so every page on auth.js has it.
(function () {
  if (window.__appBack || document.querySelector('script[src$="app-back.js"]')) return;
  const s = document.createElement('script');
  s.src = (document.currentScript && document.currentScript.src ? new URL('app-back.js', document.currentScript.src).href : 'app-back.js');
  s.defer = true;
  document.head.appendChild(s);
})();
