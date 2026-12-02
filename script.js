
// ===== Android Back Button सपोर्ट — Dashboard कडे परत नेण्यासाठी (V19.28) =====
// Android App मध्ये MainActivity च्या onBackPressed() मधून हे function call करा:
//   webView.evaluateJavascript("window.androidBackPressed && window.androidBackPressed()", null);
// ते 'true' परत केल्यास आतल्या आतच Dashboard वर गेले (App बंद करू नका),
// 'false' परत केल्यास पान आधीच मुख्य/Dashboard वर आहे (तेव्हा App बंद करा किंवा Exit विचारा).
window.androidBackPressed = function() {
  try {
    if (!currentUser) return false; // Login पानावर असल्यास App लाच निर्णय घेऊ द्या
    var home = defaultPageForRole(currentUser.role);
    var activePage = document.querySelector('.page.active');
    var activeId = activePage ? activePage.id.replace('pg-','') : '';
    if (activeId !== home) {
      showPage(home);
      return true;
    }
    // Teacher च्या बाबतीत मुख्य पानावर असतानाही आतला Tab डॅशबोर्ड नसल्यास तो आधी बदला
    if (currentUser.role === 'teacher') {
      var activeTab = document.querySelector('.tch-tabbtn.active');
      var tabName = activeTab ? activeTab.getAttribute('data-tch') : '';
      if (tabName && tabName !== 'dash') {
        tchShowTab('dash');
        return true;
      }
    }
    return false; // आधीच मुख्य पानावर — App ला Exit करू द्या
  } catch (e) {
    return false;
  }
};



// URL persistence
var DEFAULT_SHEETS_URL = 'https://script.google.com/macros/s/AKfycbxnaFP2Jf5sMLKnZ3ygWZf1uqJq9rzEUMvhysOuBhs1TI8iUck_RqSWeacmh8jD2HONIg/exec';

// =====================================================
// 🔐 LOGIN + ROLE PERMISSIONS
// =====================================================
var AUTH_USERS = {
  user_1: { password: 'Pass@1234', role: 'master', label: 'Master User' },
  user_2: { password: 'Pass@1234', role: 'deo', label: 'DEO User' },
  user_3: { password: 'Pass@1234', role: 'cert', label: 'Certificate User' },
  user_s: { password: 'Super@1234', role: 'super', label: 'Super Master User' },
  teacher_1: { password: 'Pass@1234', role: 'teacher', label: 'वर्ग शिक्षक', assignedClass: '7th|अ' }
};
var currentUser = null;
var VALID_ROLES = ['super','master','deo','cert','teacher','peon','staff'];
function normRole(r) { return String(r == null ? '' : r).trim().toLowerCase(); }
// V19.36: Server-side Login (Token). Server वर setSuperCredentials + enableAuthEnforcement झाल्यावर हे false करा —
// तेव्हा browser मधील hardcoded/Sheet मधून आलेले Password पूर्णपणे बंद होतात.
var ALLOW_LEGACY_LOGIN = false;
if (!ALLOW_LEGACY_LOGIN) AUTH_USERS = {};   // V19.52: जुना Login बंद असताना hardcoded Password runtime मध्ये राहत नाहीत
var SESSION_KEY = 'sgs_session_v2';
function tokenQS() { return (currentUser && currentUser.token) ? '&token=' + encodeURIComponent(currentUser.token) : ''; }
function attachToken(params) { if (currentUser && currentUser.token) params.token = currentUser.token; return params; }

// =====================================================================
// ===== V19.61 (अ-४) — वापरकर्त्यांच्या फोनवरील त्रुटींची नोंद =====
// window.onerror + unhandledrejection + jsonp timeout/Save अपयश (संख्या). गोपनीयता: पाठवण्यापूर्वी scrub (फोन/Reg No/ईमेल/URL-query काढले).
// पुनरावृत्ती रोखणे: समान संदेश सत्रात एकदाच; प्रति मिनिट CERR_PER_MIN; प्रति सत्र CERR_PER_SESSION. रांग localStorage मध्ये (जास्तीत जास्त CERR_MAX_QUEUE).
// फक्त Token असलेल्या सत्रातच पाठवतो (ऑफलाइन सत्रात नाही); अपयश आल्यास exponential backoff; त्रुटी-नोंदीमुळे स्वतः त्रुटी निर्माण होऊ नये (_cerr.busy / try-catch).
// =====================================================================
var CERR_KEY = 'sgs_errq_v1';
var CERR_MAX_QUEUE = 50, CERR_PER_MIN = 5, CERR_PER_SESSION = 30, CERR_FLUSH_MS = 60000, CERR_URL_BUDGET = 4800;
var _cerr = {seen: {}, minStart: 0, minN: 0, total: 0, dropped: 0, busy: false, sending: false, nextTry: 0, fails: 0, counters: {}};
function cerrScrub(v, max) {
  var t = String(v === null || v === undefined ? '' : v);
  t = t.replace(/https?:\/\/[^\s)'"]+/g, function(u) { return u.split('?')[0].split('#')[0].replace(/\/macros\/s\/[^\/]+/, '/macros/s/<id>'); })
       .replace(/[\w.+\-]+@[\w\-]+\.[\w.\-]+/g, '<email>')
       .replace(/\b(regNo|reg_no|studentId|mobile|phone|aadhar|aadhaar|username|password|token)\s*[=:]\s*[^\s&,;"')]+/gi, '$1=<x>')
       .replace(/(?:\d[ \-]?){6,}/g, '<num>');
  return t.length > max ? t.slice(0, max) : t;
}
function cerrUA() {
  var u = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  var os = (u.match(/(Android [\d.]+|iPhone OS [\d_]+|Windows NT [\d.]+|Mac OS X [\d_]+|Linux)/) || [''])[0];
  var br = (u.match(/(?:Chrome|Firefox|Version)\/\d+/) || [''])[0];
  return (os + ' ' + br + (/; wv\)/.test(u) ? ' wv' : '')).trim().slice(0, 60);
}
function cerrPage() { try { var a = document.querySelector('.page.active'); return a ? a.id.replace(/^pg-/, '') : ''; } catch (e) { return ''; } }
function cerrLoad() { try { var q = JSON.parse(localStorage.getItem(CERR_KEY) || '[]'); return Array.isArray(q) ? q : []; } catch (e) { return []; } }
function cerrStore(q) { try { localStorage.setItem(CERR_KEY, JSON.stringify(q.slice(-CERR_MAX_QUEUE))); } catch (e) {} }
function cerrEnqueue(ent) {
  var q = cerrLoad();
  q.push({id: ent.id, by: (currentUser ? currentUser.username : ''), t: ent.t, m: ent.m, s: ent.s, c: ent.c, v: ent.v, pg: ent.pg, ua: ent.ua, ts: ent.ts});
  cerrStore(q);
}
function cerrCapture(type, msg, stack) {
  if (_cerr.busy) return;
  _cerr.busy = true;
  try {
    var m = cerrScrub(msg || 'Unknown error', 300), st = cerrScrub(stack || '', 500);
    var key = type + '|' + m.slice(0, 120) + '|' + (st.split('\n')[0] || '').slice(0, 80);
    var prev = _cerr.seen[key];
    if (prev) {   // समान संदेश — सत्रात एकदाच पाठवला जातो; रांगेत अजून असेल तर फक्त संख्या वाढते
      if (!prev.sent) { var q = cerrLoad(); for (var i = 0; i < q.length; i++) if (q[i].id === prev.id) { q[i].c = (q[i].c || 1) + 1; break; } cerrStore(q); }
      return;
    }
    var now = Date.now();
    if (now - _cerr.minStart > 60000) { _cerr.minStart = now; _cerr.minN = 0; }
    if (_cerr.minN >= CERR_PER_MIN || _cerr.total >= CERR_PER_SESSION) { _cerr.dropped++; return; }
    _cerr.minN++; _cerr.total++;
    var ent = _cerr.seen[key] = {id: 'e' + now.toString(36) + Math.random().toString(36).slice(2, 6), t: type, m: m, s: st, c: 1, v: (typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''), pg: cerrPage(), ua: cerrUA(), ts: now, sent: false};
    cerrEnqueue(ent);
    setTimeout(cerrFlush, 5000);
  } catch (e) { /* त्रुटी-नोंद स्वतः कधीही त्रुटी निर्माण करणार नाही */ } finally { _cerr.busy = false; }
}
function cerrCount(kind, action) { try { var k = kind + ':' + (action || ''); _cerr.counters[k] = (_cerr.counters[k] || 0) + 1; } catch (e) {} }
function cerrNoteResult(act, r) { try { if (act === 'logClientErrors') return; if (r && r.status === 'timeout') cerrCount('timeout', act); } catch (e) {} }
function cerrCountersToQueue() {   // जमा झालेल्या timeout/Save-अपयश संख्या → रांगेत (एकूण सत्र-मर्यादा पाळून)
  try {
    var keys = Object.keys(_cerr.counters);
    for (var i = 0; i < keys.length; i++) {
      if (_cerr.total >= CERR_PER_SESSION) { _cerr.counters = {}; return; }
      var k = keys[i], n = _cerr.counters[k]; if (!n) continue;
      _cerr.total++;
      cerrEnqueue({id: 'k' + Date.now().toString(36) + i, t: 'count', m: k, s: '', c: n, v: (typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''), pg: cerrPage(), ua: cerrUA(), ts: Date.now()});
    }
    _cerr.counters = {};
  } catch (e) {}
}
function cerrFlush() {
  try {
    if (_cerr.sending) return;
    if (!currentUser || !currentUser.token || currentUser.offline) return;                   // फक्त Token असलेल्या (ऑनलाइन) सत्रात
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (Date.now() < _cerr.nextTry) return;
    cerrCountersToQueue();
    var me = currentUser.username, mine = cerrLoad().filter(function(x) { return x.by === me; });
    if (!mine.length) return;
    var batch = [], len = 0;
    for (var i = 0; i < mine.length && batch.length < 10; i++) {
      var it = {t: mine[i].t, m: mine[i].m, s: mine[i].s, c: mine[i].c, v: mine[i].v, pg: mine[i].pg, ua: mine[i].ua};
      var l = encodeURIComponent(JSON.stringify(it)).length + 3;
      if (batch.length && len + l > CERR_URL_BUDGET) break;
      batch.push(it); len += l; mine[i]._b = true;
    }
    var ids = {}; mine.forEach(function(x) { if (x._b) ids[x.id] = 1; });
    _cerr.sending = true;
    jsonpRequest({action: 'logClientErrors', errors: JSON.stringify(batch)}, function(r) {
      try {
        _cerr.sending = false;
        if (r && r.status === 'ok') {
          cerrStore(cerrLoad().filter(function(x) { return !ids[x.id]; }));
          Object.keys(_cerr.seen).forEach(function(k) { if (ids[_cerr.seen[k].id]) _cerr.seen[k].sent = true; });
          _cerr.fails = 0; _cerr.nextTry = 0;
          if (cerrLoad().some(function(x) { return x.by === me; })) setTimeout(cerrFlush, 2000);
        } else {
          _cerr.fails++; _cerr.nextTry = Date.now() + Math.min(30 * 60000, 60000 * Math.pow(2, _cerr.fails));   // 2, 4, 8… मिनिटे (कमाल ३०)
        }
      } catch (e) { _cerr.sending = false; }
    });
  } catch (e) { _cerr.sending = false; }
}
(function cerrInit() {
  try {
    window.addEventListener('error', function(ev) {
      try { cerrCapture('error', ev && (ev.message || (ev.error && ev.error.message)), (ev && ev.error && ev.error.stack) || (ev && ev.filename ? 'at ' + ev.filename + ':' + ev.lineno + ':' + ev.colno : '')); } catch (e) {}
    });
    window.addEventListener('unhandledrejection', function(ev) {
      try { var rs = ev && ev.reason; cerrCapture('promise', rs && (rs.message || String(rs)), rs && rs.stack); } catch (e) {}
    });
    window.addEventListener('online', function() { setTimeout(cerrFlush, 3000); });
    setInterval(cerrFlush, CERR_FLUSH_MS);
  } catch (e) {}
})();
var _authExpiredHandled = false;
function handleAuthExpired() {
  if (_authExpiredHandled || !currentUser) return;
  _authExpiredHandled = true;
  try { showCacheToast('🔒 Session संपले — कृपया पुन्हा Login करा.', '#5a2020', '#ffb0b0'); } catch (e) {}
  logoutUser({keepOffline: true});   // V19.60.1: Token संपला = सत्र संपले, पण ऑफलाइन Login व जतन माहिती राहते
  setTimeout(function() { _authExpiredHandled = false; }, 2000);
}
var USER_ALLOWED_PAGES = {
  master: ['dashboard','student','lc','bonafide','attendance','salarycert','staffleave','search','history','users','profile','stats','maintenance','classinfo','report','attanalytics','earlyleave','scholarship','teacherlist','archive','help'],
  deo:    ['student','salarycert','staffleave','search','history','users','profile','teacherlist','help'],
  cert:   ['dashboard','student','lc','bonafide','attendance','salarycert','staffleave','search','history','users','profile','stats','maintenance','classinfo','report','attanalytics','earlyleave','scholarship','teacherlist','archive','help'],
  super:  ['dashboard','student','lc','bonafide','attendance','salarycert','staffleave','search','history','users','profile','stats','maintenance','classinfo','report','superadmin','attanalytics','earlyleave','scholarship','teacherlist','archive','dataqc','help'],
  teacher:['teacher','salarycert','staffleave','profile','report','earlyleave','scholarship','users','help'],
  peon:   ['search','profile','earlyleave','salarycert','staffleave','teacherlist','users','help'],   // शिपाई: विद्यार्थी शोध, प्रोफाइल, घरी जाणाऱ्यांची मार्क-आउट यादी, स्वतःचा पगार दाखला व रजा नोंदवही
  staff:  ['salarycert','staffleave','users','help']   // इतर कर्मचारी: स्वतःचा पगार दाखला, रजा नोंदवही व पासवर्ड बदल
};
var CERT_EDITABLE_FIELDS = {
  bf: ['bf_regNo','bf_stxt2','bf_stxt57','bf_stxt3','bf_stxt3_sel','bf_stxt6'],
  at: ['at_regNo','at_stxt2','at_stxt57','at_stxt3','at_stxt3_sel','at_stxt16','at_stxt17','at_stxt5','at_stxt6','at_stxt14']
};

function defaultPageForRole(role) {
  if (role === 'deo') return 'student';
  if (role === 'teacher') return 'teacher';
  if (role === 'peon') return 'earlyleave';
  if (role === 'staff') return 'salarycert';
  return 'dashboard';
}

// ===== USER MANAGEMENT PRO (V19.9): Users sheet मधून AUTH_USERS sync करा =====
function syncRemoteUsers(onDone) {
  var url = getUrl();
  if (!url) { if (onDone) onDone(); return; }
  if (!ALLOW_LEGACY_LOGIN) { jsonpRequest({action:'ping'}, function() { if (onDone) onDone(); }); return; } // Token मोडमध्ये Password browser कडे येतच नाहीत — फक्त सर्व्हर जागा करा
  var cb = 'usersCb_' + Date.now() + '_' + Math.floor(Math.random()*10000);
  var done = false;
  function finish() {
    if (done) return;
    done = true;
    delete window[cb];
    if (onDone) onDone();
  }
  window[cb] = function(r) {
    if (r && r.status === 'ok' && r.data) {
      r.data.forEach(function(u) {
        AUTH_USERS[u.username] = { password: u.password, role: normRole(u.role), label: u.label, assignedClass: u.assignedClass || '' };
      });
    }
    finish();
  };
  var s = document.createElement('script');
  s.src = url + '?action=getUsers&callback=' + cb + tokenQS() + '&t=' + Date.now();
  s.onerror = finish;
  document.head.appendChild(s);
  setTimeout(finish, 8000); // Apps Script Cold-start खूप वेळ घेतल्यास वाट न पाहता पुढे जा
}
function applyTeacherClassInfo() {
  if (!currentUser || currentUser.role !== 'teacher') return;
  var raw = (currentUser.assignedClass || '').toString();
  var parts = raw.split('|');
  currentUser.iyatta = parts[0] || '';
  currentUser.tukdi = parts[1] || '';
}

function initAuth() {
  // V19.36: Token session पुनर्स्थापना
  try {
    var sess = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    if (sess && sess.offline && sess.exp > Date.now() && OFF_ROLES.indexOf(normRole(sess.role)) !== -1) {   // V19.60.1: ऑफलाइन सत्र (नवीन Token नाही)
      currentUser = { username: sess.username, role: normRole(sess.role), label: sess.label, assignedClass: sess.assignedClass || '', token: '', exp: sess.exp, offline: true };
      applyTeacherClassInfo();
      document.body.classList.remove('auth-locked');
      applyRoleUI();
      showPage(defaultPageForRole(currentUser.role));
      offSessUpdate();
      return;
    }
    if (sess && sess.token && sess.exp > Date.now()) {
      currentUser = { username: sess.username, role: normRole(sess.role), label: sess.label, assignedClass: sess.assignedClass || '', token: sess.token, exp: sess.exp };
      if (VALID_ROLES.indexOf(currentUser.role) === -1) { currentUser = null; sessionStorage.removeItem(SESSION_KEY); throw new Error('bad role'); }
      applyTeacherClassInfo();
      document.body.classList.remove('auth-locked');
      applyRoleUI();
      showPage(defaultPageForRole(currentUser.role));
      try { scheduleBackgroundWarmup(); } catch (eW) {}
      return;
    }
    if (sess) sessionStorage.removeItem(SESSION_KEY);
  } catch (e) {}
  var savedUser = ALLOW_LEGACY_LOGIN ? sessionStorage.getItem('sgs_login_user') : null;
  if (savedUser && AUTH_USERS[savedUser]) {
    currentUser = {
      username: savedUser,
      role: AUTH_USERS[savedUser].role,
      label: AUTH_USERS[savedUser].label,
      assignedClass: AUTH_USERS[savedUser].assignedClass || ''
    };
    applyTeacherClassInfo();
    document.body.classList.remove('auth-locked');
    applyRoleUI();
    showPage(defaultPageForRole(currentUser.role));
  } else {
    document.body.classList.add('auth-locked');
    document.body.classList.remove('role-master','role-deo','role-cert','role-super','role-teacher','role-peon','role-staff');
    setTimeout(function(){
      var u = document.getElementById('loginUsername');
      if (u) u.focus();
    }, 50);
  }
}

// ===== Login आधी शाळेशी Connect करण्याचे बटण — Users ताजे आणून ठेवते, म्हणजे प्रत्यक्ष Login तात्काळ होतो (V19.27) =====
function preConnectLogin() {
  var btn = document.getElementById('preConnectBtn');
  var st = document.getElementById('preConnectStatus');
  if (!btn) return;
  btn.disabled = true;
  btn.textContent = '⏳ शाळेशी जोडत आहे...';
  if (st) { st.textContent = ''; st.style.color = ''; }
  syncRemoteUsers(function() {
    btn.disabled = false;
    btn.textContent = '✅ जोडले गेले — आता Login करा';
    if (st) {
      st.textContent = 'Username व Password टाकून Login करा — आता ते तात्काळ होईल.';
      st.style.color = '#1a7a3a';
    }
    var u = document.getElementById('loginUsername');
    if (u) u.focus();
    setTimeout(function() {
      if (btn) btn.textContent = '🔄 प्रथम शाळेशी जोडा (जलद व सुरक्षित Login साठी)';
    }, 5000);
  });
}

function attemptLogin(ev) {
  if (ev) ev.preventDefault();
  var uEl = document.getElementById('loginUsername');
  var pEl = document.getElementById('loginPassword');
  var st = document.getElementById('loginStatus');
  var username = (uEl ? uEl.value : '').trim();
  var password = pEl ? pEl.value : '';
  function setSt(txt, cls) { if (st) { st.textContent = txt; st.className = 'login-status' + (cls ? ' ' + cls : ''); st.style.display = 'block'; } }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { offTryLogin(username, password, setSt, pEl, st, '📴 इंटरनेट नाही — '); return false; }   // V19.60.1: ऑफलाइन Login (३ दिवस)
  setSt('⏳ शाळेच्या सर्व्हरशी जोडत आहे, कृपया थोडा वेळ थांबा...');

  // ===== V19.36: प्रथम Server-side Login — Password सर्व्हरच तपासतो व स्वाक्षरी केलेला Token देतो =====
  var attempts = [0, 1500, 3500]; // Apps Script Cold-start साठी पुन्हा प्रयत्न
  var tryIndex = 0;
  function tryServer() {
    jsonpRequest({action: 'login', username: username, password: password}, function(r) {
      if (r && r.status === 'ok' && r.token && r.user) {
        try { offCredSave(username, password, r.user); } catch (eOc) {}   // V19.60.1: ऑनलाइन Login यशस्वी → ३ दिवसांसाठी ऑफलाइन Login जतन
        completeLogin(r.user.username, r.user, pEl, st, r.token, r.exp);
        return;
      }
      if (r && (r.code === 'badcred' || r.code === 'locked')) { if (r.code === 'badcred') { try { offCredDelete(username); } catch (eOd) {} } setSt(r.message || 'Username किंवा Password चुकीचा आहे.', 'err'); return; }
      tryIndex++;
      if (tryIndex < attempts.length && isNetworkFailure(r)) {
        setSt('⏳ पुन्हा प्रयत्न करत आहे... (' + (tryIndex + 1) + '/' + attempts.length + ')');
        setTimeout(tryServer, attempts[tryIndex]);
        return;
      }
      if (offCredGet(username)) { offTryLogin(username, password, setSt, pEl, st, '🌐 सर्व्हर उपलब्ध नाही — '); return; }   // V19.60.1
      legacyLogin();
    });
  }

  // ===== जुनी पद्धत (फक्त ALLOW_LEGACY_LOGIN = true असताना): hardcoded Super + Sheet मधून आलेले Users =====
  function legacyLogin() {
    if (!ALLOW_LEGACY_LOGIN) { setSt('सर्व्हरशी संपर्क होऊ शकला नाही — इंटरनेट तपासून पुन्हा प्रयत्न करा.', 'err'); return; }
    var hardcoded = AUTH_USERS[username];
    if (hardcoded && hardcoded.role === 'super' && hardcoded.password === password) {
      completeLogin(username, hardcoded, pEl, st);
      return;
    }
    var legacyTries = 0;
    function tryOnce() {
      syncRemoteUsers(function() {
        var user = AUTH_USERS[username];
        if (user && user.password === password) { completeLogin(username, user, pEl, st); return; }
        legacyTries++;
        if (legacyTries < 2) { setTimeout(tryOnce, 1500); }
        else { setSt('Username किंवा Password चुकीचा आहे.', 'err'); }
      });
    }
    tryOnce();
  }
  tryServer();
  return false;
}
function completeLogin(username, user, pEl, st, token, exp) {
  // Role लहान अक्षरात तपासा; अमान्य Role असल्यास Login नाकारा (पूर्वी अनोळखी Role ला सर्व Tab दिसत होते)
  user = { role: normRole(user.role), label: user.label, assignedClass: user.assignedClass || '' };
  if (VALID_ROLES.indexOf(user.role) === -1) {
    if (st) { st.textContent = 'या User चा Role अमान्य आहे. Users sheet मध्ये Role: super / master / deo / cert / teacher / peon / staff (लहान अक्षरात) असा हवा.'; st.className = 'login-status err'; st.style.display = 'block'; }
    return false;
  }
  if (token) {
    currentUser = { username: username, role: user.role, label: user.label, assignedClass: user.assignedClass || '', token: token, exp: exp };
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(currentUser)); } catch (e) {}
    sessionStorage.removeItem('sgs_login_user');
  } else {
    sessionStorage.setItem('sgs_login_user', username);
    currentUser = { username: username, role: user.role, label: user.label, assignedClass: user.assignedClass || '' };
  }
  applyTeacherClassInfo();
  if (pEl) pEl.value = '';
  if (st) st.style.display = 'none';
  document.body.classList.remove('auth-locked');
  applyRoleUI();
  showPage(defaultPageForRole(user.role));
  try { scheduleBackgroundWarmup(); } catch (eW) {}
  return false;
}

function logoutUser(opts) {
  var keepOff = !!(opts && opts.keepOffline === true);
  if (!keepOff) { try { swrClearAll(); } catch (e) {}   // V19.49: जुना cache पुसा
    try { if (currentUser) offCredDelete(currentUser.username); } catch (e) {} }   // V19.60.1: स्वतः Logout = ऑफलाइन Login व जतन माहिती पुसली
  try { offSessUpdate(true); } catch (e) {}
  sessionStorage.removeItem('sgs_login_user');
  sessionStorage.removeItem(SESSION_KEY);
  currentUser = null;
  closeCert();
  if (typeof gqsClear === 'function') gqsClear();
  document.body.classList.add('auth-locked');
  document.body.classList.remove('role-master','role-deo','role-cert','role-super','role-teacher','role-peon','role-staff');
  var chip = document.getElementById('authUserChip');
  if (chip) chip.textContent = 'User';
  setTimeout(function(){
    var u = document.getElementById('loginUsername');
    var p = document.getElementById('loginPassword');
    if (u) u.focus();
    if (p) p.value = '';
  }, 50);
}

function isMasterOrClerk() {
  return !!(currentUser && (currentUser.role === 'master' || currentUser.role === 'super' || currentUser.role === 'cert'));
}

function canEdit() {
  return isMasterOrClerk();
}

function canEditStudent() {
  return !!(currentUser && (currentUser.role === 'master' || currentUser.role === 'super' || currentUser.role === 'cert' || currentUser.role === 'deo'));
}

function canUsePage(name) {
  if (!currentUser) return false;
  return (USER_ALLOWED_PAGES[currentUser.role] || []).indexOf(name) !== -1;
}

function canSaveBFAT() {
  return currentUser && (currentUser.role === 'master' || currentUser.role === 'super' || currentUser.role === 'cert');
}
function requireMaster(pfx) {
  if (canEdit()) return true;
  showStatus(pfx || 'bf', '⚠️ माहिती Save/Update करण्याचा अधिकार फक्त Master / लिपिक User ला आहे.', 'err');
  return false;
}

function requireStudentEditor(pfx) {
  if (canEditStudent()) return true;
  showStatus(pfx || 's', '⚠️ विद्यार्थी माहिती Save/Update करण्याचा अधिकार फक्त Master, लिपिक किंवा DEO User ला आहे.', 'err');
  return false;
}

function applyRoleUI() {
  if (!currentUser) return;
  document.body.classList.toggle('role-master', currentUser.role === 'master');
  document.body.classList.toggle('role-deo', currentUser.role === 'deo');
  document.body.classList.toggle('role-cert', currentUser.role === 'cert');
  document.body.classList.toggle('role-super', currentUser.role === 'super');
  document.body.classList.toggle('role-teacher', currentUser.role === 'teacher');
  document.body.classList.toggle('role-peon', currentUser.role === 'peon');
  document.body.classList.toggle('role-staff', currentUser.role === 'staff');
  // Peon ला विद्यार्थी शोध/प्रोफाइल लगेच वापरता यावे म्हणून विद्यार्थी यादी आपोआप Load करा
  if (currentUser.role === 'peon') { try { if (!studentCache.loaded && !loadCacheFromStorage()) bulkLoadAll(); } catch (e) {} }
  var chip = document.getElementById('authUserChip');
  if (chip) chip.textContent = currentUser.label + ' (' + currentUser.username + ')';
  try { dashInitPinnedShortcuts(); } catch (ePin) {}
  applyFormPermissions();
}

function isCertEditableField(id) {
  return CERT_EDITABLE_FIELDS.bf.indexOf(id) !== -1 || CERT_EDITABLE_FIELDS.at.indexOf(id) !== -1;
}

function applyFormPermissions() {
  if (!currentUser) return;
  var isMaster = isMasterOrClerk();
  document.querySelectorAll('input,select,textarea').forEach(function(el){
    if (!el.id || el.id.indexOf('login') === 0 || el.type === 'hidden') return;
    if (el.id.indexOf('srch_') === 0) { el.disabled=false; el.classList.remove('locked-input'); return; }
    if (el.id.indexOf('hist_') === 0) { el.disabled=false; el.classList.remove('locked-input'); return; }
    if (el.id.indexOf('prof_') === 0) { el.disabled=false; el.classList.remove('locked-input'); return; }
    if (el.id.indexOf('pwd_') === 0) { el.disabled=false; el.classList.remove('locked-input'); return; }
    if (el.id.indexOf('tch_') === 0) { el.disabled=false; el.classList.remove('locked-input'); return; }
    if (el.id.indexOf('el_') === 0) { el.disabled=false; el.classList.remove('locked-input'); return; }
    if (el.id.indexOf('sch_') === 0) { el.disabled=false; el.classList.remove('locked-input'); return; }
    if (el.id.indexOf('ar_') === 0 || el.id.indexOf('dq_') === 0) { el.disabled=false; el.classList.remove('locked-input'); return; }
    if (el.id.indexOf('tl_') === 0) { el.disabled=false; el.classList.remove('locked-input'); return; }
    if (el.id.indexOf('rp_') === 0) { el.disabled=false; el.classList.remove('locked-input'); return; }
    if (el.id.indexOf('sal_') === 0) { el.disabled=false; el.classList.remove('locked-input'); return; }
    if (el.id.indexOf('sl_') === 0) { el.disabled=false; el.classList.remove('locked-input'); return; }
    if (el.id.indexOf('um_') === 0) {
      var canManageUsers = currentUser.role === 'super';
      el.disabled = !canManageUsers;
      el.classList.toggle('locked-input', !canManageUsers);
      return;
    }
    if (el.id === 'sheetsUrl' || el.id === 'gqsInput') {
      el.disabled = false; el.classList.remove('locked-input'); return;
    }
    if (isMaster) {
      el.disabled = false;
      el.classList.remove('locked-input');
      if (el.id === 'lc_stxt72' || el.id === 'lc_stxt___village_show') el.readOnly = true;
      return;
    }
    var allowed = currentUser.role === 'deo' ? el.id.indexOf('s_') === 0 : isCertEditableField(el.id);
    el.disabled = !allowed;
    el.classList.toggle('locked-input', !allowed);
  });
  try { updateLcWorkflowButtons(); } catch (eLcUi) {}
}

// =====================================================
// ⚡ BULK CACHE SYSTEM — Local Search Engine
// =====================================================
var studentCache = {
  data: [],         // [{regNo, studentId, firstName, ...}, ...]
  index: {},        // {regNo: dataObject, studentId: dataObject}
  loaded: false,
  loading: false,
  loadedAt: null,
  CACHE_KEY: 'sgs_student_cache_v1',
  CACHE_TIME_KEY: 'sgs_student_cache_time_v1',
  CACHE_TTL: 30 * 60 * 1000  // 30 मिनिटे TTL
};

function buildCacheIndex() {
  studentCache.index = {};
  studentCache.data.forEach(function(d) {
    if (d.regNo) studentCache.index[String(d.regNo).trim().toLowerCase()] = d;
    if (d.studentId) studentCache.index[String(d.studentId).trim().toLowerCase()] = d;
    if (d.aadhar && d.aadhar.length === 12) studentCache.index[String(d.aadhar).trim()] = d;
  });
}

function saveCacheToStorage() {
  try {
    localStorage.setItem(studentCache.CACHE_KEY, JSON.stringify(studentCache.data));
    localStorage.setItem(studentCache.CACHE_TIME_KEY, String(Date.now()));
  } catch(e) { /* localStorage full — ignore */ }
}

function loadCacheFromStorage() {
  try {
    var t = localStorage.getItem(studentCache.CACHE_TIME_KEY);
    if (!t) return false;
    if (Date.now() - parseInt(t) > studentCache.CACHE_TTL) return false;
    var raw = localStorage.getItem(studentCache.CACHE_KEY);
    if (!raw) return false;
    var arr = JSON.parse(raw);
    if (!Array.isArray(arr) || arr.length === 0) return false;
    studentCache.data = arr;
    studentCache.loadedAt = new Date(parseInt(t));
    buildCacheIndex();
    studentCache.loaded = true;
    return true;
  } catch(e) { return false; }
}

function clearStudentCache() {
  localStorage.removeItem(studentCache.CACHE_KEY);
  localStorage.removeItem(studentCache.CACHE_TIME_KEY);
  try { localStorage.removeItem('sgs_student_cache_meta_v1'); } catch (e) {}
  studentCache.data = [];
  studentCache.index = {};
  studentCache.loaded = false;
  studentCache.loadedAt = null;
  updateCacheStatusBar();
  showCacheToast('🗑️ Cache Clear झाला — पुन्हा ⚡ Load करा', '#5a2020', '#ffb0b0');
}

function updateCacheStatusBar() {
  var bar = document.getElementById('cacheStatusBar');
  var txt = document.getElementById('cacheStatusText');
  if (!bar || !txt) return;
  if (studentCache.loaded && studentCache.data.length > 0) {
    bar.style.display = 'flex';
    var timeStr = studentCache.loadedAt ? studentCache.loadedAt.toLocaleTimeString('mr-IN') : '';
    txt.textContent = '⚡ ' + studentCache.data.length + ' विद्यार्थी Loaded — Search instant! (Loaded: ' + timeStr + ')';
    txt.style.color = '#7ef7a0';
    document.getElementById('bulkLoadBtn').textContent = '🔄 Refresh';
  } else {
    bar.style.display = studentCache.loading ? 'flex' : 'none';
  }
  try {
    var gqsInp = document.getElementById('gqsInput');
    if (gqsInp && gqsInp.value.trim().length >= 2) gqsRenderDropdown();
  } catch (e) {}
}

function showCacheToast(msg, bg, color) {
  var st = document.getElementById('testStatus');
  if (!st) return;
  st.style.display = 'block';
  st.style.background = bg || '#1a4a2a';
  st.style.color = color || '#b0ffc8';
  st.textContent = msg;
  clearTimeout(st._t);
  st._t = setTimeout(function(){ st.style.display='none'; }, 5000);
}

function bulkLoadAll() {
  var url = getUrl();
  if (!url) { showCacheToast('⚠️ आधी Apps Script URL टाका!', '#5a2020', '#ffb0b0'); return; }
  if (studentCache.loading) return;
  studentCache.loading = true;

  var bar = document.getElementById('cacheStatusBar');
  var txt = document.getElementById('cacheStatusText');
  var prog = document.getElementById('cacheProgressBar');
  var fill = document.getElementById('cacheProgressFill');
  if (bar) bar.style.display = 'flex';
  if (txt) { txt.textContent = '⏳ सर्व विद्यार्थी Download होत आहेत...'; txt.style.color = '#ffe07a'; }
  if (prog) prog.style.display = 'block';
  if (fill) fill.style.width = '10%';

  var done = false;
  var timer = setTimeout(function(){
    if (!done) { done = true; studentCache.loading = false; showCacheToast('❌ Timeout — Apps Script URL तपासा', '#5a2020', '#ffb0b0'); if(prog) prog.style.display='none'; }
  }, 45000);

  // Animate progress bar
  var pct = 10;
  var animInterval = setInterval(function(){
    if (done) { clearInterval(animInterval); return; }
    pct = Math.min(pct + 3, 85);
    if (fill) fill.style.width = pct + '%';
  }, 400);

  fetchRequest({action: 'getAll'}, function(r) {
    if (done) return;
    done = true;
    clearTimeout(timer);
    clearInterval(animInterval);
    studentCache.loading = false;
    if (fill) { fill.style.width = '100%'; }
    if (prog) setTimeout(function(){ prog.style.display='none'; }, 600);

    if (r.status === 'ok' && Array.isArray(r.data) && r.data.length > 0) {
      studentCache.data = r.data;
      studentCache.loaded = true;
      studentCache.loadedAt = new Date();
      buildCacheIndex();
      saveCacheToStorage();
      try { saveStudentSyncMeta(r.rosterVer || 0, r.serverTimeMs || Date.now()); } catch (eM) {}
      try { prefetchStudentPhotos(r.data, 40); } catch (eP) {}
      updateCacheStatusBar();
      showCacheToast('✅ ' + r.data.length + ' विद्यार्थी Load झाले! आता Search instant होईल ⚡', '#1a4a2a', '#b0ffc8');
    } else if (r.status === 'notfound' || (r.status === 'ok' && Array.isArray(r.data) && r.data.length === 0)) {
      showCacheToast('⚠️ Sheet मध्ये कोणताही विद्यार्थी सापडला नाही.', '#5a3a10', '#ffe07a');
      if (bar) bar.style.display = 'none';
    } else {
      showCacheToast('❌ Load failed: ' + (r.message || r.status || 'Apps Script मध्ये getAll action आहे का?'), '#5a2020', '#ffb0b0');
      if (bar) bar.style.display = 'none';
    }
  });
}

// Cache मधून search — instant!
function searchInCache(q) {
  var key = String(q).trim().toLowerCase();
  return studentCache.index[key] || null;
}

// =====================================================
// 🔍 GLOBAL QUICK SEARCH (त्वरित विद्यार्थी शोध — Android Parity)
// =====================================================
var _gqsAutoLoadTriggered = false;
var _gqsRecognition = null;

function gqsOnFocus() {
  var inp = document.getElementById('gqsInput');
  if (inp && inp.value.trim().length >= 2) gqsRenderDropdown();
}

function gqsOnInput() {
  var inp = document.getElementById('gqsInput');
  var clr = document.getElementById('gqsClearBtn');
  var q = inp ? inp.value.trim() : '';
  if (clr) clr.style.display = q ? 'inline-flex' : 'none';
  if (q.length < 2) {
    var dd = document.getElementById('gqsDropdown');
    var st = document.getElementById('gqsStatus');
    if (dd) dd.style.display = 'none';
    if (st) st.style.display = 'none';
    return;
  }
  if (!studentCache.loaded && !studentCache.loading && !_gqsAutoLoadTriggered && getUrl()) {
    _gqsAutoLoadTriggered = true;
    try { bulkLoadAll(); } catch (e) {}
  }
  gqsRenderDropdown();
}

function gqsClear() {
  var inp = document.getElementById('gqsInput');
  var clr = document.getElementById('gqsClearBtn');
  var dd = document.getElementById('gqsDropdown');
  var st = document.getElementById('gqsStatus');
  if (inp) inp.value = '';
  if (clr) clr.style.display = 'none';
  if (dd) { dd.innerHTML = ''; dd.style.display = 'none'; }
  if (st) st.style.display = 'none';
}

function gqsRenderDropdown() {
  var inp = document.getElementById('gqsInput');
  var dd = document.getElementById('gqsDropdown');
  var st = document.getElementById('gqsStatus');
  if (!inp || !dd) return;
  var rawQ = inp.value.trim();
  if (rawQ.length < 2) { dd.style.display = 'none'; if (st) st.style.display = 'none'; return; }

  if (!studentCache.loaded) {
    dd.style.display = 'block';
    dd.innerHTML = '<div class="gqs-empty">' +
      (studentCache.loading
        ? '⏳ सर्व विद्यार्थी Load होत आहेत — कृपया थोडा वेळ थांबा...'
        : '⚡ तत्काळ शोधासाठी विद्यार्थी यादी Load करा: <button type="button" class="btn btn-gold btn-sm" style="margin-left:6px" onclick="bulkLoadAll()">⚡ सर्व Load करा</button>') +
      '</div>';
    return;
  }

  var q = rawQ.toLowerCase();
  var matches = [];
  for (var i = 0; i < studentCache.data.length; i++) {
    var s = studentCache.data[i];
    var reg = String(s.regNo || '').trim();
    var sid = String(s.studentId || '').trim();
    var name = String(s.firstName || s.fullName || '').trim();
    var c1 = String(s.contact || '').trim();
    var c2 = String(s.whatsappMobile || '').trim();
    var c3 = String(s.alternateMobile || '').trim();
    if (reg.toLowerCase().indexOf(q) !== -1 ||
        sid.toLowerCase().indexOf(q) !== -1 ||
        name.toLowerCase().indexOf(q) !== -1 ||
        c1.indexOf(q) !== -1 ||
        c2.indexOf(q) !== -1 ||
        c3.indexOf(q) !== -1) {
      var exact = (reg.toLowerCase() === q || sid.toLowerCase() === q) ? 0 : 1;
      matches.push({ exact: exact, stu: s });
    }
  }
  matches.sort(function(a, b) {
    if (a.exact !== b.exact) return a.exact - b.exact;
    return String(a.stu.firstName || '').localeCompare(String(b.stu.firstName || ''));
  });

  if (st) {
    st.style.display = 'block';
    st.textContent = matches.length
      ? '🔍 "' + rawQ + '" साठी ' + matches.length + (matches.length > 12 ? '+ (पहिले 12 दाखवले)' : ' विद्यार्थी सापडले')
      : '📭 "' + rawQ + '" साठी कोणीही विद्यार्थी सापडला नाही.';
  }
  dd.style.display = 'block';
  if (!matches.length) {
    dd.innerHTML = '<div class="gqs-empty">कृपया Reg No, पूर्ण नाव किंवा मोबाईल नंबर तपासा.</div>';
    return;
  }

  var canProf = canUsePage('profile');
  var canLc   = canUsePage('lc');
  var canBf   = canUsePage('bonafide');
  var canAt   = canUsePage('attendance');
  var canStu  = canUsePage('student');

  dd.innerHTML = matches.slice(0, 12).map(function(m) {
    var d = m.stu;
    var key = String(d.regNo || d.studentId || '').trim();
    var safeKey = JSON.stringify(key).replace(/'/g, "\\'");
    var clsStr = (typeof classToMr === 'function' ? classToMr(d.iyatta || '') : (d.iyatta || '')) + (d.tukdi ? ' ' + d.tukdi : '');
    var phone = d.whatsappMobile || d.alternateMobile || d.contact || '';
    var meta = [];
    if (key) meta.push('Reg: ' + escRpHtml(key));
    if (clsStr.trim()) meta.push(escRpHtml(clsStr.trim()));
    if (d.rollNo) meta.push('Roll ' + escRpHtml(String(d.rollNo)));
    if (phone) meta.push('📱 ' + escRpHtml(String(phone)));

    var btns = '';
    if (canProf) btns += '<button type="button" class="gqs-act-btn" onclick=\'gqsOpen("profile",' + safeKey + ')\'>🪪 Profile</button>';
    if (canLc)   btns += '<button type="button" class="gqs-act-btn" onclick=\'gqsOpen("lc",' + safeKey + ')\'>📋 LC</button>';
    if (canBf)   btns += '<button type="button" class="gqs-act-btn" onclick=\'gqsOpen("bonafide",' + safeKey + ')\'>📄 BF</button>';
    if (canAt)   btns += '<button type="button" class="gqs-act-btn" onclick=\'gqsOpen("attendance",' + safeKey + ')\'>✅ AT</button>';
    if (canStu && !canLc) btns += '<button type="button" class="gqs-act-btn" onclick=\'gqsOpen("student",' + safeKey + ')\'>👤 नोंद</button>';

    return '<div class="gqs-item">' +
      '<div class="gqs-item-info">' +
      '<div class="gqs-item-name">' + escRpHtml(d.firstName || d.fullName || 'विद्यार्थी') + '</div>' +
      '<div class="gqs-item-meta">' + (meta.join(' • ') || '—') + '</div>' +
      '</div>' +
      '<div class="gqs-item-actions">' + btns + '</div>' +
      '</div>';
  }).join('');
}

function gqsOpen(page, key) {
  var dd = document.getElementById('gqsDropdown');
  var st = document.getElementById('gqsStatus');
  if (dd) dd.style.display = 'none';
  if (st) st.style.display = 'none';
  if (!key || !canUsePage(page)) return;
  showPage(page, document.querySelector('.navbtn[data-page="' + page + '"]'));
  setTimeout(function() {
    if (page === 'profile') {
      var box = document.getElementById('prof_key');
      if (box) box.value = key;
      loadStudentProfile(key);
    } else {
      var pfx = page === 'student' ? 's' : (page === 'lc' ? 'lc' : (page === 'bonafide' ? 'bf' : 'at'));
      var rEl = document.getElementById(pfx + '_regNo');
      if (rEl) rEl.value = key;
      searchStudent(pfx);
    }
  }, 80);
}

function gqsStartVoice() {
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  var btn = document.getElementById('gqsMicBtn');
  var st = document.getElementById('gqsStatus');
  if (!Rec) {
    if (st) { st.style.display = 'block'; st.textContent = '⚠️ या ब्राउझरमध्ये मराठी व्हॉइस टायपिंग समर्थित नाही.'; }
    return;
  }
  if (_gqsRecognition) {
    try { _gqsRecognition.stop(); } catch (e) {}
    _gqsRecognition = null;
    if (btn) btn.classList.remove('listening');
    return;
  }
  try {
    var rec = new Rec();
    rec.lang = 'mr-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    _gqsRecognition = rec;
    if (btn) btn.classList.add('listening');
    if (st) { st.style.display = 'block'; st.textContent = '🎤 ऐकत आहे... विद्यार्थ्याचे नाव किंवा Reg No बोला.'; }
    rec.onresult = function(ev) {
      var txt = (ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript) || '';
      var inp = document.getElementById('gqsInput');
      if (inp && txt) {
        inp.value = txt.trim();
        gqsOnInput();
      }
    };
    rec.onerror = function() {
      if (st) { st.style.display = 'block'; st.textContent = '⚠️ आवाज ओळखता आला नाही — पुन्हा प्रयत्न करा.'; }
    };
    rec.onend = function() {
      _gqsRecognition = null;
      if (btn) btn.classList.remove('listening');
    };
    rec.start();
  } catch (e) {
    _gqsRecognition = null;
    if (btn) btn.classList.remove('listening');
  }
}

document.addEventListener('click', function(ev) {
  var wrap = document.getElementById('globalQuickSearchWrap');
  var dd = document.getElementById('gqsDropdown');
  var st = document.getElementById('gqsStatus');
  if (wrap && !wrap.contains(ev.target)) {
    if (dd) dd.style.display = 'none';
    if (st) st.style.display = 'none';
  }
});

// Update cache after save/update (so next search is still accurate)
function updateCacheEntry(d) {
  if (!studentCache.loaded) return;
  // Remove old entries for this student
  var regKey = d.regNo ? String(d.regNo).trim().toLowerCase() : null;
  var idKey  = d.studentId ? String(d.studentId).trim().toLowerCase() : null;
  // V19.45: जुनी नोंद पूर्ण बदलण्याऐवजी विलीन (merge) — फॉर्ममध्ये नसलेले फील्ड (contact, _rowIndex) हरवू नयेत
  var old = null;
  studentCache.data = studentCache.data.filter(function(s){
    var sReg = s.regNo ? String(s.regNo).trim().toLowerCase() : null;
    var sId  = s.studentId ? String(s.studentId).trim().toLowerCase() : null;
    var hit = (regKey && sReg === regKey) || (idKey && sId === idKey);
    if (hit && !old) old = s;
    return !hit;
  });
  studentCache.data.push(old ? Object.assign({}, old, d) : d);
  buildCacheIndex();
  saveCacheToStorage();
}

// V19.45: Cache मधील विद्यार्थ्याची फक्त ठराविक फील्ड्स बदला (उदा. photoUrl). Cache मध्ये नोंद नसेल तर काहीही बनवत नाही.
// उघडे असलेले Profile त्याच विद्यार्थ्याचे असल्यास लगेच पुन्हा रेखाटते (पान न बदलता फोटो दिसतो).
function patchCacheEntry(regNo, patch) {
  var key = String(regNo || '').trim().toLowerCase();
  if (!key || !studentCache.loaded) return null;
  var entry = studentCache.index[key];
  if (!entry) return null;
  Object.keys(patch || {}).forEach(function(k){ entry[k] = patch[k]; });
  saveCacheToStorage();
  try {
    var last = window._lastProfileData;
    var content = document.getElementById('profile_content');
    if (last && content && content.style.display !== 'none' &&
        String(last.regNo || '').trim().toLowerCase() === String(entry.regNo || '').trim().toLowerCase()) {
      renderStudentProfile(entry);
    }
  } catch (e) {}
  return entry;
}

window.addEventListener('DOMContentLoaded', function() {
  var saved = localStorage.getItem('sgs_url');
  document.getElementById('sheetsUrl').value = saved || DEFAULT_SHEETS_URL;
  document.getElementById('at_stxt16').addEventListener('input', calcPct);
  document.getElementById('at_stxt17').addEventListener('input', calcPct);

  // localStorage cache असल्यास auto-restore
  if (loadCacheFromStorage()) {
    updateCacheStatusBar();
    showCacheToast('⚡ ' + studentCache.data.length + ' विद्यार्थी Cache मधून Restore! Search instant आहे.', '#1a4a2a', '#b0ffc8');
  }
  initAuth();
  initWarmUp();
  syncRemoteUsers();
  initSessionTimeout();
  initCertPrintShortcut();
  initPendingQueue();
  try { initDuplicateCheckListeners(); } catch (eDup) {}
});

// ===== SESSION TIMEOUT — 30 मिनिटे निष्क्रियतेनंतर auto logout (V19.8) =====
var SESSION_TIMEOUT_MS = 30 * 60 * 1000;
var _sessionTimer = null;
function initSessionTimeout() {
  ['mousemove','keydown','click','touchstart','scroll'].forEach(function(evt) {
    document.addEventListener(evt, resetSessionTimer, {passive:true});
  });
  resetSessionTimer();
}
function resetSessionTimer() {
  if (!currentUser) return;
  clearTimeout(_sessionTimer);
  _sessionTimer = setTimeout(function() {
    if (!currentUser) return;
    var toast = document.getElementById('sessionTimeoutToast');
    if (toast) {
      toast.style.display = 'block';
      toast.textContent = '⏱️ 30 मिनिटे निष्क्रियतेमुळे आपोआप Logout झाले.';
    }
    logoutUser();
  }, SESSION_TIMEOUT_MS);
}

// ===== CTRL+P — CERTIFICATE PRINT SHORTCUT (V19.8) =====
function initCertPrintShortcut() {
  document.addEventListener('keydown', function(ev) {
    var modal = document.getElementById('certModal');
    if (modal && modal.classList.contains('open') && (ev.ctrlKey || ev.metaKey) && (ev.key === 'p' || ev.key === 'P')) {
      ev.preventDefault();
      window.print();
    }
  });
}
function saveUrl() { localStorage.setItem('sgs_url', document.getElementById('sheetsUrl').value.trim()); }
function getUrl() { return document.getElementById('sheetsUrl').value.trim(); }

// Navigation
function showPage(name, btn) {
  // URL cfgbar — आता सर्व roles ला सर्व pages वर उपलब्ध (V19.15)
  var cfgBar = document.getElementById('urlConfigBar');
  if (cfgBar) {
    cfgBar.style.display = '';
  }
  if (!currentUser) return;
  if (!canUsePage(name)) {
    name = defaultPageForRole(currentUser.role);
    btn = document.querySelector('.navbtn[data-page="'+name+'"]');
  }
  document.querySelectorAll('.page').forEach(function(p){ p.classList.remove('active'); });
  document.querySelectorAll('.navbtn').forEach(function(b){ b.classList.remove('active'); });
  var page = document.getElementById('pg-'+name);
  if (page) page.classList.add('active');
  var activeBtn = btn && btn.classList && btn.classList.contains('navbtn') ? btn : document.querySelector('.navbtn[data-page="'+name+'"]');
  if (activeBtn) activeBtn.classList.add('active');
  applyFormPermissions();
}

// Attendance %
function calcPct() {
  var t=parseFloat(document.getElementById('at_stxt16').value)||0;
  var p=parseFloat(document.getElementById('at_stxt17').value)||0;
  document.getElementById('at_pct').value = t>0 ? (p/t*100).toFixed(1)+'%' : '';
}

// Photo preview
function previewPhoto(inp,imgId,iconId,txtId) {
  if(!inp.files||!inp.files[0]) return;
  var r=new FileReader();
  r.onload=function(ev){
    document.getElementById(imgId).src=ev.target.result;
    document.getElementById(imgId).style.display='block';
    document.getElementById(iconId).style.display='none';
    document.getElementById(txtId).style.display='none';
  };
  r.readAsDataURL(inp.files[0]);
}

function resetPhotoPreview() {
  window._croppedEntryPhotoB64 = null;
  var img = document.getElementById('s_photoPreview');
  var icon = document.getElementById('s_photoIcon');
  var txt = document.getElementById('s_photoTxt');
  var file = document.getElementById('s_photoInput');
  var url = document.getElementById('s_photoUrl');
  var st = document.getElementById('s_photoStatus');
  if (img) { img.src = ''; img.style.display = 'none'; }
  if (icon) icon.style.display = '';
  if (txt) txt.style.display = '';
  if (file) file.value = '';
  if (url) url.value = '';
  if (st) st.style.display = 'none';
}

// Status
function showStatus(pfx,msg,type) {
  var el=document.getElementById(pfx+'_status');
  if(!el) return;
  el.textContent=msg; el.className='status '+(type==='ok'?'ok':'err');
  clearTimeout(el._t);
  el._t=setTimeout(function(){ el.style.display='none'; },7000);
}

// Aadhar validation
function validateAadhar(el){
  if(!el) return;
  if(el.value.length===0){ el.style.borderColor=''; el.title=''; return; }
  if(el.value.length===12){ el.style.borderColor='#3a8a3a'; el.title='✅ 12 अंकी आधार'; }
  else { el.style.borderColor='#d04040'; el.title='⚠️ आधार कार्ड क्रमांक 12 अंकी असावा (सध्या '+el.value.length+' अंक)'; }
}

// DOB → DOB Words
function autoDobWords(){
  var dob=document.getElementById('s_dob');
  var dobW=document.getElementById('s_dobWords');
  if(!dob||!dobW) return;
  if(!dob.value){ dobW.value=''; return; }
  var parts=dob.value.split('-');
  if(parts.length!==3){ dobW.value=''; return; }
  var y=parseInt(parts[0],10), m=parseInt(parts[1],10), d=parseInt(parts[2],10);
  if(isNaN(y)||isNaN(m)||isNaN(d)){ dobW.value=''; return; }
  dobW.value = dayInMarathi(d)+' '+monthInMarathi(m)+' '+yearInMarathi(y);
}

function monthInMarathi(m){
  var months=['','जानेवारी','फेब्रुवारी','मार्च','एप्रिल','मे','जून','जुलै','ऑगस्ट','सप्टेंबर','ऑक्टोबर','नोव्हेंबर','डिसेंबर'];
  return months[m]||'';
}
function dayInMarathi(d){
  var ones=['','एक','दोन','तीन','चार','पाच','सहा','सात','आठ','नऊ','दहा',
    'अकरा','बारा','तेरा','चौदा','पंधरा','सोळा','सतरा','अठरा','एकोणीस','वीस',
    'एकवीस','बावीस','तेवीस','चोवीस','पंचवीस','सव्वीस','सत्तावीस','अठ्ठावीस','एकोणतीस','तीस','एकतीस'];
  return ones[d]||String(d);
}
function yearInMarathi(y){
  if(y<100) return numToMarathi(y);
  if(y>=1900 && y<=1999){
    var yy=y-1900;
    return 'एकोणावीसशे'+(yy?' '+numToMarathi(yy):'');
  }
  if(y<1000){
    var h=Math.floor(y/100), rem=y%100;
    return numToMarathi(h)+'शे'+(rem?' '+numToMarathi(rem):'');
  }
  var th=Math.floor(y/1000), rest=y%1000;
  var thStr=(th===1?'एक':numToMarathi(th))+' हजार';
  if(rest===0) return thStr;
  if(rest<100) return thStr+' '+numToMarathi(rest);
  var h=Math.floor(rest/100), rem=rest%100;
  return thStr+' '+numToMarathi(h)+'शे'+(rem?' '+numToMarathi(rem):'');
}
function numToMarathi(n){
  var ones=['शून्य','एक','दोन','तीन','चार','पाच','सहा','सात','आठ','नऊ','दहा',
    'अकरा','बारा','तेरा','चौदा','पंधरा','सोळा','सतरा','अठरा','एकोणीस','वीस',
    'एकवीस','बावीस','तेवीस','चोवीस','पंचवीस','सव्वीस','सत्तावीस','अठ्ठावीस','एकोणतीस','तीस',
    'एकतीस','बत्तीस','तेहतीस','चौतीस','पस्तीस','छत्तीस','सदोतीस','अडोतीस','एकोणचाळीस','चाळीस',
    'एक्केचाळीस','बेचाळीस','त्रेचाळीस','चव्वेचाळीस','पंचेचाळीस','सेहेचाळीस','सत्तेचाळीस','अठ्ठेचाळीस','एकोणपन्नास','पन्नास',
    'एक्कावन्न','बावन्न','त्रेपन्न','चोपन्न','पंचावन्न','छप्पन्न','सत्तावन्न','अठ्ठावन्न','एकोणसाठ','साठ',
    'एकसष्ट','बासष्ट','त्रेसष्ट','चौसष्ट','पासष्ट','सहासष्ट','सदुसष्ट','अडुसष्ट','एकोणसत्तर','सत्तर',
    'एकाहत्तर','बहात्तर','त्र्याहत्तर','चौर्‍याहत्तर','पंच्याहत्तर','शहात्तर','सत्त्याहत्तर','अठ्ठ्याहत्तर','एकोणऐंशी','ऐंशी',
    'एक्क्याऐंशी','ब्याऐंशी','त्र्याऐंशी','चौर्‍याऐंशी','पंच्यांशी','शहाऐंशी','सत्त्याऐंशी','अठ्ठ्याऐंशी','एकोणनव्वद','नव्वद',
    'एक्क्याण्णव','ब्याण्णव','त्र्याण्णव','चौर्‍याण्णव','पंच्याण्णव','शहाण्णव','सत्त्याण्णव','अठ्ठ्याण्णव','नव्व्याण्णव'];
  if(n<=99) return ones[n]||String(n);
  return String(n);
}

// Row tracker
var rowTracker={s:null,lc:null,bf:null,at:null};

// V19.40: ब्राउझरमधून मोजलेला एकूण वेळ (नेटवर्क + Apps Script सुरू होण्याचा वेळ + सर्व्हर) — शेवटच्या १५० विनंत्या
var clientPerf = [];
// =====================================================================
// V19.49 (टप्पा 6 / C2) — "आधी जुना, मागून ताजा" (stale-while-revalidate)
// localStorage मध्ये शेवटचे यशस्वी उत्तर (वापरकर्त्याच्या नावानुसार); पान उघडताच ते लगेच दाखवा, मागून ताजे मागवा व बदलल्यासच पुन्हा रेखाटा.
// नियम: पैसा/थकबाकी/फी जमा स्क्रीनवर कधीही जुना डेटा नाही • २४ तासांहून जुना cache वापरत नाही • अॅप-आवृत्ती बदलल्यास रद्द •
//       प्रत्येकी ~300 KB / एकूण ~1 MB मर्यादा • Logout वर पूर्ण पुसले जाते • Token कधीही साठवत नाही (फक्त उत्तर).
// =====================================================================
var APP_VERSION = 'V19.65';
var SWR_PREFIX = 'sgs_swr:';
var SWR_ROSTER_MAX_AGE_MS = 3 * 24 * 3600 * 1000;   // V19.60.1: शिक्षकाची वर्ग-यादी ३ दिवस (ऑफलाइन Login च्या मुदतीइतकी); बाकी २४ तास
var SWR_MAX_AGE_MS = 24 * 3600 * 1000, SWR_MAX_ENTRY = 300 * 1024, SWR_MAX_TOTAL = 1024 * 1024;
var SWR_NEVER = /fee|thakbaki|arrear|payment|receipt/i;   // action किंवा key मध्ये आढळल्यास कधीही stale नाही, साठवतही नाही
var swrSeq = {}, swrPendingCount = 0, swrBarTimer = null;

function swrKey(key) { return SWR_PREFIX + APP_VERSION + ':' + (currentUser ? currentUser.username : '') + ':' + key; }
function swrAllKeys() {
  var out = [];
  try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(SWR_PREFIX) === 0) out.push(k); } } catch (e) {}
  return out;
}
function swrAgeMs(key) { return String(key).indexOf('tchRoster:') !== -1 ? SWR_ROSTER_MAX_AGE_MS : SWR_MAX_AGE_MS; }
function swrClearAll() { swrAllKeys().forEach(function(k) { try { localStorage.removeItem(k); } catch (e) {} }); }
function swrPurgeOld() {   // जुनी अॅप-आवृत्ती व २४ तासांहून जुन्या नोंदी काढा
  var cur = SWR_PREFIX + APP_VERSION + ':';
  swrAllKeys().forEach(function(k) {
    try {
      if (k.indexOf(cur) !== 0) { localStorage.removeItem(k); return; }
      var o = JSON.parse(localStorage.getItem(k) || 'null');
      if (!o || !o.t || (Date.now() - o.t) > swrAgeMs(k)) localStorage.removeItem(k);
    } catch (e) { try { localStorage.removeItem(k); } catch (e2) {} }
  });
}
function swrRead(key) {
  var k = swrKey(key);
  try {
    var raw = localStorage.getItem(k); if (!raw) return null;
    var o = JSON.parse(raw);
    if (!o || !o.t || (Date.now() - o.t) > swrAgeMs(key) || o.u !== (currentUser ? currentUser.username : '')) { localStorage.removeItem(k); return null; }
    return o;
  } catch (e) { try { localStorage.removeItem(k); } catch (e2) {} return null; }
}
function swrEnforceTotal() {
  var items = swrAllKeys().map(function(k) { var v = ''; try { v = localStorage.getItem(k) || ''; } catch (e) {} var t = 0; try { t = (JSON.parse(v) || {}).t || 0; } catch (e2) {} return {k: k, n: v.length, t: t}; });
  var total = items.reduce(function(a, x) { return a + x.n; }, 0);
  items.sort(function(a, b) { return a.t - b.t; });   // जुने आधी
  while (total > SWR_MAX_TOTAL && items.length) { var x = items.shift(); try { localStorage.removeItem(x.k); } catch (e) {} total -= x.n; }
}
function swrWrite(key, data) {
  var k = swrKey(key), json;
  try { json = JSON.stringify({t: Date.now(), u: (currentUser ? currentUser.username : ''), d: data}); } catch (e) { return false; }
  if (json.length > SWR_MAX_ENTRY) { try { localStorage.removeItem(k); } catch (e) {} return false; }   // खूप मोठे — साठवू नका
  try { localStorage.setItem(k, json); }
  catch (e) { swrPurgeOld(); try { localStorage.setItem(k, json); } catch (e2) { return false; } }
  swrEnforceTotal();
  return true;
}
function swrBar(state) {   // 'on' | 'fail' | 'off'
  var el = document.getElementById('swrBar');
  if (!el) { el = document.createElement('div'); el.id = 'swrBar'; document.body.appendChild(el); }
  if (swrBarTimer) { clearTimeout(swrBarTimer); swrBarTimer = null; }
  if (state === 'on') { el.textContent = '⏱ ताजी माहिती येत आहे…'; el.className = 'swr-on'; return; }
  if (state === 'fail') { el.textContent = (typeof navigator !== 'undefined' && navigator.onLine === false) ? '📴 ऑफलाइन — शेवटची जतन केलेली माहिती दाखवली आहे' : '⚠️ ताजी माहिती मिळाली नाही — जुनी माहिती दाखवली आहे'; el.className = 'swr-on swr-fail'; swrBarTimer = setTimeout(function() { if (!swrPendingCount) el.className = ''; }, 5000); return; }
  el.className = '';
}
// fetcher(cb) → cb(r). render(r, meta): meta = {stale, failed}. opts: noStale, notifyFresh (उत्तर तेच असले तरी fresh-सूचना द्या)
function swrRun(key, fetcher, render, opts) {
  opts = opts || {};
  function settled() { if (opts.onSettled) { try { opts.onSettled(); } catch (e) {} } }   // V19.50: नेटवर्क उत्तर (ताजे/अपयश) आल्यावर — lazy queue साठी
  if (opts.noStale || SWR_NEVER.test(key) || !currentUser) { fetcher(function(r) { try { render(r, {stale: false}); } finally { settled(); } }); return; }
  var seq = (swrSeq[key] = (swrSeq[key] || 0) + 1);
  var hit = swrRead(key), shown = null, t0 = Date.now();
  if (hit) {
    shown = JSON.stringify(hit.d);
    swrPendingCount++; swrBar('on');
    try { render(hit.d, {stale: true, age: Date.now() - hit.t}); } catch (e) { try { console.error(e); } catch (e2) {} }
    clientPerfAdd('⚡ ' + key.split(':')[0] + ' (जुना — पहिला डेटा)', Date.now() - t0, {status: 'ok'});
  }
  fetcher(function(r) {
    try {
      if (hit) { swrPendingCount = Math.max(0, swrPendingCount - 1); if (!swrPendingCount) swrBar('off'); }
      if (seq !== swrSeq[key]) return;   // याच key ची नवी विनंती सुरू झाली — हे जुने उत्तर टाका
      if (r && r.status === 'ok') {
        var s = ''; try { s = JSON.stringify(r); } catch (e) {}
        swrWrite(key, r);
        if (!hit || s !== shown || opts.notifyFresh) render(r, {stale: false, same: !!hit && s === shown});
      } else if (hit) {
        swrBar('fail');   // जुनी माहिती तशीच राहते
      } else {
        render(r, {stale: false, failed: true});
      }
    } finally { settled(); }
  });
}
function swrRequest(key, params, render, opts) { swrRun(key, function(cb) { jsonpRequest(params, cb); }, render, opts); }
try { swrPurgeOld(); } catch (e) {}


// =====================================================================
// V19.50 (टप्पा 6 / C3) — कार्ड/Tab उघडल्यावर (दिसताना) Load; एकावेळी जास्तीत जास्त LAZY_CONCURRENCY विनंत्या
// Master मुख्यपृष्ठावर पूर्वी ५-६ विनंत्या एकदम सुटायच्या (Apps Script एकाच वेळी ~३० विनंत्याच हाताळतो — सकाळच्या गर्दीत महत्त्वाचे).
// आता: कार्ड स्क्रीनवर दिसू लागल्यावरच त्याचा Load; रांगेतून क्रमाने (प्रत्येक loader पूर्ण झाल्यावर done() कळवतो; १२ से. नंतर पुढे जातो).
// =====================================================================
var LAZY_CONCURRENCY = 2, LAZY_TIMEOUT_MS = 12000;
var lazyState = {gen: 0, queue: [], running: 0, observers: []};
function lazyReset() {
  lazyState.gen++; lazyState.queue = []; lazyState.running = 0;
  lazyState.observers.forEach(function(o) { try { o.disconnect(); } catch (e) {} });
  lazyState.observers = [];
}
function lazyPump() {
  while (lazyState.running < LAZY_CONCURRENCY && lazyState.queue.length) {
    var task = lazyState.queue.shift();
    lazyState.running++;
    (function(task, gen) {
      var finished = false, tm = null;
      function fin() {
        if (finished) return; finished = true; clearTimeout(tm);
        if (gen === lazyState.gen) { lazyState.running = Math.max(0, lazyState.running - 1); lazyPump(); }
      }
      tm = setTimeout(fin, LAZY_TIMEOUT_MS);
      try { task.load(fin); } catch (e) { try { console.error(e); } catch (e2) {} fin(); }
    })(task, lazyState.gen);
  }
}
// cards = [{el: 'elementId', load: function(done)}] — क्रम महत्त्वाचा (एकाच वेळी दिसल्यास याच क्रमाने)
function lazyCards(cards) {
  lazyReset();
  var gen = lazyState.gen;
  function enqueue(c) { if (gen !== lazyState.gen) return; lazyState.queue.push(c); lazyPump(); }
  if (typeof IntersectionObserver === 'undefined') { cards.forEach(enqueue); return; }
  var lazyOnly = [];
  cards.forEach(function(c) { if (c.eager) enqueue(c); else lazyOnly.push(c); });   // eager = दिसण्याची वाट न पाहता लगेच (सर्वात महत्त्वाचे कार्ड)
  cards = lazyOnly;
  var io = new IntersectionObserver(function(entries) {
    entries.forEach(function(en) {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      var c = en.target.__lazyCard; en.target.__lazyCard = null;
      if (c) enqueue(c);
    });
  }, {rootMargin: '150px 0px'});
  lazyState.observers.push(io);
  cards.forEach(function(c) {
    var el = document.getElementById(c.el);
    if (!el) return;
    el.__lazyCard = c;
    io.observe(el);
  });
}


// V19.53: Archive झालेल्या वर्षाची माहिती फक्त पाहता येते — त्या पानांवर पट्टी
function archBanner(anchorId, on) {
  var a = document.getElementById(anchorId); if (!a || !a.parentNode) return;
  var id = 'archb_' + anchorId, ex = document.getElementById(id);
  if (ex && ex.parentNode) ex.parentNode.removeChild(ex);
  if (!on) return;
  var d = document.createElement('div'); d.id = id; d.className = 'arch-banner';
  d.textContent = '📦 Archive — फक्त पाहणे. या वर्षाची माहिती Archive झाली आहे; ती बदलता किंवा मिटवता येत नाही.';
  a.parentNode.insertBefore(d, a);
}

function clientPerfAdd(action, ms, r) {
  if (!action || action === 'ping') return;
  clientPerf.push({a: action, ms: ms, ok: !!(r && r.status !== 'timeout' && r.status !== 'error')});
  if (clientPerf.length > 150) clientPerf.shift();
}
function jsonpRequest(params, onResult) {
  var url=getUrl();
  if(!url){ onResult({status:'nourl'}); return; }
  if (currentUser && currentUser.offline && params && params.action !== 'login' && params.action !== 'ping' && !(typeof navigator !== 'undefined' && navigator.onLine === false)) {   // V19.60.1
    offSessUpdate(); onResult({status: 'error', code: 'relogin', message: '🌐 नेट आले आहे — नवीन माहिती/Save साठी पुन्हा Login करा (ऑफलाइन Login मध्ये सर्व्हरशी संपर्क होत नाही).'}); return;
  }
  attachToken(params);
  var _origCb = onResult;
  var _t0 = Date.now(), _act = params.action || '';
  onResult = function(r){ clientPerfAdd(_act, Date.now() - _t0, r); cerrNoteResult(_act, r); if (r && r.code === 'auth') handleAuthExpired(); _origCb(r); };
  // V19.36: प्रत्येक विनंतीला स्वतःचा <script> id — पूर्वी एकच shared id असल्याने एकाच वेळी दोन विनंत्या चालल्यास
  // पहिली विनंती अर्धवट असतानाच काढली जायची (Login/Dashboard एकाच वेळी लोड होताना Login अडकायचा).
  var cbName='_gssCb_'+Date.now()+'_'+Math.floor(Math.random()*1e6);
  var scId='_gss_jsonp_'+cbName;
  function removeSc(){ var t=document.getElementById(scId); if(t&&t.parentNode) t.parentNode.removeChild(t); }
  var done=false;
  var timer=setTimeout(function(){
    if(!done){ done=true; removeSc(); onResult({status:'timeout',message:'Timeout'}); }
  },25000);
  window[cbName]=function(result){
    if(done) return; done=true; clearTimeout(timer);
    removeSc();
    try{ delete window[cbName]; }catch(e){ window[cbName]=undefined; }
    onResult(result||{status:'error',message:'Empty response'});
  };
  var qs=[];
  Object.keys(params).forEach(function(k){
    var v=params[k];
    qs.push(encodeURIComponent(k)+'='+encodeURIComponent(v===null||v===undefined?'':String(v)));
  });
  qs.push('callback='+cbName);
  qs.push('t='+Date.now());
  var sc=document.createElement('script');
  sc.id=scId;
  sc.src=url+'?'+qs.join('&');
  sc.onerror=function(){
    if(done) return; done=true; clearTimeout(timer);
    removeSc();
    fetchRequest(params, onResult);
  };
  document.head.appendChild(sc);
}

function fetchRequest(params, onResult) {
  var url=getUrl();
  if(!url){ onResult({status:'nourl'}); return; }
  attachToken(params);
  var qs=[];
  Object.keys(params).forEach(function(k){
    var v=params[k];
    qs.push(encodeURIComponent(k)+'='+encodeURIComponent(v===null||v===undefined?'':String(v)));
  });
  qs.push('t='+Date.now());
  fetch(url+'?'+qs.join('&'), {method:'GET', redirect:'follow'})
    .then(function(r){ return r.text(); })
    .then(function(txt){
      var json=txt.trim();
      var m=json.match(/^[^(]+\((.+)\);?\s*$/s);
      if(m) json=m[1];
      try{ onResult(JSON.parse(json)); }
      catch(e){ onResult({status:'ok',message:'Response: '+txt.substring(0,80)}); }
    })
    .catch(function(err){
      onResult({status:'error',message:'Fetch error: '+err.message});
    });
}

function fetchPost(params, onResult) {
  var url=getUrl();
  if(!url){ onResult({status:'nourl'}); return; }
  attachToken(params);
  var body=new URLSearchParams();
  Object.keys(params).forEach(function(k){
    var v=params[k];
    body.append(k, v===null||v===undefined?'':String(v));
  });
  fetch(url, {
    method:'POST',
    mode:'no-cors',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:body.toString(),
    redirect:'follow'
  })
  .then(function(){
    var regNo=params.regNo||params.stxt1||params.stxt3||'';
    if(regNo){
      setTimeout(function(){
        fetchRequest({action:'search',q:regNo}, function(r){
          if(r.status==='found'||r.status==='notfound'){
            onResult({status:'ok',rowIndex:r.rowIndex||0,mode:'posted',
              message:r.status==='found'?'✅ Sheet मध्ये नोंद आढळली!':'⚠️ Sheet मध्ये अजून नाही — थोडा वेळ थांबा व Refresh करा'});
          } else {
            onResult({status:'ok',message:'POST sent — Sheet तपासा'});
          }
        });
      },3000);
    } else {
      onResult({status:'ok',message:'POST sent — Sheet तपासा'});
    }
  })
  .catch(function(err){
    jsonpRequest(params, onResult);
  });
}

function smartSaveRaw(data, onResult) {
  var url=getUrl();
  if(!url){ onResult({status:'nourl'}); return; }
  // ===== AUDIT LOG (V19.8): प्रत्येक Save सोबत User माहिती पाठवा =====
  if (currentUser) {
    data.auditUser = currentUser.username;
    data.auditRole = currentUser.role;
  }
  var qs=Object.keys(data).map(function(k){
    return encodeURIComponent(k)+'='+encodeURIComponent(data[k]==null?'':String(data[k]));
  }).join('&');
  if((url.length+qs.length) < 7500){
    jsonpRequest(data, function(r){
      if(r.status==='error' && r.message && r.message.indexOf('load failed')!==-1){
        fetchPost(data, onResult);
      } else {
        onResult(r);
      }
    });
  } else {
    fetchPost(data, onResult);
  }
}


// =====================================================
// 📶 OFFLINE "PENDING SAVES" QUEUE (V19.35)
// नेट गेल्यामुळे Save अयशस्वी झाल्यास माहिती फोनमध्येच (localStorage) राखली जाते व नेट परत आल्यावर आपोआप पाठवली जाते.
// प्रत्येक Save सोबत reqId जातो — सर्व्हरने आधी स्वीकारलेली Save पुन्हा आल्यास दुबार नोंद होत नाही.
// =====================================================
var PENDING_KEY = 'sgs_pending_saves_v1';
var QUEUEABLE_ACTIONS = ['saveAttendance','saveFees','saveDiary','saveTransport','saveStudentContact','saveNotice','saveEarlyLeave','markEarlyLeaveOut','saveScholarship'];
var _pendingFlushing = false;

function pendingLoad() {
  try { return JSON.parse(localStorage.getItem(PENDING_KEY) || '[]') || []; } catch (e) { return []; }
}
function pendingStore(list) {
  try { localStorage.setItem(PENDING_KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
}
function newReqId() {
  return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function isNetworkFailure(r) {
  if (!r) return true;
  if (r.status === 'timeout') return true;
  if (r.status === 'error' && r.message && /fetch error|failed to fetch|network|load failed|timeout|empty response/i.test(r.message)) return true;
  return false;
}
function friendlyMsg(m) {
  if (/unknown action/i.test(m || '')) {
    return 'Apps Script मध्ये Code.gs ची नवीन आवृत्ती अजून Deploy झालेली नाही (' + m + '). Code.gs paste करा → Deploy → Manage deployments → ✏️ Edit → Version: "New version" → Deploy.';
  }
  return m;
}
function errTxt(r) {
  if (r && r.status === 'queued') return r.message;
  return '❌ ' + friendlyMsg(r && r.message ? r.message : 'Failed');
}

function smartSave(data, onResult) {
  var queueable = QUEUEABLE_ACTIONS.indexOf(data.action) !== -1;
  if (queueable && !data.reqId) data.reqId = newReqId();
  if (queueable && ((typeof navigator !== 'undefined' && navigator.onLine === false) || (currentUser && currentUser.offline))) {
    return pendingEnqueue(data, onResult);
  }
  smartSaveRaw(data, function(r) {
    if (r && r.status === 'error' && !isNetworkFailure(r)) cerrCount('savefail', data.action);   // V19.61: Save अपयश (संख्या)
    if (queueable && isNetworkFailure(r)) { pendingEnqueue(data, onResult); return; }
    if (r && r.status === 'ok' && queueable) setTimeout(pendingFlush, 600); // जोडणी चालू असल्याचा पुरावा — जुने Pending पाठवा
    if (onResult) onResult(r);
  });
}

function pendingEnqueue(data, onResult) {
  var list = pendingLoad();
  var copy = JSON.parse(JSON.stringify(data)); delete copy.token; // Token कायमस्वरूपी साठवू नका
  list.push({ data: copy, queuedAt: Date.now(), by: (currentUser ? currentUser.username : '') });
  var stored = pendingStore(list);
  pendingUpdateBadge();
  if (onResult) onResult(stored
    ? { status: 'queued', message: (currentUser && currentUser.offline && !(typeof navigator !== 'undefined' && navigator.onLine === false) ? '📴 ऑफलाइन Login — माहिती फोनमध्ये Pending ठेवली आहे; पुन्हा Login केल्यावर Save होईल.' : '📶 नेट उपलब्ध नाही — माहिती फोनमध्ये Pending ठेवली आहे; नेट आल्यावर आपोआप Save होईल.') + ' (Pending: ' + list.length + ')' }
    : { status: 'error', message: 'नेट नाही आणि Pending जतन करता आले नाही (फोनची साठवण भरली आहे).' });
}

function pendingFlush(manual) {
  if (_pendingFlushing) return;
  var list = pendingLoad();
  if (!list.length) { pendingUpdateBadge(); return; }
  if (!currentUser || currentUser.offline) { pendingUpdateBadge(); return; } // Login नंतरच पाठवा — खरा Token आवश्यक (ऑफलाइन सत्रात नाही)
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { pendingUpdateBadge(); return; }
  if (manual) {   // V19.61: हाताने "आत्ता पाठवा" = अयशस्वी नोंदींचाही पुन्हा प्रयत्न (फक्त स्वतःच्या)
    var all0 = pendingLoad(), ch0 = false;
    all0.forEach(function(x) { if (x.failed && pvMine(x)) { x.failed = false; ch0 = true; } });
    if (ch0) pendingStore(all0);
  }
  _pendingFlushing = true;
  pendingUpdateBadge('⏳ पाठवत आहे...');
  var sent = 0, dropped = 0;
  function next() {
    var cur = pendingLoad();
    var idx = -1;
    for (var i = 0; i < cur.length; i++) {
      if (!cur[i].failed && (!cur[i].by || !currentUser || cur[i].by === currentUser.username)) { idx = i; break; } // दुसऱ्या User च्या नोंदी त्याच्या Login नंतरच जातात; अयशस्वी नोंदी आपोआप पुन्हा पाठवल्या जात नाहीत
    }
    if (idx === -1) { finish(); return; }
    var item = cur[idx];
    smartSaveRaw(item.data, function(r) {
      var rest = pendingLoad(), pos = -1;
      for (var j = 0; j < rest.length; j++) {
        if (rest[j].queuedAt === item.queuedAt && rest[j].data.reqId === item.data.reqId) { pos = j; break; }
      }
      if (isNetworkFailure(r)) { if (pos > -1) { rest[pos].lastError = 'नेट/Timeout — पुन्हा प्रयत्न होईल'; rest[pos].lastTry = Date.now(); pendingStore(rest); } finish(); return; } // नेट अजून अस्थिर — नंतर पुन्हा प्रयत्न
      if (r && r.code === 'auth') { finish(); return; } // Session संपले — पुन्हा Login नंतर पाठवू
      if (r && r.status === 'ok') { if (pos > -1) rest.splice(pos, 1); pendingStore(rest); sent++; next(); return; }
      // V19.61: सर्व्हरने तार्किक नकार दिला — नोंद पुसली जात नाही; "अयशस्वी" म्हणून राहते (Pending पान उघडून पाहता/पुन्हा पाठवता/रद्द करता येते)
      if (pos > -1) { rest[pos].failed = true; rest[pos].lastError = (r && r.message) ? String(r.message).slice(0, 200) : 'सर्व्हरने नकार दिला'; rest[pos].tries = (rest[pos].tries || 0) + 1; rest[pos].lastTry = Date.now(); pendingStore(rest); }
      dropped++;
      next();
    });
  }
  function finish() {
    _pendingFlushing = false;
    pendingUpdateBadge();
    if (sent) showCacheToast('✅ ' + sent + ' Pending Save झाल्या.', '#1a4a2a', '#b0ffc8');
    if (dropped) showCacheToast('⚠️ ' + dropped + ' Pending नोंदी सर्व्हरने नाकारल्या — 📶 बटण दाबून पहा (नोंदी पुसल्या नाहीत).', '#5a2020', '#ffb0b0');
    if (sent && typeof tchLoadDashboard === 'function' && currentUser && currentUser.role === 'teacher') { try { tchLoadDashboard(); } catch (e) {} }
  }
  next();
}

function pendingUpdateBadge(txt) {
  var el = document.getElementById('pendingSavesBadge');
  var n = pendingLoad().length, nf = pendingFailedCount();
  var dPend = document.getElementById('digest_pending');
  if (dPend) {
    dPend.textContent = n + ' प्रलंबित';
    dPend.className = 'digest-val ' + (n > 0 ? 'is-warn' : 'is-ok');
  }
  if (!el) return;
  if (!n && !txt) { el.style.display = 'none'; el.className = ''; return; }
  el.style.display = 'block';
  el.className = nf ? 'pv-badge-bad' : '';
  el.textContent = txt || ('📶 Pending Saves: ' + n + (nf ? ' (⚠️ ' + nf + ' अयशस्वी)' : '') + ' — दाबा = पहा / पाठवा');
}

// =====================================================================
// ===== V19.61 (अ-५) — Pending Saves पाहण्याची सोय (badge दाबल्यावर) =====
// प्रत्येक नोंद: वेळ, प्रकार, कोणाची, वय (>३ दिवस इशारा), स्थिती (वाट पाहत/अयशस्वी + शेवटचा संदेश). नोंद कधीही स्वयंचलितपणे पुसली जात नाही.
// दुसऱ्या User ची नोंद दिसते पण लॉक (त्याच्या Login नंतरच जाते). रद्द/सर्व पुसा = फक्त स्वतःच्या नोंदी, पुष्टीसह; आधी JSON जतन करण्याचा पर्याय.
// =====================================================================
var PV_OLD_MS = 3 * 24 * 3600 * 1000;
function pvFmtTime(ts) {
  var d = new Date(ts); if (isNaN(d.getTime())) return '';
  function z(n) { return (n < 10 ? '0' : '') + n; }
  return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
}
function pvFmtDate(v) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(v || ''); }
function pvAge(ts) {
  var ms = Date.now() - ts; if (ms < 0) ms = 0;
  var m = Math.floor(ms / 60000); if (m < 60) return m + ' मिनिटे';
  var h = Math.floor(m / 60); if (h < 48) return h + ' तास';
  return Math.floor(h / 24) + ' दिवस';
}
function pvLabel(d) {
  d = d || {};
  var cls = ((d.iyatta || '') + ' ' + (d.tukdi || '')).trim();
  switch (d.action) {
    case 'saveAttendance': return 'हजेरी — ' + (cls ? classToMr(String(d.iyatta || '')) + ' ' + (d.tukdi || '') : '') + ' — ' + pvFmtDate(d.date);
    case 'saveFees': return 'फी — ' + (d.fullName || d.regNo || '');
    case 'saveDiary': return 'Diary — ' + (d.regNo || '');
    case 'saveTransport': return 'प्रवास माहिती — ' + (d.regNo || '');
    case 'saveStudentContact': return 'संपर्क क्रमांक — ' + (d.fullName || d.regNo || '');
    case 'saveNotice': return 'नोटीस — ' + (d.title || '');
    case 'saveEarlyLeave': return 'घरी जाणारे — ' + cls + ' — ' + pvFmtDate(d.date);
    case 'markEarlyLeaveOut': return 'घरी गेला/नाही — ' + (d.regNo || '');
    case 'saveScholarship': return 'शिष्यवृत्ती — ' + (d.regNo || '');
    default: return String(d.action || 'अज्ञात नोंद');
  }
}
function pendingFailedCount() { return pendingLoad().filter(function(x) { return x.failed; }).length; }
function pvMine(it) { return !it.by || !currentUser || it.by === currentUser.username; }
function pendingOpenViewer() {
  var ex = document.getElementById('pendingModal'); if (ex) ex.remove();
  var ov = document.createElement('div'); ov.id = 'pendingModal';
  ov.onclick = function(e) { if (e.target === ov) pendingCloseViewer(); };
  document.body.appendChild(ov);
  pendingRenderViewer();
}
function pendingCloseViewer() { var m = document.getElementById('pendingModal'); if (m) m.remove(); pendingUpdateBadge(); }
function pendingRenderViewer() {
  var ov = document.getElementById('pendingModal'); if (!ov) return;
  var list = pendingLoad(), offline = !!(currentUser && currentUser.offline), html = '';
  html += '<div class="pv-box"><div class="pv-head"><h3>📶 Pending Saves (' + list.length + ')</h3><button class="btn btn-gray btn-sm" onclick="pendingCloseViewer()">✖ बंद</button></div>';
  if (offline) html += '<div class="pv-err">📴 ऑफलाइन सत्र — नोंदी पाठवण्यासाठी नेट असताना <b>पुन्हा Login करा</b>.</div>';
  if (!list.length) {
    html += '<div class="hs-empty" style="margin:12px 0">✅ कोणतीही Pending नोंद नाही.</div>';
  } else {
    html += '<div class="pv-actions"><button class="btn btn-gold btn-sm" id="pv_retry" onclick="pendingViewerRetry()">🔄 आत्ता पुन्हा पाठवा</button>' +
      '<button class="btn btn-blue btn-sm" id="pv_export" onclick="pendingExportJson()">💾 JSON म्हणून जतन करा</button>' +
      '<button class="btn btn-red btn-sm" id="pv_clear" onclick="pendingClearMine()">🗑️ माझ्या सर्व नोंदी पुसा</button></div>' +
      '<div class="pv-note2">ℹ️ नोंदी कधीही आपोआप पुसल्या जात नाहीत. रद्द करण्यापूर्वी "💾 JSON म्हणून जतन करा" ने प्रत ठेवा.</div>';
    list.forEach(function(it) {
      var mine = pvMine(it), old = (Date.now() - (it.queuedAt || 0)) > PV_OLD_MS, key = pmEsc(String(it.data && it.data.reqId || ''));
      html += '<div class="pv-item' + (it.failed ? ' pv-failed' : '') + (mine ? '' : ' pv-locked') + '" data-q="' + (it.queuedAt || 0) + '">' +
        '<div class="pv-title">' + pmEsc(pvLabel(it.data)) + '</div>' +
        '<div class="pv-meta">🕒 ' + pmEsc(pvFmtTime(it.queuedAt)) + ' • वय: ' + pmEsc(pvAge(it.queuedAt || 0)) + ' • 👤 ' + pmEsc(it.by || '—') + '</div>' +
        '<div style="margin-top:5px">' +
        (it.failed ? '<span class="pv-tag pv-bad">❌ अयशस्वी</span>' : '<span class="pv-tag">⏳ वाट पाहत</span>') +
        (old ? '<span class="pv-tag pv-old">⚠️ ३ दिवसांपेक्षा जुनी</span>' : '') +
        (mine ? '' : '<span class="pv-tag">🔒 ' + pmEsc(it.by) + ' च्या Login नंतर जाईल</span>') + '</div>' +
        (it.lastError ? '<div class="pv-err">शेवटचा संदेश: ' + pmEsc(it.lastError) + (it.tries ? ' (प्रयत्न: ' + it.tries + ')' : '') + '</div>' : '') +
        (mine ? '<div style="margin-top:6px"><button class="btn btn-red btn-sm pv-cancel" onclick="pendingCancelOne(\'' + key + '\',' + (it.queuedAt || 0) + ')">❌ ही नोंद रद्द करा</button></div>' : '') +
        '</div>';
    });
  }
  ov.innerHTML = html + '</div>';
}
function pendingViewerRetry() {
  if (!currentUser || currentUser.offline) { pendingRenderViewer(); return; }
  pendingFlush(true);
  setTimeout(pendingRenderViewer, 400);
}
function pendingCancelOne(reqId, queuedAt) {
  if (!confirm('ही Pending नोंद रद्द करायची? ती सर्व्हरवर कधीच जाणार नाही.\n\n(आधी "💾 JSON म्हणून जतन करा" ने प्रत ठेवणे सुचवले जाते.)')) return;
  var list = pendingLoad();
  for (var i = 0; i < list.length; i++) {
    if (list[i].queuedAt === queuedAt && String(list[i].data && list[i].data.reqId || '') === String(reqId) && pvMine(list[i])) { list.splice(i, 1); break; }
  }
  pendingStore(list); pendingUpdateBadge(); pendingRenderViewer();
}
function pendingClearMine() {
  var mine = pendingLoad().filter(pvMine).length;
  if (!mine) return;
  if (!confirm('तुमच्या ' + mine + ' Pending नोंदी पुसायच्या? ही कृती परत करता येत नाही.\n\nआधी "💾 JSON म्हणून जतन करा" वापरले आहे का?')) return;
  if (!confirm('खात्री? ' + mine + ' नोंदी कायमच्या पुसल्या जातील (दुसऱ्या User च्या नोंदी तशाच राहतील).')) return;
  pendingStore(pendingLoad().filter(function(x) { return !pvMine(x); }));
  pendingUpdateBadge(); pendingRenderViewer();
}
function pendingExportJson() {
  var list = pendingLoad(); if (!list.length) return;
  var blob = new Blob([JSON.stringify({exportedAt: new Date().toISOString(), app: (typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''), by: currentUser ? currentUser.username : '', items: list}, null, 1)], {type: 'application/json'});
  var a = document.createElement('a'), d = new Date();
  function z(n) { return (n < 10 ? '0' : '') + n; }
  a.href = URL.createObjectURL(blob); a.download = 'pending_saves_' + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '_' + z(d.getHours()) + z(d.getMinutes()) + '.json';
  document.body.appendChild(a); a.click();
  setTimeout(function() { URL.revokeObjectURL(a.href); if (a.parentNode) a.parentNode.removeChild(a); }, 500);
}

function initPendingQueue() {
  window.addEventListener('online', function() { setTimeout(pendingFlush, 800); });
  window.addEventListener('offline', function() { pendingUpdateBadge(); });
  setInterval(function() { if (pendingLoad().length) pendingFlush(); }, 30000);
  document.addEventListener('visibilitychange', function() { if (!document.hidden && pendingLoad().length) pendingFlush(); });
  pendingUpdateBadge();
  if (pendingLoad().length) setTimeout(pendingFlush, 2500);
}

// =====================================================
// 🔥 Backend "Warm-up" — Apps Script Cold-start मुळे पहिल्या Login ला होणारा विलंब कमी करण्यासाठी (V19.35)
// पान उघडताच व अॅप बराच वेळानंतर पुन्हा समोर आल्यावर शांतपणे एक हलकी विनंती पाठवतो.
// =====================================================
var _lastWarmUp = 0;
function warmUpBackend() {
  if (!getUrl()) return;
  if (Date.now() - _lastWarmUp < 4 * 60 * 1000) return;
  _lastWarmUp = Date.now();
  try { fetch(getUrl() + '?action=ping&t=' + Date.now(), { method: 'GET', mode: 'no-cors', redirect: 'follow' }).catch(function(){}); } catch (e) {}
}
function initWarmUp() {
  warmUpBackend();
  document.addEventListener('visibilitychange', function() { if (!document.hidden) warmUpBackend(); });
}

function testConnection(){
  var st=document.getElementById('testStatus');
  var url=getUrl();
  if(!url){
    st.style.display='block'; st.style.background='#5a2020'; st.style.color='#ffb0b0';
    st.textContent='⚠️ आधी URL टाका!'; return;
  }
  st.style.display='block'; st.style.background='#2a3a5a'; st.style.color='#cfe0ff';
  st.textContent='⏳ Connection test करत आहे...';
  fetchRequest({action:'ping'}, function(r){
    if(r.status==='ok'){
      st.style.background='#1a4a2a'; st.style.color='#b0ffc8';
      st.textContent='✅ Connected! '+(r.message||'Apps Script चालू आहे!');
    } else if(r.status==='timeout'){
      st.style.background='#5a2020'; st.style.color='#ffb0b0';
      st.innerHTML='❌ Timeout. <b>Steps:</b><br>'
        +'1) Apps Script → Deploy → <b>New deployment</b><br>'
        +'2) Type: Web app | Execute as: Me | Access: <b>Anyone</b><br>'
        +'3) नवीन /exec URL copy करा → वरती paste करा → Test';
    } else if(r.status==='error'){
      st.style.background='#5a2020'; st.style.color='#ffb0b0';
      st.innerHTML='❌ Error: '+(r.message||'')+
        '<br><br><b>🔧 Fix:</b><br>'
        +'1) Apps Script उघडा → खालील Code section मधून code copy → paste → Save<br>'
        +'2) Deploy → <b>New deployment</b><br>'
        +'3) Execute as: <b>Me</b> &nbsp;|&nbsp; Who has access: <b>Anyone</b><br>'
        +'4) Deploy → नवीन URL copy → वरती paste → Test';
    } else {
      st.style.background='#1a4a2a'; st.style.color='#b0ffc8';
      st.textContent='✅ '+(r.message||'Connected!');
    }
  });
}

function doSearch(q, onResult) {
  // ⚡ Cache मध्ये आधी शोधा — instant result
  if (studentCache.loaded && studentCache.data.length > 0) {
    var cached = searchInCache(q);
    if (cached) {
      onResult({status: 'found', data: cached, rowIndex: cached._rowIndex || 0, source: 'cache'});
      return;
    } else {
      // Cache loaded पण सापडला नाही — Cloud वर try करा (नवीन student असेल)
      fetchRequest({action:'search', q:q}, function(r){
        if (r.status === 'found' && r.data) {
          r.data._rowIndex = r.rowIndex || 0;
          updateCacheEntry(r.data);
        }
        if(r.status==='error' || !r.status){
          jsonpRequest({action:'search', q:q}, onResult);
        } else {
          onResult(r);
        }
      });
      return;
    }
  }
  // Cache नाही — Cloud वर शोधा (जुनी पद्धत)
  fetchRequest({action:'search', q:q}, function(r){
    if(r.status==='error' || !r.status){
      jsonpRequest({action:'search', q:q}, onResult);
    } else {
      onResult(r);
    }
  });
}

function searchStudent(pfx) {
  var pageName = pfx === 's' ? 'student' : (pfx === 'lc' ? 'lc' : (pfx === 'bf' ? 'bonafide' : 'attendance'));
  if (!canUsePage(pageName)) {
    showStatus('bf', '⚠️ या user ला हा tab वापरण्याचा अधिकार नाही.', 'err');
    return;
  }
  var qEl=document.getElementById(pfx+'_regNo');
  var q=qEl?qEl.value.trim():'';
  if(!q){ showStatus(pfx,'⚠️ रजिस्टर नंबर टाका!','err'); return; }
  if(!getUrl()){ showStatus(pfx,'⚠️ वरती Apps Script URL टाका!','err'); return; }
  var srcLabel = (studentCache.loaded && studentCache.data.length > 0) ? '⚡ Cache मध्ये' : '☁️ Cloud मध्ये';
  showStatus(pfx, srcLabel + ' Reg No "'+q+'" शोधत आहे...','ok');
  doSearch(q, function(result){
    if(result.status==='nourl'){ showStatus(pfx,'⚠️ URL टाका!','err'); return; }
    if(result.status==='timeout'){ showStatus(pfx,'❌ Timeout — URL बरोबर आहे का?','err'); return; }
    if(result.status==='error'){ showStatus(pfx,'❌ Error: '+result.message,'err'); return; }
    if(result.status==='notfound') {
      rowTracker[pfx]=null;
      var ub=document.getElementById(pfx==='s'?'s_updateBtn':pfx+'_updateBtn');
      if(ub) ub.style.display='none';
      var ri=document.getElementById(pfx+'_rowInfo'); if(ri) ri.textContent='';
      if(pfx==='s'){
        showStatus(pfx,'ℹ️ Reg No "'+q+'" सापडला नाही — नवीन माहिती भरा आणि 💾 Save करा.','ok');
        var r2=document.getElementById('s_regNo2'); if(r2) r2.value=q;
      } else {
        showStatus(pfx,'❌ Reg No "'+q+'" Students मध्ये सापडला नाही. आधी विद्यार्थी नोंदणी करा.','err');
      }
      return;
    }
    rowTracker[pfx]=result.rowIndex;
    fillModule(pfx,result.data);
    if (pfx === 'lc') lcResetSpecific();   // V19.59: मागील विद्यार्थ्याची LC-विशेष मूल्ये राहू नयेत
    if (pfx === 's' || !result.data.photoUrl) refreshPhotoUrlForRecord(pfx, result.data.regNo || result.data.studentId || q);
    var ub=document.getElementById(pfx==='s'?'s_updateBtn':pfx+'_updateBtn');
    if(ub) ub.style.display='';
    var ri=document.getElementById(pfx+'_rowInfo');
    if(ri) ri.textContent='(Row #'+result.rowIndex+')';
    var src = result.source === 'cache' ? ' ⚡ Cache' : ' ☁️ Cloud';
    var nextMsg = (pfx === 's' && canEditStudent()) || (pfx !== 's' && canEdit()) ? ' — बदल करून ✏️ Update दाबा.' : ' — प्रमाणपत्र पाहा / Print/PDF दाबा.';
    var _mainMsg = '✅ सापडला!'+src+' ('+result.data.firstName+') Row #'+result.rowIndex+nextMsg;
    showStatus(pfx,_mainMsg,'ok');
    applyFormPermissions();
    if (pfx === 'lc') lcLoadSaved(result.data, q, _mainMsg);   // V19.59
  });
}

function refreshPhotoUrlForRecord(pfx, regNo) {
  if (!regNo || !getUrl()) return;
  fetchRequest({action:'getPhotoUrl', regNo:regNo}, function(r){
    if (!r || r.status !== 'ok' || !r.photoUrl) return;
    var targetId = pfx === 's' ? 's_photoUrl' : (pfx === 'bf' ? 'bf_stxt___photoUrl' : (pfx === 'at' ? 'at_stxt___photoUrl' : ''));
    var target = targetId ? document.getElementById(targetId) : null;
    if (target) target.value = r.photoUrl;
    if (pfx === 's') {
      var prevImg=document.getElementById('s_photoPreview');
      var prevIcon=document.getElementById('s_photoIcon');
      var prevTxt=document.getElementById('s_photoTxt');
      if(prevImg){prevImg.src=r.photoUrl;prevImg.style.display='block';}
      if(prevIcon) prevIcon.style.display='none';
      if(prevTxt) prevTxt.style.display='none';
      showPhotoStatus('✅ Drive फोटो', 'ok');
    }
    if (studentCache.loaded) {
      patchCacheEntry(regNo, {photoUrl: r.photoUrl});
    }
  });
}

function fillModule(pfx,d) {
  function set(id,v){ var e=document.getElementById(id); if(e) e.value=(v===null||v===undefined)?'':String(v); }
  if(pfx==='s'){
    set('s_acYear',d.acYear); set('s_regNo',d.regNo); set('s_regNo2',d.regNo);
    set('s_studentId',d.studentId); set('s_studentId2',d.studentId);
    set('s_bookNo',d.bookNo); set('s_aadhar',d.aadhar);
    set('s_iyatta',d.iyatta); set('s_tukdi',d.tukdi); set('s_pen',d.pen); set('s_rollNo',d.rollNo);
    set('s_firstName',d.firstName);
    set('s_motherName',d.motherName); set('s_gender',d.gender); set('s_religion',d.religion);
    set('s_caste',d.caste); set('s_subcaste',d.subcaste); set('s_dob',d.dob); set('s_dobWords',d.dobWords);
    set('s_category',d.category); set('s_minority',d.minority);
    set('s_nationality',d.nationality||'Indian'); set('s_motherTongue',d.motherTongue||'मराठी');
    set('s_birthVillage',d.birthVillage);
    set('s_prevSchool',d.prevSchool); set('s_admissionDate',d.admissionDate);
    set('s_admissionClass',d.admissionClass); set('s_address',d.address);
    set('s_whatsappMobile',d.whatsappMobile); set('s_alternateMobile',d.alternateMobile);
    autoDobWords();
    var ah=document.getElementById('s_aadhar'); if(ah) validateAadhar(ah);
    // Drive फोटो असल्यास load करा
    set('s_photoUrl', d.photoUrl||'');
    if(d.photoUrl){
      var prevImg=document.getElementById('s_photoPreview');
      var prevIcon=document.getElementById('s_photoIcon');
      var prevTxt=document.getElementById('s_photoTxt');
      var pSt=document.getElementById('s_photoStatus');
      if(prevImg){prevImg.src=d.photoUrl;prevImg.style.display='block';}
      if(prevIcon) prevIcon.style.display='none';
      if(prevTxt) prevTxt.style.display='none';
      if(pSt){pSt.style.display='block';pSt.style.background='#1a4a2a';pSt.style.color='#7ef7a0';pSt.textContent='✅ Drive फोटो';}
    } else {
      var prevImg=document.getElementById('s_photoPreview');
      var prevIcon=document.getElementById('s_photoIcon');
      var prevTxt=document.getElementById('s_photoTxt');
      var pSt=document.getElementById('s_photoStatus');
      if(prevImg){prevImg.src='';prevImg.style.display='none';}
      if(prevIcon) prevIcon.style.display='';
      if(prevTxt) prevTxt.style.display='';
      if(pSt) pSt.style.display='none';
    }
  } else if(pfx==='lc'){
    set('lc_regNo',d.regNo||d.studentId); set('lc_stxt1',d.regNo||d.studentId);
    set('lc_stxt11',d.firstName);
    set('lc_stxt15',d.gender); set('lc_stxt19',d.dob); set('lc_stxt20',d.dobWords);
    set('lc_stxt7',d.iyatta); set('lc_stxt8',d.tukdi||''); set('lc_stxt16',d.religion); set('lc_stxt17',d.caste);
    set('lc_stxt21',d.nationality||'Indian'); set('lc_stxt22',d.motherTongue);
    set('lc_stxt57',d.admissionDate); set('lc_stxt58',d.admissionClass);
    set('lc_stxt82_m',''); set('lc_stxt82_y',''); set('lc_stxt82',''); set('lc_stxt73','चांगला'); set('lc_stxt74','चांगली');   // V19.58
    set('lc_stxt___aadhar',d.aadhar); set('lc_stxt___mother',d.motherName);
    set('lc_stxt___village',d.birthVillage); set('lc_stxt___village_show',d.birthVillage||'');
    set('lc_stxt___district',d.birthDistrict); set('lc_stxt___state',d.state);
    set('lc_stxt___prevSchool',d.prevSchool); set('lc_stxt___gender',d.gender);
    set('lc_stxt___pen',d.pen); set('lc_stxt___bookNo',d.bookNo);
    set('lc_stxt___subcaste',d.subcaste); set('lc_stxt___country',d.country||'India');
    set('lc_stxt72',''); // नवीन student load — LC serial reset
    window._activeLcRequest = (window._lcRequestsList || []).filter(function(req) {
      return req.status !== 'Issued' && ((d.regNo && String(req.regNo) === String(d.regNo)) || (d.studentId && String(req.studentId) === String(d.studentId)));
    })[0] || null;
    try { updateLcWorkflowButtons(); } catch (eLc) {}
  } else if(pfx==='bf'){
    set('bf_regNo',d.regNo||d.studentId); set('bf_stxt1',d.regNo||d.studentId);
    set('bf_stxt11',d.firstName);
    set('bf_stxt19',d.dob); set('bf_stxt20',d.dobWords); set('bf_stxt7',d.iyatta);
    set('bf_stxt8',d.tukdi); set('bf_stxt16',d.religion); set('bf_stxt17',d.caste);
    set('bf_stxt21',d.nationality||'Indian'); set('bf_stxt4',d.admissionDate);
    set('bf_stxt5',d.admissionClass); set('bf_stxt9',d.contact); set('bf_stxt14',d.address);
    set('bf_stxt57',new Date().toISOString().slice(0,10));
    set('bf_stxt___gender',d.gender); set('bf_stxt___birthVillage',d.birthVillage); set('bf_stxt___birthVillage_show',d.birthVillage||'');
    set('bf_stxt___taluka',d.taluka); set('bf_stxt___district',d.birthDistrict);
    set('bf_stxt___pen',d.pen); set('bf_stxt___photoUrl',d.photoUrl||'');
    set('bf_stxt___certNo',''); // नवीन student load — serial reset
    syncBFPurposeUI(''); // purpose dropdown reset
  } else if(pfx==='at'){
    set('at_regNo',d.regNo||d.studentId); set('at_stxt1',d.regNo||d.studentId);
    set('at_stxt11',d.firstName);
    set('at_stxt15',d.gender); set('at_stxt19',d.dob); set('at_stxt7',d.iyatta);
    set('at_stxt8',d.tukdi); set('at_stxt57',new Date().toISOString().slice(0,10));
    set('at_stxt___pen',d.pen); set('at_stxt___photoUrl',d.photoUrl||'');
    set('at_stxt___certNo',''); // नवीन student load — serial reset
    syncATPurposeUI(''); // purpose dropdown reset
  }
}

function collectStudent() {
  function g(id){ var e=document.getElementById(id); return e?e.value:''; }
  return {
    acYear:g('s_acYear'),regNo:g('s_regNo2'),studentId:g('s_studentId2'),
    bookNo:g('s_bookNo'),aadhar:g('s_aadhar'),iyatta:g('s_iyatta'),tukdi:g('s_tukdi'),
    pen:g('s_pen'),rollNo:g('s_rollNo'),firstName:g('s_firstName'),
    motherName:g('s_motherName'),gender:g('s_gender'),
    religion:g('s_religion'),caste:g('s_caste'),subcaste:g('s_subcaste'),
    category:g('s_category'),minority:g('s_minority'),
    dob:g('s_dob'),dobWords:g('s_dobWords'),nationality:g('s_nationality'),
    motherTongue:g('s_motherTongue'),birthVillage:g('s_birthVillage'),
    prevSchool:g('s_prevSchool'),admissionDate:g('s_admissionDate'),
    admissionClass:g('s_admissionClass'),address:g('s_address'),
    photoUrl:g('s_photoUrl'),whatsappMobile:g('s_whatsappMobile'),alternateMobile:g('s_alternateMobile')
  };
}

// =====================================================
// 📷 PHOTO — Compress + Google Drive Upload
// =====================================================
function estimateBase64Bytes(b64) {
  return Math.ceil((b64 || '').length * 3 / 4);
}

function compressPhoto(file, maxBytes, onDone) {
  var reader = new FileReader();
  reader.onload = function(e) {
    var img = new Image();
    img.onload = function() {
      var maxSide = 260;
      var quality = 0.78;
      var best = '';
      var bestBytes = Infinity;

      for (var attempt = 0; attempt < 14; attempt++) {
        var w = img.width, h = img.height;
        var scale = Math.min(maxSide / w, maxSide / h, 1);
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(70, Math.round(w * scale));
        canvas.height = Math.max(70, Math.round(h * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        var b64 = canvas.toDataURL('image/jpeg', quality).split(',')[1];
        var bytes = estimateBase64Bytes(b64);
        best = b64;
        bestBytes = bytes;
        if (bytes <= maxBytes) break;
        if (quality > 0.42) quality -= 0.08;
        else maxSide = Math.max(90, Math.round(maxSide * 0.84));
      }
      onDone(best, bestBytes);
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function showPhotoStatus(msg, type) {
  var el = document.getElementById('s_photoStatus');
  if(!el) return;
  el.style.display = 'block';
  el.style.background = type==='ok' ? '#1a4a2a' : type==='err' ? '#5a2020' : '#2a3a5a';
  el.style.color = type==='ok' ? '#7ef7a0' : type==='err' ? '#ffb0b0' : '#cfe0ff';
  el.textContent = msg;
}

function confirmUploadedPhotoUrl(regNo, onDone) {
  jsonpRequest({action:'getPhotoUrl', regNo:regNo || ''}, function(r){
    if (r && r.status === 'ok' && r.photoUrl) {
      var photoUrl = r.photoUrl;
      var urlEl = document.getElementById('s_photoUrl');
      if (urlEl) urlEl.value = photoUrl;
      showPhotoStatus('✅ Drive ला Save!', 'ok');
      onDone(photoUrl);
      return;
    }
    var msg = r && r.message ? r.message : (r && r.status ? r.status : 'Photo URL मिळाली नाही');
    showPhotoStatus('⚠️ Upload confirm नाही', 'err');
    onDone('', msg);
  });
}

function postPhotoViaHiddenForm(url, regNo, b64, onPosted) {
  var iframeName = 'photoUploadFrame_' + Date.now();
  var iframe = document.createElement('iframe');
  iframe.name = iframeName;
  iframe.style.display = 'none';
  document.body.appendChild(iframe);

  var form = document.createElement('form');
  form.method = 'POST';
  form.action = url;
  form.target = iframeName;
  form.style.display = 'none';

  function add(name, value) {
    var input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value || '';
    form.appendChild(input);
  }

  add('action', 'uploadPhoto');
  add('regNo', regNo || '');
  add('photoData', b64);
  add('mimeType', 'image/jpeg');
  document.body.appendChild(form);
  form.submit();

  setTimeout(function(){
    if (form.parentNode) form.parentNode.removeChild(form);
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    onPosted();
  }, 4500);
}

function uploadPhotoByChunks(regNo, b64, mimeType, onDone) {
  // V19.46.1: प्रत्येक पायरीला (Start / Chunk / Finish) स्वतंत्र पुन्हा-प्रयत्न व स्पष्ट त्रुटी-संदेश.
  // सर्व पायरी पुन्हा चालवणे सुरक्षित: Start/Chunk = Cache मध्ये तीच नोंद पुन्हा ठेवणे; Finish = जुनी फाइल नवीने बदलते.
  var uploadId = 'ph_' + Date.now() + '_' + Math.floor(Math.random() * 1e6);
  var chunkSize = 1400;
  var MAX_TRIES = 3;
  var chunks = [];
  for (var i = 0; i < b64.length; i += chunkSize) chunks.push(b64.slice(i, i + chunkSize));
  var total = chunks.length;
  var t0 = Date.now();

  function fail(msg) {
    showPhotoStatus('❌ ' + msg, 'err');
    onDone('', msg);
  }
  function isTransient(r) {
    return !r || r.status === 'timeout' || (r.status === 'error' && /Empty response|Fetch error|network|Failed to fetch/i.test(r.message || ''));
  }
  // एक पायरी: params पाठवा; क्षणिक अपयशावर ३ वेळा; शेवटी (result, tries) परत
  function step(label, params, progressText, cb) {
    var tries = 0;
    (function attempt() {
      tries++;
      showPhotoStatus(progressText + (tries > 1 ? ' — पुन्हा प्रयत्न ' + tries + '/' + MAX_TRIES : ''), 'info');
      jsonpRequest(JSON.parse(JSON.stringify(params)), function(r) {
        if (isTransient(r) && tries < MAX_TRIES) { setTimeout(attempt, 1500); return; }
        cb(r, tries);
      });
    })();
  }
  function failStep(label, r, tries, fallbackMsg) {
    var secs = Math.round((Date.now() - t0) / 1000);
    if (r && r.status === 'timeout') {
      fail('Timeout — पायरी: ' + label + ' (' + tries + ' प्रयत्न, एकूण ' + secs + ' से.). सर्व्हर मंद/व्यस्त आहे; थोड्या वेळाने पुन्हा प्रयत्न करा.');
    } else {
      fail('पायरी: ' + label + ' — ' + ((r && r.message) || fallbackMsg));
    }
  }

  step('Start', {action:'photoChunkStart', uploadId:uploadId, regNo:regNo || '', mimeType:mimeType || 'image/jpeg', count:total},
    '⏳ Upload सुरू...', function(startResult, tries) {
    if (!startResult || startResult.status !== 'ok') {
      failStep('Start', startResult, tries, 'Apps Script मध्ये photoChunkStart action नाही. Code update करून redeploy करा.');
      return;
    }
    sendChunk(0);
  });

  function sendChunk(idx) {
    if (idx >= total) {
      step('Finish', {action:'photoChunkFinish', uploadId:uploadId, regNo:regNo || '', mimeType:mimeType || 'image/jpeg', count:total},
        '⏳ Drive file तयार करत आहे...', function(doneResult, tries) {
        if (doneResult && doneResult.status === 'ok' && doneResult.photoUrl) {
          var urlEl = document.getElementById('s_photoUrl');
          if (urlEl) urlEl.value = doneResult.photoUrl;
          showPhotoStatus('✅ Drive ला Save!', 'ok');
          patchCacheEntry(regNo, {photoUrl: doneResult.photoUrl});   // V19.45
          onDone(doneResult.photoUrl);
        } else {
          failStep('Finish', doneResult, tries, 'Upload पूर्ण झाला नाही. Apps Script redeploy/folder permission तपासा.');
        }
      });
      return;
    }
    step('Chunk ' + (idx + 1) + '/' + total, {action:'photoChunk', uploadId:uploadId, idx:idx, chunk:chunks[idx]},
      '⏳ Upload ' + (idx + 1) + '/' + total, function(chunkResult, tries) {
      if (chunkResult && chunkResult.status === 'ok') sendChunk(idx + 1);
      else failStep('Chunk ' + (idx + 1) + '/' + total, chunkResult, tries, 'Chunk upload failed. Apps Script redeploy करा.');
    });
  }
}

function uploadPhotoToDrive(regNo, onDone) {
  var croppedB64 = window._croppedEntryPhotoB64;
  if (croppedB64) {
    var cbBytes = estimateBase64Bytes(croppedB64);
    showPhotoStatus('⏳ Drive upload (' + (cbBytes/1024).toFixed(1) + ' KB)...', 'info');
    uploadPhotoByChunks(regNo, croppedB64, 'image/jpeg', function(photoUrl, errMsg){
      if (!photoUrl && errMsg) console.warn('Photo upload failed:', errMsg);
      if (photoUrl) window._croppedEntryPhotoB64 = null;
      onDone(photoUrl);
    });
    return;
  }
  var fileInput = document.getElementById('s_photoInput');
  // नवीन फोटो नाही — आधीचा URL परत द्या
  if (!fileInput || !fileInput.files || !fileInput.files[0]) {
    var existing = document.getElementById('s_photoUrl');
    onDone(existing ? existing.value : '');
    return;
  }
  var file = fileInput.files[0];
  var url = getUrl();
  if (!url) { onDone(''); return; }

  showPhotoStatus('⏳ फोटो compress...', 'info');
  compressPhoto(file, 10 * 1024, function(b64, sizeBytes) {
    showPhotoStatus('⏳ Drive upload (' + (sizeBytes/1024).toFixed(1) + ' KB)...', sizeBytes <= 10*1024 ? 'info' : 'err');
    if (sizeBytes > 10 * 1024) {
      showStatus('s','❌ फोटो 10KB खाली compress झाला नाही. कृपया छोटा/cropped फोटो निवडा.','err');
      onDone('');
      return;
    }
    uploadPhotoByChunks(regNo, b64, 'image/jpeg', function(photoUrl, errMsg){
      if (!photoUrl && errMsg) console.warn('Photo upload failed:', errMsg);
      onDone(photoUrl);
    });
  });
}

function testPhotoDrive() {
  if (!requireStudentEditor('s')) return;
  if (!getUrl()) { showStatus('s','⚠️ Apps Script URL टाका.','err'); return; }
  showStatus('s','⏳ Drive folder access तपासत आहे...','ok');
  jsonpRequest({action:'testPhotoFolder'}, function(r){
    if (r && r.status === 'ok') {
      showStatus('s','✅ Drive folder OK: '+(r.folderName||'Photo folder')+' — test file create/delete झाले.','ok');
    } else {
      var msg = (r && r.message) || 'Apps Script code update/deploy किंवा folder permission तपासा.';
      if (msg.indexOf('DriveApp') !== -1 || msg.indexOf('permission') !== -1) {
        msg += ' | Fix: Apps Script appsscript.json मध्ये drive oauthScope add करा, Save करा, New Version deploy करा आणि authorization Allow करा.';
      }
      showStatus('s','❌ Drive folder test failed: '+msg,'err');
    }
  });
}

function uploadOnlyPhoto() {
  if (!requireStudentEditor('s')) return;
  var regNoEl = document.getElementById('s_regNo2');
  var fileInput = document.getElementById('s_photoInput');
  var regNo = regNoEl ? regNoEl.value.trim() : '';
  if (!regNo) {
    showStatus('s','⚠️ फोटो upload करण्यापूर्वी रजिस्टर नंबर टाका.','err');
    return;
  }
  if (!window._croppedEntryPhotoB64 && (!fileInput || !fileInput.files || !fileInput.files[0])) {
    showStatus('s','⚠️ नवीन फोटो निवडा.','err');
    return;
  }
  showStatus('s','⏳ फोटो Drive ला upload/update करत आहे...','ok');
  uploadPhotoToDrive(regNo, function(photoUrl){
    if (photoUrl) {
      // V19.45: पूर्ण फॉर्म-नोंद ने Cache बदलण्याऐवजी फक्त photoUrl बदला (बाकी माहिती सुरक्षित) व उघडे Profile ताजे करा
      patchCacheEntry(regNo, {photoUrl: photoUrl});
      var urlEl2 = document.getElementById('s_photoUrl'); if (urlEl2) urlEl2.value = photoUrl;
      showStatus('s','✅ फोटो Upload/Update झाला!','ok');
    } else {
      showStatus('s','⚠️ फोटो upload झाला, पण URL confirm झाला नाही. Apps Script मध्ये getPhotoUrl action तपासा.','err');
    }
  });
}

function saveNew(pfx) {
  if(!requireStudentEditor(pfx)) return;
  var url=getUrl(); if(!url){showStatus(pfx,'⚠️ URL टाका!','err');return;}
  if(pfx!=='s') return;
  var data=collectStudent();
  if(!data.firstName){showStatus(pfx,'⚠️ विद्यार्थ्याचे नाव आवश्यक!','err');return;}
  if(data.aadhar && data.aadhar.length!==12){showStatus(pfx,'⚠️ आधार कार्ड क्रमांक 12 अंकी असावा (किंवा रिकामे ठेवा)!','err');return;}
  var dupCheck = (typeof runClientDuplicateCheck === 'function') ? runClientDuplicateCheck(false) : { blocking: null };
  if (dupCheck && dupCheck.blocking) {
    showStatus(pfx, dupCheck.blocking.message, 'err');
    return;
  }
  showStatus(pfx,'⏳ फोटो upload करत आहे...','ok');
  uploadPhotoToDrive(data.regNo||data.studentId||data.firstName, function(photoUrl){
    data.photoUrl = photoUrl;
    proceedSaveStudent(pfx, data);
  });
}

function proceedSaveStudent(pfx,data){
  data.action='upsert';
  showStatus(pfx,'⏳ Google Sheets मध्ये Save/Update होत आहे...','ok');
  smartSave(data,function(r){
    handleSaveResult(pfx,r,'✅ विद्यार्थी माहिती Save/Update झाली! ('+data.firstName+')');
    // Cache अपडेट करा — पुढचा search instant होईल
    if(r.status==='saved'||r.status==='ok'||r.status==='sent') {
      data._rowIndex = r.rowIndex || data._rowIndex || 0;
      updateCacheEntry(data);
      if (pfx === 's' && typeof showStudentSaveNotif === 'function') {
        showStudentSaveNotif(data.regNo, data.firstName, r.mode !== 'updated');
      }
    }
  });
}

function updateRecord(pfx) {
  if(!requireStudentEditor(pfx)) return;
  var url=getUrl(); if(!url){showStatus(pfx,'⚠️ URL टाका!','err');return;}
  if(!rowTracker[pfx]){showStatus(pfx,'⚠️ आधी शोधा — मग Update करा!','err');return;}
  var data=collectStudent();
  if(data.aadhar && data.aadhar.length!==12){showStatus(pfx,'⚠️ आधार कार्ड क्रमांक 12 अंकी असावा (किंवा रिकामे ठेवा)!','err');return;}
  var dupCheck = (typeof runClientDuplicateCheck === 'function') ? runClientDuplicateCheck(true) : { blocking: null };
  if (dupCheck && dupCheck.blocking) {
    showStatus(pfx, dupCheck.blocking.message, 'err');
    return;
  }
  data.action='update'; data.rowIndex=rowTracker[pfx];
  var savedRow=rowTracker[pfx];

  function doUpdate(d) {
    if(d.aadhar){
      showStatus(pfx,'⏳ आधार duplicate check करत आहे...','ok');
      doSearch(d.aadhar, function(r){
        if(r.status==='found' && r.rowIndex && parseInt(r.rowIndex,10)!==parseInt(savedRow,10)){
          var dn=r.data||{};
          var name=(dn.firstName||'');
          showStatus(pfx,'❌ हा आधार Row #'+r.rowIndex+' ला आधीच आहे ('+name.trim()+'). वेगळा आधार वापरा.','err');
          return;
        }
        if(r.status==='error'||r.status==='timeout'){
          showStatus(pfx,'❌ Duplicate check failed: '+(r.message||r.status||'')+' — URL तपासा.','err');
          return;
        }
        proceedUpdateStudent(pfx,d,savedRow);
      });
    } else {
      proceedUpdateStudent(pfx,d,savedRow);
    }
  }

  // फोटो बदलला असल्यास upload
  var fileInput = document.getElementById('s_photoInput');
  if(window._croppedEntryPhotoB64 || (fileInput && fileInput.files && fileInput.files[0])) {
    showStatus(pfx,'⏳ नवीन फोटो upload करत आहे...','ok');
    uploadPhotoToDrive(data.regNo||data.studentId||data.firstName, function(photoUrl){
      data.photoUrl = photoUrl;
      doUpdate(data);
    });
  } else {
    data.photoUrl = document.getElementById('s_photoUrl') ? document.getElementById('s_photoUrl').value : '';
    doUpdate(data);
  }
}

function proceedUpdateStudent(pfx,data,savedRow){
  showStatus(pfx,'⏳ Update होत आहे...','ok');
  smartSave(data,function(r){
    if(r.status==='ok'||r.status==='saved'||r.status==='sent'){
      showStatus(pfx,'✅ Row #'+savedRow+' Update झाला!','ok');
      data._rowIndex = savedRow;
      updateCacheEntry(data);
      rowTracker[pfx]=null;
      var ub=document.getElementById('s_updateBtn'); if(ub) ub.style.display='none';
      var ri=document.getElementById('s_rowInfo'); if(ri) ri.textContent='';
      if (pfx === 's' && typeof showStudentSaveNotif === 'function') {
        showStudentSaveNotif(data.regNo, data.firstName, false);
      }
    } else {
      showStatus(pfx,'❌ Update failed: '+(r.message||r.status||'unknown'),'err');
    }
  });
}

function handleSaveResult(pfx,r,successMsg){
  if(r.status==='saved'||(r.status==='ok'&&(r.rowIndex||r.action))){
    var mode = r.mode==='updated' ? 'Updated' : (r.mode==='created' ? 'New Entry' : '');
    showStatus(pfx,successMsg+(r.rowIndex?' (Row #'+r.rowIndex+')':'')+(mode?' - '+mode:''),'ok');
  } else if(r.status==='sent'){
    showStatus(pfx,successMsg+' (Verify in Sheet)','ok');
  } else if(r.status==='ok'){
    showStatus(pfx,'❌ Save failed: Apps Script ने save action चालवले नाही. Apps Script code/URL update करा.','err');
  } else if(r.status==='nourl'){
    showStatus(pfx,'⚠️ URL टाका!','err');
  } else if(r.status==='timeout'){
    showStatus(pfx,'❌ Timeout — Web App "Anyone" access आहे का? Deploy केले का?','err');
  } else {
    showStatus(pfx,'❌ Save failed: '+(r.message||r.status||'unknown — Apps Script Sheet सोबत bound आहे का?'),'err');
  }
}

function collectLC() {
  function g(id){ var e=document.getElementById(id); return e?e.value:''; }
  return {
    stxt1:g('lc_stxt1'),studentId:g('lc_stxt1'),firstName:g('lc_stxt11'),gender:g('lc_stxt15'),dob:g('lc_stxt19'),dobWords:g('lc_stxt20'),
    iyatta:g('lc_stxt7'),tukdi:g('lc_stxt8'),religion:g('lc_stxt16'),caste:g('lc_stxt17'),subcaste:g('lc_stxt___subcaste'),
    motherName:g('lc_stxt___mother'),birthPlace:g('lc_stxt___village'),prevSchool:g('lc_stxt___prevSchool'),
    aadhar:g('lc_stxt___aadhar'),pen:g('lc_stxt___pen'),bookNo:g('lc_stxt___bookNo'),
    nationality:g('lc_stxt21'),motherTongue:g('lc_stxt22'),
    admissionDate:g('lc_stxt57'),admissionClass:g('lc_stxt58'),
    lcLeaveDate:g('lc_stxt65'),lcLeaveClass:g('lc_stxt66'),classStartDate:g('lc_stxt82'),
    lcNo:g('lc_stxt72'),lcDate:g('lc_stxt71'),conduct:g('lc_stxt73'),
    progress:g('lc_stxt74'),stxt75:g('lc_stxt75'),stxt76:g('lc_stxt76'),
    remarks:g('lc_stxt64'),medium:g('lc_stxt59'),nextSchool:g('lc_stxt77'),
    lcCount:g('lc_stxt78'),feeStatus:g('lc_stxt79'),
    stxt60:g('lc_stxt60'),stxt61:g('lc_stxt61'),stxt62:g('lc_stxt62'),
    stxt63:g('lc_stxt63'),stxt67:g('lc_stxt67'),stxt68:g('lc_stxt68'),
    stxt69:g('lc_stxt69'),stxt70:g('lc_stxt70'),nationalityType:g('lc_stxt80')
  };
}
// ===== BF/AT Purpose Dropdown Helpers =====
function bfPurposeChange() {
  var sel = document.getElementById('bf_stxt3_sel');
  var inp = document.getElementById('bf_stxt3');
  if (!sel || !inp) return;
  if (sel.value === 'इतर') {
    inp.style.display = 'block';
    inp.value = '';
    inp.focus();
  } else {
    inp.style.display = 'none';
    inp.value = sel.value;
  }
}
function atPurposeChange() {
  var sel = document.getElementById('at_stxt3_sel');
  var inp = document.getElementById('at_stxt3');
  if (!sel || !inp) return;
  if (sel.value === 'इतर') {
    inp.style.display = 'block';
    inp.value = '';
    inp.focus();
  } else {
    inp.style.display = 'none';
    inp.value = sel.value;
  }
}
// sync select from existing input value (fillModule साठी)
function syncBFPurposeUI(val) {
  var sel = document.getElementById('bf_stxt3_sel');
  var inp = document.getElementById('bf_stxt3');
  if (!sel || !inp) return;
  var opts = Array.from(sel.options).map(o => o.value);
  if (!val) { sel.value = ''; inp.style.display='none'; inp.value=''; return; }
  if (opts.indexOf(val) !== -1 && val !== 'इतर') {
    sel.value = val; inp.style.display='none'; inp.value=val;
  } else {
    sel.value = 'इतर'; inp.style.display='block'; inp.value=val;
  }
}
function syncATPurposeUI(val) {
  var sel = document.getElementById('at_stxt3_sel');
  var inp = document.getElementById('at_stxt3');
  if (!sel || !inp) return;
  var opts = Array.from(sel.options).map(o => o.value);
  if (!val) { sel.value = ''; inp.style.display='none'; inp.value=''; return; }
  if (opts.indexOf(val) !== -1 && val !== 'इतर') {
    sel.value = val; inp.style.display='none'; inp.value=val;
  } else {
    sel.value = 'इतर'; inp.style.display='block'; inp.value=val;
  }
}

// ===== LC APPROVAL WORKFLOW (Save -> Master/Super/Class Teacher Approval -> Issue LC -> Print/PDF/Word) =====
window._lcRequestsList = window._lcRequestsList || [];
window._activeLcRequest = window._activeLcRequest || null;

function isLcReviewerRole_() {
  return !!(currentUser && (currentUser.role === 'super' || currentUser.role === 'master'));
}

function canPrintOrDownloadLC_() {
  if (!currentUser) return false;
  if (currentUser.role !== 'cert') return true;
  var req = window._activeLcRequest;
  var serial = ((document.getElementById('lc_stxt72') || {}).value || '').trim();
  return !!(req && req.status === 'Issued' && serial);
}

function lcReqBadgeHtml_(status) {
  if (status === 'Issued') return '<span class="lc-req-badge is-issued">🎫 Issue पूर्ण</span>';
  if (status === 'Approved') return '<span class="lc-req-badge is-approved">✅ मंजूर (Issue तयार)</span>';
  if (status === 'Rejected') return '<span class="lc-req-badge is-rejected">❌ नाकारली</span>';
  return '<span class="lc-req-badge is-pending">⏳ परवानगी प्रलंबित</span>';
}

function updateLcWorkflowButtons() {
  var req = window._activeLcRequest;
  var isClerk = !!(currentUser && currentUser.role === 'cert');
  var isRev = isLcReviewerRole_();
  var banner = document.getElementById('lc_reqBanner');
  if (banner) {
    if (req) {
      banner.style.display = 'block';
      var stCls = req.status === 'Issued' ? 'is-issued' : (req.status === 'Approved' ? 'is-approved' : (req.status === 'Rejected' ? 'is-rejected' : 'is-pending'));
      var h = '<div class="lc-req-item ' + stCls + '" style="margin-bottom:0">';
      h += '<div class="lc-req-top"><b>' + pmEsc(req.fullName || '') + ' (Reg: ' + pmEsc(req.regNo || '—') + ' • ' + pmEsc(classToMr(req.iyatta || '') + ' ' + (req.tukdi || '')) + ')</b>' + lcReqBadgeHtml_(req.status) + '</div>';
      h += '<div style="font-size:11.5px;opacity:.85">नोंद: ' + pmEsc(req.requestedBy || '') + ' • ' + pmEsc(req.requestedAt || '') + '</div>';
      if (req.approvedBy) {
        h += '<div style="font-size:12px;color:#86efac;font-weight:600">परवानगी नोंद: ' + pmEsc(req.approvedBy) + ' (' + pmEsc(req.approvedRole || '') + ') • ' + pmEsc(req.approvedAt || '') + '</div>';
      }
      if (req.approvalRemark) {
        h += '<div style="font-size:11.5px;color:#fca5a5">शेरा: ' + pmEsc(req.approvalRemark) + '</div>';
      }
      if (req.issuedSerial) {
        h += '<div style="font-size:12px;color:#ffd26a;font-weight:700">लि.स.क्र.: ' + pmEsc(req.issuedSerial) + (req.issuedBy ? (' • Issued By: ' + pmEsc(req.issuedBy)) : '') + '</div>';
      }
      if (isRev && req.status === 'Pending') {
        h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px">'
          + '<button type="button" class="btn btn-green btn-sm" onclick="reviewLcRequestWeb(\'' + pmEsc(req.requestId) + '\',true)">✅ परवानगी द्या</button>'
          + '<button type="button" class="btn btn-red btn-sm" onclick="reviewLcRequestWeb(\'' + pmEsc(req.requestId) + '\',false)">❌ नाकारा</button>'
          + '</div>';
      }
      h += '</div>';
      banner.innerHTML = h;
    } else {
      banner.style.display = 'none';
      banner.innerHTML = '';
    }
  }
  var issueBtn = document.getElementById('lc_issueBtn');
  if (issueBtn) {
    var issueAllowed = isClerk ? !!(req && req.status === 'Approved') : !(req && req.status === 'Issued');
    issueBtn.disabled = !issueAllowed;
    issueBtn.classList.toggle('btn-locked', !issueAllowed);
    issueBtn.textContent = (req && req.status === 'Issued') ? '🎫 Issue पूर्ण' : '🎫 Issue LC (क्रमांक मिळवा)';
    issueBtn.title = issueAllowed ? 'LC क्रमांक जनरेट करून Issue करा' : 'आधी माहिती Save करून Super Master / Master / वर्गशिक्षकांची परवानगी घ्या';
  }
  var canPrint = canPrintOrDownloadLC_();
  ['lc_previewBtn', 'lc_wordBtn', 'lc_pdfBtn'].forEach(function(id) {
    var b = document.getElementById(id);
    if (!b) return;
    b.disabled = !canPrint;
    b.classList.toggle('btn-locked', !canPrint);
    b.title = canPrint ? '' : 'आधी परवानगी व Issue LC पूर्ण झाल्यावरच Print / Download सुरू होईल';
  });
}

function saveLCData() {
  if (!isMasterOrClerk()) { requireMaster('lc'); return; }
  var url = getUrl(); if (!url) { showStatus('lc', '⚠️ URL टाका!', 'err'); return; }
  var lcNoEl = document.getElementById('lc_stxt72');
  if (lcNoEl) lcNoEl.value = '';
  var data = collectLC();
  if (!String(data.firstName || '').trim()) { showStatus('lc', '⚠️ विद्यार्थ्याचे संपूर्ण नाव आवश्यक आहे.', 'err'); return; }
  var active = window._activeLcRequest;
  var reqId = (active && active.status !== 'Issued') ? (active.requestId || '') : '';
  showStatus('lc', '⏳ LC माहिती परवानगीसाठी जतन होत आहे...', 'ok');
  var reqData = Object.assign({}, data, {
    action: 'saveLcRequest',
    requestId: reqId,
    payloadJson: JSON.stringify(data),
    requesterUser: currentUser ? currentUser.username : '',
    requesterRole: currentUser ? currentUser.role : ''
  });
  smartSaveRaw(reqData, function(r) {
    if (r && r.status === 'ok') {
      window._activeLcRequest = r.request || (r.extra && r.extra.request) || null;
      if (lcNoEl) lcNoEl.value = '';
      showStatus('lc', r.message || '✅ LC माहिती जतन झाली! Super Master / Master किंवा वर्गशिक्षकांच्या परवानगीची प्रतीक्षा आहे.', 'ok');
      updateLcWorkflowButtons();
      loadLcRequests('all', true);
    } else {
      showStatus('lc', errTxt(r), 'err');
      if (typeof showSaveError === 'function') showSaveError((r && r.message) || 'LC विनंती जतन झाली नाही.');
    }
  });
}

function issueApprovedLC() {
  if (!isMasterOrClerk()) { requireMaster('lc'); return; }
  var url = getUrl(); if (!url) { showStatus('lc', '⚠️ URL टाका!', 'err'); return; }
  var req = window._activeLcRequest;
  if (currentUser && currentUser.role === 'cert' && (!req || req.status !== 'Approved')) {
    showStatus('lc', '🔒 आधी माहिती Save करा आणि Super Master / Master / वर्गशिक्षकांची परवानगी घ्या. त्यानंतरच Issue LC करता येईल.', 'err');
    return;
  }
  var data = collectLC();
  if (!String(data.firstName || '').trim()) { showStatus('lc', '⚠️ विद्यार्थ्याचे संपूर्ण नाव आवश्यक आहे.', 'err'); return; }
  var lcNoEl = document.getElementById('lc_stxt72');
  // Master/Super थेट Issue करत असल्यास आधी request नसेल तर upsert_lc वापरा
  if (!req && !isCertRole_()) {
    if (lcNoEl) lcNoEl.value = '';
    data.action = 'upsert_lc';
    showStatus('lc', '⏳ LC Issue होत आहे...', 'ok');
    smartSave(data, function(r) {
      handleSaveResult('lc', r, '✅ LC Issue झाला! (लि.स.क्र. ' + (r.serial || '') + ')');
      if (r && r.status === 'ok' && r.serial) {
        if (lcNoEl) lcNoEl.value = r.serial;
        if (typeof recordMonthlyCertSaved_ === 'function') recordMonthlyCertSaved_('LC', r.serial, data.stxt1 || '', data.firstName || '', data.lcLeaveClass || data.iyatta || '', data.tukdi || '', data.lcDate || '', 'LC No: ' + r.serial);
        if (typeof showSaveNotif === 'function') showSaveNotif('📋', 'LC Issue झाला!', r.serial, 'लि.स.क्र.', 'LC Sheet मध्ये नोंद झाली.');
        updateLcWorkflowButtons();
      }
    });
    return;
  }
  if (!req || !req.requestId) { showStatus('lc', '⚠️ कृपया प्रथम LC माहिती Save करा.', 'err'); return; }
  showStatus('lc', '⏳ LC क्रमांक जनरेट करून Issue होत आहे...', 'ok');
  smartSaveRaw({
    action: 'issueLcFromRequest',
    requestId: req.requestId,
    payloadJson: JSON.stringify(data),
    requesterUser: currentUser ? currentUser.username : '',
    requesterRole: currentUser ? currentUser.role : ''
  }, function(r) {
    if (r && r.status === 'ok') {
      var resReq = r.request || (r.extra && r.extra.request) || null;
      var serial = r.serial || (resReq && resReq.issuedSerial) || '';
      if (lcNoEl) lcNoEl.value = serial;
      window._activeLcRequest = resReq || Object.assign({}, req, { status: 'Issued', issuedSerial: serial });
      var appInfo = (window._activeLcRequest && (window._activeLcRequest.approvedBy || window._activeLcRequest.approvedRole)) || '';
      showStatus('lc', '🎫 LC Issue झाला! (लि.स.क्र. ' + serial + (appInfo ? ' | मंजुरी: ' + appInfo : '') + ')', 'ok');
      if (typeof recordMonthlyCertSaved_ === 'function') recordMonthlyCertSaved_('LC', serial, data.stxt1 || '', data.firstName || '', data.lcLeaveClass || data.iyatta || '', data.tukdi || '', data.lcDate || '', 'LC No: ' + serial);
      if (typeof showSaveNotif === 'function') showSaveNotif('🎫', 'LC Issue झाला!', serial, 'लि.स.क्र.', 'मंजुरी: ' + (appInfo || 'मंजूर'));
      updateLcWorkflowButtons();
      loadLcRequests('all', true);
    } else {
      showStatus('lc', errTxt(r), 'err');
      if (typeof showSaveError === 'function') showSaveError((r && r.message) || 'LC Issue झाले नाही.');
    }
  });
}

function isCertRole_() {
  return !!(currentUser && currentUser.role === 'cert');
}

function reviewLcRequestWeb(requestId, approve) {
  if (!currentUser) return;
  if (!(currentUser.role === 'super' || currentUser.role === 'master' || currentUser.role === 'teacher')) {
    alert('⚠️ परवानगी देण्याचा अधिकार फक्त Super Master, Master किंवा वर्गशिक्षकांना आहे.');
    return;
  }
  var remark = '';
  if (!approve) {
    remark = prompt('LC विनंती नाकारण्याचे कारण / शेरा (ऐच्छिक):', '') || '';
  }
  smartSaveRaw({
    action: 'reviewLcRequest',
    requestId: requestId,
    decision: approve ? 'Approved' : 'Rejected',
    remark: remark,
    requesterUser: currentUser.username,
    requesterRole: currentUser.role
  }, function(r) {
    if (r && r.status === 'ok') {
      var revReq = r.request || (r.extra && r.extra.request) || null;
      if (window._activeLcRequest && window._activeLcRequest.requestId === requestId && revReq) {
        window._activeLcRequest = revReq;
        updateLcWorkflowButtons();
      }
      loadLcRequests('all', true);
      try { showCacheToast(approve ? '✅ LC परवानगी मंजूर केली!' : '❌ LC विनंती नाकारली.', approve ? '#144d2a' : '#5a2020', '#fff'); } catch (e) {}
    } else {
      alert('❌ ' + friendlyMsg((r && r.message) || 'परवानगी नोंद अयशस्वी.'));
    }
  });
}

function openLcRequestInForm(requestId, navigate) {
  var req = (window._lcRequestsList || []).filter(function(x) { return x.requestId === requestId; })[0];
  if (!req) return;
  window._activeLcRequest = req;
  if (navigate) showPage('lc', document.querySelector('.navbtn[data-page="lc"]'));
  var f = req.form || {};
  lcResetSpecific();
  lcFillFromRecord(f);
  lcSetVal('lc_regNo', f.stxt1 || req.regNo || req.studentId || '');
  lcSetVal('lc_stxt1', f.stxt1 || req.regNo || req.studentId || '');
  lcSetVal('lc_stxt11', f.firstName || req.fullName || '');
  lcSetVal('lc_stxt15', f.gender || '');
  lcSetVal('lc_stxt19', lcIsoDate(f.dob || ''));
  lcSetVal('lc_stxt20', f.dobWords || '');
  lcSetSelectLoose('lc_stxt7', f.iyatta || req.iyatta || '');
  lcSetVal('lc_stxt8', f.tukdi || req.tukdi || '');
  lcSetVal('lc_stxt16', f.religion || '');
  lcSetVal('lc_stxt17', f.caste || '');
  lcSetVal('lc_stxt21', f.nationality || 'भारतीय');
  lcSetVal('lc_stxt22', f.motherTongue || 'मराठी');
  lcSetVal('lc_stxt___aadhar', f.aadhar || '');
  lcSetVal('lc_stxt___mother', f.motherName || '');
  lcSetVal('lc_stxt___village', f.birthPlace || '');
  lcSetVal('lc_stxt___village_show', f.birthPlace || '');
  lcSetVal('lc_stxt___prevSchool', f.prevSchool || '');
  lcSetVal('lc_stxt___pen', f.pen || '');
  lcSetVal('lc_stxt___bookNo', f.bookNo || '');
  lcSetVal('lc_stxt___subcaste', f.subcaste || '');
  lcSetVal('lc_stxt72', req.issuedSerial || '');
  applyFormPermissions();
  updateLcWorkflowButtons();
  showStatus('lc', req.status === 'Approved' ? '✅ परवानगी मंजूर (' + (req.approvedBy || req.approvedRole) + ') — आता Issue LC दाबा.' : (req.status === 'Issued' ? '🎫 Issue पूर्ण (लि.स.क्र. ' + (req.issuedSerial || '') + ')' : (req.status === 'Rejected' ? '❌ नाकारली — माहिती दुरुस्त करून पुन्हा Save करा.' : '⏳ परवानगी प्रलंबित आहे.')), req.status === 'Rejected' ? 'err' : 'ok');
}

function renderLcReqQueue() {
  var list = window._lcRequestsList || [];
  var dashEl = document.getElementById('dashLcReqBody');
  var lcEl = document.getElementById('lc_reqQueueBody');
  var tchEl = document.getElementById('tch_lcReqBody');
  var digEl = document.getElementById('digest_lcPend');
  var pendCnt = list.filter(function(x) { return x.status === 'Pending'; }).length;
  var appCnt = list.filter(function(x) { return x.status === 'Approved'; }).length;
  if (digEl) {
    digEl.textContent = pendCnt + ' प्रलंबित' + (appCnt > 0 ? (' / ' + appCnt + ' तयार') : '');
    digEl.className = 'digest-val ' + (pendCnt > 0 ? 'is-warn' : 'is-ok');
  }
  function cardHtml(items, mode) {
    if (!items.length) return '<div style="opacity:.75">✅ या स्थितीतील कोणत्याही LC विनंत्या नाहीत.</div>';
    return items.slice(0, 20).map(function(req) {
      var stCls = req.status === 'Issued' ? 'is-issued' : (req.status === 'Approved' ? 'is-approved' : (req.status === 'Rejected' ? 'is-rejected' : 'is-pending'));
      var canRev = (mode === 'teacher' && currentUser && currentUser.role === 'teacher') || (mode !== 'teacher' && isLcReviewerRole_());
      var h = '<div class="lc-req-item ' + stCls + '">';
      h += '<div class="lc-req-top"><b>' + pmEsc(req.fullName || '—') + '</b>' + lcReqBadgeHtml_(req.status) + '</div>';
      h += '<div style="font-size:12px;opacity:.9">Reg: ' + pmEsc(req.regNo || '—') + ' • ' + pmEsc(classToMr(req.iyatta || '') + ' ' + (req.tukdi || '')) + ' • Save: ' + pmEsc(req.requestedBy || '') + '</div>';
      if (req.approvedBy) h += '<div style="font-size:11.5px;color:#86efac">मंजुरी: ' + pmEsc(req.approvedBy) + ' (' + pmEsc(req.approvedRole || '') + ') • ' + pmEsc(req.approvedAt || '') + '</div>';
      if (req.approvalRemark) h += '<div style="font-size:11.5px;color:#fca5a5">शेरा: ' + pmEsc(req.approvalRemark) + '</div>';
      if (req.issuedSerial) h += '<div style="font-size:11.5px;color:#ffd26a;font-weight:700">लि.स.क्र.: ' + pmEsc(req.issuedSerial) + '</div>';
      h += '<div style="display:flex;gap:6px;flex-wrap:wrap">';
      if (mode !== 'teacher') {
        h += '<button type="button" class="btn btn-gray btn-sm" onclick="openLcRequestInForm(\'' + pmEsc(req.requestId) + '\',' + (mode === 'dash' ? 'true' : 'false') + ')">📋 LC मध्ये उघडा</button>';
      }
      if (canRev && req.status === 'Pending') {
        h += '<button type="button" class="btn btn-green btn-sm" onclick="reviewLcRequestWeb(\'' + pmEsc(req.requestId) + '\',true)">✅ परवानगी द्या</button>';
        h += '<button type="button" class="btn btn-red btn-sm" onclick="reviewLcRequestWeb(\'' + pmEsc(req.requestId) + '\',false)">❌ नाकारा</button>';
      }
      h += '</div></div>';
      return h;
    }).join('');
  }
  if (dashEl) dashEl.innerHTML = cardHtml(list.filter(function(x) { return x.status !== 'Issued'; }), 'dash');
  if (tchEl) tchEl.innerHTML = cardHtml(list, 'teacher');
  if (lcEl) {
    var filt = (document.getElementById('lc_reqFilter') || {}).value || 'ALL';
    var filtered = list.filter(function(x) { return filt === 'ALL' || x.status === filt; });
    lcEl.innerHTML = cardHtml(filtered, 'lc');
  }
}

function loadLcRequests(target, nocache, done) {
  var fin = typeof done === 'function' ? done : function() {};
  if (!currentUser || !getUrl()) { fin(); return; }
  var params = {
    action: 'getLcRequests',
    requesterUser: currentUser.username,
    requesterRole: currentUser.role
  };
  if (currentUser.role === 'teacher') {
    params.iyatta = currentUser.iyatta || '';
    params.tukdi = currentUser.tukdi || '';
  }
  if (nocache) params.nocache = '1';
  jsonpRequest(params, function(r) {
    fin();
    if (!r || r.status !== 'ok') return;
    window._lcRequestsList = r.records || [];
    if (window._activeLcRequest && window._activeLcRequest.requestId) {
      var found = window._lcRequestsList.filter(function(x) { return x.requestId === window._activeLcRequest.requestId; })[0];
      if (found) window._activeLcRequest = found;
    }
    renderLcReqQueue();
    try { updateLcWorkflowButtons(); } catch (e) {}
  });
}

function updateLCRecord() {
  saveLCData();
}

function saveBFData() {
  if(!canSaveBFAT()){ showStatus('bf','⚠️ BF Save साठी Login आवश्यक आहे.','err'); return; }
  var url=getUrl(); if(!url){ showStatus('bf','⚠️ Master User ने URL Set करणे आवश्यक.','err'); return; }
  function g(id){ var e=document.getElementById(id); return e?e.value:''; }
  var data={
    action:'upsert_bf',stxt1:g('bf_stxt1'),firstName:g('bf_stxt11'),dob:g('bf_stxt19'),
    dobWords:g('bf_stxt20'),iyatta:g('bf_stxt7'),tukdi:g('bf_stxt8'),
    religion:g('bf_stxt16'),caste:g('bf_stxt17'),nationality:g('bf_stxt21'),
    acYear:g('bf_stxt2'),bfDate:g('bf_stxt57'),purpose:g('bf_stxt3'),
    admissionDate:g('bf_stxt4'),admissionClass:g('bf_stxt5'),
    remarks:g('bf_stxt6'),address:g('bf_stxt14'),contact:g('bf_stxt9')
  };
  // नवीन save = नवीन serial → आधी field clear करा
  var bfCertEl = document.getElementById('bf_stxt___certNo');
  if(bfCertEl) bfCertEl.value = '';
  showStatus('bf','⏳ Saving...','ok');
  smartSave(data,function(r){
    handleSaveResult('bf',r,'✅ Bonafide Save झाले! (बोना.क्र. '+(r.serial||'')+')');
    if(r && r.status==='ok') {
      if(bfCertEl && r.serial) bfCertEl.value = r.serial;
      if(typeof recordMonthlyCertSaved_==='function') recordMonthlyCertSaved_('BF', r.serial || '', data.stxt1 || '', data.firstName || '', data.iyatta || '', data.tukdi || '', data.bfDate || '', 'Purpose: ' + (data.purpose || '—'));
      if(typeof showSaveNotif==='function') showSaveNotif('📄','Bonafide Save झाले!',r.serial||'','बोना. क्र.','Bonafide Sheet मध्ये नोंद झाली.');
    } else if(r && r.status==='error') {
      if(typeof showSaveError==='function') showSaveError(r.message||'Bonafide Save झाले नाही.');
    }
  });
}

function saveATData() {
  if(!canSaveBFAT()){ showStatus('at','⚠️ AT Save साठी Login आवश्यक आहे.','err'); return; }
  var url=getUrl(); if(!url){ showStatus('at','⚠️ Master User ने URL Set करणे आवश्यक.','err'); return; }
  function g(id){ var e=document.getElementById(id); return e?e.value:''; }
  var data={
    action:'upsert_at',stxt1:g('at_stxt1'),firstName:g('at_stxt11'),gender:g('at_stxt15'),
    dob:g('at_stxt19'),iyatta:g('at_stxt7'),tukdi:g('at_stxt8'),
    acYear:g('at_stxt2'),atDate:g('at_stxt57'),purpose:g('at_stxt3'),
    totalDays:g('at_stxt16'),presentDays:g('at_stxt17'),
    pct:document.getElementById('at_pct').value,
    fromDate:g('at_stxt5'),toDate:g('at_stxt6'),remarks:g('at_stxt14')
  };
  // नवीन save = नवीन serial → आधी field clear करा
  var atCertEl = document.getElementById('at_stxt___certNo');
  if(atCertEl) atCertEl.value = '';
  showStatus('at','⏳ Saving...','ok');
  smartSave(data,function(r){
    handleSaveResult('at',r,'✅ Attendance Save झाला! (उप.क्र. '+(r.serial||'')+')');
    if(r && r.status==='ok') {
      if(atCertEl && r.serial) atCertEl.value = r.serial;
      if(typeof recordMonthlyCertSaved_==='function') recordMonthlyCertSaved_('AT', r.serial || '', data.stxt1 || '', data.firstName || '', data.iyatta || '', data.tukdi || '', data.atDate || '', 'Purpose: ' + (data.purpose || '—'));
      if(typeof showSaveNotif==='function') showSaveNotif('✅','Attendance Save झाला!',r.serial||'','उपस्थिती क्र.','Attendance Sheet मध्ये नोंद झाली.');
    } else if(r && r.status==='error') {
      if(typeof showSaveError==='function') showSaveError(r.message||'Attendance Save झाले नाही.');
    }
  });
}

function clearForm(pfx) {
  syncBFPurposeUI('');
  syncATPurposeUI('');
  if(!confirm('Form Clear करायचा का?')) return;
  if (pfx === 'lc') _lcSeq++;   // V19.59: चालू LC-शोध रद्द (नंतर आलेले उत्तर Clear झालेला फॉर्म भरू नये)
  var prefix=pfx==='s'?'s_':pfx+'_';
  document.querySelectorAll('[id^="'+prefix+'"]').forEach(function(el){
    if(el.tagName==='BUTTON'||el.type==='file') return;
    el.value='';
  });
  if(pfx==='s'){
    var n=document.getElementById('s_nationality'); if(n) n.value='Indian';
    var st=document.getElementById('s_state'); if(st) st.value='Maharashtra';
    var c=document.getElementById('s_country'); if(c) c.value='India';
    var mt=document.getElementById('s_motherTongue'); if(mt) mt.value='मराठी';
    resetPhotoPreview();
    var dupB = document.getElementById('s_dupWarnBox');
    if (dupB) { dupB.innerHTML = ''; dupB.style.display = 'none'; }
  }
  if (pfx === 'lc') { window._activeLcRequest = null; lcApplyDefaults(); try { updateLcWorkflowButtons(); } catch (eLc) {} }   // V19.59
  rowTracker[pfx]=null;
  var ub=document.getElementById(pfx==='s'?'s_updateBtn':pfx+'_updateBtn');
  if(ub) ub.style.display='none';
  var ri=document.getElementById(pfx+'_rowInfo'); if(ri) ri.textContent='';
  applyFormPermissions();
  showStatus(pfx,'✅ Form Clear झाला!','ok');
}

// ===== CERTIFICATE MODAL =====
function openCert(title, html, pageSize, kind) {
  var modal = document.getElementById('certModal');
  document.getElementById('certModalTitle').textContent = title;
  document.getElementById('certContent').innerHTML = html;
  modal.dataset.pageSize = pageSize || 'a4';
  modal.dataset.kind = kind || '';
  modal.dataset.twoup = '';
  modal._singleHtml = null;
  var tb = document.getElementById('certTwoUpBtn');
  if (tb) { tb.style.display = (kind === 'BF' || kind === 'AT') ? 'inline-block' : 'none'; tb.textContent = '🗂️ A4 वर २ प्रती'; }
  // मागील वेळी "२ प्रती" निवडलेले असल्यास आपोआप तसेच उघडा (QR तयार झाल्यानंतर)
  if ((kind === 'BF' || kind === 'AT') && localStorage.getItem('sgs_cert_twoup') === '1') {
    setTimeout(function() { if (modal.classList.contains('open') && modal.dataset.twoup !== '1') certToggleTwoUp(true); }, 220);
  }
  // Update modal box width for A4 / A5 / A4 Landscape
  var mbox = modal.querySelector('.modal-box');
  if (mbox) {
    mbox.style.width = (pageSize === 'a4-land') ? '297mm' : ((pageSize === 'a5') ? '148mm' : '210mm');
  }
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeCert() {
  var modal = document.getElementById('certModal');
  modal.classList.remove('open');
  delete modal.dataset.pageSize;
  modal.dataset.twoup = '';
  modal._singleHtml = null;
  document.body.style.overflow = '';
}

// ===== CERTIFICATE VERIFICATION QR CODE (V19.9 — data embedded directly so scanning always shows info, even without opening the Apps Script link) =====
function renderCertQR(qrData) {
  var box = document.getElementById('certQrBox');
  if (!box) return;
  box.innerHTML = '';
  if (!qrData || !qrData.serial || typeof QRCode === 'undefined') {
    box.innerHTML = '<div style="font-size:6.5pt;color:#999;font-family:\'Poppins\',sans-serif">Save नंतर QR उपलब्ध</div>';
    return;
  }
  var typeLabel = { LC:'LC Certificate', BF:'Bonafide Certificate', AT:'Attendance Certificate' }[qrData.type] || qrData.type;
  var lines = [
    'Shri Govindram Seksaria High School, Pachora',
    typeLabel,
    'Serial No: ' + qrData.serial,
    'Reg No: ' + (qrData.regNo || '-'),
    'Name: ' + (qrData.name || '-'),
    'Date: ' + (qrData.date || '-')
  ];
  if (qrData.url) lines.push('Verify: ' + qrData.url);
  var text = lines.join('\n');
  try {
    var qrHolder = document.createElement('div');
    new QRCode(qrHolder, { text: text, width: 68, height: 68, correctLevel: QRCode.CorrectLevel.M });
    box.appendChild(qrHolder);
    var lbl = document.createElement('div');
    lbl.style.cssText = 'font-size:6pt;color:#555;margin-top:1mm;font-family:\'Poppins\',sans-serif';
    lbl.textContent = 'Scan for Details';
    box.appendChild(lbl);
  } catch(e) {}
}

// ===== PDF EXPORT FROM CERTIFICATE MODAL =====
function exportCertAsPDF(customFilename) {
  if (currentUser && currentUser.role === 'user') {
    alert('PDF Download अधिकार फक्त Master User ला आहे. Print बटण वापरा.');
    return;
  }
  var certPage = document.querySelector('#certContent .cert-page');
  if (!certPage) { alert('⚠️ आधी certificate पाहा (LC/Bonafide/Attendance बटण दाबा)'); return; }

  var btn = document.getElementById('certPdfBtn');
  var status = document.getElementById('certPdfStatus');
  btn.disabled = true;
  btn.textContent = '⏳ ...';
  status.style.display = 'inline';

  var modalEl = document.getElementById('certModal');
  var isLand = !!(modalEl && modalEl.dataset.pageSize === 'a4-land');
  var pdfW = isLand ? 297 : 210;
  var pdfH = isLand ? 210 : 297;

  // V19.37: "A4 वर २ प्रती" मोड — प्रत्येक Sheet (पान) स्वतंत्र capture करून एका PDF मध्ये
  var sheets = document.querySelectorAll('#certContent .cert-sheet2');
  if (sheets.length) { exportSheetsAsPDF(sheets, customFilename, btn, status); return; }

  var today = new Date().toISOString().slice(0,10);
  var filename = customFilename || (document.getElementById('certModalTitle').textContent||'Cert').replace(/[^\u0900-\u097F\w]/g,'_').substring(0,10) + '_' + today + '.pdf';

  var scale = 3;

  html2canvas(certPage, {
    scale: scale,
    useCORS: true,
    allowTaint: true,
    backgroundColor: '#ffffff',
    logging: false,
    windowWidth: certPage.scrollWidth,
    windowHeight: certPage.scrollHeight,
    onclone: function(clonedDoc) {
      var clonedPage = clonedDoc.querySelector('.cert-page');
      if (clonedPage) {
        clonedPage.style.fontFamily = "'Mukta','Noto Serif Devanagari','Noto Sans Devanagari',sans-serif";
      }
    }
  }).then(function(canvas) {
    try {
      var imgData = canvas.toDataURL('image/jpeg', 0.97);
      var cw = canvas.width;
      var ch = canvas.height;
      var pageAspect = pdfW / pdfH;
      var imgAspect  = cw / ch;
      var imgW, imgH, offsetX = 0, offsetY = 0;
      if (imgAspect > pageAspect) {
        imgW = pdfW;
        imgH = pdfW / imgAspect;
        offsetY = (pdfH - imgH) / 2;
      } else {
        imgH = pdfH;
        imgW = pdfH * imgAspect;
        offsetX = (pdfW - imgW) / 2;
      }
      var doc = new window.jspdf.jsPDF({
        orientation: isLand ? 'landscape' : 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
      });
      doc.addImage(imgData, 'JPEG', offsetX, offsetY, imgW, imgH);
      doc.save(filename);
    } catch(e) {
      alert('❌ PDF export error: ' + e.message);
    }
    btn.disabled = false;
    btn.textContent = '📥 PDF Download';
    status.style.display = 'none';
  }).catch(function(err) {
    alert('❌ Capture error: ' + err.message);
    btn.disabled = false;
    btn.textContent = '📥 PDF Download';
    status.style.display = 'none';
  });
}

function exportSheetsAsPDF(sheets, customFilename, btn, status) {
  var pdfW = 210, pdfH = 297;
  var today = new Date().toISOString().slice(0,10);
  var filename = (customFilename || ('Certificates_' + today + '.pdf')).replace(/\.pdf$/i, '') + '_2up.pdf';
  var list = Array.prototype.slice.call(sheets);
  var doc = null, idx = 0;
  function reset() { btn.disabled = false; btn.textContent = '📥 PDF Download'; status.style.display = 'none'; }
  function next() {
    if (idx >= list.length) { try { doc.save(filename); } catch (e) { alert('❌ PDF export error: ' + e.message); } reset(); return; }
    btn.textContent = '⏳ ' + (idx + 1) + '/' + list.length;
    html2canvas(list[idx], { scale: 2.5, useCORS: true, allowTaint: true, backgroundColor: '#ffffff', logging: false,
      onclone: function(cd) { var cp = cd.querySelectorAll('.cert-page'); for (var i = 0; i < cp.length; i++) cp[i].style.fontFamily = "'Mukta','Noto Serif Devanagari','Noto Sans Devanagari',sans-serif"; }
    }).then(function(canvas) {
      var asp = canvas.width / canvas.height, w = pdfW, hh = pdfW / asp;
      if (hh > pdfH) { hh = pdfH; w = pdfH * asp; }
      if (!doc) doc = new window.jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      else doc.addPage('a4', 'portrait');
      doc.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', (pdfW - w) / 2, 0, w, hh);
      idx++; next();
    }).catch(function(err) { alert('❌ Capture error: ' + err.message); reset(); });
  }
  next();
}

// ===== V19.37: A4 च्या एका पानावर २ प्रमाणपत्रे (Bonafide / Attendance) =====
// एकच दाखला उघडलेला असल्यास त्याच्या २ प्रती (कार्यालय + अर्जदार). Batch उघडलेला असल्यास २-२ विद्यार्थी एका पानावर.
function certToggleTwoUp(forceOn) {
  var modal = document.getElementById('certModal');
  var kind = modal.dataset.kind || '';
  if (kind !== 'BF' && kind !== 'AT') return;
  var content = document.getElementById('certContent');
  var isOn = modal.dataset.twoup === '1';
  var want = (typeof forceOn === 'boolean') ? forceOn : !isOn;
  if (want === isOn) return;
  var btn = document.getElementById('certTwoUpBtn');
  if (want) {
    var pages = content.querySelectorAll('.cert-page');
    if (!pages.length) return;
    modal._singleHtml = content.innerHTML;
    var list = [];
    Array.prototype.forEach.call(pages, function(p) { list.push(p.outerHTML.replace(/page-break-after:\s*always;?/g, '')); });
    if (list.length === 1) list.push(list[0]);
    var out = '';
    for (var i = 0; i < list.length; i += 2) {
      out += '<div class="cert-sheet2"><div class="cert-half">' + list[i] + '</div><div class="cert-cutline"></div><div class="cert-half">' + (list[i + 1] || '') + '</div></div>';
    }
    content.innerHTML = out;
    modal.dataset.twoup = '1';
    if (btn) btn.textContent = '📄 १ प्रत (सामान्य)';
    certFitHalves();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(certFitHalves);
  } else {
    if (modal._singleHtml) content.innerHTML = modal._singleHtml;
    modal.dataset.twoup = '';
    if (btn) btn.textContent = '🗂️ A4 वर २ प्रती';
  }
  try { localStorage.setItem('sgs_cert_twoup', want ? '1' : '0'); } catch (e) {}
}

// अर्ध्या पानात मजकूर मावत नसल्यासच (लांब नाव/उद्देश/शेरा) ओळींमधील अंतर व अक्षर थोडे लहान केले जाते.
var CERT_FIT_STEPS = [[1.9, 11], [1.75, 11], [1.6, 11], [1.6, 10.5], [1.5, 10], [1.45, 9.5], [1.4, 9]];
function certFitHalves() {
  var halves = document.querySelectorAll('#certContent .cert-half');
  Array.prototype.forEach.call(halves, function(half) {
    var page = half.querySelector('.cert-page');
    if (!page) return;
    var fitted = false;
    for (var i = 0; i < CERT_FIT_STEPS.length; i++) {
      half.style.setProperty('--cl', CERT_FIT_STEPS[i][0]);
      half.style.setProperty('--cp', CERT_FIT_STEPS[i][1] + 'pt');
      if (page.offsetHeight <= half.clientHeight) { fitted = true; break; }
    }
    half.setAttribute('data-fit', fitted ? 'ok' : 'tight');
  });
}

function pad2(n) { return String(n).padStart(2,'0'); }
function todayDate() {
  var d = new Date();
  return pad2(d.getDate()) + '-' + pad2(d.getMonth()+1) + '-' + d.getFullYear();
}

function fmtDate(d) {
  if (!d) return '';
  var s = String(d).trim();
  var p = s.split('-');
  if (p.length === 3 && p[0].length === 4) return p[2] + '-' + p[1] + '-' + p[0];
  var m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) return pad2(m[1]) + '-' + pad2(m[2]) + '-' + m[3];
  return s;
}

function classToMr(c) {
  var m = {'5th':'5 वी','6th':'6 वी','7th':'7 वी','8th':'8 वी','9th':'9 वी','10th':'10 वी',
           '1st':'1 ली','2nd':'2 री','3rd':'3 री','4th':'4 थी'};
  return m[c] || c;
}

function classWords(c) {
  var m = {'5th':'पाचवी','6th':'सहावी','7th':'सातवी','8th':'आठवी','9th':'नववी','10th':'दहावी',
           '1st':'पहिली','2nd':'दुसरी','3rd':'तिसरी','4th':'चौथी'};
  return m[c] || c;
}

function aadharBoxes(a) {
  var s = (a||'').replace(/\D/g,'').padEnd(12,' ');
  return s.split('').map(function(ch){ return '<div class="cbox">'+ch.trim()+'</div>'; }).join('');
}

function idBoxes(id, len) {
  var s = (id||'').padEnd(len||20,' ');
  return s.split('').slice(0,len||20).map(function(ch){ return '<div class="cbox">'+ch.trim()+'</div>'; }).join('');
}

function genderTitle(g, name) {
  return (g === 'Female') ? 'कुमारी ' + name : 'कुमार ' + name;
}
function genderHe(g) { return (g === 'Female') ? 'ती' : 'तो'; }
function genderHis(g) { return (g === 'Female') ? 'तिची' : 'त्याची'; }
function escAttr(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
}
function certificatePhotoHTML(photoUrl) {
  var safe = escAttr(photoUrl || '');
  if (!safe) return '<div class="cert-photo-box"><div class="cert-photo-placeholder">फोटो</div></div>';
  return '<div class="cert-photo-box"><img src="'+safe+'" crossorigin="anonymous" referrerpolicy="no-referrer" onerror="this.style.display=&quot;none&quot;;this.nextElementSibling.style.display=&quot;flex&quot;"><div class="cert-photo-placeholder" style="display:none">फोटो</div></div>';
}

// ===== SCHOOL HEADER HTML =====
function schoolHeaderHTML(lcNo, regNo, isMul) {
  return `
  <div style="text-align:center;font-family:'Noto Sans Devanagari',sans-serif;font-size:7.5pt;color:#555;margin-bottom:1mm">
    पाचोरा तालुका सहकारी शिक्षण संस्था संचलित,
  </div>
  <div style="text-align:center;font-family:'Noto Serif Devanagari',serif;font-size:14pt;font-weight:900;color:#111;line-height:1.2">
    श्री.गोविंदराम सेक्सरिया हायस्कूल, पाचोरा जि.जळगाव
  </div>
  <table style="width:100%;border-collapse:collapse;font-size:7.5pt;font-family:'Noto Sans Devanagari',sans-serif;margin:1.5mm 0 0">
    <tr>
      <td>शाळा मान्यता क्र. - <b>GAC/4/Recogn/(B.E.) Dated 27/29th Nov.1960</b></td>
      <td style="text-align:right">ई-मेल - <b>sgspachora@gmail.com</b></td>
    </tr>
    <tr>
      <td>युडायस क्र. – <b>27031201718</b></td>
      <td style="text-align:center">बोर्ड - <b>महाराष्ट्र रा.माध्य.व उ.माध्य.शिक्षण विभागीय मंडळ, नाशिक</b></td>
      <td style="text-align:right">माध्यम- <b>मराठी</b></td>
    </tr>
    <tr>
      <td><b>(02596) 245481</b></td>
      <td style="text-align:center"></td>
      <td style="text-align:right">संलग्नता क्र. - <b>एस.15.13.001</b></td>
    </tr>
    <tr>
      <td>लि.स.क्र. <b>${lcNo||''}</b></td>
      <td style="text-align:center"></td>
      <td style="text-align:right">जनरल रजि. क्र. <b>${regNo||''}</b></td>
    </tr>
  </table>`;
}

// ===== LC CERTIFICATE (unchanged — keeps border) =====
function showLCCert() {
  if (!canPrintOrDownloadLC_()) {
    alert('🔒 आधी LC माहिती Save करून Super Master / Master / वर्गशिक्षकांची परवानगी घ्या आणि \'Issue LC\' करून क्रमांक जनरेट करा. त्यानंतरच Print / PDF सुरू होईल.');
    return;
  }
  function g(id){ var e=document.getElementById(id); return e?e.value.trim():''; }
  var fn = g('lc_stxt11');
  var fullName = fn;
  var lcNo = g('lc_stxt72'), regNo = g('lc_stxt1');
  var isMul = lcNo ? (lcNo.toString().indexOf('D')===0 || true) : true;
  var isDup = g('lc_stxt78') && parseInt(g('lc_stxt78')) > 1;
  var lcType = isDup ? 'दुय्यमप्रत' : 'मुळप्रत';

  var aadhar = g('lc_stxt___aadhar') || '';
  var dob = g('lc_stxt19');
  var dobFmt = fmtDate(dob);
  var admClass = classToMr(g('lc_stxt58'));
  var leaveClass = classToMr(g('lc_stxt66'));
  var leaveClassW = classWords(g('lc_stxt66'));
  var admDate = fmtDate(g('lc_stxt57'));
  var leaveDate = fmtDate(g('lc_stxt65'));
  var leaveDateRaw = g('lc_stxt82') || g('lc_stxt65');
  var leaveYear = '', leaveMonth = '', leaveMonthMr = '';
  if (leaveDateRaw) {
    var lp = leaveDateRaw.split('-');
    leaveYear = lp[0] || '';
    leaveMonth = lp[1] || '';
  }
  var mrMonths = ['','जानेवारी','फेब्रुवारी','मार्च','एप्रिल','मे','जून','जुलै','ऑगस्ट','सप्टेंबर','ऑक्टोबर','नोव्हेंबर','डिसेंबर'];
  leaveMonthMr = mrMonths[parseInt(leaveMonth,10)] || '';
  var leaveFromText = [leaveMonthMr, leaveYear].filter(Boolean).join(' ');
  var admDateRaw = g('lc_stxt57');
  var admYear = admDateRaw ? admDateRaw.split('-')[0] : '';

  function mkBoxes(dateStr) {
    var d = fmtDate(dateStr||'').replace(/\//g,'-');
    while(d.length < 10) d += ' ';
    return d.split('').slice(0,10).map(function(c){
      return '<div class="cbox '+(c==='-'?'dash':'')+'">'+c.trim()+'</div>';
    }).join('');
  }

  var today = todayDate();

  var lcQrBox = '<div id="certQrBox" style="position:absolute;top:7mm;right:8mm;width:21mm;text-align:center;z-index:6"></div>';
  var html = `
  <div class="cert-page a4" style="position:relative">
    ${lcQrBox}
    <div class="cert-outer-border">
      ${schoolHeaderHTML(g('lc_stxt72'), regNo, false)}
      <hr class="cert-divider">
      <div style="text-align:center;margin:1mm 0">
        <div style="display:inline-block;border:2px solid #1a2a4a;padding:1.5mm 12mm;font-family:'Noto Serif Devanagari',serif;font-size:11pt;font-weight:700;color:#1a2a4a">
          शाळा सोडल्याचा दाखला
        </div>
        <div style="font-family:'Noto Serif Devanagari',serif;font-size:9pt;font-weight:600;color:#333;margin-top:1mm">${lcType}</div>
      </div>
      <div style="margin:2mm 0;font-size:7.5pt;font-family:'Noto Sans Devanagari',sans-serif">
        <div style="margin-bottom:1.5mm">
          <span style="font-weight:600">स्टुडंट आय.डी.नं. -</span>
          <span style="display:inline-flex;gap:1mm;margin-left:2mm">${idBoxes(regNo, 19)}</span>
        </div>
        <div style="display:flex;gap:8mm;margin-bottom:1.5mm;flex-wrap:wrap">
          <span><span style="font-weight:600">यु.आय.डी.नं. (आधार कार्ड) -</span>
          <span style="display:inline-flex;gap:1mm;margin-left:2mm">${aadharBoxes(g('s_aadhar')||'')}</span></span>
        </div>
        <div style="margin-bottom:1mm">
          <span style="font-weight:600">पर्मनंट एज्यूकेशन नं. -</span>
          <span style="display:inline-flex;gap:1mm;margin-left:2mm">${idBoxes('', 14)}</span>
        </div>
      </div>
      <table class="cert-field-table">
        <tr>
          <td class="lbl">विद्यार्थ्याचे संपूर्ण नांव</td>
          <td class="sep">–</td>
          <td class="val" style="font-size:10pt">
            <b>${fullName}</b>
          </td>
        </tr>
        <tr>
          <td class="lbl">आईचे नांव</td>
          <td class="sep">–</td>
          <td class="val">${g('lc_stxt___mother')||'-'}</td>
        </tr>
        <tr>
          <td class="lbl">राष्ट्रीयत्व</td>
          <td class="sep">–</td>
          <td class="val">${g('lc_stxt21')||'भारतीय'}
            <span style="margin-left:12mm;font-weight:600">मातृभाषा</span>
            <span style="margin-left:2mm">${g('lc_stxt22')||'मराठी'}</span>
          </td>
        </tr>
        <tr>
          <td class="lbl">धर्म, जात - पोटजात</td>
          <td class="sep">–</td>
          <td class="val">${g('lc_stxt16')||''} ${g('lc_stxt17')||''}</td>
        </tr>
        <tr>
          <td class="lbl">जन्मस्थळ</td>
          <td class="sep">–</td>
          <td class="val"><b>${g('lc_stxt___village')||''}</b></td>
        </tr>
        <tr>
          <td class="lbl">इ.सनाप्रमाणे जन्म दिनांक<br><small style="font-weight:400">(अक्षरी)</small></td>
          <td class="sep">–</td>
          <td class="val">
            <div class="date-boxes" style="display:flex;gap:1mm;margin-bottom:1mm">${mkBoxes(dobFmt)}</div>
            <div style="font-size:8pt;font-weight:400">${g('lc_stxt20')||''}</div>
          </td>
        </tr>
        <tr>
          <td class="lbl">या पूर्वीची शाळा</td>
          <td class="sep">–</td>
          <td class="val">${g('lc_stxt___prevSchool')||''}</td>
        </tr>
        <tr>
          <td class="lbl">या शाळेत प्रवेश घेतल्याचा दिनांक व या पूर्वीची इयत्ता</td>
          <td class="sep">–</td>
          <td class="val">
            <b>${admDate}</b>
            <span style="margin-left:10mm">इयत्ता <b>${admClass}</b></span>
          </td>
        </tr>
        <tr>
          <td class="lbl">अभ्यासातील प्रगती</td>
          <td class="sep">–</td>
          <td class="val">${g('lc_stxt74')||'चांगली'}
            <span style="margin-left:10mm;font-weight:600">वर्तणूक</span>
            <span style="margin-left:2mm">${g('lc_stxt73')||'चांगला'}</span>
          </td>
        </tr>
        <tr>
          <td class="lbl">शाळा सोडल्याची दिनांक</td>
          <td class="sep">–</td>
          <td class="val">
            <div class="date-boxes" style="display:flex;gap:1mm;margin-bottom:1mm">${mkBoxes(leaveDate)}</div>
          </td>
        </tr>
        <tr>
          <td class="lbl">कोणत्या इयत्तेत शिकत होता व केव्हापासून (अक्षरी)</td>
          <td class="sep">–</td>
          <td class="val">इयत्ता <b>${leaveClass}</b>त ${leaveFromText ? leaveFromText + ' पासून' : ''}<br>
            <small style="font-weight:400">(इयत्ता ${leaveClassW}त माहे ${leaveFromText}${leaveFromText ? ' पासून' : ''})</small>
          </td>
        </tr>
        <tr>
          <td class="lbl">शाळा सोडल्याचे कारण</td>
          <td class="sep">–</td>
          <td class="val">${g('lc_stxt64')||''}</td>
        </tr>
        <tr>
          <td class="lbl">शेरा</td>
          <td class="sep">–</td>
          <td class="val">सदर दाखल्यात कोणतीही खाडा-खोड नाही.</td>
        </tr>
      </table>
      <div style="font-family:'Noto Serif Devanagari',serif;font-size:8pt;margin:3mm 0;text-align:justify">
        दाखला देण्यात येतो की, वरील माहिती शाळेतील जनरल रजि. बुक नं. <b>____</b> वरील रजि. क्र. <b>${regNo||'____'}</b> प्रमाणे आहे.
      </div>
      <div class="cert-footer-line">
        <div>
          <div>दिनांक - ${today}</div>
          <div style="margin-top:1mm">स्थळ – पाचोरा</div>
        </div>
        <div style="text-align:center">
          <div class="cert-sig-line">लेखनिक</div>
        </div>
        <div style="text-align:center">
          <div class="cert-sig-line">स्वाक्षरी/शिक्का</div>
        </div>
      </div>
    </div>
  </div>`;

  openCert('📋 शाळा सोडल्याचा दाखला (LC)', html, 'a4');
  var lcSerial = lcNo || regNo;
  var verifyBase = getUrl();
  var lcQrData = {
    type: 'LC',
    serial: lcSerial,
    regNo: regNo,
    name: fullName,
    date: leaveDate || today,
    url: (verifyBase && lcSerial) ? (verifyBase + '?action=verify&type=LC&serial=' + encodeURIComponent(lcSerial)) : ''
  };
  setTimeout(function() { renderCertQR(lcQrData); }, 60);
}

// ===== BONAFIDE CERTIFICATE — A4, NO BORDERS =====
function showBFCert() {
  function g(id){ var e=document.getElementById(id); return e?e.value.trim():''; }
  var fn = g('bf_stxt11');
  var fullName = fn;
  var gender = g('bf_stxt___gender') || '';
  var title = (gender === 'Female') ? 'कुमारी' : 'कुमार';
  var titleEn = (gender === 'Female') ? 'Miss' : 'Mr.';
  var tya = (gender === 'Female') ? 'तिची' : 'त्याची';
  var ti = (gender === 'Female') ? 'ती' : 'तो';
  var pronounEn = (gender === 'Female') ? 'she' : 'he';
  var iyatta = classToMr(g('bf_stxt7'));
  var tukdi = g('bf_stxt8');
  var acYear = g('bf_stxt2');
  var caste = g('bf_stxt17') || '';
  var religion = g('bf_stxt16') || '';
  var casteStr = religion + (religion&&caste?' ':'') + caste;
  var dob = fmtDate(g('bf_stxt19'));
  var dobWords = g('bf_stxt20');
  var bhumi = g('bf_stxt___birthVillage')||'';
  var certNo = g('bf_stxt___certNo') || '';
  var regNo = g('bf_stxt1');
  var penNo = g('bf_stxt___pen');
  var today = todayDate();
  var lang = g('bf_lang') || 'mr';
  var purpose = g('bf_stxt3');
  var remarks = g('bf_stxt6');

  var qrBox = '<div id="certQrBox" style="position:absolute;top:8mm;right:9mm;width:22mm;text-align:center;z-index:6"></div>';

  var htmlMr = `
  <div class="cert-page a4-noborder cert-compact">
    ${!certNo ? '<div class="cert-draft-watermark"><span>DRAFT</span></div>' : ''}
    ${qrBox}
    <div class="cert-outer-border">
      <div style="text-align:center;font-family:'Noto Sans Devanagari',sans-serif;font-size:7.5pt;color:#555;margin-bottom:1mm">
        पाचोरा तालुका सहकारी शिक्षण संस्था संचलित,
      </div>
      <div style="text-align:center;font-family:'Noto Serif Devanagari',serif;font-size:16pt;font-weight:900;color:#111;line-height:1.2">
        श्री.गोविंदराम सेक्सरिया हायस्कूल, पाचोरा
      </div>
      <div style="text-align:center;font-family:'Noto Serif Devanagari',serif;font-size:10pt;font-weight:900;color:#111;line-height:1.2">
        <span><b>UDISE - 27031201718</b></span>
      </div>

      <hr class="cert-divider" style="margin:2mm 0">

      <div style="display:flex;justify-content:space-between;align-items:flex-start;font-size:8.5pt;font-family:'Noto Sans Devanagari',sans-serif;margin:1.5mm 0 2mm">
        <div>
          <div>रजि. क्र. <b>${regNo||''}</b></div>
          ${penNo ? `<div>PEN : <b>${penNo}</b></div>` : ''}
        </div>
        <div style="text-align:right">
          <div>दिनांक : <b>${fmtDate(g('bf_stxt57'))||today}</b></div>
          ${certNo ? `<div>बोनाफाईड क्र. <b>${certNo}</b></div>` : ''}
        </div>
      </div>

      <div style="text-align:center;margin:3mm 0">
        <div style="font-family:'Noto Serif Devanagari',serif;font-size:12pt;font-weight:700;color:#111">
          दाखला (बोनाफाईड सर्टिफिकेट)
        </div>
      </div>

      <p style="font-family:'Kokila','Noto Serif Devanagari',serif;font-size:11pt;line-height:1.9;font-weight:400;text-align:justify;margin-bottom:3mm;color:#111;text-indent:1cm">
      ${title} <b style="font-weight:700">${fullName}</b> यांना दाखला देण्यात येतो की, सदर विद्यार्थी ${ti} आमच्या विद्यालयात सन <b style="font-weight:700">${acYear||'___'}</b> या वर्षी इयत्ता- <b style="font-weight:700">${iyatta}</b> तुकडी – <b style="font-weight:700">${tukdi||'_'}</b> मध्ये शिकत आहे.
      </p>

      <p style="font-family:'Kokila','Noto Serif Devanagari',serif;font-size:11pt;line-height:1.9;font-weight:400;text-align:justify;margin-bottom:3mm;color:#111;text-indent:1cm">
        शालेय रेकॉर्ड प्रमाणे सदर विद्यार्थ्याची जात – <b style="font-weight:700">${casteStr||'___'}</b> असून जन्म दिनांक – <b style="font-weight:700">${dob||'___'}</b> (<b style="font-weight:700">${dobWords||'___'}</b>) अशी आहे. शालेय रेकॉर्ड प्रमाणे ${tya} जन्मस्थळ – <b style="font-weight:700">${bhumi||'___'}</b>.
      </p>

      <p style="font-family:'Kokila','Noto Serif Devanagari',serif;font-size:11pt;line-height:1.9;font-weight:400;text-align:justify;margin-bottom:3mm;color:#111;text-indent:1cm">
        सदर विद्यार्थ्याची शाळेत शिकत असतांना ${tya} वर्तवणूक चांगली आहे. सदरचा दाखला हा शाळेच्या संबंधित रजिष्टर वरून व अर्जदाराने केलेल्या अर्जावरून दिला आहे.
      </p>

      ${purpose ? `<div style="font-family:'Kokila','Noto Serif Devanagari',serif;font-size:11pt;font-weight:400;background:#f9f6f1;padding:2mm 3mm;margin:2mm 0;color:#333">उद्देश : <b style="font-weight:700">${purpose}</b></div>` : ''}
      ${remarks ? `<div style="font-family:'Kokila','Noto Serif Devanagari',serif;font-size:11pt;font-weight:400;background:#f9f6f1;padding:2mm 3mm;margin:2mm 0;color:#333">शेरा : <b style="font-weight:700">${remarks}</b></div>` : ''}

      <div class="cert-footer-line" style="margin-top:5mm">
        <div>
          <div><b>स्थळ – पाचोरा</b></div>
          <div style="margin-top:2mm"><b>दिनांक – ${today}</b></div>
        </div>
        <div style="text-align:center">
          <div style="width:55mm;border-top:1px solid #000;padding-top:1mm;font-size:7.5pt;font-family:'Noto Sans Devanagari',sans-serif">मुख्याध्यापक/प्राचार्य</div>
        </div>
      </div>
    </div>
  </div>`;

  var htmlEn = `
  <div class="cert-page a4-noborder cert-compact">
    ${!certNo ? '<div class="cert-draft-watermark"><span>DRAFT</span></div>' : ''}
    ${qrBox}
    <div class="cert-outer-border">
      <div style="text-align:center;font-family:'Poppins',sans-serif;font-size:7.5pt;color:#555;margin-bottom:1mm">
        Pachora Taluka Sahakari Shikshan Sanstha, Run by
      </div>
      <div style="text-align:center;font-family:'Poppins',sans-serif;font-size:16pt;font-weight:900;color:#111;line-height:1.2">
        SHRI GOVINDRAM SEKSARIA HIGH SCHOOL, PACHORA
      </div>
      <div style="text-align:center;font-family:'Poppins',sans-serif;font-size:10pt;font-weight:900;color:#111;line-height:1.2">
        <span><b>UDISE - 27031201718</b></span>
      </div>

      <hr class="cert-divider" style="margin:2mm 0">

      <div style="display:flex;justify-content:space-between;align-items:flex-start;font-size:8.5pt;font-family:'Poppins',sans-serif;margin:1.5mm 0 2mm">
        <div>
          <div>Reg. No. <b>${regNo||''}</b></div>
          ${penNo ? `<div>PEN : <b>${penNo}</b></div>` : ''}
        </div>
        <div style="text-align:right">
          <div>Date : <b>${fmtDate(g('bf_stxt57'))||today}</b></div>
          ${certNo ? `<div>Bonafide No. <b>${certNo}</b></div>` : ''}
        </div>
      </div>

      <div style="text-align:center;margin:3mm 0">
        <div style="font-family:'Poppins',sans-serif;font-size:12pt;font-weight:700;color:#111">
          BONAFIDE CERTIFICATE
        </div>
      </div>

      <p style="font-family:'Poppins',sans-serif;font-size:11pt;line-height:1.9;font-weight:400;text-align:justify;margin-bottom:3mm;color:#111;text-indent:1cm">
      This is to certify that ${titleEn} <b style="font-weight:700">${fullName}</b> is a bonafide student of this school and is studying in Std. <b style="font-weight:700">${iyatta}</b>, Division <b style="font-weight:700">${tukdi||'_'}</b> during the academic year <b style="font-weight:700">${acYear||'___'}</b>.
      </p>

      <p style="font-family:'Poppins',sans-serif;font-size:11pt;line-height:1.9;font-weight:400;text-align:justify;margin-bottom:3mm;color:#111;text-indent:1cm">
        As per school records, ${pronounEn} belongs to <b style="font-weight:700">${casteStr||'___'}</b> community, and ${pronounEn === 'she' ? 'her' : 'his'} date of birth is <b style="font-weight:700">${dob||'___'}</b> (<b style="font-weight:700">${dobWords||'___'}</b>). Place of birth as per records is <b style="font-weight:700">${bhumi||'___'}</b>.
      </p>

      <p style="font-family:'Poppins',sans-serif;font-size:11pt;line-height:1.9;font-weight:400;text-align:justify;margin-bottom:3mm;color:#111;text-indent:1cm">
        ${pronounEn === 'she' ? 'Her' : 'His'} conduct during the period of study has been good. This certificate is issued based on school records and on the applicant's request.
      </p>

      ${purpose ? `<div style="font-family:'Poppins',sans-serif;font-size:11pt;font-weight:400;background:#f9f6f1;padding:2mm 3mm;margin:2mm 0;color:#333">Purpose : <b style="font-weight:700">${purpose}</b></div>` : ''}
      ${remarks ? `<div style="font-family:'Poppins',sans-serif;font-size:11pt;font-weight:400;background:#f9f6f1;padding:2mm 3mm;margin:2mm 0;color:#333">Remarks : <b style="font-weight:700">${remarks}</b></div>` : ''}

      <div class="cert-footer-line" style="margin-top:5mm">
        <div>
          <div><b>Place – Pachora</b></div>
          <div style="margin-top:2mm"><b>Date – ${today}</b></div>
        </div>
        <div style="text-align:center">
          <div style="width:55mm;border-top:1px solid #000;padding-top:1mm;font-size:7.5pt;font-family:'Poppins',sans-serif">Headmaster/Principal</div>
        </div>
      </div>
    </div>
  </div>`;

  openCert(lang === 'en' ? '📄 Bonafide Certificate' : '📄 बोनाफाईड सर्टिफिकेट', lang === 'en' ? htmlEn : htmlMr, 'a4', 'BF');
  var qrDataBF = certNo ? { type:'BF', serial:certNo, regNo:regNo, name:fullName, date:today, url:(getUrl() + '?action=verify&type=BF&serial=' + encodeURIComponent(certNo)) } : null;
  setTimeout(function(){ renderCertQR(qrDataBF); }, 60);
}

// ===== ATTENDANCE CERTIFICATE — A4, NO BORDERS =====
function showATCert() {
  function g(id){ var e=document.getElementById(id); return e?e.value.trim():''; }
  var fn = g('at_stxt11');
  var fullName = fn;
  var gender = g('at_stxt15');
  var title = (gender === 'Female') ? 'कुमारी' : 'कुमार';
  var ti = (gender === 'Female') ? 'ती' : 'तो';
  var tya = (gender === 'Female') ? 'तिची' : 'त्याची';
  var tyas = (gender === 'Female') ? 'तिची' : 'त्याची';
  var tyala = (gender === 'Female') ? 'तिला' : 'त्याला';
  var titleEn = (gender === 'Female') ? 'Miss' : 'Mr.';
  var pronounEn = (gender === 'Female') ? 'she' : 'he';
  var possEn = (gender === 'Female') ? 'her' : 'his';
  var iyatta = classToMr(g('at_stxt7'));
  var tukdi = g('at_stxt8');
  var acYear = g('at_stxt2');
  var totalDays = g('at_stxt16');
  var presentDays = g('at_stxt17');
  var pct = document.getElementById('at_pct') ? document.getElementById('at_pct').value : '';
  var fromDate = fmtDate(g('at_stxt5'));
  var toDate = fmtDate(g('at_stxt6'));
  var certNo = g('at_stxt___certNo') || 'o';
  var regNo = g('at_stxt1');
  var penNo = g('at_stxt___pen');
  var today = todayDate();
  var lang = g('at_lang') || 'mr';
  var purpose = g('at_stxt3');
  var remarks = g('at_stxt14');
  var isSaved = certNo && certNo !== 'o';

  var qrBox = '<div id="certQrBox" style="position:absolute;top:8mm;right:9mm;width:22mm;text-align:center;z-index:6"></div>';

  var htmlMr = `
  <div class="cert-page a4-noborder cert-compact">
    ${!isSaved ? '<div class="cert-draft-watermark"><span>DRAFT</span></div>' : ''}
    ${qrBox}
    <div class="cert-outer-border">
      <div style="text-align:center;font-family:'Noto Sans Devanagari',sans-serif;font-size:7.5pt;color:#555;margin-bottom:1mm">
        पाचोरा तालुका सहकारी शिक्षण संस्था संचलित,
      </div>
      <div style="text-align:center;font-family:'Noto Serif Devanagari',serif;font-size:16pt;font-weight:900;color:#111;line-height:1.2">
        श्री.गोविंदराम सेक्सरिया हायस्कूल, पाचोरा
      </div>
      <div style="text-align:center;font-family:'Noto Serif Devanagari',serif;font-size:10pt;font-weight:900;color:#111;line-height:1.2">
        <span><b>UDISE - 27031201718</b></span>
      </div>
      <hr class="cert-divider" style="margin:2mm 0">

      <div style="display:flex;justify-content:space-between;align-items:flex-start;font-size:8.5pt;font-family:'Noto Sans Devanagari',sans-serif;margin:1.5mm 0 2mm">
        <div>
          <div>रजि. क्र. <b>${regNo||''}</b></div>
          ${penNo ? `<div>PEN : <b>${penNo}</b></div>` : ''}
        </div>
        <div style="text-align:right">
          <div>दिनांक : <b>${today}</b></div>
          ${isSaved ? `<div>उपस्थिती क्र. <b>${certNo}</b></div>` : ''}
        </div>
      </div>

      <div style="text-align:center;margin:3mm 0">
        <div style="font-family:'Noto Serif Devanagari',serif;font-size:12pt;font-weight:700;color:#111">
          उपस्थिती दाखला
        </div>
      </div>

      <p style="font-family:'Kokila','Noto Serif Devanagari',serif;font-size:11pt;line-height:1.9;font-weight:400;text-align:justify;margin-bottom:3mm;color:#111;text-indent:1cm">
        ${title} <b style="font-weight:700">${fullName}</b> यांना सदर उपस्थिती दाखला देण्यात येतो की, आमच्या शाळेतील विद्यार्थी नामे <b style="font-weight:700">${fullName}</b> ${ti} विद्यार्थी शैक्षणिक वर्ष सन - <b style="font-weight:700">${acYear||'___'}</b> मध्ये इयत्ता - <b style="font-weight:700">${iyatta}</b> तुकडी - <b style="font-weight:700">${tukdi||'_'}</b> मध्ये शिकत आहे.
      </p>

      <p style="font-family:'Kokila','Noto Serif Devanagari',serif;font-size:11pt;line-height:1.9;font-weight:400;text-align:justify;margin-bottom:3mm;color:#111;text-indent:1cm">
        ${fromDate && toDate ? `कालावधी <b style="font-weight:700">${fromDate}</b> ते <b style="font-weight:700">${toDate}</b> मध्ये ` : ''}${totalDays ? `एकूण कामकाजाचे दिवस <b style="font-weight:700">${totalDays}</b> पैकी ` : ''}${presentDays ? `${tya} उपस्थित दिवस <b style="font-weight:700">${presentDays}</b> होते.` : ''}${pct ? ` तरी ${tyas} उपस्थिती ही एकूण <b style="font-weight:700">${pct}</b> होती.` : ''}
        सदर दाखला हा पालकांच्या विनंती नुसार देण्यात आला आहे.
      </p>

      ${purpose ? `<div style="font-family:'Kokila','Noto Serif Devanagari',serif;font-size:11pt;font-weight:400;background:#f9f6f1;padding:2mm 3mm;margin:2mm 0;color:#333">उद्देश : <b style="font-weight:700">${purpose}</b></div>` : ''}
      ${remarks ? `<div style="font-family:'Kokila','Noto Serif Devanagari',serif;font-size:11pt;font-weight:400;background:#f9f6f1;padding:2mm 3mm;margin:2mm 0;color:#333">शेरा : <b style="font-weight:700">${remarks}</b></div>` : ''}

      <div class="cert-footer-line" style="margin-top:5mm">
        <div>
          <div><b>स्थळ – पाचोरा</b></div>
        </div>
        <div style="text-align:center">
          <div style="width:55mm;border-top:1px solid #000;padding-top:1mm;font-size:7.5pt;font-family:'Noto Sans Devanagari',sans-serif">मुख्याध्यापक/प्राचार्य</div>
        </div>
      </div>
    </div>
  </div>`;

  var htmlEn = `
  <div class="cert-page a4-noborder cert-compact">
    ${!isSaved ? '<div class="cert-draft-watermark"><span>DRAFT</span></div>' : ''}
    ${qrBox}
    <div class="cert-outer-border">
      <div style="text-align:center;font-family:'Poppins',sans-serif;font-size:7.5pt;color:#555;margin-bottom:1mm">
        Pachora Taluka Sahakari Shikshan Sanstha, Run by
      </div>
      <div style="text-align:center;font-family:'Poppins',sans-serif;font-size:16pt;font-weight:900;color:#111;line-height:1.2">
        SHRI GOVINDRAM SEKSARIA HIGH SCHOOL, PACHORA
      </div>
      <div style="text-align:center;font-family:'Poppins',sans-serif;font-size:10pt;font-weight:900;color:#111;line-height:1.2">
        <span><b>UDISE - 27031201718</b></span>
      </div>
      <hr class="cert-divider" style="margin:2mm 0">

      <div style="display:flex;justify-content:space-between;align-items:flex-start;font-size:8.5pt;font-family:'Poppins',sans-serif;margin:1.5mm 0 2mm">
        <div>
          <div>Reg. No. <b>${regNo||''}</b></div>
          ${penNo ? `<div>PEN : <b>${penNo}</b></div>` : ''}
        </div>
        <div style="text-align:right">
          <div>Date : <b>${today}</b></div>
          ${isSaved ? `<div>Attendance No. <b>${certNo}</b></div>` : ''}
        </div>
      </div>

      <div style="text-align:center;margin:3mm 0">
        <div style="font-family:'Poppins',sans-serif;font-size:12pt;font-weight:700;color:#111">
          ATTENDANCE CERTIFICATE
        </div>
      </div>

      <p style="font-family:'Poppins',sans-serif;font-size:11pt;line-height:1.9;font-weight:400;text-align:justify;margin-bottom:3mm;color:#111;text-indent:1cm">
        This is to certify that ${titleEn} <b style="font-weight:700">${fullName}</b>, a student of this school, is studying in Std. <b style="font-weight:700">${iyatta}</b>, Division <b style="font-weight:700">${tukdi||'_'}</b> during the academic year <b style="font-weight:700">${acYear||'___'}</b>.
      </p>

      <p style="font-family:'Poppins',sans-serif;font-size:11pt;line-height:1.9;font-weight:400;text-align:justify;margin-bottom:3mm;color:#111;text-indent:1cm">
        ${fromDate && toDate ? `During the period from <b style="font-weight:700">${fromDate}</b> to <b style="font-weight:700">${toDate}</b>, ` : ''}${totalDays ? `out of <b style="font-weight:700">${totalDays}</b> total working days, ` : ''}${presentDays ? `${pronounEn} was present for <b style="font-weight:700">${presentDays}</b> days.` : ''}${pct ? ` Overall attendance was <b style="font-weight:700">${pct}</b>.` : ''}
        This certificate is issued at the request of the parent/guardian.
      </p>

      ${purpose ? `<div style="font-family:'Poppins',sans-serif;font-size:11pt;font-weight:400;background:#f9f6f1;padding:2mm 3mm;margin:2mm 0;color:#333">Purpose : <b style="font-weight:700">${purpose}</b></div>` : ''}
      ${remarks ? `<div style="font-family:'Poppins',sans-serif;font-size:11pt;font-weight:400;background:#f9f6f1;padding:2mm 3mm;margin:2mm 0;color:#333">Remarks : <b style="font-weight:700">${remarks}</b></div>` : ''}

      <div class="cert-footer-line" style="margin-top:5mm">
        <div>
          <div><b>Place – Pachora</b></div>
        </div>
        <div style="text-align:center">
          <div style="width:55mm;border-top:1px solid #000;padding-top:1mm;font-size:7.5pt;font-family:'Poppins',sans-serif">Headmaster/Principal</div>
        </div>
      </div>
    </div>
  </div>`;

  openCert(lang === 'en' ? '✅ Attendance Certificate' : '✅ उपस्थिती दाखला', lang === 'en' ? htmlEn : htmlMr, 'a4', 'AT');
  var qrDataAT = isSaved ? { type:'AT', serial:certNo, regNo:regNo, name:fullName, date:today, url:(getUrl() + '?action=verify&type=AT&serial=' + encodeURIComponent(certNo)) } : null;
  setTimeout(function(){ renderCertQR(qrDataAT); }, 60);
}

// PDF helpers
function pdfDoc(){
  return new window.jspdf.jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
}
function pdfHdr(doc,title){
  doc.setFillColor(26,42,74); doc.rect(0,0,210,297,'F');
  doc.setFillColor(34,50,98); doc.rect(0,0,210,34,'F');
  doc.setDrawColor(212,144,42); doc.setLineWidth(0.8); doc.line(0,34,210,34);
  doc.setTextColor(212,144,42); doc.setFontSize(13); doc.setFont('helvetica','bold');
  doc.text('Shri. Govindrao Sakseria High School, Pachora',105,13,{align:'center'});
  doc.setFontSize(8.5); doc.setTextColor(220,200,170); doc.text(title,105,21,{align:'center'});
  doc.setFontSize(7.5); doc.setTextColor(180,160,130);
  doc.text('Date: '+todayDate(),105,28,{align:'center'});
}
function pdfF(doc,lbl,val,x,y,w){
  doc.setFillColor(253,240,230); doc.setDrawColor(180,140,100); doc.setLineWidth(0.25);
  doc.roundedRect(x,y,w,9,1,1,'FD');
  doc.setTextColor(120,80,40); doc.setFontSize(5.5); doc.setFont('helvetica','normal');
  doc.text(lbl,x+2,y+3.5);
  doc.setTextColor(30,10,5); doc.setFontSize(7.5); doc.setFont('helvetica','bold');
  doc.text(String(val||''),x+2,y+7.5,{maxWidth:w-4});
}
function pdfSec(doc,title,y){
  doc.setDrawColor(212,144,42); doc.setLineWidth(0.35); doc.line(10,y,200,y);
  doc.setTextColor(212,144,42); doc.setFontSize(7); doc.setFont('helvetica','bold');
  doc.text(title,10,y-0.8); return y+4;
}
function pdfFoot(doc){
  doc.setDrawColor(212,144,42); doc.line(10,275,200,275);
  doc.setTextColor(180,150,100); doc.setFontSize(6.5);
  doc.text('Shri. Govindrao Sakseria High School, Pachora | Software Development by Tonape sir (SGS Highschool, Pachora)',105,280,{align:'center'});
}

function exportStudentPDF(){
  if(!requireMaster('s')) return;
  var d=collectStudent();
  var doc=pdfDoc(); pdfHdr(doc,'Student Information Sheet');
  var y=38;
  y=pdfSec(doc,'IDENTIFICATION',y);
  pdfF(doc,'Student ID',d.studentId,10,y,60); pdfF(doc,'Reg No',d.regNo,73,y,40);
  pdfF(doc,'Aadhar',d.aadhar,116,y,55); pdfF(doc,'Gender',d.gender,174,y,26); y+=12;
  pdfF(doc,'PEN',d.pen,10,y,60); pdfF(doc,'Class',d.iyatta,73,y,30);
  pdfF(doc,'Div',d.tukdi,106,y,25); pdfF(doc,'Roll No',d.rollNo,134,y,35);
  pdfF(doc,'Year',d.acYear,172,y,28); y+=14;
  y=pdfSec(doc,'NAME',y);
  pdfF(doc,'Full Name',d.firstName,10,y,190); y+=12;
  pdfF(doc,'Mother Name',d.motherName,10,y,65); pdfF(doc,'Religion',d.religion,78,y,40);
  pdfF(doc,'Caste',d.caste,121,y,40); pdfF(doc,'Sub-caste',d.subcaste,164,y,36); y+=14;
  y=pdfSec(doc,'BIRTH DETAILS',y);
  pdfF(doc,'DOB',fmtDate(d.dob),10,y,50); pdfF(doc,'Nationality',d.nationality,63,y,45);
  pdfF(doc,'Mother Tongue',d.motherTongue,111,y,45); y+=12;
  pdfF(doc,'DOB in Words',d.dobWords,10,y,190); y+=12;
  pdfF(doc,'Birth Place',d.birthVillage,10,y,190); y+=12;
  y=pdfSec(doc,'ADMISSION',y);
  pdfF(doc,'Adm Date',fmtDate(d.admissionDate),10,y,60); pdfF(doc,'Adm Class',d.admissionClass,73,y,45);
  pdfF(doc,'Prev School',d.prevSchool,121,y,89); y+=12;
  pdfF(doc,'Contact',d.contact,10,y,50); pdfF(doc,'Address',d.address,63,y,137);
  pdfFoot(doc);
  doc.save((d.firstName||'Student').replace(/\s+/g,'_')+'_Info.pdf');
}

function exportLCPDF() {
  if(!requireMaster('lc')) return;
  if(!canPrintOrDownloadLC_()) { alert('🔒 आधी परवानगी व \'Issue LC\' पूर्ण करा.'); return; }
  showLCCert();
  setTimeout(function(){
    var reg = ((document.getElementById('lc_stxt1')||{}).value||'').replace(/[^a-zA-Z0-9]/g,'');
    var d = new Date(); var dt = d.getFullYear()+('0'+(d.getMonth()+1)).slice(-2)+('0'+d.getDate()).slice(-2);
    exportCertAsPDF('LC_' + reg + '_' + dt + '.pdf');
  }, 600);
}
function exportBFPDF() {
  if(!canUsePage('bonafide')) { showStatus('bf','⚠️ या user ला Bonafide PDF अधिकार नाही.','err'); return; }
  showBFCert();
  setTimeout(function(){
    var reg = ((document.getElementById('bf_stxt1')||{}).value||'').replace(/[^a-zA-Z0-9]/g,'');
    var d = new Date(); var dt = d.getFullYear()+('0'+(d.getMonth()+1)).slice(-2)+('0'+d.getDate()).slice(-2);
    exportCertAsPDF('BF_' + reg + '_' + dt + '.pdf');
  }, 600);
}
function exportATPDF() {
  if(!canUsePage('attendance')) { showStatus('at','⚠️ या user ला Attendance PDF अधिकार नाही.','err'); return; }
  showATCert();
  setTimeout(function(){
    var reg = ((document.getElementById('at_stxt1')||{}).value||'').replace(/[^a-zA-Z0-9]/g,'');
    var d = new Date(); var dt = d.getFullYear()+('0'+(d.getMonth()+1)).slice(-2)+('0'+d.getDate()).slice(-2);
    exportCertAsPDF('AT_' + reg + '_' + dt + '.pdf');
  }, 600);
}



// ============================================================
// WORD (.docx) EXPORT — Template-based Mail Merge
// ============================================================

var wordTemplates = { lc: null, bf: null, at: null };

function loadTemplate(type, inputEl) {
  var file = inputEl.files[0];
  if (!file) return;
  var statusEl = document.getElementById('tpl_' + type + '_status');
  var reader = new FileReader();
  reader.onload = function(e) {
    wordTemplates[type] = e.target.result;
    statusEl.textContent = '✅ ' + file.name;
  };
  reader.onerror = function() {
    statusEl.textContent = '❌ Error reading file';
  };
  reader.readAsArrayBuffer(file);
}

function showPlaceholders() {
  document.getElementById('phModal').style.display = 'block';
}

function addCharFields(target, prefix, value, fromNo, toNo) {
  var chars = String(value || '').replace(/\s+/g, '').split('');
  for (var n = fromNo; n <= toNo; n++) {
    target[prefix + n] = chars[n - fromNo] || '';
  }
}

function withLCMailMergeAliases(data) {
  var d = Object.assign({}, data);
  var fromText = [data.leave_month_mr, data.leave_year].filter(Boolean).join(' ');
  d.Stxt1 = data.reg_no;
  d.Stxt2 = data.book_no;
  addCharFields(d, 'Stxt', data.aadhar, 22, 33);
  addCharFields(d, 'Stxt', data.pen, 34, 44);
  d.Stxt48 = data.full_name || data.first_name;
  d.Stxt49 = '';
  d.Stxt50 = '';
  d.Stxt51 = data.mother_name;
  d.Stxt52 = data.religion;
  d.Stxt53 = data.caste;
  d.Stxt54 = data.subcaste;
  d.Stxt55 = data.nationality;
  d.Stxt56 = data.mother_tongue;
  d.Stxt57 = data.dob;
  d.Stxt58 = data.dob_words;
  d.Stxt59 = data.birth_village;
  d.Stxt60 = data.birth_taluka;
  d.Stxt61 = data.birth_district;
  d.Stxt62 = data.birth_state;
  d.Stxt63 = data.country;
  d.Stxt64 = data.prev_school;
  d.Stxt65 = data.adm_date;
  d.Stxt66 = data.adm_class;
  d.Stxt71 = data.leave_date;
  d.Stxt72 = data.reason;
  d.Stxt75 = data.progress;
  d.Stxt76 = data.conduct;
  d.Stxt77 = data.leave_class;
  d.Stxt78 = fromText;
  d.Stxt79 = data.lc_no;
  d.Stxt80 = data.lc_type;
  d.Stxt83 = data.leave_class_words;
  d.Stxt84 = fromText;
  return d;
}

function templateTextFromZip(zip) {
  var text = '';
  Object.keys(zip.files || {}).forEach(function(name) {
    if (/^word\/.*\.xml$/.test(name)) {
      try { text += zip.file(name).asText(); } catch(e) {}
    }
  });
  return text;
}

function fillAndDownload(type, data, filename) {
  var tpl = wordTemplates[type];
  if (!tpl) {
    alert('⚠️ आधी वरती "' + (type==='lc'?'LC':type==='bf'?'Bonafide':'Attendance') + '" template upload करा!');
    return;
  }
  try {
    var zip = new PizZip(tpl);
    var templateText = templateTextFromZip(zip);
    var usesHashMerge = /#(?:Stxt\d+|[A-Za-z_][A-Za-z0-9_]*)#/.test(templateText);
    var renderData = (type === 'lc' && usesHashMerge) ? withLCMailMergeAliases(data) : data;
    var doc = new window.docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      delimiters: usesHashMerge ? { start: '#', end: '#' } : { start: '{', end: '}' }
    });
    doc.render(renderData);
    var out = doc.getZip().generate({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
    saveAs(out, filename);
  } catch(e) {
    var msg = e.message || String(e);
    if (e.properties && e.properties.errors) {
      msg += '\nUnmatched tags: ' + e.properties.errors.map(function(x){ return x.id; }).join(', ');
    }
    alert('❌ Word export error:\n' + msg + '\n\nTemplate मधील placeholders तपासा.');
  }
}

function marathiMonthName(monthNo) {
  var n = parseInt(monthNo, 10);
  if (!n) return '';
  try {
    return new Intl.DateTimeFormat('mr-IN', {month:'long'}).format(new Date(2000, n - 1, 1));
  } catch(e) {
    return String(monthNo || '');
  }
}

function buildLCWordData() {
  function g(id){ var e=document.getElementById(id); return e?e.value.trim():''; }
  var leaveDateRaw = g('lc_stxt82') || g('lc_stxt65');
  var leaveYear='', leaveMonth='', leaveMonthMr='';
  if (leaveDateRaw) {
    var lp = leaveDateRaw.split('-');
    leaveYear = lp[0]||''; leaveMonth = lp[1]||'';
  }
  leaveMonthMr = marathiMonthName(leaveMonth);
  var gender = g('lc_stxt___gender')||g('lc_stxt15')||'Male';
  var fn=g('lc_stxt11');

  return {
    lc_no:         g('lc_stxt72'),
    lc_date:       fmtDate(g('lc_stxt71')),
    reg_no:        g('lc_stxt1'),
    student_id:    g('lc_stxt1'),
    full_name:     fn,
    first_name:    fn,
    father_name:   '',
    surname:       '',
    mother_name:   g('lc_stxt___mother'),
    gender_title:  gender==='Female'?'\u0915\u0941\u092e\u093e\u0930\u0940':'\u0915\u0941\u092e\u093e\u0930',
    aadhar:        g('lc_stxt___aadhar'),
    pen:           g('lc_stxt___pen'),
    book_no:       g('lc_stxt___bookNo'),
    dob:           fmtDate(g('lc_stxt19')),
    dob_words:     g('lc_stxt20'),
    religion:      g('lc_stxt16'),
    caste:         g('lc_stxt17'),
    subcaste:      g('lc_stxt___subcaste'),
    nationality:   g('lc_stxt21')||'\u092d\u093e\u0930\u0924\u0940\u092f',
    mother_tongue: g('lc_stxt22')||'\u092e\u0930\u093e\u0920\u0940',
    birth_village: g('lc_stxt___village'),
    birth_taluka:  '',
    birth_district:'',
    birth_state:   '',
    country:       '',
    prev_school:   g('lc_stxt___prevSchool'),
    adm_date:      fmtDate(g('lc_stxt57')),
    adm_class:     classToMr(g('lc_stxt58')),
    class_start_date: lcClassStartMr(),   // V19.58: फक्त महिना व वर्ष (दिवस माहीत नसतो)
    leave_date:    fmtDate(g('lc_stxt65')),
    leave_class:   classToMr(g('lc_stxt66')),
    leave_class_words: classWords(g('lc_stxt66')),
    leave_month_mr:leaveMonthMr,
    leave_year:    leaveYear,
    class_start_month_mr: leaveMonthMr,
    class_start_year: leaveYear,
    progress:      g('lc_stxt74')||'\u091a\u093e\u0902\u0917\u0932\u0940',
    conduct:       g('lc_stxt73')||'\u091a\u093e\u0902\u0917\u0932\u093e',
    reason:        g('lc_stxt64'),
    lc_type:       (g('lc_stxt78')&&parseInt(g('lc_stxt78'))>1)?'\u0926\u0941\u092f\u094d\u092f\u092e\u092a\u094d\u0930\u0924':'\u092e\u0941\u0933\u092a\u094d\u0930\u0924',
    medium:        g('lc_stxt59')||'\u092e\u0930\u093e\u0920\u0940',
    next_school:   g('lc_stxt77'),
    fee_status:    g('lc_stxt79'),
    stxt60:        g('lc_stxt60'),
    stxt61:        g('lc_stxt61'),
    stxt62:        g('lc_stxt62'),
    stxt63:        g('lc_stxt63'),
    stxt67:        g('lc_stxt67'),
    stxt68:        g('lc_stxt68'),
    stxt69:        g('lc_stxt69'),
    stxt70:        g('lc_stxt70'),
    nationality_type: g('lc_stxt80'),
    today:         todayDate()
  };
}

function lcWordFilename(data) {
  function clean(s){ return String(s||'').replace(/[\\/:*?"<>|]+/g,'').replace(/\s+/g,'_'); }
  return 'LC_' + clean(data.reg_no||'Student') + '_' + (new Date()).toISOString().slice(0,10).replace(/-/g,'') + '.docx';
}

function exportLCWordFromCertificate(filename) {
  if (!window.htmlDocx || !window.htmlDocx.asBlob) {
    alert('DOCX export library not loaded. Please check internet/reload, or upload LC1_template_for_app.docx and try again.');
    return;
  }
  showLCCert();
  setTimeout(function(){
    var certPage = document.querySelector('#certContent .cert-page');
    if (!certPage) {
      alert('LC certificate preview not found. Please click LC certificate preview once and try again.');
      return;
    }
    var css = Array.prototype.map.call(document.querySelectorAll('style'), function(s){ return s.textContent || ''; }).join('\n');
    var html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><style>' +
      '@page{size:A4;margin:0} body{margin:0;background:#fff;} ' + css +
      '</style></head><body>' + certPage.outerHTML + '</body></html>';
    var blob = window.htmlDocx.asBlob(html, {
      orientation: 'portrait',
      margins: {top: 0, right: 0, bottom: 0, left: 0}
    });
    saveAs(blob, filename);
  }, 400);
}

function exportLCWord() {
  if(!requireMaster('lc')) return;
  if(!canPrintOrDownloadLC_()) { alert('🔒 आधी परवानगी व \'Issue LC\' पूर्ण करा.'); return; }
  var data = buildLCWordData();
  var fname = lcWordFilename(data);
  if (wordTemplates.lc) {
    fillAndDownload('lc', data, fname);
    return;
  }
  exportLCWordFromCertificate(fname);
}

function exportBFWord() {
  if(!requireMaster('bf')) return;
  function g(id){ var e=document.getElementById(id); return e?e.value.trim():''; }
  var gender = g('bf_stxt___gender')||'Male';
  var fn=g('bf_stxt11');
  var religion=g('bf_stxt16'), caste=g('bf_stxt17');
  var birthPlace=g('bf_stxt___birthVillage');
  var birthFull=birthPlace;

  var data = {
    cert_no:       g('bf_stxt___certNo')||'',
    reg_no:        g('bf_stxt1'),
    full_name:     fn,
    first_name:    fn,
    father_name:   '',
    surname:       '',
    gender_title:  gender==='Female'?'कुमारी':'कुमार',
    gender_he:     gender==='Female'?'ती':'तो',
    gender_his:    gender==='Female'?'तिची':'त्याची',
    dob:           fmtDate(g('bf_stxt19')),
    dob_words:     g('bf_stxt20'),
    religion:      religion,
    caste:         caste,
    caste_full:    religion+(religion&&caste?' ':'')+caste,
    nationality:   g('bf_stxt21')||'भारतीय',
    iyatta:        classToMr(g('bf_stxt7')),
    tukdi:         g('bf_stxt8'),
    ac_year:       g('bf_stxt2'),
    adm_date:      fmtDate(g('bf_stxt4')),
    adm_class:     classToMr(g('bf_stxt5')),
    birth_village: birthPlace,
    birth_taluka:  '',
    birth_district:'',
    birth_full:    birthFull,
    purpose:       g('bf_stxt3'),
    remarks:       g('bf_stxt6'),
    today:         todayDate()
  };
  var fname = 'BF_' + (g('bf_stxt1')||'').replace(/[^a-zA-Z0-9]/g,'') + '_' + todayDate().replace(/-/g,'') + '.docx';
  fillAndDownload('bf', data, fname);
}

function exportATWord() {
  if(!requireMaster('at')) return;
  function g(id){ var e=document.getElementById(id); return e?e.value.trim():''; }
  var gender = g('at_stxt15')||'Male';
  var fn=g('at_stxt11');
  var pct = document.getElementById('at_pct')?document.getElementById('at_pct').value:'';

  var data = {
    cert_no:         g('at_stxt___certNo')||'',
    reg_no:          g('at_stxt1'),
    full_name:       fn,
    first_name:      fn,
    father_name:     '',
    surname:         '',
    gender_title:    gender==='Female'?'कुमारी':'कुमार',
    gender_he:       gender==='Female'?'ती':'तो',
    gender_his:      gender==='Female'?'तिची':'त्याची',
    iyatta:          classToMr(g('at_stxt7')),
    tukdi:           g('at_stxt8'),
    ac_year:         g('at_stxt2'),
    total_days:      g('at_stxt16'),
    present_days:    g('at_stxt17'),
    attendance_pct:  pct,
    from_date:       fmtDate(g('at_stxt5')),
    to_date:         fmtDate(g('at_stxt6')),
    purpose:         g('at_stxt3'),
    remarks:         g('at_stxt14'),
    today:           todayDate()
  };
  var fname = 'AT_' + (g('at_stxt1')||'').replace(/[^a-zA-Z0-9]/g,'') + '_' + todayDate().replace(/-/g,'') + '.docx';
  fillAndDownload('at', data, fname);
}

// ===== SEARCH STUDENTS / विद्यार्थी शोधा =====

function loadAllStudentsForSearch() {
  var warn = document.getElementById('srch_cache_warn');
  var stat = document.getElementById('srch_status');
  if (warn) warn.style.display = 'none';
  if (stat) stat.textContent = '⏳ विद्यार्थी Load होत आहेत...';
  var url = getUrl();
  if (!url) {
    if (stat) stat.textContent = '⚠️ URL Set नाही. Master User ने URL Set करावे.';
    return;
  }
  var cb = 'srchCb_' + Date.now();
  window[cb] = function(r) {
    delete window[cb];
    var s = document.createElement('script');
    s.parentNode && s.parentNode.removeChild(s);
    if (r && r.status === 'ok' && r.data) {
      studentCache.data = r.data;
      studentCache.loaded = true;
      studentCache.loadedAt = new Date();
      buildCacheIndex();
      saveCacheToStorage();
      try { saveStudentSyncMeta(r.rosterVer || 0, r.serverTimeMs || Date.now()); } catch (eM) {}
      if (stat) stat.textContent = '✅ ' + r.data.length + ' विद्यार्थी Load झाले. आता शोधा.';
      runSearch();
    } else {
      if (stat) stat.textContent = '❌ Load Failed: ' + (r && r.message ? r.message : 'Unknown error');
    }
  };
  var s = document.createElement('script');
  s.src = url + '?action=getAll&callback=' + cb + tokenQS() + '&t=' + Date.now();
  s.onerror = function() {
    if (stat) stat.textContent = '❌ Network Error. URL तपासा.';
    delete window[cb];
  };
  document.head.appendChild(s);
}

function clearSearch() {
  ['srch_name','srch_father','srch_surname','srch_dob','srch_aadhar'].forEach(function(id) {
    var el = document.getElementById(id); if (el) el.value = '';
  });
  ['srch_class','srch_tukdi'].forEach(function(id) {
    var el = document.getElementById(id); if (el) el.value = '';
  });
  document.getElementById('srch_status').textContent = '';
  document.getElementById('srch_table').style.display = 'none';
  document.getElementById('srch_nodata').style.display = 'none';
  document.getElementById('srch_tbody').innerHTML = '';
}

function g$(id) {
  var el = document.getElementById(id);
  return el ? el.value.trim() : '';
}

function fmtDobDisplay(dob) {
  if (!dob) return '—';
  var parts = dob.split('-');
  if (parts.length === 3) return parts[2] + '-' + parts[1] + '-' + parts[0];
  return dob;
}

function runSearch() {
  var warn = document.getElementById('srch_cache_warn');
  var stat = document.getElementById('srch_status');
  var tbody = document.getElementById('srch_tbody');
  var table = document.getElementById('srch_table');
  var nodata = document.getElementById('srch_nodata');

  if (!studentCache.loaded || studentCache.data.length === 0) {
    // try loading from localStorage cache
    if (!loadCacheFromStorage()) {
      warn.style.display = 'block';
      stat.textContent = '';
      table.style.display = 'none';
      nodata.style.display = 'none';
      return;
    }
  }
  warn.style.display = 'none';

  var qName    = g$('srch_name').toLowerCase();
  var qFather  = g$('srch_father').toLowerCase();
  var qSurname = g$('srch_surname').toLowerCase();
  var qDob     = g$('srch_dob');
  var qClass   = g$('srch_class').toLowerCase();
  var qTukdi   = g$('srch_tukdi').toLowerCase();
  var qAadhar  = g$('srch_aadhar');

  // nothing filled → show all or prompt
  var anyFilled = qName || qFather || qSurname || qDob || qClass || qTukdi || qAadhar;
  if (!anyFilled) {
    stat.textContent = '🔎 ' + studentCache.data.length + ' विद्यार्थी Loaded — शोधण्यासाठी वरील fields भरा.';
    table.style.display = 'none';
    nodata.style.display = 'none';
    tbody.innerHTML = '';
    return;
  }

  var results = studentCache.data.filter(function(d) {
    var fullName = (d.firstName || '').toLowerCase();

    // Name partial match within full name
    if (qName    && fullName.indexOf(qName) === -1) return false;
    if (qFather  && fullName.indexOf(qFather) === -1) return false;
    if (qSurname && fullName.indexOf(qSurname) === -1) return false;

    // DOB exact match
    if (qDob && (d.dob || '') !== qDob) return false;

    // Class exact match (case-insensitive)
    if (qClass && (d.iyatta || '').toString().toLowerCase() !== qClass) return false;

    // Tukdi exact match (case-insensitive)
    if (qTukdi && (d.tukdi || '').toLowerCase() !== qTukdi) return false;

    // Aadhar contains match
    if (qAadhar && (d.aadhar || '').indexOf(qAadhar) === -1) return false;

    return true;
  });

  stat.textContent = '✅ ' + results.length + ' विद्यार्थी सापडले' + (results.length === studentCache.data.length ? ' (सर्व)' : '');

  if (results.length === 0) {
    table.style.display = 'none';
    nodata.style.display = 'block';
    tbody.innerHTML = '';
    return;
  }

  nodata.style.display = 'none';
  table.style.display = 'table';

  var canSeeStudent = canUsePage('student');
  var canIssueBF    = canUsePage('bonafide');
  var canIssueAT    = canUsePage('attendance');

  window._srchResultsIndex = {};
  tbody.innerHTML = results.map(function(d, i) {
    window._srchResultsIndex[JSON.stringify(d.regNo||d.studentId)] = d;
    var rowBg = i % 2 === 0 ? '#f5f8ff' : '#eef3ff';
    var actionBtns = '';
    var key = JSON.stringify(d.regNo||d.studentId);
    if (canSeeStudent) {
      actionBtns += '<button onclick="srchLoadStudent(' + key + ')" '
        + 'style="background:#1a3a6a;color:#fff;border:none;border-radius:4px;padding:4px 9px;cursor:pointer;font-size:12px;margin:2px" title="विद्यार्थी माहिती — auto load">👤 माहिती</button>';
    }
    if (canUsePage('profile')) {
      actionBtns += '<button onclick="srchGoToProfile(' + key + ')" '
        + 'style="background:#6a2a8a;color:#fff;border:none;border-radius:4px;padding:4px 9px;cursor:pointer;font-size:12px;margin:2px" title="संपूर्ण Profile फोटोसह पहा">🪪 Profile</button>';
    }
    if (canUsePage('lc')) {
      actionBtns += '<button onclick="srchGoToLC(' + key + ')" '
        + 'style="background:#2a5a8a;color:#fff;border:none;border-radius:4px;padding:4px 9px;cursor:pointer;font-size:12px;margin:2px" title="LC Issue करा — auto load">📋 LC</button>';
    }
    if (canIssueBF) {
      actionBtns += '<button onclick="srchGoToBF(' + key + ')" '
        + 'style="background:#4a7a1a;color:#fff;border:none;border-radius:4px;padding:4px 9px;cursor:pointer;font-size:12px;margin:2px" title="Bonafide Issue करा — auto load">📄 BF</button>';
    }
    if (canIssueAT) {
      actionBtns += '<button onclick="srchGoToAT(' + key + ')" '
        + 'style="background:#7a4a1a;color:#fff;border:none;border-radius:4px;padding:4px 9px;cursor:pointer;font-size:12px;margin:2px" title="Attendance Certificate Issue करा — auto load">✅ AT</button>';
    }
    var photoUrl = d.photoUrl || '';
    var photoCell = photoUrl
      ? '<div class="srch-thumb-wrap"><img class="srch-thumb" src="' + escAttr(photoUrl) + '" alt="photo">'
        + '<div class="srch-preview-card"><img src="' + escAttr(photoUrl) + '" alt="photo">'
        + '<div class="spc-name">' + (d.firstName||'—') + '</div>'
        + '<div class="spc-meta">' + (d.iyatta||'—') + ' | ' + (d.tukdi||'—') + ' | ' + (d.regNo||'—') + '</div></div></div>'
      : '<div style="width:34px;height:40px;background:#eef3ff;border-radius:3px;border:1px solid #c5d4e8;display:flex;align-items:center;justify-content:center;font-size:16px">👤</div>';
    return '<tr style="background:' + rowBg + ';border-bottom:1.5px solid #c5d4e8">'
      + '<td class="master-only" style="padding:7px 10px"><input type="checkbox" class="srch-row-check" value=\'' + JSON.stringify(d.regNo||d.studentId).replace(/'/g,"&#39;") + '\' onchange="updateBatchSelCount()"></td>'
      + '<td style="padding:7px 10px">' + photoCell + '</td>'
      + '<td style="padding:7px 10px;font-weight:800;color:#0a0a6a;font-size:14px">' + (d.regNo||'—') + '</td>'
      + '<td style="padding:7px 10px;font-weight:600;color:#1a1a2a">' + (d.studentId||'—') + '</td>'
      + '<td style="padding:7px 10px;font-weight:700;color:#0d0d0d;font-size:13.5px">' + (d.firstName||'—') + '</td>'
      + '<td style="padding:7px 10px;text-align:center;font-weight:700;color:#1a1a2a">' + (d.iyatta||'—') + '</td>'
      + '<td style="padding:7px 10px;text-align:center;font-weight:700;color:#1a1a2a">' + (d.tukdi||'—') + '</td>'
      + '<td style="padding:7px 10px;white-space:nowrap;font-weight:600;color:#1a1a2a">' + fmtDobDisplay(d.dob) + '</td>'
      + '<td style="padding:7px 10px;font-weight:600;color:#1a1a2a">' + (d.aadhar||'—') + '</td>'
      + '<td style="padding:7px 6px;white-space:nowrap">' + actionBtns + '</td>'
      + '</tr>';
  }).join('');
}

function srchLoadStudent(key) {
  addRecentSearch(window._srchResultsIndex && window._srchResultsIndex[JSON.stringify(key)]);
  // Student page वर जा → regNo टाका → auto search
  showPage('student', document.querySelector('.navbtn[data-page="student"]'));
  setTimeout(function() {
    var box = document.getElementById('s_regNo');
    if (box) { box.value = key; }
    searchStudent('s');
  }, 300);
}

function srchGoToProfile(key) {
  addRecentSearch(window._srchResultsIndex && window._srchResultsIndex[JSON.stringify(key)]);
  showPage('profile', document.querySelector('.navbtn[data-page="profile"]'));
  setTimeout(function() {
    var box = document.getElementById('prof_key');
    if (box) { box.value = key; }
    loadStudentProfile(key);
  }, 200);
}

function srchGoToBF(key) {
  addRecentSearch(window._srchResultsIndex && window._srchResultsIndex[JSON.stringify(key)]);
  // BF page वर जा → regNo टाका → auto search → सर्व माहिती भरते
  showPage('bonafide', document.querySelector('.navbtn[data-page="bonafide"]'));
  setTimeout(function() {
    var box = document.getElementById('bf_regNo');
    if (box) { box.value = key; }
    searchStudent('bf');
  }, 300);
}

function srchGoToAT(key) {
  addRecentSearch(window._srchResultsIndex && window._srchResultsIndex[JSON.stringify(key)]);
  // AT page वर जा → regNo टाका → auto search → सर्व माहिती भरते
  showPage('attendance', document.querySelector('.navbtn[data-page="attendance"]'));
  setTimeout(function() {
    var box = document.getElementById('at_regNo');
    if (box) { box.value = key; }
    searchStudent('at');
  }, 300);
}

function srchGoToLC(key) {
  addRecentSearch(window._srchResultsIndex && window._srchResultsIndex[JSON.stringify(key)]);
  // LC page वर जा → regNo टाका → auto search → सर्व माहिती भरते
  showPage('lc', document.querySelector('.navbtn[data-page="lc"]'));
  setTimeout(function() {
    var box = document.getElementById('lc_regNo');
    if (box) { box.value = key; }
    searchStudent('lc');
  }, 300);
}

// ===== BATCH SELECTION & BATCH PRINT (V19.9) =====
function toggleSelectAllSearch(cb) {
  document.querySelectorAll('.srch-row-check').forEach(function(el){ el.checked = cb.checked; });
  updateBatchSelCount();
}
function updateBatchSelCount() {
  var n = document.querySelectorAll('.srch-row-check:checked').length;
  var bar = document.getElementById('batchPrintBar');
  var cnt = document.getElementById('batchSelCount');
  if (cnt) cnt.textContent = n + ' विद्यार्थी निवडले';
  if (bar) bar.style.display = n > 0 ? 'block' : 'none';
}
function classToMrSafe(c) {
  try { return classToMr(c); } catch(e) { return c || ''; }
}
function buildBatchCertHTML(d, type) {
  var gender = d.gender || '';
  var title = (gender === 'Female') ? 'कुमारी' : 'कुमार';
  var tya = (gender === 'Female') ? 'तिची' : 'त्याची';
  var ti = (gender === 'Female') ? 'ती' : 'तो';
  var iyatta = classToMrSafe(d.iyatta);
  var tukdi = d.tukdi || '';
  var dob = d.dob ? fmtDobDisplay(d.dob) : '';
  var regNo = d.regNo || '';
  if (type === 'AT') {
    return `<div class="cert-page a4-noborder cert-compact" style="page-break-after:always">
      <div class="cert-draft-watermark"><span>DRAFT</span></div>
      <div class="cert-outer-border">
        <div style="text-align:center;font-family:'Noto Sans Devanagari',sans-serif;font-size:7.5pt;color:#555;margin-bottom:1mm">पाचोरा तालुका सहकारी शिक्षण संस्था संचलित,</div>
        <div style="text-align:center;font-family:'Noto Serif Devanagari',serif;font-size:16pt;font-weight:900;color:#111;line-height:1.2">श्री.गोविंदराम सेक्सरिया हायस्कूल, पाचोरा</div>
        <hr class="cert-divider" style="margin:2mm 0">
        <div style="font-size:8.5pt;font-family:'Noto Sans Devanagari',sans-serif;margin:1.5mm 0 2mm">रजि. क्र. <b>${regNo}</b></div>
        <div style="text-align:center;margin:3mm 0"><div style="font-family:'Noto Serif Devanagari',serif;font-size:12pt;font-weight:700;color:#111">उपस्थिती दाखला</div></div>
        <p style="font-family:'Kokila','Noto Serif Devanagari',serif;font-size:11pt;line-height:1.9;text-align:justify;margin-bottom:3mm;color:#111;text-indent:1cm">
          ${title} <b>${d.firstName||''}</b> ${ti} विद्यार्थी इयत्ता - <b>${iyatta}</b> तुकडी - <b>${tukdi||'_'}</b> मध्ये शिकत आहे. जन्म तारीख: <b>${dob||'___'}</b>.
          (⚠️ Batch-generated draft — अधिकृत serial साठी Attendance page वरून वैयक्तिक Save & Issue करा.)
        </p>
        <div class="cert-footer-line" style="margin-top:5mm"><div><b>स्थळ – पाचोरा</b></div>
        <div style="text-align:center"><div style="width:55mm;border-top:1px solid #000;padding-top:1mm;font-size:7.5pt">मुख्याध्यापक/प्राचार्य</div></div></div>
      </div></div>`;
  }
  return `<div class="cert-page a4-noborder cert-compact" style="page-break-after:always">
    <div class="cert-draft-watermark"><span>DRAFT</span></div>
    <div class="cert-outer-border">
      <div style="text-align:center;font-family:'Noto Sans Devanagari',sans-serif;font-size:7.5pt;color:#555;margin-bottom:1mm">पाचोरा तालुका सहकारी शिक्षण संस्था संचलित,</div>
      <div style="text-align:center;font-family:'Noto Serif Devanagari',serif;font-size:16pt;font-weight:900;color:#111;line-height:1.2">श्री.गोविंदराम सेक्सरिया हायस्कूल, पाचोरा</div>
      <hr class="cert-divider" style="margin:2mm 0">
      <div style="font-size:8.5pt;font-family:'Noto Sans Devanagari',sans-serif;margin:1.5mm 0 2mm">रजि. क्र. <b>${regNo}</b></div>
      <div style="text-align:center;margin:3mm 0"><div style="font-family:'Noto Serif Devanagari',serif;font-size:12pt;font-weight:700;color:#111">दाखला (बोनाफाईड सर्टिफिकेट)</div></div>
      <p style="font-family:'Kokila','Noto Serif Devanagari',serif;font-size:11pt;line-height:1.9;text-align:justify;margin-bottom:3mm;color:#111;text-indent:1cm">
        ${title} <b>${d.firstName||''}</b> यांना दाखला देण्यात येतो की, सदर विद्यार्थी ${ti} आमच्या विद्यालयात इयत्ता- <b>${iyatta}</b> तुकडी – <b>${tukdi||'_'}</b> मध्ये शिकत आहे. जन्म तारीख: <b>${dob||'___'}</b>.
        (⚠️ Batch-generated draft — अधिकृत serial साठी Bonafide page वरून वैयक्तिक Save & Issue करा.)
      </p>
      <div class="cert-footer-line" style="margin-top:5mm"><div><b>स्थळ – पाचोरा</b></div>
      <div style="text-align:center"><div style="width:55mm;border-top:1px solid #000;padding-top:1mm;font-size:7.5pt">मुख्याध्यापक/प्राचार्य</div></div></div>
    </div></div>`;
}
function batchPrintCerts(type) {
  if (!canEdit()) { alert('⚠️ Batch Print अधिकार फक्त Master User ला आहे.'); return; }
  var checked = document.querySelectorAll('.srch-row-check:checked');
  if (!checked.length) { alert('⚠️ आधी किमान एक विद्यार्थी निवडा.'); return; }
  var htmlParts = [];
  checked.forEach(function(cb) {
    var key = JSON.parse(cb.value);
    var d = window._srchResultsIndex && window._srchResultsIndex[JSON.stringify(key)];
    if (d) htmlParts.push(buildBatchCertHTML(d, type));
  });
  openCert(type === 'AT' ? '✅ Batch Attendance Certificates' : '📄 Batch Bonafide Certificates', htmlParts.join(''), 'a4', type === 'AT' ? 'AT' : 'BF');
}

// ===== RECENTLY SEARCHED (V19.8) =====
var RECENT_SEARCH_KEY = 'sgs_recent_searches_v1';
function addRecentSearch(d) {
  if (!d) return;
  try {
    var list = JSON.parse(localStorage.getItem(RECENT_SEARCH_KEY) || '[]');
    var key = d.regNo || d.studentId;
    list = list.filter(function(x){ return (x.regNo||x.studentId) !== key; });
    list.unshift({ regNo:d.regNo, studentId:d.studentId, firstName:d.firstName, iyatta:d.iyatta, tukdi:d.tukdi });
    list = list.slice(0, 5);
    localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(list));
  } catch(e) {}
}
function renderRecentSearches() {
  var wrap = document.getElementById('recentSearchWrap');
  var box = document.getElementById('recentSearchChips');
  if (!wrap || !box) return;
  var list = [];
  try { list = JSON.parse(localStorage.getItem(RECENT_SEARCH_KEY) || '[]'); } catch(e) {}
  if (!list.length) { wrap.style.display = 'none'; return; }
  wrap.style.display = 'block';
  box.innerHTML = list.map(function(d) {
    var key = JSON.stringify(d.regNo || d.studentId);
    return '<span class="rs-chip" onclick=\'srchLoadStudent(' + key.replace(/'/g,"\\'") + ')\'>👤 '
      + (d.firstName||'—') + ' (' + (d.iyatta||'—') + (d.tukdi?'-'+d.tukdi:'') + ')</span>';
  }).join('');
}

// ===== DASHBOARD LIVE STATS & MONTHLY CERTIFICATES DRILL-DOWN =====
function classifyGenderClient_(g) {
  var s = String(g == null ? '' : g).trim().toLowerCase();
  if (!s) return '';
  if (s === 'female' || s === 'f' || s === 'girl' || s === 'girls' ||
      s.indexOf('मुलगी') !== -1 || s.indexOf('मुली') !== -1 ||
      s.indexOf('स्त्री') !== -1 || s.indexOf('कुमारी') !== -1 || s.indexOf('महिला') !== -1) {
    return 'Female';
  }
  if (s === 'male' || s === 'm' || s === 'boy' || s === 'boys' ||
      s.indexOf('मुलगा') !== -1 || s.indexOf('मुले') !== -1 ||
      s.indexOf('पुरुष') !== -1 || s.indexOf('कुमार') !== -1) {
    return 'Male';
  }
  return '';
}

function countGenderFromMap_(genderMap) {
  var boys = 0, girls = 0;
  Object.keys(genderMap || {}).forEach(function(k) {
    var v = Number(genderMap[k]) || 0;
    var kind = classifyGenderClient_(k);
    if (kind === 'Male') boys += v;
    else if (kind === 'Female') girls += v;
  });
  return { boys: boys, girls: girls };
}

function parseFlexIsoDate_(raw) {
  var s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  var isoM = /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/.exec(s);
  if (isoM) {
    var iy = parseInt(isoM[1], 10), im = parseInt(isoM[2], 10), id = parseInt(isoM[3], 10);
    if (im >= 1 && im <= 12 && id >= 1 && id <= 31) {
      return iy + '-' + ('0' + im).slice(-2) + '-' + ('0' + id).slice(-2);
    }
  }
  var dmyM = /^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/.exec(s);
  if (dmyM) {
    var p1 = parseInt(dmyM[1], 10), p2 = parseInt(dmyM[2], 10), yr = parseInt(dmyM[3], 10);
    var day = p1, mon = p2;
    if (p2 > 12 && p1 <= 12) { day = p2; mon = p1; }
    if (mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
      return yr + '-' + ('0' + mon).slice(-2) + '-' + ('0' + day).slice(-2);
    }
  }
  var dt = new Date(s);
  if (!isNaN(dt.getTime())) {
    return dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2) + '-' + ('0' + dt.getDate()).slice(-2);
  }
  return '';
}

function formatDisplayDateFromIso_(iso, rawFallback) {
  if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    var p = iso.split('-');
    return p[2] + '-' + p[1] + '-' + p[0];
  }
  return String(rawFallback || '—');
}

function currentYearMonth_() {
  var d = new Date();
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
}

function currentMonthLabelMr_() {
  var months = ['जानेवारी','फेब्रुवारी','मार्च','एप्रिल','मे','जून','जुलै','ऑगस्ट','सप्टेंबर','ऑक्टोबर','नोव्हेंबर','डिसेंबर'];
  var d = new Date();
  return (months[d.getMonth()] || '') + ' ' + d.getFullYear();
}

window._monthlyCertsState = window._monthlyCertsState || {
  loading: false,
  loadedAt: 0,
  monthKey: '',
  items: [],
  counts: { LC: 0, BF: 0, AT: 0, all: 0 },
  filter: 'ALL',
  error: ''
};

function enrichCertItem_(item) {
  var regNo = String(item.regNo || '').trim();
  var firstName = String(item.firstName || '').trim();
  var iyatta = String(item.iyatta || '').trim();
  var tukdi = String(item.tukdi || '').trim();
  var cached = regNo ? searchInCache(regNo) : null;
  if (cached) {
    if (!firstName) firstName = String(cached.firstName || '').trim();
    if (!iyatta) iyatta = String(cached.iyatta || '').trim();
    if (!tukdi) tukdi = String(cached.tukdi || '').trim();
  }
  var isoDate = parseFlexIsoDate_(item.date);
  return {
    type: String(item.type || '').trim().toUpperCase(),
    serial: String(item.serial == null ? '' : item.serial).trim(),
    date: String(item.date || '').trim(),
    isoDate: isoDate,
    displayDate: formatDisplayDateFromIso_(isoDate, item.date),
    regNo: regNo,
    firstName: firstName || '—',
    iyatta: iyatta,
    tukdi: tukdi,
    detail: String(item.detail || '').trim()
  };
}

function applyMonthlyCertsData_(rawList) {
  var ym = currentYearMonth_();
  var filtered = [];
  var lc = 0, bf = 0, at = 0;
  (rawList || []).forEach(function(raw) {
    var item = enrichCertItem_(raw);
    if (!item.isoDate || item.isoDate.slice(0, 7) !== ym) return;
    filtered.push(item);
    if (item.type === 'LC') lc++;
    else if (item.type === 'BF') bf++;
    else if (item.type === 'AT') at++;
  });
  filtered.sort(function(a, b) {
    if (a.isoDate !== b.isoDate) return a.isoDate < b.isoDate ? 1 : -1;
    var sa = parseInt(a.serial, 10), sb = parseInt(b.serial, 10);
    if (!isNaN(sa) && !isNaN(sb) && sa !== sb) return sb - sa;
    return a.serial < b.serial ? 1 : -1;
  });
  var st = window._monthlyCertsState;
  st.monthKey = ym;
  st.items = filtered;
  st.counts = { LC: lc, BF: bf, AT: at, all: lc + bf + at };
  st.loadedAt = Date.now();
  st.error = '';
  updateDashboardMonthCountsDOM_(st.counts.LC, st.counts.BF, st.counts.all);
}

function updateDashboardMonthCountsDOM_(monthLC, monthBF, monthTotal) {
  var lcEl = document.getElementById('stat_monthLC');
  var bfEl = document.getElementById('stat_monthBF');
  var totEl = document.getElementById('stat_monthCerts');
  if (lcEl && monthLC !== undefined && monthLC !== null) lcEl.textContent = monthLC;
  if (bfEl && monthBF !== undefined && monthBF !== null) bfEl.textContent = monthBF;
  if (totEl && monthTotal !== undefined && monthTotal !== null) totEl.textContent = monthTotal;
}

function fetchMonthlyCertsData(forceRefresh, onDone) {
  var st = window._monthlyCertsState;
  var cb = (typeof onDone === 'function') ? onDone : function() {};
  var ym = currentYearMonth_();
  if (!forceRefresh && st.loadedAt && st.monthKey === ym && (Date.now() - st.loadedAt) < 120000) {
    cb(true, st);
    return;
  }
  var url = getUrl();
  if (!url) {
    st.error = '⚠️ आधी Google Sheets URL Set करा.';
    cb(false, st);
    return;
  }
  if (st.loading) {
    window._monthlyCertWaiters = window._monthlyCertWaiters || [];
    window._monthlyCertWaiters.push(cb);
    return;
  }
  st.loading = true;
  st.error = '';
  var fn = 'mcCb_' + Date.now();
  window[fn] = function(r) {
    delete window[fn];
    st.loading = false;
    var ok = !!(r && r.status === 'ok');
    if (ok) {
      applyMonthlyCertsData_(r.data || []);
    } else {
      st.error = '❌ ' + ((r && r.message) ? r.message : 'मासिक प्रमाणपत्र माहिती Load करता आली नाही.');
    }
    cb(ok, st);
    var waiters = window._monthlyCertWaiters || [];
    window._monthlyCertWaiters = [];
    waiters.forEach(function(w) { try { w(ok, st); } catch (e) {} });
  };
  var s = document.createElement('script');
  s.src = url + '?action=getAllCertificates&callback=' + fn + tokenQS() + (forceRefresh ? '&nocache=1' : '') + '&t=' + Date.now();
  s.onerror = function() {
    delete window[fn];
    st.loading = false;
    st.error = '❌ Network Error.';
    cb(false, st);
    var waiters = window._monthlyCertWaiters || [];
    window._monthlyCertWaiters = [];
    waiters.forEach(function(w) { try { w(false, st); } catch (e) {} });
  };
  document.head.appendChild(s);
}

function recordMonthlyCertSaved_(type, serial, regNo, firstName, iyatta, tukdi, dateRaw, detail) {
  var t = String(type || '').trim().toUpperCase();
  var lcEl = document.getElementById('stat_monthLC');
  var bfEl = document.getElementById('stat_monthBF');
  var totEl = document.getElementById('stat_monthCerts');
  if (t === 'LC' && lcEl) lcEl.textContent = (parseInt(lcEl.textContent, 10) || 0) + 1;
  if (t === 'BF' && bfEl) bfEl.textContent = (parseInt(bfEl.textContent, 10) || 0) + 1;
  if (totEl) totEl.textContent = (parseInt(totEl.textContent, 10) || 0) + 1;

  var st = window._monthlyCertsState;
  var iso = parseFlexIsoDate_(dateRaw) || parseFlexIsoDate_(new Date().toISOString().slice(0, 10));
  if (st && st.loadedAt && st.monthKey === currentYearMonth_()) {
    var item = enrichCertItem_({
      type: t,
      serial: serial || '',
      date: iso,
      regNo: regNo || '',
      firstName: firstName || '',
      iyatta: iyatta || '',
      tukdi: tukdi || '',
      detail: detail || ''
    });
    var exists = st.items.some(function(x) {
      return x.type === item.type && x.serial && item.serial && x.serial === item.serial && x.regNo === item.regNo;
    });
    if (!exists) {
      st.items.unshift(item);
      if (t === 'LC') st.counts.LC++;
      else if (t === 'BF') st.counts.BF++;
      else if (t === 'AT') st.counts.AT++;
      st.counts.all = st.counts.LC + st.counts.BF + st.counts.AT;
    }
  } else if (st) {
    st.loadedAt = 0;
  }
}

function openMonthlyCertModal(filterType) {
  var modal = document.getElementById('monthlyCertModal');
  if (!modal) return;
  var st = window._monthlyCertsState;
  st.filter = (filterType === 'LC' || filterType === 'BF' || filterType === 'AT') ? filterType : 'ALL';
  var searchEl = document.getElementById('mcSearchInput');
  if (searchEl) searchEl.value = '';
  modal.style.display = 'flex';
  renderMonthlyCertModalHeader_();
  renderMonthlyCertModalFilters_();
  renderMonthlyCertModalList();
  var needFetch = !st.loadedAt || st.monthKey !== currentYearMonth_() || !st.items.length;
  if (needFetch) {
    setMonthlyCertModalStatus_('⏳ या महिन्यातील प्रमाणपत्रांची यादी Load होत आहे...', false);
    fetchMonthlyCertsData(!st.items.length, function(ok, cur) {
      setMonthlyCertModalStatus_(ok ? '' : cur.error, !ok);
      renderMonthlyCertModalHeader_();
      renderMonthlyCertModalFilters_();
      renderMonthlyCertModalList();
    });
  } else {
    setMonthlyCertModalStatus_('', false);
  }
}

function closeMonthlyCertModal() {
  var modal = document.getElementById('monthlyCertModal');
  if (modal) modal.style.display = 'none';
}

function refreshMonthlyCertModal() {
  setMonthlyCertModalStatus_('🔄 ताजी माहिती Load होत आहे...', false);
  fetchMonthlyCertsData(true, function(ok, st) {
    setMonthlyCertModalStatus_(ok ? '' : st.error, !ok);
    renderMonthlyCertModalHeader_();
    renderMonthlyCertModalFilters_();
    renderMonthlyCertModalList();
  });
}

function setMonthlyCertFilter(filterType) {
  window._monthlyCertsState.filter = filterType || 'ALL';
  renderMonthlyCertModalHeader_();
  renderMonthlyCertModalFilters_();
  renderMonthlyCertModalList();
}

function setMonthlyCertModalStatus_(msg, isErr) {
  var el = document.getElementById('mcModalStatus');
  if (!el) return;
  if (!msg) { el.style.display = 'none'; el.textContent = ''; el.className = 'mc-status'; return; }
  el.style.display = 'block';
  el.textContent = msg;
  el.className = isErr ? 'mc-status err' : 'mc-status';
}

function renderMonthlyCertModalHeader_() {
  var titleEl = document.getElementById('mcModalTitle');
  var subEl = document.getElementById('mcModalSub');
  var st = window._monthlyCertsState;
  var titleMap = {
    LC: '📋 या महिन्यातील LC यादी',
    BF: '📄 या महिन्यातील बोनाफाईड यादी',
    AT: '✅ या महिन्यातील उपस्थिती प्रमाणपत्र यादी',
    ALL: '🏅 या महिन्यातील सर्व प्रमाणपत्रे'
  };
  if (titleEl) titleEl.textContent = titleMap[st.filter] || titleMap.ALL;
  if (subEl) subEl.textContent = currentMonthLabelMr_() + '  •  एकूण: ' + st.counts.all + ' (LC: ' + st.counts.LC + ' | बोनाफाईड: ' + st.counts.BF + ' | उपस्थिती: ' + st.counts.AT + ')';
}

function renderMonthlyCertModalFilters_() {
  var wrap = document.getElementById('mcFilterChips');
  if (!wrap) return;
  var st = window._monthlyCertsState;
  var tabs = [
    { key: 'ALL', label: 'सर्व (' + st.counts.all + ')' },
    { key: 'LC', label: 'LC (' + st.counts.LC + ')' },
    { key: 'BF', label: 'बोनाफाईड (' + st.counts.BF + ')' },
    { key: 'AT', label: 'उपस्थिती (' + st.counts.AT + ')' }
  ];
  wrap.innerHTML = tabs.map(function(t) {
    var cls = 'mc-chip' + (st.filter === t.key ? ' active' : '');
    return '<button type="button" class="' + cls + '" onclick="setMonthlyCertFilter(\'' + t.key + '\')">' + t.label + '</button>';
  }).join('');
}

function renderMonthlyCertModalList() {
  var body = document.getElementById('mcModalBody');
  if (!body) return;
  var st = window._monthlyCertsState;
  if (st.loading && !st.items.length) {
    body.innerHTML = '<div class="mc-empty">⏳ यादी Load होत आहे...</div>';
    return;
  }
  var q = ((document.getElementById('mcSearchInput') || {}).value || '').trim().toLowerCase();
  var list = (st.items || []).filter(function(item) {
    if (st.filter !== 'ALL' && item.type !== st.filter) return false;
    if (!q) return true;
    var hay = (item.firstName + ' ' + item.regNo + ' ' + item.iyatta + ' ' + item.tukdi + ' ' + item.serial + ' ' + item.detail).toLowerCase();
    return hay.indexOf(q) !== -1;
  });
  if (!list.length) {
    body.innerHTML = '<div class="mc-empty">📭 या महिन्यात निवडलेल्या प्रकारातील एकही नोंद सापडली नाही.</div>';
    return;
  }
  body.innerHTML = list.map(function(item) {
    var badgeCls = item.type === 'LC' ? 'mc-badge-lc' : (item.type === 'BF' ? 'mc-badge-bf' : 'mc-badge-at');
    var typeLabel = item.type === 'LC' ? 'LC' : (item.type === 'BF' ? 'बोनाफाईड' : 'उपस्थिती');
    var clsTxt = item.iyatta ? ('इयत्ता ' + item.iyatta + (item.tukdi ? ' - ' + item.tukdi : '')) : '';
    var metaParts = [];
    if (item.regNo) metaParts.push('Reg No: ' + escRpHtml(item.regNo));
    if (clsTxt) metaParts.push(escRpHtml(clsTxt));
    if (item.detail) metaParts.push(escRpHtml(item.detail));
    var serialTxt = item.serial ? ('क्र. ' + escRpHtml(item.serial)) : '';
    var safeReg = JSON.stringify(item.regNo || '');
    return '<button type="button" class="mc-item" onclick=\'openStudentFromMonthlyCert(' + safeReg.replace(/'/g, "\\'") + ')\'>'
      + '<div class="mc-item-main">'
      + '  <div class="mc-item-top">'
      + '    <span class="mc-badge ' + badgeCls + '">' + typeLabel + '</span>'
      + (serialTxt ? '    <span class="mc-serial">' + serialTxt + '</span>' : '')
      + '    <span class="mc-date">📅 ' + escRpHtml(item.displayDate) + '</span>'
      + '  </div>'
      + '  <div class="mc-name">' + escRpHtml(item.firstName) + '</div>'
      + '  <div class="mc-meta">' + (metaParts.join('  •  ') || '—') + '</div>'
      + '</div>'
      + '<div class="mc-action">' + (item.regNo ? 'प्रोफाइल पहा ›' : '') + '</div>'
      + '</button>';
  }).join('');
}

function openStudentFromMonthlyCert(regNo) {
  var key = String(regNo || '').trim();
  closeMonthlyCertModal();
  if (!key) return;
  if (typeof canUsePage === 'function' && !canUsePage('profile')) return;
  showPage('profile', document.querySelector('.navbtn[data-page="profile"]'));
  setTimeout(function() {
    var box = document.getElementById('prof_key');
    if (box) box.value = key;
    loadStudentProfile(key);
  }, 150);
}

window.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') {
    var modal = document.getElementById('monthlyCertModal');
    if (modal && modal.style.display !== 'none') closeMonthlyCertModal();
  }
});

function loadDashboardStats(done) {
  var url = getUrl();
  var fin = (typeof done === 'function') ? done : function() {};
  var loading = document.getElementById('dashStatsLoading');
  var cards = document.getElementById('dashStatCards');
  var chartPanel = document.getElementById('dashClassChart');
  if (!url) {
    if (loading) loading.textContent = '⚠️ आधी Google Sheets URL Set करा.';
    fin(); return;
  }
  if (loading) { loading.style.display = 'block'; loading.textContent = '⏳ आकडेवारी Load होत आहे...'; }
  if (cards) cards.style.display = 'none';
  if (chartPanel) chartPanel.style.display = 'none';
  var cb = 'dashCb_' + Date.now();
  window[cb] = function(r) {
    delete window[cb]; fin();
    if (r && r.status === 'ok') {
      var totalStudents = Number(r.totalStudents) || 0;
      document.getElementById('stat_totalStudents').textContent = totalStudents;

      var hasBoysGirls = (r.totalBoys !== undefined || r.totalGirls !== undefined);
      var boys = Number(r.totalBoys) || 0;
      var girls = Number(r.totalGirls) || 0;
      if (hasBoysGirls && (boys > 0 || girls > 0 || totalStudents === 0)) {
        document.getElementById('stat_totalBoys').textContent = boys;
        document.getElementById('stat_totalGirls').textContent = girls;
        window._dashGenderPopulated = true;
      } else if (studentCache.loaded && studentCache.data.length > 0) {
        var cBoys = 0, cGirls = 0;
        studentCache.data.forEach(function(st) {
          var kind = classifyGenderClient_(st.gender);
          if (kind === 'Male') cBoys++;
          else if (kind === 'Female') cGirls++;
        });
        if (cBoys > 0 || cGirls > 0) {
          document.getElementById('stat_totalBoys').textContent = cBoys;
          document.getElementById('stat_totalGirls').textContent = cGirls;
          window._dashGenderPopulated = true;
        }
      }

      var hasMonthlyBreakdown = (r.monthLC !== undefined && r.monthBF !== undefined);
      var monthLC = hasMonthlyBreakdown ? (Number(r.monthLC) || 0) : 0;
      var monthBF = hasMonthlyBreakdown ? (Number(r.monthBF) || 0) : 0;
      var monthCerts = Number(r.monthCerts) || (monthLC + monthBF + (Number(r.monthAT) || 0));
      updateDashboardMonthCountsDOM_(monthLC, monthBF, monthCerts);

      renderClassChart(r.classCounts || {});
      if (loading) loading.style.display = 'none';
      if (cards) cards.style.display = 'grid';
      if (chartPanel) chartPanel.style.display = 'block';

      if (!window._dashGenderPopulated) {
        fetchGenderFallbackFromAnalytics_();
      }
      if (!hasMonthlyBreakdown || (monthLC === 0 && monthBF === 0)) {
        fetchMonthlyCertsData(false);
      }
    } else {
      if (loading) loading.textContent = '❌ आकडेवारी Load करता आली नाही: ' + (r && r.message ? r.message : 'Unknown error');
    }
  };
  var s = document.createElement('script');
  s.src = url + '?action=getDashboardStats&callback=' + cb + tokenQS() + '&t=' + Date.now();
  s.onerror = function() {
    if (loading) loading.textContent = '❌ Network Error.';
    delete window[cb]; fin();
  };
  document.head.appendChild(s);
}
function renderClassChart(classCounts) {
  var body = document.getElementById('dashClassChartBody');
  if (!body) return;
  var classes = ['5th','6th','7th','8th','9th','10th'];
  var max = 1;
  classes.forEach(function(c){ if ((classCounts[c]||0) > max) max = classCounts[c]; });
  body.innerHTML = classes.map(function(c) {
    var v = classCounts[c] || 0;
    var pct = Math.round((v / max) * 100);
    var lbl = (typeof classToMr === 'function') ? classToMr(c) : c;
    return '<div class="bar-chart-row"><div class="bcr-lbl">' + escRpHtml(lbl) + '</div>'
      + '<div class="bcr-track"><div class="bcr-fill" style="width:' + pct + '%"></div></div>'
      + '<div class="bcr-val">' + v + '</div></div>';
  }).join('');
}

// =====================================================
// 🏠 DASHBOARD HERO, DAILY DIGEST & REFRESH (Android Parity)
// =====================================================
function dashInitHeader() {
  var now = new Date();
  var daysMr = ['रविवार','सोमवार','मंगळवार','बुधवार','गुरुवार','शुक्रवार','शनिवार'];
  var z = function(n) { return (n < 10 ? '0' : '') + n; };
  var dDisp = daysMr[now.getDay()] + ', ' + z(now.getDate()) + '/' + z(now.getMonth() + 1) + '/' + now.getFullYear();
  var dateEl = document.getElementById('dashHeroDate');
  if (dateEl) dateEl.textContent = dDisp;

  var mmdd = z(now.getMonth() + 1) + '-' + z(now.getDate());
  var fixedHol = {
    '01-26': 'प्रजासत्ताक दिन',
    '02-19': 'छत्रपती शिवाजी महाराज जयंती',
    '05-01': 'महाराष्ट्र दिन',
    '08-15': 'स्वातंत्र्य दिन',
    '10-02': 'महात्मा गांधी जयंती'
  };
  var holTitle = fixedHol[mmdd] || (now.getDay() === 0 ? 'रविवार सुट्टी' : '');
  var holBadge = document.getElementById('dashHolidayBadge');
  if (holBadge) {
    if (holTitle) {
      holBadge.style.display = 'inline-flex';
      holBadge.textContent = '🏖️ ' + holTitle;
    } else {
      holBadge.style.display = 'none';
    }
  }
  try { pendingUpdateBadge(); } catch (e) {}
}

function dashLoadPendingLeavesDigest(done) {
  var el = document.getElementById('digest_leaves');
  var fin = (typeof done === 'function') ? done : function() {};
  if (!el || !isMasterOrClerk()) { fin(); return; }
  jsonpRequest({
    action: 'getStaffLeaves',
    shalarthId: 'ALL',
    status: 'Pending',
    requesterUser: currentUser.username,
    requesterRole: currentUser.role
  }, function(r) {
    fin();
    if (!r || r.status !== 'ok') return;
    var cnt = (typeof r.schoolPendingCount === 'number') ? r.schoolPendingCount : (Array.isArray(r.records) ? r.records.length : 0);
    el.textContent = cnt + ' अर्ज';
    el.className = 'digest-val ' + (cnt > 0 ? 'is-warn' : 'is-ok');
  });
}

function dashOpenLeaves() {
  if (!canUsePage('staffleave')) return;
  showPage('staffleave', document.querySelector('.navbtn[data-page="staffleave"]'));
  setTimeout(function() {
    try {
      var stSel = document.getElementById('sl_filterStatus');
      if (stSel) stSel.value = 'Pending';
      if (typeof slState !== 'undefined') slState.filterStatus = 'Pending';
      if (typeof slInit === 'function') slInit(true);
    } catch (e) {}
  }, 60);
}

function dashScrollTo(elId) {
  var el = document.getElementById(elId);
  if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function dashRefreshAll() {
  var btn = document.getElementById('dashHeroRefreshBtn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ रिफ्रेश...'; }
  try { swrClearAll(); } catch (e) {}
  dashInitHeader();
  try { ayLoadInfo(); } catch (e) {}
  try { capCheck(); } catch (e) {}
  loadDashboardStats();
  fetchMonthlyCertsData(true);
  if (isMasterOrClerk()) {
    dashLoadPendingLeavesDigest();
    loadLcRequests('dash', true);
    mstLoadAttendancePending();
    dsLoad();
    mstLoadTodayBirthdays();
    mstLoadRecentNotices();
  }
  setTimeout(function() {
    if (btn) { btn.disabled = false; btn.textContent = '🔄 रिफ्रेश'; }
  }, 1400);
}

// ===== STUDENT PROFILE PAGE (V19.13) =====
function loadStudentProfile(prefillKey) {
  var keyBox = document.getElementById('prof_key');
  var key = (prefillKey !== undefined && prefillKey !== null) ? String(prefillKey).trim() : (keyBox ? keyBox.value.trim() : '');
  if (keyBox && prefillKey !== undefined) keyBox.value = key;
  var empty = document.getElementById('profile_empty');
  var content = document.getElementById('profile_content');
  if (!key) {
    if (empty) { empty.style.display = 'block'; empty.textContent = '⚠️ Reg No / Student ID टाका.'; }
    if (content) content.style.display = 'none';
    return;
  }
  if (!studentCache.loaded) {
    try { loadCacheFromStorage(); } catch (e) {}
  }
  // प्रथम स्थानिक Cache मधून शोधा (instant); न मिळाल्यास थेट सर्व्हरवरून एक विद्यार्थी आणा
  var d = searchInCache(key);
  if (!d) {
    if (getUrl() && typeof doSearch === 'function') {
      if (empty) { empty.style.display = 'block'; empty.textContent = '⏳ "' + key + '" साठी Profile माहिती Load होत आहे...'; }
      if (content) content.style.display = 'none';
      doSearch(key, function(res) {
        if (res && res.status === 'ok' && res.data) {
          renderStudentProfile(res.data);
        } else {
          if (empty) {
            empty.style.display = 'block';
            empty.textContent = '😕 "' + key + '" साठी विद्यार्थी सापडला नाही. आधी वरील "⚡ सर्व Load करा" बटणाने विद्यार्थी माहिती Load केली आहे का ते तपासा.';
          }
          if (content) content.style.display = 'none';
        }
      });
      return;
    }
    if (empty) {
      empty.style.display = 'block';
      empty.textContent = '😕 "' + key + '" साठी विद्यार्थी सापडला नाही. आधी वरील "⚡ सर्व Load करा" बटणाने विद्यार्थी माहिती Load केली आहे का ते तपासा.';
    }
    if (content) content.style.display = 'none';
    return;
  }
  renderStudentProfile(d);
}

function buildProfileFields(d) {
  return [
    ['शैक्षणिक वर्ष', d.acYear], ['Reg No', d.regNo], ['Student ID', d.studentId],
    ['जनरल रजि. नं (Book No)', d.bookNo], ['आधार क्रमांक', d.aadhar],
    ['इयत्ता', d.iyatta], ['तुकडी', d.tukdi], ['PEN', d.pen], ['Roll No', d.rollNo],
    ['पूर्ण नाव', d.firstName], ['आईचे नाव', d.motherName], ['लिंग', d.gender],
    ['धर्म', d.religion], ['जात', d.caste], ['पोटजात', d.subcaste],
    ['प्रवर्ग (Category)', d.category], ['Minority', d.minority],
    ['जन्मदिनांक', d.dob], ['जन्मदिनांक (अक्षरी)', d.dobWords],
    ['राष्ट्रीयत्व', d.nationality], ['मातृभाषा', d.motherTongue], ['जन्मगाव', d.birthVillage],
    ['मागील शाळा', d.prevSchool], ['प्रवेश दिनांक', d.admissionDate], ['प्रवेश इयत्ता', d.admissionClass],
    ['संपर्क क्रमांक', d.contact], ['WhatsApp Mobile No.', d.whatsappMobile], ['Alternate Mobile No.', d.alternateMobile], ['पत्ता', d.address]
  ];
}

function renderStudentProfile(d) {
  window._lastProfileData = d;
  try { pmReset(d); } catch (ePm) {}
  try { hsReset(d); } catch (eHs) {}   // V19.56
  try { auReset(d); } catch (eAu) {}   // V19.60   // V19.54: फी/प्रवास विभाग रीसेट (नवीन विद्यार्थ्याचा जुना डेटा दिसू नये)
  var empty = document.getElementById('profile_empty');
  var content = document.getElementById('profile_content');
  if (empty) empty.style.display = 'none';
  if (content) content.style.display = 'block';

  // ===== फोटो =====
  var photoWrap = document.getElementById('prof_photoWrap');
  if (photoWrap) {
    photoWrap.innerHTML = d.photoUrl
      ? '<img src="' + escAttr(d.photoUrl) + '" alt="photo" onerror="this.style.display=\'none\';if(this.nextElementSibling)this.nextElementSibling.style.display=\'flex\'">' +
        '<span class="ph-placeholder" style="display:none">👤</span>'
      : '<span class="ph-placeholder">👤</span>';
  }

  // ===== हेडलाइन =====
  var nameEl = document.getElementById('prof_name');
  var metaEl = document.getElementById('prof_meta');
  if (nameEl) nameEl.textContent = d.firstName || '—';
  if (metaEl) metaEl.textContent = 'इयत्ता ' + (d.iyatta || '—') + (d.tukdi ? ' - ' + d.tukdi : '') + '  |  Reg No: ' + (d.regNo || '—') + '  |  Student ID: ' + (d.studentId || '—');

  // ===== Call / Message / WhatsApp बटणे — Mobile, WhatsApp Mobile, Alternate Mobile =====
  var row = document.getElementById('prof_contactRow');
  if (row) {
    function contactLine(label, icon, val) {
      var num = (val || '').toString().replace(/[^0-9+]/g, '');
      if (!num) return '';
      var waNum = num.replace(/^\+/, '').replace(/^0/, '91');
      if (waNum.length === 10) waNum = '91' + waNum;
      return '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">' +
        '<span style="font-size:13px;font-weight:700">' + icon + ' ' + label + ': ' + num + '</span>' +
        '<a class="pc-btn pc-call" href="tel:' + encodeURIComponent(num) + '">📞 Call</a>' +
        '<a class="pc-btn pc-wa" style="background:#2a6ab0" href="sms:' + encodeURIComponent(num) + '">💬 Message</a>' +
        '<a class="pc-btn pc-wa" href="https://wa.me/' + encodeURIComponent(waNum) + '" target="_blank" rel="noopener">🟢 WhatsApp</a>' +
        '</div>';
    }
    var lines = contactLine('संपर्क', '📞', d.contact) + contactLine('WhatsApp', '🟢', d.whatsappMobile) + contactLine('इतर', '📱', d.alternateMobile);
    row.innerHTML = lines || '<span style="font-size:12.5px;opacity:.7">📞 कोणताही संपर्क क्रमांक उपलब्ध नाही</span>';
  }

  // ===== संपूर्ण माहिती Grid =====
  var grid = document.getElementById('prof_grid');
  if (grid) {
    var fields = buildProfileFields(d);
    grid.innerHTML = fields.map(function(f) {
      var val = (f[1] === undefined || f[1] === null || f[1] === '') ? '—' : f[1];
      return '<div class="profile-field"><div class="pf-lbl">' + f[0] + '</div><div class="pf-val">' + val + '</div></div>';
    }).join('');
  }
}

// ===== Profile फोटो-कार्ड तयार करून WhatsApp वर पाठवणे (V19.30) =====
function shareProfileImage() {
  var d = window._lastProfileData;
  var statusEl = document.getElementById('profShareStatus');
  var btn = document.getElementById('profShareBtn');
  if (!d) { if (statusEl) statusEl.textContent = '⚠️ आधी विद्यार्थ्याचे Profile Load करा.'; return; }

  btn.disabled = true;
  btn.textContent = '⏳ Image तयार होत आहे...';
  if (statusEl) statusEl.textContent = '';
  var photoNote = '';   // फोटो नसल्यास/न आल्यास अंतिम संदेशासोबत दाखवायची सूचना
  function setSt(t) { if (statusEl) statusEl.textContent = t + (photoNote ? '  ' + photoNote : ''); }

  // ===== hidden Card भरा =====
  document.getElementById('shareCardName').textContent = d.firstName || '—';
  document.getElementById('shareCardMeta').textContent =
    'इयत्ता ' + (d.iyatta || '—') + (d.tukdi ? ' - ' + d.tukdi : '') + '   |   Reg No: ' + (d.regNo || '—');
  var photoBox = document.getElementById('shareCardPhoto');
  var fields = buildProfileFields(d);
  var rowsHtml = '';
  for (var i = 0; i < fields.length; i += 2) {
    var a = fields[i], b = fields[i+1];
    function cellHtml(f) {
      if (!f) return '<td style="padding:5px 8px"></td><td style="padding:5px 8px"></td>';
      var val = (f[1] === undefined || f[1] === null || f[1] === '') ? '—' : f[1];
      return '<td style="padding:5px 8px;color:#666;white-space:nowrap;border-bottom:1px solid #eee">' + f[0] + '</td>' +
             '<td style="padding:5px 8px;font-weight:600;border-bottom:1px solid #eee">' + val + '</td>';
    }
    rowsHtml += '<tr>' + cellHtml(a) + cellHtml(b) + '</tr>';
  }
  document.getElementById('shareCardTable').innerHTML = rowsHtml;

  function renderAndShare() {
    html2canvas(document.getElementById('shareCard'), { backgroundColor: '#ffffff', scale: 2 }).then(function(canvas) {
      var fileName = 'Profile_' + (d.regNo || d.firstName || 'student').toString().replace(/[^a-zA-Z0-9]/g,'_') + '.png';
      var waMsg = 'नमस्कार, ' + (d.firstName||'आपल्या पाल्याचे') + ' (इयत्ता ' + (d.iyatta||'') + '-' + (d.tukdi||'') + ') यांचे Profile — कृपया माहिती तपासा.';
      var num = (d.whatsappMobile || d.alternateMobile || d.contact || '').toString().replace(/[^0-9]/g,'');
      var waNum = num.length === 10 ? '91' + num : num;

      // ===== Android App मध्ये असल्यास — Native Bridge द्वारे थेट WhatsApp Share (V19.31) =====
      // Android Studio मध्ये webView.addJavascriptInterface(new AndroidShare(...), "AndroidShare") जोडल्यावर हे आपोआप वापरले जाईल.
      if (window.AndroidShare && typeof window.AndroidShare.shareImageBase64 === 'function') {
        var base64Data = canvas.toDataURL('image/png').split(',')[1];
        try {
          window.AndroidShare.shareImageBase64(base64Data, fileName, waMsg, waNum);
          btn.disabled = false; btn.textContent = '📤 विद्यार्थ्याचे Profile फोटो WhatsApp वर पाठवा';
          setSt('✅ WhatsApp उघडत आहे...');
          return;
        } catch (eAndroid) {
          // Native bridge अयशस्वी झाल्यास खालील सामान्य पद्धतीने पुढे जा
        }
      }

      canvas.toBlob(function(blob) {
        var file = new File([blob], fileName, { type: 'image/png' });

        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: 'Student Profile', text: waMsg })
            .then(function(){
              btn.disabled = false; btn.textContent = '📤 विद्यार्थ्याचे Profile फोटो WhatsApp वर पाठवा';
              setSt('✅ Share पूर्ण झाले.');
            })
            .catch(function(){
              btn.disabled = false; btn.textContent = '📤 विद्यार्थ्याचे Profile फोटो WhatsApp वर पाठवा';
              setSt('ℹ️ Share रद्द झाले.');
            });
        } else {
          // Fallback: फोटो Download करा + WhatsApp मध्ये संदेश तयार उघडा (फोटो manually attach करावा लागेल)
          var a = document.createElement('a');
          var urlObj = URL.createObjectURL(blob);
          a.href = urlObj; a.download = fileName;
          document.body.appendChild(a); a.click(); document.body.removeChild(a);
          setTimeout(function(){ URL.revokeObjectURL(urlObj); }, 4000);
          var waLink = (waNum ? 'https://wa.me/' + waNum : 'https://wa.me/') + '?text=' + encodeURIComponent(waMsg + ' (सोबत डाउनलोड झालेला फोटो जोडा)');
          window.open(waLink, '_blank');
          btn.disabled = false; btn.textContent = '📤 विद्यार्थ्याचे Profile फोटो WhatsApp वर पाठवा';
          setSt('✅ फोटो Download झाला — आता उघडलेल्या WhatsApp Chat मध्ये तो फोटो जोडून (Attach) Send करा.');
        }
      }, 'image/png');
    }).catch(function(err) {
      btn.disabled = false; btn.textContent = '📤 विद्यार्थ्याचे Profile फोटो WhatsApp वर पाठवा';
      if (statusEl) statusEl.textContent = '❌ Image तयार करता आले नाही: ' + err;
    });
  }

  // V19.38: फोटो server वरून base64 (data: URL) म्हणून आणा — Drive thumbnail वर CORS नसल्याने तो थेट Canvas वर येत नव्हता
  window._photoDataCache = window._photoDataCache || {};
  function putPhoto(dataUrl) {
    photoBox.innerHTML = '<img src="' + dataUrl + '" style="width:100%;height:100%;object-fit:cover">';
    var im = photoBox.querySelector('img');
    if (im && !im.complete) { var go = function() { renderAndShare(); }; im.onload = go; im.onerror = go; setTimeout(go, 3000); }
    else renderAndShare();
  }
  function noPhoto(msg) {
    photoBox.innerHTML = '👤';
    photoNote = msg || '';
    renderAndShare();
  }
  var rg = String(d.regNo || '');
  if (rg && window._photoDataCache[rg]) { putPhoto(window._photoDataCache[rg]); return; }
  if (!d.photoUrl && !rg) { noPhoto(''); return; }
  jsonpRequest({action: 'getPhotoData', regNo: rg}, function(r) {
    if (r && r.status === 'ok' && r.dataUrl) { window._photoDataCache[rg] = r.dataUrl; putPhoto(r.dataUrl); }
    else if (r && r.status === 'notfound') noPhoto('ℹ️ या विद्यार्थ्याचा फोटो उपलब्ध नाही — फोटोशिवाय Profile तयार केले.');
    else noPhoto('⚠️ फोटो आणता आला नाही (' + friendlyMsg((r && r.message) || 'सर्व्हर प्रतिसाद नाही') + ') — फोटोशिवाय Profile तयार केले.');
  });
}

// ===== LC/BF/AT HISTORY (V19.8) =====
function loadStudentHistory() {
  var regNo = (document.getElementById('hist_regNo').value || '').trim();
  var stat = document.getElementById('hist_status');
  var table = document.getElementById('hist_table');
  var tbody = document.getElementById('hist_tbody');
  var nodata = document.getElementById('hist_nodata');
  if (!regNo) { stat.textContent = '⚠️ Student ID / रजि. क्र. टाका.'; return; }
  var url = getUrl();
  if (!url) { stat.textContent = '⚠️ URL Set नाही.'; return; }
  stat.textContent = '⏳ Load होत आहे...';
  table.style.display = 'none'; nodata.style.display = 'none';
  var cb = 'histCb_' + Date.now();
  window[cb] = function(r) {
    delete window[cb];
    if (r && r.status === 'ok') {
      addRecentSearch({ regNo: regNo, studentId: regNo, firstName: '', iyatta: '', tukdi: '' });
      if (!r.data || !r.data.length) { nodata.style.display = 'block'; stat.textContent = ''; return; }
      stat.textContent = '✅ ' + r.data.length + ' नोंदी सापडल्या.';
      table.style.display = 'table';
      tbody.innerHTML = r.data.map(function(row) {
        var typeCls = row.type === 'LC' ? 'hist-type-lc' : (row.type === 'BF' ? 'hist-type-bf' : 'hist-type-at');
        return '<tr><td class="' + typeCls + '">' + row.type + '</td><td>' + (row.serial||'—') + '</td>'
          + '<td>' + (row.date||'—') + '</td><td>' + (row.detail||'—') + '</td></tr>';
      }).join('');
    } else {
      stat.textContent = '❌ ' + (r && r.message ? r.message : 'Load Failed');
    }
  };
  var s = document.createElement('script');
  s.src = url + '?action=getStudentHistory&regNo=' + encodeURIComponent(regNo) + '&callback=' + cb + tokenQS() + '&t=' + Date.now();
  s.onerror = function() { stat.textContent = '❌ Network Error.'; delete window[cb]; };
  document.head.appendChild(s);
}

// ===== BULK EXPORT — LC/BF/AT to Excel (V19.8) =====
function bulkExportCertificates() {
  if (!canEdit()) { alert('⚠️ Bulk Export अधिकार फक्त Master User ला आहे.'); return; }
  var url = getUrl();
  if (!url) { alert('⚠️ URL Set नाही.'); return; }
  var btn = document.getElementById('bulkExportBtn');
  var status = document.getElementById('bulkExportStatus');
  btn.disabled = true;
  status.textContent = '⏳ Data Load होत आहे...';
  var cb = 'bulkExpCb_' + Date.now();
  window[cb] = function(r) {
    delete window[cb];
    btn.disabled = false;
    if (!r || r.status !== 'ok') {
      status.textContent = '❌ ' + (r && r.message ? r.message : 'Failed');
      return;
    }
    try {
      var wb = XLSX.utils.book_new();
      ['LC','BF','AT'].forEach(function(type) {
        var rows = (r.data || []).filter(function(x){ return x.type === type; });
        var ws = XLSX.utils.json_to_sheet(rows.map(function(x) {
          return { Type:x.type, 'Serial No':x.serial, Date:x.date, 'Reg No':x.regNo, 'Full Name':x.firstName, Detail:x.detail };
        }));
        XLSX.utils.book_append_sheet(wb, ws, type);
      });
      var today = new Date().toISOString().slice(0,10);
      XLSX.writeFile(wb, 'SGS_Certificates_Report_' + today + '.xlsx');
      status.textContent = '✅ Report Download झाला.';
    } catch(e) {
      status.textContent = '❌ Export Error: ' + e.message;
    }
  };
  var s = document.createElement('script');
  s.src = url + '?action=getAllCertificates&callback=' + cb + tokenQS() + '&t=' + Date.now();
  s.onerror = function() { status.textContent = '❌ Network Error.'; btn.disabled = false; delete window[cb]; };
  document.head.appendChild(s);
}

// Refresh search when page is opened
var _origShowPage = showPage;
showPage = function(name, btn) {
  _origShowPage(name, btn);
  if (name === 'help') { try { helpRender(); } catch (e) {} }   // V19.64: भूमिकेनुसार मदत
  if (name === 'dashboard') { try { dashInitHeader(); ayLoadInfo(); } catch (e) {} }   // V19.65: चालू शैक्षणिक वर्ष / जुळवणी-स्थिती
  if (name === 'student') { try { ayFillForm(); } catch (e) {} }
  if (name === 'search') {
    var stat = document.getElementById('srch_status');
    if (stat && !stat.textContent) runSearch();
    renderRecentSearches();
  }
  if (name === 'lc') {
    try { loadLcRequests('lc', false); updateLcWorkflowButtons(); } catch (eLc) {}
  }
  if (name === 'dashboard') {
    // V19.50: सर्व कार्ड्स एकदम नाही — दिसू लागल्यावर, रांगेतून (एकावेळी जास्तीत जास्त २ विनंत्या)
    var dashCards = [];
    dashCards.push({el: 'dashStatsLoading', load: loadDashboardStats, eager: true});
    if (isMasterOrClerk()) {
      dashCards.push({el: 'digest_leaves', load: dashLoadPendingLeavesDigest, eager: true});
      dashCards.push({el: 'dashLcReqBody', load: function(d) { loadLcRequests('dash', false, d); }, eager: true});
      dashCards.push({el: 'mst_attPending', load: mstLoadAttendancePending, eager: true});   // आजची हजेरी — सर्वात महत्त्वाचे, लगेच (जुना डेटा आधी)
      dashCards.push({el: 'ds_body', load: dsLoad});   // V19.63: रोजचा सारांश
      dashCards.push({el: 'mst_birthdaysToday', load: mstLoadTodayBirthdays});
      dashCards.push({el: 'mst_recentNotices', load: mstLoadRecentNotices});
    }
    lazyCards(dashCards);
  } else if (lazyState.queue.length || lazyState.observers.length) {
    lazyReset();   // दुसऱ्या पानावर गेल्यावर न सुरू झालेले Load रद्द
  }
  if (name === 'superadmin' && currentUser && currentUser.role === 'super') {
    saLoadAll();
  }
  if (name === 'attanalytics') {
    attaInit();
  }
  if (name === 'earlyleave') {
    elInit();
  }
  if (name === 'scholarship') {
    schInit();
  }
  if (name === 'teacherlist') {
    tlInit();
  }
  if (name === 'archive') {
    arInit();
  }
  if (name === 'dataqc') { dqInit(); }
  if (name === 'dashboard') { try { capCheck(); } catch (eCap) {} }
  if (name === 'stats') {
    mstLoadStatsReport();
  }
  if (name === 'history') {
    renderRecentSearches();
  }
  if (name === 'profile') {
    var pk = document.getElementById('prof_key');
    if (pk && !pk.value) { pk.focus(); }
  }
  if (name === 'users') {
    if (currentUser && currentUser.role === 'super') loadUsersTable();
  }
  if (name === 'salarycert') {
    try { salInit(false); } catch (eSal) {}
  }
  if (name === 'staffleave') {
    try { slInit(false); } catch (eSl) {}
  }
  if (name === 'teacher') {
    tchInit();
    var ap = document.querySelector('#pg-teacher .tch-panel.active');
    if (ap) tchSyncNav(ap.id.replace('tchp-', ''));
  }
};

// ===== USER MANAGEMENT PRO — FRONTEND (V19.9 / V19.14 teacher class) =====
function toggleUmClassFields() {
  var role = document.getElementById('um_role').value;
  var show = role === 'teacher';
  document.getElementById('um_classWrap').style.display = show ? '' : 'none';
  document.getElementById('um_tukdiWrap').style.display = show ? '' : 'none';
}
function loadUsersTable() {
  var url = getUrl();
  var tbody = document.getElementById('um_tbody');
  if (!url || !tbody) return;
  tbody.innerHTML = '<tr><td colspan="6">⏳ Load होत आहे...</td></tr>';
  var cb = 'umCb_' + Date.now();
  window[cb] = function(r) {
    delete window[cb];
    if (r && r.status === 'ok' && r.data) {
      window._allUsers = r.data;
      window._pwHidden = !!r.passwordsHidden;   // V19.52: Password सर्व्हर परत पाठवत नाही (hash / Token सक्ती)
      tbody.innerHTML = r.data.map(function(u) {
        var clsLabel = (u.assignedClass||'').replace('|','-');
        var uArg = pmEsc(JSON.stringify(String(u.username || '')));
        return '<tr><td>' + pmEsc(u.username) + '</td><td>' + pmEsc(u.role) + '</td><td>' + pmEsc(u.label||'') + '</td><td>' + pmEsc(clsLabel) + '</td><td>' + pmEsc(u.mobile||'') + '</td>'
          + '<td><button class="btn btn-blue" style="padding:4px 10px;font-size:11px" onclick="editUser(' + uArg + ')">✏️ Edit</button> '
          + '<button class="btn btn-red" style="padding:4px 10px;font-size:11px" onclick="deleteUser(' + uArg + ')">🗑️ Delete</button></td></tr>';
      }).join('');
    } else {
      tbody.innerHTML = '<tr><td colspan="6">❌ Load Failed</td></tr>';
    }
  };
  var s = document.createElement('script');
  s.src = url + '?action=getUsers&callback=' + cb + tokenQS() + '&t=' + Date.now();
  document.head.appendChild(s);
}
function editUser(username) {
  var u = (window._allUsers || []).filter(function(x){ return x.username === username; })[0];
  if (!u) return;
  document.getElementById('um_username').value = u.username;
  document.getElementById('um_password').value = u.password || '';
  document.getElementById('um_password').placeholder = window._pwHidden ? '(बदलायचा नसेल तर रिकामे ठेवा)' : '';
  document.getElementById('um_role').value = u.role;
  document.getElementById('um_label').value = u.label || '';
  document.getElementById('um_mobile').value = u.mobile || '';
  var parts = (u.assignedClass||'').split('|');
  document.getElementById('um_assignedClass').value = parts[0] || '';
  document.getElementById('um_assignedTukdi').value = parts[1] || '';
  toggleUmClassFields();
}
function clearUserForm() {
  try { document.getElementById('um_password').placeholder = ''; } catch (e) {}
  ['um_username','um_password','um_label','um_mobile'].forEach(function(id){ document.getElementById(id).value = ''; });
  document.getElementById('um_role').value = 'cert';
  document.getElementById('um_assignedClass').value = '';
  document.getElementById('um_assignedTukdi').value = '';
  toggleUmClassFields();
}
function saveUser() {
  if (!currentUser || currentUser.role !== 'super') { alert('⚠️ अधिकार फक्त Super Master User ला आहे.'); return; }
  var url = getUrl();
  if (!url) { alert('⚠️ URL Set नाही.'); return; }
  var username = document.getElementById('um_username').value.trim();
  var password = document.getElementById('um_password').value;
  var role = document.getElementById('um_role').value;
  var label = document.getElementById('um_label').value.trim();
  var assignedClass = '';
  if (role === 'teacher') {
    var cls = document.getElementById('um_assignedClass').value;
    var tuk = document.getElementById('um_assignedTukdi').value;
    if (!cls || !tuk) { document.getElementById('um_status').textContent = '⚠️ Class Teacher साठी वर्ग व तुकडी दोन्ही निवडा.'; return; }
    assignedClass = cls + '|' + tuk;
  }
  var existingUser = (window._allUsers || []).some(function(x) { return x.username === username; });
  if (!username || (!password && !(window._pwHidden && existingUser))) { document.getElementById('um_status').textContent = '⚠️ Username व Password आवश्यक आहेत.'; return; }
  var mobile = (document.getElementById('um_mobile').value || '').trim();
  var data = { action:'saveUser', username:username, password:password, role:role, label:label, assignedClass:assignedClass, mobile: mobile,
    requesterUser: currentUser.username, requesterRole: currentUser.role };
  document.getElementById('um_status').textContent = '⏳ Saving...';
  smartSave(data, function(r) {
    if (r && r.status === 'ok') {
      document.getElementById('um_status').textContent = '✅ User Save झाला.';
      clearUserForm();
      loadUsersTable();
    } else {
      document.getElementById('um_status').textContent = '❌ ' + (r && r.message ? r.message : 'Failed');
    }
  });
}
function deleteUser(username) {
  if (!currentUser || currentUser.role !== 'super') { alert('⚠️ अधिकार फक्त Super Master User ला आहे.'); return; }
  if (username === currentUser.username) { alert('⚠️ आपण स्वतःचे Account Delete करू शकत नाही.'); return; }
  if (!confirm('User "' + username + '" Delete करायचा आहे का?')) return;
  var url = getUrl();
  var data = { action:'deleteUser', username:username, requesterUser: currentUser.username, requesterRole: currentUser.role };
  smartSave(data, function(r) {
    if (r && r.status === 'ok') { loadUsersTable(); }
    else { alert('❌ ' + (r && r.message ? r.message : 'Failed')); }
  });
}
function umAuditStaffUsers() {
  if (!currentUser || currentUser.role !== 'super') { alert('⚠️ अधिकार फक्त Super Master ला आहे.'); return; }
  var out = document.getElementById('um_auditOut');
  var btn = document.getElementById('um_auditBtn');
  if (btn) btn.disabled = true;
  if (out) out.innerHTML = '⏳ शालार्थ कर्मचारी आणि Users खात्यांची पडताळणी होत आहे...';
  jsonpRequest({ action: 'auditStaffUsers', requesterUser: currentUser.username, requesterRole: currentUser.role }, function(r) {
    if (btn) btn.disabled = false;
    if (!r || r.status !== 'ok') {
      if (out) out.innerHTML = '<span style="color:#ffb0b0">❌ ' + pmEsc((r && r.message) || 'पडताळणी अयशस्वी') + '</span>';
      return;
    }
    var parts = [];
    parts.push('<b>📊 पडताळणी अहवाल:</b> शालार्थ एकूण: <b>' + (r.totalShalarth || 0) + '</b> | खाते जुळलेले: <b style="color:#9be0a8">' + (r.matchedCount || 0) + '</b> | खाते नसलेले: <b style="color:#ffd580">' + (r.missingUserCount || 0) + '</b> | मोबाईल नसलेले: <b>' + (r.noMobileCount || 0) + '</b> | न जुळलेले Users: <b>' + (r.unmatchedUsersCount || 0) + '</b>');
    if (r.roleCounts && Object.keys(r.roleCounts).length) {
      parts.push('भूमिकानिहाय: ' + Object.keys(r.roleCounts).map(function(k) { return pmEsc(k) + ': ' + r.roleCounts[k]; }).join(', '));
    }
    if (Array.isArray(r.missingUsers) && r.missingUsers.length) {
      parts.push('<div style="margin-top:6px;color:#ffd580"><b>⚠️ Login खाते नसलेले शालार्थ कर्मचारी (' + r.missingUsers.length + '):</b><br>' + r.missingUsers.map(pmEsc).join('<br>') + '</div>');
    }
    if (Array.isArray(r.noMobileList) && r.noMobileList.length) {
      parts.push('<div style="margin-top:6px;color:#ffb0b0"><b>📵 मोबाईल क्रमांक नसलेले कर्मचारी (' + r.noMobileList.length + '):</b><br>' + r.noMobileList.map(pmEsc).join('<br>') + '</div>');
    }
    if (out) out.innerHTML = parts.join('<br>');
  });
}
function umProvisionStaffUsers() {
  if (!currentUser || currentUser.role !== 'super') { alert('⚠️ अधिकार फक्त Super Master ला आहे.'); return; }
  if (!confirm('शालार्थ शीटमधील खाते नसलेल्या सर्व कर्मचाऱ्यांसाठी नवीन "staff" खाते (प्राथमिक पासवर्ड: Pass@1234) तयार करायचे का?')) return;
  var out = document.getElementById('um_auditOut');
  var btn = document.getElementById('um_provisionBtn');
  if (btn) btn.disabled = true;
  if (out) out.innerHTML = '⏳ नवीन Staff खाती तयार होत आहेत...';
  smartSave({ action: 'provisionStaffUsers', requesterUser: currentUser.username, requesterRole: currentUser.role }, function(r) {
    if (btn) btn.disabled = false;
    if (r && r.status === 'ok') {
      if (out) out.innerHTML = '<span style="color:#9be0a8">' + pmEsc(r.message || '✅ Staff खाती अद्ययावत झाली.') + '</span>';
      loadUsersTable();
    } else {
      if (out) out.innerHTML = '<span style="color:#ffb0b0">❌ ' + pmEsc((r && r.message) || 'प्रक्रिया अयशस्वी') + '</span>';
    }
  });
}
function changeMyPassword() {
  if (!currentUser) return;
  var url = getUrl();
  if (!url) { document.getElementById('pwd_status').textContent = '⚠️ URL Set नाही.'; return; }
  var oldPwd = document.getElementById('pwd_old').value;
  var newPwd = document.getElementById('pwd_new').value;
  if (!oldPwd || !newPwd) { document.getElementById('pwd_status').textContent = '⚠️ दोन्ही Fields भरा.'; return; }
  var data = { action:'changePassword', username: currentUser.username, oldPassword: oldPwd, newPassword: newPwd,
    requesterUser: currentUser.username, requesterRole: currentUser.role };
  document.getElementById('pwd_status').textContent = '⏳ Updating...';
  smartSave(data, function(r) {
    if (r && r.status === 'ok') {
      document.getElementById('pwd_status').textContent = '✅ Password बदलला. पुढच्या Login साठी नवीन Password वापरा.';
      document.getElementById('pwd_old').value = '';
      document.getElementById('pwd_new').value = '';
      if (AUTH_USERS[currentUser.username]) AUTH_USERS[currentUser.username].password = newPwd;
    } else {
      document.getElementById('pwd_status').textContent = '❌ ' + (r && r.message ? r.message : 'Failed');
    }
  });
}

// =====================================================
// 👩‍🏫 CLASS TEACHER MODULE — FRONTEND (V19.14)
// =====================================================
var tchRoster = [];
var tchRosterLoadedAt = 0;
var TCH_ROSTER_CACHE_MS = 5 * 60 * 1000; // २ मिनिटे — वारंवार Tab बदलताना पुन्हा पुन्हा Load होणार नाही
var tchAbsentToday = [];
var tchSelectedStudent = null;

function tchFmtDate(iso) {
  if (!iso) return '';
  var s = String(iso).trim();
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return s;
  return m[3] + '/' + m[2] + '/' + m[1];
}

// ===== सामायिक सांख्यिकी Helper (V19.19) — Master Statistics Report + Teacher Dashboard दोन्हीसाठी वापरले जातात =====
var CATEGORY_LIST = ['SC','ST','VJA','NT B','NT C','NT D','SEBC','SBC','OBC','Gen'];
var STATS_AGE_ASOF = '2026-09-30';

function classLabel(iyatta, tukdi) { return (iyatta||'—') + ' - ' + (tukdi||'—'); }

function computeAgeAsOf(dobStr, asOfStr) {
  if (!dobStr) return null;
  var d = new Date(dobStr);
  if (isNaN(d.getTime())) return null;
  var asOf = new Date(asOfStr);
  var age = asOf.getFullYear() - d.getFullYear();
  var mo = asOf.getMonth() - d.getMonth();
  if (mo < 0 || (mo === 0 && asOf.getDate() < d.getDate())) age--;
  return age;
}

function buildCategoryTableHtml(students) {
  var female = {}, male = {};
  CATEGORY_LIST.concat(['Minority']).forEach(function(c){ female[c]=0; male[c]=0; });
  students.forEach(function(s) {
    var bucket = s.gender === 'Female' ? female : (s.gender === 'Male' ? male : null);
    if (!bucket) return;
    var cat = (s.category||'').toString().trim();
    if (CATEGORY_LIST.indexOf(cat) !== -1) bucket[cat]++;
    if ((s.minority||'').toString().trim().toLowerCase() === 'yes') bucket.Minority++;
  });
  function catTotal(bucket) { return CATEGORY_LIST.reduce(function(sum,c){ return sum + (bucket[c]||0); }, 0); }
  function cellVal(bucket, col) { return col === 'Total' ? catTotal(bucket) : (bucket[col]||0); }
  var displayCols = CATEGORY_LIST.concat(['Total','Minority']);
  var html = '<table class="hist-table"><thead><tr><th></th>' + displayCols.map(function(c){return '<th>'+c+'</th>';}).join('') + '</tr></thead><tbody>';
  html += '<tr><td><b>मुली</b></td>' + displayCols.map(function(c){return '<td>'+cellVal(female,c)+'</td>';}).join('') + '</tr>';
  html += '<tr><td><b>मुले</b></td>' + displayCols.map(function(c){return '<td>'+cellVal(male,c)+'</td>';}).join('') + '</tr>';
  html += '<tr><td><b>एकूण</b></td>' + displayCols.map(function(c){return '<td><b>'+(cellVal(female,c)+cellVal(male,c))+'</b></td>';}).join('') + '</tr>';
  html += '</tbody></table>';
  return html;
}

function buildAgeTableSimpleHtml(students, asOfStr) {
  var counts = {};
  students.forEach(function(s) {
    var age = computeAgeAsOf(s.dob, asOfStr);
    if (age === null) return;
    counts[age] = (counts[age]||0) + 1;
  });
  var ages = Object.keys(counts).map(Number).sort(function(a,b){ return a-b; });
  if (!ages.length) return 'माहिती उपलब्ध नाही (DOB नोंदवलेले नाही).';
  var total = ages.reduce(function(sum,a){ return sum + counts[a]; }, 0);
  var html = '<table class="hist-table"><thead><tr>' + ages.map(function(a){return '<th>'+a+' वर्षे</th>';}).join('') + '<th>एकूण</th></tr></thead><tbody><tr>' +
    ages.map(function(a){ return '<td>'+counts[a]+'</td>'; }).join('') + '<td><b>'+total+'</b></td></tr></tbody></table>';
  return html;
}

// ===== Master / Super Master — मेंटेनन्स: वर्ग/तुकडी बदल (V19.20) =====
var mntCurrentStudent = null;

function mntSearchStudent() {
  var regNo = document.getElementById('mnt_regNo').value.trim();
  var statusEl = document.getElementById('mnt_status');
  var resultBox = document.getElementById('mnt_result');
  resultBox.style.display = 'none';
  mntCurrentStudent = null;
  if (!regNo) { statusEl.textContent = '⚠️ Reg No टाका.'; return; }
  statusEl.textContent = '⏳ शोधत आहे...';
  jsonpRequest({action:'search', q: regNo}, function(r) {
    if (r && r.status === 'found') {
      mntCurrentStudent = r.data;
      statusEl.textContent = '';
      document.getElementById('mnt_studentName').textContent = r.data.firstName || '—';
      document.getElementById('mnt_studentRegNo').textContent = r.data.regNo || regNo;
      document.getElementById('mnt_curClass').textContent = r.data.iyatta || '—';
      document.getElementById('mnt_curTukdi').textContent = r.data.tukdi || '—';
      document.getElementById('mnt_newClass').value = r.data.iyatta || '';
      document.getElementById('mnt_newTukdi').value = r.data.tukdi || '';
      resultBox.style.display = 'block';
    } else {
      statusEl.textContent = '❌ या Reg No चा विद्यार्थी सापडला नाही.';
    }
  });
}

function mntSaveChange() {
  if (!mntCurrentStudent) return;
  var newClass = document.getElementById('mnt_newClass').value;
  var newTukdi = document.getElementById('mnt_newTukdi').value;
  var statusEl = document.getElementById('mnt_status');
  if (!newClass || !newTukdi) { statusEl.textContent = '⚠️ नवीन वर्ग व तुकडी दोन्ही निवडा.'; return; }
  var data = { action:'updateClassDivision', regNo: mntCurrentStudent.regNo, iyatta: newClass, tukdi: newTukdi,
    requesterUser: currentUser.username, requesterRole: currentUser.role };
  statusEl.textContent = '⏳ Saving...';
  smartSave(data, function(r) {
    if (r && r.status === 'ok') {
      statusEl.textContent = '✅ बदल जतन झाला: ' + (r.oldIyatta||'—') + '-' + (r.oldTukdi||'—') + ' → ' + newClass + '-' + newTukdi;
      document.getElementById('mnt_curClass').textContent = newClass;
      document.getElementById('mnt_curTukdi').textContent = newTukdi;
      mntCurrentStudent.iyatta = newClass;
      mntCurrentStudent.tukdi = newTukdi;
    } else {
      statusEl.textContent = '❌ ' + (r && r.message ? r.message : 'Failed');
    }
  });
}

// ===== शाळेची एकूण फी ठरवणे (Maintenance — Super Master / Master) =====
function feeLoadCurrentTotal() {
  var el = document.getElementById('fee_currentTotal');
  if (!el) return;
  el.textContent = '⏳';
  jsonpRequest({action:'getFees', totalOnly:'1'}, function(r) {   // V19.42: फक्त एकूण फी — सर्व्हर कोणतीही Sheet वाचत नाही
    el.textContent = (r && r.status === 'ok' && r.totalFeePerStudent) ? r.totalFeePerStudent : '—';
  });
}

function feeSaveTotal() {
  var statusEl = document.getElementById('fee_status');
  var val = document.getElementById('fee_newTotal').value;
  var amount = parseFloat(val);
  if (!val || isNaN(amount) || amount <= 0) { statusEl.textContent = '⚠️ बरोबर रक्कम टाका (0 पेक्षा जास्त).'; return; }
  statusEl.textContent = '⏳ Saving...';
  var data = { action:'saveTotalFee', totalFee: amount, requesterUser: currentUser.username, requesterRole: currentUser.role };
  smartSave(data, function(r) {
    if (r && r.status === 'ok') {
      statusEl.textContent = '✅ एकूण फी ₹' + (r.oldTotalFee||'—') + ' वरून ₹' + (r.newTotalFee||amount) + ' अशी बदलली.';
      document.getElementById('fee_currentTotal').textContent = r.newTotalFee || amount;
      document.getElementById('fee_newTotal').value = '';
    } else {
      statusEl.textContent = '❌ ' + (r && r.message ? r.message : 'Failed');
    }
  });
}

// ===== Master / Super Master — वर्ग माहिती: विद्यार्थी यादी + Student Diary नोंदी (V19.32) =====
var ciRoster = [];

function ciShowTab(tab) {
  document.querySelectorAll('#pg-classinfo .tch-tabbtn').forEach(function(b){ b.classList.toggle('active', b.getAttribute('data-ci') === tab); });
  document.querySelectorAll('#pg-classinfo .tch-panel').forEach(function(p){ p.classList.remove('active'); });
  var el = document.getElementById('cip-' + tab);
  if (el) el.classList.add('active');
}

function ciLoadClass() {
  var iyatta = document.getElementById('ci_class').value;
  var tukdi = document.getElementById('ci_tukdi').value;
  var statusEl = document.getElementById('ci_status');
  if (!iyatta || !tukdi) { statusEl.textContent = '⚠️ वर्ग व तुकडी दोन्ही निवडा.'; return; }
  statusEl.textContent = '⏳ Load होत आहे...';
  document.getElementById('ci_content').style.display = 'none';

  jsonpRequest({action:'getClassStudents', iyatta: iyatta, tukdi: tukdi}, function(rStu) {
    if (!rStu || rStu.status !== 'ok') { statusEl.textContent = '❌ Load Failed'; return; }
    ciRoster = rStu.data || [];
    ciRenderStudents();

    ciLastClass = {iyatta: iyatta, tukdi: tukdi};
    jsonpRequest({action:'getDiary', iyatta: iyatta, tukdi: tukdi}, function(rDiary) {
      ciRenderDiary(rDiary && rDiary.status === 'ok' ? rDiary.data : []);
      statusEl.textContent = '✅ ' + iyatta + ' - ' + tukdi + ' — ' + ciRoster.length + ' विद्यार्थी';
      if (rDiary && rDiary.truncated) statusEl.innerHTML += ' &nbsp;·&nbsp; ℹ️ डायरीच्या अलीकडच्या नोंदी दाखवल्या — <a href="#" onclick="ciLoadDiaryFull();return false" style="color:#7bc0ff">पूर्ण वर्ष पहा</a>';
      document.getElementById('ci_content').style.display = 'block';
    });
  });
}

var ciLastClass = null;
function ciLoadDiaryFull() {
  if (!ciLastClass) return;
  var statusEl = document.getElementById('ci_status');
  if (statusEl) statusEl.textContent = '⏳ पूर्ण वर्षाची डायरी Load होत आहे...';
  jsonpRequest({action:'getDiary', iyatta: ciLastClass.iyatta, tukdi: ciLastClass.tukdi, full:'1'}, function(r) {
    ciRenderDiary(r && r.status === 'ok' ? r.data : []);
    if (statusEl) statusEl.textContent = '✅ ' + ciLastClass.iyatta + ' - ' + ciLastClass.tukdi + ' — पूर्ण वर्षाची डायरी (' + ((r && r.data) ? r.data.length : 0) + ' नोंदी)';
  });
}

function ciRenderStudents() {
  var tbody = document.getElementById('ci_studentsTbody');
  if (!ciRoster.length) { tbody.innerHTML = '<tr><td colspan="6">या वर्गात विद्यार्थी सापडले नाहीत.</td></tr>'; return; }
  tbody.innerHTML = ciRoster.map(function(s) {
    return '<tr>' +
      '<td>' + (s.rollNo||'') + '</td><td>' + (s.fullName||'') + '</td><td>' + (s.gender||'') + '</td>' +
      '<td>' + tchFmtDate(s.dob) + '</td><td>' + tchContactCell(s) + '</td>' +
      '<td><button class="btn btn-blue" style="padding:3px 10px;font-size:11px" onclick="showPage(\'profile\');document.getElementById(\'prof_key\').value=\'' + s.regNo + '\';loadStudentProfile(\'' + s.regNo + '\');">🪪 Profile</button></td></tr>';
  }).join('');
}

function ciRenderDiary(entries) {
  var tbody = document.getElementById('ci_diaryTbody');
  entries = entries || [];
  if (!entries.length) { tbody.innerHTML = '<tr><td colspan="5">या वर्गासाठी अद्याप कोणतीही Diary नोंद नाही.</td></tr>'; return; }
  var typeLabel = {positive:'👍 Positive', warning:'⚠️ Warning', scholarship:'🎓 Scholarship', personal:'📝 वैयक्तिक नोंदी'};
  tbody.innerHTML = entries.map(function(e) {
    return '<tr><td>' + tchFmtDate(e.date) + '</td><td>' + (e.fullName||'') + '</td>' +
      '<td>' + (typeLabel[e.type]||e.type||'') + '</td><td>' + (e.remark||'') + '</td>' +
      '<td>' + (e.enteredBy||'') + '</td></tr>';
  }).join('');
}

var delCurrentStudent = null;

function delSearchStudent() {
  var regNo = document.getElementById('del_regNo').value.trim();
  var statusEl = document.getElementById('del_status');
  var resultBox = document.getElementById('del_result');
  resultBox.style.display = 'none';
  delCurrentStudent = null;
  document.getElementById('del_confirmRegNo').value = '';
  document.getElementById('del_confirmBtn').disabled = true;
  if (!regNo) { statusEl.textContent = '⚠️ Reg No टाका.'; return; }
  statusEl.textContent = '⏳ शोधत आहे...';
  jsonpRequest({action:'search', q: regNo}, function(r) {
    if (r && r.status === 'found') {
      delCurrentStudent = r.data;
      statusEl.textContent = '';
      document.getElementById('del_studentName').textContent = r.data.firstName || '—';
      document.getElementById('del_studentClass').textContent = (r.data.iyatta||'—') + ' - ' + (r.data.tukdi||'—');
      document.getElementById('del_studentRegNo').textContent = r.data.regNo || regNo;
      resultBox.style.display = 'block';
    } else {
      statusEl.textContent = '❌ या Reg No चा विद्यार्थी सापडला नाही.';
    }
  });
}

function delCheckConfirm() {
  var typed = document.getElementById('del_confirmRegNo').value.trim().toLowerCase();
  var actual = (delCurrentStudent ? delCurrentStudent.regNo : '').toString().trim().toLowerCase();
  document.getElementById('del_confirmBtn').disabled = !(typed && actual && typed === actual);
}

function delConfirmDelete() {
  if (!delCurrentStudent) return;
  var statusEl = document.getElementById('del_status');
  statusEl.textContent = '⏳ Delete होत आहे...';
  document.getElementById('del_confirmBtn').disabled = true;
  jsonpRequest({action:'deleteStudent', regNo: delCurrentStudent.regNo,
    requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    if (r && r.status === 'ok') {
      statusEl.textContent = '✅ विद्यार्थी यशस्वीरित्या Delete झाला — संपूर्ण माहिती DeletedStudents Sheet मध्ये जतन झाली आहे.';
      document.getElementById('del_result').style.display = 'none';
      document.getElementById('del_regNo').value = '';
      delCurrentStudent = null;
    } else {
      statusEl.textContent = '❌ ' + (r && r.message ? r.message : 'Failed');
      document.getElementById('del_confirmBtn').disabled = false;
    }
  });
}

function buildCategoryTableFromCounts(female, male) {
  female = female || {}; male = male || {};
  function catTotal(bucket) { return CATEGORY_LIST.reduce(function(sum,c){ return sum + (bucket[c]||0); }, 0); }
  function cellVal(bucket, col) { return col === 'Total' ? catTotal(bucket) : (bucket[col]||0); }
  var displayCols = CATEGORY_LIST.concat(['Total','Minority']);
  var html = '<table class="hist-table"><thead><tr><th></th>' + displayCols.map(function(c){return '<th>'+c+'</th>';}).join('') + '</tr></thead><tbody>';
  html += '<tr><td><b>मुली</b></td>' + displayCols.map(function(c){return '<td>'+cellVal(female,c)+'</td>';}).join('') + '</tr>';
  html += '<tr><td><b>मुले</b></td>' + displayCols.map(function(c){return '<td>'+cellVal(male,c)+'</td>';}).join('') + '</tr>';
  html += '<tr><td><b>एकूण</b></td>' + displayCols.map(function(c){return '<td><b>'+(cellVal(female,c)+cellVal(male,c))+'</b></td>';}).join('') + '</tr>';
  html += '</tbody></table>';
  return html;
}

// ===== Master / Super Master — आज वाढदिवस असलेले विद्यार्थी (V19.34) =====
function mstLoadTodayBirthdays(done) {
  var el = document.getElementById('mst_birthdaysToday');
  var cntEl = document.getElementById('dashBdayCount');
  var digEl = document.getElementById('digest_bday');
  if (!el) { if (typeof done === 'function') done(); return; }
  el.innerHTML = '⏳ Load होत आहे...';
  jsonpRequest({action:'getTodayBirthdays'}, function(r) {
    if (typeof done === 'function') done();
    if (!r || r.status !== 'ok') { el.innerHTML = '❌ Load Failed'; return; }
    var list = Array.isArray(r.data) ? r.data : [];
    if (cntEl) cntEl.textContent = list.length;
    if (digEl) {
      digEl.textContent = list.length + ' विद्यार्थी';
      digEl.className = 'digest-val ' + (list.length > 0 ? 'is-gold' : '');
    }
    if (!list.length) { el.innerHTML = 'आज कोणत्याही विद्यार्थ्याचा वाढदिवस नाही.'; return; }
    el.innerHTML = list.map(function(s) {
      function actionLinks(rawNum) {
        var num = (rawNum||'').toString().replace(/[^0-9]/g,'');
        if (!num) return '';
        var waNum = num.length === 10 ? '91' + num : num;
        var msg = encodeURIComponent('🎂 वाढदिवसाच्या हार्दिक शुभेच्छा, ' + s.fullName + '! - श्री.गोविंदराव सक्सेरिया हायस्कूल, पाचोरा');
        return ' <a class="btn btn-blue btn-sm" style="text-decoration:none" href="tel:' + num + '">📞 Call</a>' +
          ' <a class="btn btn-green btn-sm" style="text-decoration:none" href="https://wa.me/' + waNum + '?text=' + msg + '" target="_blank" rel="noopener">💬 शुभेच्छा</a>';
      }
      var links = actionLinks(s.whatsappMobile) || actionLinks(s.alternateMobile) || actionLinks(s.contact);
      var photo = s.photoUrl ? '<img src="' + s.photoUrl + '" style="width:42px;height:42px;border-radius:50%;object-fit:cover;border:1.5px solid var(--gold);flex-shrink:0">' : '<span style="font-size:28px;line-height:1">🎂</span>';
      var clsLbl = (typeof classToMr === 'function' ? classToMr(s.iyatta || '') : (s.iyatta || '—')) + (s.tukdi ? ' ' + s.tukdi : '');
      return '<div class="bday-row">' +
        '<div style="display:flex;gap:10px;align-items:center;flex:1;min-width:200px">' + photo +
        '<div><div style="font-weight:700;color:var(--gold2);font-size:14px">' + pmEsc(s.fullName) + (s.age ? ' <span style="opacity:.75;font-size:12px">(' + s.age + ' वर्षे)</span>' : '') + '</div>' +
        '<div style="font-size:12px;opacity:.82;margin-top:2px">वर्ग: ' + escRpHtml(clsLbl) + ' • Roll ' + escRpHtml(String(s.rollNo||'—')) + ' • Reg ' + escRpHtml(String(s.regNo||'—')) + '</div></div></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' + (links || '<span style="opacity:.6;font-size:12px">(मोबाईल नाही)</span>') + '</div>' +
        '</div>';
    }).join('');
  });
}


function mstSaveNotice() {
  if (!isMasterOrClerk()) return;
  var title = document.getElementById('mst_noticeTitle').value.trim();
  var msg = document.getElementById('mst_noticeMsg').value.trim();
  var targetClass = document.getElementById('mst_noticeTargetClass').value;
  var statusEl = document.getElementById('mst_noticeStatus');
  if (!title || !msg) { statusEl.textContent = '⚠️ शीर्षक व तपशील दोन्ही लिहा.'; return; }
  var data = { action:'saveNotice', title:title, message:msg, targetClass:targetClass,
    postedBy: (currentUser.label||currentUser.username), requesterUser: currentUser.username, requesterRole: currentUser.role };
  statusEl.textContent = '⏳ पाठवत आहे...';
  smartSave(data, function(r) {
    if (r && r.status === 'ok') {
      statusEl.textContent = targetClass ? ('✅ सूचना ' + targetClass.replace('|',' ') + ' वर्गाच्या शिक्षकाला पाठवली.') : '✅ सूचना सर्व वर्ग शिक्षकांना पाठवली.';
      document.getElementById('mst_noticeTitle').value = '';
      document.getElementById('mst_noticeMsg').value = '';
      document.getElementById('mst_noticeTargetClass').value = '';
      mstLoadRecentNotices();
    } else {
      statusEl.textContent = errTxt(r);
    }
  });
}

// वर्ग शिक्षकांना लक्ष्य करण्यासाठी Students sheet मध्ये प्रत्यक्षात असलेल्या इयत्ता-तुकडी जोड्यांची यादी लोड करते
var mstClassListLoaded = false;
function mstLoadClassListForNotice(done) {
  if (mstClassListLoaded) { if (typeof done === 'function') done(); return; }
  jsonpRequest({action:'getClassList'}, function(r) {
    if (typeof done === 'function') done();
    var sel = document.getElementById('mst_noticeTargetClass');
    if (!sel) return;
    if (!r || r.status !== 'ok' || !r.data.length) return;
    mstClassListLoaded = true;
    r.data.forEach(function(c) {
      var opt = document.createElement('option');
      opt.value = c.iyatta + '|' + c.tukdi;
      opt.textContent = c.iyatta + (c.tukdi ? (' ' + c.tukdi) : '');
      sel.appendChild(opt);
    });
  });
}

function mstLoadRecentNotices(done) {
  // V19.50: एका कार्डासाठी एका वेळी एकच विनंती — आधी सूचना, मग (गरज असल्यास) वर्ग-यादी; done() शेवटी
  jsonpRequest({action:'getNotices', limit: 15}, function(r) {
    mstLoadClassListForNotice(done);
    var el = document.getElementById('mst_recentNotices');
    if (!el) return;
    if (!r || r.status !== 'ok' || !r.data.length) { el.innerHTML = 'अद्याप कोणतीही सूचना पाठवलेली नाही.'; return; }
    el.innerHTML = r.data.map(function(n) {
      var tcLabel = n.targetClass ? n.targetClass.replace('|',' ') : 'सर्व वर्ग';
      return '<div class="notice-row"><b style="color:var(--gold2)">' + pmEsc(n.title) + '</b> <span style="opacity:.72;font-size:11.5px">(' + tchFmtDate(n.date) + ' — ' + pmEsc(n.postedBy) + ' — 🎯 ' + pmEsc(tcLabel) + ')</span><div style="margin-top:4px;font-size:13px">' + pmEsc(n.message) + '</div></div>';
    }).join('');
  });
}

// ===== Master / Super Master — Statistics Report Page (V19.19, वेगवान V19.21) =====
var mstStatsCache = null;
var mstStatsCachedAt = 0;
var MST_STATS_CACHE_MS = 3 * 60 * 1000; // ३ मिनिटे — पुन्हा पुन्हा उघडल्यास सर्व्हरला विनाकारण मागणी जाणार नाही

function mstLoadStatsReport(force) {
  var statusEl = document.getElementById('stats_status');
  if (!force && mstStatsCache && (Date.now() - mstStatsCachedAt) < MST_STATS_CACHE_MS) {
    mstRenderStatsReport(mstStatsCache);
    statusEl.textContent = '✅ (आधीच Load केलेले — जलद) ' + new Date(mstStatsCachedAt).toLocaleTimeString('en-IN') + ' — Refresh वर क्लिक करून ताजी माहिती मिळवा';
    return;
  }
  statusEl.textContent = '⏳ Load होत आहे...';
  jsonpRequest({action:'getStatsReport'}, function(r) {
    if (!r || r.status !== 'ok') { statusEl.textContent = '❌ Load Failed'; return; }
    mstStatsCache = r;
    mstStatsCachedAt = Date.now();
    mstRenderStatsReport(r);
    statusEl.textContent = '✅ अद्ययावत — ' + new Date().toLocaleTimeString('en-IN');
  });
}

function mstRenderStatsReport(r) {
  var classes = r.classes || [];

  // १. आजची हजेरी
  var attRows = classes.map(function(c) {
    var key = classLabel(c.iyatta, c.tukdi);
    var present = c.total - c.absent;
    return '<tr><td>' + key + '</td><td>' + c.total + '</td><td style="color:#1a7a3a;font-weight:700">' + present + '</td><td style="color:#c02020;font-weight:700">' + c.absent + '</td></tr>';
  }).join('');
  document.getElementById('stats_attTbody').innerHTML = attRows || '<tr><td colspan="4">माहिती उपलब्ध नाही.</td></tr>';

  // २. जमा फी
  var grandFees = 0;
  var feesRows = classes.map(function(c) {
    grandFees += c.fees;
    return '<tr><td>' + classLabel(c.iyatta, c.tukdi) + '</td><td>₹' + c.fees + '</td></tr>';
  }).join('');
  if (classes.length) feesRows += '<tr><td><b>एकूण</b></td><td><b>₹' + grandFees + '</b></td></tr>';
  document.getElementById('stats_feesTbody').innerHTML = feesRows || '<tr><td colspan="2">माहिती उपलब्ध नाही.</td></tr>';

  // ३. वर्गनिहाय प्रवर्ग (Category) — आधीच सर्व्हरवरून female/male प्रवर्ग-बेरीज मिळालेली आहे
  var catHtml = classes.map(function(c) {
    return '<div style="margin-bottom:20px"><h4 style="font-size:13.5px;margin-bottom:6px">वर्ग: ' + classLabel(c.iyatta, c.tukdi) + '</h4>' + buildCategoryTableFromCounts(c.female, c.male) + '</div>';
  }).join('');
  document.getElementById('stats_categoryBody').innerHTML = catHtml || 'माहिती उपलब्ध नाही.';

  // ४. वयानुरूप वर्गनिहाय (matrix: वर्ग x वय)
  var ageSet = {};
  classes.forEach(function(c) { Object.keys(c.ageCounts||{}).forEach(function(a){ ageSet[a] = true; }); });
  var ages = Object.keys(ageSet).map(Number).sort(function(a,b){ return a-b; });
  if (!ages.length) {
    document.getElementById('stats_ageBody').innerHTML = 'माहिती उपलब्ध नाही (DOB नोंदवलेले नाही).';
  } else {
    var ageHtml = '<table class="hist-table"><thead><tr><th>वर्ग</th>' + ages.map(function(a){return '<th>'+a+' वर्षे</th>';}).join('') + '<th>एकूण</th></tr></thead><tbody>';
    var ageColTotals = {};
    classes.forEach(function(c) {
      var rowTotal = 0;
      ageHtml += '<tr><td>' + classLabel(c.iyatta, c.tukdi) + '</td>';
      ages.forEach(function(a) {
        var cnt = (c.ageCounts||{})[a] || 0;
        rowTotal += cnt;
        ageColTotals[a] = (ageColTotals[a]||0) + cnt;
        ageHtml += '<td>' + (cnt || '—') + '</td>';
      });
      ageHtml += '<td><b>' + rowTotal + '</b></td></tr>';
    });
    var grandAgeTotal = ages.reduce(function(sum,a){ return sum + (ageColTotals[a]||0); }, 0);
    ageHtml += '<tr><td><b>एकूण</b></td>' + ages.map(function(a){ return '<td><b>' + (ageColTotals[a]||0) + '</b></td>'; }).join('') + '<td><b>' + grandAgeTotal + '</b></td></tr>';
    ageHtml += '</tbody></table>';
    document.getElementById('stats_ageBody').innerHTML = ageHtml;
  }
}

// वरच्या Menu मधून Tab उघडणे (वर्ग शिक्षक) — दुसऱ्या पानावरून आल्यास आधी शिक्षक-पान उघडते
function tchNav(tab, btn) {
  var pg = document.getElementById('pg-teacher');
  var onTeacher = pg && pg.classList.contains('active');
  if (!onTeacher) {
    showPage('teacher');   // tchInit(): वर्ग-यादी + Dashboard Load करते
    if (tab === 'dash') tchShowTabPanelOnly('dash'); else tchShowTab(tab);
  } else {
    tchShowTab(tab);
  }
  tchSyncNav(tab);
}
function tchShowTabPanelOnly(tab) {
  document.querySelectorAll('.tch-tabbtn').forEach(function(b){ b.classList.toggle('active', b.getAttribute('data-tch') === tab); });
  document.querySelectorAll('.tch-panel').forEach(function(p){ p.classList.toggle('active', p.id === 'tchp-' + tab); });
}
function tchSyncNav(tab) {
  var pg = document.getElementById('pg-teacher');
  if (!pg || !pg.classList.contains('active')) return;
  document.querySelectorAll('.navbtn').forEach(function(b){ b.classList.remove('active'); });
  var b = document.querySelector('.tch-nav[data-tchtab="' + tab + '"]');
  if (b) b.classList.add('active');
}

function tchShowTab(tab) {
  document.querySelectorAll('.tch-tabbtn').forEach(function(b){ b.classList.toggle('active', b.getAttribute('data-tch') === tab); });
  document.querySelectorAll('.tch-panel').forEach(function(p){ p.classList.remove('active'); });
  var el = document.getElementById('tchp-' + tab);
  if (el) el.classList.add('active');
  if (tab === 'dash') tchLoadDashboard();
  else if (tab === 'roster') tchLoadRoster();
  else if (tab === 'att') tchInitAttendanceTab();
  else if (tab === 'diary') tchInitDiaryTab();
  else if (tab === 'fees') tchLoadFees();
  else if (tab === 'notices') tchLoadNoticesFull();
  else if (tab === 'maint') tchMntReset();
  else if (tab === 'ana') tchAnaInit();
  tchSyncNav(tab);
}

function tchInit() {
  if (!currentUser || currentUser.role !== 'teacher') return;
  var lbl = document.getElementById('tch_classLabel');
  if (lbl) lbl.textContent = (currentUser.iyatta || '—') + ' - ' + (currentUser.tukdi || '—');
  var d = document.getElementById('tch_attDate');
  if (d) d.value = new Date().toISOString().slice(0,10);
  tchLoadRoster(function(){ tchLoadDashboard(); });
}

function tchLoadRoster(onDone, force) {
  if (!force && tchRoster.length && (Date.now() - tchRosterLoadedAt) < TCH_ROSTER_CACHE_MS) {
    if (onDone) onDone();
    return;
  }
  var called = false;
  function fin() { if (!called) { called = true; if (onDone) onDone(); } }
  swrRequest('tchRoster:' + currentUser.iyatta + '|' + currentUser.tukdi, {action:'getClassStudents', iyatta: currentUser.iyatta, tukdi: currentUser.tukdi, nocache: force ? '1' : ''}, function(r, meta) {
    if (r && r.status === 'ok') {
      tchRoster = r.data || [];
      tchRosterLoadedAt = meta.stale ? 0 : Date.now();   // जुना डेटा "ताजा" मानू नका
      offSetDataAge(meta.stale ? meta.age : null);   // V19.60: ऑफलाइन असताना "शेवटचे अपडेट" दाखवण्यासाठी
      tchRenderRoster();
      tchPopulateDiaryStudentSelect();
      if (called) { try { tchRenderCatAge(); } catch (e) {} }   // जुन्यानंतर ताजा आला — तक्ते पुन्हा रेखाटा
    }
    fin();
  }, {noStale: !!force});
}

function tchRenderRoster() {
  var q = (document.getElementById('tch_rosterSearch') || {}).value || '';
  q = q.trim().toLowerCase();
  var tbody = document.getElementById('tch_rosterTbody');
  if (!tbody) return;
  var list = tchRoster.filter(function(s) {
    if (!q) return true;
    return (s.fullName||'').toLowerCase().indexOf(q) !== -1 || (s.regNo||'').toString().toLowerCase().indexOf(q) !== -1;
  });
  if (!list.length) { tbody.innerHTML = '<tr><td colspan="6">कोणीही विद्यार्थी सापडला नाही.</td></tr>'; return; }
  tbody.innerHTML = list.map(function(s) {
    return '<tr class="tch-roster-row" onclick="tchShowProfile(' + pmEsc(JSON.stringify(String(s.regNo))) + ')">' +
      '<td>' + pmEsc(s.rollNo||'') + '</td><td>' + pmEsc(s.fullName||'') + '</td><td>' + pmEsc(s.gender||'') + '</td>' +
      '<td>' + tchFmtDate(s.dob) + '</td><td onclick="event.stopPropagation()">' + tchContactCell(s) + '</td>' +
      '<td><button class="btn btn-blue" style="padding:3px 10px;font-size:11px" onclick="event.stopPropagation();tchShowProfile(' + pmEsc(JSON.stringify(String(s.regNo))) + ')">🪪 Profile</button></td></tr>';
  }).join('');
}

function tchShowProfile(regNo) {
  showPage('profile');
  var keyBox = document.getElementById('prof_key');
  if (keyBox) keyBox.value = regNo;
  loadStudentProfile(regNo);
}

// ---- 🔧 मेंटेनन्स — फक्त तुकडी बदल (V19.20) ----
var tchMntStudent = null;

function tchMntReset() {
  document.getElementById('tch_mntRegNo').value = '';
  document.getElementById('tch_mntStatus').textContent = '';
  document.getElementById('tch_mntResult').style.display = 'none';
  tchMntStudent = null;
}

function tchMntSearch() {
  var regNo = document.getElementById('tch_mntRegNo').value.trim();
  var statusEl = document.getElementById('tch_mntStatus');
  var resultBox = document.getElementById('tch_mntResult');
  resultBox.style.display = 'none';
  tchMntStudent = null;
  if (!regNo) { statusEl.textContent = '⚠️ Reg No टाका.'; return; }
  var s = tchRoster.filter(function(x){ return String(x.regNo).toLowerCase() === regNo.toLowerCase(); })[0];
  if (!s) { statusEl.textContent = '❌ हा विद्यार्थी आपल्या वर्गात सापडला नाही.'; return; }
  tchMntStudent = s;
  statusEl.textContent = '';
  document.getElementById('tch_mntName').textContent = s.fullName || '—';
  document.getElementById('tch_mntRegNoShow').textContent = s.regNo || regNo;
  document.getElementById('tch_mntClass').textContent = currentUser.iyatta || '—';
  document.getElementById('tch_mntCurTukdi').textContent = currentUser.tukdi || '—';
  document.getElementById('tch_mntNewTukdi').value = currentUser.tukdi || '';
  resultBox.style.display = 'block';
}

function tchMntSave() {
  if (!tchMntStudent) return;
  var newTukdi = document.getElementById('tch_mntNewTukdi').value;
  var statusEl = document.getElementById('tch_mntStatus');
  if (!newTukdi) { statusEl.textContent = '⚠️ नवीन तुकडी निवडा.'; return; }
  var data = { action:'updateClassDivision', regNo: tchMntStudent.regNo, iyatta: currentUser.iyatta, tukdi: newTukdi,
    teacherIyatta: currentUser.iyatta, requesterUser: currentUser.username, requesterRole: currentUser.role };
  statusEl.textContent = '⏳ Saving...';
  smartSave(data, function(r) {
    if (r && r.status === 'ok') {
      statusEl.textContent = '✅ तुकडी बदलली: ' + (r.oldTukdi||'—') + ' → ' + newTukdi + '. (विद्यार्थी यादी अद्ययावत होत आहे...)';
      document.getElementById('tch_mntCurTukdi').textContent = newTukdi;
      tchLoadRoster(null, true);
    } else {
      statusEl.textContent = '❌ ' + (r && r.message ? r.message : 'Failed');
    }
  });
}
function tchContactBtns(num, label) {
  num = (num||'').toString().replace(/[^0-9]/g,'');
  if (!num) return label ? ('<div style="opacity:.6">'+label+': —</div>') : '';
  var waNum = num.length === 10 ? '91' + num : num;
  return '<div style="white-space:nowrap;margin-bottom:2px">' + (label ? '<b style="font-size:10.5px">'+label+':</b> ' : '') + num + ' &nbsp;' +
    '<a href="tel:' + num + '" title="Call" style="color:#e8b05a;text-decoration:none">📞</a> &nbsp;' +
    '<a href="https://wa.me/' + waNum + '" target="_blank" rel="noopener" title="WhatsApp" style="color:#7be08a;text-decoration:none">🟢</a></div>';
}

function tchContactCell(s) {
  var wa = tchContactBtns(s.whatsappMobile, 'WA');
  var alt = tchContactBtns(s.alternateMobile, 'Alt');
  if (!s.whatsappMobile && !s.alternateMobile) return '<span style="opacity:.6">क्रमांक नोंदवलेला नाही</span>';
  return wa + alt;
}

// ---- Dashboard ----
function tchLoadDashboard() {
  var today = new Date().toISOString().slice(0,10);
  swrRequest('tchDash:' + currentUser.iyatta + '|' + currentUser.tukdi + ':' + today, {action:'getTeacherDashboard', iyatta: currentUser.iyatta, tukdi: currentUser.tukdi, date: today}, function(r) {
    if (!r || r.status !== 'ok') return;
    document.getElementById('tch_totalStudents').textContent = r.totalStudents;
    document.getElementById('tch_presentToday').textContent = r.presentCount;
    document.getElementById('tch_absentToday').textContent = r.absentCount;
    document.getElementById('tch_birthdayCount').textContent = r.birthdayStudents.length;
    var bl = document.getElementById('tch_birthdayList');
    bl.innerHTML = r.birthdayStudents.length ? r.birthdayStudents.map(function(b){
      return '🎂 ' + b.fullName + ' (Reg No: ' + b.regNo + ')';
    }).join('<br>') : 'आज कोणाचाही वाढदिवस नाही.';
    var nl = document.getElementById('tch_dashNotices');
    nl.innerHTML = r.notices.length ? r.notices.map(function(n){
      return '<div style="margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid rgba(255,255,255,.1)"><b>' + pmEsc(n.title) + '</b> <span style="opacity:.6;font-size:11px">(' + tchFmtDate(n.date) + ')</span><br>' + pmEsc(n.message) + '</div>';
    }).join('') : 'सध्या कोणतीही सूचना नाही.';

    // आज गैरहजर — मुली/मुले/एकूण (tchRoster सोबत जोडून लिंग शोधले जाते)
    var girls = 0, boys = 0;
    (r.absentList||[]).forEach(function(a) {
      var s = tchRoster.filter(function(x){ return String(x.regNo) === String(a.regNo); })[0];
      if (s && s.gender === 'Female') girls++;
      else if (s && s.gender === 'Male') boys++;
    });
    document.getElementById('tch_absentGirls').textContent = girls;
    document.getElementById('tch_absentBoys').textContent = boys;
    document.getElementById('tch_absentTotal2').textContent = r.absentCount;
  });
  tchRenderCatAge();
  try { loadLcRequests('teacher', false); } catch (eLc) {}
}
// वर्ग प्रवर्ग (Category) व वयानुरूप तक्ते — tchRoster वापरून (roster आधीच Load झालेला असतो)
function tchRenderCatAge() {
  var catEl = document.getElementById('tch_categoryBody');
  var ageEl = document.getElementById('tch_ageBody');
  if (!catEl || !ageEl) return;
  if (tchRoster.length) {
    catEl.innerHTML = buildCategoryTableHtml(tchRoster);
    ageEl.innerHTML = buildAgeTableSimpleHtml(tchRoster, STATS_AGE_ASOF);
  } else {
    catEl.innerHTML = 'विद्यार्थी यादी Load होत आहे...';
    ageEl.innerHTML = 'विद्यार्थी यादी Load होत आहे...';
  }
}

// ---- Attendance ----
function tchInitAttendanceTab() {
  if (!tchRoster.length) { tchLoadRoster(function(){ tchLoadAttendanceForDate(); }); }
  else tchLoadAttendanceForDate();
  tchLoadSummary();
}

function tchLoadSummary() {
  var now = new Date();
  var y = now.getFullYear(), m = now.getMonth()+1;
  var monthStart = y + '-' + String(m).padStart(2,'0') + '-01';
  var today = now.toISOString().slice(0,10);
  jsonpRequest({action:'getAttendance', iyatta: currentUser.iyatta, tukdi: currentUser.tukdi, dateFrom: monthStart, dateTo: today}, function(r) {
    var tbody = document.getElementById('tch_summaryTbody');
    if (!r || r.status !== 'ok' || !r.data.length) { tbody.innerHTML = '<tr><td colspan="3">या महिन्यात कोणीही अनुपस्थित नाही. 🎉</td></tr>'; return; }
    var dayMap = {};
    r.data.forEach(function(a) {
      var key = a.regNo;
      var dayNum = parseInt(String(a.date).split('-')[2], 10);
      if (!dayMap[key]) dayMap[key] = {fullName: a.fullName, days: []};
      if (dayNum && dayMap[key].days.indexOf(dayNum) === -1) dayMap[key].days.push(dayNum);
    });
    var rows = Object.keys(dayMap).map(function(regNo) {
      var s = tchRoster.filter(function(x){ return String(x.regNo) === String(regNo); })[0] || {};
      var days = dayMap[regNo].days.sort(function(a,b){ return a-b; });
      return {rollNo: s.rollNo||'', fullName: dayMap[regNo].fullName, daysStr: days.join(','), count: days.length};
    });
    rows.sort(function(a,b){ return b.count - a.count; });
    tbody.innerHTML = rows.map(function(x) {
      return '<tr><td>' + pmEsc(x.rollNo) + '</td><td>' + pmEsc(x.fullName) + '</td><td>' + pmEsc(x.daysStr) + '</td></tr>';
    }).join('');
  });
}

function tchLoadAttendanceForDate() {
  var date = document.getElementById('tch_attDate').value || new Date().toISOString().slice(0,10);
  jsonpRequest({action:'getAttendance', iyatta: currentUser.iyatta, tukdi: currentUser.tukdi, date: date}, function(r) {
    var absentMap = {};
    if (r && r.status === 'ok') {
      (r.data||[]).forEach(function(a){ absentMap[a.regNo] = a.reason || ''; });
    }
    tchRenderAttendanceTable(absentMap);
  });
}

function tchRenderAttendanceTable(absentMap) {
  var tbody = document.getElementById('tch_attTbody');
  if (!tchRoster.length) { tbody.innerHTML = '<tr><td colspan="4">विद्यार्थी यादी उपलब्ध नाही.</td></tr>'; return; }
  tbody.innerHTML = tchRoster.map(function(s) {
    var isAbsent = absentMap.hasOwnProperty(s.regNo);
    var reason = absentMap[s.regNo] || '';
    return '<tr>' +
      '<td>' + (s.rollNo||'') + '</td><td>' + (s.fullName||'') + '</td>' +
      '<td><input type="checkbox" data-regno="' + s.regNo + '" class="tch-absent-chk" ' + (isAbsent?'checked':'') + ' onchange="tchToggleReasonBox(this)"></td>' +
      '<td><input type="text" class="tch-reason-box" data-regno="' + s.regNo + '" value="' + reason.replace(/"/g,'&quot;') + '" style="width:100%;padding:4px 6px;font-size:12px" ' + (isAbsent?'':'disabled') + '></td>' +
      '</tr>';
  }).join('');
}

function tchToggleReasonBox(chk) {
  var row = chk.closest('tr');
  var box = row.querySelector('.tch-reason-box');
  box.disabled = !chk.checked;
  if (!chk.checked) box.value = '';
}

function tchSaveAttendance() {
  var date = document.getElementById('tch_attDate').value;
  if (!date) { document.getElementById('tch_attStatus').textContent = '⚠️ तारीख निवडा.'; return; }
  var absentList = [];
  document.querySelectorAll('.tch-absent-chk:checked').forEach(function(chk) {
    var regNo = chk.getAttribute('data-regno');
    var s = tchRoster.filter(function(x){ return String(x.regNo) === String(regNo); })[0] || {};
    var reasonBox = document.querySelector('.tch-reason-box[data-regno="' + regNo + '"]');
    absentList.push({regNo: regNo, studentId: s.studentId||'', fullName: s.fullName||'', reason: reasonBox ? reasonBox.value : ''});
  });
  document.getElementById('tch_attStatus').textContent = '⏳ Saving...';
  var data = { action:'saveAttendance', iyatta: currentUser.iyatta, tukdi: currentUser.tukdi, date: date,
    absentJson: JSON.stringify(absentList), markedBy: currentUser.username };
  smartSave(data, function(r) {
    if (r && r.status === 'ok') {
      document.getElementById('tch_attStatus').textContent = '✅ Attendance Save झाली (' + absentList.length + ' अनुपस्थित).';
      tchAbsentToday = absentList;
      tchRenderAttContactList(absentList);
      tchLoadDashboard();
      tchLoadSummary();
    } else {
      document.getElementById('tch_attStatus').textContent = errTxt(r);
    }
  });
}

function tchRenderAttContactList(list) {
  var el = document.getElementById('tch_attContactList');
  if (!list.length) { el.innerHTML = 'आज सर्व विद्यार्थी उपस्थित आहेत. 🎉'; return; }
  el.innerHTML = list.map(function(a) {
    var s = tchRoster.filter(function(x){ return String(x.regNo) === String(a.regNo); })[0] || {};
    var msg = encodeURIComponent('नमस्कार, आपला पाल्य ' + a.fullName + ' आज शाळेत अनुपस्थित आहे. कृपया कारण कळवा. - ' + (currentUser.label||'वर्ग शिक्षक'));
    function actionLinks(rawNum) {
      var num = (rawNum||'').toString().replace(/[^0-9]/g,'');
      if (!num) return '';
      var waNum = num.length === 10 ? '91' + num : num;
      return ' &nbsp; <a href="tel:' + num + '" style="color:#90c0ff">📞 Call (' + num + ')</a>' +
        ' &nbsp; <a href="sms:' + num + '?body=' + msg + '" style="color:#e8b05a">💬 SMS (' + num + ')</a>' +
        ' &nbsp; <a href="https://wa.me/' + waNum + '?text=' + msg + '" target="_blank" rel="noopener" style="color:#7be08a">🟢 WhatsApp (' + num + ')</a>';
    }
    var waLinks = actionLinks(s.whatsappMobile);
    var altLinks = actionLinks(s.alternateMobile);
    var linksHtml = (waLinks || altLinks) ? (waLinks + altLinks) : ' <span style="opacity:.6">(WhatsApp/Alternate क्रमांक नोंदवलेला नाही)</span>';
    return '<div style="margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid rgba(255,255,255,.1)">' +
      '<b>' + pmEsc(a.fullName) + '</b> (Roll: ' + pmEsc(s.rollNo||'') + ')' + (a.reason ? ' — ' + pmEsc(a.reason) : '') +
      linksHtml +
      '</div>';
  }).join('');
}

function tchLoadReport() {
  var from = document.getElementById('tch_rptFrom').value;
  var to = document.getElementById('tch_rptTo').value;
  if (!from || !to) { alert('⚠️ दोन्ही तारखा निवडा.'); return; }
  jsonpRequest({action:'getAttendance', iyatta: currentUser.iyatta, tukdi: currentUser.tukdi, dateFrom: from, dateTo: to}, function(r) {
    var tbody = document.getElementById('tch_rptTbody');
    if (!r || r.status !== 'ok' || !r.data.length) { tbody.innerHTML = '<tr><td colspan="3">या कालावधीत कोणीही अनुपस्थित नाही.</td></tr>'; return; }
    tbody.innerHTML = r.data.map(function(a) {
      return '<tr><td>' + tchFmtDate(a.date) + '</td><td>' + pmEsc(a.fullName) + ' (' + pmEsc(a.regNo) + ')</td><td>' + pmEsc(a.reason||'—') + '</td></tr>';
    }).join('');
  });
}

// ---- Student Diary ----
function tchPopulateDiaryStudentSelect() {
  var sel = document.getElementById('tch_diaryStudent');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- विद्यार्थी निवडा --</option>' +
    tchRoster.map(function(s){ return '<option value="' + pmEsc(s.regNo) + '">' + pmEsc(s.rollNo||'') + ' - ' + pmEsc(s.fullName) + '</option>'; }).join('');
}

function tchInitDiaryTab() {
  if (!tchRoster.length) tchLoadRoster(function(){ tchPopulateDiaryStudentSelect(); });
}

function tchLoadDiaryForStudent(withArchive) {
  var regNo = document.getElementById('tch_diaryStudent').value;
  var arch = (withArchive === true);
  if (!arch) {
    tchSelectedStudent = tchRoster.filter(function(x){ return String(x.regNo) === String(regNo); })[0] || null;
    document.getElementById('tch_native').value = '';
    document.getElementById('tch_travelMode').value = '';
    document.getElementById('tch_transportContact').value = '';
  }
  document.getElementById('tch_diaryHistory').innerHTML = '⏳ Load होत आहे...';
  if (!regNo) { document.getElementById('tch_diaryHistory').innerHTML = 'आधी विद्यार्थी निवडा.'; return; }
  if (!arch) jsonpRequest({action:'getTransport', regNo: regNo}, function(r) {
    if (r && r.status === 'ok' && r.data.length) {
      document.getElementById('tch_native').value = r.data[0].nativeVillage || '';
      document.getElementById('tch_travelMode').value = r.data[0].travelMode || '';
      document.getElementById('tch_transportContact').value = r.data[0].transportContact || '';
    }
  });
  jsonpRequest({action:'getDiary', regNo: regNo, archive: arch ? '1' : ''}, function(r) {
    var el = document.getElementById('tch_diaryHistory');
    var archLink = (!arch && r && r.archivedYears && r.archivedYears.length) ? '<div style="margin-top:8px"><a href="#" onclick="tchLoadDiaryForStudent(true);return false" style="color:#7bc0ff">🗄️ जुनी वर्षे (' + r.archivedYears.join(', ') + ') पहा</a></div>' : '';
    if (!r || r.status !== 'ok' || !r.data.length) { el.innerHTML = 'अद्याप कोणतीही नोंद नाही.' + archLink; return; }
    var typeLabel = {positive:'👍 Positive', warning:'⚠️ Warning', scholarship:'🎓 Scholarship', personal:'📝 वैयक्तिक नोंदी'};
    el.innerHTML = r.data.map(function(d) {
      return '<div style="margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid rgba(255,255,255,.1)">' +
        '<b>' + pmEsc(typeLabel[d.type]||d.type) + '</b> <span style="opacity:.6;font-size:11px">(' + tchFmtDate(d.date) + ')</span><br>' + pmEsc(d.remark) + '</div>';
    }).join('') + archLink;
  });
}

function tchSaveTransport() {
  if (!tchSelectedStudent) { document.getElementById('tch_transportStatus').textContent = '⚠️ आधी विद्यार्थी निवडा.'; return; }
  var data = { action:'saveTransport', regNo: tchSelectedStudent.regNo, studentId: tchSelectedStudent.studentId,
    fullName: tchSelectedStudent.fullName, iyatta: currentUser.iyatta, tukdi: currentUser.tukdi,
    nativeVillage: document.getElementById('tch_native').value.trim(),
    travelMode: document.getElementById('tch_travelMode').value,
    transportContact: document.getElementById('tch_transportContact').value.trim(),
    updatedBy: currentUser.username };
  document.getElementById('tch_transportStatus').textContent = '⏳ Saving...';
  smartSave(data, function(r) {
    document.getElementById('tch_transportStatus').textContent = (r && r.status === 'ok') ? '✅ Save झाले.' : errTxt(r);
  });
}

function tchSaveDiaryRemark() {
  if (!tchSelectedStudent) { document.getElementById('tch_diaryStatus').textContent = '⚠️ आधी विद्यार्थी निवडा.'; return; }
  var remark = document.getElementById('tch_remarkText').value.trim();
  if (!remark) { document.getElementById('tch_diaryStatus').textContent = '⚠️ तपशील लिहा.'; return; }
  var data = { action:'saveDiary', regNo: tchSelectedStudent.regNo, studentId: tchSelectedStudent.studentId,
    fullName: tchSelectedStudent.fullName, iyatta: currentUser.iyatta, tukdi: currentUser.tukdi,
    type: document.getElementById('tch_remarkType').value, remark: remark, enteredBy: currentUser.username };
  document.getElementById('tch_diaryStatus').textContent = '⏳ Saving...';
  smartSave(data, function(r) {
    if (r && r.status === 'ok') {
      document.getElementById('tch_diaryStatus').textContent = '✅ जोडले गेले.';
      document.getElementById('tch_remarkText').value = '';
      tchLoadDiaryForStudent();
    } else {
      document.getElementById('tch_diaryStatus').textContent = errTxt(r);
    }
  });
}

// ---- Fees (Class Teacher entry — टप्प्याटप्प्याने जमा, तारखेसह लॉग) ----
var tchFeesData = [];
var tchTotalFeePerStudent = 1000;

function tchLoadFees() {
  if (!tchRoster.length) { tchLoadRoster(function(){ tchPopulateFeesStudentSelect(); tchLoadFeesTable(); }); return; }
  tchPopulateFeesStudentSelect();
  tchLoadFeesTable();
}

function tchPopulateFeesStudentSelect() {
  var sel = document.getElementById('tch_feesStudent');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- विद्यार्थी निवडा --</option>' +
    tchRoster.map(function(s){ return '<option value="' + pmEsc(s.regNo) + '">' + pmEsc(s.rollNo||'') + ' - ' + pmEsc(s.fullName) + '</option>'; }).join('');
}

function tchLoadFeesForStudent() {
  var regNo = document.getElementById('tch_feesStudent').value;
  var statBox = document.getElementById('tch_studentFeeStat');
  if (!regNo) { statBox.style.display = 'none'; return; }
  tchRenderStudentFeeStat(regNo);
  statBox.style.display = 'block';
}

function tchRenderStudentFeeStat(regNo) {
  var s = tchRoster.filter(function(x){ return String(x.regNo) === String(regNo); })[0] || {};
  // tchFeesData येते already नवीन-ते-जुने (descending date) क्रमाने — त्यामुळे entries[0] म्हणजे सर्वात अलीकडची (latest cumulative) नोंद
  var entries = tchFeesData.filter(function(f){ return String(f.regNo) === String(regNo); });
  var latest = entries[0];
  var paid = latest ? (parseFloat(latest.feePaid)||0) : 0;
  var opening = latest ? (parseFloat(latest.openingDue) || 0) : 0;   // V19.44: मागील वर्षाची पुढे आणलेली बाकी
  var pending = Math.max(0, opening + tchTotalFeePerStudent - paid); // सध्याच्या (चालू) एकूण फी सेटिंगनुसार नेहमी ताजी गणना
  document.getElementById('tch_studentFeeName').textContent = (s.rollNo||'') + ' - ' + (s.fullName||'');
  document.getElementById('tch_studentFeePaid').textContent = '₹' + paid;
  document.getElementById('tch_studentFeePending').textContent = '₹' + pending + (opening ? ' (मागील बाकी ₹' + opening + ' सह)' : '');
  document.getElementById('tch_totalFeeAmt').textContent = tchTotalFeePerStudent;
  var hist = document.getElementById('tch_studentFeeHistory');
  // V19.42: वर्ग-यादीत फक्त ताजी (सारांश) नोंद येते; प्रत्येक installment चा इतिहास त्या विद्यार्थ्यासाठी वेगळा मागवतो
  hist.textContent = '⏳ जमा इतिहास Load होत आहे...';
  jsonpRequest({action:'getFees', regNo: regNo, acYear: s.acYear || ''}, function(r) {
    var sel = document.getElementById('tch_feesStudent');
    if (sel && String(sel.value) !== String(regNo)) return;   // दरम्यान दुसरा विद्यार्थी निवडला असल्यास जुने उत्तर दाखवू नका
    var hs = (r && r.status === 'ok') ? (r.data || []) : [];
    // हे नवीन-ते-जुने येते; प्रत्येक installment ची स्वतंत्र रक्कम दाखवण्यासाठी cumulative FeePaid मधून क्रमवार फरक काढतो
    var asc = hs.slice().reverse();
    var prevPaid = 0;
    var lines = asc.map(function(f) {
      var cum = parseFloat(f.feePaid) || 0;
      var installment = cum - prevPaid;
      prevPaid = cum;
      return tchFmtDate(f.date) + ' — ₹' + installment + ' (' + (f.updatedBy||'') + ')';
    });
    hist.innerHTML = lines.length ? ('<b>जमा इतिहास:</b><br>' + lines.join('<br>')) : 'अद्याप कोणतीही जमा नोंद नाही.';
  });
}

function tchSaveFees() {
  var regNo = document.getElementById('tch_feesStudent').value;
  if (!regNo) { document.getElementById('tch_feesEntryStatus').textContent = '⚠️ आधी विद्यार्थी निवडा.'; return; }
  var s = tchRoster.filter(function(x){ return String(x.regNo) === String(regNo); })[0] || {};
  var amount = document.getElementById('tch_feesAmount').value;
  if (!amount || parseFloat(amount) <= 0) { document.getElementById('tch_feesEntryStatus').textContent = '⚠️ जमा रक्कम बरोबर टाका.'; return; }
  var data = { action:'saveFees', regNo: regNo, studentId: s.studentId||'', fullName: s.fullName||'',
    iyatta: currentUser.iyatta, tukdi: currentUser.tukdi, teacherIyatta: currentUser.iyatta, teacherTukdi: currentUser.tukdi,
    acYear: s.acYear||'', amountPaid: amount, enteredBy: currentUser.username,
    requesterUser: currentUser.username, requesterRole: currentUser.role };
  document.getElementById('tch_feesEntryStatus').textContent = '⏳ Saving...';
  smartSave(data, function(r) {
    if (r && r.status === 'ok') {
      var stEl = document.getElementById('tch_feesEntryStatus');
      if (stEl) {
        stEl.innerHTML = '✅ जमा नोंद Save झाली! <button type="button" class="btn btn-gold btn-sm" style="margin-left:8px;padding:3px 10px" onclick="tchOpenCurrentFeeReceipt()">🧾 पावती Print / PDF / WhatsApp</button>';
      }
      document.getElementById('tch_feesAmount').value = '';
      tchLoadFeesTable(regNo);
    } else {
      document.getElementById('tch_feesEntryStatus').textContent = errTxt(r);
    }
  });
}

function tchLoadFeesTable(reselectRegNo) {
  jsonpRequest({action:'getFees', iyatta: currentUser.iyatta, tukdi: currentUser.tukdi}, function(r) {
    var tbody = document.getElementById('tch_feesTbody');
    if (!r || r.status !== 'ok') { tbody.innerHTML = '<tr><td colspan="4">Load Failed</td></tr>'; return; }
    tchFeesData = r.data || [];
    tchTotalFeePerStudent = r.totalFeePerStudent || 1000;
    var classTotal = 0;
    if (!tchRoster.length) { tbody.innerHTML = '<tr><td colspan="4">विद्यार्थी यादी उपलब्ध नाही.</td></tr>'; }
    else {
      tbody.innerHTML = tchRoster.map(function(s) {
        // tchFeesData descending order मध्ये असल्याने entries[0] = त्या विद्यार्थ्याची सर्वात अलीकडची नोंद
        var entries = tchFeesData.filter(function(f){ return String(f.regNo) === String(s.regNo); });
        var latest = entries[0];
        var paid = latest ? (parseFloat(latest.feePaid)||0) : 0;
        var opening = latest ? (parseFloat(latest.openingDue) || 0) : 0;
        var pending = Math.max(0, opening + tchTotalFeePerStudent - paid); // सध्याच्या (चालू) एकूण फी सेटिंगनुसार नेहमी ताजी गणना
        classTotal += paid;
        var pendingStyle = pending > 0 ? 'color:#ff9090;font-weight:700' : 'color:#7be08a';
        return '<tr><td>' + pmEsc(s.rollNo||'') + '</td><td>' + pmEsc(s.fullName) + '</td><td>₹' + paid + '</td><td style="' + pendingStyle + '">₹' + pending + '</td></tr>';
      }).join('');
    }
    document.getElementById('tch_classFeesTotal').textContent = '₹' + classTotal;
    if (reselectRegNo) tchRenderStudentFeeStat(reselectRegNo);
  });
}

// ---- Notices (read-only feed) ----
function tchLoadNoticesFull() {
  jsonpRequest({action:'getNotices', targetClass: currentUser.iyatta + '|' + currentUser.tukdi, limit: 50}, function(r) {
    var el = document.getElementById('tch_noticesFull');
    if (!r || r.status !== 'ok' || !r.data.length) { el.innerHTML = 'सध्या कोणतीही सूचना नाही.'; return; }
    el.innerHTML = r.data.map(function(n) {
      return '<div class="card" style="margin-bottom:10px"><div class="card-body">' +
        '<b>' + pmEsc(n.title) + '</b> <span style="opacity:.6;font-size:11px">(' + tchFmtDate(n.date) + ' — ' + pmEsc(n.postedBy) + ')</span><br>' + pmEsc(n.message) + '</div></div>';
    }).join('');
  });
}
function fetchGenderFallbackFromAnalytics_(done) {
  var url = getUrl();
  var fin = (typeof done === 'function') ? done : function() {};
  if (!url || window._dashGenderPopulated) { fin(); return; }
  var cb = 'anaCb_' + Date.now();
  window[cb] = function(r) {
    delete window[cb]; fin();
    if (r && r.status === 'ok') renderAnalytics(r);
  };
  var s = document.createElement('script');
  s.src = url + '?action=getAnalyticsData&callback=' + cb + tokenQS() + '&t=' + Date.now();
  s.onerror = function() { delete window[cb]; fin(); };
  document.head.appendChild(s);
}
function loadAnalytics(done) {
  fetchGenderFallbackFromAnalytics_(done);
}
function renderBarList(containerId, counts) {
  var el = document.getElementById(containerId);
  if (!el) return;
  var entries = Object.keys(counts || {}).map(function(k){ return [k, counts[k]]; }).sort(function(a,b){ return b[1]-a[1]; });
  var max = 1;
  entries.forEach(function(e){ if (e[1] > max) max = e[1]; });
  if (!entries.length) { el.innerHTML = '<div style="font-size:12px;opacity:.6">माहिती उपलब्ध नाही.</div>'; return; }
  el.innerHTML = entries.map(function(e) {
    var pct = Math.round((e[1]/max)*100);
    return '<div class="bar-chart-row"><div class="bcr-lbl" style="width:90px">' + e[0] + '</div>'
      + '<div class="bcr-track"><div class="bcr-fill" style="width:' + pct + '%"></div></div>'
      + '<div class="bcr-val">' + e[1] + '</div></div>';
  }).join('');
}
function renderAnalytics(r) {
  // धर्म, दाखला कारणे व प्रवेश वर्षनिहाय कार्ड डॅशबोर्डवरून वगळले आहे — फक्त मुले/मुली संख्या fallback साठी वापरतो
  var counts = countGenderFromMap_(r && r.genderCounts ? r.genderCounts : {});
  var girls = counts.girls;
  var boys = counts.boys;
  var gEl = document.getElementById('stat_totalGirls');
  var bEl = document.getElementById('stat_totalBoys');
  if (boys > 0 || girls > 0 || !window._dashGenderPopulated) {
    if (gEl && (girls > 0 || !window._dashGenderPopulated)) gEl.textContent = girls;
    if (bEl && (boys > 0 || !window._dashGenderPopulated)) bEl.textContent = boys;
  }
}




function showSaveNotif(icon,title,serial,label,msg){
  var el=function(id){return document.getElementById(id);};
  el('sgsIcon').textContent=icon||'✅';
  el('sgsTitle').textContent=title||'Save झाले!';
  el('sgsTitle').style.color='';
  document.getElementById('sgsNotif').style.borderTop='';
  var s=el('sgsSerial');
  if(serial){s.style.display='block';s.textContent=(label||'क्र.')+' : '+serial;}
  else s.style.display='none';
  // msg मध्ये <br> टॅग असल्यास ओळी वेगळ्या दिसाव्यात म्हणून innerHTML वापरतो (फक्त आपणच पुरवलेला मजकूर, वापरकर्ता-इनपुट नाही)
  el('sgsMsg').innerHTML=msg||'';
  el('sgsNotifBg').style.display='block';
  el('sgsNotif').style.display='block';
  setTimeout(function(){el('sgsNotif').classList.add('show');},20);
  clearTimeout(window._sgsNT);
  window._sgsNT=setTimeout(closeSaveNotif,5000);
}

// ===== विद्यार्थी माहिती Save/Update झाल्यावर स्क्रीनवर पुष्टीकरण संदेश (रजिस्टर क्र. + नाव + नवीन/अद्यावत) =====
function escSNHtml(s){
  return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function showStudentSaveNotif(regNo, name, isNew){
  var regTxt = regNo ? String(regNo).trim() : '-';
  var nameTxt = name ? String(name).trim() : '-';
  var actionLine = isNew
    ? 'यांची माहिती नव्याने नोंदवल्या गेली आहे.'
    : 'यांची माहिती अद्यावत केली गेली आहे.';
  var msg = 'रजिस्टर क्रमांक : ' + escSNHtml(regTxt) + '<br>' +
            'विद्यार्थ्याचे नाव : ' + escSNHtml(nameTxt) + '<br>' +
            actionLine;
  showSaveNotif(
    isNew ? '🆕' : '✅',
    isNew ? 'नवीन नोंदणी झाली!' : 'माहिती Update झाली!',
    '', '',
    msg
  );
}

// =====================================================
// 📑 REPORT PAGE — वर्ग/तुकडी (चेकबॉक्स) + कॉलम निवड (चेकबॉक्स+क्रम) + Portrait/Landscape A4 PDF
//     (Super Master / Master — सर्व वर्ग; Class Teacher — फक्त स्वतःचा वर्ग)
// =====================================================
var rptLastGroups = [];   // शेवटची तयार झालेली यादी — वर्ग/तुकडीनुसार गट (PDF export साठी)
var rptLastFields = [];   // निवडलेले Column Fields, क्रमाने

function escRpHtml(s) {
  return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// Report पानावर आल्यावर — Class Teacher असल्यास वर्ग/तुकडी निवड लपवून फक्त त्याचाच वर्ग वापरा
function rpInit() {
  if (!currentUser) return;
  var wrap = document.getElementById('rp_classDivWrap');
  var note = document.getElementById('rp_teacherClassNote');
  if (currentUser.role === 'teacher') {
    if (wrap) wrap.style.display = 'none';
    if (note) {
      note.style.display = 'block';
      note.textContent = '👩‍🏫 आपला वर्ग: ' + (currentUser.iyatta||'—') + ' - ' + (currentUser.tukdi||'—') + ' — फक्त आपल्याच वर्गाचा रिपोर्ट तयार होईल.';
    }
  } else {
    if (wrap) wrap.style.display = '';
    if (note) note.style.display = 'none';
  }
}

// "सर्व" चेकबॉक्स — त्या गटातील सर्व चेकबॉक्स एकाच वेळी टिक/अनटिक करा
function rpToggleAll(group, cb) {
  var items = document.querySelectorAll('.rp-' + group + '-item');
  items.forEach(function(it) { it.checked = cb.checked; });
}

function rpGetSelectedValues(group) {
  var items = document.querySelectorAll('.rp-' + group + '-item');
  var vals = [];
  items.forEach(function(it) { if (it.checked) vals.push(it.value); });
  return vals;
}

// निवडलेले Column Fields — क्रम-क्रमांकानुसार क्रमवारीत
function rpGetSelectedFields() {
  var rows = document.querySelectorAll('.rp-field-row');
  var out = [];
  rows.forEach(function(row) {
    var chk = row.querySelector('.rp-field-chk');
    var ord = row.querySelector('.rp-field-order');
    if (chk && chk.checked) {
      out.push({ key: chk.dataset.key, label: chk.dataset.label, order: parseFloat(ord.value) || 999 });
    }
  });
  out.sort(function(a, b) { return a.order - b.order; });
  return out;
}

// संपूर्ण शाळेची विद्यार्थी यादी मिळवा — Cache असल्यास तीच वापरा, नाहीतर Server वरून आणा
function rpEnsureStudents(cb) {
  if (studentCache.loaded && studentCache.data.length > 0) { cb(studentCache.data); return; }
  var statusEl = document.getElementById('rp_status');
  if (statusEl) statusEl.textContent = '⏳ विद्यार्थी माहिती Load होत आहे...';
  fetchRequest({action:'getAll'}, function(r) {
    if (r && r.status === 'ok' && Array.isArray(r.data)) {
      studentCache.data = r.data;
      studentCache.loaded = true;
      studentCache.loadedAt = new Date();
      buildCacheIndex();
      saveCacheToStorage();
      updateCacheStatusBar();
      cb(r.data);
    } else {
      if (statusEl) statusEl.textContent = '❌ विद्यार्थी माहिती Load करता आली नाही. URL/Internet तपासा.';
      cb([]);
    }
  });
}

// सर्व वर्गांची Fees माहिती (regNo नुसार सर्वात अलीकडची cumulative नोंद) मिळवा — फी फिल्टर/कॉलमसाठी
function rpEnsureFees(cb) {
  var statusEl = document.getElementById('rp_status');
  if (statusEl) statusEl.textContent = '⏳ फी माहिती Load होत आहे...';
  jsonpRequest({action:'getFees'}, function(r) {
    var total = (r && r.totalFeePerStudent) || 0;
    var map = {};
    if (r && r.status === 'ok' && Array.isArray(r.data)) {
      // doGetFees आधीच नवीन-ते-जुने क्रमाने पाठवते — त्यामुळे प्रत्येक regNo ची पहिली भेटलेली नोंद = सर्वात अलीकडची
      r.data.forEach(function(f) {
        var key = String(f.regNo || '').trim().toLowerCase();
        if (key && !map[key]) map[key] = f;
      });
    }
    cb(map, total);
  });
}

// मुली प्रथम / मुलं प्रथम / नावानुसार / जसे आहे तसे — क्रमवारी
function rpSortStudents(list, order) {
  function byReg(a, b) { return String(a.regNo||'').localeCompare(String(b.regNo||''), undefined, {numeric:true}); }
  function byName(a, b) { return String(a.firstName||'').localeCompare(String(b.firstName||''), 'mr'); }
  // Roll No. क्रमाने — संख्यात्मक (1,2,10 — 1,10,2 नव्हे); रिकामा Roll No. शेवटी; समान असल्यास Reg No नुसार
  if (order === 'rollno') {
    var allRn = list.slice();
    allRn.sort(function(a, b) {
      var ra = parseFloat(a.rollNo), rb = parseFloat(b.rollNo);
      var ea = isNaN(ra), eb = isNaN(rb);
      if (ea && eb) return byReg(a, b);
      if (ea) return 1;
      if (eb) return -1;
      return (ra - rb) || byReg(a, b);
    });
    return allRn;
  }
  if (order === 'name') { var allN = list.slice(); allN.sort(byName); return allN; }
  if (order === 'girlsfirst' || order === 'boysfirst') {
    var girls = list.filter(function(s){ return (s.gender||'').toLowerCase()==='female'; }).sort(byReg);
    var boys  = list.filter(function(s){ return (s.gender||'').toLowerCase()==='male'; }).sort(byReg);
    var others= list.filter(function(s){ var g=(s.gender||'').toLowerCase(); return g!=='female'&&g!=='male'; }).sort(byReg);
    return order === 'girlsfirst' ? girls.concat(boys, others) : boys.concat(girls, others);
  }
  var allR = list.slice(); allR.sort(byReg); return allR;
}

// वर्ग/तुकडी क्रमवारीसाठी (5th..10th, अ..आय)
var RP_CLASS_ORDER = ['5th','6th','7th','8th','9th','10th'];
var RP_TUKDI_ORDER = ['अ','ब','क','ड','इ','फ','ग','ह','आय'];
function rpClassSortKey(c) { var i = RP_CLASS_ORDER.indexOf(c); return i === -1 ? 99 : i; }
function rpTukdiSortKey(t) { var i = RP_TUKDI_ORDER.indexOf(t); return i === -1 ? 99 : i; }

// विद्यार्थ्यांना प्रत्यक्ष वर्ग+तुकडी नुसार गट करा — PDF मध्ये प्रत्येक गट नवीन पानावर सुरू होईल
function rpGroupByClass(rows, sortOrder) {
  var map = {};
  rows.forEach(function(s) {
    var key = (s.iyatta||'') + '||' + (s.tukdi||'');
    if (!map[key]) map[key] = { iyatta: s.iyatta||'', tukdi: s.tukdi||'', rows: [] };
    map[key].rows.push(s);
  });
  var groups = Object.keys(map).map(function(k){ return map[k]; });
  groups.sort(function(a, b) {
    var d = rpClassSortKey(a.iyatta) - rpClassSortKey(b.iyatta);
    return d !== 0 ? d : (rpTukdiSortKey(a.tukdi) - rpTukdiSortKey(b.tukdi));
  });
  groups.forEach(function(g) { g.rows = rpSortStudents(g.rows, sortOrder); });
  return groups;
}

function rpFieldValue(s, key) {
  if (key === 'dob') return fmtDate(s.dob);
  return s[key] != null ? s[key] : '';
}

function rpGenerate() {
  var statusEl = document.getElementById('rp_status');
  var pdfBtn = document.getElementById('rp_pdfBtn');
  var isTeacher = currentUser && currentUser.role === 'teacher';
  var selClasses, selTukdis;

  if (isTeacher) {
    selClasses = [currentUser.iyatta || ''];
    selTukdis = [currentUser.tukdi || ''];
  } else {
    selClasses = rpGetSelectedValues('class');
    selTukdis = rpGetSelectedValues('tukdi');
    if (!selClasses.length || !selTukdis.length) {
      statusEl.textContent = '⚠️ किमान एक वर्ग व एक तुकडी निवडा (किंवा "सर्व" टिक करा).';
      return;
    }
  }

  var fields = rpGetSelectedFields();
  if (!fields.length) { statusEl.textContent = '⚠️ किमान एक Column Field निवडा.'; return; }

  var sortOrder = document.getElementById('rp_sortOrder').value;
  var hasFeePaidFilter = fields.some(function(f){ return f.key === 'feePaidFilter'; });
  var hasFeeDueFilter  = fields.some(function(f){ return f.key === 'feeDueFilter'; });
  var needsFees = hasFeePaidFilter || hasFeeDueFilter;

  statusEl.textContent = '⏳ यादी तयार होत आहे...';
  pdfBtn.disabled = true;

  rpEnsureStudents(function(all) {
    var rows = all.filter(function(s) {
      return selClasses.indexOf(String(s.iyatta||'').trim()) !== -1 &&
             selTukdis.indexOf(String(s.tukdi||'').trim()) !== -1;
    });

    function finish(finalRows) {
      var groups = rpGroupByClass(finalRows, sortOrder);
      rptLastGroups = groups;
      rptLastFields = fields;
      rpRenderPreview(groups, fields);

      if (!finalRows.length) {
        statusEl.textContent = '⚠️ या निवडीनुसार एकही विद्यार्थी सापडला नाही.';
        pdfBtn.disabled = true;
      } else {
        statusEl.textContent = '✅ एकूण ' + finalRows.length + ' विद्यार्थी सापडले (' + groups.length + ' वर्ग/तुकडी गट).';
        pdfBtn.disabled = false;
      }
    }

    if (!needsFees) { finish(rows); return; }

    rpEnsureFees(function(feeMap, totalFee) {
      var merged = rows.map(function(s) {
        var key = String(s.regNo||'').trim().toLowerCase();
        var f = feeMap[key];
        var copy = {};
        for (var k in s) copy[k] = s[k];
        copy.feePaid = f ? (parseFloat(f.feePaid)||0) : 0;
        // सध्याच्या (Maintenance मध्ये Super/Master ने ठरवलेल्या) चालू एकूण फी नुसार थकीत रक्कम नेहमी ताजी काढतो
        copy.feePending = Math.max(0, totalFee - copy.feePaid);
        // दोन्ही चेकबॉक्ससाठी कॉलममध्ये जमा रक्कम (₹) दाखवायची आहे
        copy.feePaidFilter = copy.feePaid;
        copy.feeDueFilter = copy.feePaid;
        return copy;
      });
      // दोन्ही एकाच वेळी टिक असल्यास — कुठलाही एक फिल्टर न लावता सर्व विद्यार्थी दाखवतो (दोन्ही कॉलमसह)
      if (hasFeePaidFilter && !hasFeeDueFilter) merged = merged.filter(function(s){ return s.feePaid > 0; });
      else if (hasFeeDueFilter && !hasFeePaidFilter) merged = merged.filter(function(s){ return s.feePending > 0; });
      finish(merged);
    });
  });
}

function rpRenderPreview(groups, fields) {
  var headers = ['अ.क्र.'].concat(fields.map(function(f){ return f.label; }));
  document.getElementById('rp_theadRow').innerHTML = headers.map(function(h){ return '<th>'+h+'</th>'; }).join('');
  var tbody = document.getElementById('rp_tbody');

  var totalRows = 0;
  groups.forEach(function(g){ totalRows += g.rows.length; });
  if (!totalRows) {
    tbody.innerHTML = '<tr><td colspan="'+headers.length+'">कोणताही विद्यार्थी सापडला नाही.</td></tr>';
    document.getElementById('rp_resultTitle').textContent = 'रिपोर्ट';
    return;
  }

  var html = '';
  var serial = 0;
  groups.forEach(function(g) {
    html += '<tr style="background:rgba(212,144,42,.15)"><td colspan="'+headers.length+'" style="font-weight:800;color:var(--gold2)">🏫 वर्ग: '
      + escRpHtml(g.iyatta) + (g.tukdi ? (' - ' + escRpHtml(g.tukdi)) : '') + ' (' + g.rows.length + ' विद्यार्थी)</td></tr>';
    g.rows.forEach(function(s) {
      serial++;
      var cells = fields.map(function(f){ return '<td>'+escRpHtml(rpFieldValue(s, f.key))+'</td>'; }).join('');
      html += '<tr><td>'+serial+'</td>'+cells+'</tr>';
    });
  });
  tbody.innerHTML = html;
  document.getElementById('rp_resultTitle').textContent = '📑 रिपोर्ट — एकूण ' + totalRows + ' विद्यार्थी';
}

// ===== A4 PDF Export — Portrait/Landscape निवडीनुसार, प्रत्येक वर्ग/तुकडी नवीन पानावर, Kokila फॉन्ट प्राधान्याने =====
function rpExportPDF() {
  if (!rptLastGroups || !rptLastGroups.length) return;
  var btn = document.getElementById('rp_pdfBtn');
  var origTxt = btn.textContent;
  btn.disabled = true;
  btn.textContent = '⏳ PDF तयार होत आहे...';

  var fields = rptLastFields;
  var orientation = document.getElementById('rp_orientation').value; // portrait | landscape
  var purpose = (document.getElementById('rp_purpose').value || '').trim() || 'विद्यार्थी यादी';
  var pdfW = orientation === 'landscape' ? 297 : 210;
  var pdfH = orientation === 'landscape' ? 210 : 297;
  var today = todayDate();

  var headers = ['अ.क्र.'].concat(fields.map(function(f){ return f.label; }));
  var hasWideField = fields.some(function(f){ return f.key === 'address'; });
  var ROWS_PER_PAGE = orientation === 'landscape'
    ? (hasWideField ? 26 : 34)
    : (hasWideField ? 20 : (headers.length >= 8 ? 24 : 30));

  var container = document.createElement('div');
  container.style.cssText = 'position:fixed;left:-99999px;top:0;';
  document.body.appendChild(container);

  var pageDivs = [];
  var thStyle = 'background:#1a2a4a;color:#fff;padding:2mm;border:0.3mm solid #888;text-align:left;font-size:8.5pt';
  var tdStyle = 'padding:1.6mm 2mm;border:0.3mm solid #ccc;font-size:8.5pt';

  rptLastGroups.forEach(function(g) {
    var groupLabel = 'वर्ग: ' + (g.iyatta||'—') + (g.tukdi ? (' — तुकडी: ' + g.tukdi) : '');
    var chunks = [];
    for (var i = 0; i < g.rows.length; i += ROWS_PER_PAGE) chunks.push(g.rows.slice(i, i + ROWS_PER_PAGE));
    if (!chunks.length) chunks = [[]];

    chunks.forEach(function(chunk, ci) {
      var headCells = headers.map(function(h){ return '<th style="'+thStyle+'">'+h+'</th>'; }).join('');
      var bodyRows = chunk.map(function(s, i2) {
        var idx = ci * ROWS_PER_PAGE + i2 + 1;
        var cells = '<td style="'+tdStyle+'">'+idx+'</td>' + fields.map(function(f) {
          return '<td style="'+tdStyle+'">'+escRpHtml(rpFieldValue(s, f.key))+'</td>';
        }).join('');
        return '<tr>'+cells+'</tr>';
      }).join('');

      var pageDiv = document.createElement('div');
      pageDiv.style.cssText = 'width:'+pdfW+'mm;min-height:'+pdfH+'mm;padding:12mm;box-sizing:border-box;background:#fff;'
        + 'font-family:"Kokila","Noto Sans Devanagari","Mukta",sans-serif;color:#111;position:relative';
      pageDiv.innerHTML =
        '<div style="text-align:center;margin-bottom:4mm">'
          + '<div style="font-size:16pt;font-weight:800;color:#1a2a4a">श्री. गो. से. हायस्कूल, पाचोरा</div>'
          + '<div style="font-size:10.5pt;font-weight:700;margin-top:1mm">'+escRpHtml(purpose)+'</div>'
          + '<div style="font-size:10pt;font-weight:700;margin-top:1mm;color:#7a4a1a">'+escRpHtml(groupLabel)+'</div>'
          + '<div style="font-size:8pt;color:#555;margin-top:1mm">दिनांक: '+today+' &nbsp;|&nbsp; पान '+(ci+1)+'/'+chunks.length+' (याच वर्गाचे) &nbsp;|&nbsp; या वर्गात एकूण: '+g.rows.length+'</div>'
        + '</div>'
        + '<table style="width:100%;border-collapse:collapse"><thead><tr>'+headCells+'</tr></thead><tbody>'+bodyRows+'</tbody></table>'
        + '<div style="margin-top:6mm;text-align:center;font-size:6.5pt;color:#999;border-top:0.3mm solid #ccc;padding-top:2mm">'
          + 'Shri. Govindrao Sakseria High School, Pachora | Software Development by Tonape sir (SGS Highschool, Pachora)'
        + '</div>';
      container.appendChild(pageDiv);
      pageDivs.push(pageDiv);
    });
  });

  var doc = null;
  var idx = 0;
  function finishExport(err) {
    if (container.parentNode) container.parentNode.removeChild(container);
    btn.disabled = false;
    btn.textContent = origTxt;
    if (err) { alert('❌ PDF तयार करताना त्रुटी: ' + err.message); return; }
    var fname = 'Report_' + new Date().toISOString().slice(0,10) + '.pdf';
    doc.save(fname);
  }
  function renderNext() {
    if (idx >= pageDivs.length) { finishExport(null); return; }
    html2canvas(pageDivs[idx], { scale: 2.5, useCORS: true, allowTaint: true, backgroundColor: '#ffffff', logging: false })
      .then(function(canvas) {
        var cw = canvas.width, ch = canvas.height;
        var pageAspect = pdfW / pdfH, imgAspect = cw / ch;
        var imgW, imgH, offsetX = 0, offsetY = 0;
        if (imgAspect > pageAspect) { imgW = pdfW; imgH = pdfW / imgAspect; }
        else { imgH = pdfH; imgW = pdfH * imgAspect; offsetX = (pdfW - imgW) / 2; }
        var imgData = canvas.toDataURL('image/jpeg', 0.95);
        if (!doc) doc = new window.jspdf.jsPDF({ orientation: orientation, unit: 'mm', format: 'a4', compress: true });
        else doc.addPage('a4', orientation);
        doc.addImage(imgData, 'JPEG', offsetX, offsetY, imgW, imgH);
        idx++;
        renderNext();
      })
      .catch(function(err) { finishExport(err); });
  }
  // ===== पहिल्या पानाचा फॉन्ट/आकार चुकीचा (मोठा/वेगळा) येण्याचे कारण: Devanagari वेब-फॉन्ट (Noto Sans/Mukta)
  //       html2canvas च्या पहिल्या capture च्या आधी पूर्ण Load झालेला नसतो — दुसऱ्या पानापर्यंत तो Load होऊन
  //       बरोबर दिसतो. त्यामुळे सर्व फॉन्ट पूर्ण Load झाल्याची खात्री करूनच capture सुरू करतो. =====
  function startRenderingWhenFontsReady() {
    function go() { requestAnimationFrame(function(){ requestAnimationFrame(renderNext); }); }
    if (document.fonts && document.fonts.ready) {
      Promise.all([
        document.fonts.load('400 12pt "Noto Sans Devanagari"'),
        document.fonts.load('700 16pt "Noto Sans Devanagari"'),
        document.fonts.load('400 12pt "Mukta"'),
        document.fonts.load('700 16pt "Mukta"'),
        document.fonts.ready
      ]).then(go).catch(go);
    } else {
      go();
    }
  }
  startRenderingWhenFontsReady();
}
function showSaveError(msg){
  showSaveNotif('❌','Error!','','',msg||'Save झाले नाही.');
  document.getElementById('sgsTitle').style.color='#8a1a1a';
  document.getElementById('sgsNotif').style.borderTop='4px solid #cc2222';
}
function closeSaveNotif(){
  clearTimeout(window._sgsNT);
  var b=document.getElementById('sgsNotif');
  b.classList.remove('show');
  setTimeout(function(){
    b.style.display='none';
    document.getElementById('sgsNotifBg').style.display='none';
  },220);
}

// =====================================================================
// V19.35 — Dashboard: "आज कोणी हजेरी भरली नाही" (Super Master / Master)
// =====================================================================
function mstLoadAttendancePending(done) {
  var el = document.getElementById('mst_attPending');
  var digEl = document.getElementById('digest_att');
  var hdrPill = document.getElementById('dashAttSummaryBadge');
  if (!el) { if (typeof done === 'function') done(); return; }
  el.innerHTML = '⏳ Load होत आहे...';
  swrRequest('mstAttPending:' + isoToday(), {action:'getAttendancePending', requesterRole: currentUser.role}, function(r) {
    if (!r || r.status !== 'ok') { el.innerHTML = '❌ ' + ((r && r.message) || 'Load Failed'); return; }
    var html = '';
    if (r.isSunday) html += '<div class="ds-banner">🏖️ आज रविवार / सुट्टी आहे — नियमित हजेरी अपेक्षित नाही.</div>';
    var total = r.totalExpected || 0;
    var doneList = Array.isArray(r.done) ? r.done : [];
    var pendList = Array.isArray(r.pending) ? r.pending : [];
    if (digEl) {
      digEl.textContent = r.isSunday ? 'आज सुट्टी' : (pendList.length + ' वर्ग');
      digEl.className = 'digest-val ' + (r.isSunday ? 'is-gold' : (pendList.length > 0 ? 'is-gold' : 'is-ok'));
    }
    if (hdrPill) {
      hdrPill.style.display = 'inline-block';
      hdrPill.textContent = 'पूर्ण: ' + doneList.length + '/' + total + ' | बाकी: ' + pendList.length;
    }
    html += '<div style="margin-bottom:10px;font-size:13.5px"><b>' + doneList.length + '</b> / ' + total + ' वर्ग-शिक्षकांनी हजेरी भरली' +
      (pendList.length ? ' — <span style="color:#ff9a9a;font-weight:800">' + pendList.length + ' बाकी</span>' : ' <span style="color:#7ef7a0;font-weight:700">🎉 सर्व पूर्ण</span>') + '</div>';
    if (pendList.length) {
      html += pendList.map(function(t) {
        var clsLbl = ((typeof classToMr === 'function' ? classToMr(t.iyatta) : t.iyatta) + ' ' + (t.tukdi || '')).trim();
        var m = 'नमस्कार ' + t.label + ', ' + clsLbl + ' ची आजची हजेरी अजून भरलेली नाही. कृपया लवकर भरावी. — श्री. गो. से. हायस्कूल, पाचोरा';
        var hasNo = !!telHref(t.mobile || '');
        return '<div class="att-pending-row">' +
          '<div><div style="color:var(--gold2);font-weight:700;font-size:13.5px">⏳ ' + escRpHtml(clsLbl) + '</div>' +
          '<div style="font-size:12px;opacity:.82">' + escRpHtml(t.label || 'वर्ग शिक्षक') + ' <span style="opacity:.65">(' + escRpHtml(t.username) + ')</span>' +
          (hasNo ? ' • 📞 ' + escRpHtml(t.mobile) : '') + '</div></div>' +
          '<div style="display:flex;gap:6px;align-items:center">' +
          (hasNo ? '<a class="btn btn-blue btn-sm" style="text-decoration:none" href="' + telHref(t.mobile) + '">📞 कॉल</a>' : '') +
          '<a class="btn btn-green btn-sm" style="text-decoration:none" href="' + waHref(hasNo ? t.mobile : '', m) + '" target="_blank" rel="noopener">📲 आठवण</a>' +
          '</div></div>';
      }).join('');
      var all = 'नमस्कार, आजची हजेरी अजून भरलेली नाही अशा वर्गांचे शिक्षक: ' + pendList.map(function(t){ return t.iyatta + ' ' + t.tukdi + ' (' + t.label + ')'; }).join(', ') + '. कृपया हजेरी भरावी. — श्री. गो. से. हायस्कूल, पाचोरा';
      html += '<div style="margin-top:8px"><a class="btn btn-green btn-sm" style="text-decoration:none" href="' + waHref('', all) + '" target="_blank" rel="noopener">📲 एकत्र संदेश (शिक्षक Group साठी)</a></div>';
    }
    if (doneList.length) {
      html += '<details style="margin-top:10px"><summary style="cursor:pointer;color:#7ef7a0;font-weight:700">✅ हजेरी भरलेले (' + doneList.length + ')</summary>' +
        doneList.map(function(t) {
          var clsLbl = ((typeof classToMr === 'function' ? classToMr(t.iyatta) : t.iyatta) + ' ' + (t.tukdi || '')).trim();
          return '<div style="margin:4px 0 0 14px;font-size:12.5px">✅ ' + escRpHtml(clsLbl) + ' — ' + escRpHtml(t.label) + (t.time ? ' <span style="opacity:.65">(' + escRpHtml(String(t.time)) + ')</span>' : '') + '</div>';
        }).join('') + '</details>';
    }
    if (r.unassigned && r.unassigned.length) {
      html += '<div style="margin-top:10px;font-size:12px;color:#ff9a9a">⚠️ या वर्गांना वर्ग-शिक्षक (User) नेमलेला नाही: ' +
        r.unassigned.map(function(c){ return escRpHtml((typeof classToMr === 'function' ? classToMr(c.iyatta) : c.iyatta) + ' ' + (c.tukdi || '')); }).join(', ') + '</div>';
    }
    el.innerHTML = html;
  }, {onSettled: done});
}

// =====================================================================
// V19.35 — Super Master Admin पान: थकबाकी यादी, वर्ग-बढती, Backup
// =====================================================================
function saLoadAll() {
  saLoadYear();
  saLoadSizes();
  saLoadSecurity();
  saLoadBackupStatus();
  promoLoadPreview();
}

// ---------- थकबाकी (बाकी-फी) यादी — शाळा-व्यापी ----------
var saPendingData = null;
function saLoadPendingFees() {
  var st = document.getElementById('sa_pfStatus');
  var tbody = document.getElementById('sa_pfTbody');
  st.textContent = '⏳ Load होत आहे...';
  jsonpRequest({action:'getPendingFeesAll', requesterRole: currentUser.role, nocache: '1'}, function(r) {
    if (!r || r.status !== 'ok') { st.textContent = '❌ ' + ((r && r.message) || 'Load Failed'); return; }
    saPendingData = r;
    document.getElementById('sa_pfXlsBtn').disabled = !r.data.length;
    document.getElementById('sa_pfPdfBtn').disabled = !r.data.length;
    document.getElementById('sa_pfSummary').innerHTML =
      'एकूण फी (प्रति विद्यार्थी): <b>₹' + r.totalFee + '</b> &nbsp;|&nbsp; थकबाकीदार: <b style="color:#c02020">' + r.summary.pendingCount + '</b> / ' + r.summary.totalStudents +
      ' &nbsp;|&nbsp; एकूण थकबाकी: <b style="color:#c02020">₹' + r.summary.pendingTotal + '</b> &nbsp;|&nbsp; एकूण जमा: <b>₹' + r.summary.collectedTotal + '</b>';
    st.textContent = r.data.length ? '' : '🎉 कोणत्याही विद्यार्थ्याची फी बाकी नाही.';
    tbody.innerHTML = r.data.map(function(x, i) {
      var msg = 'नमस्कार, श्री. गो. से. हायस्कूल, पाचोरा कडून सूचना: आपला पाल्य ' + x.fullName + ' (' + (x.iyatta||'') + ' ' + (x.tukdi||'') + ') याची शालेय फी ₹' + x.pending + ' बाकी आहे. कृपया लवकरात लवकर भरावी. धन्यवाद.';
      var wa = waHref(x.mobile, msg);
      return '<tr><td>' + (i+1) + '</td><td>' + escRpHtml(x.fullName) + '</td><td>' + escRpHtml((x.iyatta||'') + ' ' + (x.tukdi||'')) + '</td><td>' + escRpHtml(x.rollNo) +
        '</td><td>₹' + x.paid + '</td><td>' + (x.opening ? '₹' + x.opening : '—') + '</td><td style="color:#c02020;font-weight:700">₹' + x.pending + '</td><td>' + escRpHtml(x.mobile) + '</td>' +
        '<td>' + (wa ? '<a href="' + wa + '" target="_blank" rel="noopener" style="color:#7be08a;text-decoration:none">📲 आठवण</a>' : '<span style="opacity:.5">नंबर नाही</span>') + '</td></tr>';
    }).join('');
  });
}

function saExportPendingXlsx() {
  if (!saPendingData || !saPendingData.data.length) return;
  var rows = saPendingData.data.map(function(x, i) {
    return {'अ.क्र.': i+1, 'नाव': x.fullName, 'वर्ग': x.iyatta, 'तुकडी': x.tukdi, 'Roll No': x.rollNo, 'Reg No': x.regNo,
      'एकूण फी': saPendingData.totalFee, 'जमा': x.paid, 'मागील वर्षाची बाकी': x.opening || 0, 'एकूण बाकी': x.pending, 'शेवटची जमा तारीख': x.lastPaidDate, 'मोबाईल': x.mobile};
  });
  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'थकबाकी');
  XLSX.writeFile(wb, 'Pending_Fees_' + new Date().toISOString().slice(0,10) + '.xlsx');
}

function saExportPendingPdf() {
  if (!saPendingData || !saPendingData.data.length) return;
  var btn = document.getElementById('sa_pfPdfBtn');
  var orig = btn.textContent;
  btn.disabled = true; btn.textContent = '⏳ PDF तयार होत आहे...';
  var data = saPendingData.data, ROWS = 30, pdfW = 210, pdfH = 297;
  var container = document.createElement('div');
  container.style.cssText = 'position:fixed;left:-99999px;top:0;';
  document.body.appendChild(container);
  var thS = 'background:#1a2a4a;color:#fff;padding:2mm;border:0.3mm solid #888;text-align:left;font-size:8.5pt';
  var tdS = 'padding:1.6mm 2mm;border:0.3mm solid #ccc;font-size:8.5pt';
  var pages = [], nPages = Math.ceil(data.length / ROWS);
  for (var p = 0; p < nPages; p++) {
    var chunk = data.slice(p * ROWS, (p+1) * ROWS);
    var body = chunk.map(function(x, i) {
      return '<tr><td style="'+tdS+'">'+(p*ROWS+i+1)+'</td><td style="'+tdS+'">'+escRpHtml(x.fullName)+'</td><td style="'+tdS+'">'+escRpHtml((x.iyatta||'')+' '+(x.tukdi||''))+'</td><td style="'+tdS+'">'+escRpHtml(x.rollNo)+
        '</td><td style="'+tdS+'">₹'+x.paid+'</td><td style="'+tdS+'">'+(x.opening?'₹'+x.opening:'—')+'</td><td style="'+tdS+';font-weight:700">₹'+x.pending+'</td><td style="'+tdS+'">'+escRpHtml(x.mobile)+'</td></tr>';
    }).join('');
    var div = document.createElement('div');
    div.style.cssText = 'width:'+pdfW+'mm;min-height:'+pdfH+'mm;padding:12mm;box-sizing:border-box;background:#fff;font-family:"Kokila","Noto Sans Devanagari","Mukta",sans-serif;color:#111';
    div.innerHTML = '<div style="text-align:center;margin-bottom:4mm"><div style="font-size:16pt;font-weight:800;color:#1a2a4a">श्री. गो. से. हायस्कूल, पाचोरा</div>' +
      '<div style="font-size:11pt;font-weight:700;margin-top:1mm">फी थकबाकी यादी (सर्वाधिक थकबाकी प्रथम) — एकूण फी ₹'+saPendingData.totalFee+'</div>' +
      '<div style="font-size:8pt;color:#555;margin-top:1mm">दिनांक: '+todayDate()+' | थकबाकीदार: '+saPendingData.summary.pendingCount+' | एकूण थकबाकी: ₹'+saPendingData.summary.pendingTotal+' | पान '+(p+1)+'/'+nPages+'</div></div>' +
      '<table style="width:100%;border-collapse:collapse"><thead><tr>' +
      ['अ.क्र.','नाव','वर्ग','Roll','जमा','मागील','एकूण बाकी','मोबाईल'].map(function(h){ return '<th style="'+thS+'">'+h+'</th>'; }).join('') +
      '</tr></thead><tbody>'+body+'</tbody></table>';
    container.appendChild(div); pages.push(div);
  }
  var doc = null, idx = 0;
  function done(err) {
    if (container.parentNode) container.parentNode.removeChild(container);
    btn.disabled = false; btn.textContent = orig;
    if (err) { alert('❌ PDF त्रुटी: ' + err.message); return; }
    doc.save('Pending_Fees_' + new Date().toISOString().slice(0,10) + '.pdf');
  }
  function renderNext() {
    if (idx >= pages.length) { done(null); return; }
    html2canvas(pages[idx], { scale: 2.5, useCORS: true, backgroundColor: '#ffffff', logging: false }).then(function(canvas) {
      var asp = canvas.width / canvas.height, w = pdfW, h = pdfW / asp;
      if (h > pdfH) { h = pdfH; w = pdfH * asp; }
      if (!doc) doc = new window.jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      else doc.addPage('a4', 'portrait');
      doc.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', (pdfW - w) / 2, 0, w, h);
      idx++; renderNext();
    }).catch(done);
  }
  var go = function() { requestAnimationFrame(function(){ requestAnimationFrame(renderNext); }); };
  if (document.fonts && document.fonts.ready) {
    Promise.all([document.fonts.load('400 12pt "Noto Sans Devanagari"'), document.fonts.load('700 12pt "Noto Sans Devanagari"'), document.fonts.ready]).then(go).catch(go);
  } else go();
}

// ---------- वर्ग-बढती (Promotion) ----------
var promoState = null;
function promoLoadPreview() {
  var box = document.getElementById('sa_promoRows');
  var st = document.getElementById('sa_promoStatus');
  box.innerHTML = '⏳ Load होत आहे...';
  jsonpRequest({action:'previewPromotion', requesterRole: currentUser.role}, function(r) {
    if (!r || r.status !== 'ok') { box.innerHTML = '❌ ' + ((r && r.message) || 'Load Failed'); return; }
    promoState = r;
    try { saFillCleanup(r); } catch (e) {}
    var opts = '<option value="">— बढती नाही —</option>' + r.classOrder.map(function(c){ return '<option>' + c + '</option>'; }).join('');
    box.innerHTML = r.classes.map(function(c, i) {
      return '<div class="frow" style="gap:10px;align-items:center;margin-bottom:6px">' +
        '<div style="min-width:150px"><b>' + escRpHtml(c.iyatta) + '</b> <span style="opacity:.7">(' + c.count + ' विद्यार्थी)</span></div>' +
        '<div>➜</div><select class="promo-target" data-from="' + escRpHtml(c.iyatta) + '" style="padding:6px 10px;border-radius:var(--r);border:1.5px solid var(--pb);background:var(--peach);font-family:inherit">' +
        opts + '</select></div>';
    }).join('') || 'विद्यार्थी सापडले नाहीत.';
    // सुचवलेला पुढचा वर्ग आधीच निवडा; 10th ला (शेवटचा वर्ग) बढती नाही — LC चा विषय
    box.querySelectorAll('.promo-target').forEach(function(sel) {
      var c = r.classes.filter(function(x){ return x.iyatta === sel.getAttribute('data-from'); })[0];
      if (c && c.suggestedNext) sel.value = c.suggestedNext;
    });
    var rb = document.getElementById('sa_promoBatches');
    rb.innerHTML = (r.recentBatches && r.recentBatches.length) ? ('<b style="font-size:13px">↩️ अलीकडील बढती (Undo साठी)</b><br>' +
      r.recentBatches.map(function(b) {
        return '<div style="margin-top:6px">' + escRpHtml(String(b.time)) + ' — ' + b.count + ' विद्यार्थी (' + escRpHtml(b.by||'') + ') ' +
          '<button class="btn btn-orange btn-sm" onclick="promoUndo(\'' + escRpHtml(b.batchId) + '\')">↩️ Undo</button></div>';
      }).join('')) : '';
  });
}

function promoRun() {
  var st = document.getElementById('sa_promoStatus');
  var newYear = document.getElementById('sa_promoYear').value.trim();
  var confirmTxt = document.getElementById('sa_promoConfirm').value.trim();
  var map = {}, n = 0, total = 0;
  document.querySelectorAll('.promo-target').forEach(function(sel) {
    if (sel.value) {
      var from = sel.getAttribute('data-from');
      map[from] = sel.value; n++;
      var c = (promoState.classes || []).filter(function(x){ return x.iyatta === from; })[0];
      if (c) total += c.count;
    }
  });
  if (!/^\d{4}-\d{2}$/.test(newYear)) { st.textContent = '⚠️ नवीन शैक्षणिक वर्ष 2027-28 या स्वरूपात टाका.'; return; }
  if (!n) { st.textContent = '⚠️ किमान एका वर्गाला बढती द्या.'; return; }
  if (confirmTxt !== 'PROMOTE') { st.textContent = '⚠️ खात्रीसाठी खालील चौकटीत PROMOTE टाइप करा.'; return; }
  if (!confirm('एकूण ' + total + ' विद्यार्थ्यांना पुढच्या वर्गात हलवायचे? (नवीन वर्ष: ' + newYear + ')\n\nबढतीपूर्वी Students चा Backup आधी घेतला जाईल व तपासला जाईल (अयशस्वी झाल्यास बढती होणार नाही); Undo करता येईल.')) return;
  st.textContent = '⏳ बढती चालू आहे — कृपया थांबा, पान बंद करू नका...';
  smartSave({action:'promoteStudents', mapJson: JSON.stringify(map), newAcYear: newYear, confirm: 'PROMOTE',
    requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    if (r && r.status === 'ok') {
      var det = (r.extra && r.extra.perClass) ? Object.keys(r.extra.perClass).map(function(k){ return k + ': ' + r.extra.perClass[k]; }).join(', ') : '';
      st.textContent = '✅ ' + r.count + ' विद्यार्थ्यांना बढती मिळाली. ' + det + ' ' + ayBackupText(r.extra);
      document.getElementById('sa_promoConfirm').value = '';
      try { clearStudentCache(); } catch (e) {}
      promoLoadPreview();
    } else {
      st.textContent = '❌ ' + ((r && r.message) || 'Failed');
    }
  });
}

function promoUndo(batchId) {
  if (!confirm('ही बढती Undo करायची? (नंतर पुन्हा हलवलेल्या विद्यार्थ्यांना हात लावला जाणार नाही)')) return;
  var st = document.getElementById('sa_promoStatus');
  st.textContent = '⏳ Undo चालू आहे...';
  smartSave({action:'undoPromotion', batchId: batchId, requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    if (r && r.status === 'ok') {
      st.textContent = '✅ Undo झाला: ' + r.count + ' विद्यार्थी पूर्ववत' + ((r.extra && r.extra.skipped) ? ' (' + r.extra.skipped + ' वगळले — नंतर बदललेले)' : '') + '.';
      try { clearStudentCache(); } catch (e) {}
      promoLoadPreview();
    } else {
      st.textContent = '❌ ' + ((r && r.message) || 'Failed');
    }
  });
}

// ---------- आपोआप Backup ----------
function saLoadBackupStatus() {
  var el = document.getElementById('sa_bkInfo');
  el.textContent = '⏳ Load होत आहे...';
  jsonpRequest({action:'getBackupStatus', requesterRole: currentUser.role}, function(r) {
    if (!r || r.status !== 'ok') { el.textContent = '❌ ' + ((r && r.message) || 'Load Failed'); return; }
    var sched = {daily:'रोज (पहाटे ~२ वा.)', weekly:'दर रविवारी (पहाटे ~२ वा.)', off:'बंद'}[r.schedule] || r.schedule;
    var last = r.last ? ((r.last.ok ? '✅ ' : '⚠️ ') + r.last.stamp + ' — ' + (r.last.files || []).length + ' प्रत' + ((r.last.errors || []).length ? ' | त्रुटी: ' + r.last.errors.join(' | ') : '')) : 'अजून एकही Backup झालेला नाही';
    el.innerHTML = 'वेळापत्रक: <b>' + sched + '</b><br>शेवटचा Backup: ' + escRpHtml(last) + '<br><span style="opacity:.7">प्रत्येक Spreadsheet च्या शेवटच्या ' + r.keep + ' प्रती Drive मधील "SGS_Auto_Backups" फोल्डरमध्ये राहतात.</span>';
    document.getElementById('sa_bkExtra').value = r.extraIds || '';
    var em = document.getElementById('sa_bkEmail'); if (em) em.value = r.alertEmail || '';
    var warn = '';
    if (r.schedule && r.schedule !== 'off') {
      var lim = (r.schedule === 'daily' ? 36 : 8 * 24) * 3600 * 1000;
      var t = (r.last && r.last.time) ? new Date(r.last.time).getTime() : 0;
      if (!t || (Date.now() - t) > lim) warn = '<br><b style="color:#ff9a9a">⚠️ Backup वेळेवर झालेला दिसत नाही — Trigger तपासा (Editor मध्ये setupDailyBackupTrigger Run करा).</b>';
    }
    if (r.last && r.last.logArchived > 0) warn += '<br><span style="opacity:.7">शेवटच्या Backup सोबत ' + r.last.logArchived + ' जुन्या Log नोंदी Archive झाल्या.</span>';
    el.innerHTML += warn;
    if (r.schedule && document.getElementById('sa_bkMode')) document.getElementById('sa_bkMode').value = r.schedule;
    saLoadDrill();
  });
}
// ---- V19.62 (अ-७): 🔍 Backup तपासणी (restore drill) — फक्त वाचन; Super ----
function saDrillRender(last, running) {
  var el = document.getElementById('sa_drillInfo'); if (!el) return;
  if (!last) { el.innerHTML = '🔍 Backup तपासणी अजून झालेली नाही.' + (running ? ' (चालू आहे…)' : ''); return; }
  var t = new Date(last.time).getTime(), days = Math.floor((Date.now() - t) / 86400000);
  var icon = last.level === 'ok' ? '✅' : (last.level === 'warn' ? '⚠️' : '❌');
  var h = '🔍 शेवटची Backup तपासणी: ' + (days <= 0 ? 'आज' : days + ' दिवसांपूर्वी') + ' ' + icon + ' (' + last.files + ' फाइल)';
  if (days > 40) h += '<br><b style="color:#ffb0b0">⚠️ मासिक तपासणी झालेली दिसत नाही — Editor मध्ये setupRestoreDrillTrigger एकदा Run करा.</b>';
  if (last.details && last.details.length) h += '<ul class="us-tips">' + last.details.map(function(d) { return '<li>' + pmEsc(d) + '</li>'; }).join('') + '</ul>';
  h += '<span style="opacity:.85">ही तपासणी फक्त वाचन करते; Restore हाताने करायचा असेल तर RESTORE_चेकलिस्ट.md पाहा.</span>';
  el.innerHTML = h;
}
function saLoadDrill() {
  jsonpRequest({action: 'getRestoreDrill', requesterRole: currentUser.role}, function(r) {
    if (!r || r.status !== 'ok') { var el = document.getElementById('sa_drillInfo'); if (el) el.textContent = '❌ ' + friendlyMsg((r && r.message) || 'Load Failed'); return; }
    saDrillRender(r.last, r.running);
  });
}
function saRunDrill(round) {
  round = round || 1;
  var el = document.getElementById('sa_drillInfo'), btn = document.getElementById('sa_drillBtn');
  if (btn) btn.disabled = true;
  if (el) el.textContent = '⏳ Backup तपासणी चालू आहे' + (round > 1 ? ' (भाग ' + round + ')' : '') + '… (फक्त वाचन)';
  jsonpRequest({action: 'runRestoreDrill', requesterRole: currentUser.role}, function(r) {
    if (!r || r.status !== 'ok') { if (btn) btn.disabled = false; if (el) el.textContent = '❌ ' + friendlyMsg((r && r.message) || 'तपासणी अयशस्वी'); return; }
    if (!r.complete && round < 8) { saRunDrill(round + 1); return; }
    if (btn) btn.disabled = false;
    if (!r.complete) { if (el) el.textContent = '⏳ तपासणी अपूर्ण (' + r.done + '/' + r.total + ') — थोड्या वेळाने पुन्हा दाबा.'; return; }
    saDrillRender(r.last, false);
  });
}
function saRunBackupNow() {
  var st = document.getElementById('sa_bkStatus');
  st.textContent = '⏳ Backup चालू आहे (थोडा वेळ लागेल)...';
  smartSaveRaw({action:'runBackup', requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    st.textContent = (r && r.status === 'ok') ? ('✅ Backup पूर्ण — ' + r.count + ' प्रत Drive मध्ये जतन.') : ('❌ ' + ((r && r.message) || 'Failed'));
    saLoadBackupStatus();
  });
}
function saSaveBackupSchedule() {
  var st = document.getElementById('sa_bkStatus');
  st.textContent = '⏳ जतन करत आहे...';
  smartSaveRaw({action:'setBackupSchedule', mode: document.getElementById('sa_bkMode').value, extraIds: document.getElementById('sa_bkExtra').value, alertEmail: document.getElementById('sa_bkEmail').value,
    requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    st.textContent = (r && r.status === 'ok') ? '✅ Backup वेळापत्रक जतन झाले.' : ('❌ ' + ((r && r.message) || 'Failed'));
    saLoadBackupStatus();
  });
}

// =====================================================================
// V19.36 — सामान्य मदतनीस: WhatsApp दुवा व Table-PDF
// =====================================================================
function waHref(num, msg) {
  var n = (num || '').toString().replace(/[^0-9]/g, '');
  if (n.length === 11 && n.charAt(0) === '0') n = n.slice(1);
  if (n.length === 10) n = '91' + n;
  var q = '?text=' + encodeURIComponent(msg || '');
  return 'https://wa.me/' + (n.length >= 11 ? n : '') + q;
}

function exportTablePdf(opts) {
  // opts: {title, subtitle, headers[], rows[][], filename, btn}
  var btn = opts.btn, orig = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = '⏳ PDF तयार होत आहे...'; }
  var ROWS = 30, pdfW = 210, pdfH = 297;
  var container = document.createElement('div');
  container.style.cssText = 'position:fixed;left:-99999px;top:0;';
  document.body.appendChild(container);
  var thS = 'background:#1a2a4a;color:#fff;padding:2mm;border:0.3mm solid #888;text-align:left;font-size:8.5pt';
  var tdS = 'padding:1.6mm 2mm;border:0.3mm solid #ccc;font-size:8.5pt';
  var pages = [], nPages = Math.max(1, Math.ceil(opts.rows.length / ROWS));
  for (var p = 0; p < nPages; p++) {
    var chunk = opts.rows.slice(p * ROWS, (p + 1) * ROWS);
    var body = chunk.map(function(row) {
      return '<tr>' + row.map(function(c) { return '<td style="' + tdS + '">' + escRpHtml(c == null ? '' : String(c)) + '</td>'; }).join('') + '</tr>';
    }).join('');
    var div = document.createElement('div');
    div.style.cssText = 'width:' + pdfW + 'mm;min-height:' + pdfH + 'mm;padding:12mm;box-sizing:border-box;background:#fff;font-family:"Kokila","Noto Sans Devanagari","Mukta",sans-serif;color:#111';
    div.innerHTML = '<div style="text-align:center;margin-bottom:4mm"><div style="font-size:16pt;font-weight:800;color:#1a2a4a">श्री. गो. से. हायस्कूल, पाचोरा</div>' +
      '<div style="font-size:11pt;font-weight:700;margin-top:1mm">' + escRpHtml(opts.title) + '</div>' +
      '<div style="font-size:8pt;color:#555;margin-top:1mm">' + escRpHtml(opts.subtitle || '') + ' | पान ' + (p + 1) + '/' + nPages + '</div></div>' +
      '<table style="width:100%;border-collapse:collapse"><thead><tr>' + opts.headers.map(function(h) { return '<th style="' + thS + '">' + escRpHtml(h) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + body + '</tbody></table>';
    container.appendChild(div); pages.push(div);
  }
  var doc = null, idx = 0;
  function done(err) {
    if (container.parentNode) container.parentNode.removeChild(container);
    if (btn) { btn.disabled = false; btn.textContent = orig; }
    if (err) { alert('❌ PDF त्रुटी: ' + err.message); return; }
    doc.save(opts.filename);
  }
  function renderNext() {
    if (idx >= pages.length) { done(null); return; }
    html2canvas(pages[idx], { scale: 2.5, useCORS: true, backgroundColor: '#ffffff', logging: false }).then(function(canvas) {
      var asp = canvas.width / canvas.height, w = pdfW, h = pdfW / asp;
      if (h > pdfH) { h = pdfH; w = pdfH * asp; }
      if (!doc) doc = new window.jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      else doc.addPage('a4', 'portrait');
      doc.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', (pdfW - w) / 2, 0, w, h);
      idx++; renderNext();
    }).catch(done);
  }
  var go = function() { requestAnimationFrame(function() { requestAnimationFrame(renderNext); }); };
  if (document.fonts && document.fonts.ready) {
    Promise.all([document.fonts.load('400 12pt "Noto Sans Devanagari"'), document.fonts.load('700 12pt "Noto Sans Devanagari"'), document.fonts.ready]).then(go).catch(go);
  } else go();
}

// =====================================================================
// V19.36 — हजेरी विश्लेषण (Master / Super पान + वर्ग-शिक्षक Tab)
// =====================================================================
function attaMonthDefault(id) {
  var el = document.getElementById(id);
  if (el && !el.value) el.value = new Date().toISOString().slice(0, 7);
}
function attaInit() {
  attaMonthDefault('atta_month');
  attaOverview();
  var sel = document.getElementById('atta_class');
  if (!sel || sel.getAttribute('data-loaded') === '1') return;
  jsonpRequest({action: 'getClassList'}, function(r) {
    if (!r || r.status !== 'ok') { sel.innerHTML = '<option value="">वर्ग Load झाले नाहीत</option>'; return; }
    var byClass = {};
    (r.data || []).forEach(function(c) { (byClass[c.iyatta] = byClass[c.iyatta] || []).push(c.tukdi); });
    var order = ['5th', '6th', '7th', '8th', '9th', '10th'];
    var classes = Object.keys(byClass).sort(function(a, b) { var ia = order.indexOf(a), ib = order.indexOf(b); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); });
    var html = '';
    classes.forEach(function(c) {
      html += '<option value="' + escRpHtml(c) + '|">' + escRpHtml(c) + ' — सर्व तुकड्या</option>';
      byClass[c].forEach(function(t) { if (t) html += '<option value="' + escRpHtml(c) + '|' + escRpHtml(t) + '">' + escRpHtml(c) + ' ' + escRpHtml(t) + '</option>'; });
    });
    sel.innerHTML = html;
    sel.setAttribute('data-loaded', '1');
  });
}
function attaLoad() {
  var v = (document.getElementById('atta_class').value || '').split('|');
  var out = document.getElementById('atta_out');
  if (!v[0]) { out.innerHTML = '⚠️ वर्ग निवडा.'; return; }
  out.innerHTML = '⏳ विश्लेषण होत आहे...';
  jsonpRequest({action: 'getAttendanceAnalytics', iyatta: v[0], tukdi: v[1] || '', month: document.getElementById('atta_month').value,
    minRun: document.getElementById('atta_run').value, requesterRole: currentUser.role}, function(r) { attaRender('atta', r); });
}
function tchAnaInit() { attaMonthDefault('tchana_month'); }
function tchAnaLoad() {
  var out = document.getElementById('tchana_out');
  out.innerHTML = '⏳ विश्लेषण होत आहे...';
  jsonpRequest({action: 'getAttendanceAnalytics', iyatta: currentUser.iyatta, tukdi: currentUser.tukdi, month: document.getElementById('tchana_month').value,
    minRun: document.getElementById('tchana_run').value, requesterRole: currentUser.role}, function(r) { attaRender('tchana', r); });
}
var _attaLast = {};
function attaRender(prefix, r) {
  var out = document.getElementById(prefix + '_out');
  if (!r || r.status !== 'ok') { out.innerHTML = '❌ ' + ((r && r.message) || 'Load Failed'); return; }
  _attaLast[prefix] = r;
  archBanner(prefix + '_out', !!r.archived);   // V19.53
  var html = '<div style="margin-bottom:10px;font-size:13.5px">कार्यदिवस (हजेरी भरलेले): <b>' + r.workingDays + '</b> &nbsp;|&nbsp; सरासरी उपस्थिती: <b>' + (r.avgPct == null ? '—' : r.avgPct + '%') +
    '</b> &nbsp;|&nbsp; सलग ' + r.minRun + '+ दिवस गैरहजर: <b style="color:#ff9a9a">' + r.streaks.length + '</b></div>';
  if (!r.workingDays) html += '<div style="opacity:.8;margin-bottom:8px">ℹ️ या महिन्यात या वर्गाची हजेरी Save झालेली नाही.</div>';
  if (r.streaks.length) {
    html += '<div style="margin-bottom:12px"><b>⚠️ सलग गैरहजर विद्यार्थी</b>' + r.streaks.map(function(x) {
      var m = 'नमस्कार, आपला पाल्य ' + x.fullName + ' (' + x.iyatta + ' ' + x.tukdi + ') हा/ही ' + x.from + ' ते ' + x.to + ' दरम्यान सलग ' + x.run + ' दिवस शाळेत गैरहजर आहे. कृपया कारण कळवावे. — श्री. गो. से. हायस्कूल, पाचोरा';
      return '<div style="margin-top:5px">• ' + escRpHtml(x.fullName) + ' (' + escRpHtml(x.iyatta + ' ' + x.tukdi) + ') — <b>' + x.run + ' दिवस</b> (' + escRpHtml(x.from) + ' → ' + escRpHtml(x.to) + ') ' +
        '<a href="' + waHref(x.mobile, m) + '" target="_blank" rel="noopener" style="color:#7be08a;text-decoration:none">📲 पालकांना कळवा</a></div>';
    }).join('') + '</div>';
  }
  html += '<div style="overflow-x:auto;max-height:480px;overflow-y:auto"><table class="hist-table"><thead><tr><th>Roll</th><th>नाव</th><th>तुकडी</th><th>कार्यदिवस</th><th>गैरहजर</th><th>उपस्थिती %</th><th>सलग</th></tr></thead><tbody>' +
    r.students.map(function(x) {
      var col = x.pct == null ? '' : (x.pct < 75 ? 'color:#ff9a9a;font-weight:700' : (x.pct < 90 ? 'color:#ffd27a' : ''));
      return '<tr><td>' + escRpHtml(x.rollNo) + '</td><td>' + escRpHtml(x.fullName) + '</td><td>' + escRpHtml(x.tukdi) + '</td><td>' + x.workingDays + '</td><td>' + x.absent +
        '</td><td style="' + col + '">' + (x.pct == null ? '—' : x.pct + '%') + '</td><td>' + (x.maxRun >= r.minRun ? '<b style="color:#ff9a9a">' + x.maxRun + '</b>' : x.maxRun) + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  out.innerHTML = html;
  var pb = document.getElementById(prefix + '_pdfBtn'); if (pb) pb.disabled = !r.students.length;
}
function attaExportPdf(prefix) {
  var r = _attaLast[prefix];
  if (!r || !r.students.length) return;
  exportTablePdf({
    title: 'मासिक हजेरी विश्लेषण — ' + r.iyatta + (r.tukdi ? ' ' + r.tukdi : '') + ' — ' + r.month,
    subtitle: 'कार्यदिवस: ' + r.workingDays + ' | सरासरी उपस्थिती: ' + (r.avgPct == null ? '—' : r.avgPct + '%') + ' | सलग ' + r.minRun + '+ दिवस गैरहजर: ' + r.streaks.length,
    headers: ['अ.क्र.', 'Roll', 'नाव', 'तुकडी', 'कार्यदिवस', 'गैरहजर', 'उपस्थिती %', 'सलग'],
    rows: r.students.map(function(x, i) { return [i + 1, x.rollNo, x.fullName, x.tukdi, x.workingDays, x.absent, x.pct == null ? '—' : x.pct + '%', x.maxRun]; }),
    filename: 'Attendance_Analysis_' + r.iyatta + (r.tukdi ? '_' + r.tukdi : '') + '_' + r.month + '.pdf',
    btn: document.getElementById(prefix + '_pdfBtn')
  });
}

// =====================================================================
// V19.36 — Super Admin: सुरक्षा स्थिती, वर्षअखेर साफसफाई
// =====================================================================
function saLoadSecurity() {
  var el = document.getElementById('sa_secInfo');
  var actEl = document.getElementById('sa_secActions');
  if (!el) return;
  jsonpRequest({action: 'getSecurityStatus', requesterRole: currentUser.role}, function(r) {
    if (!r || r.status !== 'ok') {
      el.textContent = '❌ ' + ((r && r.message) || 'Load Failed');
      if (actEl) actEl.innerHTML = '';
      return;
    }
    var rows = [];
    rows.push((r.tokenActive ? '✅' : '⚠️') + ' तुमचे Login Session ' + (r.tokenActive ? 'Server Token ने सुरक्षित आहे.' : 'जुन्या (Token-शिवाय) पद्धतीने चालू आहे.'));
    rows.push((r.superConfigured ? '✅' : '⚠️') + ' Super Master चा Password सर्व्हरवर ' + (r.superConfigured ? 'नोंदवला आहे.' : 'अजून नोंदवलेला नाही (Editor मध्ये setSuperCredentials Run करा).'));
    rows.push((r.enforced ? '✅' : '⚠️') + ' Token सक्ती ' + (r.enforced ? 'चालू आहे — Token शिवाय कोणतीही विनंती नाकारली जाते.' : 'बंद आहे — URL माहीत असलेला कोणीही Role बनावट पाठवू शकतो.'));
    if (r.defaultPasswordsPresent) rows.push('⚠️ Users मध्ये डिफॉल्ट Password "Pass@1234" असलेले User आहेत — ते बदला.');
    rows.push((r.passwordsHashed ? '✅' : 'ℹ️') + ' Users मधील Password ' + (r.passwordsHashed ? 'hash (एनक्रिप्टेड) स्वरूपात आहेत.' : 'अजून साध्या स्वरूपात आहेत — खालील बटणाने सर्व Hash करा.') + (r.plainPasswords ? ' (साधे: ' + r.plainPasswords + ')' : ''));
    if (r.rolesNeverLoggedInWithToken && r.rolesNeverLoggedInWithToken.length && !r.enforced) rows.push('ℹ️ Token सक्तीपूर्वी या भूमिकांनी नवा Login करून पाहावा: ' + r.rolesNeverLoggedInWithToken.join(', '));
    if (!r.enforced && r.readyForEnforcement) rows.push('✅ सर्व भूमिकांचा Token-Login चालला आहे — आता खालील बटणाने Token सक्ती चालू करू शकता.');
    if (!ALLOW_LEGACY_LOGIN) rows.push('✅ जुना (browser मधील) Login बंद आहे.');
    else if (r.enforced) rows.push('ℹ️ script.js मध्ये ALLOW_LEGACY_LOGIN = false करा — मग browser मधील hardcoded Password पूर्ण बंद होतात.');
    el.innerHTML = rows.map(function(x) { return '<div style="margin-bottom:5px">' + escRpHtml(x) + '</div>'; }).join('');

    if (actEl && r.tokenActive) {
      var btns = [];
      if (!r.passwordsHashed || (r.plainPasswords && r.plainPasswords > 0)) {
        btns.push('<button type="button" class="btn btn-blue btn-sm" onclick="saSecurityAction(\'hashAllPasswords\', false)">🔐 सर्व Passwords Hash करा</button>');
      }
      if (!r.enforced) {
        btns.push('<button type="button" class="btn btn-green btn-sm" onclick="saSecurityAction(\'enableAuthEnforcement\', false)">✅ Token सक्ती चालू करा</button>');
        if (!r.readyForEnforcement) {
          btns.push('<button type="button" class="btn btn-orange btn-sm" onclick="saSecurityAction(\'enableAuthEnforcement\', true)">⚡ Force Token सक्ती चालू करा</button>');
        }
      } else {
        btns.push('<button type="button" class="btn btn-orange btn-sm" onclick="saSecurityAction(\'disableAuthEnforcement\', false)">⚠️ Token सक्ती तात्पुरती बंद करा</button>');
      }
      btns.push('<button type="button" class="btn btn-red btn-sm" onclick="saSecurityAction(\'revokeAllSessions\', false)">🔒 सर्व Sessions रद्द करा</button>');
      actEl.innerHTML = btns.join(' ');
    } else if (actEl) {
      actEl.innerHTML = '';
    }
  });
}

function saSecurityAction(action, force) {
  if (!currentUser || currentUser.role !== 'super') { alert('⚠️ अधिकार फक्त Super Master ला आहे.'); return; }
  var msgConfirm = '';
  if (action === 'disableAuthEnforcement') msgConfirm = 'Token सक्ती तात्पुरती बंद करायची का? सर्व सर्व्हर सुरक्षेसाठी ती पुन्हा चालू ठेवणे आवश्यक आहे.';
  else if (action === 'revokeAllSessions') msgConfirm = 'सर्व वापरकर्त्यांचे सक्रिय Login Sessions रद्द करायचे का? (सर्वांना पुन्हा Login करावे लागेल)';
  else if (action === 'enableAuthEnforcement' && force) msgConfirm = 'काही भूमिकांनी अजून Token-Login केलेला नाही तरीही Token सक्ती (Force) चालू करायची का?';
  if (msgConfirm && !confirm(msgConfirm)) return;

  var st = document.getElementById('sa_secActionStatus');
  if (st) st.innerHTML = '⏳ सर्व्हरवर सुरक्षा बदल लागू होत आहेत...';
  var payload = { action: action, requesterUser: currentUser.username, requesterRole: currentUser.role };
  if (force) payload.force = '1';
  smartSave(payload, function(r) {
    if (r && r.status === 'ok') {
      if (st) st.innerHTML = '<span style="color:#9be0a8">' + escRpHtml(r.message || '✅ यशस्वी') + '</span>';
      saLoadSecurity();
    } else {
      if (st) st.innerHTML = '<span style="color:#ffb0b0">❌ ' + escRpHtml((r && r.message) || 'अयशस्वी') + '</span>';
    }
  });
}

function saFillCleanup(r) {
  var sel = document.getElementById('sa_arClass');
  if (sel) sel.innerHTML = r.classes.map(function(c) { return '<option value="' + escRpHtml(c.iyatta) + '">' + escRpHtml(c.iyatta) + ' (' + c.count + ')</option>'; }).join('');
  var rn = document.getElementById('sa_rnClasses');
  if (rn) rn.innerHTML = r.classes.map(function(c) {
    return '<label style="margin-right:14px;white-space:nowrap"><input type="checkbox" class="rn-cls" value="' + escRpHtml(c.iyatta) + '"> ' + escRpHtml(c.iyatta) + '</label>';
  }).join('');
  var ab = document.getElementById('sa_arBatches');
  if (ab) ab.innerHTML = (r.archiveBatches && r.archiveBatches.length) ? ('<b style="font-size:13px">↩️ अलीकडील Archive (परत आणण्यासाठी)</b>' + r.archiveBatches.map(function(b) {
    return '<div style="margin-top:6px">' + escRpHtml(b.iyatta) + ' — ' + b.count + ' विद्यार्थी (' + escRpHtml(b.sheet) + ') ' +
      '<button class="btn btn-orange btn-sm" onclick="saRestoreArchive(\'' + escRpHtml(b.batchId) + '\')">↩️ परत आणा</button></div>';
  }).join('')) : '';
}
function saCleanStatus(t) { document.getElementById('sa_cleanStatus').textContent = t; }

function saArchiveRun() {
  var cls = document.getElementById('sa_arClass').value;
  var label = document.getElementById('sa_arLabel').value.trim();
  if (!cls) { saCleanStatus('⚠️ वर्ग निवडा.'); return; }
  if (!/^[0-9A-Za-z_\- ]{3,20}$/.test(label)) { saCleanStatus('⚠️ Archive चे नाव (उदा. 2026-27) टाका.'); return; }
  if (document.getElementById('sa_arConfirm').value.trim() !== 'ARCHIVE') { saCleanStatus('⚠️ खात्रीसाठी ARCHIVE टाइप करा.'); return; }
  if (!confirm(cls + ' चे सर्व विद्यार्थी Students यादीतून काढून "PassedOut_' + label + '" मध्ये ठेवायचे?\n\nबदलापूर्वीची प्रत आपोआप जतन होते व परत आणता येते.')) return;
  saCleanStatus('⏳ चालू आहे...');
  smartSave({action: 'archivePassedOut', iyatta: cls, label: label, confirm: 'ARCHIVE', requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    if (r && r.status === 'ok') {
      saCleanStatus('✅ ' + r.count + ' विद्यार्थी Archive झाले.');
      document.getElementById('sa_arConfirm').value = '';
      try { clearStudentCache(); } catch (e) {}
      promoLoadPreview();
    } else saCleanStatus('❌ ' + ((r && r.message) || 'Failed'));
  });
}
function saRestoreArchive(batchId) {
  if (!confirm('हे विद्यार्थी पुन्हा Students यादीत आणायचे?')) return;
  saCleanStatus('⏳ चालू आहे...');
  smartSave({action: 'restorePassedOut', batchId: batchId, requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    if (r && r.status === 'ok') {
      saCleanStatus('✅ ' + r.count + ' विद्यार्थी परत आले' + ((r.extra && r.extra.skipped) ? ' (' + r.extra.skipped + ' आधीच यादीत असल्याने वगळले)' : '') + '.');
      try { clearStudentCache(); } catch (e) {}
      promoLoadPreview();
    } else saCleanStatus('❌ ' + ((r && r.message) || 'Failed'));
  });
}
function saRenumberRun() {
  var classes = [];
  document.querySelectorAll('.rn-cls').forEach(function(c) { if (c.checked) classes.push(c.value); });
  if (!classes.length) { saCleanStatus('⚠️ किमान एक वर्ग निवडा.'); return; }
  if (document.getElementById('sa_rnConfirm').value.trim() !== 'RENUMBER') { saCleanStatus('⚠️ खात्रीसाठी RENUMBER टाइप करा.'); return; }
  if (!confirm(classes.join(', ') + ' चे Roll No. प्रत्येक तुकडीत १ पासून पुन्हा ठरवायचे?\n\nजुन्या Roll No. ची प्रत जतन होते.')) return;
  saCleanStatus('⏳ चालू आहे...');
  smartSave({action: 'renumberRolls', classesJson: JSON.stringify(classes), order: document.getElementById('sa_rnOrder').value, confirm: 'RENUMBER',
    requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    if (r && r.status === 'ok') {
      saCleanStatus('✅ ' + r.count + ' विद्यार्थ्यांचे Roll No. बदलले (' + (r.extra ? r.extra.groups : 0) + ' तुकड्या).');
      document.getElementById('sa_rnConfirm').value = '';
      try { clearStudentCache(); } catch (e) {}
    } else saCleanStatus('❌ ' + ((r && r.message) || 'Failed'));
  });
}
// V19.48: जुनी Log + Log_Archive → Log_YYYY_MM (एकदाच). जुन्या Sheets "Log_OLD_..." नावाने लपवल्या जातात, मिटवल्या जात नाहीत.
function saMigrateLogs() {
  var st = document.getElementById('sa_bkStatus');
  if (!currentUser || currentUser.role !== 'super') { st.textContent = '⚠️ हे फक्त Super Master साठी आहे.'; return; }
  var w = prompt('जुनी Log मासिक Sheets मध्ये हलवायची? (जुन्या Sheets लपवल्या जातात, मिटवल्या जात नाहीत.)\n\nSpreadsheet ची प्रत घेतली आहे ना?\nसुरू करण्यासाठी LOG टाइप करा:');
  if (w === null) return;
  if (String(w).trim() !== 'LOG') { st.textContent = '⚠️ पुष्टी-शब्द चुकला — काही बदलले नाही.'; return; }
  st.textContent = '⏳ Log स्थलांतर चालू आहे...';
  var tries = 0;
  (function step() {
    fetchRequest({action: 'migrateLogs', confirm: 'LOG'}, function(r) {
      if (r && r.status === 'ok' && r.done) {
        if (r.already) { st.textContent = 'ℹ️ ' + (r.message || 'स्थलांतर आधीच झाले आहे.'); return; }
        var rep = r.report || {};
        st.textContent = '✅ ' + rep.rows + ' नोंदी ' + ((rep.months || []).length) + ' महिन्यांच्या Sheets मध्ये हलवल्या' + (rep.unparsed ? ' (' + rep.unparsed + ' ओळखू न येणाऱ्या Log_Unparsed मध्ये)' : '') + '. जुन्या Sheets लपवल्या: ' + (rep.hiddenSheets || []).join(', ') + '.';
        return;
      }
      if (r && r.status === 'ok' && !r.done) { st.textContent = '⏳ चालू... उर्वरित महिने: ' + r.remainingMonths; setTimeout(step, 400); return; }
      if (tries < 2 && (!r || r.status === 'timeout' || /Fetch error|network/i.test((r && r.message) || ''))) { tries++; st.textContent = '⚠️ पुन्हा प्रयत्न ' + tries + '/2 ...'; setTimeout(step, 2500); return; }
      st.textContent = '❌ ' + ((r && r.message) || 'Failed') + ' — पुन्हा चालवणे सुरक्षित आहे.';
    });
  })();
}
function saArchiveLogNow() {
  var st = document.getElementById('sa_bkStatus');
  st.textContent = '⏳ Log Archive चालू आहे...';
  smartSaveRaw({action: 'archiveLogNow', days: 90, requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    st.textContent = (r && r.status === 'ok') ? ('✅ ' + r.count + ' जुन्या Log नोंदी "Log_Archive" मध्ये हलवल्या.') : ('❌ ' + ((r && r.message) || 'Failed'));
  });
}

// =====================================================================
// V19.47 — 🎓 शिष्यवृत्ती नोंदवही (Super / Master / वर्ग शिक्षक)
// नाव/वर्ग server वर विद्यार्थी-यादीतून भरले जाते; शिक्षकाचा वर्ग Token मधून सक्तीचा. मिटवणे: फक्त Super/Master.
// =====================================================================
var schState = {iyatta: '', tukdi: '', all: true, roster: [], records: [], years: [], canDelete: false, editId: '', year: '', classesLoaded: false, seq: 0, saving: false};
function schEl(id) { return document.getElementById(id); }
function schIsTeacher() { return currentUser && currentUser.role === 'teacher'; }
function schStatusClass(st) { return st === 'वितरित' ? 'sch-st-d' : (st === 'मंजूर' ? 'sch-st-m' : 'sch-st-p'); }
function schMoney(n) { n = parseFloat(n) || 0; return '₹' + n.toLocaleString('en-IN', {maximumFractionDigits: 2}); }

function schInit() {
  if (!currentUser || ['super', 'master', 'teacher'].indexOf(currentUser.role) === -1) return;
  var wrap = schEl('sch_classWrap'), tinfo = schEl('sch_teacherClass');
  if (schIsTeacher()) {
    if (wrap) wrap.style.display = 'none';
    if (tinfo) { tinfo.style.display = 'block'; tinfo.textContent = '🏫 तुमचा वर्ग: ' + elClsLabel(currentUser.iyatta, currentUser.tukdi); }
    schState.all = false; schState.iyatta = currentUser.iyatta || ''; schState.tukdi = currentUser.tukdi || '';
    schLoadRoster(); schLoad();
    return;
  }
  if (wrap) wrap.style.display = '';
  if (tinfo) tinfo.style.display = 'none';
  if (schState.classesLoaded) { schLoad(); return; }
  jsonpRequest({action: 'getClassList'}, function(r) {
    var sel = schEl('sch_class');
    var html = '<option value="ALL|">📋 सर्व वर्ग (यादी पहा)</option>';
    if (r && r.status === 'ok') {
      var order = ['5th', '6th', '7th', '8th', '9th', '10th'];
      (r.data || []).slice().sort(function(a, b) {
        var ia = order.indexOf(a.iyatta), ib = order.indexOf(b.iyatta);
        return ((ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)) || (a.tukdi < b.tukdi ? -1 : 1);
      }).forEach(function(c) { if (c.tukdi) html += '<option value="' + escRpHtml(c.iyatta) + '|' + escRpHtml(c.tukdi) + '">' + escRpHtml(elClsLabel(c.iyatta, c.tukdi)) + '</option>'; });
      schState.classesLoaded = true;
    }
    sel.innerHTML = html;
    schOnClass();
  });
}
function schOnClass() {
  var v = (schEl('sch_class').value || 'ALL|').split('|');
  schState.all = (v[0] === 'ALL'); schState.iyatta = schState.all ? '' : v[0]; schState.tukdi = schState.all ? '' : (v[1] || '');
  schResetForm(); schLoadRoster(); schLoad();
}
function schLoadRoster() {
  var seq = ++schState.seq;
  if (schState.all) { schState.roster = []; schRenderStudentSelect(); return; }
  jsonpRequest({action: 'getClassStudents', iyatta: schState.iyatta, tukdi: schState.tukdi}, function(r) {
    if (seq !== schState.seq) return;   // नंतर वर्ग बदलला — जुने उत्तर टाका
    schState.roster = (r && r.status === 'ok') ? (r.data || []) : [];
    schRenderStudentSelect();
  });
}
function schRenderStudentSelect(lockedReg) {
  var sel = schEl('sch_student'); if (!sel) return;
  var note = schEl('sch_formNote');
  if (lockedReg) { return; }
  if (schState.all) { sel.innerHTML = '<option value="">— आधी वर्ग निवडा —</option>'; sel.disabled = true; if (note) note.textContent = 'ℹ️ नोंद करण्यासाठी वर वर्ग व तुकडी निवडा. "सर्व वर्ग" मध्ये फक्त यादी दिसते.'; return; }
  sel.disabled = false; if (note) note.textContent = '';
  var html = '<option value="">— विद्यार्थी निवडा —</option>';
  schState.roster.forEach(function(s) { html += '<option value="' + escRpHtml(s.regNo) + '">' + escRpHtml((s.rollNo ? s.rollNo + ' – ' : '') + s.fullName) + '</option>'; });
  sel.innerHTML = html;
}

function schLoad() {
  var info = schEl('sch_info'); if (!info) return;
  info.textContent = '⏳ Load होत आहे...';
  var q = {action: 'getScholarship', requesterRole: currentUser.role};
  var y = schEl('sch_year').value; if (y) q.year = y;
  if (!schState.all) { q.iyatta = schState.iyatta; q.tukdi = schState.tukdi; }
  jsonpRequest(q, function(r) {
    if (!r || r.status !== 'ok') { info.textContent = '❌ ' + friendlyMsg((r && r.message) || 'Load Failed'); return; }
    info.textContent = '';
    schState.records = r.data || []; schState.year = r.year; schState.canDelete = !!r.canDelete; schState.archived = !!r.archived;
    archBanner('sch_list', schState.archived);   // V19.53
    var fc = schEl('sch_formCard'); if (fc) fc.style.display = schState.archived ? 'none' : '';
    var ys = schEl('sch_year'), html = '';
    var archList = r.archivedYears || [];
    (r.years || [r.year]).forEach(function(yy) { html += '<option value="' + escRpHtml(yy) + '"' + (yy === r.year ? ' selected' : '') + '>' + (archList.indexOf(yy) !== -1 ? '📦 ' : '') + escRpHtml(yy) + '</option>'; });
    ys.innerHTML = html;
    schRender();
  });
}

function schRender() {
  var box = schEl('sch_list'), sum = schEl('sch_summary'); if (!box) return;
  var stF = schEl('sch_statusF').value, qq = (schEl('sch_q').value || '').trim().toLowerCase();
  var list = schState.records.filter(function(r) {
    if (stF && r.status !== stF) return false;
    if (qq && (String(r.fullName) + ' ' + r.regNo + ' ' + r.scholarshipName + ' ' + r.scheme).toLowerCase().indexOf(qq) === -1) return false;
    return true;
  });
  var tot = {'प्रलंबित': [0, 0], 'मंजूर': [0, 0], 'वितरित': [0, 0]}, all = [0, 0];
  list.forEach(function(r) { var t = tot[r.status] || (tot[r.status] = [0, 0]); t[0]++; t[1] += r.amount; all[0]++; all[1] += r.amount; });
  sum.innerHTML = Object.keys(tot).map(function(k) { return '<span class="sch-chip">' + escRpHtml(k) + ': <b>' + tot[k][0] + '</b> · ' + schMoney(tot[k][1]) + '</span>'; }).join('') +
    '<span class="sch-chip">एकूण: <b>' + all[0] + '</b> · <b>' + schMoney(all[1]) + '</b></span>';
  if (!list.length) { box.innerHTML = '<div style="opacity:.8">या निवडीसाठी कोणतीही नोंद नाही.</div>'; return; }
  var showCls = schState.all;
  var rows = list.map(function(r) {
    var idA = escRpHtml(r.id);
    return '<tr>' + (showCls ? '<td>' + escRpHtml(elClsLabel(r.iyatta, r.tukdi)) + '</td>' : '') +
      '<td>' + escRpHtml(r.fullName) + '<div style="font-size:11px;opacity:.7">' + escRpHtml(r.regNo) + '</div></td>' +
      '<td>' + escRpHtml(r.scholarshipName) + (r.scheme ? '<div style="font-size:11.5px;opacity:.75">' + escRpHtml(r.scheme) + '</div>' : '') + '</td>' +
      '<td style="text-align:right">' + schMoney(r.amount) + '</td>' +
      '<td><span class="sch-st ' + schStatusClass(r.status) + '">' + escRpHtml(r.status) + '</span></td>' +
      '<td style="font-size:12px">' + escRpHtml(r.remark) + '</td>' +
      '<td style="white-space:nowrap">' + (schState.archived ? '' : '<button class="btn btn-blue btn-sm" data-id="' + idA + '" onclick="schEdit(this.dataset.id)" title="Edit">✏️</button>') +
      (schState.canDelete ? ' <button class="btn btn-orange btn-sm" data-id="' + idA + '" onclick="schDelete(this.dataset.id)" title="मिटवा">🗑</button>' : '') + '</td></tr>';
  }).join('');
  box.innerHTML = '<div style="overflow-x:auto"><table class="hist-table"><thead><tr>' + (showCls ? '<th>वर्ग</th>' : '') +
    '<th>विद्यार्थी</th><th>शिष्यवृत्ती</th><th>रक्कम</th><th>स्थिती</th><th>शेरा</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>';
}

function schResetForm() {
  schState.editId = '';
  ['sch_name', 'sch_scheme', 'sch_amount', 'sch_remark'].forEach(function(id) { var e = schEl(id); if (e) e.value = ''; });
  var st = schEl('sch_status2'); if (st) st.value = 'प्रलंबित';
  var t = schEl('sch_formTitle'); if (t) t.textContent = '✍️ नवीन नोंद';
  var cb = schEl('sch_cancelBtn'); if (cb) cb.style.display = 'none';
  var ss = schEl('sch_saveStatus'); if (ss) ss.textContent = '';
  schRenderStudentSelect();
}
function schEdit(id) {
  var r = null; schState.records.forEach(function(x) { if (x.id === id) r = x; });
  if (!r) return;
  schState.editId = id;
  var sel = schEl('sch_student');
  sel.innerHTML = '<option value="' + escRpHtml(r.regNo) + '">' + escRpHtml(r.fullName) + '</option>'; sel.disabled = true;
  schEl('sch_name').value = r.scholarshipName || ''; schEl('sch_scheme').value = r.scheme || '';
  schEl('sch_amount').value = r.amount || ''; schEl('sch_status2').value = r.status || 'प्रलंबित'; schEl('sch_remark').value = r.remark || '';
  schEl('sch_formTitle').textContent = '✏️ नोंद Edit — ' + (r.fullName || '');
  schEl('sch_cancelBtn').style.display = '';
  schEl('sch_saveStatus').textContent = '';
  try { schEl('sch_formCard').scrollIntoView({behavior: 'smooth', block: 'start'}); } catch (e) {}
}

function schSave() {
  if (schState.saving) return;
  var st = schEl('sch_saveStatus');
  var reg = schEl('sch_student').value, name = schEl('sch_name').value.trim();
  var amt = schEl('sch_amount').value.trim();
  if (!reg) { st.textContent = '⚠️ विद्यार्थी निवडा.'; return; }
  if (!name) { st.textContent = '⚠️ शिष्यवृत्तीचे नाव टाका.'; return; }
  if (amt !== '' && (isNaN(parseFloat(amt)) || parseFloat(amt) < 0)) { st.textContent = '⚠️ रक्कम बरोबर टाका.'; return; }
  schState.saving = true; schEl('sch_saveBtn').disabled = true; st.textContent = '⏳ Save होत आहे...';
  smartSave({action: 'saveScholarship', id: schState.editId, regNo: reg, acYear: schState.year || '', scholarshipName: name, scheme: schEl('sch_scheme').value.trim(),
    amount: amt, status: schEl('sch_status2').value, remark: schEl('sch_remark').value.trim(), requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    schState.saving = false; schEl('sch_saveBtn').disabled = false;
    if (r && r.status === 'ok') {
      var msg = (r.mode === 'updated') ? '✅ नोंद अद्ययावत झाली.' : '✅ नोंद Save झाली.';
      schResetForm(); schEl('sch_saveStatus').textContent = msg; schLoad();
    } else if (r && r.status === 'queued') {
      st.textContent = r.message || '📶 Pending ठेवले.'; schResetForm(); schEl('sch_saveStatus').textContent = r.message || '';
    } else st.textContent = errTxt(r);
  });
}

function schDelete(id) {
  var r = null; schState.records.forEach(function(x) { if (x.id === id) r = x; });
  if (!r || !schState.canDelete) return;
  if (!confirm('ही नोंद मिटवायची?\n\n' + r.fullName + ' — ' + r.scholarshipName + ' (' + schMoney(r.amount) + ')\n\n(मिटवण्यापूर्वी Backup जतन होतो.)')) return;
  var info = schEl('sch_info'); info.textContent = '⏳ मिटवत आहे...';
  jsonpRequest({action: 'deleteScholarship', id: id, year: schState.year || '', requesterRole: currentUser.role}, function(res) {
    if (res && res.status === 'ok') { if (schState.editId === id) schResetForm(); schLoad(); }
    else info.textContent = '❌ ' + friendlyMsg((res && res.message) || 'Failed');
  });
}


// =====================================================================
// V19.46 — Super Admin: 📷 फोटो लिंक पुन्हा जोडा (Photo link recall)
// सर्व्हर गटांमध्ये चालतो (प्रत्येक ~४ मिनिटे); येथून "पुढील गट" आपोआप मागवला जातो. पुन्हा चालवणे सुरक्षित.
// मोठी विनंती असल्याने jsonp (25 से. timeout) नव्हे तर fetchRequest वापरतो.
// =====================================================================
var _prState = {running: false, stop: false, runId: '', dry: true, files: 0, batches: 0, retries: 0};
function saPhotoRecallModeChanged() {
  var dry = document.getElementById('sa_prDry').checked;
  document.getElementById('sa_prConfirmWrap').style.display = dry ? 'none' : '';
  document.getElementById('sa_prBtn').textContent = dry ? '▶️ तपासा' : '▶️ लिंक अद्ययावत करा';
}
function saPrStatus(msg) { var e = document.getElementById('sa_prStatus'); if (e) e.textContent = msg; }
function saPrSetRunning(on) {
  _prState.running = on;
  document.getElementById('sa_prBtn').disabled = on;
  document.getElementById('sa_prDry').disabled = on;
  document.getElementById('sa_prStop').style.display = on ? '' : 'none';
}
function saPhotoRecallStop() { _prState.stop = true; saPrStatus('⏹ थांबवत आहे — चालू गट संपल्यावर थांबेल (झालेले बदल सुरक्षित; पुन्हा चालवता येते).'); }
function saPhotoRecallStart() {
  if (_prState.running) return;
  if (!currentUser || currentUser.role !== 'super') { saPrStatus('⚠️ हे फक्त Super Master साठी आहे.'); return; }
  var dry = document.getElementById('sa_prDry').checked;
  if (!dry) {
    if (document.getElementById('sa_prConfirm').value.trim() !== 'PHOTO') { saPrStatus('⚠️ खात्रीसाठी PHOTO टाइप करा.'); return; }
    if (!confirm('Photo फोल्डरमधील फाइल्सनुसार Students मधील फोटो-लिंक अद्ययावत करायच्या?\n\nफक्त लिंक बदलते. आधी "फक्त तपासा" चालवली आहे ना? तसेच Spreadsheet ची प्रत घेतली आहे ना?')) return;
  }
  _prState = {running: true, stop: false, runId: '', dry: dry, files: 0, batches: 0, retries: 0};
  document.getElementById('sa_prReport').innerHTML = '';
  saPrSetRunning(true);
  saPrStatus('⏳ सुरू होत आहे...');
  saPhotoRecallStep();
}
function saPhotoRecallStep() {
  var params = {action: 'photoRecall', dry: _prState.dry ? '1' : '0'};
  if (_prState.runId) params.runId = _prState.runId;
  fetchRequest(params, function(r) {
    if (!r || r.status !== 'ok') {
      var code = r && r.code;
      if (code === 'runlost') { saPrSetRunning(false); saPrStatus('⚠️ ' + r.message); return; }
      if (code === 'auth' || (r && r.status === 'error' && /अधिकार|Token/.test(r.message || ''))) { saPrSetRunning(false); saPrStatus('❌ ' + ((r && r.message) || 'अधिकार नाही')); return; }
      // जाळे/वेळ त्रुटी: जास्तीत जास्त ३ वेळा त्याच सत्रात पुन्हा प्रयत्न (सर्व्हर स्थिती जतन असते; पुनरावृत्ती सुरक्षित)
      if (_prState.retries < 3) {
        _prState.retries++;
        saPrStatus('⚠️ त्रुटी — पुन्हा प्रयत्न ' + _prState.retries + '/3 ... (' + ((r && r.message) || r && r.status || '') + ')');
        setTimeout(saPhotoRecallStep, 3000);
        return;
      }
      saPrSetRunning(false);
      saPrStatus('❌ ' + ((r && r.message) || 'Failed') + ' — पुन्हा चालवा (सुरक्षित).');
      return;
    }
    _prState.retries = 0;
    _prState.runId = r.runId;
    _prState.files = (r.progress && r.progress.files) || _prState.files;
    _prState.batches = (r.progress && r.progress.batches) || _prState.batches;
    if (r.done) { saPhotoRecallDone(r.report); return; }
    if (_prState.stop) { saPrSetRunning(false); saPrStatus('⏹ थांबवले — ' + _prState.files + ' फाइल्स तपासल्या. पुन्हा चालवल्यास सुरुवातीपासून (सुरक्षित) चालेल.'); return; }
    saPrStatus('⏳ ' + (_prState.dry ? 'तपासणी' : 'अद्ययावत') + ' चालू — गट ' + _prState.batches + ', आतापर्यंत ' + _prState.files + ' फाइल्स तपासल्या...');
    setTimeout(saPhotoRecallStep, 300);
  });
}
function saPhotoRecallDone(rep) {
  saPrSetRunning(false);
  rep = rep || {};
  var dry = !!rep.dry;
  saPrStatus(dry ? '✅ तपासणी पूर्ण (काहीही बदलले नाही).' : '✅ पूर्ण — फोटो-लिंक अद्ययावत झाल्या.');
  function row(l, v) { return '<tr><td style="padding:3px 10px 3px 0">' + l + '</td><td style="padding:3px 0;font-weight:700">' + v + '</td></tr>'; }
  function sample(arr) { return (arr && arr.length) ? '<div style="font-size:11.5px;color:#9fb0cc;margin:2px 0 8px">उदा.: ' + arr.map(function(x){ return escAttr(x); }).join(', ') + (arr.length >= 30 ? ' …' : '') + '</div>' : ''; }
  var h = '<table>'
    + row('तपासलेल्या फाइल्स', rep.files)
    + row('जुळलेले (विद्यार्थी)', rep.matched)
    + row(dry ? 'अद्ययावत होतील' : 'अद्ययावत केले', rep.updated)
    + row('आधीच बरोबर', rep.alreadyCorrect)
    + row('फोटो नसलेले विद्यार्थी', rep.studentsWithoutPhoto)
    + row('विद्यार्थ्याशिवायच्या फाइल्स', rep.filesWithoutStudent)
    + (rep.nonImage ? row('इमेज नसलेल्या फाइल्स (वगळल्या)', rep.nonImage) : '')
    + (rep.duplicateRegNos ? row('दुबार Reg No (पहिली ओळ वापरली)', rep.duplicateRegNos) : '')
    + '</table>';
  if (rep.studentsWithoutPhotoSample && rep.studentsWithoutPhotoSample.length) h += '<div style="margin-top:6px">फोटो नसलेले Reg No:</div>' + sample(rep.studentsWithoutPhotoSample);
  if (rep.filesWithoutStudentSample && rep.filesWithoutStudentSample.length) h += '<div>विद्यार्थ्याशिवायच्या फाइल्स:</div>' + sample(rep.filesWithoutStudentSample);
  document.getElementById('sa_prReport').innerHTML = h;
  if (!dry) {
    document.getElementById('sa_prConfirm').value = '';
    try { clearStudentCache(); } catch (e) {}   // नवीन लिंक दिसण्यासाठी विद्यार्थी Cache रद्द
  }
}

// =====================================================================
// V19.36 — PWA (Home screen वर Install + ऑफलाइन उघडणे)
// =====================================================================
var _pwaPrompt = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', function(e) {
    e.preventDefault(); _pwaPrompt = e;
    var b = document.getElementById('pwaInstallBtn'); if (b) b.style.display = 'block';
  });
  window.addEventListener('appinstalled', function() {
    _pwaPrompt = null;
    var b = document.getElementById('pwaInstallBtn'); if (b) b.style.display = 'none';
  });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function() { navigator.serviceWorker.register('./sw.js').catch(function() {}); });
  }
}
function pwaInstall() {
  if (!_pwaPrompt) return;
  _pwaPrompt.prompt();
  _pwaPrompt.userChoice.then(function() { _pwaPrompt = null; var b = document.getElementById('pwaInstallBtn'); if (b) b.style.display = 'none'; });
}

// =====================================================================
// V19.37 — 🚪 घरी जाणारे विद्यार्थी (वर्ग-शिक्षक / Master / Super: नोंद व यादी; Peon: मार्क-आउट)
// =====================================================================
var elState = { date: '', iyatta: '', tukdi: '', all: false, roster: [], saved: {}, absent: {}, draft: {}, records: [], filter: 'all', peon: [], classesLoaded: false, timer: null };

function isoToday() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function elIsPeon() { return currentUser && currentUser.role === 'peon'; }
function elClsLabel(i, t) { return classToMr(i) + (t ? ' ' + t : ''); }
function telHref(num) {
  var n = (num || '').toString().replace(/[^0-9]/g, '');
  if (n.length === 11 && n.charAt(0) === '0') n = n.slice(1);
  if (n.length === 10) n = '+91' + n; else if (n.length === 12 && n.indexOf('91') === 0) n = '+' + n; else if (n.length < 7) return '';
  return 'tel:' + n;
}

// ---- संदेश (मराठी लिंगानुसार रूपे) ----
function elMessage(r) {
  var girl = (r.gender === 'Female');
  var went = girl ? 'गेली' : 'गेला', reach = girl ? 'पोहोचली' : 'पोहोचला', came = girl ? 'आली' : 'आला';
  var her = girl ? 'तिचे' : 'त्याचे', herDat = girl ? 'तिला' : 'त्याला', he = girl ? 'तिने' : 'त्याने';
  var d = fmtDate(r.date), who = 'आपला पाल्य ' + r.fullName;
  var tail = ' — श्री. गो. से. हायस्कूल, पाचोरा';
  if (r.type === 'permitted') {
    return who + ' दिनांक ' + d + ' रोजी शाळेतून परवानगी घेऊन तासिका क्रमांक ' + r.period + ' नंतर घरी ' + went + '. याबाबत आपल्या पाल्याची चौकशी करावी. विद्यार्थी वेळेत घरी ' + reach +
      ' आहे काय याची खात्री करावी. या प्रकारामुळे ' + her + ' शैक्षणिक नुकसान होऊ शकते याबाबत ' + herDat + ' अवगत करावे.' + tail;
  }
  return who + ' दिनांक ' + d + ' रोजी तासिका क्रमांक ' + r.period + ' नंतर शाळेतून विना परवानगी घरी ' + went + '. याबाबत विद्यार्थी वेळेत घरी ' + came +
    ' आहे काय याची चौकशी करावी. विनापरवानगी घरी येण्याचे कारण काय आहे ? याचा खुलासा तात्काळ वर्ग शिक्षकांना करावा. अशा प्रकारामुळे ' + her +
    ' गंभीर शैक्षणिक नुकसान होऊ शकते. याबाबत ' + herDat + ' समज द्यावा. भविष्यात ' + he + ' विनापरवानगी शाळेतून घरी जाऊ नये अशी सक्त ताकीद द्यावी.' + tail;
}
function elContactBtns(r) {
  var callNum = r.contact || r.whatsapp || r.alt || '';
  var waNum = r.whatsapp || r.contact || r.alt || '';
  var call = telHref(callNum), btn = 'display:inline-block;padding:4px 9px;border-radius:5px;font-size:12px;text-decoration:none;margin:2px;color:#fff;';
  var out = '';
  out += call ? '<a href="' + call + '" style="' + btn + 'background:#1a6a8a">📞 कॉल</a>' : '<span style="opacity:.5;font-size:12px;margin:2px">📞 नंबर नाही</span>';
  var alt = (r.alt && r.alt !== callNum) ? telHref(r.alt) : '';
  if (alt) out += '<a href="' + alt + '" style="' + btn + 'background:#3a6a8a" title="दुसरा नंबर">📞²</a>';
  if (waNum && telHref(waNum)) out += '<a href="' + waHref(waNum, elMessage(r)) + '" target="_blank" rel="noopener" style="' + btn + 'background:#1a7a3a">📲 WhatsApp</a>';
  return out;
}
function elShowProfile(regNo) {
  function open() {
    showPage('profile', document.querySelector('.navbtn[data-page="profile"]'));
    var kb = document.getElementById('prof_key'); if (kb) kb.value = regNo;
    loadStudentProfile(regNo);
  }
  if (studentCache.loaded || loadCacheFromStorage()) { open(); return; }
  showCacheToast('⏳ विद्यार्थी माहिती Load होत आहे...', '#1a3a6a', '#cfe3ff');
  bulkLoadAll();
  var tries = 0, t = setInterval(function() { tries++; if (studentCache.loaded) { clearInterval(t); open(); } else if (tries > 120) clearInterval(t); }, 500);
}

// ---- पान सुरू ----
function elInit() {
  if (!currentUser) return;
  if (elState.timer) { clearInterval(elState.timer); elState.timer = null; }
  if (elIsPeon()) {
    elPeonLoad();
    elState.timer = setInterval(function() {
      var pg = document.getElementById('pg-earlyleave');
      if (pg && pg.classList.contains('active') && !document.hidden) elPeonLoad(true);
    }, 45000);
    return;
  }
  var dEl = document.getElementById('el_date');
  if (dEl) { dEl.max = isoToday(); if (!dEl.value) dEl.value = isoToday(); }
  var wrap = document.getElementById('el_classWrap'), tinfo = document.getElementById('el_teacherClass');
  if (currentUser.role === 'teacher') {
    if (wrap) wrap.style.display = 'none';
    if (tinfo) { tinfo.style.display = 'block'; tinfo.textContent = '🏫 तुमचा वर्ग: ' + elClsLabel(currentUser.iyatta, currentUser.tukdi); }
    elLoad();
    return;
  }
  if (wrap) wrap.style.display = '';
  if (tinfo) tinfo.style.display = 'none';
  if (elState.classesLoaded) { elLoad(); return; }
  jsonpRequest({action: 'getClassList'}, function(r) {
    var sel = document.getElementById('el_class');
    var html = '<option value="ALL|">📋 सर्व वर्ग (फक्त यादी पहा)</option>';
    if (r && r.status === 'ok') {
      var order = ['5th', '6th', '7th', '8th', '9th', '10th'];
      (r.data || []).slice().sort(function(a, b) {
        var ia = order.indexOf(a.iyatta), ib = order.indexOf(b.iyatta);
        return ((ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)) || (a.tukdi < b.tukdi ? -1 : 1);
      }).forEach(function(c) { if (c.tukdi) html += '<option value="' + escRpHtml(c.iyatta) + '|' + escRpHtml(c.tukdi) + '">' + escRpHtml(elClsLabel(c.iyatta, c.tukdi)) + '</option>'; });
      elState.classesLoaded = true;
    }
    sel.innerHTML = html;
    elLoad();
  });
}
function elToday() { var d = document.getElementById('el_date'); d.value = isoToday(); elLoad(); }

function elLoad() {
  var st = document.getElementById('el_info');
  var date = document.getElementById('el_date').value || isoToday();
  if (date > isoToday()) { st.textContent = '⚠️ भविष्यातील तारीख निवडता येत नाही.'; return; }
  var iy, tk, all = false;
  if (currentUser.role === 'teacher') { iy = currentUser.iyatta; tk = currentUser.tukdi; }
  else { var v = (document.getElementById('el_class').value || 'ALL|').split('|'); if (v[0] === 'ALL') all = true; else { iy = v[0]; tk = v[1] || ''; } }
  elState.date = date; elState.iyatta = iy || ''; elState.tukdi = tk || ''; elState.all = all; elState.draft = {};
  st.textContent = '⏳ Load होत आहे...';
  document.getElementById('el_saveStatus').textContent = '';
  // V19.49: जुनी यादी लगेच, ताजी मागून. जुन्या डेटावर नोंद (Save) बंद — गैरहजर/नोंदींची स्थिती ताजी येईपर्यंत.
  var key = 'elStaff:' + (all ? 'ALL' : iy + '|' + tk) + ':' + date;
  swrRun(key, function(cb) {
    var need = all ? 1 : 2, got = 0, errMsg = '', recRes = null, rosRes = null;
    function done() { got++; if (got < need) return; cb(errMsg ? {status: 'error', message: errMsg} : {status: 'ok', rec: recRes, ros: rosRes}); }
    var q = {action: 'getEarlyLeave', date: date, requesterRole: currentUser.role};
    if (!all) { q.iyatta = iy; q.tukdi = tk; }
    jsonpRequest(q, function(r) { if (!r || r.status !== 'ok') errMsg = (r && r.message) || 'Load Failed'; else recRes = r; done(); });
    if (!all) jsonpRequest({action: 'getClassStudents', iyatta: iy, tukdi: tk}, function(r) { if (!r || r.status !== 'ok') errMsg = (r && r.message) || 'वर्ग-यादी Load झाली नाही'; else rosRes = r; done(); });
  }, function(r, meta) {
    // वापरकर्त्याने दरम्यान वर्ग/तारीख बदलली असल्यास हे उत्तर टाका (चुकीच्या वर्गाची यादी दिसू नये)
    if (elState.date !== date || elState.iyatta !== (iy || '') || elState.tukdi !== (tk || '') || elState.all !== all) return;
    if (!r || r.status !== 'ok') { st.textContent = '❌ ' + friendlyMsg(r && r.message); return; }
    var recRes = r.rec || {}, rosRes = r.ros;
    elState.records = recRes.records || [];
    elState.saved = {}; elState.records.forEach(function(x) { elState.saved[x.regNo] = x; });
    elState.absent = {}; (recRes.absentRegNos || []).forEach(function(x) { elState.absent[x] = true; });
    elState.roster = all ? [] : ((rosRes && rosRes.data) || []);
    elState.stale = !!meta.stale;
    elState.archived = !!recRes.archived;   // V19.53
    archBanner('el_entryWrap', elState.archived);
    st.textContent = '';
    if (elState.archived) {
      document.getElementById('el_entryWrap').innerHTML = '<div style="opacity:.85;font-size:13px">📦 Archive झालेल्या वर्षाची तारीख — नोंद/बदल करता येत नाही; खाली फक्त जुनी यादी दिसते.</div>';
      document.getElementById('el_saveBtn').style.display = 'none';
    } else if (meta.stale && !all) {
      document.getElementById('el_entryWrap').innerHTML = '<div style="opacity:.85;font-size:13px">⏱ ताजी माहिती येईपर्यंत नोंद (Save) बंद आहे — खाली जुनी यादी दिसते.</div>';
      document.getElementById('el_saveBtn').style.display = 'none';
    } else elRenderEntry();
    elRenderList();
  }, {notifyFresh: true});   // उत्तर जुन्यासारखेच असले तरी "ताजे आले" कळवा — नोंद-तक्ता पुन्हा चालू होण्यासाठी
}

// ---- नोंद-तक्ता ----
function elRenderEntry() {
  var wrap = document.getElementById('el_entryWrap'), sb = document.getElementById('el_saveBtn');
  if (elState.all) { wrap.innerHTML = '<div style="opacity:.8;font-size:13px">ℹ️ नोंद करण्यासाठी वर्ग व तुकडी निवडा. "सर्व वर्ग" मध्ये फक्त यादी दिसते.</div>'; sb.style.display = 'none'; return; }
  sb.style.display = '';
  if (!elState.roster.length) { wrap.innerHTML = '<div style="opacity:.8">या वर्गात विद्यार्थी सापडले नाहीत.</div>'; return; }
  var tOpt = function(v) { return '<option value="">— नोंद नाही —</option><option value="permitted"' + (v === 'permitted' ? ' selected' : '') + '>✅ परवानगी दिली</option><option value="unpermitted"' + (v === 'unpermitted' ? ' selected' : '') + '>⚠️ विनापरवानगी गेला</option>'; };
  var pOpt = function(v) { var o = '<option value="">तासिका</option>'; for (var i = 1; i <= 9; i++) o += '<option value="' + i + '"' + (String(v) === String(i) ? ' selected' : '') + '>' + i + '</option>'; return o; };
  var rows = elState.roster.map(function(s, i) {
    var reg = String(s.regNo), rec = elState.saved[reg], absent = !!elState.absent[reg.toLowerCase()];
    var cells;
    if (absent) cells = '<td colspan="2" style="color:#ff9a9a;font-size:12.5px">🔴 गैरहजर — नोंद करता येत नाही</td>';
    else cells = '<td><select data-i="' + i + '" class="el-type" onchange="elOnChange(' + i + ')" style="padding:5px;border-radius:5px;font-family:inherit;max-width:190px">' + tOpt(rec ? rec.type : '') + '</select></td>' +
                 '<td><select data-i="' + i + '" class="el-period" onchange="elOnChange(' + i + ')" style="padding:5px;border-radius:5px;font-family:inherit">' + pOpt(rec ? rec.period : '') + '</select></td>';
    var stTxt = rec ? ('<span style="color:#7be08a">✔ नोंदवले</span>' + (rec.status === 'gone' ? ' · ✅ गेला' : (rec.status === 'notgone' ? ' · ❌ गेला नाही' : ''))) : '';
    return '<tr id="el_row_' + i + '" style="' + (absent ? 'opacity:.75' : '') + '"><td>' + escRpHtml(s.rollNo) + '</td><td>' + escRpHtml(s.fullName) + '</td>' + cells +
      '<td id="el_st_' + i + '" style="font-size:12px">' + stTxt + '</td>' +
      '<td><button class="btn btn-blue btn-sm" onclick="elShowProfile(' + JSON.stringify(reg).replace(/"/g, '&quot;') + ')" title="विद्यार्थी प्रोफाइल">🪪</button></td></tr>';
  }).join('');
  wrap.innerHTML = '<div style="overflow-x:auto;max-height:520px;overflow-y:auto"><table class="hist-table"><thead><tr><th>Roll</th><th>नाव</th><th>प्रकार</th><th>तासिका</th><th>स्थिती</th><th>प्रोफाइल</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
}
function elOnChange(i) {
  var s = elState.roster[i]; if (!s) return;
  var row = document.getElementById('el_row_' + i);
  var type = row.querySelector('.el-type').value, period = row.querySelector('.el-period').value;
  elState.draft[String(s.regNo)] = {type: type, period: period};
  var cell = document.getElementById('el_st_' + i);
  cell.innerHTML = '<span style="color:#ffd27a">● बदल — Save करा</span>';
  row.style.background = 'rgba(255,210,122,.08)';
}
function elSave() {
  var st = document.getElementById('el_saveStatus');
  if (elState.stale) { st.textContent = '⏱ ताजी माहिती येईपर्यंत थांबा — नंतर Save करा.'; return; }   // V19.49
  if (elState.archived) { st.textContent = '📦 Archive झालेल्या वर्षात बदल करता येत नाही.'; return; }   // V19.53
  var date = elState.date;
  if (date > isoToday()) { st.textContent = '⚠️ भविष्यातील तारखेची नोंद करता येत नाही.'; return; }
  var entries = [], removes = [], bad = '';
  elState.roster.forEach(function(s) {
    var reg = String(s.regNo), d = elState.draft[reg];
    if (!d) return;
    if (!d.type) { if (elState.saved[reg]) removes.push(reg); return; }
    if (!d.period) { if (!bad) bad = s.fullName; return; }
    entries.push({regNo: reg, type: d.type, period: parseInt(d.period, 10)});
  });
  if (bad) { st.textContent = '⚠️ "' + bad + '" साठी तासिका क्रमांक (१ ते ९) निवडा.'; return; }
  if (!entries.length && !removes.length) { st.textContent = 'ℹ️ Save करण्यासाठी कोणताही बदल नाही.'; return; }
  st.textContent = '⏳ Save होत आहे...';
  smartSave({action: 'saveEarlyLeave', date: date, iyatta: elState.iyatta, tukdi: elState.tukdi, entriesJson: JSON.stringify(entries), removeJson: JSON.stringify(removes),
    requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    if (r && r.status === 'ok') {
      var x = r.extra || {}, msg = '✅ ' + (x.saved || 0) + ' नोंदी Save' + (x.removed ? ', ' + x.removed + ' काढल्या' : '') + '.';
      if (x.rejected && x.rejected.length) msg += ' ⚠️ ' + x.rejected.length + ' नाकारल्या: ' + x.rejected.map(function(q) { return q.reason; }).join('; ');
      st.textContent = msg;
      elLoad();
      setTimeout(function() { document.getElementById('el_saveStatus').textContent = msg; }, 900);
    } else st.textContent = errTxt(r);
  });
}

// ---- यादी (परवानगी / विनापरवानगी, वर्गनिहाय) ----
function elSetFilter(f) { elState.filter = f; elRenderList(); }
function elRenderList() {
  var box = document.getElementById('el_list');
  ['all', 'permitted', 'unpermitted'].forEach(function(k) {
    var b = document.getElementById('el_f_' + k); if (b) b.style.outline = (elState.filter === k) ? '2px solid #e8a020' : 'none';
  });
  var list = elState.records.filter(function(r) { return elState.filter === 'all' || r.type === elState.filter; });
  var np = elState.records.filter(function(r) { return r.type === 'permitted'; }).length, nu = elState.records.length - np;
  document.getElementById('el_listSummary').innerHTML = 'दिनांक <b>' + escRpHtml(fmtDate(elState.date)) + '</b> — ✅ परवानगी: <b>' + np + '</b> &nbsp;|&nbsp; ⚠️ विनापरवानगी: <b style="color:#ff9a9a">' + nu + '</b>';
  if (!list.length) { box.innerHTML = '<div style="opacity:.8">या दिवशी कोणतीही नोंद नाही.</div>'; return; }
  var html = '', last = '';
  list.forEach(function(r) {
    var gi = elState.records.indexOf(r);
    var key = r.iyatta + '|' + r.tukdi;
    if (key !== last) { html += '<div style="margin:12px 0 4px;font-weight:700;color:#e8a020">🏫 ' + escRpHtml(elClsLabel(r.iyatta, r.tukdi)) + '</div>'; last = key; }
    var tag = r.type === 'permitted' ? '<span style="color:#7be08a">✅ परवानगी</span>' : '<span style="color:#ff9a9a">⚠️ विनापरवानगी</span>';
    var pst = '';
    if (r.type === 'permitted') pst = r.status === 'gone' ? ' · <span style="color:#7be08a">✅ गेला' + (r.markedAt ? ' (' + escRpHtml(String(r.markedAt).split(',').pop().trim()) + ')' : '') + '</span>' : (r.status === 'notgone' ? ' · <span style="color:#ff9a9a">❌ गेला नाही</span>' : ' · <span style="opacity:.7">⏳ शिपायाची नोंद बाकी</span>');
    html += '<div style="padding:8px 10px;margin-bottom:6px;border-radius:8px;background:rgba(255,255,255,.05)"><div><b>' + escRpHtml(r.fullName) + '</b> <span style="opacity:.7">(Roll ' + escRpHtml(r.rollNo) + ')</span> — ' + tag +
      ' — तासिका <b>' + r.period + '</b> नंतर' + pst + '</div><div style="margin-top:4px">' + elContactBtns(r) +
      '<button class="btn btn-blue btn-sm" onclick="elShowProfile(' + JSON.stringify(r.regNo).replace(/"/g, '&quot;') + ')">🪪 प्रोफाइल</button></div></div>';
  });
  box.innerHTML = html;
}

// ---- Peon: आजची परवानगी यादी + मार्क-आउट ----
function elPeonLoad(silent) {
  var box = document.getElementById('el_peonList');
  if (!silent) box.textContent = '⏳ Load होत आहे...';
  // V19.49: पहिल्या उघडण्यावर जुनी यादी लगेच; ताजी येईपर्यंत "गेला/गेला नाही" बटणे बंद. ४५ से. चे आपोआप Refresh (silent) थेट ताजे.
  swrRequest('elPeon:' + isoToday(), {action: 'getEarlyLeavePeon', requesterRole: currentUser.role}, function(r, meta) {
    if (!r || r.status !== 'ok') { if (!silent) box.textContent = '❌ ' + friendlyMsg((r && r.message) || 'Load Failed'); return; }
    elState.peon = r.records || [];
    elState.peonStale = !!meta.stale;
    elPeonRender(r.date);
  }, {noStale: !!silent, notifyFresh: true});
}
function elPeonRender(date) {
  var box = document.getElementById('el_peonList'), sum = document.getElementById('el_peonSummary');
  var list = elState.peon.slice().sort(function(a, b) { var pa = a.status ? 1 : 0, pb = b.status ? 1 : 0; return (pa - pb) || (a.period - b.period); });
  var pending = list.filter(function(r) { return !r.status; }).length;
  sum.innerHTML = 'दिनांक <b>' + escRpHtml(fmtDate(date || isoToday())) + '</b> — एकूण: <b>' + list.length + '</b> &nbsp;|&nbsp; जायचे बाकी: <b style="color:#ffd27a">' + pending + '</b>';
  if (elState.peonStale) sum.innerHTML += '<div style="margin-top:6px;font-size:12px;color:#ffd27a">⏱ ताजी यादी येईपर्यंत "गेला / गेला नाही" बटणे बंद आहेत.</div>';
  if (!list.length) { box.innerHTML = '<div style="opacity:.8;padding:10px">आज परवानगी मिळालेला कोणताही विद्यार्थी नाही.</div>'; return; }
  box.innerHTML = list.map(function(r) {
    var i = elState.peon.indexOf(r);
    var stTxt = r.status === 'gone' ? '<span style="color:#7be08a">✅ गेला' + (r.markedAt ? ' (' + escRpHtml(String(r.markedAt).split(',').pop().trim()) + ')' : '') + '</span>' :
                (r.status === 'notgone' ? '<span style="color:#ff9a9a">❌ गेला नाही</span>' : '<span style="color:#ffd27a">⏳ प्रतीक्षा</span>');
    var bs = 'padding:8px 14px;border:0;border-radius:6px;font-size:14px;font-weight:700;cursor:pointer;color:#fff;margin:3px;font-family:inherit' + (elState.peonStale ? ';opacity:.45;cursor:not-allowed' : '');
    var dis = elState.peonStale ? ' disabled' : '';
    return '<div style="padding:10px 12px;margin-bottom:8px;border-radius:10px;background:rgba(255,255,255,.06)">' +
      '<div style="font-size:15px"><b>' + escRpHtml(r.fullName) + '</b> — ' + escRpHtml(elClsLabel(r.iyatta, r.tukdi)) + ' <span style="opacity:.7">(Roll ' + escRpHtml(r.rollNo) + ')</span></div>' +
      '<div style="margin:3px 0">तासिका <b>' + r.period + '</b> नंतर परवानगी · ' + stTxt + '</div>' +
      '<div><button class="el-mark-btn"' + dis + ' style="' + bs + 'background:#1a7a3a" onclick="elMark(' + i + ',\'gone\')">✅ गेला</button>' +
      '<button class="el-mark-btn"' + dis + ' style="' + bs + 'background:#a03030" onclick="elMark(' + i + ',\'notgone\')">❌ गेला नाही</button>' +
      (r.status ? '<button class="el-mark-btn"' + dis + ' style="' + bs + 'background:#555" onclick="elMark(' + i + ',\'\')">↩️ पूर्ववत</button>' : '') + '</div>' +
      '<div style="margin-top:4px">' + elContactBtns(r) + '<button class="btn btn-blue btn-sm" onclick="elShowProfile(' + JSON.stringify(r.regNo).replace(/"/g, '&quot;') + ')">🪪 प्रोफाइल</button></div></div>';
  }).join('');
}
function elMark(i, status) {
  var r = elState.peon[i]; if (!r) return;
  if (elState.peonStale) return;   // V19.49: जुन्या यादीवर मार्क-आउट नको
  var msg = document.getElementById('el_peonMsg');
  msg.textContent = '⏳ नोंद होत आहे...';
  smartSave({action: 'markEarlyLeaveOut', regNo: r.regNo, status: status, requesterUser: currentUser.username, requesterRole: currentUser.role}, function(x) {
    if (x && x.status === 'ok') { msg.textContent = '✅ ' + r.fullName + ' — ' + (status === 'gone' ? 'गेला' : (status === 'notgone' ? 'गेला नाही' : 'पूर्ववत')); elPeonLoad(true); }
    else if (x && x.status === 'queued') { r.status = status; elPeonRender(); msg.textContent = x.message; }
    else msg.textContent = errTxt(x);
  });
}

// =====================================================================
// V19.39 — 📒 वर्ग शिक्षक यादी (Super / Master / Data Operator / Peon) — कॉल व WhatsApp सह
// =====================================================================
var tlState = { data: [], loadedAt: 0 };
function tlInit() {
  if (tlState.data.length && (Date.now() - tlState.loadedAt) < 5 * 60 * 1000) { tlRender(); return; }
  tlLoad();
}
function tlLoad() {
  var box = document.getElementById('tl_list');
  box.innerHTML = '<div style="padding:10px">⏳ Load होत आहे...</div>';
  swrRequest('tlList', {action: 'getClassTeachers', requesterRole: currentUser.role}, function(r) {
    if (!r || r.status !== 'ok') { box.innerHTML = '<div style="padding:10px">❌ ' + escRpHtml(friendlyMsg((r && r.message) || 'Load Failed')) + '</div>'; return; }
    tlState.data = r.data || [];
    tlState.loadedAt = Date.now();
    tlRender();
  });
}
function tlRender() {
  var box = document.getElementById('tl_list');
  var q = ((document.getElementById('tl_search') || {}).value || '').trim().toLowerCase();
  var list = tlState.data.filter(function(t) {
    if (!q) return true;
    return [t.classKey, t.classMr, t.div, t.nameEn, t.nameMr, t.short, t.mobile].join(' ').toLowerCase().indexOf(q) !== -1;
  });
  document.getElementById('tl_count').textContent = 'एकूण वर्ग शिक्षक: ' + tlState.data.length + (q ? ' — सापडले: ' + list.length : '');
  if (!list.length) { box.innerHTML = '<div style="padding:10px;opacity:.8">' + (tlState.data.length ? 'शोधाशी जुळणारे वर्ग शिक्षक सापडले नाहीत.' : 'यादी रिकामी आहे.') + '</div>'; return; }
  var btn = 'display:inline-block;padding:5px 11px;border-radius:6px;font-size:12.5px;text-decoration:none;margin:2px;color:#fff;white-space:nowrap;';
  var rows = list.map(function(t, i) {
    var call = telHref(t.mobile);
    var wa = telHref(t.mobile) ? waHref(t.mobile, 'नमस्कार ' + (t.nameMr || t.nameEn) + ',') : '';
    var cls = (t.classMr || t.classKey) + (t.div ? ' - ' + t.div : '');
    return '<tr><td>' + (i + 1) + '</td><td style="white-space:nowrap"><b>' + escRpHtml(cls) + '</b></td>' +
      '<td><b>' + escRpHtml(t.nameMr || t.nameEn) + '</b><div style="font-size:11.5px;opacity:.7">' + escRpHtml(t.nameEn) + (t.short ? ' · ' + escRpHtml(t.short) : '') + '</div></td>' +
      '<td style="white-space:nowrap">' + escRpHtml(t.mobile) + '</td>' +
      '<td>' + (call ? '<a href="' + call + '" style="' + btn + 'background:#1a6a8a">📞 कॉल</a>' : '<span style="opacity:.5;font-size:12px">नंबर नाही</span>') +
      (wa ? '<a href="' + wa + '" target="_blank" rel="noopener" style="' + btn + 'background:#1a7a3a">📲 WhatsApp</a>' : '') + '</td></tr>';
  }).join('');
  box.innerHTML = '<div style="overflow-x:auto"><table class="hist-table"><thead><tr><th>अ.क्र.</th><th>वर्ग</th><th>वर्ग शिक्षक</th><th>मोबाईल</th><th>संपर्क</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
}

// =====================================================================
// V19.40 — Super Admin: 📊 कामगिरी व साठवण (Sheet आकार, वेळ, Deleted Backup)
// =====================================================================
var saSizes = null;
function fmtIN(n) { return Number(n || 0).toLocaleString('en-IN'); }
function saLoadSizes() {
  var st = document.getElementById('sa_szStatus');
  if (!st) return;
  st.textContent = '⏳ Load होत आहे...';
  jsonpRequest({action: 'getSheetSizes', requesterRole: currentUser.role}, function(r) {
    if (!r || r.status !== 'ok' || !r.sheets || !r.perf || !r.slow) { st.textContent = '❌ ' + friendlyMsg((r && r.message) || 'सर्व्हरचे उत्तर अपूर्ण आहे — नवीन Code.gs Deploy करा.'); return; }
    saSizes = r; st.textContent = '';
    var pct = Math.round(r.total * 1000 / r.limit) / 10;
    var color = r.total < 3000000 ? '#2faa55' : (r.total < 5000000 ? '#e8a020' : '#d04040');
    document.getElementById('sa_szMeter').innerHTML = '<div style="background:rgba(255,255,255,.12);border-radius:8px;height:16px;overflow:hidden"><div style="height:100%;width:' + Math.max(1, Math.min(100, pct)) + '%;background:' + color + '"></div></div>';
    var note = r.total >= 5000000 ? ' — ⚠️ ५० लाख ओलांडले: आता जुना डेटा Archive करा.' : (r.total >= 3000000 ? ' — ℹ️ ३० लाख ओलांडले: Archive ची तयारी करा.' : ' — चांगली स्थिती.');
    document.getElementById('sa_szText').innerHTML = 'वापर: <b>' + pct + '%</b> (' + fmtIN(r.total) + ' / ' + fmtIN(r.limit) + ' cells) · Sheets: ' + r.sheetCount + note;
    var btn = document.getElementById('sa_szShrinkBtn');
    btn.disabled = !(r.savable > 0);
    btn.textContent = r.savable > 0 ? '✂️ रिकामी जागा कमी करा (' + fmtIN(r.savable) + ' cells मोकळे होतील)' : '✅ रिकामी जागा आधीच कमी आहे';
    document.getElementById('sa_szTable').innerHTML = '<table class="hist-table"><thead><tr><th>Sheet</th><th>ओळी</th><th>स्तंभ</th><th>cells</th></tr></thead><tbody>' +
      r.sheets.slice(0, 12).map(function(x) { return '<tr><td>' + escRpHtml(x.name) + (x.hidden ? ' <span style="opacity:.6">(लपवलेली)</span>' : '') + '</td><td>' + fmtIN(x.rows) + '</td><td>' + x.cols + '</td><td>' + fmtIN(x.cells) + '</td></tr>'; }).join('') + '</tbody></table>';
    document.getElementById('sa_perfServer').innerHTML = r.perf.length ? '<table class="hist-table"><thead><tr><th>कृती</th><th>नमुने</th><th>सरासरी</th><th>कमाल</th><th>हळू (>२s)</th></tr></thead><tbody>' +
      r.perf.slice(0, 10).map(function(x) { return '<tr><td>' + escRpHtml(x.action) + '</td><td>' + x.n + '</td><td>' + fmtIN(x.avg) + ' ms</td><td>' + fmtIN(x.max) + ' ms</td><td style="' + (x.slow ? 'color:#ff9a9a;font-weight:700' : '') + '">' + x.slow + '</td></tr>'; }).join('') + '</tbody></table>' :
      '<div style="opacity:.75">अजून पुरेशी मोजमापे नाहीत — अॅप वापरल्यावर इथे दिसतील.</div>';
    document.getElementById('sa_perfSlow').innerHTML = r.slow.length ? r.slow.slice(0, 8).map(function(x) { return '<div style="font-size:12px">🐢 ' + escRpHtml(String(x.time)) + ' — ' + escRpHtml(x.action) + ' — <b>' + fmtIN(x.ms) + ' ms</b></div>'; }).join('') : '<div style="opacity:.75;font-size:12px">हळू (२ सेकंदांहून जास्त) विनंत्या नाहीत. 👍</div>';
    var b = r.backup || {};
    document.getElementById('sa_delBackup').innerHTML = !b.configured ? 'अजून कोणतीही नोंद मिटवली गेलेली नाही — पहिली नोंद मिटवल्यावर <b>SGS_Deleted_Backup</b> फाइल Drive मधील SGS_Data फोल्डरमध्ये आपोआप तयार होते.' :
      (b.error ? '⚠️ ' + escRpHtml(b.error) : '📁 <a href="' + escRpHtml(b.url) + '" target="_blank" rel="noopener" style="color:#7bc0ff">SGS_Deleted_Backup उघडा</a> — ' +
        (Object.keys(b.counts || {}).length ? Object.keys(b.counts).map(function(k) { return escRpHtml(k) + ': <b>' + b.counts[k] + '</b>'; }).join(' · ') : 'अजून रिकामी'));
    saRenderClientPerf();
  });
}
function saRenderClientPerf() {
  var el = document.getElementById('sa_perfClient'); if (!el) return;
  var g = {};
  clientPerf.forEach(function(x) { var o = g[x.a] || (g[x.a] = {n: 0, sum: 0, max: 0, fail: 0}); o.n++; o.sum += x.ms; if (x.ms > o.max) o.max = x.ms; if (!x.ok) o.fail++; });
  var rows = Object.keys(g).map(function(k) { return {a: k, n: g[k].n, avg: Math.round(g[k].sum / g[k].n), max: g[k].max, fail: g[k].fail}; }).sort(function(a, b) { return b.avg - a.avg; });
  el.innerHTML = rows.length ? '<table class="hist-table"><thead><tr><th>कृती</th><th>वेळा</th><th>सरासरी</th><th>कमाल</th></tr></thead><tbody>' +
    rows.slice(0, 10).map(function(x) { return '<tr><td>' + escRpHtml(x.a) + '</td><td>' + x.n + '</td><td>' + fmtIN(x.avg) + ' ms</td><td>' + fmtIN(x.max) + ' ms' + (x.fail ? ' <span style="color:#ff9a9a">(' + x.fail + ' अपयश)</span>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' :
    '<div style="opacity:.75">या सत्रात अजून विनंत्या नाहीत.</div>';
}
function saRebuildFees() {
  var yr = (document.getElementById('sa_feesYear').value || '').trim();
  var st = document.getElementById('sa_feesStatus');
  if (yr && !/^\d{4}-\d{2}$/.test(yr)) { st.textContent = '⚠️ वर्ष 2026-27 या स्वरूपात टाका (रिकामे = चालू वर्ष).'; return; }
  st.textContent = '⏳ चालू आहे...';
  smartSaveRaw({action:'rebuildFeesSummary', year: yr, requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    st.textContent = (r && r.status === 'ok') ? ('✅ ' + r.extra.year + ' चा FeesSummary पुन्हा बांधला — ' + r.extra.students + ' विद्यार्थी.') : ('❌ ' + friendlyMsg((r && r.message) || 'Failed'));
  });
}
function saShrink() {
  if (!saSizes || !(saSizes.savable > 0)) return;
  if (!confirm('रिकामी (वापरात नसलेली) ओळी-स्तंभांची जागा कमी करायची? (' + fmtIN(saSizes.savable) + ' cells)\n\nडेटा, लपवलेल्या Sheets आणि Formulas यांना हात लावला जात नाही. फक्त शेवटची रिकामी जागा काढली जाते.')) return;
  var st = document.getElementById('sa_szStatus');
  st.textContent = '⏳ चालू आहे...';
  smartSaveRaw({action: 'shrinkSheets', confirm: 'SHRINK', requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    if (r && r.status === 'ok') { st.textContent = '✅ ' + fmtIN(r.extra.saved) + ' cells मोकळे झाले (' + r.count + ' Sheets)' + (r.extra.failed && r.extra.failed.length ? ' · ⚠️ जमले नाही: ' + r.extra.failed.join(', ') : '') + '.'; setTimeout(saLoadSizes, 1200); }
    else st.textContent = '❌ ' + friendlyMsg((r && r.message) || 'Failed');
  });
}

// V19.43: उपस्थिती प्रमाणपत्र — शै.वर्ष (2025-26 … 2028-29): पान उघडताना चालू शैक्षणिक वर्ष (जून–मे) निवडलेले असते
function clientAcYear() {
  var d = new Date(), y = d.getFullYear(), start = d.getMonth() >= 5 ? y : y - 1;
  return start + '-' + String(start + 1).slice(-2);
}
function atInitYear() {
  var sel = document.getElementById('at_stxt2');
  if (!sel) return;
  var cur = clientAcYear();
  for (var i = 0; i < sel.options.length; i++) { if (sel.options[i].value === cur || sel.options[i].text === cur) { sel.selectedIndex = i; break; } }
}
if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', atInitYear);

// =====================================================================
// V19.43 — हजेरी विश्लेषण पानावर "वर्गनिहाय सारांश" (Master / Super)
// =====================================================================
var attaOvData = null;
function attaOverview() {
  var st = document.getElementById('atta_ovStatus');
  if (!st) return;
  attaMonthDefault('atta_month');
  var month = document.getElementById('atta_month').value;
  st.textContent = '⏳ Load होत आहे...';
  swrRequest('attaOv:' + month, {action: 'getAttendanceOverview', month: month, requesterRole: currentUser.role}, function(r) {
    if (!r || r.status !== 'ok' || !r.rows) { st.textContent = '❌ ' + friendlyMsg((r && r.message) || 'सर्व्हरचे उत्तर अपूर्ण आहे — नवीन Code.gs Deploy करा.'); return; }
    attaOvData = r;
    archBanner('atta_ovTable', !!r.archived);   // V19.53
    st.textContent = r.hasMarks ? '' : 'ℹ️ या महिन्यात अजून कोणत्याही वर्गाची हजेरी भरलेली नाही.';
    var tot = 0, totDays = 0, sumPct = 0, cnt = 0;
    var rows = r.rows.map(function(x) {
      var col = x.avgPct == null ? '' : (x.avgPct < 75 ? 'color:#ff9a9a;font-weight:700' : (x.avgPct < 90 ? 'color:#ffd27a' : 'color:#7be08a'));
      if (x.avgPct != null) { sumPct += x.avgPct; cnt++; }
      var today = x.todayMarked ? '<span style="color:#7be08a">✅ भरली (' + x.todayAbsent + ' गैरहजर)</span>' : '<span style="opacity:.6">⏳ बाकी</span>';
      return '<tr style="cursor:pointer" onclick="attaPick(\'' + escRpHtml(x.iyatta) + '|' + escRpHtml(x.tukdi) + '\')"><td><b>' + escRpHtml(classToMr(x.iyatta) + ' ' + x.tukdi) + '</b></td><td>' + x.students +
        '</td><td>' + x.days + '</td><td style="' + col + '">' + (x.avgPct == null ? '—' : x.avgPct + '%') + '</td><td>' + x.absentDays + '</td><td>' + today + '</td></tr>';
    }).join('');
    document.getElementById('atta_ovTable').innerHTML = '<table class="hist-table"><thead><tr><th>वर्ग</th><th>विद्यार्थी</th><th>हजेरी भरलेले दिवस</th><th>सरासरी उपस्थिती</th><th>एकूण गैरहजर-दिवस</th><th>आजची हजेरी</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div style="font-size:12px;opacity:.7;margin-top:6px">ओळीवर दाबा = त्या वर्गाचे सविस्तर विश्लेषण (खाली). सरासरी उपस्थिती (शाळा): <b>' + (cnt ? Math.round(sumPct * 10 / cnt) / 10 + '%' : '—') + '</b></div>';
  });
}
function attaPick(val) {
  var sel = document.getElementById('atta_class');
  var found = false;
  for (var i = 0; i < sel.options.length; i++) { if (sel.options[i].value === val) { sel.selectedIndex = i; found = true; break; } }
  if (!found) { setTimeout(function() { attaPick(val); }, 400); return; }
  attaLoad();
  var out = document.getElementById('atta_out'); if (out && out.scrollIntoView) out.scrollIntoView({behavior: 'smooth', block: 'start'});
}

// =====================================================================
// V19.44 — Super Admin: 📅 शैक्षणिक वर्ष व Archive
// =====================================================================
var saYear = null;
function saLoadYear() {
  var info = document.getElementById('sa_yrInfo');
  if (!info) return;
  info.textContent = '⏳ Load होत आहे...';
  jsonpRequest({action: 'getYearStatus', requesterRole: currentUser.role}, function(r) {
    if (!r || r.status !== 'ok' || !r.years) { info.textContent = '❌ ' + friendlyMsg((r && r.message) || 'सर्व्हरचे उत्तर अपूर्ण आहे — नवीन Code.gs Deploy करा.'); return; }
    saYear = r;
    document.getElementById('sa_yrBanner').innerHTML = r.needsRollover ?
      '<div style="background:#5a3a10;border:1px solid #e8a020;border-radius:8px;padding:8px 12px;margin-bottom:10px">⚠️ नवे शैक्षणिक वर्ष (' + escRpHtml(r.calendarYear) + ') सुरू झाले आहे, पण अॅपमध्ये चालू वर्ष ' + escRpHtml(r.current) + ' आहे. वर्ष-बदल करा.</div>' : '';
    var by = Object.keys(r.studentsByYear || {}).sort().map(function(k) { return escRpHtml(k) + ': <b>' + r.studentsByYear[k] + '</b>'; }).join(' · ');
    info.innerHTML = 'चालू शैक्षणिक वर्ष: <b>' + escRpHtml(r.current) + '</b> &nbsp;|&nbsp; पुढचे: <b>' + escRpHtml(r.suggested) + '</b><br>' +
      'विद्यार्थी (Students मधील वर्षानुसार): ' + (by || '—') + '<br>' +
      'पुढे नेली जाणारी मागील थकबाकी: <b>' + r.dues.count + '</b> विद्यार्थी, <b>₹' + fmtIN(r.dues.total) + '</b> (प्रति विद्यार्थी फी ₹' + r.dues.feePerStudent + ')';
    var nv = document.getElementById('sa_yrNew'); if (nv && !nv.value) nv.value = r.suggested;
    var sel = document.getElementById('sa_yrArchiveSel');
    var olds = r.years.filter(function(y) { return y.year < r.current; });
    sel.innerHTML = olds.length ? olds.map(function(y) { return '<option value="' + escRpHtml(y.year) + '">' + escRpHtml(y.year) + ' (' + y.sheets.length + ' Sheets)</option>'; }).join('') : '<option value="">— Archive करण्यासारखे जुने वर्ष नाही —</option>';
    saYearSelChange();
    document.getElementById('sa_yrArchives').innerHTML = (r.archives && r.archives.length) ? ('<b style="font-size:13px">🗄️ Archive फाइल्स</b><br>' + r.archives.map(function(a) {
      return a.year + ' — ' + (a.url ? '<a href="' + escRpHtml(a.url) + '" target="_blank" rel="noopener" style="color:#7bc0ff">SGS_Archive_' + escRpHtml(a.year) + ' उघडा</a>' : 'Drive मधील SGS_Data फोल्डर');
    }).join('<br>')) : '';
  });
}
function saYearSelChange() {
  var el = document.getElementById('sa_yrArchivePreview');
  var sel = document.getElementById('sa_yrArchiveSel');
  if (!saYear || !sel || !sel.value) { if (el) el.textContent = ''; return; }
  var y = saYear.years.filter(function(x) { return x.year === sel.value; })[0];
  el.innerHTML = y ? ('हलवल्या जाणाऱ्या Sheets: ' + y.sheets.length + ' · मुख्य फाइलमधील ' + fmtIN(y.cells) + ' cells मोकळे होतील<div style="opacity:.65;font-size:11.5px;margin-top:3px">' + y.sheets.map(function(s) { return escRpHtml(s.name); }).join(', ') + '</div>') : '';
}
function saYearStart() {
  var st = document.getElementById('sa_yrStatus1');
  var yr = (document.getElementById('sa_yrNew').value || '').trim();
  var carry = document.getElementById('sa_yrCarry').checked;
  if (!/^\d{4}-\d{2}$/.test(yr)) { st.textContent = '⚠️ नवे वर्ष 2027-28 या स्वरूपात टाका.'; return; }
  if (document.getElementById('sa_yrConfirm1').value.trim() !== 'NEWYEAR') { st.textContent = '⚠️ खात्रीसाठी NEWYEAR टाइप करा.'; return; }
  if (!confirm('नवे शैक्षणिक वर्ष ' + yr + ' सुरू करायचे?\\n\\n' + (carry ? 'मागील थकबाकी (' + (saYear ? saYear.dues.count : '?') + ' विद्यार्थी, ₹' + fmtIN(saYear ? saYear.dues.total : 0) + ') नव्या वर्षात "सुरुवातीची बाकी" म्हणून पुढे येईल.\\n' : 'मागील थकबाकी पुढे नेली जाणार नाही.\\n') + '\\nहे लगेच पूर्ववत करता येत नाही; आधी Spreadsheet ची प्रत केल्याची खात्री करा.')) return;
  st.textContent = '⏳ चालू आहे — कृपया थांबा...';
  saBackupGate(function(ack) {
  smartSaveRaw({action: 'startNewYear', ackNoBackup: ack, newYear: yr, carry: carry ? '1' : '0', confirm: 'NEWYEAR', requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    if (r && r.status === 'ok') {
      st.textContent = '✅ चालू वर्ष आता ' + r.extra.newYear + ' आहे. ' + r.extra.carried + ' विद्यार्थ्यांची ₹' + fmtIN(r.extra.carriedTotal) + ' बाकी पुढे आणली.';
      document.getElementById('sa_yrConfirm1').value = ''; document.getElementById('sa_yrNew').value = '';
      try { clearStudentCache(); } catch (e) {}
      saLoadYear();
    } else st.textContent = '❌ ' + friendlyMsg((r && r.message) || 'Failed');
  });
  });
}
function saYearArchive() {
  var st = document.getElementById('sa_yrStatus2');
  var yr = document.getElementById('sa_yrArchiveSel').value;
  if (!yr) { st.textContent = '⚠️ Archive करण्यासाठी वर्ष निवडा.'; return; }
  if (document.getElementById('sa_yrConfirm2').value.trim() !== 'ARCHIVEYEAR') { st.textContent = '⚠️ खात्रीसाठी ARCHIVEYEAR टाइप करा.'; return; }
  if (!confirm(yr + ' ची सर्व Sheets (फी, डायरी, प्रवास, हजेरी, घरी जाणारे) मुख्य फाइलमधून SGS_Archive_' + yr + ' फाइलमध्ये हलवायची?\\n\\nप्रत बनवून पडताळणी झाल्यावरच मूळ Sheet काढली जाते. अॅपमध्ये त्या वर्षाची हजेरी/घरी-जाणारे नंतर दिसणार नाही (Archive फाइलमध्ये उघडून पाहता येईल).')) return;
  st.textContent = '⏳ चालू आहे (मोठ्या वर्षासाठी १-२ मिनिटे लागू शकतात)...';
  saBackupGate(function(ack) {
  smartSaveRaw({action: 'archiveYear', ackNoBackup: ack, year: yr, confirm: 'ARCHIVEYEAR', requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    if (r && r.status === 'ok') {
      var x = r.extra;
      st.innerHTML = '✅ ' + x.moved.length + ' Sheets हलवल्या, ' + fmtIN(x.freedCells) + ' cells मोकळे.' + (x.skipped.length ? '<br>ℹ️ वगळल्या: ' + escRpHtml(x.skipped.join('; ')) : '') + (x.failed.length ? '<br>⚠️ जमल्या नाहीत (मूळ तशाच): ' + escRpHtml(x.failed.join(', ')) : '');
      document.getElementById('sa_yrConfirm2').value = '';
      saLoadYear(); setTimeout(saLoadSizes, 800);
    } else st.textContent = '❌ ' + friendlyMsg((r && r.message) || 'Failed');
  });
  });
}


// =====================================================================
// ===== V19.54 — Student Profile मध्ये फी / प्रवास (वर्ष-निवडीसह, फक्त पाहणे) =====
// • Profile उघडताच कोणतीही विनंती नाही; "फी / प्रवास पहा" → फक्त वर्ष-यादी (कोणतीही Sheet वाचत नाही); "फी दाखवा"/"प्रवास दाखवा" → एक-एक विनंती.
// • पैशाची माहिती — Cache/stale नाही (jsonpRequest थेट). अधिकार server वर (Token): super/master सर्व; teacher फक्त स्वतःचा वर्ग.
// =====================================================================
var _pm = {reg: '', seq: 0};
function pmEsc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function(ch) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]; }); }
function pmRoleOk() { return !!currentUser && (currentUser.role === 'super' || currentUser.role === 'master' || currentUser.role === 'teacher'); }
function pmReset(d) {
  _pm.reg = (d && d.regNo) ? String(d.regNo) : '';
  _pm.seq++;
  var card = document.getElementById('pmCard'); if (!card) return;
  card.style.display = (pmRoleOk() && _pm.reg) ? '' : 'none';
  var panel = document.getElementById('pmPanel'), btn = document.getElementById('pmOpenBtn');
  if (panel) panel.style.display = 'none';
  if (btn) { btn.style.display = ''; btn.disabled = false; }
  ['pm_fees', 'pm_transport', 'pm_status'].forEach(function(id) { var e = document.getElementById(id); if (e) e.innerHTML = ''; });
  archBanner('pm_anchor', false);
}
function pmYear() { var s = document.getElementById('pm_year'); return s ? s.value : ''; }
function pmSetStatus(t) { var e = document.getElementById('pm_status'); if (e) e.textContent = t || ''; }
function pmOpen() {
  if (!_pm.reg) return;
  var reg = _pm.reg, seq = ++_pm.seq, btn = document.getElementById('pmOpenBtn');
  if (btn) btn.disabled = true;
  pmSetStatus('⏳ वर्षे Load होत आहेत...');
  document.getElementById('pmPanel').style.display = '';
  jsonpRequest({action: 'getFees', yearsOnly: '1', regNo: reg}, function(r) {
    if (seq !== _pm.seq || reg !== _pm.reg) return;   // दरम्यान दुसरा विद्यार्थी उघडला
    if (btn) btn.disabled = false;
    if (!r || r.status !== 'ok' || !r.years) {
      pmSetStatus(errTxt(r));
      document.getElementById('pmPanel').style.display = r && r.code === 'forbidden' ? 'none' : '';
      return;
    }
    if (btn) btn.style.display = 'none';
    var sel = document.getElementById('pm_year');
    sel.innerHTML = r.years.map(function(y) { return '<option value="' + pmEsc(y.year) + '"' + (y.current ? ' selected' : '') + '>' + pmEsc(y.year) + (y.archived ? ' 📦' : '') + (y.current ? ' (चालू)' : '') + '</option>'; }).join('');
    pmSetStatus('वर्ष निवडून "फी दाखवा" / "प्रवास दाखवा" दाबा.');
  });
}
function pmYearChanged() {   // वर्ष बदलल्यावर जुना (दुसऱ्या वर्षाचा) डेटा दिसू नये
  _pm.seq++;
  ['pm_fees', 'pm_transport'].forEach(function(id) { var e = document.getElementById(id); if (e) e.innerHTML = ''; });
  archBanner('pm_anchor', false);
  pmSetStatus('');
}
function pmMoney(n) { return '₹' + (Math.round((parseFloat(n) || 0) * 100) / 100); }
function pmLoadFees() {
  var reg = _pm.reg, yr = pmYear(); if (!reg || !yr) return;
  var seq = ++_pm.seq, box = document.getElementById('pm_fees');
  document.getElementById('pm_transport').innerHTML = '';
  box.innerHTML = ''; pmSetStatus('⏳ फी Load होत आहे...');
  jsonpRequest({action: 'getFees', regNo: reg, acYear: yr}, function(r) {
    if (seq !== _pm.seq || reg !== _pm.reg || yr !== pmYear()) return;
    if (!r || r.status !== 'ok') { pmSetStatus(errTxt(r)); archBanner('pm_anchor', false); return; }
    pmSetStatus('');
    archBanner('pm_anchor', !!r.archived);
    var asc = (r.data || []).slice().reverse(), prev = 0;
    var rows = asc.map(function(f) {
      var cum = parseFloat(f.feePaid) || 0, inst = cum - prev; prev = cum;
      return '<tr><td>' + pmEsc(tchFmtDate(f.date)) + '</td><td>' + pmMoney(inst) + '</td><td>' + pmEsc(f.updatedBy || '') + '</td></tr>';
    });
    var paid = asc.length ? (parseFloat(asc[asc.length - 1].feePaid) || 0) : 0;
    var opening = parseFloat(r.openingDue) || 0;
    var total = (r.yearTotalFee !== undefined) ? r.yearTotalFee : r.totalFeePerStudent;
    var html = '<div class="pm-sum">' +
      '<div>एकूण फी<b>' + pmMoney(total) + '</b></div>' +
      '<div>मागील थकबाकी<b>' + pmMoney(opening) + '</b></div>' +
      '<div>एकूण भरलेले<b>' + pmMoney(paid) + '</b></div>' +
      '<div>बाकी<b>' + pmMoney(r.balance) + '</b></div></div>';
    if (r.totalFeeAssumed) html += '<div class="pm-note">⚠️ या वर्षाची जमा-नोंद नसल्याने "एकूण फी" सध्याच्या सेटिंगनुसार (' + pmMoney(total) + ') धरली आहे — जुन्या वर्षासाठी ती अचूक नसू शकते, म्हणून "बाकी" वर पूर्ण विश्वास ठेवू नका.</div>';
    else if (asc.length && r.archived) html += '<div class="pm-note" style="background:#eef4ff;border-color:#9bb8e6;color:#1a3a6a">ℹ️ एकूण फी त्या वर्षाच्या शेवटच्या जमा-नोंदीतील आहे (आजचे सेटिंग नव्हे).</div>';
    html += rows.length
      ? '<div style="margin-top:10px"><b>जमा इतिहास (installments)</b></div><table><tr><th>तारीख</th><th>रक्कम</th><th>नोंदवले</th></tr>' + rows.join('') + '</table>'
      : '<div style="margin-top:10px">या वर्षाची कोणतीही जमा नोंद नाही.</div>';
    html += '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">' +
      '<button type="button" class="btn btn-gold btn-sm" onclick="pmOpenFeeReceipt()">🧾 पावती Print / PDF / WhatsApp</button>' +
      '</div>';
    window._lastPmFeeSummary = {
      regNo: reg,
      acYear: yr,
      openingDue: opening,
      totalFee: parseFloat(total) || 0,
      feePaid: paid,
      pendingFee: parseFloat(r.balance) || 0,
      dateIso: asc.length ? (asc[asc.length - 1].date || '') : '',
      updatedBy: asc.length ? (asc[asc.length - 1].updatedBy || '') : ''
    };
    box.innerHTML = html;
  });
}
function pmLoadTransport() {
  var reg = _pm.reg, yr = pmYear(); if (!reg || !yr) return;
  var seq = ++_pm.seq, box = document.getElementById('pm_transport');
  document.getElementById('pm_fees').innerHTML = '';
  box.innerHTML = ''; pmSetStatus('⏳ प्रवास माहिती Load होत आहे...');
  jsonpRequest({action: 'getTransport', regNo: reg, year: yr}, function(r) {
    if (seq !== _pm.seq || reg !== _pm.reg || yr !== pmYear()) return;
    if (!r || r.status !== 'ok') { pmSetStatus(errTxt(r)); archBanner('pm_anchor', false); return; }
    pmSetStatus('');
    archBanner('pm_anchor', !!r.archived);
    var t = (r.data || [])[0];
    var html = t
      ? '<table><tr><th>गाव</th><td>' + pmEsc(t.nativeVillage || '—') + '</td></tr><tr><th>प्रवासाचे साधन</th><td>' + pmEsc(t.travelMode || '—') + '</td></tr><tr><th>संपर्क</th><td>' + pmEsc(t.transportContact || '—') + '</td></tr></table>'
      : '<div>या वर्षाची प्रवास नोंद नाही.</div>';
    if (t && r.sourceYear) html += '<div class="pm-note">ℹ️ ही नोंद ' + pmEsc(r.sourceYear) + ' ची आहे (' + pmEsc(yr) + ' साठी नवीन नोंद अजून केलेली नाही).</div>';
    box.innerHTML = html;
  });
}


// =====================================================================
// ===== V19.55 — 📦 Archive स्क्रीन (Super / Master) — फक्त पाहणे + CSV =====
// • पान उघडल्यावर फक्त वर्ष-यादी; "लोड करा" दाबल्यावरच डेटा; प्रत्येक टॅब उघडल्यावरच Load. Cache/stale नाही (jsonpRequest थेट).
// =====================================================================
var arS = {years: null, year: '', tab: 'fees', data: {}, seq: 0};
function arE(s) { return escRpHtml(s === null || s === undefined ? '' : s); }
function arN(n) { return fmtIN(Math.round((parseFloat(n) || 0) * 100) / 100); }
function arSt(t) { var e = document.getElementById('ar_status'); if (e) e.textContent = t || ''; }
function arCsvText(rows) {
  return rows.map(function(r) { return r.map(function(v) {
    var s = (v === null || v === undefined) ? '' : String(v);
    if (/^[=+@]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(','); }).join('\r\n');
}
function arCsv(filename, rows) {
  var csv = arCsvText(rows);
  var blob = new Blob(['\uFEFF' + csv], {type: 'text/csv;charset=utf-8'});
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(function() { URL.revokeObjectURL(a.href); if (a.parentNode) a.parentNode.removeChild(a); }, 500);
}
function arCsvBtn(key, label) { return '<button class="btn btn-blue btn-sm" onclick="arDoCsv(\'' + key + '\')">⬇️ CSV — ' + label + '</button> '; }
var arCsvStore = {};
function arDoCsv(key) { var x = arCsvStore[key]; if (x) arCsv(x.name, x.rows); }
function arTbl(head, rows, totalRow, opt) {
  if (opt && opt.id) {
    var trs = rows.map(function(r) {
      var s = r.join(' ').toLowerCase().replace(/"/g, '&quot;');
      var cv = opt.clsIdx !== undefined ? String(r[opt.clsIdx] === null || r[opt.clsIdx] === undefined ? '' : r[opt.clsIdx]) : '';
      var bal = opt.balIdx !== undefined && (parseFloat(r[opt.balIdx]) || 0) > 0 ? '1' : '0';
      return '<tr data-s="' + s + '" data-c="' + arE(cv) + '" data-b="' + bal + '">' + r.map(function(v) { return '<td>' + arE(v) + '</td>'; }).join('') + '</tr>';
    }).join('');
    return '<div class="ar-scroll"><table class="ar-tbl" id="' + opt.id + '"><thead><tr>' + head.map(function(x) { return '<th>' + arE(x) + '</th>'; }).join('') + '</tr></thead><tbody>' + trs + '</tbody></table></div>';
  }
  return '<div class="ar-scroll"><table class="ar-tbl"><thead><tr>' + head.map(function(h) { return '<th>' + arE(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
    rows.map(function(r) { return '<tr>' + r.map(function(v) { return '<td>' + arE(v) + '</td>'; }).join('') + '</tr>'; }).join('') +
    (totalRow ? '<tr class="ar-total">' + totalRow.map(function(v) { return '<td>' + arE(v) + '</td>'; }).join('') + '</tr>' : '') + '</tbody></table></div>';
}
function arFilterBar(id, rows, clsIdx, hasBal, csvName) {
  var cls = {}; rows.forEach(function(r) { var v = String(r[clsIdx] === null || r[clsIdx] === undefined ? '' : r[clsIdx]); if (v) cls[v] = 1; });
  var opts = '<option value="">सर्व वर्ग</option>' + Object.keys(cls).sort(function(a, b) { return (parseInt(a, 10) || 99) - (parseInt(b, 10) || 99); }).map(function(v) { return '<option value="' + arE(v) + '">' + arE(classToMr(v)) + '</option>'; }).join('');
  return '<div class="ar-filter"><input type="text" id="arq_' + id + '" placeholder="🔎 नाव / Reg No / गाव..." oninput="arFilt(\'' + id + '\')">' +
    '<select id="arc_' + id + '" onchange="arFilt(\'' + id + '\')">' + opts + '</select>' +
    (hasBal ? '<label style="font-size:13px"><input type="checkbox" id="arb_' + id + '" onchange="arFilt(\'' + id + '\')"> फक्त बाकी असलेले</label>' : '') +
    '<span id="arn_' + id + '" style="font-size:12px;color:#555"></span>' +
    '<button class="btn btn-blue btn-sm" onclick="arCsvVisible(\'' + id + '\',\'' + csvName + '\')">⬇️ दिसणारी यादी CSV</button></div>';
}
function arFilt(id) {
  var tb = document.getElementById(id); if (!tb) return;
  var q = ((document.getElementById('arq_' + id) || {}).value || '').trim().toLowerCase();
  var c = (document.getElementById('arc_' + id) || {}).value || '';
  var b = document.getElementById('arb_' + id), onlyBal = !!(b && b.checked), n = 0, t = 0;
  [].forEach.call(tb.querySelectorAll('tbody tr'), function(tr) {
    t++;
    var ok = (!q || tr.getAttribute('data-s').indexOf(q) > -1) && (!c || tr.getAttribute('data-c') === c) && (!onlyBal || tr.getAttribute('data-b') === '1');
    tr.style.display = ok ? '' : 'none'; if (ok) n++;
  });
  var l = document.getElementById('arn_' + id); if (l) l.textContent = n + ' / ' + t;
}
function arCsvVisible(id, name) {
  var tb = document.getElementById(id); if (!tb) return;
  var rows = [[].map.call(tb.querySelectorAll('thead th'), function(th) { return th.textContent; })];
  [].forEach.call(tb.querySelectorAll('tbody tr'), function(tr) { if (tr.style.display !== 'none') rows.push([].map.call(tr.children, function(td) { return td.textContent; })); });
  arCsv('Archive_' + arS.year + '_' + name + '_filtered.csv', rows);
}
function arInit() {
  if (!canUsePage('archive')) return;
  try { arBackupLine(); } catch (eBk) {}
  if (arS.years) return;
  arSt('⏳ वर्षे Load होत आहेत...');
  jsonpRequest({action: 'getArchiveYears', requesterRole: currentUser.role}, function(r) {
    if (!r || r.status !== 'ok' || !r.years) { arSt(errTxt(r)); return; }
    arS.years = r.years;
    var sel = document.getElementById('ar_year');
    sel.innerHTML = r.years.map(function(y) {
      return '<option value="' + arE(y.year) + '"' + (y.current ? ' selected' : '') + '>' + (y.archived ? '📦 ' : '') + arE(y.year) + (y.current ? ' (चालू)' : '') + (y.archived && !y.hasFile ? ' ⚠️ फाइल नोंद नाही' : '') + '</option>';
    }).join('');
    arSt('वर्ष निवडून "लोड करा" दाबा.');
  });
}
function arLoad() {
  var yr = (document.getElementById('ar_year') || {}).value;
  if (!yr) { arSt('⚠️ आधी वर्ष निवडा.'); return; }
  arS.year = yr; arS.data = {}; arS.seq++;
  arSt('');
  arTab(arS.tab, true);
}
function arTab(name, force) {
  arS.tab = name;
  document.querySelectorAll('.ar-tabbtn').forEach(function(b) { b.className = 'btn ' + (b.getAttribute('data-tab') === name ? 'btn-gold' : 'btn-gray') + ' ar-tabbtn'; });
  var body = document.getElementById('ar_body');
  archBanner('ar_anchor', false);
  if (name === 'cmp') { arRenderCmp(); return; }   // V19.60: तुलना — स्वतःची दोन वर्षे निवडते
  if (!arS.year) { body.innerHTML = '<div>👆 आधी वर्ष निवडून "लोड करा" दाबा.</div>'; return; }
  if (arS.data[name]) { arRender(name); return; }
  var seq = ++arS.seq, yr = arS.year;
  function done(r, build) {
    if (seq !== arS.seq || yr !== arS.year) return;
    if (!r || r.status !== 'ok') { arSt(errTxt(r)); body.innerHTML = ''; return; }
    arSt(''); arS.data[name] = build(r); arRender(name);
  }
  if (name === 'fees' || name === 'transport') {
    arSt('⏳ Load होत आहे...'); body.innerHTML = '';
    jsonpRequest({action: 'getArchiveReport', year: yr, section: name, requesterRole: currentUser.role}, function(r) { done(r, function(x) { return x; }); });
  } else if (name === 'sch') {
    arSt('⏳ Load होत आहे...'); body.innerHTML = '';
    jsonpRequest({action: 'getScholarship', year: yr, requesterRole: currentUser.role}, function(r) { done(r, function(x) { return x; }); });
  } else if (name === 'att') {
    arS.data.att = arS.data.att || {months: {}, picked: null};
    arRender('att');
  }
}
function arRender(name) {
  var body = document.getElementById('ar_body'), d = arS.data[name], yr = arS.year;
  if (name !== 'att') archBanner('ar_anchor', !!(d && d.archived));
  if (name === 'fees') {
    var T = d.total, cls = d.classes;
    var h1 = ['वर्ग', 'विद्यार्थी (नोंद असलेले)', 'भरणारे', 'एकूण जमा', 'मागील थकबाकी', 'बाकी'];
    var r1 = cls.map(function(c) { return [classToMr(c.cls), c.students, c.payers, c.paid, c.opening, c.balance]; });
    var t1 = ['एकूण', T.students, T.payers, T.paid, T.opening, T.balance];
    var h2 = ['Reg No', 'नाव', 'वर्ग', 'तुकडी', 'एकूण फी', 'मागील थकबाकी', 'भरलेले', 'बाकी', 'हप्ते', 'एकूण फी अंदाजित?'];
    var r2 = d.rows.map(function(x) { return [x[0], x[1], x[2], x[3], x[4], x[5], x[6], x[7], x[8], x[9] ? 'होय' : '']; });
    arCsvStore.f1 = {name: 'Archive_' + yr + '_fee_class.csv', rows: [h1].concat(r1.map(function(r) { return [r[0]].concat(r.slice(1)); }), [t1])};
    arCsvStore.f2 = {name: 'Archive_' + yr + '_fee_students.csv', rows: [h2].concat(r2)};
    body.innerHTML = (!d.hasSheet ? '<div class="pm-note">ℹ️ ' + arE(yr) + ' ची फी-नोंदवही (Fees_' + arE(yr) + ') सापडली नाही — या वर्षात फी नोंद नाही.</div>' : '') +
      '<b>वर्गनिहाय सारांश — ' + arE(yr) + '</b> ' + arCsvBtn('f1', 'वर्ग') + arCsvBtn('f2', 'विद्यार्थी') +
      arTbl(h1, r1, t1) +
      '<div class="pm-note">ℹ️ वर्ग = त्या वर्षी नोंदीत साठवलेला (आजचा नाही). यादीत फक्त त्या वर्षी फी/थकबाकी नोंद असलेले विद्यार्थी येतात — ज्याची कोणतीही नोंद नाही तो येत नाही.' +
      (T.assumed ? '<br>⚠️ ' + T.assumed + ' विद्यार्थ्यांना जमा-नोंद नसल्याने "एकूण फी" सध्याच्या सेटिंगनुसार धरली आहे — त्यांची "बाकी" अंदाजित.' : '') + '</div>' +
      '<b>विद्यार्थीनिहाय यादी</b>' + arFilterBar('arT_fee', r2, 2, true, 'fee_students') + arTbl(h2, r2, null, {id: 'arT_fee', clsIdx: 2, balIdx: 7});
  } else if (name === 'transport') {
    var rows = d.rows, byMode = {}, byVil = {};
    rows.forEach(function(x) { var m = (x[5] || '—').toString().trim() || '—'; byMode[m] = (byMode[m] || 0) + 1; var v = (x[4] || '—').toString().trim() || '—'; byVil[v] = (byVil[v] || 0) + 1; });
    var modeRows = Object.keys(byMode).sort(function(a, b) { return byMode[b] - byMode[a]; }).map(function(k) { return [k, byMode[k]]; });
    var vilRows = Object.keys(byVil).sort(function(a, b) { return byVil[b] - byVil[a]; }).map(function(k) { return [k, byVil[k]]; });
    var hl = ['Reg No', 'नाव', 'वर्ग', 'तुकडी', 'गाव', 'प्रवासाचे साधन', 'संपर्क'];
    arCsvStore.t1 = {name: 'Archive_' + yr + '_transport_mode.csv', rows: [['प्रवासाचे साधन', 'संख्या']].concat(modeRows)};
    arCsvStore.t2 = {name: 'Archive_' + yr + '_transport_village.csv', rows: [['गाव', 'संख्या']].concat(vilRows)};
    arCsvStore.t3 = {name: 'Archive_' + yr + '_transport_students.csv', rows: [hl].concat(rows)};
    body.innerHTML = (!d.hasSheet ? '<div class="pm-note">ℹ️ ' + arE(yr) + ' ची प्रवास-नोंदवही सापडली नाही.</div>' : '') +
      '<b>साधननिहाय संख्या</b> ' + arCsvBtn('t1', 'साधन') + arTbl(['प्रवासाचे साधन', 'संख्या'], modeRows, ['एकूण', rows.length]) +
      '<b>गावनिहाय संख्या</b> ' + arCsvBtn('t2', 'गाव') + arTbl(['गाव', 'संख्या'], vilRows) +
      '<b>विद्यार्थीनिहाय यादी</b> ' + arCsvBtn('t3', 'विद्यार्थी') + arFilterBar('arT_tr', rows, 2, false, 'transport') + arTbl(hl, rows, null, {id: 'arT_tr', clsIdx: 2});
  } else if (name === 'sch') {
    var list = d.data || [], byS = {}, byC = {}, sts = d.statuses || ['प्रलंबित', 'मंजूर', 'वितरित'];
    list.forEach(function(x) {
      var s = x.status || '—'; (byS[s] = byS[s] || {n: 0, amt: 0}); byS[s].n++; byS[s].amt += parseFloat(x.amount) || 0;
      var k = x.iyatta || '—'; var c = byC[k] || (byC[k] = {n: 0, amt: 0, s: {}}); c.n++; c.amt += parseFloat(x.amount) || 0; c.s[s] = (c.s[s] || 0) + 1;
    });
    var sRows = Object.keys(byS).map(function(k) { return [k, byS[k].n, byS[k].amt]; });
    var cRows = Object.keys(byC).sort(function(a, b) { return (parseInt(a, 10) || 99) - (parseInt(b, 10) || 99); }).map(function(k) { return [classToMr(k), byC[k].n, byC[k].amt].concat(sts.map(function(s) { return byC[k].s[s] || 0; })); });
    var hl2 = ['Reg No', 'नाव', 'वर्ग', 'तुकडी', 'शिष्यवृत्ती', 'योजना', 'रक्कम', 'स्थिती'];
    var lRows = list.map(function(x) { return [x.regNo, x.fullName, x.iyatta, x.tukdi, x.scholarshipName, x.scheme, x.amount, x.status]; });
    var totAmt = list.reduce(function(a, x) { return a + (parseFloat(x.amount) || 0); }, 0);
    arCsvStore.s1 = {name: 'Archive_' + yr + '_scholarship_status.csv', rows: [['स्थिती', 'संख्या', 'रक्कम']].concat(sRows)};
    arCsvStore.s2 = {name: 'Archive_' + yr + '_scholarship_class.csv', rows: [['वर्ग', 'संख्या', 'रक्कम'].concat(sts)].concat(cRows)};
    arCsvStore.s3 = {name: 'Archive_' + yr + '_scholarship_list.csv', rows: [hl2].concat(lRows)};
    body.innerHTML = '<b>स्थितीनिहाय</b> ' + arCsvBtn('s1', 'स्थिती') + arTbl(['स्थिती', 'संख्या', 'रक्कम (₹)'], sRows, ['एकूण', list.length, totAmt]) +
      '<b>वर्गनिहाय</b> ' + arCsvBtn('s2', 'वर्ग') + arTbl(['वर्ग', 'संख्या', 'रक्कम (₹)'].concat(sts), cRows) +
      '<b>यादी</b> ' + arCsvBtn('s3', 'यादी') + arFilterBar('arT_sc', lRows, 2, false, 'scholarship') + arTbl(hl2, lRows, null, {id: 'arT_sc', clsIdx: 2});
  } else if (name === 'att') {
    var ys = parseInt(yr.slice(0, 4), 10), months = [];
    for (var i = 0; i < 12; i++) { var m = 6 + i, yy = ys; if (m > 12) { m -= 12; yy = ys + 1; } months.push(yy + '-' + (m < 10 ? '0' : '') + m); }
    var checks = months.map(function(m) { return '<label style="margin-right:10px;white-space:nowrap"><input type="checkbox" class="ar_mchk" value="' + m + '" checked> ' + m + '</label>'; }).join('');
    body.innerHTML = '<div><b>महिने निवडा</b> (प्रत्येक महिना वेगळी विनंती):<br>' + checks + '</div><button class="btn btn-gold" style="margin:8px 0" onclick="arLoadAtt()">✅ हजेरी लोड करा</button><div id="ar_attOut"></div>';
    if (d.shown) arShowAtt();
  }
}
function arLoadAtt() {
  var picked = [].slice.call(document.querySelectorAll('.ar_mchk')).filter(function(c) { return c.checked; }).map(function(c) { return c.value; });
  if (!picked.length) { arSt('⚠️ किमान एक महिना निवडा.'); return; }
  var d = arS.data.att, seq = ++arS.seq, yr = arS.year, i = 0, out = document.getElementById('ar_attOut');
  d.months = {}; d.picked = picked; d.shown = false;
  (function next() {
    if (seq !== arS.seq || yr !== arS.year) return;
    if (i >= picked.length) { arSt(''); d.shown = true; arShowAtt(); return; }
    var m = picked[i];
    arSt('⏳ ' + m + ' (' + (i + 1) + '/' + picked.length + ')...');
    jsonpRequest({action: 'getAttendanceOverview', month: m, requesterRole: currentUser.role}, function(r) {
      if (seq !== arS.seq || yr !== arS.year) return;
      if (!r || r.status !== 'ok' || !r.rows) { arSt(errTxt(r)); return; }
      d.months[m] = r; i++; next();
    });
  })();
}
function arShowAtt() {
  var d = arS.data.att, out = document.getElementById('ar_attOut'); if (!out || !d.picked) return;
  var anyArch = false, html = '', csv = [['महिना', 'वर्ग', 'तुकडी', 'विद्यार्थी (सध्याचे)', 'हजेरी दिवस', 'सरासरी उपस्थिती %', 'गैरहजर-दिवस']];
  d.picked.forEach(function(m) {
    var r = d.months[m]; if (!r) return;
    if (r.archived) anyArch = true;
    var rows = r.rows.filter(function(x) { return x.days > 0; }).map(function(x) {
      csv.push([m, x.iyatta, x.tukdi, x.students, x.days, x.avgPct === null ? '' : x.avgPct, x.absentDays]);
      return [classToMr(x.iyatta) + ' ' + x.tukdi, x.students, x.days, x.avgPct === null ? '—' : x.avgPct + '%', x.absentDays];
    });
    html += '<b>' + arE(m) + '</b>' + (rows.length ? arTbl(['वर्ग', 'विद्यार्थी', 'दिवस', 'उपस्थिती', 'गैरहजर-दिवस'], rows) : '<div style="opacity:.7;margin:4px 0 10px">या महिन्यात हजेरी नोंद नाही.</div>');
  });
  arCsvStore.a1 = {name: 'Archive_' + arS.year + '_attendance.csv', rows: csv};
  archBanner('ar_anchor', anyArch);
  out.innerHTML = arCsvBtn('a1', 'हजेरी') + '<div class="pm-note">ℹ️ "विद्यार्थी" संख्या आजच्या वर्ग-यादीनुसार आहे (त्या वर्षीची नव्हे); दिवस व उपस्थिती % त्या महिन्याच्या हजेरीतून.</div>' + html;
}


// =====================================================================
// ===== V19.56 — Profile: 📚 सर्व वर्षांचा इतिहास (फक्त पाहणे) =====
// • बटण दाबल्यावरच: प्रथम विद्यार्थी-ओळख + वर्ष-यादी (कोणतीही Archive फाइल उघडत नाही), मग वर्षागणिक क्रमाने (नवे → जुने): core, नंतर घरी-गेलेले (el).
// • "थांबवा" किंवा दुसरा विद्यार्थी उघडल्यावर पुढच्या विनंत्या थांबतात. Cache/stale नाही.
// =====================================================================
var _hs = {reg: '', seq: 0, running: false};
function hsReset(d) {
  _hs.reg = (d && d.regNo) ? String(d.regNo) : ''; _hs.seq++; _hs.running = false;
  var card = document.getElementById('hsCard'); if (!card) return;
  card.style.display = (pmRoleOk() && _hs.reg) ? '' : 'none';
  var b = document.getElementById('hsBtn'), s = document.getElementById('hsStopBtn');
  if (b) { b.disabled = false; b.style.display = ''; }
  if (s) s.style.display = 'none';
  var o = document.getElementById('hs_out'); if (o) o.innerHTML = '';
  var st = document.getElementById('hs_status'); if (st) st.textContent = '';
  var pb = document.getElementById('hsPdfBtn'); if (pb) pb.style.display = 'none';
  _hs.data = null;
}
function hsSt(t) { var e = document.getElementById('hs_status'); if (e) e.textContent = t || ''; }
function hsStop() { _hs.seq++; _hs.running = false; document.getElementById('hsStopBtn').style.display = 'none'; document.getElementById('hsBtn').disabled = false; hsSt('⏹ थांबवले.'); }
function hsEnd(msg) { _hs.running = false; document.getElementById('hsStopBtn').style.display = 'none'; document.getElementById('hsBtn').disabled = false; hsSt(msg || ''); }
function hsStart() {
  var reg = _hs.reg; if (!reg || _hs.running) return;
  var seq = ++_hs.seq; _hs.running = true; _hs.data = {student: null, list: []};
  document.getElementById('hsBtn').disabled = true;
  document.getElementById('hsStopBtn').style.display = '';
  document.getElementById('hsPdfBtn').style.display = 'none';
  document.getElementById('hs_out').innerHTML = '';
  hsSt('⏳ विद्यार्थी-ओळख व वर्ष-यादी Load होत आहे...');
  function stale() { return seq !== _hs.seq || reg !== _hs.reg; }
  jsonpRequest({action: 'getStudentYearHistory', regNo: reg, meta: '1', requesterRole: currentUser.role}, function(m) {
    if (stale()) return;
    if (!m || m.status !== 'ok') { hsEnd(errTxt(m)); return; }
    var s = m.student || {}, note = '';
    _hs.data.student = s;
    if (s.status === 'passedout') note = '<div class="pm-note">ℹ️ हा विद्यार्थी पूर्वी उत्तीर्ण/Archive झालेला आहे (' + pmEsc(s.fullName || '') + ', इयत्ता ' + pmEsc(s.iyatta || '') + ' ' + pmEsc(s.tukdi || '') + ', ' + pmEsc(s.acYear || '') + '). इतिहास Reg No वरून वाचतो.</div>';
    else if (s.status === 'unknown') note = '<div class="pm-note">⚠️ हा Reg No सध्याच्या Students मध्ये किंवा Pass-out Archive मध्ये सापडला नाही; फक्त Reg No शी जुळणाऱ्या नोंदी दिसतील. (Delete केलेले विद्यार्थी कव्हर होत नाहीत.)</div>';
    document.getElementById('hs_out').innerHTML = note;
    var years = m.years || [], N = years.length;
    if (!N) { hsEnd('या विद्यार्थ्यासाठी कोणतेही वर्ष सापडले नाही.'); return; }
    // दोन वर्षे एकाच वेळी (प्रत्येक वर्षाचे core व el समांतर); निकाल मात्र नवे→जुने क्रमानेच दाखवतो
    var results = new Array(N), started = 0, inflight = 0, flushed = 0, MAXP = 2;
    function fetchYear(i) {
      var y = years[i], got = {}, pend = 2;
      function fin() { if (--pend > 0) return; results[i] = got; inflight--; flush(); pump(); }
      jsonpRequest({action: 'getStudentYearHistory', regNo: reg, year: y, part: 'core', requesterRole: currentUser.role}, function(r) { if (stale()) return; got.core = r; fin(); });
      jsonpRequest({action: 'getStudentYearHistory', regNo: reg, year: y, part: 'el', requesterRole: currentUser.role}, function(r) { if (stale()) return; got.el = r; fin(); });
    }
    function pump() { while (inflight < MAXP && started < N) { inflight++; fetchYear(started++); } }
    function flush() {
      while (flushed < N && results[flushed]) {
        var g = results[flushed], y = years[flushed];
        if (!g.core || g.core.status !== 'ok') hsBlockErr(y, errTxt(g.core));
        else {
          var elOk = g.el && g.el.status === 'ok';
          hsBlock(g.core, elOk ? g.el : null, elOk ? '' : errTxt(g.el));
          _hs.data.list.push({core: g.core, el: elOk ? g.el : null});
        }
        flushed++;
      }
      if (flushed >= N) { hsEnd('✅ पूर्ण (' + N + ' वर्षे).'); if (_hs.data.list.length) document.getElementById('hsPdfBtn').style.display = ''; }
      else hsSt('⏳ ' + flushed + '/' + N + ' वर्षे पूर्ण...');
    }
    pump();
  });
}
function hsBlockErr(y, msg) {
  var o = document.getElementById('hs_out');
  o.insertAdjacentHTML('beforeend', '<div class="hs-year"><h4>' + pmEsc(y) + '</h4><div class="pm-note">❌ ' + pmEsc(msg) + '</div></div>');
}
var HS_DIARY = {positive: '👍 Positive', warning: '⚠️ Warning', scholarship: '🎓 Scholarship', personal: '📝 वैयक्तिक'};
function hsBlock(c, el, elErr) {
  var cls = c.cls || {}, a = c.attendance || {}, f = c.fees || {}, sch = c.scholarship || [], dy = c.diary || [], tr = c.transport;
  var hasAtt = (a.absentDays > 0) || (a.markedDays > 0), hasFee = !!f.has, hasEl = el && el.records && el.records.length > 0;
  var any = hasAtt || hasFee || hasEl || sch.length || dy.length || tr || cls.iyatta;
  var head = '<h4>' + (c.archived ? '📦 ' : '') + pmEsc(c.year) + (cls.iyatta ? ' — इयत्ता ' + pmEsc(cls.iyatta) + (cls.tukdi ? '-' + pmEsc(cls.tukdi) : '') + (cls.roll ? ' | हजेरी क्र. ' + pmEsc(cls.roll) : '') : '') + '</h4>';
  var h = '<div class="hs-year">' + head;
  if (c.archived) h += '<div class="arch-banner">📦 Archive — फक्त पाहणे.</div>';
  if (!any) { h += '<div class="hs-empty">या वर्षाची कोणतीही नोंद नाही.</div></div>'; document.getElementById('hs_out').insertAdjacentHTML('beforeend', h); return; }
  if (cls.source && cls.source !== 'Students') h += '<div class="hs-empty">वर्ग-स्रोत: ' + pmEsc(cls.source) + (cls.roll ? '' : ' (त्या वर्षीचा हजेरी क्रमांक साठवलेला नाही)') + '</div>';
  else if (!cls.iyatta) h += '<div class="hs-empty">या वर्षाचा वर्ग निश्चित करता आला नाही — उपस्थिती % काढता आला नाही.</div>';
  // हजेरी
  h += '<div style="margin-top:6px"><b>✅ हजेरी:</b> गैरहजर <b>' + (a.absentDays || 0) + '</b> दिवस' + (a.markedDays !== null && a.markedDays !== undefined ? ' / हजेरी भरलेले ' + a.markedDays + ' दिवस' : '') + (a.pct !== null && a.pct !== undefined ? ' → उपस्थिती <b>' + a.pct + '%</b>' : '') + '</div>';
  if (a.months && a.months.length) {
    h += '<details><summary>महिनावार / गैरहजर तारखा</summary>' + a.months.map(function(m) { return pmEsc(m.month) + ': ' + m.absent + ' गैरहजर' + (m.markedDays !== null ? ' / ' + m.markedDays + ' दिवस' : ''); }).join('<br>') +
      ((a.absentDates && a.absentDates.length) ? '<div style="margin-top:6px">' + a.absentDates.map(function(x) { return pmEsc(tchFmtDate(x.date)) + (x.reason ? ' (' + pmEsc(x.reason) + ')' : ''); }).join(', ') + '</div>' : '') + '</details>';
  }
  // फी
  if (hasFee) {
    h += '<div style="margin-top:6px"><b>💰 फी:</b> एकूण ' + pmMoney(f.total) + ', मागील थकबाकी ' + pmMoney(f.opening) + ', जमा ' + pmMoney(f.paid) + ', बाकी <b>' + pmMoney(f.balance) + '</b></div>';
    if (f.totalAssumed) h += '<div class="pm-note">⚠️ या वर्षाची एकूण फी नोंदीत नसल्याने सध्याच्या सेटिंगनुसार धरली आहे — "बाकी" अंदाजित.</div>';
    if (f.installments && f.installments.length) h += '<details><summary>' + f.installments.length + ' installments</summary>' + f.installments.map(function(x) { return pmEsc(tchFmtDate(x.date)) + ' — ' + pmMoney(x.amount) + ' (' + pmEsc(x.by || '') + ')'; }).join('<br>') + '</details>';
  } else h += '<div class="hs-empty" style="margin-top:6px">💰 फी: नोंद नाही</div>';
  // घरी गेलेले
  if (el) {
    h += '<div style="margin-top:6px"><b>🚪 घरी जाण्याच्या नोंदी:</b> ' + (el.records.length ? el.records.length + ' (गेले: ' + el.gone + ')' : 'नाही') + '</div>';
    if (el.records.length) h += '<details><summary>तारखा</summary>' + el.records.map(function(x) { return pmEsc(tchFmtDate(x.date)) + (x.period ? ' — तास ' + x.period : '') + ' — ' + (x.status === 'gone' ? 'गेला ✅' : (x.status === 'notgone' ? 'गेला नाही' : 'परवानगी/बाकी')); }).join('<br>') + '</details>';
  } else if (elErr) h += '<div class="pm-note">❌ घरी-जाण्याच्या नोंदी Load झाल्या नाहीत: ' + pmEsc(elErr) + '</div>';
  // शिष्यवृत्ती
  h += '<div style="margin-top:6px"><b>🎓 शिष्यवृत्ती:</b> ' + (sch.length ? sch.map(function(x) { return pmEsc(x.scholarshipName || '') + (x.scheme ? ' (' + pmEsc(x.scheme) + ')' : '') + ' — ' + pmMoney(x.amount) + ' — ' + pmEsc(x.status || ''); }).join('; ') : 'नाही') + '</div>';
  // Diary
  var pos = dy.filter(function(x) { return x.type === 'positive'; }).length, warn = dy.filter(function(x) { return x.type === 'warning'; }).length;
  h += '<div style="margin-top:6px"><b>📔 Diary:</b> 👍 ' + pos + ' / ⚠️ ' + warn + (dy.length - pos - warn ? ' / इतर ' + (dy.length - pos - warn) : '') + '</div>';
  if (dy.length) h += '<details><summary>नोंदी</summary>' + dy.map(function(x) { return '<b>' + pmEsc(HS_DIARY[x.type] || x.type) + '</b> (' + pmEsc(tchFmtDate(x.date)) + ') ' + pmEsc(x.remark || ''); }).join('<br>') + '</details>';
  // प्रवास
  h += '<div style="margin-top:6px"><b>🚌 प्रवास:</b> ' + (tr ? pmEsc(tr.nativeVillage || '—') + ' | ' + pmEsc(tr.travelMode || '—') + ' | ' + pmEsc(tr.transportContact || '—') : 'नोंद नाही') + '</div>';
  h += '</div>';
  document.getElementById('hs_out').insertAdjacentHTML('beforeend', h);
}


// =====================================================================
// ===== V19.57 — Archive: सर्व CSV एका ZIP मध्ये; Archive आरोग्य तपासणी; Backup-गेट =====
// =====================================================================
function arAttCsvOnly() {
  var d = arS.data.att; if (!d || !d.picked) return;
  var csv = [['महिना', 'वर्ग', 'तुकडी', 'विद्यार्थी (सध्याचे)', 'हजेरी दिवस', 'सरासरी उपस्थिती %', 'गैरहजर-दिवस']];
  d.picked.forEach(function(m) { var r = d.months[m]; if (!r) return; r.rows.filter(function(x) { return x.days > 0; }).forEach(function(x) { csv.push([m, x.iyatta, x.tukdi, x.students, x.days, x.avgPct === null ? '' : x.avgPct, x.absentDays]); }); });
  arCsvStore.a1 = {name: 'Archive_' + arS.year + '_attendance.csv', rows: csv};
}
function arDownloadAll() {
  if (!arS.year) { arSt('⚠️ आधी वर्ष निवडून "लोड करा" दाबा.'); return; }
  var yr = arS.year, seq = ++arS.seq, steps = ['fees', 'transport', 'sch', 'att'], i = 0, prevTab = arS.tab;
  function fail(r) { arSt(errTxt(r)); }
  function finish() {
    var items = Object.keys(arCsvStore).map(function(k) { return arCsvStore[k]; }).filter(function(x) { return x.name.indexOf('Archive_' + yr + '_') === 0; });
    if (!items.length) { arSt('⚠️ डाउनलोड करण्यासाठी काहीच नाही.'); return; }
    arTab(prevTab);
    arSt('✅ ' + items.length + ' CSV तयार.');
    try {
      if (!window.PizZip) throw new Error('nozip');
      var zip = new PizZip();
      items.forEach(function(x) { zip.file(x.name, '\uFEFF' + arCsvText(x.rows)); });
      var blob = zip.generate({type: 'blob', mimeType: 'application/zip'});
      if (window.saveAs) saveAs(blob, 'Archive_' + yr + '_all_csv.zip');
      else { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'Archive_' + yr + '_all_csv.zip'; document.body.appendChild(a); a.click(); setTimeout(function() { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
    } catch (e) { items.forEach(function(x, k) { setTimeout(function() { arCsv(x.name, x.rows); }, k * 400); }); }   // ZIP जमले नाही तर एक-एक फाइल
  }
  function next() {
    if (seq !== arS.seq || yr !== arS.year) return;
    if (i >= steps.length) { finish(); return; }
    var n = steps[i++];
    if (n === 'att') {
      arS.data.att = arS.data.att || {months: {}, picked: null};
      var d = arS.data.att, ys = parseInt(yr.slice(0, 4), 10), months = [];
      for (var k = 0; k < 12; k++) { var m = 6 + k, yy = ys; if (m > 12) { m -= 12; yy = ys + 1; } months.push(yy + '-' + (m < 10 ? '0' : '') + m); }
      if (d.shown && d.picked && d.picked.length === 12) { arAttCsvOnly(); next(); return; }
      d.months = {}; d.picked = months; var q = 0;
      (function nm() {
        if (seq !== arS.seq || yr !== arS.year) return;
        if (q >= months.length) { d.shown = true; arAttCsvOnly(); next(); return; }
        arSt('⏳ हजेरी ' + months[q] + ' (' + (q + 1) + '/12)...');
        jsonpRequest({action: 'getAttendanceOverview', month: months[q], requesterRole: currentUser.role}, function(r) {
          if (seq !== arS.seq || yr !== arS.year) return;
          if (!r || r.status !== 'ok' || !r.rows) { fail(r); return; }
          d.months[months[q]] = r; q++; nm();
        });
      })();
      return;
    }
    if (arS.data[n]) { arRender(n); next(); return; }
    arSt('⏳ ' + n + ' Load होत आहे...');
    var req = n === 'sch' ? {action: 'getScholarship', year: yr} : {action: 'getArchiveReport', year: yr, section: n};
    req.requesterRole = currentUser.role;
    jsonpRequest(req, function(r) {
      if (seq !== arS.seq || yr !== arS.year) return;
      if (!r || r.status !== 'ok') { fail(r); return; }
      arS.data[n] = r; arRender(n); next();
    });
  }
  next();
}

// ---- #9: Archive आरोग्य तपासणी ----
function arHealth() {
  var box = document.getElementById('ar_health');
  box.innerHTML = '⏳ Archive वर्षांची यादी...';
  jsonpRequest({action: 'getArchiveHealth', requesterRole: currentUser.role}, function(L) {
    if (!L || L.status !== 'ok') { box.innerHTML = '<div class="pm-note">❌ ' + arE(errTxt(L)) + '</div>'; return; }
    var yrs = L.years || [];
    if (!yrs.length) { box.innerHTML = '<div>ℹ️ अजून कोणतेही वर्ष Archive झालेले नाही.</div>'; return; }
    box.innerHTML = '<b>🩺 Archive तपासणी</b>' + (L.orphanIds && L.orphanIds.length ? '<div class="pm-note">⚠️ Archive-यादीत नसलेल्या पण फाइल-नोंद असलेल्या वर्षांच्या नोंदी: ' + arE(L.orphanIds.join(', ')) + '</div>' : '') +
      yrs.map(function(y) { return '<div class="ar-hcard" id="arh_' + y.year + '"><b>📦 ' + arE(y.year) + '</b> — ⏳ तपासत आहे...</div>'; }).join('');
    var i = 0;
    (function next() {
      if (i >= yrs.length) return;
      var y = yrs[i++].year;
      jsonpRequest({action: 'getArchiveHealth', year: y, requesterRole: currentUser.role}, function(r) {
        var el = document.getElementById('arh_' + y); if (!el) return;
        if (!r || r.status !== 'ok') { el.innerHTML = '<b>📦 ' + arE(y) + '</b> — ❌ ' + arE(errTxt(r)); next(); return; }
        var g = r.groups ? Object.keys(r.groups).map(function(k) { return arE(k) + ' ' + r.groups[k]; }).join(', ') : '';
        var rw = r.rows ? Object.keys(r.rows).map(function(k) { return arE(k) + ': ' + (r.rows[k] === null ? '—' : r.rows[k]); }).join(' | ') : '';
        el.innerHTML = '<b>📦 ' + arE(y) + '</b> — ' + (r.ok ? '✅ ठीक' : '❌ समस्या') +
          (r.problems || []).map(function(p) { return '<div class="pm-note" style="background:#ffe5e5;border-color:#e08a8a;color:#7a1a1a">❌ ' + arE(p) + '</div>'; }).join('') +
          (r.opened ? '<div style="font-size:12.5px;margin-top:4px">Sheets: ' + r.sheetCount + ' (' + g + ')<br>नोंदी — ' + rw + (r.lastUpdated ? '<br>शेवटचा बदल: ' + arE(String(r.lastUpdated).slice(0, 10)) : '') + '</div>' : '') +
          (r.warnings || []).map(function(w) { return '<div class="pm-note">⚠️ ' + arE(w) + '</div>'; }).join('') +
          '<div style="font-size:12.5px;margin-top:4px">Backup यादीत: <b>' + (r.inBackupList ? 'होय' : 'नाही') + '</b>' +
          (currentUser.role === 'super' && r.hasId ? ' <button class="btn btn-blue btn-sm" onclick="arBackupFile(\'' + arE(y) + '\')">📥 एकदाची प्रत बनवा</button>' : '') +
          (r.url ? ' <a href="' + arE(r.url) + '" target="_blank" rel="noopener">फाइल उघडा</a>' : '') + '</div>';
        next();
      });
    })();
  });
}
function arBackupFile(y) {
  if (!confirm(y + ' च्या Archive फाइलची एक प्रत Drive च्या "SGS_Auto_Backups" फोल्डरमध्ये बनवायची?')) return;
  arSt('⏳ प्रत बनवत आहे...');
  smartSaveRaw({action: 'backupArchiveFile', year: y, requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    arSt(r && r.status === 'ok' ? '✅ प्रत बनली: ' + ((r.extra && r.extra.name) || '') : '❌ ' + friendlyMsg((r && r.message) || 'Failed'));
  });
}

// ---- #10: Archive / नवे वर्ष करण्यापूर्वी ताजा Backup ----
function saBackupGate(proceed) {
  jsonpRequest({action: 'getBackupStatus', requesterRole: currentUser.role}, function(r) {
    var t = (r && r.status === 'ok' && r.last && r.last.ok && r.last.time) ? new Date(r.last.time).getTime() : 0;
    if (t && (Date.now() - t) <= 48 * 3600 * 1000) { proceed(''); return; }
    var age = t ? Math.round((Date.now() - t) / 3600000) + ' तासांपूर्वी' : 'एकही यशस्वी Backup नाही / स्थिती कळली नाही';
    if (confirm('⚠️ ताजा Backup नाही (' + age + ').\n\nOK = आत्ता Backup घ्या व मग पुढे जा.\nCancel = पुढचा पर्याय पाहा.')) {
      smartSaveRaw({action: 'runBackup', requesterUser: currentUser.username, requesterRole: currentUser.role}, function(rb) {
        if (rb && rb.status === 'ok') proceed(''); else alert('❌ Backup अयशस्वी: ' + ((rb && rb.message) || '') + '\nपुढे जात नाही.');
      });
    } else if (confirm('Backup शिवाय पुढे जायचे? (धोकादायक — चूक झाल्यास परत मिळवता येणार नाही)')) proceed('1');
  });
}
function arBackupLine() {
  var el = document.getElementById('ar_bk'); if (!el || currentUser.role !== 'super') return;
  jsonpRequest({action: 'getBackupStatus', requesterRole: currentUser.role}, function(r) {
    if (!r || r.status !== 'ok') return;
    var t = (r.last && r.last.ok && r.last.time) ? new Date(r.last.time).getTime() : 0;
    var h = t ? Math.round((Date.now() - t) / 3600000) : null;
    el.innerHTML = t ? ((h <= 48 ? '✅' : '⚠️') + ' शेवटचा यशस्वी Backup: ' + (h < 48 ? h + ' तासांपूर्वी' : Math.round(h / 24) + ' दिवसांपूर्वी') + (h > 48 ? ' — Archive करण्यापूर्वी Backup घ्या.' : '')) : '⚠️ अजून एकही यशस्वी Backup नाही.';
  });
}


// ---- #5: इतिहास सारांश PDF (A4) — विद्यमान html2canvas + jsPDF पद्धत (मराठी फॉन्ट बरोबर दिसतो) ----
function hsPdfYearHtml(c, el) {
  var cls = c.cls || {}, a = c.attendance || {}, f = c.fees || {}, sch = c.scholarship || [], dy = c.diary || [], tr = c.transport;
  var cap = function(arr, n, fn) { return arr.slice(0, n).map(fn).join(', ') + (arr.length > n ? ' … +' + (arr.length - n) : ''); };
  var h = '<div style="border:0.3mm solid #bbb;border-radius:2mm;padding:3mm 4mm;margin-bottom:3mm;font-size:9pt;line-height:1.45">' +
    '<div style="font-weight:800;font-size:10.5pt;color:#1a2a4a">' + (c.archived ? '📦 ' : '') + pmEsc(c.year) + (cls.iyatta ? ' — इयत्ता ' + pmEsc(cls.iyatta) + (cls.tukdi ? '-' + pmEsc(cls.tukdi) : '') + (cls.roll ? ' | हजेरी क्र. ' + pmEsc(cls.roll) : '') : '') + '</div>';
  var any = (a.absentDays > 0) || (a.markedDays > 0) || f.has || (el && el.records && el.records.length) || sch.length || dy.length || tr || cls.iyatta;
  if (!any) return h + '<div style="color:#777">या वर्षाची कोणतीही नोंद नाही.</div></div>';
  h += '<div><b>हजेरी:</b> गैरहजर ' + (a.absentDays || 0) + ' दिवस' + (a.markedDays !== null && a.markedDays !== undefined ? ' / हजेरी भरलेले ' + a.markedDays : '') + (a.pct !== null && a.pct !== undefined ? ' → उपस्थिती ' + a.pct + '%' : '') + '</div>';
  if (a.absentDates && a.absentDates.length) h += '<div style="color:#444">गैरहजर तारखा: ' + cap(a.absentDates, 40, function(x) { return pmEsc(tchFmtDate(x.date)); }) + '</div>';
  h += f.has ? '<div><b>फी:</b> एकूण ' + pmMoney(f.total) + ', मागील थकबाकी ' + pmMoney(f.opening) + ', जमा ' + pmMoney(f.paid) + ', बाकी <b>' + pmMoney(f.balance) + '</b>' + (f.totalAssumed ? ' <i>(एकूण फी अंदाजित)</i>' : '') + '</div>' +
    ((f.installments && f.installments.length) ? '<div style="color:#444">हप्ते: ' + cap(f.installments, 12, function(x) { return pmEsc(tchFmtDate(x.date)) + ' ' + pmMoney(x.amount); }) + '</div>' : '') : '<div style="color:#777"><b>फी:</b> नोंद नाही</div>';
  if (el) h += '<div><b>घरी जाण्याच्या नोंदी:</b> ' + (el.records.length ? el.records.length + ' (गेले: ' + el.gone + ') — ' + cap(el.records, 20, function(x) { return pmEsc(tchFmtDate(x.date)); }) : 'नाही') + '</div>';
  h += '<div><b>शिष्यवृत्ती:</b> ' + (sch.length ? sch.map(function(x) { return pmEsc(x.scholarshipName || '') + ' ' + pmMoney(x.amount) + ' (' + pmEsc(x.status || '') + ')'; }).join('; ') : 'नाही') + '</div>';
  var pos = dy.filter(function(x) { return x.type === 'positive'; }).length, warn = dy.filter(function(x) { return x.type === 'warning'; }).length;
  h += '<div><b>Diary:</b> Positive ' + pos + ' / Warning ' + warn + '</div>';
  var rem = dy.filter(function(x) { return x.type === 'positive' || x.type === 'warning'; });
  if (rem.length) h += '<div style="color:#444">' + cap(rem, 10, function(x) { var t = String(x.remark || ''); return (x.type === 'warning' ? '⚠ ' : '👍 ') + pmEsc(tchFmtDate(x.date)) + ' ' + pmEsc(t.length > 70 ? t.slice(0, 70) + '…' : t); }) + '</div>';
  h += '<div><b>प्रवास:</b> ' + (tr ? pmEsc(tr.nativeVillage || '—') + ' | ' + pmEsc(tr.travelMode || '—') + ' | ' + pmEsc(tr.transportContact || '—') : 'नोंद नाही') + '</div></div>';
  return h;
}
function hsPdf() {
  if (!_hs.data || !_hs.data.list.length) return;
  var btn = document.getElementById('hsPdfBtn'), orig = btn.textContent, s = _hs.data.student || {};
  btn.disabled = true; btn.textContent = '⏳ PDF तयार होत आहे...';
  var pdfW = 210, MAXH = 1020;   // px: (297 − 2×12) मिमी ≈ 1032px (96dpi) — थोडी जागा सोडली
  var container = document.createElement('div');
  container.style.cssText = 'position:fixed;left:-99999px;top:0;';
  document.body.appendChild(container);
  var pages = [];
  function newPage(first) {
    var page = document.createElement('div');
    page.style.cssText = 'width:' + pdfW + 'mm;min-height:297mm;padding:12mm;box-sizing:border-box;background:#fff;font-family:"Kokila","Noto Sans Devanagari","Mukta",sans-serif;color:#111;position:relative';
    var inner = document.createElement('div'); page.appendChild(inner);
    if (first) inner.innerHTML = '<div style="text-align:center;margin-bottom:4mm"><div style="font-size:16pt;font-weight:800;color:#1a2a4a">श्री. गो. से. हायस्कूल, पाचोरा</div>' +
      '<div style="font-size:11pt;font-weight:700;margin-top:1mm">विद्यार्थी — सर्व वर्षांचा इतिहास सारांश</div>' +
      '<div style="font-size:9.5pt;margin-top:1.5mm">' + pmEsc(s.fullName || '') + ' | Reg No: ' + pmEsc(s.regNo || _hs.reg) + (s.iyatta ? ' | सध्याचा वर्ग: ' + pmEsc(s.iyatta) + (s.tukdi ? '-' + pmEsc(s.tukdi) : '') : '') + ' | दिनांक: ' + todayDate() + '</div></div>';
    container.appendChild(page); pages.push({page: page, inner: inner});
    return pages[pages.length - 1];
  }
  var cur = newPage(true);
  _hs.data.list.forEach(function(x) {
    var d = document.createElement('div'); d.innerHTML = hsPdfYearHtml(x.core, x.el);
    cur.inner.appendChild(d);
    if (cur.inner.offsetHeight > MAXH && cur.inner.children.length > 1) { cur.inner.removeChild(d); cur = newPage(false); cur.inner.appendChild(d); }
  });
  pages.forEach(function(p, i) { p.inner.insertAdjacentHTML('beforeend', '<div style="text-align:right;font-size:8pt;color:#777;margin-top:2mm">पान ' + (i + 1) + '/' + pages.length + '</div>'); });
  var doc = null, idx = 0, pdfH = 297;
  function done(err) {
    if (container.parentNode) container.parentNode.removeChild(container);
    btn.disabled = false; btn.textContent = orig;
    if (err) { alert('❌ PDF त्रुटी: ' + err.message); return; }
    doc.save('Student_History_' + String(s.regNo || _hs.reg).replace(/[^\w-]/g, '_') + '_' + new Date().toISOString().slice(0, 10) + '.pdf');
  }
  function renderNext() {
    if (idx >= pages.length) { done(null); return; }
    html2canvas(pages[idx].page, {scale: 2.5, useCORS: true, backgroundColor: '#ffffff', logging: false}).then(function(canvas) {
      var asp = canvas.width / canvas.height, w = pdfW, h = pdfW / asp;
      if (h > pdfH) { h = pdfH; w = pdfH * asp; }
      if (!doc) doc = new window.jspdf.jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4', compress: true});
      else doc.addPage('a4', 'portrait');
      doc.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', (pdfW - w) / 2, 0, w, h);
      idx++; renderNext();
    }).catch(done);
  }
  var go = function() { requestAnimationFrame(function() { requestAnimationFrame(renderNext); }); };
  if (document.fonts && document.fonts.ready) Promise.all([document.fonts.load('400 12pt "Noto Sans Devanagari"'), document.fonts.load('700 12pt "Noto Sans Devanagari"'), document.fonts.ready]).then(go).catch(go);
  else go();
}


// =====================================================================
// ===== V19.58 — LC: "या वर्गात कधीपासून शिकत होता" = महिना (dropdown, English) + वर्ष (manual) =====
// • लपवलेला lc_stxt82 मध्ये "YYYY-MM-01" (महिना+वर्ष) किंवा "YYYY" (फक्त वर्ष) साठवतो — छापील/Word/सर्व्हर कोड तोच राहतो.
// • महिना न निवडता फक्त वर्ष दिल्यास वर्षच छापले जाते; वर्ष चुकीचे/रिकामे असल्यास मूल्य रिकामे (लाल किनार).
// =====================================================================
function lcClassStartCompose() {
  var mEl = document.getElementById('lc_stxt82_m'), yEl = document.getElementById('lc_stxt82_y'), hid = document.getElementById('lc_stxt82');
  if (!mEl || !yEl || !hid) return;
  var m = mEl.value, y = (yEl.value || '').trim();
  var ok = /^\d{4}$/.test(y) && +y >= 1980 && +y <= 2100;
  yEl.style.borderColor = ((y && !ok) || (m && !y)) ? '#c0392b' : '';
  hid.value = ok ? (m ? y + '-' + m + '-01' : y) : '';
}
function lcClassStartMr() {
  var v = (document.getElementById('lc_stxt82') || {}).value || '';
  if (!v) return '';
  var p = v.split('-'), mr = ['', 'जानेवारी', 'फेब्रुवारी', 'मार्च', 'एप्रिल', 'मे', 'जून', 'जुलै', 'ऑगस्ट', 'सप्टेंबर', 'ऑक्टोबर', 'नोव्हेंबर', 'डिसेंबर'];
  return [mr[parseInt(p[1], 10)] || '', p[0] || ''].filter(Boolean).join(' ');
}

// =====================================================================
// ===== V19.58 — आवृत्ती-जुळणी: ॲप (GitHub) व सर्व्हर (Apps Script) यांच्या आवृत्त्या =====
// • सर्व्हर नवा, ॲप जुना  → "ॲप Refresh करा" (सर्वांना)   • ॲप नवा, सर्व्हर जुना → "Apps Script Deploy करा" (फक्त Super/Master)
// =====================================================================
function verParts(v) { var m = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(String(v || '')); return m ? [+m[1], +m[2], +(m[3] || 0)] : null; }
function verCmp(a, b) { var x = verParts(a), y = verParts(b); if (!x || !y) return 0; for (var i = 0; i < 3; i++) { if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1; } return 0; }
function verMinorCmp(a, b) { var x = verParts(a), y = verParts(b); if (!x || !y) return 0; return x[0] !== y[0] ? (x[0] > y[0] ? 1 : -1) : (x[1] !== y[1] ? (x[1] > y[1] ? 1 : -1) : 0); }
var _srvVer = null, _verAsked = false;
function verBanner(html) {
  var b = document.getElementById('verBanner');
  if (!b) { b = document.createElement('div'); b.id = 'verBanner'; b.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;background:#fff4d6;border:1px solid #e0c46a;color:#6a4a00;border-radius:10px;padding:8px 12px;font-size:13px;box-shadow:0 2px 8px rgba(0,0,0,.25)'; document.body.appendChild(b); }
  b.innerHTML = html;
}
function verRefreshNow() {
  try { if (window.caches) caches.keys().then(function(ks) { return Promise.all(ks.map(function(k) { return caches.delete(k); })); }).then(function() { location.reload(); }); else location.reload(); } catch (e) { location.reload(); }
}
function verShowIfNeeded() {
  if (!_srvVer) return;
  var c = verCmp(_srvVer, APP_VERSION);
  if (c > 0) verBanner('🔄 नवी आवृत्ती (' + pmEsc(_srvVer) + ') उपलब्ध आहे; तुमचे ॲप ' + pmEsc(APP_VERSION) + ' आहे. <button class="btn btn-gold btn-sm" onclick="verRefreshNow()">Refresh करा</button>');
  else if (c < 0 && verMinorCmp(_srvVer, APP_VERSION) < 0 && isMasterOrClerk()) verBanner('⚠️ सर्व्हर (Apps Script) जुना आहे: ' + pmEsc(_srvVer) + ' (ॲप ' + pmEsc(APP_VERSION) + '). Apps Script मध्ये Deploy → New version करा. <button class="btn btn-gray btn-sm" onclick="document.getElementById(\'verBanner\').remove()">ठीक</button>');
}
function verCheck() {
  if (_verAsked) { verShowIfNeeded(); return; }
  _verAsked = true;
  try { jsonpRequest({action: 'ping'}, function(r) { if (r && r.status === 'ok' && r.version) { _srvVer = r.version; verShowIfNeeded(); } if (r && r.status === 'ok' && r.acYear) acYearSet(r.acYear); }); } catch (e) {}
}
(function() {
  var _aru = applyRoleUI;
  applyRoleUI = function() { var rv = _aru.apply(this, arguments); try { setTimeout(verCheck, 1500); } catch (e) {} return rv; };
})();


// =====================================================================
// ===== V19.59 — LC: Reg No शोधल्यावर "LC" Sheet मधील पूर्वीची नोंद आपोआप भरणे =====
// • मूळ विद्यार्थी माहिती (Students) आधीप्रमाणेच. LC विशेष माहिती + "इतर शैक्षणिक माहिती" = LC Sheet च्या त्या Reg No च्या शेवटच्या नोंदीतून.
// • नोंद नसल्यास LC-विशेष माहिती रिकामी (Conduct/Progress फक्त डीफॉल्ट; प्रवेश दिनांक/इयत्ता Students मधून).
// =====================================================================
var _lcSeq = 0;
var LC_REC_FIELDS = {admissionDate: 'lc_stxt57', admissionClass: 'lc_stxt58', lcLeaveDate: 'lc_stxt65', lcLeaveClass: 'lc_stxt66',
  lcNo: 'lc_stxt72', lcDate: 'lc_stxt71', conduct: 'lc_stxt73', progress: 'lc_stxt74', stxt75: 'lc_stxt75', stxt76: 'lc_stxt76',
  remarks: 'lc_stxt64', medium: 'lc_stxt59', nextSchool: 'lc_stxt77', lcCount: 'lc_stxt78', feeStatus: 'lc_stxt79',
  stxt60: 'lc_stxt60', stxt61: 'lc_stxt61', stxt62: 'lc_stxt62', stxt63: 'lc_stxt63', stxt67: 'lc_stxt67', stxt68: 'lc_stxt68',
  stxt69: 'lc_stxt69', stxt70: 'lc_stxt70', nationalityType: 'lc_stxt80'};
function lcSetVal(id, v) { var e = document.getElementById(id); if (e) e.value = (v === null || v === undefined) ? '' : String(v); }
function lcApplyDefaults() { lcSetVal('lc_stxt21', 'भारतीय'); lcSetVal('lc_stxt22', 'मराठी'); lcSetVal('lc_stxt73', 'चांगला'); lcSetVal('lc_stxt74', 'चांगली'); }
function lcResetSpecific() {
  // प्रवेश दिनांक / प्रवेशावेळी इयत्ता (57, 58) Students मधून आलेले — त्यांना हात लावत नाही
  Object.keys(LC_REC_FIELDS).forEach(function(k) { var id = LC_REC_FIELDS[k]; if (id !== 'lc_stxt57' && id !== 'lc_stxt58') lcSetVal(id, ''); });
  lcSetVal('lc_stxt82_m', ''); lcSetVal('lc_stxt82_y', ''); lcSetVal('lc_stxt82', '');
  lcSetVal('lc_stxt73', 'चांगला'); lcSetVal('lc_stxt74', 'चांगली');
}
function lcIsoDate(v) {   // date input ला yyyy-mm-dd हवे
  v = String(v || '').trim(); if (!v) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  var m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(v);
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
}
function lcSetSelectLoose(id, v) {   // "7" / "7th" / "7 वी" — जवळचा पर्याय निवडतो
  var e = document.getElementById(id); if (!e) return; v = String(v || '').trim(); if (!v) { e.value = ''; return; }
  var opts = [].slice.call(e.options), hit = opts.filter(function(o) { return o.value === v || o.text === v; })[0];
  if (!hit) { var n = parseInt(v, 10); if (n) hit = opts.filter(function(o) { return parseInt(o.value, 10) === n; })[0]; }
  e.value = hit ? hit.value : '';
}
function lcFillFromRecord(d) {
  Object.keys(LC_REC_FIELDS).forEach(function(k) {
    var id = LC_REC_FIELDS[k], v = d[k]; if (v === undefined || v === null || String(v).trim() === '') return;   // LC नोंदीत रिकामे असल्यास आहे ते तसेच
    if (k === 'admissionDate' || k === 'lcLeaveDate' || k === 'lcDate') lcSetVal(id, lcIsoDate(v));
    else if (k === 'admissionClass' || k === 'lcLeaveClass') lcSetSelectLoose(id, v);
    else lcSetVal(id, v);
  });
  var cs = String(d.classStartDate || '').trim();
  if (cs) {
    var m = /^(\d{4})(?:-(\d{2}))?/.exec(cs);
    if (m) { lcSetVal('lc_stxt82_y', m[1]); lcSetVal('lc_stxt82_m', m[2] || ''); lcClassStartCompose(); }
  }
}
function lcLoadSaved(sd, q, mainMsg) {
  var seq = ++_lcSeq;
  jsonpRequest({action: 'getLCByReg', regNo: sd.regNo || '', studentId: sd.studentId || q || '', requesterRole: currentUser && currentUser.role}, function(r) {
    if (seq !== _lcSeq) return;   // दरम्यान दुसरा Reg No शोधला / Clear केला
    if (!r || r.status !== 'ok') { showStatus('lc', mainMsg + ' | ⚠️ LC नोंद तपासता आली नाही: ' + friendlyMsg((r && r.message) || 'Failed'), 'err'); return; }
    if (!r.found) { showStatus('lc', mainMsg + ' | ℹ️ या Reg No ची LC नोंद नाही — LC विशेष माहिती रिकामी आहे.', 'ok'); return; }
    lcFillFromRecord(r.data || {});
    if (isCertRole_()) lcSetVal('lc_stxt72', '');
    applyFormPermissions();
    updateLcWorkflowButtons();
    var appTxt = (r.data && r.data.approvedBy) ? (' | मंजुरी: ' + r.data.approvedBy) : '';
    showStatus('lc', mainMsg + ' | 📄 पूर्वीची LC नोंद भरली' + (r.data && r.data.lcNo ? ' (LC क्र. ' + r.data.lcNo + ')' : '') + appTxt + (r.count > 1 ? ' — एकूण ' + r.count + ' नोंदी, शेवटची वापरली' : ''), 'ok');
  });
}


// =====================================================================
// ===== V19.60 — 🔎 डेटा तपासणी पान (Super): डेटा गुणवत्ता • वर्ष-अखेर पूर्वतपासणी • Sheet आकार =====
// सर्व फक्त वाचन. Load बटण/टॅब उघडल्यावरच; Cache/stale नाही.
// =====================================================================
var DQ_LABELS = {dup_reg: '🔁 दुबार Reg No', dob_missing: '📅 जन्मतारीख रिकामी', dob_invalid: '📅 जन्मतारीख चुकीची', wa_missing: '📵 WhatsApp रिकामा', wa_bad: '📵 WhatsApp १० अंकी नाही', age_mismatch: '🎂 वय-वर्ग न जुळणे', photo_missing: '🖼️ फोटो नाही'};
var DQ_ORDER = ['dup_reg', 'dob_missing', 'dob_invalid', 'wa_missing', 'wa_bad', 'age_mismatch', 'photo_missing'];
var dqS = {tab: 'q', seq: 0};
function dqSt(t) { var e = document.getElementById('dq_status'); if (e) e.textContent = t || ''; }
function dqInit() { if (!currentUser || currentUser.role !== 'super') return; dqTab(dqS.tab || 'q'); }
function dqTab(name) {
  dqS.tab = name; var seq = ++dqS.seq;
  [].forEach.call(document.querySelectorAll('.dq-tabbtn'), function(b) { b.className = 'btn ' + (b.getAttribute('data-tab') === name ? 'btn-gold' : 'btn-gray') + ' dq-tabbtn'; });
  var body = document.getElementById('dq_body'); body.innerHTML = '';
  if (name === 'q') dqLoadQuality(seq); else if (name === 'y') dqLoadYearEnd(seq); else if (name === 'e') dqLoadErrors(seq); else if (name === 'u') dqLoadUsage(seq); else if (name === 'g') dqLoadWizard(seq); else dqLoadCap(seq, false);
}
// ---- V19.61 (अ-४): 🐞 त्रुटी टॅब (फक्त Super) — वापरकर्त्यांच्या फोनवर आलेल्या त्रुटी, संदेशानुसार गट ----
function dqLoadErrors(seq) {
  dqSt('⏳ त्रुटी-नोंद Load होत आहे...');
  jsonpRequest({action: 'getClientErrors', requesterRole: currentUser.role}, function(r) {
    if (seq !== dqS.seq) return;
    if (!r || r.status !== 'ok') { dqSt(errTxt(r)); return; }
    dqSt('');
    var body = document.getElementById('dq_body'), data = r.data || [];
    if (!data.length) { body.innerHTML = '<div class="hs-empty">✅ कोणतीही त्रुटी नोंदलेली नाही (शेवटच्या ९० दिवसांत).</div>'; return; }
    var hd = ['प्रकार', 'संदेश', 'संख्या', 'User', 'शेवटची वेळ', 'आवृत्ती', 'पान', 'Stack'];
    var rows = data.map(function(x) { return [x.type, x.message, x.count, x.users, x.last, x.vers, x.pages, x.stack]; });
    arCsvStore.ce1 = {name: 'ClientErrors.csv', rows: [hd].concat(rows)};
    body.innerHTML = '<div><b>' + data.length + ' प्रकारच्या त्रुटी, एकूण ' + r.total + ' वेळा</b> (शेवटच्या ' + r.rowsRead + ' नोंदींतून; माहिती scrub केलेली)</div>' +
      '<div class="ar-filter"><input type="text" id="arq_ce_tbl" placeholder="🔎 संदेश / आवृत्ती / पान..." oninput="arFilt(\'ce_tbl\')"> ' + arCsvBtn('ce1', 'त्रुटी') + '</div>' +
      arTbl(hd.slice(0, 7), rows.map(function(x) { return x.slice(0, 7); }), null, {id: 'ce_tbl'}) +
      '<div class="hs-empty">शेवटच्या वेळेनुसार क्रम. Stack फक्त CSV मध्ये (५०० अक्षरांपर्यंत). नोंदी ९० दिवसांनी पुसल्या जातात.</div>';
    arFilt('ce_tbl');
  });
}
// ---- V19.62 (अ-८): 📈 वापर टॅब (फक्त Super) — विनंत्यांची संख्या, वेळ, त्रुटी, Lock प्रतीक्षा/अपयश, ताण-अंदाज ----
function dqLoadUsage(seq, days, teachers) {
  days = days || dqS.usDays || 7; teachers = teachers || dqS.usT || 100; dqS.usDays = days; dqS.usT = teachers;
  dqSt('⏳ वापर-आकडेवारी Load होत आहे...');
  jsonpRequest({action: 'getUsageStats', requesterRole: currentUser.role, days: days, teachers: teachers}, function(r) {
    if (seq !== dqS.seq) return;
    if (!r || r.status !== 'ok') { dqSt(errTxt(r)); return; }
    dqSt('');
    var body = document.getElementById('dq_body');
    var ctl = '<div class="ar-filter">कालावधी: <select id="us_days" onchange="dqLoadUsage(dqS.seq, parseInt(this.value, 10), dqS.usT)">' +
      [1, 7, 14, 31].map(function(d) { return '<option value="' + d + '"' + (d === r.days ? ' selected' : '') + '>शेवटचे ' + d + ' दिवस</option>'; }).join('') + '</select> ' +
      'शिक्षक (अंदाजासाठी): <input type="number" id="us_teachers" min="1" max="1000" value="' + (r.scenarioBasis.teachers) + '" style="width:80px" onchange="dqLoadUsage(dqS.seq, dqS.usDays, parseInt(this.value, 10) || 100)"></div>';
    if (!r.hasData) {
      body.innerHTML = ctl + '<div class="hs-empty">ℹ️ अजून वापर-डेटा जमा झालेला नाही. (नमुना-दर ' + Math.round(r.sampleRate * 100) + '%; तासाचा Trigger: Editor मध्ये <b>setupUsageFlushTrigger</b> एकदा Run करा.) काही तासांनी पुन्हा पाहा.</div>' + usTips(r);
      return;
    }
    var errPct = r.totalEst ? Math.round(r.totalErr * 1000 / r.totalEst) / 10 : 0;
    var cards = '<div class="us-cards"><div class="us-card"><b>' + fmtIN(r.totalEst) + '</b>विनंत्या (अंदाज)</div><div class="us-card"><b>' + errPct + '%</b>त्रुटी (' + r.totalErr + ')</div>' +
      '<div class="us-card"><b>' + r.totalLockFails + '</b>Lock अपयश</div><div class="us-card"><b>' + (r.peak ? pmEsc(r.peak.hour) + ':००' : '—') + '</b>सर्वाधिक ताण' + (r.peak ? ' (~' + fmtIN(r.peak.est) + ')' : '') + '</div></div>';
    var hd = ['कृती', 'विनंत्या (अंदाज)', 'नमुने', 'सरासरी ms', 'कमाल ms', 'त्रुटी', 'Lock सरासरी ms', 'Lock कमाल ms', 'Lock अपयश'];
    var rows = r.actions.map(function(a) { return [a.action, a.est, a.samples, a.avgMs, a.maxMs, a.err, a.lockAvgMs, a.lockMaxMs, a.lockFails]; });
    arCsvStore.us1 = {name: 'Usage_' + r.days + 'd.csv', rows: [hd].concat(rows)};
    var maxH = 0; r.hours.forEach(function(h) { if (h.est > maxH) maxH = h.est; });
    var hours = '<div class="us-hours">' + r.hours.map(function(h) { return '<div class="us-hrow"><span>' + pmEsc(h.h) + ':००</span><div class="us-bar" style="width:' + Math.max(2, Math.round(h.est * 100 / (maxH || 1))) + '%"></div><span>' + fmtIN(h.est) + '</span></div>'; }).join('') + '</div>';
    var lv = {ok: '✅ ठीक', mid: '⚠️ ताण', high: '❌ Lock अपयश संभव'};
    var sc = '<div style="overflow-x:auto"><table class="hist-table"><thead><tr><th>सर्व ' + r.scenarioBasis.teachers + ' शिक्षक इतक्या वेळात</th><th>Lock उपयोग</th><th>शेवटच्याला प्रतीक्षा</th><th>एकाच वेळी</th><th>स्थिती</th></tr></thead><tbody>' +
      r.scenarios.map(function(x) { return '<tr><td>' + x.windowMin + ' मिनिटे</td><td>' + x.util + '%</td><td>~' + x.maxWaitSec + ' से.</td><td>~' + x.concurrent + '</td><td>' + lv[x.level] + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="hs-empty">आधार: हजेरी-Save ≈ ' + r.scenarioBasis.saveMs + ' ms (' + (r.scenarioBasis.measured ? 'मोजलेले' : 'गृहीत — अजून पुरेसे नमुने नाहीत') + '). Lock मध्ये Save एकामागून एक होतात असे धरले (वरची मर्यादा); Google मर्यादा: एकाच वेळी ३० executions/वापरकर्ता.</div>';
    body.innerHTML = ctl + cards + '<div class="sec-title" style="margin:12px 0 6px">⚙️ कृतीनिहाय</div>' +
      '<div class="ar-filter"><input type="text" id="arq_us_tbl" placeholder="🔎 कृती..." oninput="arFilt(\'us_tbl\')"> ' + arCsvBtn('us1', 'वापर') + '</div>' + arTbl(hd, rows, null, {id: 'us_tbl'}) +
      '<div class="sec-title" style="margin:12px 0 6px">🕒 तासानुसार (भारतीय वेळ)</div>' + hours +
      '<div class="sec-title" style="margin:12px 0 6px">🧮 सकाळच्या गर्दीचा अंदाज</div>' + sc + usTips(r);
    arFilt('us_tbl');
  });
}
function usTips(r) {
  return '<div class="sec-title" style="margin:12px 0 6px">💡 शिफारसी</div><ul class="us-tips">' + (r.tips || []).map(function(t) { return '<li>' + pmEsc(t) + '</li>'; }).join('') + '</ul>' +
    '<div class="hs-empty">' + pmEsc(r.note || '') + '</div>';
}
// =====================================================================
// ===== V19.63 (ब-९) — 🎓 वर्ष-अखेर मार्गदर्शक (Super) =====
// कोणताही नवा विध्वंसक तर्क नाही: प्रत्येक पायरी विद्यमान action (runBackup, archivePassedOut, promoteStudents, startNewYear, archiveYear) बोलावते; त्यांचे गेट व पुष्टी तसेच (ARCHIVE / PROMOTE / NEWYEAR / ARCHIVEYEAR + saBackupGate).
// स्थिती सर्व्हरवरून (डेटा + Script Property YEAREND_<वर्ष>) — पान Refresh केल्यावरही बरोबर. अयशस्वी पायरी = पुढे जात नाही. क्रम: Pass-out बढतीच्या आधी (archivePassedOut वर्गानुसार निवडतो).
// =====================================================================
var YE_TEXT = [
  {t: 'ताजा Backup', w: 'Drive फोल्डरमध्ये पूर्ण फाइलची प्रत बनते (४८ तासांत यशस्वी Backup असल्यास ही पायरी आपोआप पूर्ण).', u: 'प्रत बनवणे सुरक्षित — परत करण्याची गरज नाही.'},
  {t: 'डेटा तपासणी', w: 'फक्त तपासणी: दुबार Reg No, जन्मतारीख, WhatsApp, वय-वर्ग, फोटो. बदल काहीही होत नाही.', u: 'फक्त वाचन.'},
  {t: 'थकबाकी आढावा', w: 'विद्यार्थ्यांची थकबाकी यादी (CSV). नवे वर्ष सुरू करताना ती "OPENING" म्हणून पुढे जाते — पण Pass-out होणाऱ्या (शेवटच्या वर्गाच्या) विद्यार्थ्यांची थकबाकी पुढे जात नाही, ती आताच वसूल करा/नोंदवा.', u: 'फक्त वाचन.'},
  {t: 'शेवटच्या वर्गाची LC', w: 'शेवटच्या वर्गात LC नोंद नसलेले विद्यार्थी दाखवते (उत्तीर्ण होण्यापूर्वी LC लागेल).', u: 'फक्त तपासणी.'},
  {t: 'शेवटच्या वर्गाचा Pass-out Archive', w: 'शेवटच्या वर्गाचे सर्व विद्यार्थी Students यादीतून "PassedOut_<वर्ष>" Sheet मध्ये जातात. बदलापूर्वीची प्रत आपोआप जतन होते.', u: '✅ परत करता येते: Super Admin → 🧹 वर्षअखेर साफसफाई → यादीतील ↩️ परत आणा. ⚠️ बढतीच्या आधीच करा — हे वर्गानुसार निवडते; बढतीनंतर या वर्गात नवे विद्यार्थी येतात.'},
  {t: 'वर्ग-बढती', w: 'प्रत्येक वर्गाचे विद्यार्थी पुढच्या वर्गात जातात व शैक्षणिक वर्ष नवे होते. बदलापूर्वीची प्रत आपोआप जतन होते.', u: '✅ परत करता येते: Super Admin → 🎓 वर्ग-बढती कार्ड → बढतीच्या नोंदीतील ↩️ Undo.'},
  {t: 'नवे वर्ष सुरू करा', w: 'चालू शैक्षणिक वर्ष बदलते; थकबाकी नव्या वर्षात OPENING म्हणून पुढे येते; नवी फी/Diary/प्रवास Sheets बनतात. वर्ग बदलत नाही.', u: '⚠️ सहज परत करता येत नाही (OPENING नोंदी राहतात; वर्ष हाताने बदलावे लागेल). Backup असल्याची खात्री करा.'},
  {t: 'जुने वर्ष Archive', w: 'जुन्या वर्षाची Sheets (फी, डायरी, प्रवास, हजेरी, घरी जाणारे) Archive फाइलमध्ये हलतात; प्रत पडताळूनच मूळ काढली जाते. ॲपमध्ये जुना डेटा Archive मधून वाचता येतो.', u: '⚠️ मुख्य फाइलमधून Sheets निघतात; Archive फाइल Drive मध्ये राहते — परत आणणे हाताने (सोपे नाही). नवे वर्ष सुरू करून २–३ दिवस तपासणी करून मगच करा.'},
  {t: 'अंतिम पडताळणी', w: 'वर्गनिहाय संख्या (अपेक्षित/प्रत्यक्ष), चालू वर्ष, Pass-out संख्या व Archive आरोग्य तपासते. फक्त वाचन.', u: 'फक्त वाचन.'}
];
var yeS = {year: ''};
function yeIcon(st) { return st === 'done' ? '✅' : st === 'auto' ? '✅' : st === 'skipped' ? '⏭️' : st === 'active' ? '▶️' : '🔒'; }
function yeStLabel(x) { return x.status === 'done' ? 'पूर्ण' + (x.by ? ' (' + pmEsc(x.by) + ')' : '') : x.status === 'auto' ? 'पूर्ण (आपोआप आढळले)' : x.status === 'skipped' ? 'वगळले/स्वीकारले — कारण: ' + pmEsc(x.reason) : x.status === 'active' ? 'आता ही करा' : 'आधीच्या पायऱ्या पूर्ण झाल्यावर'; }
function yeReq(extra, cb) { var p = {requesterRole: currentUser.role, requesterUser: currentUser.username}; if (yeS.year) p.year = yeS.year; for (var k in extra) p[k] = extra[k]; jsonpRequest(p, cb); }
function dqLoadWizard(seq) {
  dqSt('⏳ वर्ष-अखेर स्थिती Load होत आहे (थोडा वेळ लागू शकतो)...');
  yeReq({action: 'getYearEndWizard'}, function(r) {
    if (seq !== dqS.seq) return;
    if (!r || r.status !== 'ok') { dqSt(errTxt(r)); return; }
    dqSt(''); yeS.year = r.closing; yeS.data = r; yeRender(r);
  });
}
function yeRefresh() { dqLoadWizard(dqS.seq); }
function yeMsg(n, t) { var e = document.getElementById('ye_msg' + n); if (e) e.textContent = t || ''; }
function yeRender(r) {
  var body = document.getElementById('dq_body'); if (!body) return;
  var h = '<div class="ye-head"><b>🎓 वर्ष ' + pmEsc(r.closing) + ' → ' + pmEsc(r.newYear) + '</b> · चालू वर्ष: ' + pmEsc(r.current) + ' · शेवटचा वर्ग: ' + pmEsc(r.lastClass) + '</div>' +
    '<div class="ye-note">ℹ️ क्रम महत्त्वाचा: <b>Pass-out आधी, बढती नंतर</b> (Pass-out वर्गानुसार निवडते). प्रत्येक पायरी विद्यमान कृतीच बोलावते; त्यांची पुष्टी तशीच आहे. पूर्वतपासणीसाठी जुना "वर्ष-अखेर" टॅबही पाहू शकता.</div>';
  if (r.complete) h += '<div class="ye-done">🎉 ' + pmEsc(r.closing) + ' चे वर्ष-अखेर काम पूर्ण झाले आहे.</div>';
  r.steps.forEach(function(x) {
    var tx = YE_TEXT[x.n - 1];
    h += '<div class="ye-step ye-' + x.status + '"><div class="ye-title">' + yeIcon(x.status) + ' पायरी ' + x.n + ' — ' + pmEsc(tx.t) + '</div>' +
      '<div class="ye-state">' + yeStLabel(x) + '</div>' +
      '<div class="ye-info"><b>काय होईल:</b> ' + pmEsc(tx.w) + '<br><b>परत करता येते का:</b> ' + pmEsc(tx.u) + '</div>' + yeBody(x, r) + '</div>';
  });
  body.innerHTML = h;
}
function yeInfoLine(x) {
  var i = x.info || {};
  if (x.n === 1) return i.hoursAgo !== null && i.hoursAgo !== undefined ? 'शेवटचा यशस्वी Backup: ' + i.hoursAgo + ' तासांपूर्वी' : 'यशस्वी Backup आढळला नाही';
  if (x.n === 2) return 'डेटा-त्रुटी असलेले विद्यार्थी: <b>' + (i.issues || 0) + '</b>';
  if (x.n === 3) return i.count !== undefined ? 'थकबाकी: ' + i.count + ' विद्यार्थी, ₹' + fmtIN(i.total) + ' (त्यातील शेवटच्या वर्गाचे: ' + (i.lastClassCount || 0) + ')' : '';
  if (x.n === 4) return pmEsc(i.lastClass) + ': ' + i.lastCount + ' विद्यार्थी, LC बाकी: <b>' + i.lcPending + '</b>';
  if (x.n === 5) return pmEsc(i.lastClass) + ' मध्ये सध्या ' + i.count + ' विद्यार्थी';
  if (x.n === 6) return 'बढती मिळालेले (नोंद): ' + (i.promoted || 0);
  if (x.n === 7) return 'नवे वर्ष: ' + pmEsc(i.newYear) + ' (चालू: ' + pmEsc(i.cur) + ')';
  if (x.n === 8) { var d = i.startedAt ? (Date.now() - new Date(i.startedAt).getTime()) / 86400000 : null; return d === null ? 'नवे वर्ष सुरू केल्याची वेळ नोंद नाही' : 'नवे वर्ष सुरू करून ' + (Math.round(d * 10) / 10) + ' दिवस' + (d < 2 ? ' — ⚠️ २–३ दिवस तपासणी सुचवली आहे' : ''); }
  return '';
}
function yeBody(x, r) {
  var h = '', line = yeInfoLine(x);
  if (line) h += '<div class="ye-line">' + line + '</div>';
  var n = x.n, act = x.status === 'active';
  if (!act) {
    if (x.status === 'auto' && x.by === 'आपोआप' && (n === 5 || n === 6 || n === 7 || n === 8)) h += '<div><button class="btn btn-gray btn-sm" onclick="yeRecordDone(' + n + ')">🕒 कोणी/केव्हा नोंद करा</button></div>';
    if (n === 9 && r.verify && (x.status === 'active' || x.status === 'done' || x.status === 'skipped')) { /* खाली */ }
    if (n !== 9 || !r.verify) return h;
  }
  var skipBtn = '<button class="btn btn-gray btn-sm" onclick="yeSkip(' + n + ')">⏭️ वगळा / स्वीकारा (कारणासह)</button>';
  if (n === 1 && act) h += '<div class="ye-act"><button class="btn btn-blue btn-sm" onclick="yeBackupNow()">▶️ आत्ता Backup घ्या</button> ' + skipBtn + '</div>';
  if (n === 2 && act) h += '<div class="ye-act"><button class="btn btn-blue btn-sm" onclick="dqTab(\'q\')">🔎 डेटा तपासणी पाहा</button> ' + skipBtn + '</div>';
  if (n === 3 && act) h += '<div class="ye-act"><button class="btn btn-blue btn-sm" onclick="yeDuesCsv()">⬇️ थकबाकी यादी CSV</button> <button class="btn btn-gold btn-sm" onclick="yeMarkDone(3)">✅ आढावा घेतला</button> ' + skipBtn + '</div>';
  if (n === 4 && act) h += '<div class="ye-act"><button class="btn btn-blue btn-sm" onclick="showPage(\'lc\')">📋 LC पानावर जा</button> ' + skipBtn + '</div>';
  if (n === 5 && act) h += '<div class="ye-act"><label>Archive चे नाव: <input type="text" id="ye_l5" value="' + pmEsc(r.closing) + '" style="width:110px"></label> <input type="text" id="ye_c5" placeholder="ARCHIVE टाइप करा" style="width:150px"> <button class="btn btn-red btn-sm" onclick="yePassOut()">📦 Pass-out Archive करा</button> ' + skipBtn + '</div>';
  if (n === 6 && act) h += '<div id="ye_pv6" class="ye-line">⏳ बढतीचा आराखडा Load होत आहे...</div><div class="ye-act"><input type="text" id="ye_c6" placeholder="PROMOTE टाइप करा" style="width:150px"> <button class="btn btn-red btn-sm" onclick="yePromote()">🎓 बढती द्या</button> ' + skipBtn + '</div>';
  if (n === 7 && act) h += '<div class="ye-act"><label><input type="checkbox" id="ye_k7" checked> थकबाकी पुढे आणा</label> <input type="text" id="ye_c7" placeholder="NEWYEAR टाइप करा" style="width:150px"> <button class="btn btn-red btn-sm" onclick="yeNewYear()">🗓️ नवे वर्ष सुरू करा</button> ' + skipBtn + '</div>';
  if (n === 8 && act) h += '<div class="ye-act"><input type="text" id="ye_c8" placeholder="ARCHIVEYEAR टाइप करा" style="width:170px"> <button class="btn btn-red btn-sm" onclick="yeArchiveYear()">📦 ' + pmEsc(r.closing) + ' Archive करा</button> ' + skipBtn + '</div>';
  if (n === 9 && r.verify) {
    var v = r.verify;
    h += '<div class="ye-line">चालू वर्ष: ' + pmEsc(v.current) + ' ' + (v.curOk ? '✅' : '❌ (अपेक्षित ' + pmEsc(v.newYear) + ')') + ' · जुन्या वर्षाचे विद्यार्थी: ' + v.notNewYear + (v.notNewYear ? ' ❌' : ' ✅') + '</div>';
    if (v.noSnapshot) h += '<div class="ye-line">⚠️ बढतीपूर्वीची संख्या जतन नाही (wizard बढतीनंतर उघडला) — अपेक्षित संख्या तुलना करता येत नाही; "स्वीकारा" वापरा.</div>';
    h += '<div style="overflow-x:auto"><table class="hist-table"><thead><tr><th>वर्ग</th><th>आधी</th><th>अपेक्षित</th><th>प्रत्यक्ष</th><th></th></tr></thead><tbody>' + v.classes.map(function(c) {
      return '<tr><td>' + pmEsc(c.cls) + '</td><td>' + (c.before === null ? '—' : c.before) + '</td><td>' + (c.expected === null ? (v.noSnapshot ? '—' : 'नवे प्रवेश') : c.expected) + '</td><td>' + c.actual + '</td><td>' + (c.ok ? '✅' : '❌') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="ye-line">Pass-out (' + pmEsc(v.passedOut.sheet) + '): अपेक्षित ' + (v.passedOut.expected === null ? '—' : v.passedOut.expected) + ', प्रत्यक्ष ' + (v.passedOut.actual === null ? 'Sheet नाही' : v.passedOut.actual) + '</div>';
    h += '<div id="ye_ah" class="ye-line"></div>';
    if (v.notNewYear > 0 && currentUser.role === 'super') h += '<div class="ye-line">⚠️ ' + v.notNewYear + ' विद्यार्थ्यांचे वर्ष (column B) ' + pmEsc(v.newYear) + ' नाही. <button class="btn btn-gray btn-sm" onclick="yeOpenSync()">📅 वर्ष जुळवा…</button></div><div id="ay_panel_w" class="ay-panel" style="display:none"></div>';
    if (act) h += '<div class="ye-act"><button class="btn btn-blue btn-sm" onclick="yeArchiveHealth()">🩺 Archive आरोग्य तपासणी</button> ' + (v.allOk ? '<button class="btn btn-gold btn-sm" onclick="yeMarkDone(9)">✅ सर्व ठीक — पूर्ण करा</button> ' : '') + skipBtn + '</div>';
  }
  h += '<div id="ye_msg' + n + '" class="ye-err"></div>';
  if (n === 6 && act) setTimeout(yeLoadPromoPreview, 0);
  return h;
}
function yeSkip(n) {
  var why = prompt('कारण लिहा (किमान ५ अक्षरे) — ही पायरी वगळली/स्वीकारली जाईल व नोंद राहील:'); if (why === null) return;
  yeSet(n, 'skipped', why.trim());
}
function yeMarkDone(n) { yeSet(n, 'done', ''); }
function yeRecordDone(n) { yeSet(n, 'done', ''); }
function yeSet(n, status, reason, then) {
  yeReq({action: 'setYearEndStep', step: n, status: status, reason: reason}, function(r) {
    if (!r || r.status !== 'ok') { yeMsg(n, '❌ ' + friendlyMsg((r && r.message) || 'Failed')); if (then) then(false); return; }
    yeS.data = r; yeRender(r); if (then) then(true);
  });
}
function yeAfter(n, r0, okText) {   // विद्यमान action यशस्वी झाल्यावर: नोंद करा व स्थिती Refresh
  yeMsg(n, '✅ ' + okText + ' — स्थिती नोंदवत आहे...');
  yeSet(n, 'done', '', function(ok) { if (!ok) yeRefresh(); });
}
function yeBackupNow() {
  yeMsg(1, '⏳ Backup चालू आहे...');
  smartSaveRaw({action: 'runBackup', requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    if (r && r.status === 'ok') yeRefresh(); else yeMsg(1, '❌ Backup अयशस्वी: ' + friendlyMsg((r && r.message) || '') + ' — पुढे जात नाही.');
  });
}
function yeDuesCsv() {
  yeMsg(3, '⏳ यादी तयार होत आहे...');
  jsonpRequest({action: 'getYearEndCheck', requesterRole: currentUser.role}, function(r) {
    if (!r || r.status !== 'ok') { yeMsg(3, '❌ ' + friendlyMsg((r && r.message) || 'Failed')); return; }
    arCsvStore.ye1 = {name: 'Thakbaki_' + (yeS.year || '') + '.csv', rows: [['Reg No', 'नाव', 'वर्ग', 'तुकडी', 'हजेरी क्र.', 'थकबाकी ₹']].concat(r.dues || [])};
    yeMsg(3, '✅ ' + (r.dues || []).length + ' विद्यार्थी, एकूण ₹' + fmtIN(r.total ? r.total.dueSum : 0)); arDoCsv('ye1');
  });
}
function yePassOut() {
  var r = yeS.data, c = (document.getElementById('ye_c5') || {}).value || '', label = ((document.getElementById('ye_l5') || {}).value || '').trim(), cls = r.lastClass, n = (r.steps[4].info || {}).count || 0;
  if (c.trim() !== 'ARCHIVE') { yeMsg(5, '⚠️ खात्रीसाठी ARCHIVE टाइप करा.'); return; }
  if (!/^[0-9A-Za-z_\- ]{3,20}$/.test(label)) { yeMsg(5, '⚠️ Archive चे नाव (उदा. ' + r.closing + ') टाका.'); return; }
  if (!confirm(cls + ' चे ' + n + ' विद्यार्थी Students यादीतून काढून "PassedOut_' + label + '" मध्ये ठेवायचे?\n\nबदलापूर्वीची प्रत आपोआप जतन होते व परत आणता येते.')) return;
  yeMsg(5, '⏳ चालू आहे — पान बंद करू नका...');
  smartSave({action: 'archivePassedOut', iyatta: cls, label: label, confirm: 'ARCHIVE', requesterUser: currentUser.username, requesterRole: currentUser.role}, function(x) {
    if (x && x.status === 'ok') { try { clearStudentCache(); } catch (e) {} yeAfter(5, x, x.count + ' विद्यार्थी Archive झाले'); } else yeMsg(5, '❌ ' + friendlyMsg((x && x.message) || 'Failed') + ' — पुढे जात नाही.');
  });
}
var yePromo = {map: {}, total: 0};
function yeLoadPromoPreview() {
  var el = document.getElementById('ye_pv6'); if (!el) return;
  jsonpRequest({action: 'previewPromotion', requesterRole: currentUser.role}, function(r) {
    el = document.getElementById('ye_pv6'); if (!el) return;
    if (!r || r.status !== 'ok') { el.textContent = '❌ ' + friendlyMsg((r && r.message) || 'Failed'); return; }
    var last = yeS.data.lastClass, map = {}, total = 0, parts = [];
    r.classes.forEach(function(c) { if (c.iyatta !== last && c.suggestedNext) { map[c.iyatta] = c.suggestedNext; total += c.count; parts.push(pmEsc(c.iyatta) + ' → ' + pmEsc(c.suggestedNext) + ' (' + c.count + ')'); } });
    yePromo = {map: map, total: total};
    el.innerHTML = 'आराखडा (सुचवलेला; ' + pmEsc(last) + ' वगळून): ' + (parts.join(', ') || '— काहीही नाही —') + '<br>एकूण <b>' + total + '</b> विद्यार्थी. तुकड्या बदलायच्या असतील तर बढतीनंतर Super Admin मधून.';
  });
}
function yePromote() {
  var r = yeS.data, c = (document.getElementById('ye_c6') || {}).value || '';
  if (!Object.keys(yePromo.map).length) { yeMsg(6, '⚠️ बढतीचा आराखडा अजून Load झाला नाही / रिकामा आहे.'); return; }
  if (c.trim() !== 'PROMOTE') { yeMsg(6, '⚠️ खात्रीसाठी PROMOTE टाइप करा.'); return; }
  if (!confirm('एकूण ' + yePromo.total + ' विद्यार्थ्यांना पुढच्या वर्गात हलवायचे? (नवीन वर्ष: ' + r.newYear + ')\n\nबढतीपूर्वी Students चा Backup आधी घेतला जाईल व तपासला जाईल (अयशस्वी झाल्यास बढती होणार नाही); Undo करता येईल.')) return;
  yeMsg(6, '⏳ बढती चालू आहे — पान बंद करू नका...');
  smartSave({action: 'promoteStudents', mapJson: JSON.stringify(yePromo.map), newAcYear: r.newYear, confirm: 'PROMOTE', requesterUser: currentUser.username, requesterRole: currentUser.role}, function(x) {
    if (x && x.status === 'ok') { try { clearStudentCache(); } catch (e) {} yeAfter(6, x, x.count + ' विद्यार्थ्यांना बढती मिळाली. ' + ayBackupText(x.extra)); } else yeMsg(6, '❌ ' + friendlyMsg((x && x.message) || 'Failed') + ' — पुढे जात नाही.');
  });
}
function yeNewYear() {
  var r = yeS.data, c = (document.getElementById('ye_c7') || {}).value || '', carry = !!(document.getElementById('ye_k7') || {}).checked;
  if (c.trim() !== 'NEWYEAR') { yeMsg(7, '⚠️ खात्रीसाठी NEWYEAR टाइप करा.'); return; }
  if (!confirm('नवे शैक्षणिक वर्ष ' + r.newYear + ' सुरू करायचे?\n\n' + (carry ? 'मागील थकबाकी नव्या वर्षात "सुरुवातीची बाकी" म्हणून पुढे येईल.' : 'थकबाकी पुढे आणली जाणार नाही.') + '\n\n⚠️ हे सहज परत करता येत नाही.')) return;
  yeMsg(7, '⏳ चालू आहे — कृपया थांबा...');
  saBackupGate(function(ack) {
    smartSaveRaw({action: 'startNewYear', ackNoBackup: ack, newYear: r.newYear, carry: carry ? '1' : '0', confirm: 'NEWYEAR', requesterUser: currentUser.username, requesterRole: currentUser.role}, function(x) {
      if (x && x.status === 'ok') { try { clearStudentCache(); } catch (e) {} yeAfter(7, x, 'चालू वर्ष आता ' + x.extra.newYear + '; ' + x.extra.carried + ' विद्यार्थ्यांची बाकी पुढे आणली'); } else yeMsg(7, '❌ ' + friendlyMsg((x && x.message) || 'Failed') + ' — पुढे जात नाही.');
    });
  });
}
function yeArchiveYear() {
  var r = yeS.data, c = (document.getElementById('ye_c8') || {}).value || '', i = r.steps[7].info || {};
  if (c.trim() !== 'ARCHIVEYEAR') { yeMsg(8, '⚠️ खात्रीसाठी ARCHIVEYEAR टाइप करा.'); return; }
  var d = i.startedAt ? (Date.now() - new Date(i.startedAt).getTime()) / 86400000 : null;
  if (d !== null && d < 2 && !confirm('⚠️ नवे वर्ष सुरू करून फक्त ' + (Math.round(d * 10) / 10) + ' दिवस झाले. २–३ दिवस तपासणी करून मग Archive करणे सुचवले जाते.\n\nतरीही आता करायचे?')) return;
  if (!confirm(r.closing + ' ची सर्व Sheets (फी, डायरी, प्रवास, हजेरी, घरी जाणारे) मुख्य फाइलमधून Archive फाइलमध्ये हलवायची?\n\nप्रत बनवून पडताळणी झाल्यावरच मूळ Sheet काढली जाते.')) return;
  yeMsg(8, '⏳ चालू आहे (१–२ मिनिटे लागू शकतात)...');
  saBackupGate(function(ack) {
    smartSaveRaw({action: 'archiveYear', ackNoBackup: ack, year: r.closing, confirm: 'ARCHIVEYEAR', requesterUser: currentUser.username, requesterRole: currentUser.role}, function(x) {
      if (x && x.status === 'ok') yeAfter(8, x, x.extra.moved.length + ' Sheets हलवल्या' + (x.extra.failed.length ? ' (⚠️ अयशस्वी: ' + x.extra.failed.length + ')' : '')); else yeMsg(8, '❌ ' + friendlyMsg((x && x.message) || 'Failed') + ' — पुढे जात नाही.');
    });
  });
}
function yeOpenSync() { var p = document.getElementById('ay_panel_w'); if (!p) return; p.style.display = 'block'; ayRenderPanel('_w'); ayLoadInfo(function() { ayRenderPanel('_w'); }); }
function yeArchiveHealth() {
  var el = document.getElementById('ye_ah'); if (el) el.textContent = '⏳ तपासत आहे...';
  jsonpRequest({action: 'getArchiveHealth', year: yeS.year, requesterRole: currentUser.role}, function(r) {
    el = document.getElementById('ye_ah'); if (!el) return;
    if (!r || r.status !== 'ok') { el.textContent = '❌ ' + friendlyMsg((r && r.message) || 'Failed'); return; }
    el.innerHTML = '🩺 Archive ' + pmEsc(yeS.year) + ': ' + (r.ok ? '✅ ठीक' : '❌ समस्या') + (r.problems || []).map(function(p) { return '<div class="ye-err">❌ ' + pmEsc(p) + '</div>'; }).join('') + (r.warnings || []).map(function(w) { return '<div>⚠️ ' + pmEsc(w) + '</div>'; }).join('');
  });
}
// =====================================================================
// ===== V19.63 (ब-१०) — 📋 मुख्याध्यापकांचा रोजचा सारांश (Super / Master) =====
// एका तारखेचा सारांश: उपस्थिती (वर्गनिहाय), हजेरी बाकी वर्ग + वर्ग-शिक्षक, घरी जाणारे, फी जमा, नोटीस, विद्यार्थी-बदल. मराठी संदेश (कॉपी / WhatsApp) व A4 PDF.
// ईमेल पाठवणे जाणीवपूर्वक नाही (मालकाचा निर्णय).
// =====================================================================
var DS_SCHOOL = 'श्री. गोविंदराव सेक्सरिया हायस्कूल, पाचोरा';
var _ds = {data: null};
function dsLocalToday() { var d = new Date(); function z(n) { return (n < 10 ? '0' : '') + n; } return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
function dsClsName(iyatta, tukdi) { return classToMr(String(iyatta || '')) + (tukdi ? ' ' + tukdi : ''); }
function dsBuildMessage(r) {
  if (!r) return '';
  var L = ['📋 ' + DS_SCHOOL + ' — ' + pvFmtDate(r.date)];
  if (r.dayType === 'future') { L.push('ℹ️ ' + r.message); return L.join('\n'); }
  var a = r.attendance || {}, t = a.totals || {};
  if (r.dayType === 'sunday' || r.dayType === 'nodata_past' || r.dayType === 'nodata_today') L.push('ℹ️ ' + r.message);
  else {
    L.push('उपस्थिती: ' + t.present + '/' + t.total + (t.pct !== null && t.pct !== undefined ? ' (' + t.pct + '%)' : '') + ' — गैरहजर ' + t.absent);
    L.push(a.pending && a.pending.length ? 'हजेरी बाकी (' + a.pending.length + '): ' + a.pending.map(function(p) { return dsClsName(p.iyatta, p.tukdi) + (p.teacher ? ' (' + p.teacher + ')' : ''); }).join(', ') : 'हजेरी बाकी: नाही ✅');
  }
  var el = r.earlyLeave || {};
  if (el.total) L.push('घरी गेले: ' + el.gone + ' (परवानगी ' + el.permitted + (el.notGone ? ', न गेलेले ' + el.notGone : '') + ')');
  var f = r.fees || {};
  L.push('फी जमा: ₹' + fmtIN(f.total) + ' (' + (f.count || 0) + ' नोंदी)');
  if (r.notices && r.notices.length) L.push('नोटीस: ' + r.notices.length + ' — ' + r.notices.map(function(n) { return n.title; }).join(', '));
  var c = r.changes || {};
  if (c.total) L.push('विद्यार्थी-बदल: ' + c.total + ' (' + c.students + ' विद्यार्थी)');
  return L.join('\n');
}
function dsLoad(done) {
  var inp = document.getElementById('ds_date'), body = document.getElementById('ds_body');
  if (!body) { if (done) done(); return; }
  if (inp && !inp.value) inp.value = dsLocalToday();
  var date = inp ? inp.value : dsLocalToday();
  body.innerHTML = '⏳ Load होत आहे...';
  jsonpRequest({action: 'getDailySummary', date: date, requesterRole: currentUser.role}, function(r) {
    if (done) done();
    if (!r || r.status !== 'ok') { body.innerHTML = '<div class="pm-note">❌ ' + pmEsc(errTxt(r)) + '</div>'; return; }
    _ds.data = r; dsRender(r);
  });
}
function dsWaLink(mobile) { var d = String(mobile || '').replace(/\D/g, ''); if (d.length === 10) d = '91' + d; return d.length >= 11 ? 'https://wa.me/' + d : ''; }
function dsRender(r) {
  var body = document.getElementById('ds_body'), msgBox = document.getElementById('ds_msg'); if (!body) return;
  var a = r.attendance, h = '';
  if (r.message) h += '<div class="ds-banner">ℹ️ ' + pmEsc(r.message) + '</div>';
  if (a && r.dayType !== 'future') {
    var t = a.totals || {};
    if (r.dayType === 'normal') {
      h += '<div class="us-cards"><div class="us-card"><b>' + t.present + '/' + t.total + '</b>उपस्थिती' + (t.pct !== null ? ' (' + t.pct + '%)' : '') + '</div><div class="us-card"><b>' + t.absent + '</b>गैरहजर</div><div class="us-card"><b>' + (a.pending ? a.pending.length : 0) + '</b>हजेरी बाकी वर्ग</div></div>';
      h += '<div style="overflow-x:auto"><table class="hist-table"><thead><tr><th>वर्ग</th><th>एकूण</th><th>हजर</th><th>गैरहजर</th><th>%</th></tr></thead><tbody>' + a.classes.map(function(c) { return '<tr><td>' + pmEsc(dsClsName(c.iyatta, c.tukdi)) + '</td><td>' + c.total + '</td><td>' + c.present + '</td><td>' + c.absent + '</td><td>' + (c.pct === null ? '—' : c.pct) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    }
    if (a.pending && a.pending.length && r.dayType !== 'nodata_past') {
      h += '<div class="sec-title" style="margin:10px 0 4px">⏳ हजेरी बाकी (' + a.pending.length + ')</div><ul class="us-tips">' + a.pending.map(function(p) {
        var wa = dsWaLink(p.mobile); return '<li>' + pmEsc(dsClsName(p.iyatta, p.tukdi)) + ' — ' + pmEsc(p.teacher) + (wa ? ' <a href="' + pmEsc(wa) + '" target="_blank" rel="noopener">💬 WhatsApp</a>' : '') + '</li>'; }).join('') + '</ul>';
    }
    if (a.noTeacher && a.noTeacher.length && r.dayType === 'normal') h += '<div class="hs-empty">वर्ग-शिक्षक नेमलेला नाही: ' + a.noTeacher.map(function(c) { return pmEsc(dsClsName(c.iyatta, c.tukdi)); }).join(', ') + '</div>';
  }
  if (r.dayType !== 'future') {
    var el = r.earlyLeave || {}, f = r.fees || {}, c2 = r.changes || {};
    h += '<div class="ds-lines">' + (el.total ? '🚪 घरी गेले: <b>' + el.gone + '</b> (परवानगी ' + el.permitted + (el.notGone ? ', न गेलेले ' + el.notGone : '') + (el.other ? ', इतर ' + el.other : '') + ')<br>' : '') +
      '💰 फी जमा: <b>₹' + fmtIN(f.total) + '</b> (' + (f.count || 0) + ' नोंदी' + (f.byClass && f.byClass.length ? '; ' + f.byClass.map(function(x) { return pmEsc(classToMr(x.cls)) + ' ₹' + fmtIN(x.amount); }).join(', ') : '') + ')<br>' +
      '📢 नोटीस: <b>' + ((r.notices || []).length) + '</b>' + ((r.notices || []).length ? ' — ' + r.notices.map(function(n) { return pmEsc(n.title); }).join(', ') : '') + '<br>' +
      '🧑‍🎓 विद्यार्थी-बदल: <b>' + (c2.total || 0) + '</b>' + (c2.total ? ' (' + c2.students + ' विद्यार्थी)' : '') + '</div>';
  }
  body.innerHTML = h;
  if (msgBox) msgBox.value = dsBuildMessage(r);
}
function dsCopy() {
  var box = document.getElementById('ds_msg'); if (!box || !box.value) return;
  var done = function() { showCacheToast('✅ संदेश कॉपी झाला.', '#14301a', '#9be0a8'); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(box.value).then(done).catch(function() { box.select(); try { document.execCommand('copy'); done(); } catch (e) {} });
  else { box.select(); try { document.execCommand('copy'); done(); } catch (e) {} }
}
function dsWhatsApp() { var box = document.getElementById('ds_msg'); if (!box || !box.value) return; window.open('https://wa.me/?text=' + encodeURIComponent(box.value), '_blank'); }
function dsPdfHtml(r) {
  var a = r.attendance || {}, t = a.totals || {}, f = r.fees || {}, el = r.earlyLeave || {}, c = r.changes || {};
  var h = '<div style="text-align:center;margin-bottom:5mm"><div style="font-size:16pt;font-weight:800;color:#1a2a4a">श्री. गो. से. हायस्कूल, पाचोरा</div><div style="font-size:12pt;font-weight:700;margin-top:1mm">रोजचा सारांश — ' + pmEsc(pvFmtDate(r.date)) + '</div></div>';
  if (r.message) h += '<div style="border:0.3mm solid #bbb;padding:2mm 3mm;margin-bottom:3mm;font-size:10pt">ℹ️ ' + pmEsc(r.message) + '</div>';
  if (r.dayType === 'normal') {
    h += '<div style="font-size:10.5pt;margin-bottom:2mm"><b>उपस्थिती:</b> ' + t.present + '/' + t.total + (t.pct !== null ? ' (' + t.pct + '%)' : '') + ' — गैरहजर ' + t.absent + '</div>' +
      '<table style="width:100%;border-collapse:collapse;font-size:9.5pt;margin-bottom:3mm"><tr style="background:#eee"><th style="border:0.3mm solid #999;padding:1mm 2mm;text-align:left">वर्ग</th><th style="border:0.3mm solid #999;padding:1mm">एकूण</th><th style="border:0.3mm solid #999;padding:1mm">हजर</th><th style="border:0.3mm solid #999;padding:1mm">गैरहजर</th><th style="border:0.3mm solid #999;padding:1mm">%</th></tr>' +
      a.classes.map(function(x) { return '<tr><td style="border:0.3mm solid #999;padding:1mm 2mm">' + pmEsc(dsClsName(x.iyatta, x.tukdi)) + '</td><td style="border:0.3mm solid #999;padding:1mm;text-align:center">' + x.total + '</td><td style="border:0.3mm solid #999;padding:1mm;text-align:center">' + x.present + '</td><td style="border:0.3mm solid #999;padding:1mm;text-align:center">' + x.absent + '</td><td style="border:0.3mm solid #999;padding:1mm;text-align:center">' + (x.pct === null ? '—' : x.pct) + '</td></tr>'; }).join('') + '</table>';
    h += '<div style="font-size:10pt;margin-bottom:2mm"><b>हजेरी बाकी:</b> ' + (a.pending && a.pending.length ? a.pending.map(function(p) { return pmEsc(dsClsName(p.iyatta, p.tukdi)) + ' (' + pmEsc(p.teacher) + ')'; }).join(', ') : 'नाही') + '</div>';
  }
  h += '<div style="font-size:10pt;line-height:1.7">' + (el.total ? '<b>घरी गेले:</b> ' + el.gone + ' (परवानगी ' + el.permitted + ')<br>' : '') + '<b>फी जमा:</b> ₹' + fmtIN(f.total) + ' (' + (f.count || 0) + ' नोंदी)' + (f.byClass && f.byClass.length ? ' — ' + f.byClass.map(function(x) { return pmEsc(classToMr(x.cls)) + ' ₹' + fmtIN(x.amount); }).join(', ') : '') + '<br><b>नोटीस:</b> ' + ((r.notices || []).length ? r.notices.map(function(n) { return pmEsc(n.title); }).join(', ') : 'नाही') + '<br><b>विद्यार्थी-बदल:</b> ' + (c.total || 0) + (c.total ? ' (' + c.students + ' विद्यार्थी)' : '') + '</div>';
  return h;
}
function dsPdf() {
  var r = _ds.data; if (!r || r.dayType === 'future') return;
  var btn = document.getElementById('ds_pdfBtn'), orig = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = '⏳ PDF...'; }
  var container = document.createElement('div'); container.style.cssText = 'position:fixed;left:-99999px;top:0;';
  var page = document.createElement('div');
  page.style.cssText = 'width:210mm;min-height:297mm;padding:12mm;box-sizing:border-box;background:#fff;font-family:"Kokila","Noto Sans Devanagari","Mukta",sans-serif;color:#111';
  page.innerHTML = dsPdfHtml(r); container.appendChild(page); document.body.appendChild(container);
  function done(err) {
    if (container.parentNode) container.parentNode.removeChild(container);
    if (btn) { btn.disabled = false; btn.textContent = orig; }
    if (err) alert('❌ PDF त्रुटी: ' + err.message);
  }
  var go = function() {
    requestAnimationFrame(function() { requestAnimationFrame(function() {
      html2canvas(page, {scale: 2.5, useCORS: true, backgroundColor: '#ffffff', logging: false}).then(function(canvas) {
        var pdfW = 210, pdfH = 297, asp = canvas.width / canvas.height, w = pdfW, h = pdfW / asp; if (h > pdfH) { h = pdfH; w = pdfH * asp; }
        var doc = new window.jspdf.jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4', compress: true});
        doc.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', (pdfW - w) / 2, 0, w, h);
        doc.save('Daily_Summary_' + r.date + '.pdf'); done(null);
      }).catch(done);
    }); });
  };
  if (document.fonts && document.fonts.ready) Promise.all([document.fonts.load('400 12pt "Noto Sans Devanagari"'), document.fonts.load('700 12pt "Noto Sans Devanagari"'), document.fonts.ready]).then(go).catch(go); else go();
}
// =====================================================================
// ===== V19.64 (ब-१२) — ❓ मदत: भूमिकेनुसार वापरकर्ता-मार्गदर्शिका =====
// मजकूर index.html मधील <template id="help_tpl"> मध्ये (स्थिर HTML; स्रोत tools/help_content.html). इतर भूमिकांचे विभाग DOM मध्ये कधीच येत नाहीत.
// =====================================================================
var HELP_ROLE_VIEW = {teacher: ['teacher'], deo: ['deo'], cert: ['cert', 'master'], peon: ['peon'], staff: ['staff'], master: ['master'], super: ['master', 'super']};
var HELP_ROLE_NAME = {teacher: 'वर्ग शिक्षक', deo: 'DEO', cert: 'लिपिक / प्रमाणपत्र वापरकर्ता (Clerk / Cert)', peon: 'शिपाई', staff: 'कर्मचारी (Staff)', master: 'मुख्याध्यापक / Master', super: 'Super Admin'};
function helpRender() {
  var tpl = document.getElementById('help_tpl'), body = document.getElementById('help_body');
  if (!tpl || !body || !currentUser) return;
  var mine = HELP_ROLE_VIEW[currentUser.role] || [], frag = tpl.content.cloneNode(true), mineSecs = [], common = [];
  Array.prototype.slice.call(frag.querySelectorAll('section.hp-sec')).forEach(function(sec) {
    var roles = (sec.getAttribute('data-roles') || '').split(',');
    if (roles.indexOf('all') >= 0) common.push(sec);
    else if (roles.some(function(r) { return mine.indexOf(r) >= 0; })) mineSecs.push(sec);
  });
  body.innerHTML = '';
  mineSecs.concat(common).forEach(function(sec) { body.appendChild(sec); });
  var rl = document.getElementById('help_roleLine'); if (rl) rl.textContent = 'तुमची भूमिका: ' + (HELP_ROLE_NAME[currentUser.role] || currentUser.role) + ' — फक्त तुमच्यासाठीची माहिती दाखवली आहे.';
}
// =====================================================================
// ===== V19.65 — 📅 चालू शैक्षणिक वर्ष (डॅशबोर्ड बॅज) + Students column B जुळवणी =====
// बॅज डॅशबोर्ड (Super/Master/Clerk) व वर्ग शिक्षक पानाच्या उजव्या कोपऱ्यात; वर्ष ping मधून (सर्वांना), जुळवणी-माहिती Super/Master/Clerk ला (getAcYearInfo).
// Students चा column B सर्व्हर Save करताना चालू वर्ष ठेवतो; विद्यमान जुने/वेगळे वर्ष Super "जुळवा" ने (Backup सह) चालू वर्षाशी करतो.
// =====================================================================
var _srvAcYear = '', _ayInfo = null, _ayMsg = {}, AY_KEY = 'sgs_acyear_v1';
try { _srvAcYear = localStorage.getItem(AY_KEY) || ''; } catch (e) {}
function acYearSet(y) { if (!y) return; _srvAcYear = String(y); try { localStorage.setItem(AY_KEY, _srvAcYear); } catch (e) {} ayRenderBadges(); try { ayFillForm(); } catch (e) {} }
function ayIsAdmin() { return isMasterOrClerk(); }
function ayRenderBadges() {
  var y = _srvAcYear || '—', i = _ayInfo, warn = '', cls = 'ay-badge', title = 'चालू शैक्षणिक वर्ष';
  if (i && i.current === y) {
    if (i.mismatch > 0) { warn = ' ⚠️ ' + i.mismatch; cls += ' ay-warn'; title = 'Students मधील ' + i.mismatch + ' विद्यार्थ्यांचे वर्ष चालू वर्षापेक्षा वेगळे आहे — दाबा'; }
    else if (i.aheadOfDate) { warn = ' ⚠️'; cls += ' ay-warn'; title = 'चालू वर्ष आजच्या तारखेच्या वर्षापेक्षा पुढे आहे — दाबा'; }
  }
  var b = document.getElementById('acYearBadge'), t = document.getElementById('acYearBadgeT'), sb = document.getElementById('dashAcYearSyncHeroBtn');
  if (b) { b.className = cls + (ayIsAdmin() ? '' : ' ay-ro'); b.textContent = '📅 शैक्षणिक वर्ष: ' + y + warn; b.title = title; }
  if (t) { t.className = 'ay-badge ay-ro'; t.textContent = '📅 शैक्षणिक वर्ष: ' + y; t.title = 'चालू शैक्षणिक वर्ष'; }
  if (sb) { sb.style.display = (currentUser && currentUser.role === 'super' && i && (i.mismatch > 0 || i.canSync)) ? 'inline-flex' : 'none'; }
}
function ayLoadInfo(done) {
  ayRenderBadges();
  if (!ayIsAdmin() || !currentUser || currentUser.offline) { if (done) done(); return; }
  jsonpRequest({action: 'getAcYearInfo', requesterRole: currentUser.role}, function(r) {
    if (r && r.status === 'ok') { _ayInfo = r; if (r.current) acYearSet(r.current); ayRenderBadges(); ['', '_w'].forEach(function(sf) { var p = document.getElementById('ay_panel' + sf); if (p && p.style.display !== 'none') ayRenderPanel(sf); }); }
    if (done) done();
  });
}
function ayTogglePanel() {
  if (!ayIsAdmin()) return;
  var p = document.getElementById('ay_panel'); if (!p) return;
  if (p.style.display === 'none') { p.style.display = 'block'; ayRenderPanel(''); ayLoadInfo(); } else p.style.display = 'none';
}
function ayRenderPanel(sfx) {   // sfx: '' = डॅशबोर्ड, '_w' = वर्ष-अखेर मार्गदर्शक (दोन्ही एकाच दस्तऐवजात — id अनन्य ठेवण्यासाठी)
  sfx = sfx || ''; var p = document.getElementById('ay_panel' + sfx), i = _ayInfo; if (!p) return;
  if (!i) { p.innerHTML = '⏳ Load होत आहे...'; return; }
  var h = '<div class="ay-p-head"><b>📅 चालू शैक्षणिक वर्ष: ' + pmEsc(i.current) + '</b> <span class="ay-small">(' + (i.fromProperty ? 'सेटिंगनुसार — CURRENT_AC_YEAR' : 'आजच्या तारखेनुसार') + ')</span> <button class="btn btn-gray btn-sm" onclick="ayClosePanel(\'' + sfx + '\')">✖</button></div>';
  h += '<div class="ay-small">आजच्या तारखेनुसार शैक्षणिक वर्ष (जून–मे): <b>' + pmEsc(i.dateYear) + '</b></div>';
  if (i.aheadOfDate) h += '<div class="ay-err">⚠️ चालू वर्ष (' + pmEsc(i.current) + ') आजच्या तारखेच्या वर्षापेक्षा (' + pmEsc(i.dateYear) + ') पुढे आहे. नवे वर्ष चुकून सुरू झाले असेल तर Script Properties मधील <i>CURRENT_AC_YEAR</i> तपासा. (मे-जूनमध्ये नवे वर्ष लवकर सुरू केले असल्यास हे बरोबर असू शकते.)</div>';
  if (i.behindDate) h += '<div class="ay-err">⚠️ चालू वर्ष आजच्या तारखेच्या वर्षापेक्षा मागे आहे — "नवे वर्ष सुरू करा" राहिले आहे का?</div>';
  var yrs = Object.keys(i.counts || {}).sort();
  h += '<div style="overflow-x:auto"><table class="hist-table"><thead><tr><th>Students मधील वर्ष (column B)</th><th>विद्यार्थी</th><th></th></tr></thead><tbody>' + yrs.map(function(y) { return '<tr><td>' + pmEsc(y) + '</td><td>' + i.counts[y] + '</td><td>' + (y === i.current ? '✅ चालू' : '⚠️ वेगळे') + '</td></tr>'; }).join('') + '</tbody></table></div>';
  h += '<div class="ay-small">एकूण ' + i.total + ' विद्यार्थी; चालू वर्षाशी न जुळणारे: <b>' + i.mismatch + '</b></div>';
  if (i.mismatch > 0) {
    if (currentUser.role === 'super') {
      if (i.canSync) h += '<div class="ye-act"><input type="text" id="ay_c' + sfx + '" placeholder="SYNC टाइप करा" style="width:130px"> <button class="btn btn-red btn-sm" onclick="aySync(\'' + sfx + '\')">🔄 Students चे वर्ष ' + pmEsc(i.current) + ' ला जुळवा</button></div><div class="ay-small">आधी Students चा Backup घेतला जातो व तपासला जातो; नंतर फक्त column B बदलतो; प्रत्येक बदल "बदलांचा इतिहास" मध्ये.</div>';
      else h += '<div class="ay-err">जुळवणी आता शक्य नाही: ' + (i.future > 0 ? i.future + ' विद्यार्थ्यांचे वर्ष चालू वर्षापेक्षा पुढचे आहे (बढती झाली असून नवे वर्ष सुरू नाही, किंवा चालू वर्ष चुकीचे).' : '') + (i.promoPending > 0 ? ' बढती झाली आहे पण नवे वर्ष सुरू झालेले नाही — आधी "नवे वर्ष सुरू करा".' : '') + '</div>';
    } else h += '<div class="ay-small">जुळवणी फक्त Super करू शकतो.</div>';
  }
  h += '<div class="ay-small">नियम: नवी/दुरुस्त नोंद Save करताना column B आपोआप चालू वर्ष ठेवला जातो. बढतीनंतर बढती मिळालेल्यांचा column B पुढचे वर्ष होतो; उर्वरित "नवे वर्ष सुरू करा" नंतर जुळवा.</div><div id="ay_msg' + sfx + '" class="' + (_ayMsg[sfx] && _ayMsg[sfx].ok ? 'ay-ok' : 'ay-err') + '">' + pmEsc(_ayMsg[sfx] ? _ayMsg[sfx].t : '') + '</div>';
  p.innerHTML = h;
}
function ayClosePanel(sfx) { var p = document.getElementById('ay_panel' + (sfx || '')); if (p) p.style.display = 'none'; }
function aySync(sfx, after) {
  sfx = sfx || ''; var i = _ayInfo; if (!i) return; var c = ((document.getElementById('ay_c' + sfx) || {}).value || '').trim();
  if (c !== 'SYNC') { _ayMsg[sfx] = {t: '⚠️ खात्रीसाठी SYNC टाइप करा.', ok: false}; var m = document.getElementById('ay_msg' + sfx); if (m) m.textContent = _ayMsg[sfx].t; return; }
  if (!confirm(i.mismatch + ' विद्यार्थ्यांचे शैक्षणिक वर्ष (Students column B) ' + i.current + ' करायचे?\n\nआधी Students चा Backup घेतला जाईल व तपासला जाईल (अयशस्वी झाल्यास काहीही बदलणार नाही).')) return;
  if (i.aheadOfDate && !confirm('⚠️ चालू वर्ष (' + i.current + ') आजच्या तारखेच्या वर्षापेक्षा (' + i.dateYear + ') पुढे आहे. तरीही सर्व विद्यार्थ्यांना ' + i.current + ' करायचे?')) return;
  _ayMsg[sfx] = {t: '⏳ चालू आहे — पान बंद करू नका...', ok: false}; var m2 = document.getElementById('ay_msg' + sfx); if (m2) m2.textContent = _ayMsg[sfx].t;
  jsonpRequest({action: 'syncStudentsAcYear', confirm: 'SYNC', requesterUser: currentUser.username, requesterRole: currentUser.role}, function(r) {
    var mm = document.getElementById('ay_msg' + sfx);
    if (!r || r.status !== 'ok') { _ayMsg[sfx] = {t: '❌ ' + friendlyMsg((r && r.message) || 'Failed'), ok: false}; if (mm) mm.textContent = _ayMsg[sfx].t; return; }
    try { clearStudentCache(); } catch (e) {}
    _ayMsg[sfx] = {t: '✅ ' + r.count + ' विद्यार्थ्यांचे वर्ष ' + r.current + ' झाले. ' + ayBackupText(r), ok: true}; if (mm) mm.textContent = _ayMsg[sfx].t;   // पॅनेल पुन्हा draw झाल्यावरही संदेश राहतो
    ayLoadInfo(function() { if (sfx === '_w') yeRefresh(); if (typeof after === 'function') after(); });
  });
}
function ayBackupText(x) {   // बढती/जुळवणीच्या यशानंतर: Backup कुठे घेतला ते
  if (!x || !x.backupSheet) return '';
  return '💾 Backup घेतला: ' + x.backupSheet + (x.backupRows ? ' (' + x.backupRows + ' ओळी)' : '') + (x.backupExternal ? ' — SGS_Deleted_Backup फाइलमध्ये' : ' — मुख्य फाइलमध्ये (लपवलेली Sheet)') + '.';
}
function ayFillForm() {   // विद्यार्थी फॉर्ममधील "Acad Year" — नवी नोंदीसाठी चालू वर्ष (सर्व्हर Save करताना ते स्वतःही ठेवतो)
  var sel = document.getElementById('s_acYear'); if (!sel || !_srvAcYear) return;
  var has = false; for (var k = 0; k < sel.options.length; k++) if (sel.options[k].value === _srvAcYear || sel.options[k].text === _srvAcYear) has = true;
  if (!has) { var o = document.createElement('option'); o.text = _srvAcYear; sel.add(o); }
  if (!sel.value) sel.value = _srvAcYear;
  sel.title = 'Save करताना शैक्षणिक वर्ष आपोआप चालू वर्ष (' + _srvAcYear + ') ठेवले जाते';
}
function dqFilterBar(id, rows, clsIdx, csvName) {   // ids arq_/arc_/arn_ — arFilt() वापरतो
  var cls = {}; rows.forEach(function(r) { var v = String(r[clsIdx] === null || r[clsIdx] === undefined ? '' : r[clsIdx]); if (v) cls[v] = 1; });
  var opts = '<option value="">सर्व वर्ग</option>' + Object.keys(cls).sort(function(a, b) { return (parseInt(a, 10) || 99) - (parseInt(b, 10) || 99); }).map(function(v) { return '<option value="' + arE(v) + '">' + arE(classToMr(v)) + '</option>'; }).join('');
  return '<div class="ar-filter"><input type="text" id="arq_' + id + '" placeholder="🔎 नाव / Reg No..." oninput="arFilt(\'' + id + '\')"><select id="arc_' + id + '" onchange="arFilt(\'' + id + '\')">' + opts + '</select><span id="arn_' + id + '" style="font-size:12px;color:#555"></span>' +
    '<button class="btn btn-blue btn-sm" onclick="dqCsvVisible(\'' + id + '\',\'' + csvName + '\')">⬇️ दिसणारी यादी CSV</button></div>';
}
function dqCsvVisible(id, name) {
  var tb = document.getElementById(id); if (!tb) return;
  var rows = [[].map.call(tb.querySelectorAll('thead th'), function(th) { return th.textContent; })];
  [].forEach.call(tb.querySelectorAll('tbody tr'), function(tr) { if (tr.style.display !== 'none') rows.push([].map.call(tr.children, function(td) { return td.textContent; })); });
  arCsv('DataCheck_' + name + '.csv', rows);
}
function dqOpenProfile(reg) {
  showPage('profile', document.querySelector('.navbtn[data-page="profile"]'));
  setTimeout(function() { var box = document.getElementById('prof_key'); if (box) box.value = reg; loadStudentProfile(reg); }, 200);
}
function dqProfBtn(reg) { return '<button class="btn btn-blue btn-sm" onclick="dqOpenProfile(' + pmEsc(JSON.stringify(String(reg))) + ')">👤</button>'; }

function dqLoadQuality(seq) {
  dqSt('⏳ डेटा तपासत आहे...');
  jsonpRequest({action: 'getDataQuality', requesterRole: currentUser.role}, function(r) {
    if (seq !== dqS.seq) return;
    if (!r || r.status !== 'ok') { dqSt(errTxt(r)); return; }
    dqSt('');
    var body = document.getElementById('dq_body'), c = r.counts || {};
    var chips = DQ_ORDER.map(function(t) { var n = c[t] || 0; return '<span class="dq-chip' + (n ? '' : ' zero') + '" id="dq_chip_' + t + '"' + (n ? ' onclick="dqShowType(\'' + t + '\')"' : '') + '>' + DQ_LABELS[t] + '<b>' + n + '</b></span>'; }).join('');
    var hd = ['वर्ग', 'विद्यार्थी', 'त्रुटी असलेले'].concat(DQ_ORDER.map(function(t) { return DQ_LABELS[t].replace(/^\S+\s/, ''); }));
    var rows = (r.classes || []).map(function(x) { return [classToMr(x.cls), x.students, x.withIssues].concat(DQ_ORDER.map(function(t) { return (x.byType || {})[t] || 0; })); });
    arCsvStore.dq1 = {name: 'DataCheck_class_summary.csv', rows: [hd].concat(rows)};
    body.innerHTML = '<div><b>एकूण ' + r.total + ' विद्यार्थी — ' + r.studentsWithIssues + ' विद्यार्थ्यांच्या नोंदीत किमान एक त्रुटी.</b> (वय-वर्ग: ' + r.ageTol + ' वर्षांपेक्षा जास्त फरक)</div>' +
      '<div style="margin:8px 0">' + chips + '</div><div class="hs-empty">👆 प्रकारावर दाबा → त्या विद्यार्थ्यांची यादी.</div>' +
      '<div style="margin-top:10px"><b>वर्गनिहाय</b> ' + arCsvBtn('dq1', 'वर्गनिहाय') + '</div>' + arTbl(hd, rows) + '<div id="dq_detail"></div>';
  });
}
function dqShowType(type) {
  var seq = ++dqS.seq, box = document.getElementById('dq_detail'); if (!box) return;
  [].forEach.call(document.querySelectorAll('.dq-chip'), function(e) { e.classList.remove('sel'); });
  var chip = document.getElementById('dq_chip_' + type); if (chip) chip.classList.add('sel');
  box.innerHTML = '<div style="margin-top:10px">⏳ यादी Load होत आहे...</div>';
  jsonpRequest({action: 'getDataQuality', type: type, requesterRole: currentUser.role}, function(r) {
    if (seq !== dqS.seq) return;
    if (!r || r.status !== 'ok') { box.innerHTML = '<div class="pm-note">❌ ' + arE(errTxt(r)) + '</div>'; return; }
    var hd = ['Reg No', 'नाव', 'वर्ग', 'तुकडी', 'हजेरी क्र.', 'तपशील', '👤'];
    var rows = r.rows.map(function(x) { return [x[1], x[2], x[3], x[4], x[5], x[6], '']; });
    var csvRows = [hd.slice(0, 6)].concat(r.rows.map(function(x) { return [x[1], x[2], x[3], x[4], x[5], x[6]]; }));
    arCsvStore.dq2 = {name: 'DataCheck_' + type + '.csv', rows: csvRows};
    var trs = r.rows.map(function(x) {
      var s = (x[1] + ' ' + x[2] + ' ' + x[6]).toLowerCase().replace(/"/g, '&quot;');
      return '<tr data-s="' + s + '" data-c="' + arE(x[3]) + '" data-b="0"><td>' + arE(x[1]) + '</td><td>' + arE(x[2]) + '</td><td>' + arE(x[3]) + '</td><td>' + arE(x[4]) + '</td><td>' + arE(x[5]) + '</td><td style="white-space:normal;min-width:180px">' + arE(x[6]) + '</td><td>' + dqProfBtn(x[1]) + '</td></tr>';
    }).join('');
    box.innerHTML = '<div style="margin-top:10px"><b>' + arE(DQ_LABELS[type]) + ' — ' + r.total + '</b>' + (r.truncated ? ' (पहिल्या ' + r.rows.length + ' दाखवल्या)' : '') + ' ' + arCsvBtn('dq2', 'ही यादी') + '</div>' +
      dqFilterBar('dq_tbl', rows, 2, type) + '<div class="ar-scroll"><table class="ar-tbl" id="dq_tbl"><thead><tr>' + hd.map(function(x) { return '<th>' + arE(x) + '</th>'; }).join('') + '</tr></thead><tbody>' + trs + '</tbody></table></div>';
    arFilt('dq_tbl');
  });
}

function dqLoadYearEnd(seq) {
  dqSt('⏳ वर्ष-अखेर पूर्वतपासणी चालू आहे (थकबाकी, LC, डेटा)...');
  jsonpRequest({action: 'getYearEndCheck', requesterRole: currentUser.role}, function(r) {
    if (seq !== dqS.seq) return;
    if (!r || r.status !== 'ok') { dqSt(errTxt(r)); return; }
    dqSt('');
    var body = document.getElementById('dq_body'), T = r.total;
    var hd = ['वर्ग', 'पुढचा वर्ग', 'विद्यार्थी', 'थकबाकी असलेले', 'थकबाकी ₹', 'LC नोंद असलेले', 'LC बाकी (' + r.lastClass + ')', 'डेटा-त्रुटी'];
    var rows = r.classes.map(function(c) { return [classToMr(c.cls), c.next, c.students, c.withDues, c.dueSum, c.withLC, c.cls === r.lastClass ? c.lcPending : '—', c.withDqIssues]; });
    var tot = ['एकूण', '', T.students, T.withDues, T.dueSum, T.withLC, T.lcPending, T.withDqIssues];
    arCsvStore.ye1 = {name: 'YearEnd_' + r.current + '_classes.csv', rows: [hd].concat(rows, [tot])};
    var dh = ['Reg No', 'नाव', 'वर्ग', 'तुकडी', 'हजेरी क्र.', 'थकबाकी ₹'];
    arCsvStore.ye2 = {name: 'YearEnd_' + r.current + '_dues.csv', rows: [dh].concat(r.dues)};
    var lh = ['Reg No', 'नाव', 'वर्ग', 'तुकडी', 'LC क्र.', 'LC दिनांक', 'नोंदी'];
    arCsvStore.ye3 = {name: 'YearEnd_' + r.current + '_lc.csv', rows: [lh].concat(r.lc)};
    body.innerHTML =
      '<div><b>चालू वर्ष ' + arE(r.current) + ' → नवे ' + arE(r.suggestedNew) + '</b> &nbsp; ' + (r.backup.ok ? '✅ Backup ' + r.backup.hoursAgo + ' तासांपूर्वी' : '⚠️ ताजा Backup नाही') + '</div>' +
      (r.warnings.length ? r.warnings.map(function(w) { return '<div class="pm-note">⚠️ ' + arE(w) + '</div>'; }).join('') : '<div class="pm-note" style="background:#e8f7ec;border-color:#8ac79a;color:#1a5a2a">✅ कोणतीही अडचण सापडली नाही.</div>') +
      '<div style="margin-top:10px"><b>वर्गनिहाय बढती-आढावा</b> ' + arCsvBtn('ye1', 'वर्ग') + '</div>' + arTbl(hd, rows, tot) +
      '<div class="hs-empty">ही पाहणी फक्त वाचन आहे — काहीही बदलत नाही. थकबाकी "नवे वर्ष सुरू करा" वर OPENING म्हणून पुढे जाते.</div>' +
      '<div style="margin-top:12px"><b>थकबाकी असलेले विद्यार्थी (' + r.dues.length + ')</b> ' + arCsvBtn('ye2', 'थकबाकी') + '</div>' + dqFilterBar('dq_dues', r.dues, 2, 'dues') +
      arTbl(dh, r.dues, null, {id: 'dq_dues', clsIdx: 2}) +
      '<div style="margin-top:12px"><b>LC नोंद असलेले विद्यार्थी (' + r.lc.length + ')</b> ' + arCsvBtn('ye3', 'LC') + '</div>' + dqFilterBar('dq_lc', r.lc, 2, 'lc') +
      arTbl(lh, r.lc, null, {id: 'dq_lc', clsIdx: 2});
    arFilt('dq_dues'); arFilt('dq_lc');
  });
}

function capLevelStyle(level) { return level === 'high' ? {bg: '#c0392b', msg: '❌ ८५% ओलांडले — लगेच जुने वर्ष Archive करा'} : (level === 'warn' ? {bg: '#d4902a', msg: '⚠️ ७०% ओलांडले — लवकरच Archive करा'} : {bg: '#2e9d57', msg: '✅ ठीक'}); }
function dqLoadCap(seq, nocache) {
  dqSt('⏳ Sheet आकार मोजत आहे...');
  jsonpRequest({action: 'getSheetCapacity', nocache: nocache ? '1' : '', requesterRole: currentUser.role}, function(r) {
    if (seq !== dqS.seq) return;
    if (!r || r.status !== 'ok') { dqSt(errTxt(r)); return; }
    dqSt('');
    var st = capLevelStyle(r.level), body = document.getElementById('dq_body');
    var topRows = r.top.map(function(x) { return [x.name, fmtIN(x.cells), (Math.round(x.cells * 1000 / r.total) / 10) + '%']; });
    var arcRows = (r.archivable || []).map(function(x) { return [x.year, fmtIN(x.cells), (Math.round(x.cells * 1000 / r.limit) / 10) + '% (मोकळे होईल)']; });
    body.innerHTML = '<div><b>' + r.pct + '%</b> वापरले — ' + fmtIN(r.total) + ' / ' + fmtIN(r.limit) + ' cells (' + r.sheets + ' Sheets) ' + (r.cached ? '<span class="hs-empty">(१० मिनिटांपर्यंतचा Cache)</span>' : '') + '</div>' +
      '<div class="cap-bar"><div style="width:' + Math.min(100, r.pct) + '%;background:' + st.bg + '"></div></div><div>' + st.msg + '</div>' +
      '<button class="btn btn-gray btn-sm" style="margin:8px 0" onclick="dqLoadCap(++dqS.seq,true)">🔄 पुन्हा मोजा</button>' +
      '<div style="margin-top:8px"><b>सर्वात मोठ्या Sheets</b></div>' + arTbl(['Sheet', 'Cells', 'वाटा'], topRows) +
      (arcRows.length ? '<div><b>Archive करता येण्याजोगी जुनी वर्षे</b> (Super Admin → वर्ष-व्यवस्थापन)</div>' + arTbl(['वर्ष', 'Cells', 'मोकळे होणारे'], arcRows) : '<div class="hs-empty">Archive करण्यासारखे जुने वर्ष मुख्य फाइलमध्ये नाही.</div>') +
      '<div class="hs-empty">१ कोटी cells ची मर्यादा Google Sheets ची आहे; "वाटप केलेले" cells मोजले जातात. रोज सकाळी ईमेल हवा असल्यास Apps Script मध्ये setupCapacityWatchTrigger एकदा Run करा.</div>';
  });
}
// ---- मुख्यपृष्ठावर इशारा (Super/Master) — दर १० मिनिटांत एकदाच तपासतो ----
var _capAt = 0;
function capCheck() {
  if (!isMasterOrClerk()) return;
  if (Date.now() - _capAt < 10 * 60 * 1000) return;
  _capAt = Date.now();
  jsonpRequest({action: 'getSheetCapacity', requesterRole: currentUser.role}, function(r) {
    var old = document.getElementById('capBanner'); if (old) old.remove();
    if (!r || r.status !== 'ok' || r.level === 'ok') return;
    var st = capLevelStyle(r.level), pg = document.getElementById('pg-dashboard'); if (!pg) return;
    var b = document.createElement('div'); b.id = 'capBanner';
    b.style.cssText = 'background:' + (r.level === 'high' ? '#fde4e1' : '#fff4d6') + ';border:1px solid ' + st.bg + ';color:#3a2a00';
    b.innerHTML = (r.level === 'high' ? '❌' : '⚠️') + ' Sheet क्षमता <b>' + r.pct + '%</b> वापरली आहे (१ कोटी cells मर्यादा). जुने वर्ष Archive करा.' + (currentUser.role === 'super' ? ' <button class="btn btn-gold btn-sm" onclick="showPage(\'dataqc\');dqTab(\'c\')">तपासा</button>' : '');
    var ayP = document.getElementById('ay_panel');   // V19.65: 📅 शैक्षणिक वर्ष बॅज नेहमी पानाच्या सर्वात वर उजवीकडे राहावा — इशारा-पट्टी त्याच्या खाली
    pg.insertBefore(b, ayP ? ayP.nextSibling : pg.firstChild);
  });
}

// =====================================================================
// ===== V19.60 — 📊 Archive: दोन वर्षांची तुलना (फी + उपस्थिती) =====
// फी: getArchiveReport(fees) वर्ग-निहाय; उपस्थिती: getAttendanceOverview (१२ महिने, क्रमाने). दोन्ही वर्षे समांतर.
// =====================================================================
function arYearMonths(yr) { var ys = parseInt(yr.slice(0, 4), 10), out = []; for (var k = 0; k < 12; k++) { var m = 6 + k, yy = ys; if (m > 12) { m -= 12; yy = ys + 1; } out.push(yy + '-' + (m < 10 ? '0' : '') + m); } return out; }
function arRenderCmp() {
  var body = document.getElementById('ar_body');
  if (!arS.years) { body.innerHTML = '<div>⏳ वर्षे Load होत आहेत...</div>'; arInit(); setTimeout(function() { if (arS.years) arRenderCmp(); }, 800); return; }
  var opts = arS.years.map(function(y) { return '<option value="' + arE(y.year) + '">' + (y.archived ? '📦 ' : '') + arE(y.year) + (y.current ? ' (चालू)' : '') + '</option>'; }).join('');
  var pick = arS.years.length > 1 ? arS.years[1].year : arS.years[0].year;
  body.innerHTML = '<div class="frow" style="gap:8px;flex-wrap:wrap;align-items:flex-end"><div class="fg"><label>वर्ष A (आधीचे)</label><select id="ar_cmpA">' + opts + '</select></div><div class="fg"><label>वर्ष B (नंतरचे)</label><select id="ar_cmpB">' + opts + '</select></div><button class="btn btn-gold" onclick="arCmpRun()">📊 तुलना करा</button></div><div id="ar_cmpOut"></div>';
  document.getElementById('ar_cmpA').value = pick; document.getElementById('ar_cmpB').value = arS.years[0].year;
}
function arCmpYear(yr, seq, done) {
  var res = {year: yr, fees: null, att: {}}, months = arYearMonths(yr), i = 0, out = document.getElementById('ar_cmpOut');
  jsonpRequest({action: 'getArchiveReport', year: yr, section: 'fees', requesterRole: currentUser.role}, function(r) {
    if (seq !== arS.seq) return;
    if (!r || r.status !== 'ok') { done(null, errTxt(r)); return; }
    res.fees = r;
    (function nm() {
      if (seq !== arS.seq) return;
      if (i >= months.length) { done(res); return; }
      arSt('⏳ ' + yr + ' — हजेरी ' + months[i] + ' (' + (i + 1) + '/12)...');
      jsonpRequest({action: 'getAttendanceOverview', month: months[i], requesterRole: currentUser.role}, function(a) {
        if (seq !== arS.seq) return;
        if (a && a.status === 'ok' && a.rows) res.att[months[i]] = a;
        i++; nm();
      });
    })();
  });
}
function arCmpAgg(res) {   // वर्ग → {students, paid, balance, rec%, attW, attPct}
  var by = {}, tot = {students: 0, paid: 0, balance: 0, w: 0, wp: 0, abs: 0};
  ((res.fees && res.fees.classes) || []).forEach(function(c) { by[c.cls] = {students: c.students, paid: c.paid, balance: c.balance, w: 0, wp: 0, abs: 0}; tot.students += c.students; tot.paid += c.paid; tot.balance += c.balance; });
  Object.keys(res.att).forEach(function(m) {
    res.att[m].rows.forEach(function(x) {
      if (!(x.days > 0) || x.avgPct === null || x.avgPct === undefined) return;
      var o = by[x.iyatta] || (by[x.iyatta] = {students: 0, paid: 0, balance: 0, w: 0, wp: 0, abs: 0}), w = x.days * (x.students || 1);
      o.w += w; o.wp += x.avgPct * w; o.abs += x.absentDays || 0; tot.w += w; tot.wp += x.avgPct * w; tot.abs += x.absentDays || 0;
    });
  });
  return {by: by, tot: tot};
}
function arPct(o) { var d = o.paid + o.balance; return d > 0 ? Math.round(o.paid * 1000 / d) / 10 : null; }
function arAtt(o) { return o.w > 0 ? Math.round(o.wp * 10 / o.w) / 10 : null; }
function arDiff(a, b, unit) { if (a === null || b === null) return '—'; var d = Math.round((b - a) * 10) / 10; return '<span class="' + (d > 0 ? 'cmp-pos' : (d < 0 ? 'cmp-neg' : '')) + '">' + (d > 0 ? '+' : '') + d + (unit || '') + '</span>'; }
function arCmpRun() {
  var A = document.getElementById('ar_cmpA').value, B = document.getElementById('ar_cmpB').value, out = document.getElementById('ar_cmpOut');
  if (!A || !B || A === B) { out.innerHTML = '<div class="pm-note">⚠️ दोन वेगवेगळी वर्षे निवडा.</div>'; return; }
  var seq = ++arS.seq, got = {};
  out.innerHTML = ''; arSt('⏳ तुलना तयार होत आहे (प्रत्येक वर्षासाठी फी + १२ महिन्यांची हजेरी)...');
  function fin() {
    if (!got[A] || !got[B]) return;
    if (got[A].err || got[B].err) { arSt(''); out.innerHTML = '<div class="pm-note">❌ ' + arE(got[A].err || got[B].err) + '</div>'; return; }
    arSt('');
    var a = arCmpAgg(got[A].res), b = arCmpAgg(got[B].res), classes = {};
    Object.keys(a.by).concat(Object.keys(b.by)).forEach(function(k) { classes[k] = 1; });
    var order = Object.keys(classes).sort(function(x, y) { return (parseInt(x, 10) || 99) - (parseInt(y, 10) || 99); });
    var hd = ['वर्ग', A + ' विद्यार्थी', A + ' जमा ₹', A + ' बाकी ₹', A + ' वसुली %', A + ' उपस्थिती %', B + ' विद्यार्थी', B + ' जमा ₹', B + ' बाकी ₹', B + ' वसुली %', B + ' उपस्थिती %', 'वसुली % फरक', 'उपस्थिती % फरक'];
    var emp = {students: 0, paid: 0, balance: 0, w: 0, wp: 0, abs: 0};
    function row(label, x, y) { return [label, x.students, x.paid, x.balance, arPct(x) === null ? '' : arPct(x), arAtt(x) === null ? '' : arAtt(x), y.students, y.paid, y.balance, arPct(y) === null ? '' : arPct(y), arAtt(y) === null ? '' : arAtt(y), (arPct(x) === null || arPct(y) === null) ? '' : Math.round((arPct(y) - arPct(x)) * 10) / 10, (arAtt(x) === null || arAtt(y) === null) ? '' : Math.round((arAtt(y) - arAtt(x)) * 10) / 10]; }
    var rows = order.map(function(k) { return row(classToMr(k), a.by[k] || emp, b.by[k] || emp); });
    var totRow = row('एकूण', a.tot, b.tot);
    arCsvStore.cmp = {name: 'Archive_compare_' + A + '_vs_' + B + '.csv', rows: [hd].concat(rows, [totRow])};
    function html(r) { return r.map(function(v, i) { return '<td>' + ((i === 11 || i === 12) && v !== '' ? arDiff(0, v, i === 11 || i === 12 ? ' pt' : '') : arE(v)) + '</td>'; }).join(''); }
    out.innerHTML = '<div style="margin-top:8px">' + arCsvBtn('cmp', 'तुलना') + '</div><div class="ar-scroll"><table class="ar-tbl"><thead><tr>' + hd.map(function(x) { return '<th>' + arE(x) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function(r) { return '<tr>' + html(r) + '</tr>'; }).join('') + '<tr class="ar-total">' + html(totRow) + '</tr></tbody></table></div>' +
      '<div class="pm-note">ℹ️ वसुली % = जमा ÷ (जमा + बाकी). फी-वर्ग त्या वर्षी नोंदीत साठवलेला; उपस्थिती % = वर्गाचे महिन्यानुसार भारित सरासरी (दिवस × विद्यार्थी). उपस्थितीतील विद्यार्थी-संख्या आजच्या वर्ग-यादीनुसार असल्याने जुन्या वर्षाची उपस्थिती अंदाजे असू शकते. pt = percentage point.</div>';
  }
  [A, B].forEach(function(y) { arCmpYear(y, seq, function(res, err) { got[y] = {res: res, err: err}; fin(); }); });
}

// =====================================================================
// ===== V19.60 — 🕑 Profile: बदलांचा इतिहास (Audit) — Super/Master =====
// =====================================================================
var _au = {reg: '', seq: 0};
function auReset(d) {
  _au.reg = (d && d.regNo) ? String(d.regNo) : ''; _au.seq++;
  var card = document.getElementById('auCard'); if (!card) return;
  card.style.display = (isMasterOrClerk() && _au.reg) ? '' : 'none';
  var o = document.getElementById('au_out'); if (o) o.innerHTML = '';
  var s = document.getElementById('au_status'); if (s) s.textContent = '';
  var b = document.getElementById('auBtn'); if (b) b.disabled = false;
}
function auLoad() {
  var reg = _au.reg; if (!reg) return;
  var seq = ++_au.seq, out = document.getElementById('au_out'), st = document.getElementById('au_status');
  document.getElementById('auBtn').disabled = true; out.innerHTML = ''; st.textContent = '⏳ Load होत आहे...';
  jsonpRequest({action: 'getStudentAudit', regNo: reg, requesterRole: currentUser.role}, function(r) {
    if (seq !== _au.seq || reg !== _au.reg) return;
    document.getElementById('auBtn').disabled = false;
    if (!r || r.status !== 'ok') { st.textContent = errTxt(r); return; }
    st.textContent = '';
    var h = '<b>✏️ फील्ड बदल (' + r.changes.length + ')</b>';
    if (r.changes.length) h += '<div class="ar-scroll"><table class="ar-tbl"><thead><tr><th>वेळ</th><th>कोणी</th><th>फील्ड</th><th>जुने</th><th>नवे</th></tr></thead><tbody>' +
      r.changes.map(function(x) { return '<tr><td>' + pmEsc(x.time) + '</td><td>' + pmEsc(x.user) + ' <small>(' + pmEsc(x.role) + ')</small></td><td>' + pmEsc(x.field) + '</td><td>' + pmEsc(x.oldVal) + '</td><td>' + pmEsc(x.newVal) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    else h += '<div class="hs-empty">' + (r.hasAuditSheet ? 'या विद्यार्थ्याचा कोणताही फील्ड-बदल नोंदवलेला नाही.' : 'फील्ड-स्तरीय इतिहास V19.60 पासून नोंदवला जातो; अजून कोणताही बदल नोंदलेला नाही.') + ' (त्यापूर्वीचे बदल फक्त खालील कृती-नोंदीत दिसतात.)</div>';
    h += '<div style="margin-top:10px"><b>📜 कृती-नोंद / Activity Log (' + r.logs.length + ')</b></div>';
    h += r.logs.length ? '<div class="ar-scroll"><table class="ar-tbl"><thead><tr><th>वेळ</th><th>कोणी</th><th>कृती</th></tr></thead><tbody>' + r.logs.map(function(x) { return '<tr><td>' + pmEsc(x.time) + '</td><td>' + pmEsc(x.user) + ' <small>(' + pmEsc(x.role) + ')</small></td><td>' + pmEsc(x.action) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="hs-empty">शेवटच्या १२ महिन्यांत कोणतीही कृती-नोंद नाही.</div>';
    h += '<div style="margin-top:10px"><b>⬆️ वर्ग-बढती (' + r.promotions.length + ')</b></div>';
    h += r.promotions.length ? r.promotions.map(function(x) { return '<div>' + pmEsc(x.time) + ' — ' + pmEsc(x.from) + ' → ' + pmEsc(x.to) + ' (' + pmEsc(x.by) + ')' + (x.undone ? ' <i>[रद्द]</i>' : '') + '</div>'; }).join('') : '<div class="hs-empty">बढतीची नोंद नाही.</div>';
    out.innerHTML = h;
  });
}

// =====================================================================
// ===== V19.60 — 📴 ऑफलाइन: स्थिती-पट्टी + "शेवटचे अपडेट" (वर्ग-यादी SWR मधून ७ दिवस वाचता येते) =====
// • नवीन नोंदी/Save ऑफलाइन असताना आधीची "Pending Saves" रांग वापरते (हजेरी). Login साठी नेट आवश्यक — तसा स्पष्ट संदेश.
// =====================================================================
var _offAge = null;
function offBannerUpdate() {
  var el = document.getElementById('offBanner');
  if (!el) { el = document.createElement('div'); el.id = 'offBanner'; document.body.appendChild(el); }
  var off = (typeof navigator !== 'undefined' && navigator.onLine === false);
  if (!off) { el.className = ''; return; }
  var age = _offAge === null ? '' : ' — शेवटचे अपडेट: ' + (_offAge < 3600000 ? Math.max(1, Math.round(_offAge / 60000)) + ' मिनिटांपूर्वी' : (_offAge < 86400000 ? Math.round(_offAge / 3600000) + ' तासांपूर्वी' : Math.round(_offAge / 86400000) + ' दिवसांपूर्वी'));
  el.textContent = '📴 ऑफलाइन — जतन केलेली माहिती दिसत आहे' + age + '. नेट आल्यावर आपोआप अद्ययावत होईल.';
  el.className = 'on';
}
function offSetDataAge(ms) { _offAge = (ms === null || ms === undefined) ? null : ms; offBannerUpdate(); }
window.addEventListener('online', offBannerUpdate);
window.addEventListener('offline', offBannerUpdate);
try { offBannerUpdate(); } catch (eOff) {}


// =====================================================================
// ===== V19.60.1 — 📴 ऑफलाइन Login (ॲप पुन्हा उघडल्यावर) — ३ दिवस =====
// • सर्व्हरवर यशस्वी ऑनलाइन Login झाल्यावर, या उपकरणावर Password चा PBKDF2-SHA256 (150,000 फेऱ्या, यादृच्छिक salt) hash जतन होतो —
//   साधा Password कधीही साठवत नाही. मुदत = शेवटच्या ऑनलाइन Login पासून ३ दिवस (ऑफलाइन Login मुदत वाढवत नाही).
// • ऑफलाइन सत्र फक्त वाचन: जतन केलेली वर्ग-यादी/डॅशबोर्ड दिसतो; सर्व्हरशी संपर्क नाही (Token नाही). Save → Pending रांग; पुन्हा ऑनलाइन Login नंतर जातात.
// • Super साठी ऑफलाइन Login जतन होत नाही. ५ चुकीच्या प्रयत्नांनंतर ५ मिनिटे Lock. स्वतः Logout = सर्व पुसले.
// • मर्यादा: Password सर्व्हरवर बदलला/User काढला तरी ३ दिवसांपर्यंत जुना Password ऑफलाइन चालतो (पुढच्या ऑनलाइन Login ला दुरुस्त).
// =====================================================================
var OFFCRED_KEY = 'sgs_offcred_v1', OFF_DAYS = 3, OFF_ITER = 150000, OFF_ROLES = ['teacher', 'master', 'deo', 'cert', 'peon', 'staff'];
function offCanCrypto() { try { return !!(window.crypto && crypto.subtle && window.TextEncoder); } catch (e) { return false; } }
function offB64(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
function offUnb64(s) { var bin = atob(s), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
function offKdf(pw, salt, iter) {
  var enc = new TextEncoder();
  return crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits'])
    .then(function(k) { return crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: iter}, k, 256); })
    .then(offB64);
}
function offEq(a, b) { if (a.length !== b.length) return false; var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
function offKey(u) { return String(u || '').trim().toLowerCase(); }
function offCredAll() { try { return JSON.parse(localStorage.getItem(OFFCRED_KEY) || '{}') || {}; } catch (e) { return {}; } }
function offCredWrite(o) { try { localStorage.setItem(OFFCRED_KEY, JSON.stringify(o)); return true; } catch (e) { return false; } }
function offCredGet(u) { var r = offCredAll()[offKey(u)]; return r || null; }
function offCredDelete(u) { var o = offCredAll(), k = offKey(u); if (o[k]) { delete o[k]; offCredWrite(o); } }
function offCredPurge() { var o = offCredAll(), ch = false; Object.keys(o).forEach(function(k) { if (!o[k] || !(o[k].exp > Date.now())) { delete o[k]; ch = true; } }); if (ch) offCredWrite(o); }
function offCredSave(username, password, user) {
  var role = normRole(user && user.role), cb = document.getElementById('loginRemember');
  if (OFF_ROLES.indexOf(role) === -1 || !(cb && cb.checked) || !offCanCrypto()) { offCredDelete(username); return; }   // Super / टिक नाही / crypto नाही = जतन नाही
  var salt = crypto.getRandomValues(new Uint8Array(16)), t0 = Date.now();
  offKdf(password, salt, OFF_ITER).then(function(hash) {
    var o = offCredAll();
    o[offKey(username)] = {u: username, salt: offB64(salt), iter: OFF_ITER, hash: hash, role: role, label: user.label || '', assignedClass: user.assignedClass || '', savedAt: t0, exp: t0 + OFF_DAYS * 86400000, fails: 0, lockUntil: 0};
    offCredWrite(o);
  }).catch(function() {});
}
function offTryLogin(username, password, setSt, pEl, st, prefix) {
  prefix = prefix || '';
  var rec = offCredGet(username);
  if (!offCanCrypto()) { setSt(prefix + 'या उपकरणावर सुरक्षित ऑफलाइन Login उपलब्ध नाही (https आवश्यक). नेट सुरू करून Login करा.', 'err'); return; }
  if (!rec) { setSt(prefix + 'या उपकरणावर या User साठी ऑफलाइन Login जतन केलेला नाही — एकदा नेट असताना Login करा (\"ऑफलाइन Login लक्षात ठेवा\" टिक ठेवून).', 'err'); return; }
  if (!(rec.exp > Date.now())) { offCredDelete(username); setSt('⌛ ऑफलाइन Login ची ३ दिवसांची मुदत संपली — नेट असताना पुन्हा Login करा.', 'err'); return; }
  if (rec.lockUntil > Date.now()) { setSt('🔒 जास्त चुकीचे प्रयत्न — ' + Math.ceil((rec.lockUntil - Date.now()) / 60000) + ' मिनिटांनी पुन्हा प्रयत्न करा.', 'err'); return; }
  setSt('⏳ ऑफलाइन Login तपासत आहे...');
  offKdf(password, offUnb64(rec.salt), rec.iter).then(function(hash) {
    var o = offCredAll(), cur = o[offKey(username)];
    if (!cur) { setSt('ऑफलाइन Login उपलब्ध नाही.', 'err'); return; }
    if (offEq(hash, cur.hash)) { cur.fails = 0; cur.lockUntil = 0; offCredWrite(o); offStartSession(cur, pEl, st); return; }
    cur.fails = (cur.fails || 0) + 1;
    var msg = 'Username किंवा Password चुकीचा आहे (ऑफलाइन Login).';
    if (cur.fails >= 5) { cur.fails = 0; cur.lockUntil = Date.now() + 5 * 60000; msg = '🔒 ५ चुकीचे प्रयत्न — ५ मिनिटे Lock.'; }
    offCredWrite(o); setSt(msg, 'err');
  }).catch(function() { setSt('ऑफलाइन Login तपासता आला नाही.', 'err'); });
}
function offStartSession(rec, pEl, st) {
  currentUser = {username: rec.u, role: rec.role, label: rec.label, assignedClass: rec.assignedClass || '', token: '', exp: rec.exp, offline: true};
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(currentUser)); } catch (e) {}
  sessionStorage.removeItem('sgs_login_user');
  applyTeacherClassInfo();
  if (pEl) pEl.value = '';
  if (st) st.style.display = 'none';
  document.body.classList.remove('auth-locked');
  applyRoleUI();
  showPage(defaultPageForRole(rec.role));
  offSessUpdate();
}
function offFmtDate(ms) { var d = new Date(ms), p = function(n) { return (n < 10 ? '0' : '') + n; }; return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
function offSessUpdate(forceHide) {
  var el = document.getElementById('offSessBar');
  if (!el) { el = document.createElement('div'); el.id = 'offSessBar'; document.body.appendChild(el); }
  if (forceHide || !currentUser || !currentUser.offline) { el.className = ''; el.innerHTML = ''; return; }
  var online = !(typeof navigator !== 'undefined' && navigator.onLine === false);
  el.innerHTML = '📴 <b>ऑफलाइन Login</b> — ' + pmEsc(offFmtDate(currentUser.exp)) + ' पर्यंत. फक्त जतन केलेली माहिती वाचता येते; Save नेट आल्यावर, पुन्हा Login नंतर जातात.' +
    (online ? ' <button class="btn btn-gold btn-sm" onclick="offReloginNow()">🔐 पुन्हा Login करा</button>' : '');
  el.className = 'on';
}
function offReloginNow() {
  var u = currentUser ? currentUser.username : '';
  logoutUser({keepOffline: true});
  setTimeout(function() { var ue = document.getElementById('loginUsername'), pe = document.getElementById('loginPassword'); if (ue) ue.value = u; if (pe) pe.focus(); }, 80);
}
try { offCredPurge(); } catch (eOp) {}
window.addEventListener('online', function() { offSessUpdate(); });
window.addEventListener('offline', function() { offSessUpdate(); });


// ===== BACK / BACKSPACE — थेट Dashboard (मुख्य पान) वर जा =====
// Web / Mobile browser / PWA (installed app): Back बटण किंवा Backspace दाबल्यावर कोणत्याही पानावरून आपल्या Dashboard वर जाते.
// Dashboard वर असताना Back दाबल्यास लगेच बाहेर पडत नाही — "पुन्हा Back दाबा" सूचना येते; २ सेकंदात पुन्हा दाबल्यास बाहेर पडते.
(function() {
  var exitArmed = false, exitTimer = null;

  function homePageName() { return (currentUser && typeof defaultPageForRole === 'function') ? defaultPageForRole(currentUser.role) : 'dashboard'; }
  function activePageName() {
    var p = document.querySelector('.page.active');
    return p && p.id ? p.id.replace(/^pg-/, '') : '';
  }
  function certOpen() { var m = document.getElementById('certModal'); return !!(m && m.classList.contains('open')); }
  function teacherTabOffDash() {
    if (!currentUser || currentUser.role !== 'teacher' || activePageName() !== 'teacher') return false;
    var b = document.querySelector('.tch-tabbtn.active');
    return !!(b && b.getAttribute('data-tch') && b.getAttribute('data-tch') !== 'dash');
  }
  function backToast(msg) {
    var t = document.getElementById('sgsBackToast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'sgsBackToast';
      t.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:rgba(30,30,30,.92);color:#fff;padding:9px 18px;border-radius:20px;font-size:13px;z-index:99999;display:none;max-width:90%;text-align:center';
      document.body.appendChild(t);
    }
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(t._t); t._t = setTimeout(function() { t.style.display = 'none'; }, 2000);
  }
  function pushGuard() {
    try { if (!history.state || history.state.sgs !== 'app') history.pushState({ sgs: 'app' }, ''); } catch (e) {}
  }

  // true = काही हालचाल केली (modal बंद / Dashboard ला गेले); false = आधीच Dashboard वर आहोत
  function goHome() {
    if (!currentUser) return false;
    if (certOpen()) { try { closeCert(); } catch (e) {} return true; }
    if (teacherTabOffDash()) { try { tchShowTab('dash'); } catch (e) {} return true; }
    var home = homePageName();
    if (activePageName() !== home) {
      showPage(home, document.querySelector('.navbtn[data-page="' + home + '"]'));
      try { window.scrollTo(0, 0); } catch (e) {}
      return true;
    }
    return false;
  }

  // Browser/Mobile Back बटण
  window.addEventListener('popstate', function() {
    if (!currentUser) return;                    // Login स्क्रीनवर — सामान्य Back (बाहेर पडू द्या)
    if (history.state && history.state.sgs === 'app') return;
    if (goHome()) { pushGuard(); exitArmed = false; return; }
    if (exitArmed) { exitArmed = false; history.back(); return; }   // दुसऱ्यांदा Back — बाहेर पडा
    exitArmed = true; clearTimeout(exitTimer);
    exitTimer = setTimeout(function() { exitArmed = false; }, 2000);
    backToast('बाहेर पडण्यासाठी पुन्हा Back दाबा');
    pushGuard();
  });

  // Keyboard Backspace (टाइप करत नसताना)
  document.addEventListener('keydown', function(ev) {
    if (ev.key !== 'Backspace' || ev.ctrlKey || ev.metaKey || ev.altKey || !currentUser) return;
    var t = ev.target, tag = t && t.tagName ? t.tagName.toUpperCase() : '';
    if (tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
    if (tag === 'INPUT' && !/^(checkbox|radio|button|submit|reset|file|range|color|image)$/i.test(t.type || 'text')) return;
    ev.preventDefault();
    goHome();
  });

  // प्रत्येक पान बदलल्यावर Back साठी history entry तयार ठेवा
  var _prevShowPage = showPage;
  showPage = function(name, btn) {
    _prevShowPage(name, btn);
    if (currentUser) pushGuard();
  };

  try { history.replaceState({ sgs: 'root' }, ''); } catch (e) {}
})();

// =====================================================================
// ===== V19.65 — 💼 शालार्थ पगार दाखला व वार्षिक विवरणपत्र (March–Feb) =====
// =====================================================================
var salState = {
  loaded: false,
  loading: false,
  selfService: false,
  mode: 'monthly',
  employees: [],
  months: [],
  fys: [],
  selectedSid: '',
  selectedMonthTab: '',
  selectedFy: '',
  issueDateIso: '',
  searchQuery: '',
  slip: null,
  annual: null,
  form16: {
    regime: 'new',
    sec80C: '',
    sec80CCD1B: '',
    sec80D: '',
    sec24b: '',
    hra: '',
    other: '',
    seededKey: ''
  },
  form16Archive: {
    loadedSid: '',
    loading: false,
    downloadingFileId: '',
    panNo: '',
    files: [],
    error: ''
  }
};

var SAL_MONTH_MAP = {
  jan:1, january:1, feb:2, february:2, mar:3, march:3, apr:4, april:4, may:5,
  jun:6, june:6, jul:7, july:7, aug:8, august:8, sep:9, sept:9, september:9,
  oct:10, october:10, nov:11, november:11, dec:12, december:12
};
var SAL_MONTH_SHORT = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function salTodayIso() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function salFmtDisplayDate(iso) {
  var s = String(iso || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    var p = s.split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }
  return s || salFmtDisplayDate(salTodayIso());
}

function salClean10(v) {
  var d = String(v || '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : d;
}

function salIsSelfServiceRole() {
  var r = currentUser ? normRole(currentUser.role) : '';
  return r === 'teacher' || r === 'deo' || r === 'peon' || r === 'staff';
}

function salParseMonthTab(tabName) {
  var clean = String(tabName || '').trim();
  var m = clean.match(/^([A-Za-z]+)[_\-\s]+(\d{2,4})$/);
  if (!m) return null;
  var mo = SAL_MONTH_MAP[m[1].toLowerCase()];
  var yRaw = parseInt(m[2], 10);
  if (!mo || isNaN(yRaw)) return null;
  var yr = yRaw < 100 ? (2000 + yRaw) : yRaw;
  return { year: yr, month: mo, sortKey: yr * 100 + mo };
}

function salMonthLabel(tabName) {
  var ym = salParseMonthTab(tabName);
  if (!ym) return String(tabName || '');
  return SAL_MONTH_SHORT[ym.month] + '-' + String(ym.year % 100).padStart(2, '0');
}

function salFyForTab(tabName) {
  var ym = salParseMonthTab(tabName);
  if (!ym) return '';
  var startY = ym.month >= 3 ? ym.year : (ym.year - 1);
  return startY + '-' + String((startY + 1) % 100).padStart(2, '0');
}

function salExtractFys(months) {
  var seen = {}, list = [];
  (months || []).forEach(function(m) {
    var fy = salFyForTab(m.tabName);
    if (fy && !seen[fy]) { seen[fy] = true; list.push(fy); }
  });
  return list.sort().reverse();
}

function salNum(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  var n = parseFloat(String(v == null ? '' : v).replace(/,/g, '').trim());
  return isFinite(n) ? n : 0;
}

function salComma(v) {
  var n = Math.round(salNum(v));
  var neg = n < 0;
  var digits = String(Math.abs(n));
  if (digits.length <= 3) return (neg ? '-' : '') + digits;
  var last3 = digits.slice(-3);
  var rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return (neg ? '-' : '') + rest + ',' + last3;
}

function salRs(v) {
  return '₹ ' + salComma(v);
}

function salWordsBelow1000(n) {
  var ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  var tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  var out = [];
  var h = Math.floor(n / 100), r = n % 100;
  if (h > 0) out.push(ones[h] + ' Hundred');
  if (r > 0 && r < 20) out.push(ones[r]);
  else if (r >= 20) {
    out.push(tens[Math.floor(r / 10)] + (r % 10 ? ' ' + ones[r % 10] : ''));
  }
  return out.join(' ');
}

function salAmountToWords(amount) {
  var n = Math.round(salNum(amount));
  if (n === 0) return 'Zero';
  var neg = n < 0;
  n = Math.abs(n);
  var parts = [];
  var cr = Math.floor(n / 10000000); n %= 10000000;
  if (cr > 0) parts.push(salWordsBelow1000(cr) + ' Crore');
  var lk = Math.floor(n / 100000); n %= 100000;
  if (lk > 0) parts.push(salWordsBelow1000(lk) + ' Lakh');
  var th = Math.floor(n / 1000); n %= 1000;
  if (th > 0) parts.push(salWordsBelow1000(th) + ' Thousand');
  if (n > 0) parts.push(salWordsBelow1000(n));
  return (neg ? 'Minus ' : '') + parts.join(' ').trim();
}

function salSetStatus(msg, type) {
  var el = document.getElementById('sal_status');
  if (!el) return;
  if (!msg) { el.style.display = 'none'; el.textContent = ''; el.className = 'status'; return; }
  el.textContent = msg;
  el.className = 'status ' + (type === 'err' ? 'err' : (type === 'ok' ? 'ok' : 'load'));
  el.style.display = 'block';
}

function salSetMode(mode) {
  salState.mode = (mode === 'annual' || mode === 'form16') ? mode : 'monthly';
  var bM = document.getElementById('sal_modeMonthly');
  var bA = document.getElementById('sal_modeAnnual');
  var bF = document.getElementById('sal_modeForm16');
  var sM = document.getElementById('sal_monthlySection');
  var sA = document.getElementById('sal_annualSection');
  var sF = document.getElementById('sal_form16Section');
  if (bM) bM.classList.toggle('active', salState.mode === 'monthly');
  if (bA) bA.classList.toggle('active', salState.mode === 'annual');
  if (bF) bF.classList.toggle('active', salState.mode === 'form16');
  if (sM) sM.style.display = salState.mode === 'monthly' ? '' : 'none';
  if (sA) sA.style.display = salState.mode === 'annual' ? '' : 'none';
  if (sF) sF.style.display = salState.mode === 'form16' ? '' : 'none';
  if ((salState.mode === 'annual' || salState.mode === 'form16') && salState.selectedSid && salState.selectedFy && salState.loaded) {
    if (!salState.annual) salLoadAnnual();
    else if (salState.mode === 'form16') salRenderForm16();
  }
  if (salState.mode === 'form16' && salState.selectedSid && salState.loaded) {
    salLoadForm16Archive(false);
  }
}

function salUpdateIssueDate(iso) {
  var val = String(iso || '').trim() || salTodayIso();
  salState.issueDateIso = val;
  var d1 = document.getElementById('sal_issueDate');
  var d2 = document.getElementById('sal_annualIssueDate');
  var d3 = document.getElementById('sal_f16_issueDate');
  if (d1 && d1.value !== val) d1.value = val;
  if (d2 && d2.value !== val) d2.value = val;
  if (d3 && d3.value !== val) d3.value = val;
}

function salNormalizeSlip(raw) {
  var o = raw || {};
  function pick(k1, k2) {
    var v = (o[k1] !== undefined && o[k1] !== null && o[k1] !== '') ? o[k1] : o[k2];
    return salNum(v);
  }
  var basicPay = pick('basicPay', 'BASIC PAY');
  var da = pick('da', 'D.A');
  var hra = pick('hra', 'HRA');
  var ta = pick('ta', 'T.A');
  var taArrears = pick('taArrears', 'T.A ARREARS');
  var daArrears = pick('daArrears', 'DA ARREARS');
  var hraArrears = pick('hraArrears', 'HRA ARREARS');
  var npsEmprAllow = pick('npsEmprAllow', 'NPS EMPR ALLOW');
  var grossRaw = pick('grossTotal', 'TOTAL PAY');
  var computedGross = grossRaw > 0 ? grossRaw : (basicPay + da + hra + ta + taArrears + daArrears + hraArrears + npsEmprAllow);

  var provFund = pick('provFund', 'GPF');
  var profTax = pick('profTax', 'PT');
  var revStamp = pick('revStamp', 'REVENUE STAMP');
  var npsEmprDed = pick('npsEmprDed', 'NPS EMPR CONTRI');
  var npsEmpContri = pick('npsEmpContri', 'NPS EMP CONTRI');
  var society1 = pick('society1', 'CO-OP BANK');
  var lic = pick('lic', 'NGR(LIC)');
  var society2 = pick('society2', 'NGR(SOCIETY LOAN)');
  var society3 = pick('society3', 'NGR(RD)');
  // Sheet's raw "INCOME TAX" is ignored; certificate INCOME TAX comes from NGR(OTHER DEDUCTION)
  var incomeTax = (o.incomeTax !== undefined && o.incomeTax !== null && o.incomeTax !== '')
    ? salNum(o.incomeTax)
    : salNum(o['NGR(OTHER DEDUCTION)']);

  var dedSum = provFund + profTax + revStamp + npsEmprDed + npsEmpContri + society1 + lic + society2 + society3 + incomeTax;
  var dedRaw = salNum(o.totalDeductions);
  var computedTotalDeductions = dedRaw > 0 ? dedRaw : dedSum;

  var netRaw = pick('netSalary', 'EMPLOYEE NET SALARY');
  var computedNet = (netRaw > 0 || computedGross === 0) ? netRaw : (computedGross - computedTotalDeductions);

  return {
    shalarthId: String(o.shalarthId || o['SHALARTH ID'] || '').trim(),
    employeeName: String(o.employeeName || o.name || o['EMPLOYEE NAME'] || '').trim(),
    designation: String(o.designation || o['DESIGNATION'] || '').trim(),
    schoolName: String(o.schoolName || '').trim() || 'S.G.S. HIGH SCH., PACHORA',
    udiseCode: String(o.udiseCode || '').trim() || '27031201718',
    ddoCode: String(o.ddoCode || '').trim(),
    monthTab: String(o.monthTab || o.tabName || '').trim(),
    monthLabel: String(o.monthLabel || o.label || '').trim() || salMonthLabel(o.monthTab || o.tabName),
    payMatrix: String(o.payMatrix || o['PAY MATRIX'] || '').trim(),
    panNo: String(o.panNo || o['PAN NO.'] || o['PAN NO'] || '').trim(),
    adharNo: String(o.adharNo || o['ADHAR NO'] || '').trim(),
    pfAcNo: String(o.pfAcNo || o['PF A/C NO.'] || '').trim(),
    pranNo: String(o.pranNo || o['PRAN NO.'] || '').trim(),
    mobile: String(o.mobile || o['MOBILE'] || '').trim(),
    bankName: String(o.bankName || o['BANK NAME'] || '').trim(),
    branchName: String(o.branchName || o['BRANCH NAME'] || '').trim(),
    bankAccountNo: String(o.bankAccountNo || o['BANK ACCOUNT NO'] || '').trim(),
    bankIfsc: String(o.bankIfsc || o['BANK IFSC'] || '').trim(),
    basicPay: basicPay, da: da, daArrears: daArrears, seventhPayDiff: 0,
    hra: hra, ta: ta, npsEmprAllow: npsEmprAllow, taArrears: taArrears,
    hraArrears: hraArrears, otherEarnings: 0,
    computedGross: computedGross,
    provFund: provFund, npsEmprDed: npsEmprDed, npsEmpContri: npsEmpContri,
    incomeTax: incomeTax, profTax: profTax, society1: society1, society2: society2, society3: society3,
    lic: lic, revStamp: revStamp, otherDeductions: 0,
    computedTotalDeductions: computedTotalDeductions,
    computedNet: computedNet
  };
}

function salGetSelectedEmp() {
  for (var i = 0; i < salState.employees.length; i++) {
    if (salState.employees[i].shalarthId === salState.selectedSid) return salState.employees[i];
  }
  return null;
}

function salFilteredEmployees() {
  var q = String(salState.searchQuery || '').trim().toLowerCase();
  if (!q) return salState.employees.slice();
  return salState.employees.filter(function(e) {
    return (e.name || '').toLowerCase().indexOf(q) !== -1 ||
      (e.shalarthId || '').toLowerCase().indexOf(q) !== -1 ||
      (e.designation || '').toLowerCase().indexOf(q) !== -1 ||
      (e.mobile || '').indexOf(q) !== -1;
  });
}

function salRenderEmpMeta() {
  var box = document.getElementById('sal_empMetaCard');
  if (!box) return;
  var emp = salGetSelectedEmp();
  if (!emp) { box.style.display = 'none'; box.innerHTML = ''; return; }
  box.style.display = '';
  var m10 = salClean10(emp.mobile);
  var contactHtml = m10
    ? '<div class="profile-contact-row" style="margin-top:8px">' +
      '<a class="pc-btn pc-call" href="tel:+91' + pmEsc(m10) + '">📞 कॉल (' + pmEsc(m10) + ')</a>' +
      '<a class="pc-btn pc-wa" href="https://wa.me/91' + pmEsc(m10) + '" target="_blank" rel="noopener">💬 WhatsApp</a></div>'
    : '';
  box.innerHTML =
    '<div class="sal-emp-top">' +
      '<div>' +
        '<div class="sal-emp-name">' + pmEsc(emp.name || '—') + '</div>' +
        '<div class="sal-emp-sub">' + pmEsc(emp.designation || '—') + ' &nbsp;|&nbsp; Shalarth ID: <b>' + pmEsc(emp.shalarthId) + '</b></div>' +
      '</div>' +
    '</div>' +
    '<div class="sal-emp-tags">' +
      'Pay Matrix: <b>' + pmEsc(emp.payMatrix || '—') + '</b> &nbsp;|&nbsp; ' +
      'PAN: <b>' + pmEsc(emp.panNo || '—') + '</b> &nbsp;|&nbsp; ' +
      'PF/DCPS: <b>' + pmEsc(emp.pfAcNo || '—') + '</b> &nbsp;|&nbsp; ' +
      'PRAN: <b>' + pmEsc(emp.pranNo || '—') + '</b>' +
      (emp.bankAccountNo ? ' &nbsp;|&nbsp; Bank: <b>' + pmEsc((emp.bankName ? emp.bankName + ' • ' : '') + 'A/c ' + emp.bankAccountNo) + '</b>' : '') +
    '</div>' +
    contactHtml;
}

function salRenderSelfBox() {
  var selfCard = document.getElementById('sal_selfCard');
  var selfBody = document.getElementById('sal_selfBody');
  var adminCard = document.getElementById('sal_adminPickerCard');
  if (salState.selfService) {
    if (adminCard) adminCard.style.display = 'none';
    if (selfCard) selfCard.style.display = '';
    if (selfBody) {
      var emp = salGetSelectedEmp();
      if (emp) {
        selfBody.innerHTML =
          '<span class="sal-self-badge">🔒 फक्त तुमची स्वतःची माहिती</span>' +
          '<div class="sal-emp-name">' + pmEsc(emp.name || '—') + '</div>' +
          '<div class="sal-emp-sub">' + pmEsc(emp.designation || '—') + ' &nbsp;|&nbsp; Shalarth ID: <b>' + pmEsc(emp.shalarthId) + '</b></div>' +
          '<div class="sal-emp-tags">Pay Matrix: <b>' + pmEsc(emp.payMatrix || '—') + '</b> &nbsp;|&nbsp; PAN: <b>' + pmEsc(emp.panNo || '—') + '</b> &nbsp;|&nbsp; PF/DCPS: <b>' + pmEsc(emp.pfAcNo || '—') + '</b>' +
          (emp.mobile ? ' &nbsp;|&nbsp; मोबाईल: <b>' + pmEsc(emp.mobile) + '</b>' : '') + '</div>';
      } else {
        var myUser = currentUser ? currentUser.username : '';
        selfBody.innerHTML =
          '<div class="pm-note" style="margin-top:0">⚠️ तुमच्या Login खात्याशी (<b>' + pmEsc(myUser) + '</b>) जुळणारा कर्मचारी शालार्थ पगार शीटमध्ये सापडला नाही. कृपया तुमच्या शालार्थ नोंदीतील १० अंकी मोबाईल क्रमांक तपासून मुख्याध्यापकांशी / Super Master शी संपर्क साधा.</div>';
      }
    }
  } else {
    if (selfCard) selfCard.style.display = 'none';
    if (adminCard) adminCard.style.display = '';
  }
}

function salRenderEmployees() {
  salRenderSelfBox();
  if (salState.selfService) return;
  var filtered = salFilteredEmployees();
  var cntLbl = document.getElementById('sal_empCountLbl');
  if (cntLbl) cntLbl.textContent = '(' + filtered.length + '/' + salState.employees.length + ')';

  var sel = document.getElementById('sal_empSelect');
  if (sel) {
    if (!filtered.length) {
      sel.innerHTML = '<option value="">— जुळणारा कर्मचारी सापडला नाही —</option>';
    } else {
      sel.innerHTML = filtered.map(function(e) {
        var lbl = (e.name || e.shalarthId) + (e.designation ? ' — ' + e.designation : '') + ' (' + e.shalarthId + ')';
        var selected = e.shalarthId === salState.selectedSid ? ' selected' : '';
        return '<option value="' + pmEsc(e.shalarthId) + '"' + selected + '>' + pmEsc(lbl) + '</option>';
      }).join('');
      if (salState.selectedSid) sel.value = salState.selectedSid;
    }
  }

  var chips = document.getElementById('sal_quickChips');
  if (chips) {
    var topList = filtered.slice(0, 12);
    chips.innerHTML = topList.map(function(e) {
      var act = e.shalarthId === salState.selectedSid ? ' active' : '';
      return '<button type="button" class="sal-chip' + act + '" onclick="salSelectEmp(' + pmEsc(JSON.stringify(e.shalarthId)) + ')">' + pmEsc(e.name || e.shalarthId) + '</button>';
    }).join('');
  }
  salRenderEmpMeta();
}

function salRenderMonthAndFySelects() {
  var msel = document.getElementById('sal_monthSelect');
  if (msel) {
    if (!salState.months.length) {
      msel.innerHTML = '<option value="">— महिन्याची शीट नाही —</option>';
    } else {
      msel.innerHTML = salState.months.map(function(m) {
        var lbl = (m.label || salMonthLabel(m.tabName)) + (m.tabName && m.label !== m.tabName ? ' (' + m.tabName + ')' : '');
        return '<option value="' + pmEsc(m.tabName) + '">' + pmEsc(lbl) + '</option>';
      }).join('');
      if (salState.selectedMonthTab) msel.value = salState.selectedMonthTab;
    }
  }
  var fyOptsHtml = !salState.fys.length
    ? '<option value="">— F.Y. उपलब्ध नाही —</option>'
    : salState.fys.map(function(fy) {
        return '<option value="' + pmEsc(fy) + '">F.Y. ' + pmEsc(fy) + ' (March to February)</option>';
      }).join('');
  ['sal_fySelect', 'sal_f16_fySelect'].forEach(function(id) {
    var fsel = document.getElementById(id);
    if (fsel) {
      fsel.innerHTML = fyOptsHtml;
      if (salState.selectedFy) fsel.value = salState.selectedFy;
    }
  });
}

function salOnSearchInput(q) {
  salState.searchQuery = q || '';
  salRenderEmployees();
}

function salSelectEmp(sid) {
  if (!sid) return;
  salState.selectedSid = sid;
  salState.slip = null;
  salState.annual = null;
  salState.form16.seededKey = '';
  salState.form16Archive.loadedSid = '';
  salState.form16Archive.panNo = '';
  salState.form16Archive.files = [];
  salState.form16Archive.error = '';
  var sc = document.getElementById('sal_slipCard');
  var ac = document.getElementById('sal_annualCard');
  var fc = document.getElementById('sal_f16_card');
  if (sc) sc.style.display = 'none';
  if (ac) ac.style.display = 'none';
  if (fc) fc.style.display = 'none';
  salRenderEmployees();
  salRenderForm16Archive();
  if ((salState.mode === 'annual' || salState.mode === 'form16') && salState.selectedFy) salLoadAnnual();
  else if (salState.mode === 'monthly' && salState.selectedMonthTab) salLoadSlip();
  if (salState.mode === 'form16') salLoadForm16Archive(true);
}

function salSelectMonth(tab) {
  salState.selectedMonthTab = tab || '';
  if (salState.selectedSid && salState.selectedMonthTab) salLoadSlip();
}

function salSelectFy(fy) {
  salState.selectedFy = fy || '';
  salState.form16.seededKey = '';
  var f1 = document.getElementById('sal_fySelect');
  var f2 = document.getElementById('sal_f16_fySelect');
  if (f1 && f1.value !== salState.selectedFy) f1.value = salState.selectedFy;
  if (f2 && f2.value !== salState.selectedFy) f2.value = salState.selectedFy;
  if (salState.selectedSid && salState.selectedFy) salLoadAnnual();
}

function salInit(force) {
  if (!salState.issueDateIso) salUpdateIssueDate(salTodayIso());
  if (!force && salState.loaded && !salState.loading) return;
  if (salState.loading) return;
  if (!currentUser) return;
  if (currentUser.offline) {
    salSetStatus('📴 ऑफलाइन सत्रात पगार दाखला सर्व्हरवरून लोड करता येत नाही. कृपया नेट सुरू करून पुन्हा लॉगिन करा.', 'err');
    return;
  }
  salState.loading = true;
  salState.selfService = salIsSelfServiceRole();
  var gasHint = document.getElementById('sal_gasHint');
  if (gasHint) gasHint.style.display = 'none';
  salSetStatus('⏳ शालार्थ पगार माहिती सर्व्हरवरून लोड होत आहे...', 'load');

  jsonpRequest({
    action: 'getSalaryMeta',
    requesterUser: currentUser.username,
    requesterRole: currentUser.role
  }, function(r) {
    salState.loading = false;
    if (!r || r.status !== 'ok') {
      var msg = (r && r.message) ? String(r.message) : 'शालार्थ माहिती लोड झाली नाही.';
      salSetStatus('❌ ' + msg, 'err');
      if (gasHint && /unknown|invalid action|not found/i.test(msg)) gasHint.style.display = '';
      return;
    }

    salState.loaded = true;
    salState.selfService = !!r.selfService || salIsSelfServiceRole();
    var emps = Array.isArray(r.employees) ? r.employees.slice() : [];
    // Client-side defense-in-depth self-service filtering
    if (salState.selfService) {
      var my10 = salClean10(currentUser.username);
      if (emps.length > 1 && my10) {
        var mine = emps.filter(function(e) { return salClean10(e.mobile) === my10; });
        if (mine.length) emps = mine;
      }
    }
    emps.sort(function(a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
    salState.employees = emps;
    salState.months = Array.isArray(r.months) ? r.months.slice() : [];
    salState.fys = salExtractFys(salState.months);

    if (!salState.selectedSid || !emps.some(function(e) { return e.shalarthId === salState.selectedSid; })) {
      salState.selectedSid = emps.length ? emps[0].shalarthId : '';
    }
    if (!salState.selectedMonthTab || !salState.months.some(function(m) { return m.tabName === salState.selectedMonthTab; })) {
      salState.selectedMonthTab = salState.months.length ? salState.months[salState.months.length - 1].tabName : '';
    }
    if (!salState.selectedFy || salState.fys.indexOf(salState.selectedFy) === -1) {
      salState.selectedFy = salState.fys.length ? salState.fys[0] : '';
    }

    var sub = document.getElementById('sal_metaSubtitle');
    if (sub) {
      sub.textContent = salState.selfService
        ? ('S.G.S. High School, Pachora • स्वतःचा पगार दाखला (' + (emps.length ? emps[0].shalarthId : 'जुळणी प्रलंबित') + ')')
        : ('S.G.S. High School, Pachora • ' + emps.length + ' कर्मचारी, ' + salState.months.length + ' महिने');
    }

    salRenderEmployees();
    salRenderMonthAndFySelects();

    if (!emps.length && salState.selfService) {
      salSetStatus('⚠️ तुमच्या मोबाईल क्रमांकाशी जुळणारा शालार्थ कर्मचारी आढळला नाही.', 'err');
      return;
    }
    salSetStatus('✅ शालार्थ पगार माहिती तयार आहे.', 'ok');
    setTimeout(function() { if (salState.loaded) salSetStatus('', ''); }, 2500);

    if (salState.selectedSid) {
      if ((salState.mode === 'annual' || salState.mode === 'form16') && salState.selectedFy) salLoadAnnual();
      else if (salState.mode === 'monthly' && salState.selectedMonthTab) salLoadSlip();
      if (salState.mode === 'form16') salLoadForm16Archive(!!force);
    }
  });
}

function salLoadSlip() {
  if (!salState.selectedSid) { salSetStatus('⚠️ कृपया कर्मचारी निवडा.', 'err'); return; }
  if (!salState.selectedMonthTab) { salSetStatus('⚠️ कृपया पगार महिना निवडा.', 'err'); return; }
  var btn = document.getElementById('sal_loadSlipBtn');
  if (btn) btn.disabled = true;
  salSetStatus('⏳ ' + salMonthLabel(salState.selectedMonthTab) + ' चा पगार तपशील लोड होत आहे...', 'load');

  jsonpRequest({
    action: 'getSalaryRecord',
    shalarthId: salState.selectedSid,
    monthTab: salState.selectedMonthTab,
    requesterUser: currentUser ? currentUser.username : '',
    requesterRole: currentUser ? currentUser.role : ''
  }, function(r) {
    if (btn) btn.disabled = false;
    if (!r || r.status !== 'ok' || !r.slip) {
      salSetStatus('❌ ' + ((r && r.message) || 'पगार नोंद सापडली नाही.'), 'err');
      var sc = document.getElementById('sal_slipCard');
      if (sc) sc.style.display = 'none';
      return;
    }
    salState.slip = salNormalizeSlip(r.slip);
    salRenderSlipPreview();
    salSetStatus('', '');
  });
}

function salRenderSlipPreview() {
  var slip = salState.slip;
  var card = document.getElementById('sal_slipCard');
  var body = document.getElementById('sal_slipBody');
  var title = document.getElementById('sal_slipTitle');
  if (!slip || !card || !body) return;
  card.style.display = '';
  if (title) title.textContent = '💼 पगार तपशील — ' + (slip.monthLabel || slip.monthTab) + ' (' + slip.employeeName + ')';

  var earnRows = [
    ['BASIC PAY', slip.basicPay],
    ['D.A', slip.da],
    ['HRA', slip.hra],
    ['T.A', slip.ta],
    ['T.A ARREARS', slip.taArrears],
    ['DA ARREARS', slip.daArrears],
    ['HRA ARREARS', slip.hraArrears],
    ['NPS EMPR ALLOW', slip.npsEmprAllow]
  ];
  var dedRows = [
    ['GPF', slip.provFund],
    ['PT', slip.profTax],
    ['REVENUE STAMP', slip.revStamp],
    ['NPS EMPR CONTRI', slip.npsEmprDed],
    ['NPS EMP CONTRI', slip.npsEmpContri],
    ['SOCIETY -I', slip.society1],
    ['NGR(LIC)', slip.lic],
    ['SOCIETY -II', slip.society2],
    ['SOCIETY -III', slip.society3],
    ['INCOME TAX', slip.incomeTax]
  ];

  function buildRowsHtml(rows, totLbl, totVal) {
    return rows.map(function(pair) {
      var cls = pair[1] === 0 ? ' class="muted"' : '';
      return '<tr' + cls + '><td>' + pmEsc(pair[0]) + '</td><td class="num">' + pmEsc(salComma(pair[1])) + '</td></tr>';
    }).join('') + '<tr class="tot"><td>' + pmEsc(totLbl) + '</td><td class="num">' + pmEsc(salRs(totVal)) + '</td></tr>';
  }

  var netWords = salAmountToWords(slip.computedNet);
  var bankStr = [slip.bankName, slip.branchName, slip.bankAccountNo ? ('A/c: ' + slip.bankAccountNo) : ''].filter(Boolean).join(' • ');

  body.innerHTML =
    '<div class="sal-net-box">' +
      '<div class="sal-net-top">' +
        '<span class="sal-net-lbl">EMPLOYEE NET SALARY (निव्वळ पगार)</span>' +
        '<span class="sal-net-val">' + pmEsc(salRs(slip.computedNet)) + '</span>' +
      '</div>' +
      '<div class="sal-net-words">In Words: <b>Rupees ' + pmEsc(netWords) + ' Only</b></div>' +
      (bankStr ? '<div class="sal-net-bank">🏦 ' + pmEsc(bankStr) + '</div>' : '') +
    '</div>' +
    '<div class="sal-grid2">' +
      '<div class="sal-box"><div class="sal-box-title earn">EARNINGS (मिळकत)</div><table class="sal-tbl"><tbody>' +
        buildRowsHtml(earnRows, 'TOTAL PAY', slip.computedGross) +
      '</tbody></table></div>' +
      '<div class="sal-box"><div class="sal-box-title ded">DEDUCTIONS (कपात)</div><table class="sal-tbl"><tbody>' +
        buildRowsHtml(dedRows, 'Total Deductions', slip.computedTotalDeductions) +
      '</tbody></table></div>' +
    '</div>';
}

function salLoadAnnual() {
  if (!salState.selectedSid) { salSetStatus('⚠️ कृपया कर्मचारी निवडा.', 'err'); return; }
  if (!salState.selectedFy) { salSetStatus('⚠️ कृपया आर्थिक वर्ष निवडा.', 'err'); return; }
  var btn = document.getElementById('sal_loadAnnualBtn');
  if (btn) btn.disabled = true;
  salSetStatus('⏳ F.Y. ' + salState.selectedFy + ' (मार्च ते फेब्रुवारी) वार्षिक विवरणपत्र लोड होत आहे...', 'load');

  jsonpRequest({
    action: 'getAnnualSalary',
    shalarthId: salState.selectedSid,
    fy: salState.selectedFy,
    requesterUser: currentUser ? currentUser.username : '',
    requesterRole: currentUser ? currentUser.role : ''
  }, function(r) {
    if (btn) btn.disabled = false;
    if (!r || r.status !== 'ok') {
      salSetStatus('❌ ' + ((r && r.message) || 'वार्षिक विवरणपत्र लोड झाले नाही.'), 'err');
      var ac = document.getElementById('sal_annualCard');
      if (ac) ac.style.display = 'none';
      return;
    }
    var slips = (Array.isArray(r.months) ? r.months : []).map(salNormalizeSlip);
    slips.sort(function(a, b) {
      var pa = salParseMonthTab(a.monthTab), pb = salParseMonthTab(b.monthTab);
      return (pa ? pa.sortKey : 0) - (pb ? pb.sortKey : 0);
    });
    salState.annual = {
      fy: r.fy || salState.selectedFy,
      employee: r.employee || salGetSelectedEmp() || {},
      slips: slips
    };
    salRenderAnnualPreview();
    salSeedForm16Defaults();
    salRenderForm16();
    salSetStatus('', '');
  });
}

function salComputeAnnualTotals(slips) {
  var t = {
    basic: 0, da: 0, hra: 0, ta: 0, taArr: 0, daArr: 0, hraArr: 0, arr: 0, npsEa: 0, gross: 0,
    pf: 0, pt: 0, revStamp: 0, npsEmprDed: 0, npsEmp: 0, npsCnt: 0,
    soc1: 0, lic: 0, soc2: 0, soc3: 0, socAll: 0, licRev: 0, it: 0, ded: 0, net: 0
  };
  (slips || []).forEach(function(m) {
    var arr = m.taArrears + m.daArrears + m.hraArrears;
    var npsCnt = m.npsEmprDed + m.npsEmpContri;
    var socAll = m.society1 + m.society2 + m.society3;
    var licRev = m.lic + m.revStamp;
    t.basic += m.basicPay; t.da += m.da; t.hra += m.hra; t.ta += m.ta;
    t.taArr += m.taArrears; t.daArr += m.daArrears; t.hraArr += m.hraArrears; t.arr += arr;
    t.npsEa += m.npsEmprAllow; t.gross += m.computedGross;
    t.pf += m.provFund; t.pt += m.profTax; t.revStamp += m.revStamp;
    t.npsEmprDed += m.npsEmprDed; t.npsEmp += m.npsEmpContri; t.npsCnt += npsCnt;
    t.soc1 += m.society1; t.lic += m.lic; t.soc2 += m.society2; t.soc3 += m.society3;
    t.socAll += socAll; t.licRev += licRev; t.it += m.incomeTax;
    t.ded += m.computedTotalDeductions;
    t.net += m.computedNet;
  });
  return t;
}

function salOpenMonthFromAnnual(tabName) {
  if (!tabName) return;
  salState.selectedMonthTab = tabName;
  var msel = document.getElementById('sal_monthSelect');
  if (msel) msel.value = tabName;
  salSetMode('monthly');
  salLoadSlip();
}

function salRenderAnnualPreview() {
  var ann = salState.annual;
  var card = document.getElementById('sal_annualCard');
  var body = document.getElementById('sal_annualBody');
  var title = document.getElementById('sal_annualTitle');
  if (!ann || !card || !body) return;
  card.style.display = '';
  var slips = ann.slips || [];
  if (title) title.textContent = '📈 वार्षिक पगार सारांश — F.Y. ' + ann.fy + ' (' + slips.length + ' महिने)';

  if (!slips.length) {
    body.innerHTML = '<div class="pm-note">या आर्थिक वर्षात (मार्च ते फेब्रुवारी) संबंधित कर्मचाऱ्याच्या पगाराच्या नोंदी उपलब्ध नाहीत.</div>';
    return;
  }

  var t = salComputeAnnualTotals(slips);
  var rowsHtml = slips.map(function(m) {
    var tabArg = pmEsc(JSON.stringify(m.monthTab));
    return '<tr title="या महिन्याचा पगार दाखला पाहण्यासाठी क्लिक करा" onclick="salOpenMonthFromAnnual(' + tabArg + ')">' +
      '<td>' + pmEsc(m.monthLabel || salMonthLabel(m.monthTab)) + '</td>' +
      '<td>' + salComma(m.basicPay) + '</td>' +
      '<td>' + salComma(m.da) + '</td>' +
      '<td>' + salComma(m.hra) + '</td>' +
      '<td>' + salComma(m.ta) + '</td>' +
      '<td>' + salComma(m.taArrears) + '</td>' +
      '<td>' + salComma(m.daArrears) + '</td>' +
      '<td>' + salComma(m.hraArrears) + '</td>' +
      '<td>' + salComma(m.npsEmprAllow) + '</td>' +
      '<td><b>' + salComma(m.computedGross) + '</b></td>' +
      '<td>' + salComma(m.provFund) + '</td>' +
      '<td>' + salComma(m.profTax) + '</td>' +
      '<td>' + salComma(m.revStamp) + '</td>' +
      '<td>' + salComma(m.npsEmprDed) + '</td>' +
      '<td>' + salComma(m.npsEmpContri) + '</td>' +
      '<td>' + salComma(m.society1) + '</td>' +
      '<td>' + salComma(m.lic) + '</td>' +
      '<td>' + salComma(m.society2) + '</td>' +
      '<td>' + salComma(m.society3) + '</td>' +
      '<td>' + salComma(m.incomeTax) + '</td>' +
      '<td><b>' + salComma(m.computedTotalDeductions) + '</b></td>' +
      '<td><b>' + salComma(m.computedNet) + '</b></td>' +
    '</tr>';
  }).join('');

  var totRow = '<tr class="sal-tot-row">' +
    '<td>TOTAL (' + slips.length + ')</td>' +
    '<td>' + salComma(t.basic) + '</td>' +
    '<td>' + salComma(t.da) + '</td>' +
    '<td>' + salComma(t.hra) + '</td>' +
    '<td>' + salComma(t.ta) + '</td>' +
    '<td>' + salComma(t.taArr) + '</td>' +
    '<td>' + salComma(t.daArr) + '</td>' +
    '<td>' + salComma(t.hraArr) + '</td>' +
    '<td>' + salComma(t.npsEa) + '</td>' +
    '<td>' + salComma(t.gross) + '</td>' +
    '<td>' + salComma(t.pf) + '</td>' +
    '<td>' + salComma(t.pt) + '</td>' +
    '<td>' + salComma(t.revStamp) + '</td>' +
    '<td>' + salComma(t.npsEmprDed) + '</td>' +
    '<td>' + salComma(t.npsEmp) + '</td>' +
    '<td>' + salComma(t.soc1) + '</td>' +
    '<td>' + salComma(t.lic) + '</td>' +
    '<td>' + salComma(t.soc2) + '</td>' +
    '<td>' + salComma(t.soc3) + '</td>' +
    '<td>' + salComma(t.it) + '</td>' +
    '<td>' + salComma(t.ded) + '</td>' +
    '<td>' + salComma(t.net) + '</td>' +
  '</tr>';

  body.innerHTML =
    '<div class="sal-kpi-grid">' +
      '<div class="sal-kpi earn"><span>TOTAL PAY (एकूण पगार)</span><b>' + pmEsc(salRs(t.gross)) + '</b></div>' +
      '<div class="sal-kpi ded"><span>Total Deductions (कपात)</span><b>' + pmEsc(salRs(t.ded)) + '</b></div>' +
      '<div class="sal-kpi"><span>EMPLOYEE NET SALARY</span><b>' + pmEsc(salRs(t.net)) + '</b></div>' +
      '<div class="sal-kpi"><span>INCOME TAX / PT</span><b>' + pmEsc(salRs(t.it) + ' / ' + salRs(t.pt)) + '</b></div>' +
    '</div>' +
    '<div style="font-size:11.5px;color:rgba(240,232,216,.78);margin-bottom:6px">💡 महिन्याच्या ओळीवर क्लिक केल्यास त्या महिन्याचे मासिक सर्टिफिकेट लगेच उघडेल.</div>' +
    '<div class="sal-ann-wrap"><table class="sal-ann-tbl">' +
      '<thead><tr><th>Month</th><th>BASIC PAY</th><th>D.A</th><th>HRA</th><th>T.A</th><th>T.A Arr</th><th>DA Arr</th><th>HRA Arr</th><th>NPS Allow</th><th>TOTAL PAY</th><th>GPF</th><th>PT</th><th>Rev.St</th><th>NPS Empr</th><th>NPS Emp</th><th>SOCIETY -I</th><th>NGR(LIC)</th><th>SOCIETY -II</th><th>SOCIETY -III</th><th>INCOME TAX</th><th>Tot Ded</th><th>NET SALARY</th></tr></thead>' +
      '<tbody>' + rowsHtml + totRow + '</tbody>' +
    '</table></div>';
}

function salBuildBannerHtml() {
  return '<div class="sal-banner">' +
    '<div class="sal-b-left">' +
      '<div class="sal-b-seal">सत्यमेव<br>जयते</div>' +
      '<div class="sal-b-gov">महाराष्ट्र शासन</div>' +
    '</div>' +
    '<div class="sal-b-center">' +
      '<div class="sal-b-dept">शालेय शिक्षण व क्रीडा विभाग</div>' +
      '<div class="sal-b-title">शालार्थ</div>' +
      '<div class="sal-b-sub">शालेय शिक्षक शिक्षकेतर कर्मचारी वेतन व्यवस्थापन प्रणाली</div>' +
    '</div>' +
  '</div>';
}

function salOpenMonthlyCert(autoPdf) {
  var slip = salState.slip;
  if (!slip) { alert('⚠️ आधी पगार तपशील लोड करा (💼 पगार पहा).'); return; }
  var dateStr = salFmtDisplayDate(salState.issueDateIso);
  var earnRows = [
    ['BASIC PAY', slip.basicPay],
    ['D.A', slip.da],
    ['HRA', slip.hra],
    ['T.A', slip.ta],
    ['T.A ARREARS', slip.taArrears],
    ['DA ARREARS', slip.daArrears],
    ['HRA ARREARS', slip.hraArrears],
    ['NPS EMPR ALLOW', slip.npsEmprAllow]
  ];
  var dedRows = [
    ['GPF', slip.provFund],
    ['PT', slip.profTax],
    ['REVENUE STAMP', slip.revStamp],
    ['NPS EMPR CONTRI', slip.npsEmprDed],
    ['NPS EMP CONTRI', slip.npsEmpContri],
    ['SOCIETY -I', slip.society1],
    ['NGR(LIC)', slip.lic],
    ['SOCIETY -II', slip.society2],
    ['SOCIETY -III', slip.society3],
    ['INCOME TAX', slip.incomeTax]
  ];
  var metaRows = [
    ['This to certify that', slip.employeeName || '—', true],
    ['He is Permanent employee of', slip.schoolName || 'S.G.S. HIGH SCH., PACHORA', false],
    ['He/ She is working as', slip.designation || '—', false],
    ['His / Her Shalarth ID is', slip.shalarthId || '—', true],
    ['PAN No.', slip.panNo || '—', false],
    ['Adhar No.', slip.adharNo || '—', false],
    ['PF A/c No.', slip.pfAcNo || '—', false],
    ['PRAN No.', slip.pranNo || '—', false],
    ['PAY MATRIX', slip.payMatrix || '—', false],
    ['His / Her salary for the month of', slip.monthLabel || salMonthLabel(slip.monthTab), true]
  ];

  var metaHtml = metaRows.map(function(r) {
    return '<tr><td class="k">' + pmEsc(r[0]) + '</td><td class="sep">:</td><td class="v' + (r[2] ? ' hi' : '') + '">' + pmEsc(r[1]) + '</td></tr>';
  }).join('');

  var rowMax = Math.max(earnRows.length, dedRows.length);
  while (earnRows.length < rowMax) earnRows.push(['', null]);
  while (dedRows.length < rowMax) dedRows.push(['', null]);

  var earnBody = earnRows.map(function(r) {
    return '<tr><td>' + pmEsc(r[0]) + '</td><td class="amt">' + (r[1] === null ? '' : pmEsc(salComma(r[1]))) + '</td></tr>';
  }).join('') + '<tr class="tot"><td>TOTAL PAY</td><td class="amt">' + pmEsc(salComma(slip.computedGross)) + '</td></tr>';

  var dedBody = dedRows.map(function(r) {
    return '<tr><td>' + pmEsc(r[0]) + '</td><td class="amt">' + (r[1] === null ? '' : pmEsc(salComma(r[1]))) + '</td></tr>';
  }).join('') + '<tr class="tot"><td>Total Deductions</td><td class="amt">' + pmEsc(salComma(slip.computedTotalDeductions)) + '</td></tr>';

  var netWords = salAmountToWords(slip.computedNet);
  var bankLine = [slip.bankName, slip.branchName, slip.bankAccountNo ? ('A/c No.: ' + slip.bankAccountNo) : ''].filter(Boolean).join('  |  ');

  var html = '<div class="cert-page a4"><div class="sal-doc-frame">' +
    salBuildBannerHtml() +
    '<div class="sal-cert-heading">Salary Certificate</div>' +
    '<div class="sal-cert-date">Date : ' + pmEsc(dateStr) + '</div>' +
    '<table class="sal-meta-tbl"><tbody>' + metaHtml + '</tbody></table>' +
    '<div class="sal-ed-wrap">' +
      '<table class="sal-ed-tbl"><thead><tr><th colspan="2">EARNINGS</th></tr></thead><tbody>' + earnBody + '</tbody></table>' +
      '<table class="sal-ed-tbl"><thead><tr><th colspan="2">DEDUCTIONS</th></tr></thead><tbody>' + dedBody + '</tbody></table>' +
    '</div>' +
    '<div class="sal-net-cert-box">' +
      '<div><b>EMPLOYEE NET SALARY &nbsp;:&nbsp; ₹ ' + pmEsc(salComma(slip.computedNet)) + '</b></div>' +
      '<div><b>In Word &nbsp;:&nbsp; Rupees ' + pmEsc(netWords) + ' Only</b></div>' +
    '</div>' +
    '<div class="sal-bank-note">Net salary to be credited to the individual Bank Account of employee' +
      (bankLine ? '<div style="font-size:8.6pt;color:#444;margin-top:1mm">' + pmEsc(bankLine) + '</div>' : '') +
    '</div>' +
    '<div class="sal-cert-foot">' +
      '<div>Place : Pachora<br>UDISE : ' + pmEsc(slip.udiseCode || '27031201718') + '</div>' +
      '<div class="sal-cert-sig">Head Master<br>' + pmEsc(slip.schoolName || 'S.G.S. High School, Pachora') + '</div>' +
    '</div>' +
  '</div></div>';

  openCert('💼 Salary Certificate — ' + (slip.monthLabel || slip.monthTab), html, 'a4', 'SAL');
  if (autoPdf) {
    var safeId = (slip.shalarthId || 'emp').replace(/[^A-Za-z0-9_-]/g, '_');
    var safeMonth = (slip.monthTab || 'month').replace(/[^A-Za-z0-9_-]/g, '_');
    setTimeout(function() { exportCertAsPDF('Salary_Cert_' + safeId + '_' + safeMonth + '.pdf'); }, 220);
  }
}

function salOpenAnnualCert(autoPdf) {
  var ann = salState.annual;
  if (!ann || !ann.slips || !ann.slips.length) { alert('⚠️ आधी वार्षिक विवरणपत्र लोड करा (📈 विवरणपत्र पहा).'); return; }
  var slips = ann.slips;
  var hdr = slips[slips.length - 1];
  var emp = ann.employee || salGetSelectedEmp() || {};
  var empName = emp.name || hdr.employeeName || '—';
  var sid = emp.shalarthId || hdr.shalarthId || '—';
  var desig = emp.designation || hdr.designation || '—';
  var pan = emp.panNo || hdr.panNo || '—';
  var pfNo = emp.pfAcNo || hdr.pfAcNo || '—';
  var pran = emp.pranNo || hdr.pranNo || '—';
  var bank = [emp.bankName || hdr.bankName, (emp.bankAccountNo || hdr.bankAccountNo) ? ('A/c: ' + (emp.bankAccountNo || hdr.bankAccountNo)) : ''].filter(Boolean).join(' | ') || '—';
  var dateStr = salFmtDisplayDate(salState.issueDateIso);
  var t = salComputeAnnualTotals(slips);
  var netWords = salAmountToWords(t.net);

  var rowsHtml = slips.map(function(m) {
    var arr = m.taArrears + m.daArrears + m.hraArrears;
    var npsCnt = m.npsEmprDed + m.npsEmpContri;
    var socAll = m.society1 + m.society2 + m.society3;
    var licRev = m.lic + m.revStamp;
    return '<tr>' +
      '<td>' + pmEsc(m.monthLabel || salMonthLabel(m.monthTab)) + '</td>' +
      '<td>' + salComma(m.basicPay) + '</td>' +
      '<td>' + salComma(m.da) + '</td>' +
      '<td>' + salComma(m.hra) + '</td>' +
      '<td>' + salComma(m.ta) + '</td>' +
      '<td>' + salComma(arr) + '</td>' +
      '<td>' + salComma(m.npsEmprAllow) + '</td>' +
      '<td><b>' + salComma(m.computedGross) + '</b></td>' +
      '<td>' + salComma(m.provFund) + '</td>' +
      '<td>' + salComma(m.profTax) + '</td>' +
      '<td>' + salComma(npsCnt) + '</td>' +
      '<td>' + salComma(socAll) + '</td>' +
      '<td>' + salComma(licRev) + '</td>' +
      '<td>' + salComma(m.incomeTax) + '</td>' +
      '<td><b>' + salComma(m.computedTotalDeductions) + '</b></td>' +
      '<td><b>' + salComma(m.computedNet) + '</b></td>' +
    '</tr>';
  }).join('');

  var totRow = '<tr class="tot">' +
    '<td>TOTAL (' + slips.length + ')</td>' +
    '<td>' + salComma(t.basic) + '</td>' +
    '<td>' + salComma(t.da) + '</td>' +
    '<td>' + salComma(t.hra) + '</td>' +
    '<td>' + salComma(t.ta) + '</td>' +
    '<td>' + salComma(t.arr) + '</td>' +
    '<td>' + salComma(t.npsEa) + '</td>' +
    '<td>' + salComma(t.gross) + '</td>' +
    '<td>' + salComma(t.pf) + '</td>' +
    '<td>' + salComma(t.pt) + '</td>' +
    '<td>' + salComma(t.npsCnt) + '</td>' +
    '<td>' + salComma(t.socAll) + '</td>' +
    '<td>' + salComma(t.licRev) + '</td>' +
    '<td>' + salComma(t.it) + '</td>' +
    '<td>' + salComma(t.ded) + '</td>' +
    '<td>' + salComma(t.net) + '</td>' +
  '</tr>';

  var html = '<div class="cert-page a4-land"><div class="sal-doc-frame">' +
    salBuildBannerHtml() +
    '<div class="sal-ann-doc-title">ANNUAL SALARY STATEMENT — F.Y. ' + pmEsc(ann.fy) + ' (March to February)</div>' +
    '<div class="sal-ann-info-bar">' +
      '<div style="display:flex;justify-content:space-between;gap:8px">' +
        '<span><b>Employee:</b> ' + pmEsc(empName) + ' &nbsp;|&nbsp; <b>Shalarth ID:</b> ' + pmEsc(sid) + ' &nbsp;|&nbsp; <b>Designation:</b> ' + pmEsc(desig) + '</span>' +
        '<span><b>Date:</b> ' + pmEsc(dateStr) + '</span>' +
      '</div>' +
      '<div>School: S.G.S. High School, Pachora &nbsp;|&nbsp; PAN: ' + pmEsc(pan) + ' &nbsp;|&nbsp; PF/DCPS: ' + pmEsc(pfNo) + ' &nbsp;|&nbsp; PRAN: ' + pmEsc(pran) + ' &nbsp;|&nbsp; Bank: ' + pmEsc(bank) + '</div>' +
    '</div>' +
    '<table class="sal-ann-print-tbl">' +
      '<thead><tr class="sal-th-dark"><th>Month</th><th>Basic</th><th>D.A</th><th>HRA</th><th>T.A</th><th>Arrears</th><th>NPS Alw</th><th>TOTAL PAY</th><th>GPF</th><th>PT</th><th>NPS Cnt</th><th>Soc I-III</th><th>LIC/St</th><th>Inc.Tax</th><th>Tot Ded</th><th>Net Sal</th></tr></thead>' +
      '<tbody>' + rowsHtml + totRow + '</tbody>' +
    '</table>' +
    '<div class="sal-cert-foot" style="margin-top:4mm">' +
      '<div class="sal-ann-foot-sum" style="margin-top:0;flex:1">' +
        '<div><b>TOTAL PAY:</b> ' + pmEsc(salRs(t.gross)) + ' &nbsp;|&nbsp; <b>Total Deductions:</b> ' + pmEsc(salRs(t.ded)) + ' &nbsp;|&nbsp; <b>Income Tax:</b> ' + pmEsc(salRs(t.it)) + ' &nbsp;|&nbsp; <b>PT:</b> ' + pmEsc(salRs(t.pt)) + ' &nbsp;|&nbsp; <b>GPF:</b> ' + pmEsc(salRs(t.pf)) + ' &nbsp;|&nbsp; <b>Society I-III:</b> ' + pmEsc(salRs(t.socAll)) + '</div>' +
        '<div><b>EMPLOYEE NET SALARY : ' + pmEsc(salRs(t.net)) + '</b> &nbsp;(Rupees ' + pmEsc(netWords) + ' Only)</div>' +
        '<div style="font-size:7.3pt;color:#444;margin-top:1mm">Note: Arrears = T.A + D.A + HRA Arrears; NPS Cnt = NPS Empr + Emp Contri; Soc I-III = CO-OP BANK + Society Loan + RD; LIC/St = NGR(LIC) + Rev.Stamp; Income Tax = NGR(Other Deduction).</div>' +
      '</div>' +
      '<div class="sal-cert-sig">Head Master<br>S.G.S. High School, Pachora</div>' +
    '</div>' +
  '</div></div>';

  openCert('📊 Annual Statement — F.Y. ' + ann.fy, html, 'a4-land', 'ANN');
  if (autoPdf) {
    var safeId = (sid || 'emp').replace(/[^A-Za-z0-9_-]/g, '_');
    var safeFy = (ann.fy || 'FY').replace(/[^A-Za-z0-9_-]/g, '_');
    setTimeout(function() { exportCertAsPDF('Annual_Salary_' + safeId + '_FY_' + safeFy + '.pdf'); }, 220);
  }
}

// =====================================================================
// ===== OPTION 1A — Form 16 (Part B) Income Tax Engine & Print/PDF =====
// =====================================================================
function salSeedForm16Defaults() {
  var ann = salState.annual;
  if (!ann || !ann.slips || !ann.slips.length) return;
  var key = salState.selectedSid + '|' + ann.fy;
  if (salState.form16.seededKey === key) return;
  salState.form16.seededKey = key;
  var t = salComputeAnnualTotals(ann.slips);
  var def80c = Math.min(150000, Math.round(t.pf + t.lic));
  var def80ccd1b = Math.min(50000, Math.round(t.npsEmp));
  salState.form16.sec80C = String(def80c);
  salState.form16.sec80CCD1B = String(def80ccd1b);
  var e80c = document.getElementById('sal_f16_80c');
  var eNps = document.getElementById('sal_f16_80ccd1b');
  if (e80c) e80c.value = def80c;
  if (eNps) eNps.value = def80ccd1b;
}

function salSetForm16Regime(reg) {
  salState.form16.regime = (reg === 'old') ? 'old' : 'new';
  var bN = document.getElementById('sal_f16_regNew');
  var bO = document.getElementById('sal_f16_regOld');
  if (bN) bN.classList.toggle('active', salState.form16.regime === 'new');
  if (bO) bO.classList.toggle('active', salState.form16.regime === 'old');
  salRenderForm16();
}

function salOnForm16Input() {
  var g = function(id) { var el = document.getElementById(id); return el ? el.value : ''; };
  salState.form16.sec80C = g('sal_f16_80c');
  salState.form16.sec80CCD1B = g('sal_f16_80ccd1b');
  salState.form16.sec80D = g('sal_f16_80d');
  salState.form16.sec24b = g('sal_f16_24b');
  salState.form16.hra = g('sal_f16_hra');
  salState.form16.other = g('sal_f16_other');
  salRenderForm16();
}

function salCalcNewRegimeSlabTax(inc) {
  if (inc <= 300000) return 0;
  var tax = 0;
  if (inc > 300000) tax += (Math.min(inc, 700000) - 300000) * 0.05;
  if (inc > 700000) tax += (Math.min(inc, 1000000) - 700000) * 0.10;
  if (inc > 1000000) tax += (Math.min(inc, 1200000) - 1000000) * 0.15;
  if (inc > 1200000) tax += (Math.min(inc, 1500000) - 1200000) * 0.20;
  if (inc > 1500000) tax += (inc - 1500000) * 0.30;
  return tax;
}

function salCalcOldRegimeSlabTax(inc) {
  if (inc <= 250000) return 0;
  var tax = 0;
  if (inc > 250000) tax += (Math.min(inc, 500000) - 250000) * 0.05;
  if (inc > 500000) tax += (Math.min(inc, 1000000) - 500000) * 0.20;
  if (inc > 1000000) tax += (inc - 1000000) * 0.30;
  return tax;
}

function salComputeForm16Tax(ann) {
  var t = salComputeAnnualTotals(ann.slips || []);
  var gross = Math.max(0, t.gross);
  var npsEmpr = Math.max(0, t.npsEa);
  var pt = Math.max(0, t.pt);
  var gpf = Math.max(0, t.pf);
  var npsEmp = Math.max(0, t.npsEmp);
  var lic = Math.max(0, t.lic || 0);
  var tdsPaid = Math.max(0, t.it);

  // New Regime
  var stdNew = 75000;
  var npsEmprDedNew = npsEmpr;
  var taxableNew = Math.round(Math.max(0, gross - stdNew - npsEmprDedNew) / 10) * 10;
  var slabNew = salCalcNewRegimeSlabTax(taxableNew);
  var rebateNew = taxableNew <= 700000 ? slabNew : 0;
  var afterRebateNew = Math.max(0, slabNew - rebateNew);
  var cessNew = Math.round(afterRebateNew * 0.04);
  var totalTaxNew = Math.round(afterRebateNew + cessNew);

  // Old Regime
  var f = salState.form16;
  var stdOld = 50000;
  var hraEx = Math.max(0, salNum(f.hra));
  var sec24b = Math.min(200000, Math.max(0, salNum(f.sec24b)));
  var raw80c = String(f.sec80C || '').trim() === '' ? (gpf + lic) : Math.max(0, salNum(f.sec80C));
  var sec80CCap = Math.min(150000, raw80c);
  var raw80ccd1b = String(f.sec80CCD1B || '').trim() === '' ? npsEmp : Math.max(0, salNum(f.sec80CCD1B));
  var sec80ccd1bCap = Math.min(50000, raw80ccd1b);
  var sec80D = Math.min(100000, Math.max(0, salNum(f.sec80D)));
  var otherDed = Math.max(0, salNum(f.other));
  var ch6A = sec80CCap + sec80ccd1bCap + sec80D + otherDed;

  var taxableOld = Math.round(Math.max(0, gross - hraEx - stdOld - pt - sec24b - ch6A) / 10) * 10;
  var slabOld = salCalcOldRegimeSlabTax(taxableOld);
  var rebateOld = taxableOld <= 500000 ? Math.min(12500, slabOld) : 0;
  var afterRebateOld = Math.max(0, slabOld - rebateOld);
  var cessOld = Math.round(afterRebateOld * 0.04);
  var totalTaxOld = Math.round(afterRebateOld + cessOld);

  var recommended = totalTaxNew <= totalTaxOld ? 'new' : 'old';
  var savings = Math.abs(totalTaxNew - totalTaxOld);
  var selectedTax = f.regime === 'new' ? totalTaxNew : totalTaxOld;
  var balance = Math.round(selectedTax - tdsPaid);

  return {
    gross: gross, npsEmpr: npsEmpr, pt: pt, gpf: gpf, npsEmp: npsEmp, lic: lic, tdsPaid: tdsPaid,
    stdNew: stdNew, npsEmprDedNew: npsEmprDedNew, taxableNew: taxableNew,
    slabNew: Math.round(slabNew), rebateNew: Math.round(rebateNew), cessNew: cessNew, totalTaxNew: totalTaxNew,
    stdOld: stdOld, hraEx: hraEx, sec24b: sec24b, sec80CCap: sec80CCap, sec80ccd1bCap: sec80ccd1bCap,
    sec80D: sec80D, otherDed: otherDed, ch6A: ch6A, taxableOld: taxableOld,
    slabOld: Math.round(slabOld), rebateOld: Math.round(rebateOld), cessOld: cessOld, totalTaxOld: totalTaxOld,
    recommended: recommended, savings: savings, selectedTax: selectedTax, balance: balance
  };
}

function salRenderForm16() {
  var ann = salState.annual;
  var card = document.getElementById('sal_f16_card');
  var body = document.getElementById('sal_f16_body');
  var title = document.getElementById('sal_f16_title');
  if (!card || !body) return;
  if (!ann || !ann.slips || !ann.slips.length) {
    card.style.display = 'none';
    return;
  }
  card.style.display = '';
  if (title) title.textContent = '🧾 Form 16 कर तुलना — F.Y. ' + ann.fy + ' (' + ann.slips.length + ' महिने)';

  var c = salComputeForm16Tax(ann);
  var balText = c.balance > 0 ? ('देय कर: ' + salRs(c.balance)) : (c.balance < 0 ? ('परतावा (Refund): ' + salRs(Math.abs(c.balance))) : 'निल (₹ 0)');
  var recLbl = c.recommended === 'new' ? '✨ New Tax Regime अधिक फायदेशीर' : '📜 Old Tax Regime अधिक फायदेशीर';

  function rowHtml(lbl, val, bold) {
    return '<tr' + (bold ? ' class="tot"' : '') + '><td>' + pmEsc(lbl) + '</td><td class="num">' + pmEsc(salRs(val)) + '</td></tr>';
  }

  body.innerHTML =
    '<div class="sal-kpi-grid">' +
      '<div class="sal-kpi earn"><span>एकूण वार्षिक पगार (Gross)</span><b>' + pmEsc(salRs(c.gross)) + '</b></div>' +
      '<div class="sal-kpi"><span>New Regime एकूण कर</span><b>' + pmEsc(salRs(c.totalTaxNew)) + '</b></div>' +
      '<div class="sal-kpi"><span>Old Regime एकूण कर</span><b>' + pmEsc(salRs(c.totalTaxOld)) + '</b></div>' +
      '<div class="sal-kpi ded"><span>TDS कपात / ' + (c.balance >= 0 ? 'देय शिल्लक' : 'परतावा') + '</span><b>' + pmEsc(salRs(c.tdsPaid) + ' / ' + salRs(Math.abs(c.balance))) + '</b></div>' +
    '</div>' +
    '<div class="f16-rec-banner">💡 शिफारस: ' + recLbl + (c.savings > 0 ? (' (अंदाजे बचत: ' + salRs(c.savings) + ')') : ' (दोन्हीमध्ये समान कर)') + ' &nbsp;|&nbsp; निवडलेल्या प्रणालीत ' + pmEsc(balText) + '</div>' +
    '<div class="f16-cmp-grid">' +
      '<div class="f16-card' + (c.recommended === 'new' ? ' rec' : '') + '">' +
        '<div class="f16-card-hdr"><span>✨ New Tax Regime (Sec 115BAC)</span>' + (c.recommended === 'new' ? '<span class="f16-tag">कमी कर</span>' : '') + '</div>' +
        '<table class="sal-tbl"><tbody>' +
          rowHtml('एकूण पगार (Gross)', c.gross) +
          rowHtml('(-) Standard Deduction', c.stdNew) +
          rowHtml('(-) Employer NPS 80CCD(2)', c.npsEmprDedNew) +
          rowHtml('करपात्र उत्पन्न (Taxable)', c.taxableNew, true) +
          rowHtml('Slab Income Tax', c.slabNew) +
          rowHtml('(-) Rebate u/s 87A (≤₹7L)', c.rebateNew) +
          rowHtml('(+) Health & Ed. Cess 4%', c.cessNew) +
          rowHtml('एकूण देय आयकर', c.totalTaxNew, true) +
        '</tbody></table>' +
      '</div>' +
      '<div class="f16-card' + (c.recommended === 'old' ? ' rec' : '') + '">' +
        '<div class="f16-card-hdr"><span>📜 Old Tax Regime (वजावटीसह)</span>' + (c.recommended === 'old' ? '<span class="f16-tag">कमी कर</span>' : '') + '</div>' +
        '<table class="sal-tbl"><tbody>' +
          rowHtml('एकूण पगार (Gross)', c.gross) +
          rowHtml('(-) HRA + Std Ded + PT', c.hraEx + c.stdOld + c.pt) +
          rowHtml('(-) गृहकर्ज व्याज 24(b)', c.sec24b) +
          rowHtml('(-) Ch.VI-A (80C+NPS+80D+इ.)', c.ch6A) +
          rowHtml('करपात्र उत्पन्न (Taxable)', c.taxableOld, true) +
          rowHtml('Slab Income Tax', c.slabOld) +
          rowHtml('(-) Rebate u/s 87A (≤₹5L)', c.rebateOld) +
          rowHtml('(+) Health & Ed. Cess 4%', c.cessOld) +
          rowHtml('एकूण देय आयकर', c.totalTaxOld, true) +
        '</tbody></table>' +
      '</div>' +
    '</div>';
}

function salOpenForm16Cert(autoPdf) {
  var ann = salState.annual;
  if (!ann || !ann.slips || !ann.slips.length) { alert('⚠️ आधी वार्षिक पगार आकडे लोड करा.'); return; }
  var emp = ann.employee || salGetSelectedEmp() || {};
  var hdr = ann.slips[ann.slips.length - 1];
  var empName = emp.name || hdr.employeeName || '—';
  var sid = emp.shalarthId || hdr.shalarthId || '—';
  var desig = emp.designation || hdr.designation || '—';
  var pan = emp.panNo || hdr.panNo || '—';
  var pfNo = emp.pfAcNo || hdr.pfAcNo || '—';
  var pran = emp.pranNo || hdr.pranNo || '—';
  var dateStr = salFmtDisplayDate(salState.issueDateIso);
  var c = salComputeForm16Tax(ann);
  var isNew = salState.form16.regime === 'new';
  var balLine = c.balance > 0
    ? ('Balance Tax Payable : ' + salRs(c.balance))
    : (c.balance < 0 ? ('Estimated Tax Refund : ' + salRs(Math.abs(c.balance))) : 'Balance Tax Payable : NIL (₹ 0)');

  var html = '<div class="cert-page a4"><div class="sal-doc-frame">' +
    salBuildBannerHtml() +
    '<div class="sal-cert-heading" style="font-size:12.5pt">FORM 16 (PART B) — ANNUAL SALARY &amp; TAX COMPUTATION</div>' +
    '<div class="sal-cert-date">F.Y. ' + pmEsc(ann.fy) + ' &nbsp;|&nbsp; Date : ' + pmEsc(dateStr) + '</div>' +
    '<table class="sal-meta-tbl"><tbody>' +
      '<tr><td class="k">Name of Employee</td><td class="sep">:</td><td class="v hi">' + pmEsc(empName) + '</td></tr>' +
      '<tr><td class="k">Designation &amp; Shalarth ID</td><td class="sep">:</td><td class="v">' + pmEsc(desig + ' (' + sid + ')') + '</td></tr>' +
      '<tr><td class="k">School &amp; UDISE</td><td class="sep">:</td><td class="v">S.G.S. High School, Pachora (UDISE: 27031201718)</td></tr>' +
      '<tr><td class="k">PAN / PF-DCPS / PRAN</td><td class="sep">:</td><td class="v">' + pmEsc(pan + '  |  ' + pfNo + '  |  ' + pran) + '</td></tr>' +
      '<tr><td class="k">Selected Tax Regime</td><td class="sep">:</td><td class="v hi">' + (isNew ? 'New Tax Regime (u/s 115BAC)' : 'Old Tax Regime (With Ch.VI-A Deductions)') + '</td></tr>' +
    '</tbody></table>' +
    '<table class="sal-f16-print-tbl">' +
      '<thead><tr><th>Particulars (F.Y. ' + pmEsc(ann.fy) + ')</th><th class="amt">New Regime (₹)</th><th class="amt">Old Regime (₹)</th></tr></thead>' +
      '<tbody>' +
        '<tr><td>1. Gross Annual Salary (Shalarth ' + ann.slips.length + ' Months)</td><td class="amt">' + salComma(c.gross) + '</td><td class="amt">' + salComma(c.gross) + '</td></tr>' +
        '<tr><td>2. Less: HRA Exemption u/s 10(13A)</td><td class="amt">0</td><td class="amt">' + salComma(c.hraEx) + '</td></tr>' +
        '<tr><td>3. Less: Standard Deduction u/s 16(ia)</td><td class="amt">' + salComma(c.stdNew) + '</td><td class="amt">' + salComma(c.stdOld) + '</td></tr>' +
        '<tr><td>4. Less: Professional Tax u/s 16(iii)</td><td class="amt">0</td><td class="amt">' + salComma(c.pt) + '</td></tr>' +
        '<tr><td>5. Less: Employer NPS 80CCD(2) / Home Loan 24(b)</td><td class="amt">' + salComma(c.npsEmprDedNew) + '</td><td class="amt">' + salComma(c.sec24b) + '</td></tr>' +
        '<tr><td>6. Less: Ch.VI-A — 80C (' + salComma(c.sec80CCap) + '), 80CCD(1B) (' + salComma(c.sec80ccd1bCap) + '), 80D (' + salComma(c.sec80D) + '), Oth (' + salComma(c.otherDed) + ')</td><td class="amt">0</td><td class="amt">' + salComma(c.ch6A) + '</td></tr>' +
        '<tr class="tot"><td>7. Total Taxable Income (Rounded to nearest ₹10)</td><td class="amt">' + salComma(c.taxableNew) + '</td><td class="amt">' + salComma(c.taxableOld) + '</td></tr>' +
        '<tr><td>8. Income Tax on Taxable Income (Slab Tax)</td><td class="amt">' + salComma(c.slabNew) + '</td><td class="amt">' + salComma(c.slabOld) + '</td></tr>' +
        '<tr><td>9. Less: Tax Rebate u/s 87A</td><td class="amt">' + salComma(c.rebateNew) + '</td><td class="amt">' + salComma(c.rebateOld) + '</td></tr>' +
        '<tr><td>10. Add: Health &amp; Education Cess @ 4%</td><td class="amt">' + salComma(c.cessNew) + '</td><td class="amt">' + salComma(c.cessOld) + '</td></tr>' +
        '<tr class="tot"><td>11. Total Tax Liability</td><td class="amt">' + salComma(c.totalTaxNew) + '</td><td class="amt">' + salComma(c.totalTaxOld) + '</td></tr>' +
      '</tbody>' +
    '</table>' +
    '<div class="sal-net-cert-box">' +
      '<div><b>Selected Regime Tax Liability :</b> ' + pmEsc(salRs(c.selectedTax)) + ' &nbsp;|&nbsp; <b>TDS Already Deducted (Shalarth) :</b> ' + pmEsc(salRs(c.tdsPaid)) + '</div>' +
      '<div><b>' + pmEsc(balLine) + '</b></div>' +
    '</div>' +
    '<div style="font-size:8pt;color:#444;margin-bottom:4mm">Note: Computation prepared from Shalarth salary data and employee declared deductions. Recommended regime: ' + (c.recommended === 'new' ? 'New Regime' : 'Old Regime') + '.</div>' +
    '<div class="sal-cert-foot" style="margin-top:8mm">' +
      '<div class="sal-cert-sig">Signature of Employee<br>' + pmEsc(empName) + '</div>' +
      '<div class="sal-cert-sig">Head Master / DDO<br>S.G.S. High School, Pachora</div>' +
    '</div>' +
  '</div></div>';

  openCert('🧾 Form 16 — F.Y. ' + ann.fy, html, 'a4', 'F16');
  if (autoPdf) {
    var safeId = (sid || 'emp').replace(/[^A-Za-z0-9_-]/g, '_');
    var safeFy = (ann.fy || 'FY').replace(/[^A-Za-z0-9_-]/g, '_');
    setTimeout(function() { exportCertAsPDF('Form16_' + safeId + '_FY_' + safeFy + '.pdf'); }, 220);
  }
}

// =====================================================================
// ===== Google Drive मंजूर Form No. 16 PDF Archive (PAN निहाय) =====
// =====================================================================
function salSetArchiveStatus(msg, type) {
  var el = document.getElementById('sal_f16_archiveStatus');
  if (!el) return;
  if (!msg) { el.style.display = 'none'; el.textContent = ''; el.className = 'status'; return; }
  el.textContent = msg;
  el.className = 'status ' + (type === 'err' ? 'err' : (type === 'ok' ? 'ok' : 'load'));
  el.style.display = 'block';
}

function salFormatFileSize(bytes) {
  var b = Number(bytes) || 0;
  if (b <= 0) return '';
  var kb = b / 1024;
  if (kb < 1024) return Math.max(1, Math.round(kb)) + ' KB';
  return (kb / 1024).toFixed(1) + ' MB';
}

function salLoadForm16Archive(force) {
  var sid = salState.selectedSid;
  if (!sid) {
    salRenderForm16Archive();
    return;
  }
  var arch = salState.form16Archive;
  if (!force && arch.loading) return;
  if (!force && arch.loadedSid === sid && !arch.error) {
    salRenderForm16Archive();
    return;
  }

  arch.loading = true;
  arch.error = '';
  var btn = document.getElementById('sal_f16_archiveRefreshBtn');
  if (btn) btn.disabled = true;
  salSetArchiveStatus('⏳ Google Drive मधील मंजूर Form No. 16 PDF तपासत आहे...', 'load');
  salRenderForm16Archive();

  jsonpRequest({
    action: 'getForm16ArchiveList',
    shalarthId: sid,
    requesterUser: currentUser ? currentUser.username : '',
    requesterRole: currentUser ? currentUser.role : ''
  }, function(r) {
    arch.loading = false;
    if (btn) btn.disabled = false;
    if (!r || r.status !== 'ok') {
      var msg = (r && r.message) ? String(r.message) : 'Google Drive मधील Form 16 यादी लोड झाली नाही.';
      if (/unknown|invalid action|not found/i.test(msg)) {
        msg = '⚙️ Google Apps Script (Code.gs) मध्ये getForm16ArchiveList अद्याप Deploy झालेला नाही. कृपया नवीन Code.gs Deploy करा.';
      }
      arch.loadedSid = '';
      arch.files = [];
      arch.error = msg;
      salSetArchiveStatus('❌ ' + msg, 'err');
      salRenderForm16Archive();
      return;
    }
    var emp = salGetSelectedEmp();
    arch.loadedSid = sid;
    arch.panNo = String(r.panNo || (emp && emp.panNo) || '').trim();
    arch.files = Array.isArray(r.files) ? r.files : [];
    arch.error = '';
    salSetArchiveStatus(
      arch.files.length
        ? ('✅ PAN ' + (arch.panNo || '—') + ' साठी ' + arch.files.length + ' मंजूर Form 16 PDF उपलब्ध आहेत.')
        : '',
      arch.files.length ? 'ok' : ''
    );
    salRenderForm16Archive();
  });
}

function salRenderForm16Archive() {
  var arch = salState.form16Archive;
  var body = document.getElementById('sal_f16_archiveBody');
  var sub = document.getElementById('sal_f16_archiveSub');
  if (!body) return;

  var emp = salGetSelectedEmp();
  var activePan = arch.panNo || (emp && emp.panNo) || '';
  if (sub) {
    sub.textContent = activePan
      ? ('PAN: ' + activePan + ' • Google Drive मधील सर्व जुन्या व चालू वर्षांचे मंजूर Form No. 16 PDF')
      : 'PAN कार्ड क्रमांकानुसार Google Drive मधील अधिकृत Form No. 16 PDF फाईल्स';
  }

  if (!salState.selectedSid) {
    body.innerHTML = '<div style="font-size:12.5px;color:rgba(240,232,216,.75)">कर्मचारी निवडल्यानंतर त्यांचे मागील सर्व वर्षांचे मंजूर Form No. 16 येथे दिसतील.</div>';
    return;
  }
  if (arch.loading && !arch.files.length) {
    body.innerHTML = '<div style="font-size:12.5px;color:rgba(240,232,216,.85)">⏳ Google Drive मधून यादी शोधत आहे...</div>';
    return;
  }
  if (arch.error) {
    body.innerHTML = '';
    return;
  }
  if (!arch.files.length) {
    body.innerHTML = '<div class="pm-note" style="margin-top:0">' +
      (activePan
        ? ('ℹ️ PAN <b>' + pmEsc(activePan) + '</b> साठी Google Drive मधील Form No. 16 फोल्डरमध्ये PDF आढळली नाही.')
        : '⚠️ या कर्मचाऱ्याचा PAN क्रमांक शालार्थ शीटमध्ये नोंदवलेला नाही. PAN क्रमांक भरल्यास जुने Form 16 आपोआप दिसतील.') +
      '</div>';
    return;
  }

  body.innerHTML = '<div class="f16-arch-list">' + arch.files.map(function(f) {
    var sz = salFormatFileSize(f.sizeBytes);
    var metaParts = [sz, f.updatedAt].filter(Boolean).join(' • ');
    var busy = arch.downloadingFileId === f.fileId;
    var disabledAttr = arch.downloadingFileId ? ' disabled' : '';
    var idArg = pmEsc(JSON.stringify(f.fileId || ''));
    var nameArg = pmEsc(JSON.stringify(f.fileName || 'Form16.pdf'));
    return '<div class="f16-arch-item">' +
      '<div class="f16-arch-info">' +
        '<div class="f16-arch-badges">' +
          '<span class="f16-arch-fy">F.Y. ' + pmEsc(f.fyFolder || 'Archive') + '</span>' +
          '<span class="f16-arch-part">' + pmEsc(f.part || 'Form 16') + '</span>' +
        '</div>' +
        '<div class="f16-arch-name">' + pmEsc(f.fileName || 'Form16.pdf') + '</div>' +
        (metaParts ? '<div class="f16-arch-meta">' + pmEsc(metaParts) + '</div>' : '') +
      '</div>' +
      '<div class="f16-arch-acts">' +
        '<button type="button" class="btn btn-gold btn-sm" onclick="salDownloadArchivePdf(' + idArg + ',' + nameArg + ',\'open\')"' + disabledAttr + '>' + (busy ? '⏳...' : '👁️ पहा / Print') + '</button>' +
        '<button type="button" class="btn btn-green btn-sm" onclick="salDownloadArchivePdf(' + idArg + ',' + nameArg + ',\'download\')"' + disabledAttr + '>📥 PDF डाउनलोड</button>' +
      '</div>' +
    '</div>';
  }).join('') + '</div>';
}

function salDownloadArchivePdf(fileId, fileName, mode) {
  var sid = salState.selectedSid;
  if (!sid || !fileId) return;
  var arch = salState.form16Archive;
  if (arch.downloadingFileId) return;

  arch.downloadingFileId = fileId;
  salSetArchiveStatus('⏳ PDF फाईल Google Drive मधून डाउनलोड होत आहे (' + (fileName || 'Form16.pdf') + ')...', 'load');
  salRenderForm16Archive();

  jsonpRequest({
    action: 'getForm16ArchivePdf',
    shalarthId: sid,
    fileId: fileId,
    requesterUser: currentUser ? currentUser.username : '',
    requesterRole: currentUser ? currentUser.role : ''
  }, function(r) {
    arch.downloadingFileId = '';
    salRenderForm16Archive();
    if (!r || r.status !== 'ok' || !r.base64) {
      salSetArchiveStatus('❌ ' + ((r && r.message) || 'Form 16 PDF डाउनलोड झाली नाही.'), 'err');
      return;
    }
    try {
      var rawB64 = String(r.base64 || '').replace(/\s+/g, '');
      var bin = atob(rawB64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var blob = new Blob([bytes], { type: r.mimeType || 'application/pdf' });
      var blobUrl = URL.createObjectURL(blob);
      var dlName = r.fileName || fileName || 'Form16.pdf';

      if (mode === 'open') {
        var win = window.open(blobUrl, '_blank');
        if (!win) {
          var aFallback = document.createElement('a');
          aFallback.href = blobUrl;
          aFallback.download = dlName;
          document.body.appendChild(aFallback);
          aFallback.click();
          document.body.removeChild(aFallback);
        }
      } else {
        var a = document.createElement('a');
        a.href = blobUrl;
        a.download = dlName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
      setTimeout(function() { try { URL.revokeObjectURL(blobUrl); } catch (eRev) {} }, 60000);
      salSetArchiveStatus('✅ ' + dlName + ' तयार आहे.', 'ok');
    } catch (e) {
      salSetArchiveStatus('❌ PDF उघडताना त्रुटी: ' + (e && e.message ? e.message : e), 'err');
    }
  });
}

// =====================================================================
// ===== OPTION 1B — 🏖️ कर्मचारी रजा नोंदवही (Staff Leave Register) =====
// =====================================================================
var slState = {
  loaded: false,
  loading: false,
  isAdmin: false,
  selfEmployee: null,
  employees: [],
  records: [],
  summary: null,
  filterStatus: 'all',
  filterSid: 'ALL',
  leaveType: 'CL'
};

function slSetStatus(msg, type) {
  var el = document.getElementById('sl_status');
  if (!el) return;
  if (!msg) { el.style.display = 'none'; el.textContent = ''; el.className = 'status'; return; }
  el.textContent = msg;
  el.className = 'status ' + (type === 'err' ? 'err' : (type === 'ok' ? 'ok' : 'load'));
  el.style.display = 'block';
}

function slSetType(lt) {
  slState.leaveType = lt || 'CL';
  var inp = document.getElementById('sl_type');
  if (inp) inp.value = slState.leaveType;
  document.querySelectorAll('#sl_typeBar .sal-chip').forEach(function(b) {
    b.classList.toggle('active', b.getAttribute('data-lt') === slState.leaveType);
  });
}

function slCalcDays() {
  var fEl = document.getElementById('sl_from');
  var tEl = document.getElementById('sl_to');
  var dEl = document.getElementById('sl_days');
  if (!fEl || !tEl || !dEl) return;
  var f = fEl.value, t = tEl.value;
  if (/^\d{4}-\d{2}-\d{2}$/.test(f) && /^\d{4}-\d{2}-\d{2}$/.test(t)) {
    var d1 = new Date(f + 'T00:00:00'), d2 = new Date(t + 'T00:00:00');
    if (d2 >= d1) {
      var diff = Math.round((d2 - d1) / 86400000) + 1;
      dEl.value = diff;
    }
  }
}

function slSetHalfDay() {
  var fEl = document.getElementById('sl_from');
  var tEl = document.getElementById('sl_to');
  var dEl = document.getElementById('sl_days');
  if (fEl && tEl && fEl.value) tEl.value = fEl.value;
  if (dEl) dEl.value = '0.5';
}

function slSetFilterStatus(st) {
  slState.filterStatus = st || 'all';
  document.querySelectorAll('#sl_statusFilterBar .sal-chip').forEach(function(b) {
    b.classList.toggle('active', b.getAttribute('data-st') === slState.filterStatus);
  });
  slLoad();
}

function slSetFilterEmp(sid) {
  slState.filterSid = sid || 'ALL';
  slLoad();
}

function slPopulateAdminEmployees() {
  var applyWrap = document.getElementById('sl_applyEmpWrap');
  var filterWrap = document.getElementById('sl_filterEmpWrap');
  if (!slState.isAdmin) {
    if (applyWrap) applyWrap.style.display = 'none';
    if (filterWrap) filterWrap.style.display = 'none';
    return;
  }
  if (applyWrap) applyWrap.style.display = '';
  if (filterWrap) filterWrap.style.display = '';

  var emps = slState.employees || [];
  if (!emps.length && salState.employees && salState.employees.length) {
    emps = salState.employees.slice();
    slState.employees = emps;
  }
  var aSel = document.getElementById('sl_applyEmp');
  var fSel = document.getElementById('sl_filterEmp');
  if (aSel) {
    var curA = aSel.value;
    aSel.innerHTML = '<option value="">— स्वतःसाठी / कर्मचारी निवडा —</option>' + emps.map(function(e) {
      return '<option value="' + pmEsc(e.shalarthId) + '">' + pmEsc((e.name || e.shalarthId) + ' (' + e.shalarthId + ')') + '</option>';
    }).join('');
    if (curA) aSel.value = curA;
  }
  if (fSel) {
    fSel.innerHTML = '<option value="ALL">— सर्व कर्मचारी —</option>' + emps.map(function(e) {
      return '<option value="' + pmEsc(e.shalarthId) + '">' + pmEsc((e.name || e.shalarthId) + ' (' + e.shalarthId + ')') + '</option>';
    }).join('');
    fSel.value = slState.filterSid || 'ALL';
  }
}

function slInit(force) {
  var fEl = document.getElementById('sl_from');
  var tEl = document.getElementById('sl_to');
  if (fEl && !fEl.value) fEl.value = salTodayIso();
  if (tEl && !tEl.value) tEl.value = salTodayIso();
  if (!currentUser) return;
  if (currentUser.offline) {
    slSetStatus('📴 ऑफलाइन सत्रात रजा नोंदवही लोड करता येत नाही.', 'err');
    return;
  }
  slState.isAdmin = (normRole(currentUser.role) === 'super' || normRole(currentUser.role) === 'master');
  if (slState.isAdmin && !slState.employees.length) {
    if (salState.employees && salState.employees.length) {
      slState.employees = salState.employees.slice();
    } else {
      jsonpRequest({ action: 'getSalaryMeta', requesterUser: currentUser.username, requesterRole: currentUser.role }, function(mr) {
        if (mr && mr.status === 'ok' && Array.isArray(mr.employees)) {
          slState.employees = mr.employees.slice().sort(function(a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
          slPopulateAdminEmployees();
        }
      });
    }
  }
  if (!force && slState.loaded && !slState.loading) {
    slRender();
    return;
  }
  slLoad();
}

function slLoad() {
  if (!currentUser || slState.loading) return;
  slState.loading = true;
  slSetStatus('⏳ रजा नोंदवही सर्व्हरवरून लोड होत आहे...', 'load');
  jsonpRequest({
    action: 'getStaffLeaves',
    shalarthId: slState.isAdmin ? (slState.filterSid || 'ALL') : '',
    status: slState.filterStatus || 'all',
    requesterUser: currentUser.username,
    requesterRole: currentUser.role
  }, function(r) {
    slState.loading = false;
    if (!r || r.status !== 'ok') {
      slSetStatus('❌ ' + ((r && r.message) || 'रजा नोंदवही लोड झाली नाही.'), 'err');
      return;
    }
    slState.loaded = true;
    slState.isAdmin = !!r.isAdmin;
    slState.selfEmployee = r.selfEmployee || null;
    slState.records = Array.isArray(r.records) ? r.records : [];
    slState.summary = r.summary || null;
    slSetStatus('', '');
    slPopulateAdminEmployees();
    slRender();
  });
}

function slRender() {
  var sub = document.getElementById('sl_subtitle');
  if (sub && slState.selfEmployee) {
    sub.textContent = (slState.isAdmin ? 'Admin सर्व कर्मचारी नियंत्रण • ' : 'फक्त स्वतःची रजा नोंदवही • ') +
      (slState.selfEmployee.name || currentUser.username) + ' (' + (slState.selfEmployee.shalarthId || '') + ')';
  }
  var kpi = document.getElementById('sl_kpiGrid');
  var s = slState.summary || { clUsed: 0, clQuota: 12, elUsed: 0, mlUsed: 0, hplUsed: 0, dutyUsed: 0, lwpUsed: 0, pendingCount: 0, pendingDays: 0 };
  var clRem = Math.max(0, (s.clQuota || 12) - (s.clUsed || 0));
  if (kpi) {
    kpi.innerHTML =
      '<div class="sal-kpi earn"><span>CL शिल्लक (12 पैकी)</span><b>' + pmEsc(clRem + ' दिवस (वापर: ' + (s.clUsed || 0) + ')') + '</b></div>' +
      '<div class="sal-kpi"><span>EL / ML / HPL (मंजूर)</span><b>' + pmEsc((s.elUsed || 0) + ' / ' + (s.mlUsed || 0) + ' / ' + (s.hplUsed || 0)) + '</b></div>' +
      '<div class="sal-kpi"><span>On Duty / LWP</span><b>' + pmEsc((s.dutyUsed || 0) + ' / ' + (s.lwpUsed || 0)) + '</b></div>' +
      '<div class="sal-kpi ded"><span>प्रलंबित अर्ज</span><b>' + pmEsc((s.pendingCount || 0) + ' (' + (s.pendingDays || 0) + ' दि.)') + '</b></div>';
  }

  var cntLbl = document.getElementById('sl_countLbl');
  if (cntLbl) cntLbl.textContent = '(' + slState.records.length + ')';

  var box = document.getElementById('sl_listBody');
  if (!box) return;
  if (!slState.records.length) {
    box.innerHTML = '<div class="pm-note">निवडलेल्या फिल्टरनुसार कोणतीही रजा नोंद आढळली नाही.</div>';
    return;
  }

  box.innerHTML = slState.records.map(function(rec) {
    var st = String(rec.status || 'Pending');
    var stLow = st.toLowerCase();
    var badgeCls = stLow === 'approved' ? 'sl-badge-approved' : (stLow === 'rejected' ? 'sl-badge-rejected' : 'sl-badge-pending');
    var stMarathi = stLow === 'approved' ? '✅ मंजूर' : (stLow === 'rejected' ? '❌ नामंजूर' : '⏳ प्रलंबित');
    var idArg = pmEsc(JSON.stringify(rec.leaveId));
    var adminBtns = '';
    if (slState.isAdmin) {
      adminBtns = '<div class="sl-item-actions">';
      if (stLow !== 'approved') {
        adminBtns += '<button type="button" class="btn btn-green btn-sm" onclick="slReview(' + idArg + ', \'Approved\')">✅ मंजूर</button>';
      }
      if (stLow !== 'rejected') {
        adminBtns += '<button type="button" class="btn btn-orange btn-sm" onclick="slReview(' + idArg + ', \'Rejected\')">❌ नामंजूर</button>';
      }
      adminBtns += '<button type="button" class="btn btn-red btn-sm" onclick="slDelete(' + idArg + ')">🗑️ Delete</button></div>';
    }
    return '<div class="sl-item">' +
      '<div class="sl-item-top">' +
        '<div>' +
          '<div class="sl-item-name"><span class="sl-type-pill">' + pmEsc(rec.leaveType || 'CL') + '</span>' + pmEsc(rec.empName || rec.shalarthId) + '</div>' +
          '<div class="sl-item-meta">' + pmEsc((rec.designation || '') + (rec.shalarthId ? ' • ' + rec.shalarthId : '')) +
            ' | कालावधी: <b>' + pmEsc(salFmtDisplayDate(rec.fromDate)) + '</b> ते <b>' + pmEsc(salFmtDisplayDate(rec.toDate)) + '</b> (<b>' + pmEsc(rec.days) + ' दिवस</b>)</div>' +
        '</div>' +
        '<span class="sl-badge ' + badgeCls + '">' + stMarathi + '</span>' +
      '</div>' +
      '<div class="sl-item-reason">कारण: ' + pmEsc(rec.reason || '—') +
        (rec.approvedBy || rec.remarks ? '<div style="margin-top:4px;font-size:11.5px;color:#ffd580">निर्णय: ' + pmEsc(rec.approvedBy || '—') + (rec.remarks ? ' • शेरा: ' + pmEsc(rec.remarks) : '') + '</div>' : '') +
      '</div>' +
      adminBtns +
    '</div>';
  }).join('');
}

function slApply() {
  if (!currentUser) return;
  var fromDate = (document.getElementById('sl_from') || {}).value || '';
  var toDate = (document.getElementById('sl_to') || {}).value || '';
  var days = parseFloat((document.getElementById('sl_days') || {}).value || '0');
  var reason = String((document.getElementById('sl_reason') || {}).value || '').trim();
  if (!fromDate || !toDate || toDate < fromDate) { slSetStatus('⚠️ योग्य पासून व पर्यंत तारीख निवडा.', 'err'); return; }
  if (isNaN(days) || days <= 0 || days > 365) { slSetStatus('⚠️ दिवस ०.५ ते ३६५ दरम्यान असावेत.', 'err'); return; }
  if (!reason) { slSetStatus('⚠️ रजेचे कारण लिहा.', 'err'); return; }

  var payload = {
    action: 'applyStaffLeave',
    leaveType: slState.leaveType || 'CL',
    fromDate: fromDate,
    toDate: toDate,
    days: days,
    reason: reason,
    requesterUser: currentUser.username,
    requesterRole: currentUser.role
  };
  if (slState.isAdmin) {
    var aSel = document.getElementById('sl_applyEmp');
    var sid = aSel ? aSel.value : '';
    if (sid) {
      payload.shalarthId = sid;
      var found = slState.employees.filter(function(e) { return e.shalarthId === sid; })[0];
      if (found) {
        payload.empName = found.name || '';
        payload.designation = found.designation || '';
        payload.mobile = found.mobile || '';
      }
    }
  }
  var btn = document.getElementById('sl_applyBtn');
  if (btn) btn.disabled = true;
  slSetStatus('⏳ रजा अर्ज नोंदवला जात आहे...', 'load');
  smartSave(payload, function(r) {
    if (btn) btn.disabled = false;
    if (r && r.status === 'ok') {
      var rEl = document.getElementById('sl_reason');
      if (rEl) rEl.value = '';
      slSetStatus(r.message || '✅ रजा अर्ज नोंदवला.', 'ok');
      slLoad();
    } else {
      slSetStatus('❌ ' + ((r && r.message) || 'अर्ज नोंदवता आला नाही.'), 'err');
    }
  });
}

function slReview(leaveId, decision) {
  if (!slState.isAdmin) return;
  var lbl = decision === 'Approved' ? 'मंजूर' : 'नामंजूर';
  var remarks = prompt('रजा ' + lbl + ' करण्यासाठी शेरा (ऐच्छिक):', '');
  if (remarks === null) return;
  slSetStatus('⏳ रजा स्थिती अद्ययावत होत आहे...', 'load');
  smartSave({
    action: 'reviewStaffLeave',
    leaveId: leaveId,
    status: decision,
    remarks: remarks.trim(),
    requesterUser: currentUser.username,
    requesterRole: currentUser.role
  }, function(r) {
    if (r && r.status === 'ok') {
      slSetStatus(r.message || '✅ स्थिती अद्ययावत झाली.', 'ok');
      slLoad();
    } else {
      slSetStatus('❌ ' + ((r && r.message) || 'अद्ययावत झाले नाही.'), 'err');
    }
  });
}

function slDelete(leaveId) {
  if (!slState.isAdmin) return;
  if (!confirm('ही रजा नोंद Delete करायची का? (Backup घेतला जाईल)')) return;
  slSetStatus('⏳ रजा नोंद हटवत आहे...', 'load');
  smartSave({
    action: 'deleteStaffLeave',
    leaveId: leaveId,
    requesterUser: currentUser.username,
    requesterRole: currentUser.role
  }, function(r) {
    if (r && r.status === 'ok') {
      slSetStatus(r.message || '🗑️ रजा नोंद हटवली.', 'ok');
      slLoad();
    } else {
      slSetStatus('❌ ' + ((r && r.message) || 'हटवता आले नाही.'), 'err');
    }
  });
}

function slExportPdf() {
  if (!slState.records.length) { alert('⚠️ PDF साठी नोंदी उपलब्ध नाहीत.'); return; }
  var rowsHtml = slState.records.map(function(rec, idx) {
    return '<tr>' +
      '<td>' + (idx + 1) + '</td>' +
      '<td>' + pmEsc(rec.empName || rec.shalarthId) + '</td>' +
      '<td>' + pmEsc(rec.leaveType) + '</td>' +
      '<td>' + pmEsc(salFmtDisplayDate(rec.fromDate)) + '</td>' +
      '<td>' + pmEsc(salFmtDisplayDate(rec.toDate)) + '</td>' +
      '<td class="amt">' + pmEsc(rec.days) + '</td>' +
      '<td>' + pmEsc(rec.status) + '</td>' +
      '<td>' + pmEsc(rec.reason) + '</td>' +
    '</tr>';
  }).join('');
  var html = '<div class="cert-page a4"><div class="sal-doc-frame">' +
    '<div class="sal-cert-heading" style="margin-top:0">STAFF LEAVE REGISTER (कर्मचारी रजा नोंदवही)</div>' +
    '<div class="sal-cert-date">S.G.S. High School, Pachora &nbsp;|&nbsp; Date: ' + pmEsc(salFmtDisplayDate(salTodayIso())) + '</div>' +
    '<table class="sal-f16-print-tbl">' +
      '<thead><tr><th>#</th><th>Employee</th><th>Type</th><th>From</th><th>To</th><th class="amt">Days</th><th>Status</th><th>Reason</th></tr></thead>' +
      '<tbody>' + rowsHtml + '</tbody>' +
    '</table>' +
    '<div class="sal-cert-foot"><div>Total Records: ' + slState.records.length + '</div><div class="sal-cert-sig">Head Master<br>S.G.S. High School, Pachora</div></div>' +
  '</div></div>';
  openCert('🏖️ Staff Leave Register', html, 'a4', 'LEAVE');
  setTimeout(function() { exportCertAsPDF('Staff_Leave_Register_' + salTodayIso() + '.pdf'); }, 220);
}

function slExportCsv() {
  if (!slState.records.length) { alert('⚠️ CSV साठी नोंदी उपलब्ध नाहीत.'); return; }
  var escCsv = function(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
  var headers = ['LeaveId','ShalarthId','EmpName','Designation','LeaveType','FromDate','ToDate','Days','Status','Reason','ApprovedBy','Remarks'];
  var lines = [headers.join(',')];
  slState.records.forEach(function(r) {
    lines.push([r.leaveId, r.shalarthId, r.empName, r.designation, r.leaveType, r.fromDate, r.toDate, r.days, r.status, r.reason, r.approvedBy, r.remarks].map(escCsv).join(','));
  });
  var blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'Staff_Leave_Register_' + salTodayIso() + '.csv';
  document.body.appendChild(a);
  a.click();
  setTimeout(function() { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

// =====================================================================
// V19.65+ SPEED, EASE-OF-USE & UTILITY UPGRADES (11 FEATURES)
// =====================================================================

// ---- 1 & 2 & 3: Delta Sync, Background Warmup & Photo Prefetch Cache ----
var SGS_SYNC_META_KEY = 'sgs_student_cache_meta_v1';
var _photoPrefetchCache = {};

function saveStudentSyncMeta(ver, serverTimeMs) {
  try {
    localStorage.setItem(SGS_SYNC_META_KEY, JSON.stringify({
      ver: parseInt(ver, 10) || 0,
      serverTimeMs: parseInt(serverTimeMs, 10) || Date.now()
    }));
  } catch (e) {}
}

function loadStudentSyncMeta() {
  try {
    var raw = localStorage.getItem(SGS_SYNC_META_KEY);
    return raw ? JSON.parse(raw) : { ver: 0, serverTimeMs: 0 };
  } catch (e) { return { ver: 0, serverTimeMs: 0 }; }
}

function resolveDriveThumbUrl(photoUrl) {
  var u = String(photoUrl || '').trim();
  if (!u) return '';
  if (u.indexOf('data:image') === 0) return u;
  var m = u.match(/[?&]id=([a-zA-Z0-9_-]+)/) || u.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (m && m[1]) return 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w300';
  return u;
}

function prefetchStudentPhotos(list, maxCount) {
  if (!Array.isArray(list) || !list.length) return;
  var limit = maxCount || 40;
  var count = 0;
  for (var i = 0; i < list.length && count < limit; i++) {
    var u = resolveDriveThumbUrl(list[i].photoUrl);
    if (u && !_photoPrefetchCache[u]) {
      _photoPrefetchCache[u] = true;
      count++;
      try {
        var img = new Image();
        img.decoding = 'async';
        img.src = u;
      } catch (e) {}
    }
  }
}

function syncStudentsDelta(silent, onDone) {
  var fin = typeof onDone === 'function' ? onDone : function() {};
  if (!getUrl() || !currentUser || currentUser.offline) { fin(false); return; }
  var meta = loadStudentSyncMeta();
  if (!studentCache.loaded || !studentCache.data.length || !meta.serverTimeMs) {
    if (!silent) bulkLoadAll();
    fin(false);
    return;
  }
  fetchRequest({
    action: 'getStudentsDelta',
    sinceMs: meta.serverTimeMs,
    sinceVer: meta.ver || 0
  }, function(r) {
    if (!r || r.status !== 'ok') { fin(false); return; }
    if (r.requiresFullSync) {
      bulkLoadAll();
      fin(true);
      return;
    }
    var changed = Array.isArray(r.changed) ? r.changed : [];
    if (changed.length) {
      var byReg = {};
      studentCache.data.forEach(function(st, idx) {
        if (st.regNo) byReg[String(st.regNo).trim().toLowerCase()] = idx;
      });
      changed.forEach(function(item) {
        var k = String(item.regNo || '').trim().toLowerCase();
        if (k && byReg[k] !== undefined) {
          studentCache.data[byReg[k]] = Object.assign({}, studentCache.data[byReg[k]], item);
        } else {
          studentCache.data.push(item);
        }
      });
      buildCacheIndex();
      prefetchStudentPhotos(changed, 30);
    }
    studentCache.loadedAt = new Date();
    saveCacheToStorage();
    saveStudentSyncMeta(r.rosterVer || meta.ver, r.serverTimeMs || Date.now());
    updateCacheStatusBar();
    fin(true, changed.length);
  });
}

var _warmupScheduled = false;
function scheduleBackgroundWarmup() {
  if (_warmupScheduled || !currentUser || currentUser.offline || !getUrl()) return;
  if (currentUser.role === 'staff') return;
  _warmupScheduled = true;
  setTimeout(function() {
    try {
      if (!studentCache.loaded && !loadCacheFromStorage()) {
        if (currentUser && currentUser.role !== 'teacher') {
          fetchRequest({ action: 'getAll' }, function(r) {
            if (r && r.status === 'ok' && Array.isArray(r.data) && r.data.length) {
              studentCache.data = r.data;
              studentCache.loaded = true;
              studentCache.loadedAt = new Date();
              buildCacheIndex();
              saveCacheToStorage();
              saveStudentSyncMeta(r.rosterVer || 0, r.serverTimeMs || Date.now());
              updateCacheStatusBar();
              prefetchStudentPhotos(r.data, 40);
            }
          });
        }
      } else {
        syncStudentsDelta(true);
      }
    } catch (e) {}
  }, 1200);
}

// ---- 6: Pinned Favorite Shortcuts ----
function dashPinnedStorageKey() {
  return 'sgs_pinned_pages_' + (currentUser ? currentUser.username : 'guest');
}

function dashLoadPinnedPages() {
  try {
    var arr = JSON.parse(localStorage.getItem(dashPinnedStorageKey()) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}

function dashSavePinnedPages(arr) {
  try { localStorage.setItem(dashPinnedStorageKey(), JSON.stringify(arr)); } catch (e) {}
}

function dashTogglePinPage(pageKey, ev) {
  if (ev) { ev.stopPropagation(); ev.preventDefault(); }
  var list = dashLoadPinnedPages();
  var idx = list.indexOf(pageKey);
  if (idx !== -1) list.splice(idx, 1);
  else list.unshift(pageKey);
  dashSavePinnedPages(list.slice(0, 9));
  dashRenderPinnedShortcuts();
}

function dashInitPinnedShortcuts() {
  document.querySelectorAll('#pg-dashboard .dcard[data-page]').forEach(function(card) {
    var pg = card.getAttribute('data-page');
    if (!pg) return;
    if (!card.querySelector('.dcard-pin-btn')) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dcard-pin-btn';
      btn.title = 'मुख्यपृष्ठावर पिन करा';
      btn.onclick = function(ev) { dashTogglePinPage(pg, ev); };
      card.appendChild(btn);
    }
  });
  dashRenderPinnedShortcuts();
}

function dashRenderPinnedShortcuts() {
  var pinned = dashLoadPinnedPages();
  var card = document.getElementById('dashPinnedCard');
  var grid = document.getElementById('dashPinnedGrid');
  document.querySelectorAll('#pg-dashboard .dcard[data-page]').forEach(function(el) {
    var pg = el.getAttribute('data-page');
    var btn = el.querySelector('.dcard-pin-btn');
    var isPin = pinned.indexOf(pg) !== -1;
    if (btn) {
      btn.classList.toggle('pinned', isPin);
      btn.textContent = isPin ? '⭐' : '☆';
      btn.title = isPin ? 'पिन काढा' : 'आवडत्यांमध्ये पिन करा';
    }
  });
  if (!card || !grid) return;
  var items = [];
  pinned.forEach(function(pg) {
    var orig = document.querySelector('#pg-dashboard .dcard[data-page="' + pg + '"]');
    if (!orig) return;
    if (window.getComputedStyle && getComputedStyle(orig).display === 'none') return;
    var icon = (orig.querySelector('.icon') || {}).textContent || '📌';
    var title = (orig.querySelector('h3') || {}).textContent || pg;
    items.push({ pg: pg, icon: icon, title: title });
  });
  if (!items.length) {
    card.style.display = 'none';
    grid.innerHTML = '';
    return;
  }
  card.style.display = 'block';
  grid.innerHTML = items.map(function(it) {
    return '<div class="dcard" style="padding:12px" onclick="showPage(\'' + it.pg + '\', document.querySelector(\'.navbtn[data-page=\\\'' + it.pg + '\\\']\'))">' +
      '<button type="button" class="dcard-pin-btn pinned" title="पिन काढा" onclick="dashTogglePinPage(\'' + it.pg + '\', event)">⭐</button>' +
      '<div class="icon">' + it.icon + '</div>' +
      '<h3>' + pmEsc(it.title) + '</h3>' +
      '</div>';
  }).join('');
}

// ---- 7: Realtime & Pre-Save Duplicate Check ----
function runClientDuplicateCheck() {
  var box = document.getElementById('s_dupWarnBox');
  if (!studentCache.loaded || !studentCache.data.length) {
    if (box) { box.style.display = 'none'; box.innerHTML = ''; }
    return { issues: [], blocking: null };
  }
  var curRow = parseInt(rowTracker.s || 0, 10) || 0;
  var aadhar = (document.getElementById('s_aadhar') || {}).value || '';
  var sid = (document.getElementById('s_studentId2') || {}).value || '';
  var regNo = (document.getElementById('s_regNo2') || {}).value || '';
  var mob = (document.getElementById('s_whatsappMobile') || {}).value || '';
  aadhar = aadhar.replace(/\D/g, '');
  sid = sid.trim().toLowerCase();
  regNo = regNo.trim().toLowerCase();
  mob = mob.replace(/\D/g, '').slice(-10);

  var issues = [];
  var blocking = null;
  for (var i = 0; i < studentCache.data.length; i++) {
    var st = studentCache.data[i];
    if (curRow > 0 && parseInt(st._rowIndex || 0, 10) === curRow) continue;
    var sReg = String(st.regNo || '').trim().toLowerCase();
    if (curRow > 0 && regNo && sReg === regNo) continue;

    var stAad = String(st.aadhar || '').replace(/\D/g, '');
    if (aadhar.length === 12 && stAad === aadhar) {
      var issA = { severity: 'err', message: '❌ हा आधार क्र. (' + aadhar + ') आधीच ' + (st.firstName || st.fullName || '') + ' (Reg: ' + (st.regNo || '') + ') साठी नोंदलेला आहे!', student: st };
      issues.push(issA);
      if (!blocking) blocking = issA;
    }
    var stSid = String(st.studentId || '').trim().toLowerCase();
    if (sid && stSid && stSid === sid) {
      var issS = { severity: 'err', message: '❌ हा Student ID आधीच ' + (st.firstName || st.fullName || '') + ' (Reg: ' + (st.regNo || '') + ') साठी आहे!', student: st };
      issues.push(issS);
      if (!blocking) blocking = issS;
    }
    if (curRow === 0 && regNo && sReg === regNo) {
      var issR = { severity: 'err', message: '❌ हा Reg No (' + st.regNo + ') आधीच ' + (st.firstName || st.fullName || '') + ' यांना दिलेला आहे! Edit करण्यासाठी "उघडा" दाबा.', student: st };
      issues.push(issR);
      if (!blocking) blocking = issR;
    }
    var stMob = String(st.whatsappMobile || st.alternateMobile || st.contact || '').replace(/\D/g, '').slice(-10);
    if (mob.length === 10 && stMob === mob && issues.length < 4) {
      issues.push({ severity: 'info', message: 'ℹ️ हा मोबाईल क्र. ' + (st.firstName || st.fullName || '') + ' (' + (st.iyatta || '') + ' ' + (st.tukdi || '') + ', Reg: ' + (st.regNo || '') + ') यांच्या नोंदीतही आहे (भावंड असू शकते).', student: st });
    }
  }

  if (box) {
    if (!issues.length) {
      box.style.display = 'none';
      box.innerHTML = '';
    } else {
      box.style.display = 'flex';
      box.innerHTML = issues.map(function(iss) {
        var cls = iss.severity === 'err' ? 'dup-warn-err' : 'dup-warn-info';
        var reg = (iss.student && (iss.student.regNo || iss.student.aadhar)) ? String(iss.student.regNo || iss.student.aadhar) : '';
        var btn = reg ? '<button type="button" class="btn btn-gold btn-sm" onclick="dupOpenExistingStudent(\'' + pmEsc(reg) + '\')">उघडा</button>' : '';
        return '<div class="dup-warn-item ' + cls + '"><span>' + pmEsc(iss.message) + '</span>' + btn + '</div>';
      }).join('');
    }
  }
  return { issues: issues, blocking: blocking };
}

function dupOpenExistingStudent(reg) {
  var rEl = document.getElementById('s_regNo');
  if (rEl) rEl.value = reg;
  searchStudent('s');
}

function initDuplicateCheckListeners() {
  var tm = null;
  ['s_aadhar', 's_studentId2', 's_regNo2', 's_whatsappMobile'].forEach(function(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', function() {
      clearTimeout(tm);
      tm = setTimeout(runClientDuplicateCheck, 220);
    });
  });
}

// ---- 5: Direct Camera Capture + Interactive Square Cropper (<10 KB JPEG) ----
var _cropState = {
  target: 'entry',
  stream: null,
  facing: 'environment',
  img: null,
  offsetX: 0,
  offsetY: 0,
  dragging: false,
  lastX: 0,
  lastY: 0,
  initDone: false
};

function stopCropCameraStream() {
  if (_cropState.stream) {
    try { _cropState.stream.getTracks().forEach(function(t) { t.stop(); }); } catch (e) {}
    _cropState.stream = null;
  }
  var v = document.getElementById('cropCameraVideo');
  if (v) v.srcObject = null;
}

function closePhotoCropModal() {
  stopCropCameraStream();
  var m = document.getElementById('photoCropModal');
  if (m) m.style.display = 'none';
}

function initCropCanvasDrag() {
  if (_cropState.initDone) return;
  var c = document.getElementById('cropPreviewCanvas');
  if (!c) return;
  _cropState.initDone = true;
  function startDrag(x, y) { _cropState.dragging = true; _cropState.lastX = x; _cropState.lastY = y; }
  function moveDrag(x, y) {
    if (!_cropState.dragging) return;
    _cropState.offsetX += (x - _cropState.lastX);
    _cropState.offsetY += (y - _cropState.lastY);
    _cropState.lastX = x;
    _cropState.lastY = y;
    renderCropCanvas();
  }
  function endDrag() { _cropState.dragging = false; }
  c.addEventListener('mousedown', function(e) { startDrag(e.clientX, e.clientY); });
  window.addEventListener('mousemove', function(e) { moveDrag(e.clientX, e.clientY); });
  window.addEventListener('mouseup', endDrag);
  c.addEventListener('touchstart', function(e) { if (e.touches[0]) startDrag(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
  c.addEventListener('touchmove', function(e) { if (e.touches[0]) { e.preventDefault(); moveDrag(e.touches[0].clientX, e.touches[0].clientY); } }, { passive: false });
  c.addEventListener('touchend', endDrag);
}

function openPhotoCaptureModal(target) {
  _cropState.target = target || _cropState.target || 'entry';
  initCropCanvasDrag();
  var m = document.getElementById('photoCropModal');
  var camArea = document.getElementById('cropCameraArea');
  var canArea = document.getElementById('cropCanvasArea');
  var st = document.getElementById('cropModalStatus');
  if (m) m.style.display = 'flex';
  if (camArea) camArea.style.display = 'flex';
  if (canArea) canArea.style.display = 'none';
  if (st) st.textContent = '⏳ कॅमेरा सुरू होत आहे...';

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (st) st.textContent = 'ℹ️ थेट कॅमेरा उपलब्ध नाही — फाईल/कॅमेरा निवडा.';
    triggerCropFilePicker(_cropState.target);
    return;
  }
  stopCropCameraStream();
  navigator.mediaDevices.getUserMedia({
    video: { facingMode: _cropState.facing, width: { ideal: 640 }, height: { ideal: 640 } },
    audio: false
  }).then(function(stream) {
    _cropState.stream = stream;
    var v = document.getElementById('cropCameraVideo');
    if (v) v.srcObject = stream;
    if (st) st.textContent = '';
  }).catch(function() {
    if (st) st.textContent = '⚠️ कॅमेरा परवानगी नाही — गॅलरी किंवा फोन कॅमेरा वापरा.';
    triggerCropFilePicker(_cropState.target);
  });
}

function switchPhotoCameraFacing() {
  _cropState.facing = (_cropState.facing === 'environment') ? 'user' : 'environment';
  openPhotoCaptureModal(_cropState.target);
}

function captureFromCameraVideo() {
  var v = document.getElementById('cropCameraVideo');
  if (!v || !v.videoWidth) return;
  var tmp = document.createElement('canvas');
  tmp.width = v.videoWidth;
  tmp.height = v.videoHeight;
  tmp.getContext('2d').drawImage(v, 0, 0);
  var img = new Image();
  img.onload = function() {
    stopCropCameraStream();
    loadImageIntoCropper(img);
  };
  img.src = tmp.toDataURL('image/jpeg', 0.92);
}

function triggerCropFilePicker(target) {
  if (target) _cropState.target = target;
  initCropCanvasDrag();
  var inp = document.getElementById('cropPickerInput');
  if (inp) { inp.value = ''; inp.click(); }
}

function handleRawEntryPhotoSelected(inp) {
  if (!inp || !inp.files || !inp.files[0]) return;
  _cropState.target = 'entry';
  initCropCanvasDrag();
  loadFileIntoCropper(inp.files[0]);
}

function handleCropPickerFile(inp) {
  if (!inp || !inp.files || !inp.files[0]) return;
  loadFileIntoCropper(inp.files[0]);
}

function loadFileIntoCropper(file) {
  var r = new FileReader();
  r.onload = function(ev) {
    var img = new Image();
    img.onload = function() { loadImageIntoCropper(img); };
    img.src = ev.target.result;
  };
  r.readAsDataURL(file);
}

function loadImageIntoCropper(img) {
  stopCropCameraStream();
  _cropState.img = img;
  _cropState.offsetX = 0;
  _cropState.offsetY = 0;
  var zr = document.getElementById('cropZoomRange');
  if (zr) zr.value = '1';
  var m = document.getElementById('photoCropModal');
  var camArea = document.getElementById('cropCameraArea');
  var canArea = document.getElementById('cropCanvasArea');
  var st = document.getElementById('cropModalStatus');
  if (m) m.style.display = 'flex';
  if (camArea) camArea.style.display = 'none';
  if (canArea) canArea.style.display = 'flex';
  if (st) st.textContent = '';
  renderCropCanvas();
}

function renderCropCanvas() {
  var c = document.getElementById('cropPreviewCanvas');
  var img = _cropState.img;
  if (!c || !img) return;
  var ctx = c.getContext('2d');
  var cw = c.width, ch = c.height;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, cw, ch);
  var zoom = parseFloat((document.getElementById('cropZoomRange') || {}).value || '1') || 1;
  var baseScale = Math.max(cw / img.width, ch / img.height);
  var dw = img.width * baseScale * zoom;
  var dh = img.height * baseScale * zoom;
  var dx = (cw - dw) / 2 + _cropState.offsetX;
  var dy = (ch - dh) / 2 + _cropState.offsetY;
  ctx.drawImage(img, dx, dy, dw, dh);
  var estEl = document.getElementById('cropSizeEst');
  if (estEl) estEl.textContent = '✨ Save करताना आपोआप < 10 KB (220×220 JPEG) होईल';
}

function exportCroppedUnder10KB() {
  var srcCanvas = document.getElementById('cropPreviewCanvas');
  if (!srcCanvas) return { b64: '', bytes: 0 };
  var side = 220;
  var q = 0.80;
  var best = '';
  var bestBytes = Infinity;
  for (var i = 0; i < 14; i++) {
    var out = document.createElement('canvas');
    out.width = side;
    out.height = side;
    out.getContext('2d').drawImage(srcCanvas, 0, 0, side, side);
    var b64 = out.toDataURL('image/jpeg', q).split(',')[1];
    var bytes = estimateBase64Bytes(b64);
    best = b64;
    bestBytes = bytes;
    if (bytes <= 9800) break;
    if (q > 0.42) q -= 0.08;
    else side = Math.max(100, Math.round(side * 0.85));
  }
  return { b64: best, bytes: bestBytes };
}

function confirmCroppedPhoto() {
  var res = exportCroppedUnder10KB();
  if (!res.b64) return;
  var dataUri = 'data:image/jpeg;base64,' + res.b64;
  closePhotoCropModal();
  if (_cropState.target === 'profile') {
    var d = window._lastProfileData || {};
    var reg = String(d.regNo || '').trim();
    if (!reg) { alert('⚠️ आधी विद्यार्थी Profile उघडा.'); return; }
    var pst = document.getElementById('prof_photoStatus');
    if (pst) { pst.style.display = 'block'; pst.style.color = '#ffe07a'; pst.textContent = '⏳ Upload (' + (res.bytes/1024).toFixed(1) + ' KB)...'; }
    uploadPhotoByChunks(reg, res.b64, 'image/jpeg', function(photoUrl, errMsg) {
      if (photoUrl) {
        patchCacheEntry(reg, { photoUrl: photoUrl });
        if (pst) { pst.style.color = '#7ef7a0'; pst.textContent = '✅ फोटो अपडेट झाला!'; }
      } else {
        if (pst) { pst.style.color = '#ffb0b0'; pst.textContent = '❌ ' + (errMsg || 'Upload failed'); }
      }
    });
  } else {
    window._croppedEntryPhotoB64 = res.b64;
    var prev = document.getElementById('s_photoPreview');
    var ico = document.getElementById('s_photoIcon');
    var txt = document.getElementById('s_photoTxt');
    if (prev) { prev.src = dataUri; prev.style.display = 'block'; }
    if (ico) ico.style.display = 'none';
    if (txt) txt.style.display = 'none';
    showPhotoStatus('✅ Cropped ' + (res.bytes/1024).toFixed(1) + ' KB तयार (Save/Upload दाबा)', 'ok');
  }
}

// ---- 8: Student ID Cards Bulk A4 Print / PDF with QR Code ----
function openBatchIdCards() {
  var checked = document.querySelectorAll('.srch-row-check:checked');
  if (!checked.length) { alert('⚠️ आधी किमान एक विद्यार्थी निवडा.'); return; }
  var list = [];
  checked.forEach(function(cb) {
    var key = JSON.parse(cb.value);
    var d = window._srchResultsIndex && window._srchResultsIndex[JSON.stringify(key)];
    if (d) list.push(d);
  });
  openIdCardsPrintModal(list);
}

function openSingleIdCardFromProfile() {
  if (!window._lastProfileData) { alert('⚠️ आधी विद्यार्थी Profile उघडा.'); return; }
  openIdCardsPrintModal([window._lastProfileData]);
}

function openClassInfoIdCards() {
  if (!Array.isArray(ciRoster) || !ciRoster.length) { alert('⚠️ आधी वर्ग यादी Load करा.'); return; }
  openIdCardsPrintModal(ciRoster);
}

function openTeacherRosterIdCards() {
  if (!Array.isArray(tchRoster) || !tchRoster.length) { alert('⚠️ विद्यार्थी यादी उपलब्ध नाही.'); return; }
  openIdCardsPrintModal(tchRoster);
}

function openIdCardsPrintModal(students) {
  if (!Array.isArray(students) || !students.length) { alert('⚠️ विद्यार्थी निवडलेले नाहीत.'); return; }
  var verifyBase = getUrl();
  var acYr = (students[0].acYear) || (document.getElementById('acYearBadge') && document.getElementById('acYearBadge').textContent.replace(/[^0-9-]/g,'')) || '2026-27';
  var pagesHtml = [];
  for (var p = 0; p < students.length; p += 8) {
    var chunk = students.slice(p, p + 8);
    var tiles = chunk.map(function(s, idx) {
      var globalIdx = p + idx;
      var reg = String(s.regNo || s.studentId || '').trim();
      var name = String(s.firstName || s.fullName || '—');
      var cls = (typeof classToMr === 'function' ? classToMr(s.iyatta || '') : (s.iyatta || '')) + (s.tukdi ? ' ' + s.tukdi : '');
      var mob = s.whatsappMobile || s.alternateMobile || s.contact || '—';
      var dob = s.dob ? fmtDate(s.dob) : '—';
      var photoSrc = resolveDriveThumbUrl(s.photoUrl);
      var qrUrl = verifyBase
        ? (verifyBase + '?action=verify&type=ID&regNo=' + encodeURIComponent(reg))
        : ('SGS|ID|' + reg + '|' + name);
      return '<div class="id-card-tile">' +
        '<div class="id-card-hdr">श्री.गोविंदराम सेक्सरिया हायस्कूल, पाचोरा<small>STUDENT IDENTITY CARD (' + pmEsc(acYr) + ')</small></div>' +
        '<div class="id-card-body">' +
          '<div class="id-card-photo">' + (photoSrc ? '<img src="' + escAttr(photoSrc) + '" crossorigin="anonymous" onerror="this.style.display=\'none\'">' : '👤') + '</div>' +
          '<div class="id-card-info">' +
            '<div class="id-card-name">' + pmEsc(name) + '</div>' +
            '<div><b>वर्ग:</b> ' + pmEsc(cls.trim() || '—') + ' &nbsp;|&nbsp; <b>Roll:</b> ' + pmEsc(s.rollNo || '—') + '</div>' +
            '<div><b>Reg No:</b> ' + pmEsc(reg || '—') + '</div>' +
            '<div><b>DOB:</b> ' + pmEsc(dob) + '</div>' +
            '<div><b>मोबाईल:</b> ' + pmEsc(mob) + '</div>' +
          '</div>' +
          '<div class="id-card-qr" id="idqr_' + globalIdx + '" data-qr="' + escAttr(qrUrl) + '"></div>' +
        '</div>' +
        '<div class="id-card-foot"><span>UDISE: 27031201718</span><span>मुख्याध्यापक स्वाक्षरी</span></div>' +
      '</div>';
    }).join('');
    pagesHtml.push('<div class="cert-page a4 idcards-a4-sheet">' + tiles + '</div>');
  }
  openCert('🪪 विद्यार्थी ओळखपत्रे (ID Cards — ' + students.length + ')', pagesHtml.join(''), 'a4', 'IDCARDS');
  setTimeout(function() {
    if (typeof QRCode === 'undefined') return;
    document.querySelectorAll('#certContent .id-card-qr').forEach(function(el) {
      var val = el.getAttribute('data-qr') || '';
      if (!val) return;
      el.innerHTML = '';
      try { new QRCode(el, { text: val, width: 54, height: 54, correctLevel: QRCode.CorrectLevel.M }); } catch (e) {}
    });
  }, 80);
}

// ---- 10: Fee Receipt Print / PDF / PNG Image + 1-Tap WhatsApp Modal ----
var _currentFeeReceipt = null;

function openFeeReceiptModal(opts) {
  _currentFeeReceipt = opts || {};
  var modal = document.getElementById('feeReceiptModal');
  var cap = document.getElementById('feeReceiptCapture');
  var sub = document.getElementById('frModalSub');
  var stEl = document.getElementById('feeReceiptStatus');
  if (!modal || !cap) return;
  var o = _currentFeeReceipt;
  if (sub) sub.textContent = (o.studentName || '') + ' (Reg: ' + (o.regNo || '—') + ')';
  if (stEl) stEl.textContent = '';

  var clsLabel = (typeof classToMr === 'function' ? classToMr(o.iyatta || '') : (o.iyatta || '')) + (o.tukdi ? ' ' + o.tukdi : '');
  var totalWithOpen = (parseFloat(o.openingDue) || 0) + (parseFloat(o.totalFee) || 0);
  var statusLabel = (parseFloat(o.pendingFee) || 0) <= 0 ? '✅ पूर्ण जमा (PAID)' : '⚠️ शिल्लक बाकी';
  var serialNo = 'FR-' + String(o.regNo || '0').replace(/\s+/g, '') + '-' + String(o.dateIso || salTodayIso()).replace(/-/g, '');
  var verifyBase = getUrl();
  var qrUrl = verifyBase
    ? (verifyBase + '?action=verify&type=FEE&regNo=' + encodeURIComponent(o.regNo || ''))
    : ('FEE|' + (o.regNo || '') + '|' + (o.feePaid || 0));

  cap.innerHTML =
    '<div class="fr-hdr">' +
      '<h2>श्री.गोविंदराम सेक्सरिया हायस्कूल, पाचोरा</h2>' +
      '<p>अधिकृत फी भरणा पावती (FEE RECEIPT) • UDISE: 27031201718</p>' +
    '</div>' +
    '<div class="fr-top">' +
      '<span>पावती क्र.: ' + pmEsc(serialNo) + '</span>' +
      '<span>दिनांक: ' + pmEsc(fmtDate(o.dateIso || salTodayIso())) + '</span>' +
    '</div>' +
    '<div style="font-size:13px;margin-bottom:8px;line-height:1.5">' +
      '<div><b>विद्यार्थ्याचे नाव:</b> ' + pmEsc(o.studentName || '—') + '</div>' +
      '<div><b>रजि. क्र.:</b> ' + pmEsc(o.regNo || '—') + ' &nbsp;|&nbsp; <b>इयत्ता:</b> ' + pmEsc(clsLabel.trim() || '—') + ' &nbsp;|&nbsp; <b>वर्ष:</b> ' + pmEsc(o.acYear || '2026-27') + '</div>' +
    '</div>' +
    '<table class="fr-table">' +
      '<tr><th>तपशील</th><th>रक्कम (₹)</th></tr>' +
      '<tr><td>मागील थकबाकी</td><td>' + pmMoney(o.openingDue || 0) + '</td></tr>' +
      '<tr><td>वार्षिक ठरलेली फी</td><td>' + pmMoney(o.totalFee || 0) + '</td></tr>' +
      '<tr><td><b>एकूण देय फी</b></td><td><b>' + pmMoney(totalWithOpen) + '</b></td></tr>' +
      '<tr><td>आजपर्यंत जमा फी</td><td style="color:#0a6b30;font-weight:700">' + pmMoney(o.feePaid || 0) + '</td></tr>' +
      '<tr><td>शिल्लक बाकी</td><td style="color:' + ((parseFloat(o.pendingFee)||0) > 0 ? '#b91c1c' : '#0a6b30') + ';font-weight:700">' + pmMoney(o.pendingFee || 0) + ' (' + statusLabel + ')</td></tr>' +
    '</table>' +
    '<div class="fr-foot">' +
      '<div style="font-size:11.5px;color:#475569">नोंदवणारे: ' + pmEsc(o.updatedBy || 'School Office') + '<br><small>QR स्कॅन करून ऑनलाइन पडताळणी करा</small></div>' +
      '<div id="frQrBox" style="padding:4px;border:1px solid #cbd5e1;border-radius:4px"></div>' +
    '</div>';

  modal.style.display = 'flex';
  setTimeout(function() {
    var qb = document.getElementById('frQrBox');
    if (qb && typeof QRCode !== 'undefined') {
      qb.innerHTML = '';
      try { new QRCode(qb, { text: qrUrl, width: 64, height: 64, correctLevel: QRCode.CorrectLevel.M }); } catch (e) {}
    }
  }, 50);
}

function closeFeeReceiptModal() {
  var m = document.getElementById('feeReceiptModal');
  if (m) m.style.display = 'none';
}

function getCurrentTeacherFeeReceiptOpts() {
  var regNo = (document.getElementById('tch_feesStudent') || {}).value || '';
  if (!regNo) { alert('⚠️ आधी विद्यार्थी निवडा.'); return null; }
  var s = tchRoster.filter(function(x) { return String(x.regNo) === String(regNo); })[0] || {};
  var entries = tchFeesData.filter(function(f) { return String(f.regNo) === String(regNo); });
  var latest = entries[0];
  var paid = latest ? (parseFloat(latest.feePaid) || 0) : 0;
  var opening = latest ? (parseFloat(latest.openingDue) || 0) : 0;
  var pending = Math.max(0, opening + tchTotalFeePerStudent - paid);
  return {
    regNo: regNo,
    studentName: s.fullName || regNo,
    iyatta: currentUser ? currentUser.iyatta : (s.iyatta || ''),
    tukdi: currentUser ? currentUser.tukdi : (s.tukdi || ''),
    acYear: s.acYear || '2026-27',
    openingDue: opening,
    totalFee: tchTotalFeePerStudent,
    feePaid: paid,
    pendingFee: pending,
    dateIso: latest ? (latest.date || '') : salTodayIso(),
    updatedBy: latest ? (latest.updatedBy || currentUser.label || '') : (currentUser ? currentUser.label : ''),
    mobile: s.whatsappMobile || s.alternateMobile || s.contact || ''
  };
}

function tchOpenCurrentFeeReceipt() {
  var opts = getCurrentTeacherFeeReceiptOpts();
  if (opts) openFeeReceiptModal(opts);
}

function tchShareFeeWhatsAppText() {
  var o = getCurrentTeacherFeeReceiptOpts();
  if (!o) return;
  var msg = 'नमस्कार, श्री. गो. से. हायस्कूल, पाचोरा. विद्यार्थी ' + o.studentName + ' (Reg ' + o.regNo + ', ' + (o.acYear || '') + ') यांची जमा फी ₹' + o.feePaid + ' असून शिल्लक बाकी ₹' + o.pendingFee + ' आहे.';
  var mob = String(o.mobile || '').replace(/\D/g, '').slice(-10);
  var url = mob ? ('https://wa.me/91' + mob + '?text=' + encodeURIComponent(msg)) : ('https://wa.me/?text=' + encodeURIComponent(msg));
  window.open(url, '_blank', 'noopener');
}

function pmOpenFeeReceipt() {
  var d = window._lastProfileData || {};
  var pm = window._lastPmFeeSummary;
  if (!pm) { alert('⚠️ आधी फी माहिती Load करा.'); return; }
  openFeeReceiptModal({
    regNo: d.regNo || pm.regNo,
    studentName: d.firstName || d.fullName || pm.regNo,
    iyatta: d.iyatta || '',
    tukdi: d.tukdi || '',
    acYear: pm.acYear || d.acYear || '2026-27',
    openingDue: pm.openingDue,
    totalFee: pm.totalFee,
    feePaid: pm.feePaid,
    pendingFee: pm.pendingFee,
    dateIso: pm.dateIso,
    updatedBy: pm.updatedBy,
    mobile: d.whatsappMobile || d.alternateMobile || d.contact || ''
  });
}

function feeReceiptOpenPrintPdf() {
  var cap = document.getElementById('feeReceiptCapture');
  if (!cap) return;
  var cloneHtml = '<div class="cert-page a4" style="padding:14mm"><div class="fee-receipt-paper">' + cap.innerHTML + '</div></div>';
  closeFeeReceiptModal();
  openCert('🧾 अधिकृत फी पावती', cloneHtml, 'a4', 'FEE');
  setTimeout(function() {
    var qb = document.querySelector('#certContent #frQrBox');
    var o = _currentFeeReceipt || {};
    var verifyBase = getUrl();
    var qrUrl = verifyBase ? (verifyBase + '?action=verify&type=FEE&regNo=' + encodeURIComponent(o.regNo || '')) : ('FEE|' + (o.regNo || ''));
    if (qb && typeof QRCode !== 'undefined') {
      qb.innerHTML = '';
      try { new QRCode(qb, { text: qrUrl, width: 64, height: 64, correctLevel: QRCode.CorrectLevel.M }); } catch (e) {}
    }
  }, 60);
}

function feeReceiptDownloadPng() {
  var cap = document.getElementById('feeReceiptCapture');
  var stEl = document.getElementById('feeReceiptStatus');
  if (!cap || typeof html2canvas === 'undefined') { alert('⚠️ इमेज तयार करणे उपलब्ध नाही.'); return; }
  if (stEl) stEl.textContent = '⏳ पावती इमेज तयार होत आहे...';
  html2canvas(cap, { scale: 2, backgroundColor: '#ffffff', useCORS: true }).then(function(canvas) {
    var a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = 'Fee_Receipt_' + ((_currentFeeReceipt && _currentFeeReceipt.regNo) || 'student') + '.png';
    document.body.appendChild(a);
    a.click();
    setTimeout(function() { a.remove(); }, 300);
    if (stEl) stEl.textContent = '✅ पावती PNG डाउनलोड झाली!';
  });
}

function feeReceiptShareWhatsApp() {
  var cap = document.getElementById('feeReceiptCapture');
  var stEl = document.getElementById('feeReceiptStatus');
  var o = _currentFeeReceipt || {};
  var msg = 'नमस्कार, विद्यार्थी ' + (o.studentName || o.regNo || '') + ' (Reg: ' + (o.regNo || '') + ') यांची अधिकृत फी पावती — जमा: ₹' + (o.feePaid || 0) + ', बाकी: ₹' + (o.pendingFee || 0) + '. — श्री. गो. से. हायस्कूल, पाचोरा';
  if (!cap || typeof html2canvas === 'undefined') {
    var mob0 = String(o.mobile || '').replace(/\D/g, '').slice(-10);
    window.open((mob0 ? 'https://wa.me/91' + mob0 : 'https://wa.me/') + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
    return;
  }
  if (stEl) stEl.textContent = '⏳ पावती इमेज तयार होत आहे...';
  html2canvas(cap, { scale: 2, backgroundColor: '#ffffff', useCORS: true }).then(function(canvas) {
    canvas.toBlob(function(blob) {
      var fileName = 'Fee_Receipt_' + (o.regNo || 'student') + '.png';
      var file = blob ? new File([blob], fileName, { type: 'image/png' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'अधिकृत फी पावती', text: msg }).then(function() {
          if (stEl) stEl.textContent = '✅ शेअर केले!';
        }).catch(function() {});
        return;
      }
      var a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      setTimeout(function() { a.remove(); }, 300);
      var mob = String(o.mobile || '').replace(/\D/g, '').slice(-10);
      window.open((mob ? 'https://wa.me/91' + mob : 'https://wa.me/') + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
      if (stEl) stEl.textContent = '✅ इमेज डाउनलोड झाली व WhatsApp उघडले — डाउनलोड झालेली इमेज जोडून पाठवा.';
    }, 'image/png');
  });
}


