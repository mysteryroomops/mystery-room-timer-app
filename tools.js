/**
 * ============================================================================
 * MYSTERY ROOM TIMER APP 3.0 — MODULAR ROOM TOOLS ENGINE (v1.1)
 * ============================================================================
 * Powers:
 *  1. QR Evidence Scanner (inside existing Forensic Decoder Camera)
 *  2. Secret Radio / Frequency Tuner (Web Audio static + Sheet stations)
 *  3. Classified Terminal / Case Database (In-App Keyboard lookup)
 *  4. Interactive Cipher & Codebreaker Kit (Caesar Wheel + Morse + NATO)
 *  5. Multi-Cam Security Monitor (CCTV with unlockable feeds)
 *  6. Audio Lab / Voice Unscrambler (Reverse + Speed 0.5x–2.0x)
 *  7. Interactive Blueprint / Map Pin-Drop
 *  8. Safe-Cracker Rotary / Tilt Dial
 * ============================================================================
 */
(function (global) {
  'use strict';

  var HOST = {
    getConfig: function () { return global.MASTER_CONFIG || {}; },
    getRoom: function () { return global.CURRENT_ROOM || {}; },
    getState: function () { return global.ROOM_STATE || {}; },
    openKb: function (ph, init, cb, lbl, num) { if (global.openInAppKb) global.openInAppKb(ph, init, cb, lbl, num); },
    submitCode: function (code) { if (global.submitCode) global.submitCode(code); },
    closeCamera: function () { if (global.closeCameraModal) global.closeCameraModal(); },
    recordDiscovery: function (entry) { if (global.recordToolDiscovery) global.recordToolDiscovery(entry); }
  };

  /* ==========================================================================
   * 1. QR EVIDENCE SCANNER (Plugs into existing #cameraPreview)
   * ========================================================================== */
  var _qrTimer = null;
  var _qrCanvas = null;
  var _qrCtx = null;
  var _qrDetector = null;
  var _qrLastCode = '';
  var _qrLastTs = 0;

  function startQrScan() {
    stopQrScan();
    var vid = document.getElementById('cameraPreview');
    var status = document.getElementById('cameraStatus');
    if (!vid) return;

    if ('BarcodeDetector' in global) {
      try { _qrDetector = new global.BarcodeDetector({ formats: ['qr_code', 'code_128', 'ean_13'] }); } catch (e) { _qrDetector = null; }
    }
    if (!_qrCanvas) {
      _qrCanvas = document.createElement('canvas');
      _qrCtx = _qrCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (status) status.textContent = 'QR Scanner active — hold any prop QR code steady inside the frame...';

    _qrTimer = setInterval(async function () {
      if (!vid || vid.readyState < 2 || !vid.videoWidth) return;
      var codeText = '';
      if (_qrDetector) {
        try {
          var found = await _qrDetector.detect(vid);
          if (found && found.length && found[0].rawValue) codeText = String(found[0].rawValue).trim();
        } catch (e) {}
      }
      if (!codeText && global.jsQR) {
        try {
          var w = Math.min(480, vid.videoWidth);
          var h = Math.round(vid.videoHeight * (w / vid.videoWidth));
          _qrCanvas.width = w;
          _qrCanvas.height = h;
          _qrCtx.drawImage(vid, 0, 0, w, h);
          var imgData = _qrCtx.getImageData(0, 0, w, h);
          var decoded = global.jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
          if (decoded && decoded.data) codeText = String(decoded.data).trim();
        } catch (e) {}
      }

      if (codeText) {
        var now = Date.now();
        if (codeText === _qrLastCode && now - _qrLastTs < 3000) return;
        _qrLastCode = codeText;
        _qrLastTs = now;
        stopQrScan();
        if (global.MRTimer) global.MRTimer.playSound('hint');
        if (status) status.textContent = 'QR Detected: ' + codeText;
        HOST.closeCamera();
        HOST.submitCode(codeText);
      }
    }, 320);
  }

  function stopQrScan() {
    if (_qrTimer) {
      clearInterval(_qrTimer);
      _qrTimer = null;
    }
  }

  /* ==========================================================================
   * SHARED TOOL MODAL SHELL (Renders any of the 7 mini-apps cleanly!)
   * ========================================================================== */
  var _activeCleanup = null;

  function openToolShell(title, htmlContent, onMount, onClose) {
    closeToolShell();
    var modal = document.getElementById('genericToolModal');
    var titleEl = document.getElementById('genericToolTitle');
    var bodyEl = document.getElementById('genericToolBody');
    if (!modal || !titleEl || !bodyEl) return;

    titleEl.textContent = title;
    bodyEl.innerHTML = htmlContent;
    _activeCleanup = onClose || null;
    modal.classList.add('open');
    if (onMount) onMount(bodyEl);
  }

  function closeToolShell() {
    if (_activeCleanup) {
      try { _activeCleanup(); } catch (e) {}
      _activeCleanup = null;
    }
    var modal = document.getElementById('genericToolModal');
    if (modal) modal.classList.remove('open');
  }

  /* ==========================================================================
   * 2. SECRET RADIO / FREQUENCY TUNER (Live Web Audio Static + Sheet Stations)
   * ========================================================================== */
  function openRadioTool() {
    var room = HOST.getRoom();
    var cfg = HOST.getConfig();
    var stations = (cfg.radioStations || []).filter(function (s) { return s.roomId === room.roomId; });
    if (!stations.length) {
      stations = [
        { frequency: 104.7, stationName: 'Emergency Broadcast (Demo)', audioUrl: '', transcript: 'Signal locked at 104.7 MHz: "The spare key is taped behind the third pipe on the left."' }
      ];
    }

    var html =
      '<div style="background:#0d0d11;border:1px solid var(--border);border-radius:16px;padding:22px;display:flex;flex-direction:column;gap:16px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px;">' +
          '<div><div style="font-size:0.75rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.1em;">FM Band Receiver</div>' +
          '<div id="radioFreqReadout" style="font-family:\'Bricolage Grotesque\',sans-serif;font-size:3rem;font-weight:800;color:#ff555c;font-variant-numeric:tabular-nums;">88.0 MHz</div></div>' +
          '<div id="radioSignalPill" style="padding:6px 14px;border-radius:999px;background:#22222b;font-size:0.82rem;font-weight:700;color:var(--muted);">NO SIGNAL (STATIC)</div>' +
        '</div>' +
        '<input id="radioSlider" type="range" min="875" max="1080" step="1" value="880" style="width:100%;accent-color:#c81e25;height:36px;cursor:pointer;" />' +
        '<div style="display:flex;justify-content:space-between;font-size:0.76rem;color:var(--muted);"><span>87.5</span><span>92.0</span><span>96.0</span><span>100.0</span><span>104.0</span><span>108.0 MHz</span></div>' +
        '<div style="display:flex;gap:10px;align-items:center;">' +
          '<button id="radioPowerBtn" class="btn-sm crimson" style="padding:10px 18px;font-size:0.9rem;">🔊 Turn Radio On</button>' +
          '<button class="btn-sm" onclick="MRTools._nudgeRadio(-1)">-0.1</button>' +
          '<button class="btn-sm" onclick="MRTools._nudgeRadio(1)">+0.1</button>' +
        '</div>' +
        '<div id="radioTranscriptBox" style="min-height:90px;background:#15151b;border:1px solid var(--border);border-radius:12px;padding:14px;font-size:0.95rem;line-height:1.5;color:#d6d6e2;">Turn the radio on and slide the frequency dial to search for hidden transmissions...</div>' +
        '<audio id="radioAudioEl" style="display:none;" loop></audio>' +
      '</div>';

    var audioCtx = null;
    var noiseNode = null;
    var noiseGain = null;
    var isOn = false;
    var activeStationUrl = '';

    function stopRadioAudio() {
      isOn = false;
      try { if (noiseNode) noiseNode.stop(); } catch (e) {}
      noiseNode = null;
      if (audioCtx) { try { audioCtx.close(); } catch (e) {} audioCtx = null; }
      var a = document.getElementById('radioAudioEl');
      if (a) { a.pause(); a.removeAttribute('src'); }
    }

    function updateDial() {
      var sl = document.getElementById('radioSlider');
      if (!sl) return;
      var freq = Number(sl.value) / 10;
      document.getElementById('radioFreqReadout').textContent = freq.toFixed(1) + ' MHz';

      var best = null;
      var minDiff = 999;
      stations.forEach(function (st) {
        var d = Math.abs(Number(st.frequency) - freq);
        if (d < minDiff) { minDiff = d; best = st; }
      });

      var pill = document.getElementById('radioSignalPill');
      var box = document.getElementById('radioTranscriptBox');
      var aEl = document.getElementById('radioAudioEl');

      if (!isOn) {
        pill.textContent = 'RADIO OFF';
        pill.style.background = '#22222b';
        pill.style.color = '#9f9fb0';
        return;
      }

      if (best && minDiff <= 0.15) {
        pill.textContent = '● SIGNAL LOCKED: ' + (best.stationName || 'TRANSMISSION');
        pill.style.background = 'rgba(34,197,94,0.22)';
        pill.style.color = '#86efac';
        box.textContent = best.transcript || ('Receiving clear transmission on ' + freq.toFixed(1) + ' MHz...');
        if (noiseGain) noiseGain.gain.value = 0.01;
        if (best.audioUrl && activeStationUrl !== best.audioUrl) {
          activeStationUrl = best.audioUrl;
          aEl.src = best.audioUrl;
          aEl.play().catch(function () {});
        }
        HOST.recordDiscovery({
          id: 'radio_' + Number(best.frequency).toFixed(1),
          toolName: 'Radio Tuner',
          title: Number(best.frequency).toFixed(1) + ' MHz — ' + (best.stationName || 'Transmission'),
          textContent: best.transcript || ('Clear transmission locked on ' + Number(best.frequency).toFixed(1) + ' MHz.'),
          mediaUrl: best.audioUrl || '',
          mediaType: best.audioUrl ? 'AUDIO' : ''
        });
      } else {
        pill.textContent = minDiff <= 0.6 ? 'WEAK SIGNAL...' : 'STATIC';
        pill.style.background = minDiff <= 0.6 ? 'rgba(245,158,11,0.22)' : '#22222b';
        pill.style.color = minDiff <= 0.6 ? '#fde68a' : '#9f9fb0';
        box.textContent = minDiff <= 0.6 ? 'You hear faint voices through the static... fine-tune the dial!' : 'Static... keep scanning the FM band.';
        if (noiseGain) noiseGain.gain.value = minDiff <= 0.6 ? 0.06 : 0.12;
        if (activeStationUrl) {
          activeStationUrl = '';
          aEl.pause();
        }
      }
    }

    global.MRTools._nudgeRadio = function (delta) {
      var sl = document.getElementById('radioSlider');
      if (!sl) return;
      sl.value = Math.max(875, Math.min(1080, Number(sl.value) + delta));
      updateDial();
    };

    openToolShell('📻 Secret Radio Tuner', html, function () {
      if (global.setAmbientDuck) global.setAmbientDuck(true);
      var sl = document.getElementById('radioSlider');
      var btn = document.getElementById('radioPowerBtn');
      sl.addEventListener('input', updateDial);
      btn.addEventListener('click', function () {
        if (isOn) {
          stopRadioAudio();
          btn.textContent = '🔊 Turn Radio On';
          updateDial();
          return;
        }
        isOn = true;
        btn.textContent = '🔇 Turn Radio Off';
        try {
          var Ctx = global.AudioContext || global.webkitAudioContext;
          audioCtx = new Ctx();
          var buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
          var data = buf.getChannelData(0);
          for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
          noiseNode = audioCtx.createBufferSource();
          noiseNode.buffer = buf;
          noiseNode.loop = true;
          noiseGain = audioCtx.createGain();
          noiseGain.gain.value = 0.12;
          noiseNode.connect(noiseGain);
          noiseGain.connect(audioCtx.destination);
          noiseNode.start();
        } catch (e) {}
        updateDial();
      });
    }, function () {
      stopRadioAudio();
      if (global.setAmbientDuck) global.setAmbientDuck(false);
    });
  }

  /* ==========================================================================
   * 3. CLASSIFIED TERMINAL / CASE DATABASE (Branching, Aliases, Custom Welcome/Error)
   * ========================================================================== */
  var _termSessionState = {};

  function openTerminalTool() {
    var room = HOST.getRoom();
    var cfg = HOST.getConfig();
    var st = HOST.getState();
    var sessKey = (st.sessionId || 'default') + '__' + (room.roomId || 'room');
    if (!_termSessionState[sessKey]) {
      _termSessionState[sessKey] = { unlocked: {}, log: '' };
    }
    var termMem = _termSessionState[sessKey];

    var allRoomEntries = (cfg.terminalFiles || []).filter(function (f) { return f.roomId === room.roomId; });

    function getKeys(entry) {
      if (Array.isArray(entry.accessKeys) && entry.accessKeys.length) return entry.accessKeys;
      return String(entry.accessKey || '').split(',').map(function (s) { return s.trim().toUpperCase(); }).filter(Boolean);
    }
    function getReqs(entry) {
      if (Array.isArray(entry.requiredSteps) && entry.requiredSteps.length) return entry.requiredSteps;
      return String(entry.requiredStep || '').split(',').map(function (s) { return s.trim().toUpperCase(); }).filter(Boolean);
    }

    var welcomeOverride = allRoomEntries.find(function (f) { return getKeys(f).indexOf('_WELCOME') >= 0; });
    var errorOverride = allRoomEntries.find(function (f) { return getKeys(f).indexOf('_ERROR') >= 0; });
    var files = allRoomEntries.filter(function (f) {
      var ks = getKeys(f);
      return ks.indexOf('_WELCOME') < 0 && ks.indexOf('_ERROR') < 0;
    });

    var welcomeText = (welcomeOverride && welcomeOverride.contentText) ||
      (cfg.settings && cfg.settings.terminalWelcomeText) ||
      '> READY.\n> ENTER COMMAND OR ACCESS KEY TO CONTINUE.';
    var defaultErrorText = (errorOverride && errorOverride.contentText) ||
      (cfg.settings && cfg.settings.terminalErrorText) ||
      '[ACCESS DENIED] COMMAND NOT RECOGNIZED OR LOCKED.';

    if (!termMem.log) {
      termMem.log = welcomeText;
    }

    var html =
      '<div style="background:#050a06;border:1px solid #1e4620;border-radius:14px;padding:16px;font-family:monospace;color:#4ade80;display:flex;flex-direction:column;gap:12px;flex:1;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;font-size:0.78rem;opacity:0.82;">' +
          '<span>MYSTERY ROOM SECURE TERMINAL v3.2</span>' +
          '<button class="btn-sm" style="padding:4px 10px;font-size:0.74rem;font-family:\'Sora\',sans-serif;" onclick="MRTools._clearTerminal()">Clear Screen</button>' +
        '</div>' +
        '<div id="termOutput" style="flex:1;min-height:200px;max-height:340px;overflow-y:auto;white-space:pre-wrap;line-height:1.55;font-size:0.94rem;background:#020503;padding:14px;border-radius:10px;border:1px solid #163318;"></div>' +
        '<div id="termMediaSlot"></div>' +
        '<button class="btn-sm crimson" style="align-self:flex-start;padding:12px 20px;font-family:\'Sora\',sans-serif;" onclick="MRTools._promptTerminal()">⌨️ Enter Command / Access Key</button>' +
      '</div>';

    global.MRTools._clearTerminal = function () {
      termMem.log = welcomeText;
      var out = document.getElementById('termOutput');
      var slot = document.getElementById('termMediaSlot');
      if (out) out.textContent = termMem.log;
      if (slot) slot.innerHTML = '';
    };

    global.MRTools._expandTermImage = function (url) {
      var ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;z-index:160;background:rgba(0,0,0,0.94);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:18px;gap:12px;';
      ov.innerHTML = '<img src="' + global.MRTimer.escapeHtml(url) + '" style="max-width:96vw;max-height:82vh;object-fit:contain;border-radius:10px;" />' +
        '<button class="close-btn" style="padding:10px 24px;">Close Full View</button>';
      ov.onclick = function () { document.body.removeChild(ov); };
      document.body.appendChild(ov);
    };

    global.MRTools._promptTerminal = function () {
      HOST.openKb('Enter command or access key...', '', function (val) {
        var key = String(val || '').trim().toUpperCase();
        if (!key) return;
        var out = document.getElementById('termOutput');
        var slot = document.getElementById('termMediaSlot');

        var match = files.find(function (f) { return getKeys(f).indexOf(key) >= 0; });
        if (!match) {
          if (global.MRTimer) global.MRTimer.playSound('error');
          termMem.log += '\n\n> ' + key + '\n' + defaultErrorText;
          out.textContent = termMem.log;
          out.scrollTop = out.scrollHeight;
          return;
        }

        // Check branching prerequisites (Required_Step)
        var reqs = getReqs(match);
        var missingReq = reqs.some(function (r) { return !termMem.unlocked[r]; });
        if (missingReq) {
          if (global.MRTimer) global.MRTimer.playSound('error');
          var lockMsg = match.lockedMessage || defaultErrorText;
          termMem.log += '\n\n> ' + key + '\n' + lockMsg;
          out.textContent = termMem.log;
          out.scrollTop = out.scrollHeight;
          return;
        }

        // Mark all aliases of this entry as unlocked for downstream branches!
        getKeys(match).forEach(function (k) { termMem.unlocked[k] = true; });
        if (global.MRTimer) global.MRTimer.playSound('hint');

        var headerLine = match.fileTitle ? ('[' + match.fileTitle + ']\n----------------------------------------\n') : '';
        termMem.log += '\n\n> ' + key + '\n' + headerLine + (match.contentText || '');
        out.textContent = termMem.log;
        out.scrollTop = out.scrollHeight;

        HOST.recordDiscovery({
          id: 'term_' + (getKeys(match)[0] || key),
          toolName: 'Terminal',
          title: match.fileTitle ? (key + ' — ' + match.fileTitle) : ('Command: ' + key),
          textContent: match.contentText || '',
          mediaUrl: match.mediaUrl || '',
          mediaType: match.mediaUrl ? (/\.mp4($|\?)/i.test(match.mediaUrl) ? 'VIDEO' : 'IMAGE') : ''
        });

        if (match.mediaUrl) {
          if (/\.mp4($|\?)/i.test(match.mediaUrl)) {
            slot.innerHTML = '<video controls autoplay playsinline style="width:100%;max-height:240px;border-radius:10px;" src="' + global.MRTimer.escapeHtml(match.mediaUrl) + '"></video>';
          } else {
            slot.innerHTML = '<img onclick="MRTools._expandTermImage(\'' + global.MRTimer.escapeHtml(match.mediaUrl) + '\')" title="Tap to expand" style="width:100%;max-height:240px;object-fit:contain;border-radius:10px;cursor:zoom-in;border:1px solid #1e4620;" src="' + global.MRTimer.escapeHtml(match.mediaUrl) + '" />' +
              '<div style="font-size:0.74rem;color:#86efac;text-align:center;margin-top:4px;opacity:0.8;">Tap image to expand full screen</div>';
          }
        } else {
          slot.innerHTML = '';
        }
      }, 'Execute');
    };

    openToolShell('💻 Terminal', html, function () {
      var out = document.getElementById('termOutput');
      if (out) {
        out.textContent = termMem.log;
        out.scrollTop = out.scrollHeight;
      }
    });
  }

  /* ==========================================================================
   * 4. INTERACTIVE CIPHER & CODEBREAKER KIT (Caesar Wheel + Morse + NATO)
   * ========================================================================== */
  function openCipherTool() {
    var morseMap = {
      A:'.-',B:'-...',C:'-.-.',D:'-..',E:'.',F:'..-.',G:'--.',H:'....',I:'..',J:'.---',
      K:'-.-',L:'.-..',M:'--',N:'-.',O:'---',P:'.--.',Q:'--.-',R:'.-.',S:'...',T:'-',
      U:'..-',V:'...-',W:'.--',X:'-..-',Y:'-.--',Z:'--..',
      '0':'-----','1':'.----','2':'..---','3':'...--','4':'....-','5':'.....',
      '6':'-....','7':'--...','8':'---..','9':'----.'
    };
    var nato = 'A-Alpha  B-Bravo  C-Charlie  D-Delta  E-Echo  F-Foxtrot  G-Golf  H-Hotel  I-India  J-Juliet  K-Kilo  L-Lima  M-Mike  N-November  O-Oscar  P-Papa  Q-Quebec  R-Romeo  S-Sierra  T-Tango  U-Uniform  V-Victor  W-Whiskey  X-Xray  Y-Yankee  Z-Zulu';

    var html =
      '<div class="tab-bar">' +
        '<button class="tab-pill active" id="ciphTabCaesar" onclick="MRTools._ciphTab(\'CAESAR\')">🔄 Caesar Shift</button>' +
        '<button class="tab-pill" id="ciphTabMorse" onclick="MRTools._ciphTab(\'MORSE\')">••• Morse Code</button>' +
        '<button class="tab-pill" id="ciphTabNato" onclick="MRTools._ciphTab(\'NATO\')">📻 NATO Phonetic</button>' +
      '</div>' +
      '<div id="ciphCaesarView" style="display:flex;flex-direction:column;gap:14px;background:#101014;padding:16px;border-radius:12px;border:1px solid var(--border);">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
          '<span style="font-weight:700;">Shift Amount: <strong id="caesarShiftLbl" style="color:#ff6b72;">+3</strong></span>' +
          '<button class="btn-sm crimson" onclick="MRTools._promptCaesarText()">⌨️ Enter Coded Text</button>' +
        '</div>' +
        '<input id="caesarSlider" type="range" min="-25" max="25" value="3" style="width:100%;accent-color:#c81e25;" />' +
        '<div id="caesarMapPreview" style="font-family:monospace;font-size:0.85rem;color:var(--muted);letter-spacing:0.1em;overflow-x:auto;"></div>' +
        '<div id="caesarResult" style="background:#191921;padding:14px;border-radius:10px;font-family:monospace;font-size:1.15rem;color:#86efac;min-height:54px;">Tap "Enter Coded Text" to decode a cipher message...</div>' +
      '</div>' +
      '<div id="ciphMorseView" style="display:none;flex-direction:column;gap:12px;background:#101014;padding:16px;border-radius:12px;border:1px solid var(--border);">' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
          '<button class="btn-sm crimson" style="padding:12px 20px;font-size:1.1rem;" onclick="MRTools._morseTap(\'.\')">• Dot</button>' +
          '<button class="btn-sm crimson" style="padding:12px 20px;font-size:1.1rem;" onclick="MRTools._morseTap(\'-\')">— Dash</button>' +
          '<button class="btn-sm" onclick="MRTools._morseTap(\' \')">Next Letter</button>' +
          '<button class="btn-sm" onclick="MRTools._morseClear()">Clear</button>' +
        '</div>' +
        '<div id="morseCodeOut" style="font-family:monospace;font-size:1.2rem;color:#fde047;min-height:28px;"></div>' +
        '<div id="morseDecodedOut" style="font-family:\'Bricolage Grotesque\',sans-serif;font-size:1.5rem;font-weight:700;color:#86efac;min-height:36px;"></div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:6px;font-family:monospace;font-size:0.82rem;max-height:170px;overflow-y:auto;">' +
          Object.keys(morseMap).map(function (k) {
            return '<div style="background:#1c1c24;padding:5px 8px;border-radius:6px;text-align:center;"><strong>' + k + '</strong> ' + morseMap[k] + '</div>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div id="ciphNatoView" style="display:none;background:#101014;padding:16px;border-radius:12px;border:1px solid var(--border);line-height:2;font-size:0.95rem;">' + nato + '</div>';

    var caesarRaw = '';
    var morseBuf = '';
    var invMorse = {};
    Object.keys(morseMap).forEach(function (k) { invMorse[morseMap[k]] = k; });

    function updateCaesar() {
      var sl = document.getElementById('caesarSlider');
      if (!sl) return;
      var sh = Number(sl.value);
      document.getElementById('caesarShiftLbl').textContent = (sh >= 0 ? '+' : '') + sh;
      var alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      var shifted = alpha.split('').map(function (c, i) { return alpha[(i + sh + 26) % 26]; }).join('');
      document.getElementById('caesarMapPreview').innerHTML = 'IN : ' + alpha + '<br/>OUT: ' + shifted;
      if (caesarRaw) {
        var decoded = caesarRaw.toUpperCase().replace(/[A-Z]/g, function (ch) {
          var idx = alpha.indexOf(ch);
          return alpha[(idx + sh + 26) % 26];
        });
        document.getElementById('caesarResult').textContent = caesarRaw.toUpperCase() + '  →  ' + decoded;
      }
    }

    global.MRTools._ciphTab = function (t) {
      document.getElementById('ciphTabCaesar').classList.toggle('active', t === 'CAESAR');
      document.getElementById('ciphTabMorse').classList.toggle('active', t === 'MORSE');
      document.getElementById('ciphTabNato').classList.toggle('active', t === 'NATO');
      document.getElementById('ciphCaesarView').style.display = t === 'CAESAR' ? 'flex' : 'none';
      document.getElementById('ciphMorseView').style.display = t === 'MORSE' ? 'flex' : 'none';
      document.getElementById('ciphNatoView').style.display = t === 'NATO' ? 'block' : 'none';
    };
    global.MRTools._promptCaesarText = function () {
      HOST.openKb('Enter coded letters...', caesarRaw, function (v) { caesarRaw = v || ''; updateCaesar(); }, 'Decode');
    };
    global.MRTools._morseTap = function (sym) {
      if (global.MRTimer) global.MRTimer.playSound(sym === '-' ? 'warn5Min' : 'key');
      morseBuf += sym;
      document.getElementById('morseCodeOut').textContent = morseBuf;
      var decoded = morseBuf.trim().split(/\s+/).map(function (tok) { return invMorse[tok] || '?'; }).join('');
      document.getElementById('morseDecodedOut').textContent = decoded;
    };
    global.MRTools._morseClear = function () {
      morseBuf = '';
      document.getElementById('morseCodeOut').textContent = '';
      document.getElementById('morseDecodedOut').textContent = '';
    };

    openToolShell('🔐 Cipher & Codebreaker Kit', html, function () {
      document.getElementById('caesarSlider').addEventListener('input', updateCaesar);
      updateCaesar();
    });
  }

  /* ==========================================================================
   * 5. MULTI-CAM SECURITY MONITOR (CCTV)
   * ========================================================================== */
  var _unlockedCams = {};
  function openCctvTool() {
    var room = HOST.getRoom();
    var cfg = HOST.getConfig();
    var cams = (cfg.cctvCameras || []).filter(function (c) { return c.roomId === room.roomId; });
    if (!cams.length) {
      cams = [
        { camLabel: 'CAM 01 — HALLWAY', videoUrl: '', unlockCode: '', caption: 'No motion detected. (Upload MP4 to R2 and add to CCTV_Cameras tab.)' },
        { camLabel: 'CAM 02 — VAULT (LOCKED)', videoUrl: '', unlockCode: '4821', caption: 'Guard entered keypad code at 02:14.' }
      ];
    }

    function renderGrid() {
      var grid = document.getElementById('cctvGrid');
      if (!grid) return;
      grid.innerHTML = cams.map(function (c, idx) {
        var locked = c.unlockCode && !_unlockedCams[room.roomId + '_' + idx];
        if (locked) {
          return '<div style="background:#0a0a0d;border:1px solid #333;border-radius:12px;padding:18px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:170px;">' +
            '<div style="color:#ff555c;font-family:monospace;font-weight:700;">🔒 ' + global.MRTimer.escapeHtml(c.camLabel) + '</div>' +
            '<button class="btn-sm crimson" onclick="MRTools._unlockCam(' + idx + ')">Enter Security Override</button></div>';
        }
        return '<div style="background:#0a0a0d;border:1px solid #1f3b22;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;">' +
          '<div style="display:flex;justify-content:space-between;font-family:monospace;font-size:0.8rem;color:#4ade80;"><span>● REC ' + global.MRTimer.escapeHtml(c.camLabel) + '</span><span>LIVE</span></div>' +
          (c.videoUrl ? '<video controls playsinline style="width:100%;max-height:180px;border-radius:8px;background:#000;" src="' + global.MRTimer.escapeHtml(c.videoUrl) + '"></video>' : '<div style="height:110px;display:flex;align-items:center;justify-content:center;background:#111;border-radius:8px;color:var(--muted);font-size:0.82rem;padding:10px;text-align:center;">' + global.MRTimer.escapeHtml(c.caption || 'Feed online') + '</div>') +
          '</div>';
      }).join('');
    }

    global.MRTools._unlockCam = function (idx) {
      HOST.openKb('Enter Security Override Code...', '', function (val) {
        if (String(val || '').trim().toUpperCase() === String(cams[idx].unlockCode || '').trim().toUpperCase()) {
          _unlockedCams[room.roomId + '_' + idx] = true;
          if (global.MRTimer) global.MRTimer.playSound('hint');
          HOST.recordDiscovery({
            id: 'cctv_' + idx,
            toolName: 'Security CCTV',
            title: cams[idx].camLabel || ('Camera ' + (idx + 1)),
            textContent: cams[idx].caption || 'Security feed unlocked.',
            mediaUrl: cams[idx].videoUrl || '',
            mediaType: cams[idx].videoUrl ? 'VIDEO' : ''
          });
          renderGrid();
        } else {
          if (global.MRTimer) global.MRTimer.playSound('error');
        }
      }, 'Unlock', true);
    };

    openToolShell('📹 Security Camera Monitor (CCTV)', '<div id="cctvGrid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;"></div>', renderGrid);
  }

  /* ==========================================================================
   * 6. AUDIO LAB / VOICE UNSCRAMBLER (Reverse + Speed 0.5x–2.0x)
   * ========================================================================== */
  function openAudioLabTool() {
    var st = HOST.getState();
    var audioClues = (st.unlockedHints || []).filter(function (h) { return h.clueType === 'AUDIO_CLUE' && h.mediaUrl; });
    var html =
      '<div style="background:#101014;border:1px solid var(--border);border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:14px;">' +
        '<div style="font-size:0.9rem;color:var(--muted);">Unscramble backwards or speed-altered audio clues unlocked in your Clue Inventory.</div>' +
        '<select id="audioLabSelect" class="form-select">' +
          (audioClues.length
            ? audioClues.map(function (a) { return '<option value="' + global.MRTimer.escapeHtml(a.mediaUrl) + '">' + global.MRTimer.escapeHtml(a.title) + '</option>'; }).join('')
            : '<option value="">No AUDIO_CLUE unlocked yet (add an AUDIO_CLUE in Hints_And_Clues)</option>') +
        '</select>' +
        '<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">' +
          '<label style="font-size:0.88rem;">Speed: <strong id="alSpeedLbl">1.0x</strong></label>' +
          '<input id="alSpeed" type="range" min="0.5" max="2.0" step="0.1" value="1.0" style="flex:1;accent-color:#c81e25;" />' +
          '<button id="alRevBtn" class="btn-sm" onclick="MRTools._toggleAlReverse()">⏪ Reverse: OFF</button>' +
        '</div>' +
        '<div style="display:flex;gap:10px;">' +
          '<button class="btn-sm crimson" style="padding:10px 20px;" onclick="MRTools._playAl()">▶ Play Analyzed Audio</button>' +
          '<button class="btn-sm" onclick="MRTools._stopAl()">■ Stop</button>' +
        '</div>' +
        '<p id="alStatus" style="font-size:0.84rem;color:#86efac;"></p>' +
      '</div>';

    var alCtx = null;
    var alSrc = null;
    var isRev = false;

    function stopAl() {
      try { if (alSrc) alSrc.stop(); } catch (e) {}
      alSrc = null;
      if (alCtx) { try { alCtx.close(); } catch (e) {} alCtx = null; }
    }

    global.MRTools._toggleAlReverse = function () {
      isRev = !isRev;
      var b = document.getElementById('alRevBtn');
      if (b) { b.textContent = isRev ? '⏪ Reverse: ON' : '⏪ Reverse: OFF'; b.classList.toggle('crimson', isRev); }
    };
    global.MRTools._stopAl = stopAl;
    global.MRTools._playAl = async function () {
      stopAl();
      var url = document.getElementById('audioLabSelect').value;
      var status = document.getElementById('alStatus');
      if (!url) { status.textContent = 'Unlock an AUDIO_CLUE code first to analyze it here.'; return; }
      status.textContent = 'Decoding audio waveform...';
      try {
        var Ctx = global.AudioContext || global.webkitAudioContext;
        alCtx = new Ctx();
        var resp = await fetch(url);
        var arr = await resp.arrayBuffer();
        var buf = await alCtx.decodeAudioData(arr);
        if (isRev) {
          for (var ch = 0; ch < buf.numberOfChannels; ch++) Array.prototype.reverse.call(buf.getChannelData(ch));
        }
        alSrc = alCtx.createBufferSource();
        alSrc.buffer = buf;
        alSrc.playbackRate.value = Number(document.getElementById('alSpeed').value) || 1.0;
        alSrc.connect(alCtx.destination);
        alSrc.start();
        status.textContent = 'Playing (' + (isRev ? 'Reversed, ' : '') + alSrc.playbackRate.value.toFixed(1) + 'x)...';
      } catch (e) {
        status.textContent = 'Could not decode audio URL (verify CORS is enabled on R2).';
      }
    };

    openToolShell('🔊 Audio Lab / Voice Unscrambler', html, function () {
      if (global.setAmbientDuck) global.setAmbientDuck(true);
      var sl = document.getElementById('alSpeed');
      if (sl) sl.addEventListener('input', function () {
        document.getElementById('alSpeedLbl').textContent = Number(sl.value).toFixed(1) + 'x';
      });
    }, function () {
      stopAl();
      if (global.setAmbientDuck) global.setAmbientDuck(false);
    });
  }

  /* ==========================================================================
   * 7. INTERACTIVE BLUEPRINT / MAP PIN-DROP
   * ========================================================================== */
  function openMapTool() {
    var room = HOST.getRoom();
    var cfg = HOST.getConfig();
    var puzzle = (cfg.mapPuzzles || []).find(function (m) { return m.roomId === room.roomId; }) || {
      mapTitle: 'Blueprint Target Verification (Demo)',
      mapImageUrl: '',
      targetX: 62,
      targetY: 40,
      tolerance: 10,
      rewardText: 'TARGET CONFIRMED! Secret Vault Code: 7-3-9-1'
    };

    var html =
      '<div style="display:flex;flex-direction:column;gap:12px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;"><strong>' + global.MRTimer.escapeHtml(puzzle.mapTitle) + '</strong><span id="mapCoordLbl" style="font-family:monospace;color:var(--muted);">Tap map to drop pin</span></div>' +
        '<div id="mapStage" style="position:relative;width:100%;height:320px;background:#10151c;border:1px solid var(--border);border-radius:12px;overflow:hidden;cursor:crosshair;background-image:linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px);background-size:32px 32px;">' +
          (puzzle.mapImageUrl ? '<img src="' + global.MRTimer.escapeHtml(puzzle.mapImageUrl) + '" style="width:100%;height:100%;object-fit:contain;pointer-events:none;" />' : '') +
          '<div id="mapPin" style="display:none;position:absolute;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:#c81e25;border:3px solid #fff;box-shadow:0 0 12px #c81e25;pointer-events:none;"></div>' +
        '</div>' +
        '<div id="mapFeedback" style="font-size:0.95rem;font-weight:700;min-height:24px;color:var(--muted);">Tap the exact target location on the map to verify coordinates.</div>' +
      '</div>';

    openToolShell('🗺️ Interactive Blueprint / Map', html, function () {
      var stage = document.getElementById('mapStage');
      stage.addEventListener('click', function (ev) {
        var r = stage.getBoundingClientRect();
        var xPct = Math.round(((ev.clientX - r.left) / r.width) * 100);
        var yPct = Math.round(((ev.clientY - r.top) / r.height) * 100);
        var pin = document.getElementById('mapPin');
        pin.style.left = xPct + '%';
        pin.style.top = yPct + '%';
        pin.style.display = 'block';
        document.getElementById('mapCoordLbl').textContent = 'X: ' + xPct + '%  Y: ' + yPct + '%';
        var dist = Math.hypot(xPct - Number(puzzle.targetX), yPct - Number(puzzle.targetY));
        var fb = document.getElementById('mapFeedback');
        if (dist <= (Number(puzzle.tolerance) || 10)) {
          if (global.MRTimer) global.MRTimer.playSound('win');
          fb.style.color = '#86efac';
          fb.textContent = '✓ ' + (puzzle.rewardText || 'Target Verified!');
          HOST.recordDiscovery({
            id: 'map_' + String(puzzle.mapTitle || 'target').toLowerCase().replace(/[^a-z0-9]+/g, '_'),
            toolName: 'Blueprint / Map',
            title: puzzle.mapTitle || 'Coordinates Verified',
            textContent: puzzle.rewardText || 'Target Verified!',
            mediaUrl: puzzle.mapImageUrl || '',
            mediaType: puzzle.mapImageUrl ? 'IMAGE' : ''
          });
        } else {
          if (global.MRTimer) global.MRTimer.playSound('key');
          fb.style.color = '#ff8e93';
          fb.textContent = 'No match at (' + xPct + ', ' + yPct + ') — keep searching!';
        }
      });
    });
  }

  /* ==========================================================================
   * 8. SAFE-CRACKER ROTARY / TILT DIAL (Sheet-Driven Combo + Reward Reveal)
   * ========================================================================== */
  function openSafeTool() {
    var room = HOST.getRoom();
    var cfg = HOST.getConfig();
    var puzzle = (cfg.safePuzzles || []).find(function (s) { return s.roomId === room.roomId; }) || {
      safeTitle: 'Security Safe (Demo)',
      combo: [14, 38, 7],
      hintOnMatch: true,
      rewardText: 'SAFE UNLOCKED! Secret Code: 9999',
      rewardMediaUrl: ''
    };
    var targetCombo = (puzzle.combo && puzzle.combo.length) ? puzzle.combo : [14, 38, 7];
    var entered = [];
    var currentVal = 0;
    var tiltEnabled = false;
    var unlocked = false;

    function renderSlotsHtml() {
      return targetCombo.map(function (_, idx) {
        var hasVal = idx < entered.length;
        return '<div style="min-width:56px;padding:8px 12px;border-radius:10px;background:#101014;border:2px solid ' +
          (hasVal ? '#c81e25' : 'rgba(255,255,255,0.16)') +
          ';font-family:\'Bricolage Grotesque\',sans-serif;font-size:1.35rem;font-weight:800;text-align:center;">' +
          (hasVal ? String(entered[idx]) : '--') + '</div>';
      }).join('');
    }

    var html =
      '<div style="display:flex;flex-direction:column;align-items:center;gap:14px;padding:6px;">' +
        '<div style="font-family:\'Bricolage Grotesque\',sans-serif;font-size:1.25rem;font-weight:700;">' + global.MRTimer.escapeHtml(puzzle.safeTitle) + '</div>' +
        '<div id="safeSlots" style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">' + renderSlotsHtml() + '</div>' +
        '<div id="safeDialBox" style="display:flex;flex-direction:column;align-items:center;gap:12px;width:100%;">' +
          '<div id="safeDial" style="width:170px;height:170px;border-radius:50%;background:radial-gradient(circle,#2a2a35 0%,#121216 70%);border:6px solid #444;display:flex;align-items:center;justify-content:center;font-family:\'Bricolage Grotesque\',sans-serif;font-size:2.8rem;font-weight:800;color:#fff;box-shadow:0 12px 30px rgba(0,0,0,0.6);transition:border-color 0.15s ease;">0</div>' +
          '<input id="safeSlider" type="range" min="0" max="59" value="0" style="width:100%;max-width:440px;accent-color:#c81e25;height:34px;" />' +
          '<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">' +
            '<button id="safeLockBtn" class="btn-sm crimson" style="padding:11px 22px;font-size:0.95rem;" onclick="MRTools._safeLockNum()">🔒 Lock Number</button>' +
            '<button class="btn-sm" style="padding:11px 16px;" onclick="MRTools._safeReset()">↺ Reset</button>' +
            '<button id="safeTiltBtn" class="btn-sm" style="padding:11px 16px;" onclick="MRTools._safeToggleTilt()">📐 Tilt: OFF</button>' +
          '</div>' +
        '</div>' +
        '<div id="safeStatus" style="font-size:0.95rem;font-weight:600;color:var(--muted);text-align:center;min-height:24px;">Dial to Number 1 and tap Lock Number.</div>' +
        '<div id="safeRewardBox" style="display:none;width:100%;background:rgba(34,197,94,0.14);border:2px solid #22c55e;border-radius:14px;padding:18px;text-align:center;flex-direction:column;gap:12px;"></div>' +
      '</div>';

    function updateDial(v) {
      currentVal = v;
      var d = document.getElementById('safeDial');
      if (d) {
        d.textContent = String(v);
        d.style.transform = 'rotate(' + (v * 6) + 'deg)';
      }
      if (!unlocked && puzzle.hintOnMatch && entered.length < targetCombo.length && v === targetCombo[entered.length]) {
        if (d) d.style.borderColor = '#f59e0b';
        if (global.MRTimer) global.MRTimer.playSound('warn5Min');
      } else {
        if (d) d.style.borderColor = '#444';
        if (global.MRTimer) global.MRTimer.playSound('key');
      }
    }

    function onTilt(e) {
      if (!tiltEnabled || unlocked || e.gamma === null || e.gamma === undefined) return;
      var sl = document.getElementById('safeSlider');
      if (!sl) return;
      var val = Math.max(0, Math.min(59, Math.round(((e.gamma + 45) / 90) * 59)));
      if (Number(sl.value) !== val) {
        sl.value = val;
        updateDial(val);
      }
    }

    global.MRTools._safeToggleTilt = function () {
      tiltEnabled = !tiltEnabled;
      var b = document.getElementById('safeTiltBtn');
      if (b) { b.textContent = tiltEnabled ? '📐 Tilt: ON' : '📐 Tilt: OFF'; b.classList.toggle('crimson', tiltEnabled); }
    };

    global.MRTools._safeReset = function () {
      entered = [];
      unlocked = false;
      document.getElementById('safeSlots').innerHTML = renderSlotsHtml();
      document.getElementById('safeDialBox').style.display = 'flex';
      document.getElementById('safeRewardBox').style.display = 'none';
      var st = document.getElementById('safeStatus');
      st.style.color = 'var(--muted)';
      st.textContent = 'Dial reset — turn to Number 1 and tap Lock Number.';
    };

    global.MRTools._safeLockNum = function () {
      if (unlocked) return;
      entered.push(currentVal);
      document.getElementById('safeSlots').innerHTML = renderSlotsHtml();
      var st = document.getElementById('safeStatus');

      if (entered.length < targetCombo.length) {
        if (global.MRTimer) global.MRTimer.playSound('chat');
        st.style.color = '#fde047';
        st.textContent = 'Locked #' + entered.length + ' (' + currentVal + ') — dial to Number ' + (entered.length + 1) + '.';
        return;
      }

      var isMatch = targetCombo.every(function (num, idx) { return Number(num) === Number(entered[idx]); });
      if (isMatch) {
        unlocked = true;
        if (global.MRTimer) global.MRTimer.playSound('win');
        document.getElementById('safeDialBox').style.display = 'none';
        st.style.color = '#86efac';
        st.textContent = '🔓 COMBINATION ACCEPTED — SAFE OPEN!';
        var rBox = document.getElementById('safeRewardBox');
        var rHtml = '<div style="font-size:1.1rem;font-weight:700;color:#bbf7d0;line-height:1.5;">' + global.MRTimer.escapeHtml(puzzle.rewardText) + '</div>';
        if (puzzle.rewardMediaUrl) {
          if (/\.mp4($|\?)/i.test(puzzle.rewardMediaUrl)) {
            rHtml += '<video controls autoplay playsinline style="width:100%;max-height:240px;border-radius:10px;" src="' + global.MRTimer.escapeHtml(puzzle.rewardMediaUrl) + '"></video>';
          } else {
            rHtml += '<img style="width:100%;max-height:240px;object-fit:contain;border-radius:10px;" src="' + global.MRTimer.escapeHtml(puzzle.rewardMediaUrl) + '" />';
          }
        }
        rBox.innerHTML = rHtml;
        rBox.style.display = 'flex';
        HOST.recordDiscovery({
          id: 'safe_' + String(puzzle.safeTitle || 'safe').toLowerCase().replace(/[^a-z0-9]+/g, '_'),
          toolName: 'Safe Dial',
          title: puzzle.safeTitle || 'Security Safe',
          textContent: puzzle.rewardText || 'SAFE UNLOCKED!',
          mediaUrl: puzzle.rewardMediaUrl || '',
          mediaType: puzzle.rewardMediaUrl ? (/\.mp4($|\?)/i.test(puzzle.rewardMediaUrl) ? 'VIDEO' : 'IMAGE') : ''
        });
      } else {
        if (global.MRTimer) global.MRTimer.playSound('error');
        st.style.color = '#ff6b72';
        st.textContent = 'Wrong combination (' + entered.join(' - ') + ') — tumblers reset! Try again.';
        entered = [];
        document.getElementById('safeSlots').innerHTML = renderSlotsHtml();
      }
    };

    openToolShell('🧭 Safe Dial', html, function () {
      var sl = document.getElementById('safeSlider');
      sl.addEventListener('input', function () { updateDial(Number(sl.value)); });
      global.addEventListener('deviceorientation', onTilt);
    }, function () {
      global.removeEventListener('deviceorientation', onTilt);
    });
  }

  /* ==========================================================================
   * 9. LOCK GUIDE (Visual How-to-Open Lock Library — Active on All Rooms)
   * ========================================================================== */
  function openLockGuidesTool() {
    var cfg = HOST.getConfig();
    var room = HOST.getRoom();
    var trFn = global.getTranslatedText || function (t) { return t; };
    var uiT = global.uiT || function (k, fb) { return fb || k; };
    var roomIdLower = String(room.roomId || '').trim().toLowerCase();
    var allGuides = (cfg.lockGuides || []).filter(function (g) {
      var rids = Array.isArray(g.roomIds) && g.roomIds.length ? g.roomIds : ['ALL'];
      if (rids.indexOf('ALL') !== -1 || rids.indexOf('all') !== -1) return true;
      return roomIdLower && rids.indexOf(roomIdLower) !== -1;
    });

    var html =
      '<div style="display:flex;flex-direction:column;gap:14px;height:100%;">' +
        '<div id="lockGuideGridView" style="display:flex;flex-direction:column;gap:12px;">' +
          (allGuides.length
            ? '<div style="font-size:0.9rem;color:var(--muted);">' + global.MRTimer.escapeHtml(uiT('lock_pick_prompt', 'Tap the lock that matches the one in your room to see how to open it.')) + '</div>' +
              '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px;">' +
              allGuides.map(function (g, idx) {
                var thumb = g.thumbnailUrl || (g.mediaType === 'IMAGE' ? g.mediaUrl : '');
                var badge = g.mediaType === 'VIDEO' ? uiT('lock_badge_video', '🎬 Video Guide') : (g.mediaType === 'IMAGE' ? uiT('lock_badge_image', '🖼️ Visual Guide') : uiT('lock_badge_steps', '📋 Step Guide'));
                var lockTitle = trFn(g.lockName);
                var thumbHtml = thumb
                  ? '<img src="' + global.MRTimer.escapeHtml(thumb) + '" alt="' + global.MRTimer.escapeHtml(lockTitle) + '" style="width:100%;height:100%;object-fit:cover;display:block;" />'
                  : '<div style="font-size:2.4rem;line-height:1;">🔒</div>';
                return '<button type="button" onclick="MRTools._openLockDetail(' + idx + ')" ' +
                  'style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.14);border-radius:16px;padding:10px;cursor:pointer;display:flex;flex-direction:column;gap:10px;text-align:left;color:#fff;transition:transform .12s,border-color .12s;">' +
                  '<div style="width:100%;height:112px;border-radius:11px;overflow:hidden;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;">' + thumbHtml + '</div>' +
                  '<div style="display:flex;flex-direction:column;gap:4px;padding:0 2px;">' +
                    '<div style="font-size:1rem;font-weight:700;color:#fff;line-height:1.25;">' + global.MRTimer.escapeHtml(lockTitle) + '</div>' +
                    '<div style="font-size:0.76rem;color:var(--muted);font-weight:600;">' + global.MRTimer.escapeHtml(badge) + '</div>' +
                  '</div>' +
                '</button>';
              }).join('') +
              '</div>'
            : '<div style="padding:28px;text-align:center;color:var(--muted);background:rgba(255,255,255,0.04);border-radius:14px;border:1px solid rgba(255,255,255,0.08);">No locks have been added to the <strong>Lock_Guides</strong> tab in your Google Sheet yet.</div>') +
        '</div>' +
        '<div id="lockGuideDetailView" style="display:none;flex-direction:column;gap:14px;"></div>' +
      '</div>';

    global.MRTools._backToLockGrid = function () {
      var detail = document.getElementById('lockGuideDetailView');
      var grid = document.getElementById('lockGuideGridView');
      if (detail) {
        var v = detail.querySelector('video');
        if (v) { try { v.pause(); } catch (e) {} }
        detail.style.display = 'none';
        detail.innerHTML = '';
      }
      if (grid) grid.style.display = 'flex';
    };

    global.MRTools._openLockZoom = function (src, title) {
      var existing = document.getElementById('lockZoomOverlay');
      if (existing) existing.remove();
      var ov = document.createElement('div');
      ov.id = 'lockZoomOverlay';
      ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,0.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;gap:14px;';
      ov.onclick = function () { ov.remove(); };
      ov.innerHTML =
        '<div style="font-size:1rem;font-weight:700;color:#fff;">' + global.MRTimer.escapeHtml(title || 'Lock Diagram') + '</div>' +
        '<img src="' + global.MRTimer.escapeHtml(src) + '" style="max-width:95vw;max-height:82vh;object-fit:contain;border-radius:12px;border:1px solid rgba(255,255,255,0.2);" />';
      document.body.appendChild(ov);
    };

    global.MRTools._replayLockVideo = function () {
      var v = document.getElementById('lockGuideVideoEl');
      if (v) {
        v.currentTime = 0;
        v.play().catch(function () {});
      }
    };

    global.MRTools._toggleLockMute = function () {
      var v = document.getElementById('lockGuideVideoEl');
      var btn = document.getElementById('lockGuideMuteBtn');
      if (!v) return;
      v.muted = !v.muted;
      if (btn) btn.textContent = v.muted ? uiT('lock_sound_off', '🔇 Sound Off') : uiT('lock_sound_on', '🔊 Sound On');
    };

    global.MRTools._openLockDetail = async function (idx) {
      var g = allGuides[idx];
      if (!g) return;
      var grid = document.getElementById('lockGuideGridView');
      var detail = document.getElementById('lockGuideDetailView');
      if (!detail) return;
      if (grid) grid.style.display = 'none';

      var resolvedMedia = g.mediaUrl;
      if (resolvedMedia && global.MRTimer && global.MRTimer.resolveCachedMediaUrl) {
        try { resolvedMedia = await global.MRTimer.resolveCachedMediaUrl(resolvedMedia); } catch (e) {}
      }

      var lockTitle = trFn(g.lockName);
      var stepsTxt = g.stepByStepText ? trFn(g.stepByStepText) : '';
      var tipTxt = g.proTip ? trFn(g.proTip) : '';
      var hasMedia = Boolean(resolvedMedia && (g.mediaType === 'VIDEO' || g.mediaType === 'IMAGE'));
      var hasText = Boolean((stepsTxt && stepsTxt.trim()) || (tipTxt && tipTxt.trim()));

      var mediaHtml = '';
      if (g.mediaType === 'VIDEO' && resolvedMedia) {
        mediaHtml =
          '<div style="display:flex;flex-direction:column;gap:10px;background:rgba(0,0,0,0.45);border:1px solid rgba(255,255,255,0.12);border-radius:14px;padding:12px;">' +
            '<video id="lockGuideVideoEl" src="' + global.MRTimer.escapeHtml(resolvedMedia) + '" autoplay loop muted playsinline controls ' +
              'style="width:100%;max-height:320px;border-radius:10px;background:#000;object-fit:contain;"></video>' +
            '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
              '<button type="button" onclick="MRTools._replayLockVideo()" style="flex:1;min-width:120px;padding:10px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.08);color:#fff;font-weight:700;cursor:pointer;">' + global.MRTimer.escapeHtml(uiT('lock_replay', '🔄 Replay')) + '</button>' +
              '<button id="lockGuideMuteBtn" type="button" onclick="MRTools._toggleLockMute()" style="flex:1;min-width:120px;padding:10px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.08);color:#fff;font-weight:700;cursor:pointer;">' + global.MRTimer.escapeHtml(uiT('lock_sound_off', '🔇 Sound Off')) + '</button>' +
            '</div>' +
          '</div>';
      } else if (g.mediaType === 'IMAGE' && resolvedMedia) {
        mediaHtml =
          '<div style="display:flex;flex-direction:column;gap:8px;background:rgba(0,0,0,0.45);border:1px solid rgba(255,255,255,0.12);border-radius:14px;padding:12px;align-items:center;">' +
            '<img src="' + global.MRTimer.escapeHtml(resolvedMedia) + '" alt="' + global.MRTimer.escapeHtml(lockTitle) + '" ' +
              'onclick="MRTools._openLockZoom(this.src, \'' + global.MRTimer.escapeHtml(lockTitle).replace(/'/g, '&#39;') + '\')" ' +
              'style="width:100%;max-height:320px;object-fit:contain;border-radius:10px;cursor:zoom-in;" />' +
            '<div style="font-size:0.8rem;color:var(--muted);">' + global.MRTimer.escapeHtml(uiT('lock_tap_zoom', '🔍 Tap image to expand full-screen')) + '</div>' +
          '</div>';
      }

      var textHtml = '';
      if (hasText) {
        textHtml = '<div style="display:flex;flex-direction:column;gap:12px;">';
        if (stepsTxt && stepsTxt.trim()) {
          textHtml +=
            '<div style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);border-radius:14px;padding:14px 16px;">' +
              '<div style="font-size:0.78rem;text-transform:uppercase;letter-spacing:0.08em;color:var(--muted);font-weight:700;margin-bottom:8px;">' + global.MRTimer.escapeHtml(uiT('lock_how_to', 'How to Open')) + '</div>' +
              '<div style="font-size:1rem;line-height:1.6;color:#f8fafc;white-space:pre-line;">' + global.MRTimer.escapeHtml(stepsTxt) + '</div>' +
            '</div>';
        }
        if (tipTxt && tipTxt.trim()) {
          textHtml +=
            '<div style="background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.45);border-radius:14px;padding:13px 16px;">' +
              '<div style="font-size:0.8rem;text-transform:uppercase;letter-spacing:0.08em;color:#fbbf24;font-weight:800;margin-bottom:5px;">' + global.MRTimer.escapeHtml(uiT('lock_pro_tip', '💡 Pro Tip')) + '</div>' +
              '<div style="font-size:0.95rem;line-height:1.5;color:#fef3c7;white-space:pre-line;">' + global.MRTimer.escapeHtml(tipTxt) + '</div>' +
            '</div>';
        }
        textHtml += '</div>';
      }

      var layoutStyle = (hasMedia && hasText)
        ? 'display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;align-items:start;'
        : 'display:flex;flex-direction:column;gap:14px;';

      detail.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">' +
          '<button type="button" onclick="MRTools._backToLockGrid()" style="padding:9px 15px;border-radius:10px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.08);color:#fff;font-weight:700;cursor:pointer;">' + global.MRTimer.escapeHtml(uiT('lock_all_btn', '← All Locks')) + '</button>' +
          '<div style="font-size:1.2rem;font-weight:800;color:#fff;">🔒 ' + global.MRTimer.escapeHtml(lockTitle) + '</div>' +
        '</div>' +
        '<div style="' + layoutStyle + '">' + mediaHtml + textHtml + '</div>';

      detail.style.display = 'flex';
    };

    openToolShell('🔒 ' + uiT('tool_lock_guide', 'Lock Guide'), html, null, function () {
      var existing = document.getElementById('lockZoomOverlay');
      if (existing) existing.remove();
    });
  }

  /* ==========================================================================
   * 10. BASIC CALCULATOR (Always-On Room Tool, Auto-Clears on Room Reset)
   * ========================================================================== */
  var _calcSessionState = {};

  function openCalculatorTool() {
    var st = HOST.getState();
    var sessKey = st.sessionId || 'default';
    if (!_calcSessionState[sessKey]) {
      _calcSessionState[sessKey] = { expr: '', display: '0', history: [] };
    }
    var mem = _calcSessionState[sessKey];

    function renderCalc() {
      var exprEl = document.getElementById('calcExpr');
      var dispEl = document.getElementById('calcDisplay');
      var histEl = document.getElementById('calcHistory');
      if (exprEl) exprEl.textContent = mem.expr || '\u00a0';
      if (dispEl) dispEl.textContent = mem.display || '0';
      if (histEl) {
        if (!mem.history.length) {
          histEl.innerHTML = '<div style="color:var(--muted);font-size:0.84rem;text-align:center;margin:auto;">Recent calculations appear here.</div>';
        } else {
          histEl.innerHTML = mem.history.slice().reverse().map(function (h) {
            return '<button type="button" onclick="MRTools._calcUseResult(\'' + global.MRTimer.escapeHtml(h.res) + '\')" ' +
              'style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:8px 10px;text-align:right;cursor:pointer;color:#fff;display:flex;flex-direction:column;gap:2px;">' +
              '<span style="font-size:0.78rem;color:var(--muted);font-family:monospace;">' + global.MRTimer.escapeHtml(h.eq) + '</span>' +
              '<span style="font-size:1.05rem;font-weight:700;color:#86efac;font-family:monospace;">= ' + global.MRTimer.escapeHtml(h.res) + '</span>' +
            '</button>';
          }).join('');
        }
      }
    }

    global.MRTools._calcUseResult = function (val) {
      mem.display = String(val);
      mem.expr = '';
      renderCalc();
    };

    global.MRTools._calcTap = function (tok) {
      if (global.MRTimer) global.MRTimer.playSound('key');
      if (tok === 'C') {
        mem.expr = '';
        mem.display = '0';
        renderCalc();
        return;
      }
      if (tok === 'BK') {
        if (mem.display.length > 1) mem.display = mem.display.slice(0, -1);
        else mem.display = '0';
        renderCalc();
        return;
      }
      if (tok === 'SIGN') {
        if (mem.display !== '0' && mem.display !== 'Error') {
          mem.display = mem.display.charAt(0) === '-' ? mem.display.slice(1) : ('-' + mem.display);
        }
        renderCalc();
        return;
      }
      if (tok === '=') {
        var full = (mem.expr + ' ' + mem.display).trim();
        if (!full) return;
        try {
          var safe = full.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
          if (!/^[0-9+\-*/.()\s]+$/.test(safe)) throw new Error('Invalid');
          var val = Function('"use strict"; return (' + safe + ');')();
          if (typeof val !== 'number' || !isFinite(val)) throw new Error('Math error');
          var rounded = Math.round(val * 1e8) / 1e8;
          var resStr = String(rounded);
          mem.history.push({ eq: full, res: resStr });
          if (mem.history.length > 6) mem.history.shift();
          mem.expr = '';
          mem.display = resStr;
        } catch (e) {
          mem.expr = '';
          mem.display = 'Error';
        }
        renderCalc();
        return;
      }
      if (tok === '+' || tok === '−' || tok === '×' || tok === '÷') {
        if (mem.display === 'Error') mem.display = '0';
        mem.expr = (mem.expr ? mem.expr + ' ' : '') + mem.display + ' ' + tok;
        mem.display = '0';
        renderCalc();
        return;
      }
      if (tok === '.') {
        if (mem.display === 'Error') mem.display = '0';
        if (mem.display.indexOf('.') === -1) mem.display += '.';
        renderCalc();
        return;
      }
      // Digit 0-9
      if (mem.display === '0' || mem.display === 'Error') mem.display = tok;
      else if (mem.display.length < 14) mem.display += tok;
      renderCalc();
    };

    var btnStyle = 'padding:14px 8px;border-radius:12px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.07);color:#fff;font-size:1.25rem;font-weight:700;cursor:pointer;';
    var opStyle = 'padding:14px 8px;border-radius:12px;border:1px solid rgba(200,30,37,0.5);background:rgba(200,30,37,0.22);color:#ffb3b6;font-size:1.3rem;font-weight:800;cursor:pointer;';
    var eqStyle = 'padding:14px 8px;border-radius:12px;border:none;background:#c81e25;color:#fff;font-size:1.35rem;font-weight:800;cursor:pointer;';

    var html =
      '<div style="display:grid;grid-template-columns:minmax(280px,1.4fr) minmax(180px,0.9fr);gap:16px;align-items:stretch;">' +
        '<div style="display:flex;flex-direction:column;gap:10px;">' +
          '<div style="background:#0d0d12;border:1px solid var(--border);border-radius:14px;padding:12px 16px;text-align:right;">' +
            '<div id="calcExpr" style="font-family:monospace;font-size:0.9rem;color:var(--muted);min-height:1.2em;">&nbsp;</div>' +
            '<div id="calcDisplay" style="font-family:monospace;font-size:2.2rem;font-weight:800;color:#fff;overflow:hidden;text-overflow:ellipsis;">0</div>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;">' +
            '<button type="button" style="' + opStyle + '" onclick="MRTools._calcTap(\'C\')">C</button>' +
            '<button type="button" style="' + btnStyle + '" onclick="MRTools._calcTap(\'BK\')">⌫</button>' +
            '<button type="button" style="' + btnStyle + '" onclick="MRTools._calcTap(\'SIGN\')">±</button>' +
            '<button type="button" style="' + opStyle + '" onclick="MRTools._calcTap(\'÷\')">÷</button>' +
            '<button type="button" style="' + btnStyle + '" onclick="MRTools._calcTap(\'7\')">7</button>' +
            '<button type="button" style="' + btnStyle + '" onclick="MRTools._calcTap(\'8\')">8</button>' +
            '<button type="button" style="' + btnStyle + '" onclick="MRTools._calcTap(\'9\')">9</button>' +
            '<button type="button" style="' + opStyle + '" onclick="MRTools._calcTap(\'×\')">×</button>' +
            '<button type="button" style="' + btnStyle + '" onclick="MRTools._calcTap(\'4\')">4</button>' +
            '<button type="button" style="' + btnStyle + '" onclick="MRTools._calcTap(\'5\')">5</button>' +
            '<button type="button" style="' + btnStyle + '" onclick="MRTools._calcTap(\'6\')">6</button>' +
            '<button type="button" style="' + opStyle + '" onclick="MRTools._calcTap(\'−\')">−</button>' +
            '<button type="button" style="' + btnStyle + '" onclick="MRTools._calcTap(\'1\')">1</button>' +
            '<button type="button" style="' + btnStyle + '" onclick="MRTools._calcTap(\'2\')">2</button>' +
            '<button type="button" style="' + btnStyle + '" onclick="MRTools._calcTap(\'3\')">3</button>' +
            '<button type="button" style="' + opStyle + '" onclick="MRTools._calcTap(\'+\')">+</button>' +
            '<button type="button" style="' + btnStyle + 'grid-column:span 2;" onclick="MRTools._calcTap(\'0\')">0</button>' +
            '<button type="button" style="' + btnStyle + '" onclick="MRTools._calcTap(\'.\')">.</button>' +
            '<button type="button" style="' + eqStyle + '" onclick="MRTools._calcTap(\'=\')">=</button>' +
          '</div>' +
        '</div>' +
        '<div style="background:rgba(255,255,255,0.03);border:1px solid var(--border);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;">' +
          '<div style="font-size:0.78rem;text-transform:uppercase;letter-spacing:0.08em;color:var(--muted);font-weight:700;">Recent Tape (Tap to Reuse)</div>' +
          '<div id="calcHistory" style="display:flex;flex-direction:column;gap:8px;flex:1;overflow-y:auto;"></div>' +
        '</div>' +
      '</div>';

    openToolShell('🧮 Calculator', html, renderCalc);
  }

  /* ==========================================================================
   * 11. CUSTOM GLOSSARY (Sheet-Driven Room Vocabulary & Definitions)
   * ========================================================================== */
  function openGlossaryTool() {
    var cfg = HOST.getConfig();
    var room = HOST.getRoom();
    var roomIdLower = String(room.roomId || '').trim().toLowerCase();
    var trFn = global.getTranslatedText || function (t) { return t; };

    var terms = (cfg.glossary || []).filter(function (g) {
      var rids = Array.isArray(g.roomIds) && g.roomIds.length ? g.roomIds : ['ALL'];
      if (rids.indexOf('ALL') !== -1 || rids.indexOf('all') !== -1) return true;
      return roomIdLower && rids.indexOf(roomIdLower) !== -1;
    });

    var letters = [];
    terms.forEach(function (t) {
      var ch = String(trFn(t.term) || t.term || '').trim().charAt(0).toUpperCase();
      if (ch && letters.indexOf(ch) === -1) letters.push(ch);
    });
    letters.sort();

    var activeLetter = 'ALL';

    function renderGlossary() {
      var bar = document.getElementById('glossaryLetterBar');
      var listEl = document.getElementById('glossaryList');
      if (bar) {
        bar.innerHTML = ['ALL'].concat(letters).map(function (l) {
          var isAct = l === activeLetter;
          return '<button type="button" onclick="MRTools._glossFilter(\'' + l + '\')" ' +
            'style="padding:7px 12px;border-radius:999px;border:1px solid ' + (isAct ? '#c81e25' : 'rgba(255,255,255,0.16)') + ';' +
            'background:' + (isAct ? '#c81e25' : 'rgba(255,255,255,0.06)') + ';color:#fff;font-weight:700;font-size:0.84rem;cursor:pointer;">' +
            (l === 'ALL' ? 'All (' + terms.length + ')' : l) + '</button>';
        }).join('');
      }
      if (!listEl) return;
      var shown = terms.filter(function (t) {
        if (activeLetter === 'ALL') return true;
        var ch = String(trFn(t.term) || t.term || '').trim().charAt(0).toUpperCase();
        return ch === activeLetter;
      });
      if (!shown.length) {
        listEl.innerHTML = '<div style="padding:24px;text-align:center;color:var(--muted);">No glossary terms configured for this room yet.</div>';
        return;
      }
      listEl.innerHTML = shown.map(function (t) {
        var termTxt = trFn(t.term);
        var defTxt = trFn(t.definition);
        var catTxt = t.category ? trFn(t.category) : '';
        return '<div style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:6px;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
            '<div style="font-size:1.1rem;font-weight:800;color:#fff;">' + global.MRTimer.escapeHtml(termTxt) + '</div>' +
            (catTxt ? '<span style="font-size:0.72rem;font-weight:700;text-transform:uppercase;padding:3px 9px;border-radius:999px;background:rgba(59,130,246,0.2);color:#93c5fd;">' + global.MRTimer.escapeHtml(catTxt) + '</span>' : '') +
          '</div>' +
          '<div style="font-size:0.95rem;line-height:1.55;color:#e2e8f0;white-space:pre-line;">' + global.MRTimer.escapeHtml(defTxt) + '</div>' +
        '</div>';
      }).join('');
    }

    global.MRTools._glossFilter = function (l) {
      activeLetter = l;
      renderGlossary();
    };

    var html =
      '<div style="display:flex;flex-direction:column;gap:12px;">' +
        '<div id="glossaryLetterBar" style="display:flex;gap:8px;flex-wrap:wrap;"></div>' +
        '<div id="glossaryList" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px;"></div>' +
      '</div>';

    openToolShell('📖 Glossary', html, renderGlossary);
  }

  /* ==========================================================================
   * 12. CAMERA SNAP & TRANSLATE (Lazy-Loaded Tesseract.js OCR + Apps Script)
   * ========================================================================== */
  var _tesseractPromise = null;

  function loadTesseract_() {
    if (global.Tesseract) return Promise.resolve(global.Tesseract);
    if (_tesseractPromise) return _tesseractPromise;
    _tesseractPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      s.onload = function () {
        if (global.Tesseract) resolve(global.Tesseract);
        else reject(new Error('Tesseract failed to initialize'));
      };
      s.onerror = function () {
        _tesseractPromise = null;
        reject(new Error('Could not load OCR engine (check Wi-Fi)'));
      };
      document.head.appendChild(s);
    });
    return _tesseractPromise;
  }

  async function snapAndTranslateCamera() {
    var vid = document.getElementById('cameraPreview');
    var status = document.getElementById('cameraStatus');
    var resBox = document.getElementById('camTranslateResult');
    var snapBtn = document.getElementById('camSnapTranslateBtn');
    var langSel = document.getElementById('camTranslateLang');
    var targetLang = (langSel && langSel.value) || (global.CURRENT_LANG && global.CURRENT_LANG !== 'en' ? global.CURRENT_LANG : 'es');

    if (!vid || vid.readyState < 2 || !vid.videoWidth) {
      if (resBox) {
        resBox.style.display = 'block';
        resBox.innerHTML = '<div style="color:#fde047;font-weight:700;">⏳ Camera is not ready yet.</div>' +
          '<div style="color:var(--muted);font-size:0.84rem;margin-top:4px;">Make sure camera permission is allowed in your browser and the live video preview is visible, then tap 📸 Snap & Translate again.</div>';
        resBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      if (status) status.textContent = 'Camera is still warming up or permission not granted — check the live preview and try again.';
      return;
    }

    if (snapBtn) { snapBtn.disabled = true; snapBtn.textContent = '⏳ Reading text...'; }
    if (status) status.textContent = 'Reading text from photo... (Tip: turn on 🔦 Light if the room is dim)';
    if (resBox) {
      resBox.style.display = 'block';
      resBox.innerHTML = '<div style="color:#fde047;font-size:0.92rem;font-weight:700;">⏳ Scanning printed text... this takes 3–5 seconds on first use.</div>';
      resBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    try {
      // Capture high-contrast grayscale frame for cleaner escape-room OCR
      var w = Math.min(1280, vid.videoWidth);
      var h = Math.round(vid.videoHeight * (w / vid.videoWidth));
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(vid, 0, 0, w, h);
      var img = ctx.getImageData(0, 0, w, h);
      var d = img.data;
      for (var i = 0; i < d.length; i += 4) {
        var gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        var boosted = Math.max(0, Math.min(255, (gray - 128) * 1.35 + 128));
        d[i] = d[i + 1] = d[i + 2] = boosted;
      }
      ctx.putImageData(img, 0, 0);

      var Tess = await loadTesseract_();
      var ocr = await Tess.recognize(canvas, 'eng');
      var rawText = String((ocr && ocr.data && ocr.data.text) || '').replace(/\n{3,}/g, '\n\n').trim();

      if (!rawText || rawText.length < 2) {
        if (resBox) {
          resBox.innerHTML = '<div style="color:#fca5a5;font-weight:700;">No clear text detected.</div>' +
            '<div style="color:var(--muted);font-size:0.84rem;margin-top:4px;">Hold the tablet closer, keep the text straight, and tap 🔦 Light if the room is dark.</div>';
        }
        if (status) status.textContent = 'No text detected — try holding closer or turning on 🔦 Light.';
        return;
      }

      if (snapBtn) snapBtn.textContent = '🌐 Translating...';
      if (status) status.textContent = 'Text detected! Translating...';

      var translated = rawText;
      if (global.MRTimer && global.MRTimer.translateTexts) {
        var trArr = await global.MRTimer.translateTexts([rawText], targetLang, 'en');
        if (trArr && trArr[0]) translated = trArr[0];
      }

      if (global.MRTimer) global.MRTimer.playSound('hint');
      var isRtl = targetLang === 'he';
      var langLabel = targetLang === 'he' ? '🇮🇱 עברית (Hebrew)' : (targetLang === 'es' ? '🇪🇸 Español (Spanish)' : targetLang.toUpperCase());

      if (resBox) {
        resBox.innerHTML =
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
            '<div style="font-size:0.76rem;text-transform:uppercase;letter-spacing:0.08em;color:#6ee7b7;font-weight:800;">🌐 ' + global.MRTimer.escapeHtml(langLabel) + '</div>' +
            '<button type="button" onclick="document.getElementById(\'camTranslateResult\').style.display=\'none\'" style="background:rgba(255,255,255,0.14);border:none;color:#fff;border-radius:8px;padding:3px 9px;font-weight:700;cursor:pointer;font-size:0.8rem;">✕</button>' +
          '</div>' +
          '<div dir="' + (isRtl ? 'rtl' : 'ltr') + '" style="font-size:1.1rem;line-height:1.55;color:#ffffff;white-space:pre-line;font-weight:600;">' + global.MRTimer.escapeHtml(translated) + '</div>' +
          '<div style="margin-top:8px;padding-top:7px;border-top:1px solid rgba(255,255,255,0.14);font-size:0.76rem;color:rgba(255,255,255,0.72);white-space:pre-line;"><strong>English:</strong> ' + global.MRTimer.escapeHtml(rawText) + '</div>';
      }
      if (status) status.textContent = 'Translation ready! Point at another clue and tap Snap & Translate anytime.';
    } catch (e) {
      if (resBox) {
        resBox.innerHTML = '<div style="color:#fca5a5;font-weight:700;">Could not translate photo.</div>' +
          '<div style="color:var(--muted);font-size:0.84rem;margin-top:4px;">' + global.MRTimer.escapeHtml(e.message || 'Please check Wi-Fi and try again.') + '</div>';
      }
      if (status) status.textContent = 'Translation error — check Wi-Fi and try again.';
    } finally {
      if (snapBtn) { snapBtn.disabled = false; snapBtn.textContent = '📸 Snap & Translate'; }
    }
  }

  /* ==========================================================================
   * FORCE APP UPDATE (Clears SW + Shell Cache, Preserves Store & Room!)
   * ========================================================================== */
  async function forceAppUpdate() {
    try {
      if ('serviceWorker' in navigator) {
        var regs = await navigator.serviceWorker.getRegistrations();
        for (var i = 0; i < regs.length; i++) await regs[i].unregister();
      }
      if ('caches' in global) {
        var keys = await caches.keys();
        for (var k = 0; k < keys.length; k++) {
          if (keys[k].indexOf('mr-timer-shell') === 0) await caches.delete(keys[k]);
        }
      }
    } catch (e) {}
    var base = global.location.href.split('?')[0];
    global.location.replace(base + '?v=' + Date.now());
  }

  global.MRTools = {
    startQrScan: startQrScan,
    stopQrScan: stopQrScan,
    closeToolShell: closeToolShell,
    openRadioTool: openRadioTool,
    openTerminalTool: openTerminalTool,
    openCipherTool: openCipherTool,
    openCctvTool: openCctvTool,
    openAudioLabTool: openAudioLabTool,
    openMapTool: openMapTool,
    openSafeTool: openSafeTool,
    openLockGuidesTool: openLockGuidesTool,
    openCalculatorTool: openCalculatorTool,
    openGlossaryTool: openGlossaryTool,
    snapAndTranslateCamera: snapAndTranslateCamera,
    forceAppUpdate: forceAppUpdate
  };
})(window);
