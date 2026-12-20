/* First-party, privacy-minimized TapeDeck usage metrics. Never send credentials, dates or URLs. */
(() => {
  'use strict';
  const PROD = 'https://timedeck-api.onrender.com';
  const uidKey = 'tdtm_uid_v1', sidKey = 'tdtm_sid_v1', testKey = 'tdtm_analytics_test';
  const allowed = new Set(['page_view','service_selected','youtube_playback','youtube_open','youtube_share','youtube_player_error','auth_start','auth_success','auth_error']);
  const idPattern = /^[a-zA-Z0-9_-]{8,80}$/;
  const newId = () => crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2,'0')).join('');
  function optedOut() {
    try { return localStorage.getItem('analytics_opt_out') === 'true' || navigator.globalPrivacyControl === true || navigator.doNotTrack === '1'; }
    catch { return true; }
  }
  function isTrusted(api) {
    try { return new URL(api).origin === PROD; } catch { return false; }
  }
  function channel() {
    const params = new URLSearchParams(location.search);
    if (params.has('utm_source') || params.has('utm_campaign')) return 'campaign';
    try {
      if (!document.referrer) return 'direct';
      const host = new URL(document.referrer).hostname.toLowerCase();
      if (host === location.hostname) return 'direct';
      if (/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(host)) return 'search';
      if (/(^|\.)(facebook\.com|instagram\.com|reddit\.com|linkedin\.com|tiktok\.com|x\.com|twitter\.com|t\.co|youtube\.com)$/.test(host)) return 'social';
      return 'referral';
    } catch { return 'direct'; }
  }
  function session() {
    let user = localStorage.getItem(uidKey);
    if (!idPattern.test(user || '')) { user = newId(); localStorage.setItem(uidKey, user); }
    const now = Date.now();
    let s;
    try { s = JSON.parse(localStorage.getItem(sidKey) || 'null'); } catch {}
    if (!s || !idPattern.test(s.id || '') || !Number.isFinite(s.last) || now - s.last > 30*60*1000 || now < s.last) {
      s = { id:newId(), channel:channel() };
    }
    s.last = now;
    if (!['direct','search','social','referral','campaign'].includes(s.channel)) s.channel = channel();
    localStorage.setItem(sidKey, JSON.stringify(s));
    return {user, session:s};
  }
  try {
    const mode = new URLSearchParams(location.search).get('analytics_test');
    if (mode === '1') localStorage.setItem(testKey,'true');
    if (mode === '0') localStorage.removeItem(testKey);
  } catch {}
  const override = new URLSearchParams(location.search).get('api');
  const api = override || PROD;
  function context(target = api) {
    if (optedOut() || !isTrusted(target)) return {opt_out:true};
    try {
      const s = session();
      return {anon_user_id:s.user,session_id:s.session.id,test:localStorage.getItem(testKey)==='true'};
    } catch { return {opt_out:true}; }
  }
  async function track(event, props = {}) {
    if (!allowed.has(event)) return;
    const meta = context();
    if (meta.opt_out) return;
    try {
      await fetch(PROD+'/v1/events', {method:'POST', headers:{'Content-Type':'application/json'},
        keepalive:true, body:JSON.stringify({v:2,event,event_id:newId(),...meta,props})});
    } catch { /* Music should always work even if analytics fails. */ }
  }
  window.TDTM = {track,context};
  function pageView() {
    const page = location.pathname === '/' || /\/index\.html$/.test(location.pathname) ? 'home' : 'app';
    const device = (navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')) ? 'mobile' : 'desktop';
    if (!optedOut() && isTrusted(api)) {
      try { track('page_view',{page,device,channel:session().session.channel}); } catch {}
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',pageView,{once:true});
  else pageView();
})();
