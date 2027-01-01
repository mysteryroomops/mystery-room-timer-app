/**
 * ============================================================================
 * MYSTERY ROOM TIMER APP 3.0 — SHARED ENGINE (Firestore, Cache, Audio, WakeLock)
 * ============================================================================
 */
(function (global) {
  'use strict';

  var CACHE_KEY_CONFIG = 'mr_timer_cached_config_v1';
  var CACHE_KEY_PENDING_LOGS = 'mr_timer_pending_logs_v1';
  var MEDIA_CACHE_NAME = 'mr-timer-media-v1';

  /* --------------------------------------------------------------------------
   * 1. BUILT-IN FALLBACK DEMO CONFIG (Used only before Apps Script URL is set)
   * -------------------------------------------------------------------------- */
  var DEMO_CONFIG = {
    ok: true,
    isDemo: true,
    configVersion: 'demo',
    settings: {
      adminPin: '2026',
      storePin: '1234',
      r2BaseUrl: '',
      logoUrl: '',
      soundEnabledDefault: true,
      sounds: {}
    },
    stores: [
      { storeId: 'PILOT-01', storeName: 'Pilot Store (Demo Mode)', activeRooms: ['Escape From Alcatraz', 'Special Agent'] }
    ],
    rooms: [
      {
        roomId: 'alcatraz',
        roomName: 'Escape From Alcatraz',
        defaultMinutes: 60,
        winCode: '9999',
        codeInputMode: 'NUMERIC',
        backgroundUrl: '',
        introVideoUrl: '',
        winVideoUrl: '',
        failVideoUrl: '',
        enableCamera: false,
        enabledMiniApps: ['PHONE']
      },
      {
        roomId: 'special-agent',
        roomName: 'Special Agent',
        defaultMinutes: 60,
        winCode: 'SPIDER',
        codeInputMode: 'ALPHANUMERIC',
        backgroundUrl: '',
        introVideoUrl: '',
        winVideoUrl: '',
        failVideoUrl: '',
        enableCamera: true,
        enabledMiniApps: ['PHONE']
      }
    ],
    hints: [
      {
        roomId: 'alcatraz', code: '1001', clueType: 'HINT_TEXT', title: 'Cell Block Hint 1',
        mediaUrl: '', textContent: 'Check closely underneath the bunk frame — the inmate carved a 4-digit sequence near the bolt.',
        nextHintCode: '1002', countAsHint: true
      },
      {
        roomId: 'alcatraz', code: '1002', clueType: 'HINT_TEXT', title: 'Cell Block Hint 2 (Chained)',
        mediaUrl: '', textContent: 'Read the carved numbers from bottom to top to open the padlock on the footlocker.',
        nextHintCode: '', countAsHint: true
      },
      {
        roomId: 'alcatraz', code: '2001', clueType: 'VIDEO_CLUE', title: 'Found Footage: Guard Cam #4',
        mediaUrl: '', textContent: 'Recovered security tape from 1962 showing the warden entering the office. (Upload MP4 to R2 to play video here!)',
        nextHintCode: '', countAsHint: false
      },
      {
        roomId: 'special-agent', code: '1111', clueType: 'HINT_TEXT', title: 'Red Notice Hint 1',
        mediaUrl: '', textContent: 'Align the UV passport stamps in chronological order by city.',
        nextHintCode: '2222', countAsHint: true
      },
      {
        roomId: 'special-agent', code: '2222', clueType: 'HINT_TEXT', title: 'Red Notice Hint 2',
        mediaUrl: '', textContent: 'Take the first letter of each city in order to form the briefcase word lock.',
        nextHintCode: '', countAsHint: true
      }
    ],
    phoneScripts: [
      {
        roomId: 'alcatraz', phoneNumber: '5550194', displayNumber: '555-0194',
        contactName: 'Inside Contact (Warden Office)', keywords: ['*'],
        replyText: 'Keep it quiet. Tell me what you found in the cell block (try texting "bunk" or "guard").', priority: 1
      },
      {
        roomId: 'alcatraz', phoneNumber: '5550194', displayNumber: '555-0194',
        contactName: 'Inside Contact (Warden Office)', keywords: ['bunk', 'bed', 'locker'],
        replyText: 'Good eye. The guard shift code is 4-8-2-1. Do not get caught.', priority: 10
      },
      {
        roomId: 'special-agent', phoneNumber: '5550108', displayNumber: '555-0108',
        contactName: 'Interpol Handler', keywords: ['*'],
        replyText: 'Agent, this line is secure. Report any intel on Spider — mention "vault" or "crown" for a file drop.', priority: 1
      },
      {
        roomId: 'special-agent', phoneNumber: '5550108', displayNumber: '555-0108',
        contactName: 'Interpol Handler', keywords: ['vault', 'crown', 'spider'],
        replyText: 'Intel confirmed. Check the cipher key on the dossier — shift each letter forward by 3.', priority: 10
      }
    ],
    quickChats: [
      { role: 'PLAYER', label: 'We need a hint!', text: 'Hi Game Master, we are stuck and could use a hint!' },
      { role: 'PLAYER', label: 'Check a lock', text: 'We think we have the right code for a lock, can you double-check us?' },
      { role: 'PLAYER', label: 'Prop / Tech issue', text: 'Something in the room seems stuck or not working properly.' },
      { role: 'MASTER', label: 'On my way in!', text: 'Hang tight — your Game Master is walking to your room now.' },
      { role: 'MASTER', label: 'Sending a hint', text: 'Sending a clue to your screen right now — check your Clue Inventory!' },
      { role: 'MASTER', label: 'You are super close!', text: 'You are on the exact right track! Double-check the details in front of you.' }
    ]
  };

  /* --------------------------------------------------------------------------
   * 2. CONFIG LOADER (Google Apps Script + Offline localStorage Cache)
   * -------------------------------------------------------------------------- */
  async function loadMasterConfig(forceNetwork) {
    var cfg = global.MR_TIMER_CONFIG || {};
    var url = (cfg.APPS_SCRIPT_URL || '').trim();

    if (!url) {
      return JSON.parse(JSON.stringify(DEMO_CONFIG));
    }

    try {
      var res = await fetch(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=config&t=' + Date.now(), {
        method: 'GET',
        cache: 'no-store'
      });
      var data = await res.json();
      if (data && data.ok) {
        try { localStorage.setItem(CACHE_KEY_CONFIG, JSON.stringify(data)); } catch (e) {}
        return data;
      }
    } catch (err) {
      console.warn('[MRTimer] Network config fetch failed, checking local cache:', err);
    }

    if (!forceNetwork) {
      try {
        var cached = localStorage.getItem(CACHE_KEY_CONFIG);
        if (cached) {
          var parsed = JSON.parse(cached);
          parsed.fromCache = true;
          return parsed;
        }
      } catch (e) {}
    }

    return JSON.parse(JSON.stringify(DEMO_CONFIG));
  }

  /* --------------------------------------------------------------------------
   * 3. REAL-TIME SYNC ENGINE (Firebase Firestore + Local Fallback)
   * -------------------------------------------------------------------------- */
  var _db = null;
  var _usingLocalFallback = false;

  function initRealtime() {
    if (_db || _usingLocalFallback) return { db: _db, isLocal: _usingLocalFallback };
    var cfg = (global.MR_TIMER_CONFIG && global.MR_TIMER_CONFIG.FIREBASE_CONFIG) || {};
    if (cfg.apiKey && cfg.projectId && global.firebase && global.firebase.firestore) {
      try {
        if (!global.firebase.apps.length) {
          global.firebase.initializeApp(cfg);
        }
        _db = global.firebase.firestore();
        return { db: _db, isLocal: false };
      } catch (e) {
        console.warn('[MRTimer] Firebase init failed, using local demo sync:', e);
      }
    }
    _usingLocalFallback = true;
    return { db: null, isLocal: true };
  }

  function createFreshRoomState(room) {
    return {
      sessionId: 'sess_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
      roomId: room ? room.roomId : '',
      roomName: room ? room.roomName : '',
      status: 'STANDBY', // STANDBY | INTRO | ACTIVE | PAUSED | ESCAPED | FAILED
      defaultMinutes: (room && room.defaultMinutes) ? Number(room.defaultMinutes) : 60,
      bonusSeconds: 0,
      startedAtMs: null,
      pausedAtMs: null,
      totalPausedMs: 0,
      endedAtMs: null,
      introSkipped: false,
      winMethod: '',
      unlockedHints: [],
      discoveries: [],
      chatMessages: [],
      unreadForMaster: 0,
      unreadForPlayer: 0,
      lastPlayerPingMs: null,
      gmResponseTimesSec: [],
      gmContactCount: 0,
      phoneThreads: {},
      loggedToSheets: false,
      updatedAtMs: Date.now()
    };
  }

  function localRoomKey(storeId, roomId) {
    return 'mr_timer_room_' + storeId + '__' + roomId;
  }

  function subscribeRoom(storeId, roomId, roomMeta, onChange) {
    var rt = initRealtime();
    if (!rt.isLocal && rt.db) {
      var ref = rt.db.collection('stores').doc(storeId).collection('rooms').doc(roomId);
      return ref.onSnapshot(function (snap) {
        if (snap.exists) {
          onChange(snap.data(), true);
        } else {
          onChange(createFreshRoomState(roomMeta), false);
        }
      }, function (err) {
        console.error('[MRTimer] Firestore listen error:', err);
      });
    }

    // Local demo fallback (syncs across browser tabs on same device via storage event!)
    var key = localRoomKey(storeId, roomId);
    function emitLocal() {
      try {
        var raw = localStorage.getItem(key);
        if (raw) { onChange(JSON.parse(raw), true); return; }
      } catch (e) {}
      onChange(createFreshRoomState(roomMeta), false);
    }
    emitLocal();
    function onStorage(ev) {
      if (ev.key === key) emitLocal();
    }
    global.addEventListener('storage', onStorage);
    var interval = setInterval(emitLocal, 1500);
    return function unsubscribe() {
      global.removeEventListener('storage', onStorage);
      clearInterval(interval);
    };
  }

  async function saveRoomState(storeId, roomId, stateObj) {
    stateObj.updatedAtMs = Date.now();
    var rt = initRealtime();
    if (!rt.isLocal && rt.db) {
      var ref = rt.db.collection('stores').doc(storeId).collection('rooms').doc(roomId);
      await ref.set(stateObj, { merge: false });
      return;
    }
    var key = localRoomKey(storeId, roomId);
    try { localStorage.setItem(key, JSON.stringify(stateObj)); } catch (e) {}
  }

  async function updateRoomFields(storeId, roomId, partialObj) {
    partialObj.updatedAtMs = Date.now();
    var rt = initRealtime();
    if (!rt.isLocal && rt.db) {
      var ref = rt.db.collection('stores').doc(storeId).collection('rooms').doc(roomId);
      await ref.set(partialObj, { merge: true });
      return;
    }
    var key = localRoomKey(storeId, roomId);
    var current = {};
    try {
      var raw = localStorage.getItem(key);
      if (raw) current = JSON.parse(raw);
    } catch (e) {}
    var merged = Object.assign({}, current, partialObj);
    try { localStorage.setItem(key, JSON.stringify(merged)); } catch (e) {}
  }

  /* --------------------------------------------------------------------------
   * 4. TIMER MATH (Timestamp-Based — Zero Drift, Zero Per-Second DB Writes!)
   * -------------------------------------------------------------------------- */
  function computeTimerSnapshot(state, nowMs) {
    nowMs = nowMs || Date.now();
    var totalAllowedSec = Math.max(60, (Number(state.defaultMinutes) || 60) * 60 + (Number(state.bonusSeconds) || 0));

    if (!state.startedAtMs || state.status === 'STANDBY' || state.status === 'INTRO') {
      return {
        totalAllowedSec: totalAllowedSec,
        elapsedSec: 0,
        remainingSec: totalAllowedSec,
        formatted: formatClock(totalAllowedSec),
        isExpired: false
      };
    }

    var effectiveEnd = nowMs;
    if (state.status === 'PAUSED' && state.pausedAtMs) {
      effectiveEnd = state.pausedAtMs;
    } else if ((state.status === 'ESCAPED' || state.status === 'FAILED') && state.endedAtMs) {
      effectiveEnd = state.endedAtMs;
    }

    var elapsedMs = Math.max(0, effectiveEnd - state.startedAtMs - (Number(state.totalPausedMs) || 0));
    var elapsedSec = Math.floor(elapsedMs / 1000);
    var remainingSec = Math.max(0, totalAllowedSec - elapsedSec);

    return {
      totalAllowedSec: totalAllowedSec,
      elapsedSec: elapsedSec,
      remainingSec: remainingSec,
      formatted: formatClock(remainingSec),
      isExpired: remainingSec <= 0 && state.status === 'ACTIVE'
    };
  }

  function formatClock(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  /* --------------------------------------------------------------------------
   * 5. LOCAL VIDEO / MEDIA CACHE (Cache API for Instant Zero-Buffer Playback)
   * -------------------------------------------------------------------------- */
  var _blobCache = {};

  async function precacheMediaUrls(urls, onProgress) {
    var clean = (urls || []).filter(function (u) { return u && /^https?:\/\//i.test(u); });
    if (!clean.length || !('caches' in global)) {
      if (onProgress) onProgress(clean.length, clean.length);
      return;
    }
    var cache = await caches.open(MEDIA_CACHE_NAME);
    var done = 0;
    for (var i = 0; i < clean.length; i++) {
      var u = clean[i];
      try {
        var match = await cache.match(u);
        if (!match) {
          var resp = await fetch(u, { mode: 'cors' });
          if (resp && resp.ok) {
            await cache.put(u, resp.clone());
          }
        }
      } catch (e) {
        console.warn('[MRTimer] Could not cache media URL:', u, e);
      }
      done++;
      if (onProgress) onProgress(done, clean.length);
    }
  }

  async function resolveCachedMediaUrl(url) {
    if (!url) return '';
    if (_blobCache[url]) return _blobCache[url];
    if ('caches' in global) {
      try {
        var cache = await caches.open(MEDIA_CACHE_NAME);
        var match = await cache.match(url);
        if (match) {
          var blob = await match.blob();
          var objUrl = URL.createObjectURL(blob);
          _blobCache[url] = objUrl;
          return objUrl;
        }
      } catch (e) {}
    }
    return url;
  }

  /* --------------------------------------------------------------------------
   * 6. WAKE LOCK MANAGER (Keeps Android Tablet Screen Awake!)
   * -------------------------------------------------------------------------- */
  var _wakeLock = null;
  var _wakeActive = false;

  async function enableWakeLock() {
    _wakeActive = true;
    if ('wakeLock' in navigator) {
      try {
        _wakeLock = await navigator.wakeLock.request('screen');
        _wakeLock.addEventListener('release', function () {
          _wakeLock = null;
        });
      } catch (e) {
        console.warn('[MRTimer] WakeLock request note:', e.message);
      }
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (_wakeActive && document.visibilityState === 'visible' && !_wakeLock) {
      enableWakeLock();
    }
  });

  /* --------------------------------------------------------------------------
   * 7. SOUND ENGINE (Custom MP3 URLs + Built-In Web Audio Synthesized Chimes)
   * -------------------------------------------------------------------------- */
  var _audioCtx = null;
  var _soundEnabled = true;
  var _customSoundUrls = {};

  function unlockAudio() {
    try {
      var Ctx = global.AudioContext || global.webkitAudioContext;
      if (Ctx && !_audioCtx) _audioCtx = new Ctx();
      if (_audioCtx && _audioCtx.state === 'suspended') _audioCtx.resume();
    } catch (e) {}
  }

  function configureSounds(enabled, soundUrls) {
    _soundEnabled = enabled !== false;
    _customSoundUrls = soundUrls || {};
  }

  function setSoundEnabled(enabled) {
    _soundEnabled = Boolean(enabled);
  }

  function playSound(name) {
    if (!_soundEnabled) return;
    unlockAudio();

    var customUrl = _customSoundUrls[name];
    if (customUrl) {
      try {
        var a = new Audio(customUrl);
        a.play().catch(function () { playSynth_(name); });
        return;
      } catch (e) {}
    }
    playSynth_(name);
  }

  function playSynth_(name) {
    if (!_audioCtx) return;
    var now = _audioCtx.currentTime;
    function tone(freq, start, dur, type, vol) {
      var osc = _audioCtx.createOscillator();
      var gain = _audioCtx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.exponentialRampToValueAtTime(vol || 0.22, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(_audioCtx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    }

    if (name === 'warn5Min') {
      tone(523.25, 0, 0.28, 'triangle', 0.22);
      tone(659.25, 0.22, 0.35, 'triangle', 0.22);
    } else if (name === 'warn1Min') {
      tone(880, 0, 0.18, 'sawtooth', 0.18);
      tone(880, 0.22, 0.18, 'sawtooth', 0.18);
      tone(1046.5, 0.44, 0.35, 'sawtooth', 0.22);
    } else if (name === 'hint') {
      tone(587.33, 0, 0.14, 'sine', 0.2);
      tone(880, 0.12, 0.28, 'sine', 0.22);
    } else if (name === 'chat') {
      tone(660, 0, 0.12, 'sine', 0.18);
      tone(990, 0.1, 0.18, 'sine', 0.18);
    } else if (name === 'gmBell') {
      tone(1046.5, 0, 0.22, 'triangle', 0.28);
      tone(1318.5, 0.16, 0.3, 'triangle', 0.28);
      tone(1046.5, 0.38, 0.35, 'triangle', 0.24);
    } else if (name === 'win') {
      tone(523.25, 0, 0.18, 'triangle', 0.25);
      tone(659.25, 0.16, 0.18, 'triangle', 0.25);
      tone(783.99, 0.32, 0.18, 'triangle', 0.25);
      tone(1046.5, 0.48, 0.55, 'triangle', 0.28);
    } else if (name === 'fail') {
      tone(311.13, 0, 0.32, 'sawtooth', 0.18);
      tone(277.18, 0.3, 0.32, 'sawtooth', 0.18);
      tone(233.08, 0.6, 0.65, 'sawtooth', 0.2);
    } else if (name === 'key') {
      tone(440, 0, 0.04, 'sine', 0.06);
    } else if (name === 'error') {
      tone(196, 0, 0.18, 'square', 0.14);
    }
  }

  /* --------------------------------------------------------------------------
   * 8. GAME ANALYTICS LOGGER (Posts to Google Sheets + Offline Retry Queue)
   * -------------------------------------------------------------------------- */
  function buildAnalyticsPayload(store, room, state) {
    var snap = computeTimerSnapshot(state, state.endedAtMs || Date.now());
    var hintsArr = (state.unlockedHints || []).filter(function (h) { return h.countAsHint !== false; });
    var mediaArr = (state.unlockedHints || []).filter(function (h) { return h.countAsHint === false; });
    var respTimes = state.gmResponseTimesSec || [];
    var avgResp = respTimes.length
      ? Math.round(respTimes.reduce(function (a, b) { return a + b; }, 0) / respTimes.length)
      : 0;

    return {
      logId: 'MR-' + state.sessionId,
      storeId: store ? store.storeId : '',
      storeName: store ? store.storeName : '',
      roomId: room ? room.roomId : state.roomId,
      roomName: room ? room.roomName : state.roomName,
      outcome: state.status,
      defaultMinutes: state.defaultMinutes || 60,
      bonusMinutesAdded: Math.round((Number(state.bonusSeconds) || 0) / 60),
      timeTakenSec: snap.elapsedSec,
      timeRemainingSec: snap.remainingSec,
      hintsUsed: hintsArr.length,
      hintCodesUsed: hintsArr.map(function (h) { return h.code + ' (' + h.title + ')'; }),
      mediaCluesTriggered: mediaArr.map(function (m) { return m.code + ' (' + m.title + ')'; }),
      gmContactCount: Number(state.gmContactCount) || 0,
      avgGmResponseSec: avgResp,
      introSkipped: Boolean(state.introSkipped),
      winMethod: state.winMethod || '',
      chatMessageCount: (state.chatMessages || []).length
    };
  }

  async function logCompletedGame(logPayload) {
    var cfg = global.MR_TIMER_CONFIG || {};
    var url = (cfg.APPS_SCRIPT_URL || '').trim();
    if (!url) return false;

    try {
      await fetch(url, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'log_game', log: logPayload })
      });
      return true;
    } catch (err) {
      queuePendingLog_(logPayload);
      return false;
    }
  }

  function queuePendingLog_(logPayload) {
    try {
      var list = JSON.parse(localStorage.getItem(CACHE_KEY_PENDING_LOGS) || '[]');
      list.push(logPayload);
      localStorage.setItem(CACHE_KEY_PENDING_LOGS, JSON.stringify(list));
    } catch (e) {}
  }

  async function flushPendingLogs() {
    var cfg = global.MR_TIMER_CONFIG || {};
    var url = (cfg.APPS_SCRIPT_URL || '').trim();
    if (!url || !navigator.onLine) return;
    try {
      var list = JSON.parse(localStorage.getItem(CACHE_KEY_PENDING_LOGS) || '[]');
      if (!list.length) return;
      var remaining = [];
      for (var i = 0; i < list.length; i++) {
        try {
          await fetch(url, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'log_game', log: list[i] })
          });
        } catch (e) {
          remaining.push(list[i]);
        }
      }
      localStorage.setItem(CACHE_KEY_PENDING_LOGS, JSON.stringify(remaining));
    } catch (e) {}
  }

  global.addEventListener('online', flushPendingLogs);

  /* --------------------------------------------------------------------------
   * 9. UTILITY HELPERS
   * -------------------------------------------------------------------------- */
  function normalizePhone(val) {
    return String(val || '').replace(/[^0-9]/g, '');
  }

  function findPhoneAutoReply(scripts, roomId, phoneNum, messageText) {
    var normNum = normalizePhone(phoneNum);
    var msgLower = String(messageText || '').toLowerCase();
    var matching = (scripts || []).filter(function (s) {
      return s.roomId === roomId && normalizePhone(s.phoneNumber) === normNum;
    });
    if (!matching.length) return null;

    // Sort highest priority first so specific keyword rules beat wildcard '*'
    matching.sort(function (a, b) { return (b.priority || 1) - (a.priority || 1); });

    for (var i = 0; i < matching.length; i++) {
      var rule = matching[i];
      var kws = rule.keywords || [];
      for (var k = 0; k < kws.length; k++) {
        if (kws[k] === '*' || (kws[k] && msgLower.indexOf(kws[k]) >= 0)) {
          return {
            contactName: rule.contactName,
            displayNumber: rule.displayNumber || phoneNum,
            replyText: rule.replyText
          };
        }
      }
    }
    return {
      contactName: matching[0].contactName,
      displayNumber: matching[0].displayNumber || phoneNum,
      replyText: 'Message received. Stand by.'
    };
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* --------------------------------------------------------------------------
   * 10. FREE ON-THE-FLY TRANSLATION (Apps Script LanguageApp.translate)
   * -------------------------------------------------------------------------- */
  var _translationCache = {};

  async function translateTexts(texts, targetLang, sourceLang) {
    var tgt = String(targetLang || 'en').trim().toLowerCase();
    var src = String(sourceLang || '').trim().toLowerCase();
    var list = Array.isArray(texts) ? texts : [texts];
    if (!list.length || (tgt === 'en' && (!src || src === 'en'))) return list.slice();

    var results = new Array(list.length);
    var missingIdx = [];
    var missingTexts = [];

    for (var i = 0; i < list.length; i++) {
      var raw = String(list[i] || '');
      if (!raw.trim()) {
        results[i] = raw;
        continue;
      }
      var cKey = src + '|' + tgt + '|' + raw;
      if (_translationCache[cKey] !== undefined) {
        results[i] = _translationCache[cKey];
      } else {
        missingIdx.push(i);
        missingTexts.push(raw);
      }
    }

    if (!missingTexts.length) return results;

    var cfg = global.MR_TIMER_CONFIG || {};
    var url = (cfg.APPS_SCRIPT_URL || '').trim();
    if (!url || url.indexOf('PASTE_YOUR_') >= 0) {
      for (var k = 0; k < missingIdx.length; k++) results[missingIdx[k]] = missingTexts[k];
      return results;
    }

    try {
      var resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'translate_batch', texts: missingTexts, target: tgt, source: src })
      });
      var data = await resp.json();
      if (data && data.ok && Array.isArray(data.translations)) {
        for (var j = 0; j < missingIdx.length; j++) {
          var tr = data.translations[j] !== undefined ? String(data.translations[j]) : missingTexts[j];
          results[missingIdx[j]] = tr;
          _translationCache[src + '|' + tgt + '|' + missingTexts[j]] = tr;
        }
        return results;
      }
    } catch (e) {
      console.warn('[MRTimer] Translation request failed, falling back to original text:', e);
    }

    for (var m = 0; m < missingIdx.length; m++) results[missingIdx[m]] = missingTexts[m];
    return results;
  }

  global.MRTimer = {
    loadMasterConfig: loadMasterConfig,
    initRealtime: initRealtime,
    createFreshRoomState: createFreshRoomState,
    subscribeRoom: subscribeRoom,
    saveRoomState: saveRoomState,
    updateRoomFields: updateRoomFields,
    computeTimerSnapshot: computeTimerSnapshot,
    formatClock: formatClock,
    precacheMediaUrls: precacheMediaUrls,
    resolveCachedMediaUrl: resolveCachedMediaUrl,
    enableWakeLock: enableWakeLock,
    unlockAudio: unlockAudio,
    configureSounds: configureSounds,
    setSoundEnabled: setSoundEnabled,
    playSound: playSound,
    buildAnalyticsPayload: buildAnalyticsPayload,
    logCompletedGame: logCompletedGame,
    flushPendingLogs: flushPendingLogs,
    normalizePhone: normalizePhone,
    findPhoneAutoReply: findPhoneAutoReply,
    escapeHtml: escapeHtml,
    translateTexts: translateTexts
  };
})(window);
