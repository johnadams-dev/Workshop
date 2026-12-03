// ════════════════════════════════════════════════════════════════════════
// agent-hub-sample.js — Agent Hub with a made-up agent's data, no sign-in
// (agent-hub.html?sample=1; John Adams, 2026-12-02).
//
// What the iPhone app shows people who aren't signed in ("See a sample"), and
// the demo mode for Apple's App Review. Everything here is invented: no
// request goes to the server for data. Tapping a tool explains what it does
// and offers sign-in or a careers link instead of opening it; checklist
// boxes tick on the page only.
// ════════════════════════════════════════════════════════════════════════
(function () {
  const CAREERS = 'https://floridarealtorcareers.com';
  const iso = (days) => {
    const d = new Date(Date.now() + days * 86400000);
    return d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  };
  const at = (days, hour) => {
    const d = new Date(iso(days) + 'T00:00:00-05:00');
    d.setHours(d.getHours() + hour);
    return d.toISOString();
  };

  const T1 = 'sample-1', T2 = 'sample-2', T3 = 'sample-3';
  const step = (id, txn, title, party, status, extra) => Object.assign({
    progress_id: id, transaction_id: txn, progress_status: status, title, responsible_party: party,
    description: null, tool_key: null, resource_url: null, resource_label: null, requirement_type: 'required', sort_order: id.length,
  }, extra || {});

  const DATA = {
    agent: { id: 0, name: 'Jordan Sample', first_name: 'Jordan', last_name: 'Sample' },
    transactions: [
      { id: T1, property_address: '412 Riverside Dr, Ormond Beach', status: 'active_listing', represents_seller: true, represents_buyer: false,
        is_own: true, my_sides: ['seller'], my_customers: [{ role: 'seller', name: 'Pat & Chris Rivera', has_email: true }],
        portal_customers: [{ id: 's1', name: 'Pat & Chris Rivera', email: 'sample@example.com' }] },
      { id: T2, property_address: '88 Coquina Way, DeLand', status: 'under_contract', represents_seller: false, represents_buyer: true,
        is_own: true, my_sides: ['buyer'], my_customers: [{ role: 'buyer', name: 'Sam Lee', has_email: true }],
        portal_customers: [{ id: 's2', name: 'Sam Lee', email: 'sample2@example.com' }] },
      { id: T3, property_address: '2301 S Atlantic Ave #504, Daytona Beach Shores', status: 'coming_soon', represents_seller: true, represents_buyer: false,
        is_own: true, my_sides: ['seller'], my_customers: [] , portal_customers: [] },
    ],
    keyDates: [
      { label: 'Inspection period ends', date: iso(3), address: '88 Coquina Way, DeLand', source: 'broker_review' },
      { label: 'Loan approval', date: iso(12), address: '88 Coquina Way, DeLand', source: 'broker_review' },
      { label: 'Closing', date: iso(24), address: '88 Coquina Way, DeLand', source: 'broker_review' },
    ],
    checklist: [
      step('a1', T1, 'Order professional photos', 'agent', 'completed'),
      step('a2', T1, 'Make a listing video with Cameron\'s Stage', 'agent', 'pending', { resource_url: './camerons-stage.html', resource_label: 'Open Cameron\'s Stage' }),
      step('a3', T1, 'Offer dates for open houses', 'agent', 'pending', { resource_url: './open-house-listings.html', resource_label: 'Open house dates' }),
      step('a4', T1, 'Yard sign installed', 'office_coordinator', 'completed'),
      step('a5', T1, 'Listing entered in the MLS', 'office_coordinator', 'completed'),
      step('b1', T2, 'Escrow deposit received', 'office_coordinator', 'completed'),
      step('b2', T2, 'Schedule the home inspection', 'agent', 'pending'),
      step('b3', T2, 'Send the buyer the key dates', 'agent', 'completed'),
      step('c1', T3, 'Listing agreement signed', 'agent', 'completed'),
      step('c2', T3, 'Seller\'s disclosure', 'agent', 'pending'),
    ],
    openHouses: {
      [T1]: { openDates: 4, events: [{ event_id: 0, status: 'scheduled', host_id: -1, host_name: 'Taylor Brooks', starts_at: at(4, 13), ends_at: at(4, 16) }] },
      [T3]: { anytime: true, events: [] },
    },
    hostedOpenHouses: [
      { event_id: 0, property_address: '17 Harbor Light Ln, Port Orange', starts_at: at(6, 13), ends_at: at(6, 16),
        next_task: { title: 'Post the open house on social media', due_at: at(2, 10) } },
    ],
    plan: { why_text: 'Build a business that gives my family more time together.' },
    enrollment: { id: 0 },
    checkins: [{ check_in_date: iso(-5), completed: true }],
    strategies: [],
    commitmentActivities: [
      { strategy_slug: 'sphere', strategy_name: 'Sphere of Influence', strategy_icon: '🤝', is_primary: true, label: 'Personal notes or calls to past clients', hint: null, unit: 'contacts', is_monthly_target: false, target: '10' },
      { strategy_slug: 'sphere', strategy_name: 'Sphere of Influence', strategy_icon: '🤝', is_primary: true, label: 'Real Estate Reviews', hint: 'A sit-down review of a client\'s home value and plans', unit: 'meetings', is_monthly_target: false, target: '2' },
      { strategy_slug: 'open-houses', strategy_name: 'Open Houses', strategy_icon: '🏠', is_primary: false, label: 'Open houses held', hint: null, unit: 'open houses', is_monthly_target: true, target: '2' },
    ],
    complianceGaps: { untracked: [], statusMismatches: [] },
    mlsGaps: [],
    deltanetAudit: null, socialAudit: null, reviewHistory: [],
  };

  function sheet(title, body) {
    let el = document.getElementById('sample-sheet');
    if (!el) {
      el = document.createElement('div');
      el.id = 'sample-sheet';
      el.style.cssText = 'position:fixed;inset:0;z-index:2147483001;background:rgba(10,20,35,.55);display:flex;align-items:flex-end;justify-content:center';
      el.addEventListener('click', (e) => { if (e.target === el) el.remove(); });
      document.body.appendChild(el);
    }
    el.innerHTML = `<div style="background:#fff;color:#1b2430;max-width:520px;width:100%;border-radius:16px 16px 0 0;padding:22px 20px calc(22px + env(safe-area-inset-bottom,0px));font:15px/1.5 -apple-system,system-ui,sans-serif;box-shadow:0 -6px 30px rgba(0,0,0,.25)">
      <div style="font-weight:700;font-size:18px;margin-bottom:6px">${title}</div>
      <div style="color:#4b5563;margin-bottom:16px">${body}</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <a href="${CAREERS}" style="flex:1;min-width:150px;text-align:center;background:#c9a84c;color:#0f2942;font-weight:700;padding:12px;border-radius:10px;text-decoration:none">Explore a career with us</a>
        <a href="./app-home.html" style="flex:1;min-width:150px;text-align:center;background:#0f2942;color:#fff;font-weight:700;padding:12px;border-radius:10px;text-decoration:none">Agents: sign in</a>
      </div>
      <button onclick="document.getElementById('sample-sheet').remove()" style="margin-top:12px;width:100%;background:none;border:0;color:#6b7280;font:inherit;padding:8px">Keep looking around</button>
    </div>`;
  }

  // What a tool does, from the Tools & Links directory when it knows the page.
  function describe(url) {
    const page = String(url || '').replace(/^\.\//, '').replace(/[?#].*$/, '');
    const list = typeof WORKSHOP_RESOURCES !== 'undefined' ? WORKSHOP_RESOURCES : [];
    const e = list.find((r) => String(r.url || '').replace(/^\.\//, '').replace(/[?#].*$/, '') === page);
    return e ? { name: e.name, desc: e.description || '' } : null;
  }

  function intercept(e) {
    const a = e.target.closest('a[href], button');
    if (!a || a.closest('#sample-sheet') || a.closest('#sample-banner')) return;
    const href = a.getAttribute('href') || '';
    const onclick = a.getAttribute('onclick') || '';
    // Page-only controls keep working: the deal window, menus, How this works
    if (a.tagName === 'BUTTON' && !/Portal|signOut|toggleHomePage/.test(onclick)) return;
    if (a.tagName === 'A' && (!href || href.startsWith('#') || href.startsWith('javascript'))) return;
    if (/^https?:\/\/(www\.)?floridarealtorcareers\.com/i.test(href)) return;
    e.preventDefault();
    e.stopPropagation();
    const d = describe(href);
    if (/Portal/.test(onclick)) {
      sheet('Customer Portal', 'Each of your buyers and sellers gets a private page with their deal, key dates and documents — shared with one tap.');
    } else if (d) {
      sheet(d.name, `${d.desc ? d.desc + ' ' : ''}This sample can't open it — our agents sign in to use every tool.`);
    } else {
      sheet('This is a sample', 'Our agents sign in with their Adams, Cameron account to use this.');
    }
  }

  window.startSampleHub = function () {
    S.user = { name: 'Jordan Sample' };
    S.isManager = false; S.isStaff = false; S.ownAgentId = null;
    document.getElementById('preAuth').style.display = 'none';
    const chip = document.getElementById('userChip');
    if (chip) chip.style.display = 'none';

    const banner = document.createElement('div');
    banner.id = 'sample-banner';
    banner.style.cssText = 'background:#c9a84c;color:#0f2942;padding:10px 16px;font:600 14px/1.4 -apple-system,system-ui,sans-serif;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;text-align:center';
    banner.innerHTML = `<span>This is a sample Agent Hub with made-up listings and deals.</span>
      <a href="${CAREERS}" style="color:#0f2942;text-decoration:underline">Explore a career with us</a>
      <a href="./app-home.html" style="color:#0f2942;text-decoration:underline">Agents: sign in</a>`;
    document.body.insertBefore(banner, document.body.firstChild);

    document.addEventListener('click', intercept, true);
    // Checklist boxes tick on this page only
    window.toggleChecklistItem = function (progressId, txnId) {
      const c = DATA.checklist.find((x) => x.progress_id === progressId);
      if (!c) return;
      c.progress_status = c.progress_status === 'completed' ? 'pending' : 'completed';
      renderHub(0, DATA);
      if (document.getElementById('txnModal').classList.contains('open')) openTxnModal(txnId);
    };

    renderSidebar();
    renderHub(0, DATA);
    try { document.title = 'Agent Hub — sample'; } catch (e) {}
  };
})();
