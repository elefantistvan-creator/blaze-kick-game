// ============================================================
// NET — online 2 player, two phones live (tested in nettest.html)
//
//  * The handshake goes over the public MQTT brokers; the match itself over a
//    direct WebRTC link (unordered, no resend: a late packet is useless).
//  * HOST = referee. It runs the real physics and sends the state 30x/s.
//    Host plays the RIGHT side (P1: ay + amy), guest the LEFT (P2: py + my),
//    so the guest stands where the player stands in the campaign.
//  * GUEST runs the same physics as a prediction (smooth picture), never
//    scores, and takes the host's state as the truth.
//  * "The hit belongs to the hitter": when the ball touches the guest's own
//    paddle on the guest's screen, the guest bounces it at once and tells the
//    host, who accepts it. Otherwise the ball would go through his paddle.
//  * Phones have different screens: every position travels as a 0..1 fraction
//    of the pitch, every speed as a fraction of the pitch size per step.
// ============================================================
var NetMP = (function () {
  var BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  var ROOT = 'blaze-kick/v1/';
  var role = null, code = '', clients = [], pc = null, dc = null, path = 'relay', pathKind = '';
  var linked = false, inMatch = false, lastHeard = 0, rtts = [], seq = 0, lastSeq = -1;
  var ownHitUntil = 0, pendingGoalAt = 0, stepCount = 0, lastState = null, lostShown = false;
  var iceWait = [];

  function isHost()  { return role === 'host'  && inMatch; }
  function isGuest() { return role === 'guest' && inMatch; }
  function rtt() { if (!rtts.length) return 80; var b = rtts.slice().sort(function(a,b){return a-b;}); return b[b.length>>1]; }

  // ---------- pitch-relative coordinates ----------
  function nx(x) { return +((x - PLX) / PLW).toFixed(4); }
  function ny(y) { return +((y - PLY) / PLH).toFixed(4); }
  function wx(f) { return PLX + f * PLW; }
  function wy(f) { return PLY + f * PLH; }
  function nvx(v) { return +(v / PLW).toFixed(5); }
  function nvy(v) { return +(v / PLH).toFixed(5); }

  // ---------- transport ----------
  function inbox()  { return ROOT + code + (role === 'host' ? '/h' : '/g'); }
  function outbox() { return ROOT + code + (role === 'host' ? '/g' : '/h'); }
  var seen = {};
  function send(m, qos) {
    if (qos) m.id = Math.random().toString(36).slice(2, 9);   // sent on several roads: the copies get the same id
    var t = JSON.stringify(m);
    if (dc && dc.readyState === 'open' && m.t !== 'sdp' && m.t !== 'ice') { try { dc.send(t); if (!qos) return; } catch (e) {} }
    for (var i = 0; i < clients.length; i++) { try { if (clients[i].connected) clients[i].publish(outbox(), t, { qos: qos || 0 }); } catch (e) {} }
  }
  function loadScript(src, cb, err) { var s = document.createElement('script'); s.src = src; s.onload = cb; s.onerror = err; document.head.appendChild(s); }
  function connect(onReady, onErr) {
    var go = function () {
      var ready = false, failed = 0;
      BROKERS.forEach(function (url) {
        var c;
        try { c = mqtt.connect(url, { clientId: 'bk_' + Math.random().toString(36).slice(2, 10), clean: true, reconnectPeriod: 3000, connectTimeout: 8000 }); }
        catch (e) { failed++; return; }
        clients.push(c);
        c.on('connect', function () { c.subscribe(inbox(), { qos: 0 }); if (!ready) { ready = true; onReady(); } });
        c.on('message', function (tp, p) {
          try { var m = JSON.parse(p.toString());
            if (m.t === 'sdp' || m.t === 'ice') rtcSignal(m);
            else if (!(dc && dc.readyState === 'open') || m.r) onMsg(m);
          } catch (e) {}
        });
        c.on('error', function () { if (++failed >= BROKERS.length && !ready) onErr(); });
      });
    };
    if (window.mqtt) go(); else loadScript('https://unpkg.com/mqtt@5.10.1/dist/mqtt.min.js', go, onErr);
  }
  function rtcStart(isHostSide) {
    if (pc) return;
    pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    pc.onicecandidate = function (e) { if (e.candidate) send({ t: 'ice', c: e.candidate.toJSON() }, 1); };
    pc.onconnectionstatechange = function () { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') { path = 'relay'; dc = null; } };
    var wire = function (ch) {
      dc = ch;
      ch.onopen = function () { path = 'direct'; setTimeout(checkPath, 500); };
      ch.onclose = function () { path = 'relay'; };
      ch.onmessage = function (e) { try { onMsg(JSON.parse(e.data)); } catch (x) {} };
    };
    if (isHostSide) {
      wire(pc.createDataChannel('game', { ordered: false, maxRetransmits: 0 }));
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); })
        .then(function () { send({ t: 'sdp', d: pc.localDescription.toJSON() }, 1); });
    } else pc.ondatachannel = function (e) { wire(e.channel); };
  }
  function rtcSignal(m) {
    if (m.t === 'sdp') {
      if (m.d.type === 'offer') { if (pc) return; rtcStart(false); }
      if (!pc || pc.remoteDescription) return;
      if (m.d.type === 'answer' && pc.signalingState !== 'have-local-offer') return;   // 2nd copy via the 2nd broker
      pc.setRemoteDescription(m.d).then(function () {
        iceWait.forEach(function (c) { pc.addIceCandidate(c).catch(function () {}); }); iceWait = [];
        if (m.d.type === 'offer') return pc.createAnswer().then(function (a) { return pc.setLocalDescription(a); })
          .then(function () { send({ t: 'sdp', d: pc.localDescription.toJSON() }, 1); });
      }).catch(function () {});
    } else if (m.t === 'ice') {
      if (!pc || !pc.remoteDescription) iceWait.push(m.c); else pc.addIceCandidate(m.c).catch(function () {});
    }
  }
  function checkPath() {
    if (!pc) return;
    pc.getStats().then(function (r) { var pair = null, loc = {};
      r.forEach(function (v) { if (v.type === 'candidate-pair' && v.nominated && v.state === 'succeeded') pair = v; if (v.type === 'local-candidate') loc[v.id] = v; });
      if (pair && loc[pair.localCandidateId]) pathKind = loc[pair.localCandidateId].candidateType;
      refreshLobby();
    }).catch(function () {});
  }

  // ---------- messages ----------
  function onMsg(m) {
    lastHeard = performance.now();
    if (m.id) { if (seen[m.id]) return; seen[m.id] = 1; }
    if (m.t === 'pq') { send({ t: 'pa', s: m.s }); return; }
    if (m.t === 'pa') { rtts.push(performance.now() - m.s); if (rtts.length > 30) rtts.shift(); return; }
    if (m.t === 'hello') {
      if (role === 'host') { if (!pc) rtcStart(true); send({ t: 'hi', r: 1 }, 1); }
      setLinked(); return;
    }
    if (m.t === 'hi') { setLinked(); return; }
    if (m.t === 'bye') { onPeerLeft(); return; }
    if (role === 'host') {
      if (m.t === 'p' && isHost()) {   // guest paddles
        py = wy(m.g); my = wy(m.m);
      } else if (m.t === 'hit' && isHost()) hostAcceptHit(m);
      else if (m.t === 'pause') remotePause(m.on);
    } else {
      if (m.t === 'start') guestStart(m);
      else if (m.t === 's' && isGuest()) guestState(m);
      else if (m.t === 'end' && isGuest()) guestEnd(m);
      else if (m.t === 'pause') remotePause(m.on);
      else if (m.t === 'menu') { if (inMatch) { inMatch = false; exitToMenu(); } showLobby(); }
    }
  }
  function setLinked() {
    if (linked) return;
    linked = true; lastHeard = performance.now();
    setInterval(function () { if (linked) send({ t: 'pq', s: performance.now() }); }, 400);
    refreshLobby();
  }
  function onPeerLeft() {
    linked = false;
    if (inMatch) { inMatch = false; running = false; paused = false; toast('The other player left'); exitToMenu(); }
    hideLobby();
  }

  // ---------- HOST ----------
  // called from start2Player() via the pitch grid
  function hostStart(season) {
    inMatch = true; stepCount = 0; pendingGoalAt = 0;
    send({ t: 'start', s: season, n: isNight ? 1 : 0, r: 1 }, 1);
  }
  // every fixed physics step (main.js loop)
  function hostStep() {
    if (!isHost()) return;
    if (++stepCount % 2) return;          // 30 states / s
    var bl = [];
    if (bonus2P.p1) bl.push('p1', bonus2P.p1.type, bonus2P.p1.until - Date.now());
    if (bonus2P.p2) bl.push('p2', bonus2P.p2.type, bonus2P.p2.until - Date.now());
    send({ t: 's', n: ++seq,
      bx: nx(bx), by: ny(by), vx: nvx(bvx), vy: nvy(bvy),
      a: ny(ay), am: ny(amy), s1: sc1, s2: sc2,
      gs: goalScored || 0, ga: goalTime ? Date.now() - goalTime : 99999, bv: ballVisible ? 1 : 0,
      pw: powerHitActive ? 1 : 0, ft: fireTrailActive ? 1 : 0, sp: +ballSpin.toFixed(3),
      pb: pb ? [nx(pb.x), ny(pb.y), nvx(pb.vx), nvy(pb.vy)] : 0, bo: bl,
      run: running ? 1 : 0, cd: countdown });
    if (inMatch && performance.now() - lastHeard > 4000 && !lostShown) { lostShown = true; toast('Connection is weak…'); }
    if (performance.now() - lastHeard < 1000) lostShown = false;
  }
  // the guest saw its own paddle hit the ball: trust it (it is the hitter's call)
  function hostAcceptHit(m) {
    if (goalScored && !pendingGoalAt) return;
    var hx = wx(m.bx), hy = wy(m.by);
    if (Math.abs(hx - bx) > BR * 16 + Math.abs(bvx) * 12) return;   // far too different: ignore
    var lateSteps = Math.min(12, (rtt() / 2) / (1000 / 60));
    bvx = m.vx * PLW; bvy = m.vy * PLH;
    bx = hx + bvx * lateSteps; by = hy + bvy * lateSteps;
    by = Math.max(PLY + BR, Math.min(PLY + PLH - BR, by));
    if (m.pw) { powerHitActive = true; fireTrailActive = true; }
    pendingGoalAt = 0;
    Sound.paddle('me'); spawnSparks(bx, by, bvx, bvy);
  }
  // physics.js asks before counting a goal in the guest's (left) goal:
  // wait a little, the guest's "I hit it" may still be on its way
  function hostHoldGoal() {
    if (!isHost()) return false;
    var now = performance.now();
    if (!pendingGoalAt) pendingGoalAt = now;
    if (now - pendingGoalAt < rtt() / 2 + 60) return true;   // keep the ball moving, decide later
    pendingGoalAt = 0;
    return false;
  }
  function hostEnd() { if (isHost()) { send({ t: 'end', s1: sc1, s2: sc2, r: 1 }, 1); inMatch = false; } }
  // someone left the match to the menu: the other one goes too
  function localExit() { if (inMatch) { inMatch = false; send({ t: 'menu', r: 1 }, 1); } }

  // ---------- GUEST ----------
  function guestStart(m) {
    hideLobby();
    inMatch = true; lastState = null; ownHitUntil = 0;
    start2Player(m.s, true);
    isNight = !!m.n;
  }
  var lastScore = [0, 0];
  function guestState(m) {
    if (m.n <= lastSeq) return;   // older than what we already have
    lastSeq = m.n; lastState = m;
    // host paddles
    ay = wy(m.a); amy = wy(m.am);
    // goals: the host decides; we only play the show
    if (m.s1 !== sc1 || m.s2 !== sc2) {
      var side = m.s2 > sc2 ? 'left' : 'right';
      sc1 = m.s1; sc2 = m.s2; s1El.textContent = sc1; s2El.textContent = sc2;
      goalShow(side);
    }
    goalScored = m.gs || null;
    goalTime = Date.now() - m.ga;
    ballVisible = !!m.bv;
    if (!running && m.run && !paused) running = true;
    // bonuses
    pb = m.pb ? { x: wx(m.pb[0]), y: wy(m.pb[1]), vx: m.pb[2] * PLW, vy: m.pb[3] * PLH, r: MR * 0.6 } : null;
    bonus2P = { p1: null, p2: null };
    for (var i = 0; i + 2 < (m.bo || []).length; i += 3) bonus2P[m.bo[i]] = { type: m.bo[i + 1], until: Date.now() + m.bo[i + 2] };
    // ball: our own fresh hit is newer than a packet that has not seen it yet
    if (performance.now() < ownHitUntil && m.vx < 0) return;
    var lead = Math.min(12, (rtt() / 2) / (1000 / 60));
    var tbx = wx(m.bx) + m.vx * PLW * lead, tby = wy(m.by) + m.vy * PLH * lead;
    tby = Math.max(PLY + BR, Math.min(PLY + PLH - BR, tby));
    bvx = m.vx * PLW; bvy = m.vy * PLH;
    var d = Math.hypot(tbx - bx, tby - by);
    if (d > BR * 3 || goalScored) { bx = tbx; by = tby; }          // big difference: jump
    else { bx += (tbx - bx) * 0.5; by += (tby - by) * 0.5; }      // small: glide, no jitter
    powerHitActive = !!m.pw; fireTrailActive = !!m.ft; ballSpin = m.sp;
  }
  // physics.js: the guest's own goalie or striker touched the ball
  function guestOwnHit() {
    if (!isGuest()) return;
    ownHitUntil = performance.now() + rtt() + 150;
    send({ t: 'hit', bx: nx(bx), by: ny(by), vx: nvx(bvx), vy: nvy(bvy), pw: powerHitActive ? 1 : 0 });
  }
  function guestEnd(m) {
    sc1 = m.s1; sc2 = m.s2; s1El.textContent = sc1; s2El.textContent = sc2;
    inMatch = false;
    endGame(sc1 >= 7);
  }
  // the guest sends its paddles every frame
  function guestFrame() { if (isGuest()) send({ t: 'p', g: ny(py), m: ny(my) }); }
  // the guest never scores itself
  function guestNoGoal() { return isGuest(); }

  // the same show as a real goal, without counting it
  function goalShow(side) {
    powerHitActive = false; fireTrailActive = false; fireTrail = []; burnMarks = [];
    Sound.goal(); Haptics.goal();
    if (side === 'left') { spawnConfetti('left'); triggerGoalEffect('right'); triggerScoreAnim('right'); triggerGateFlash('left'); triggerVictoryJump('right'); }
    else { spawnConfetti('right'); triggerGoalEffect('left'); triggerScoreAnim('left'); triggerGateFlash('right'); triggerVictoryJump('left'); }
    triggerGoalFlash(); triggerShake(10);
  }

  // ---------- pause, both ways ----------
  var remotePausing = false;
  function remotePause(on) {
    remotePausing = true;
    if (on) pauseGame(); else resumeGame();
    remotePausing = false;
  }
  function localPause(on) { if (inMatch && !remotePausing) send({ t: 'pause', on: on ? 1 : 0, r: 1 }, 1); }

  // ---------- which half of the screen moves my paddles ----------
  function touchSide() { if (!inMatch) return null; return role === 'host' ? 'right' : 'left'; }

  // ---------- lobby UI ----------
  var box = null;
  function el(id) { return document.getElementById(id); }
  function buildLobby() {
    if (box) return;
    box = document.createElement('div');
    box.id = 'netLobby';
    box.innerHTML =
      '<div class="nl-card">' +
        '<div class="nl-title">Online match</div>' +
        '<div id="nlPick">' +
          '<button class="btn" id="nlHost">Create match</button>' +
          '<button class="btn ghost" id="nlJoinBtn">Join with code</button>' +
        '</div>' +
        '<div id="nlWait" style="display:none">' +
          '<div class="nl-dim">Code</div><div class="nl-code" id="nlCode">----</div>' +
          '<div id="nlQr"></div>' +
        '</div>' +
        '<div id="nlJoin" style="display:none">' +
          '<input id="nlCodeIn" maxlength="4" placeholder="CODE" autocomplete="off">' +
          '<button class="btn" id="nlGo">Join</button>' +
        '</div>' +
        '<div class="nl-dim" id="nlStatus"></div>' +
        '<button class="btn ghost small" id="nlClose">Close</button>' +
      '</div>';
    document.body.appendChild(box);
    var st = document.createElement('style');
    st.textContent =
      '#netLobby{position:fixed;inset:0;z-index:9000;display:none;align-items:center;justify-content:center;background:rgba(5,8,18,.88)}' +
      '#netLobby .nl-card{background:#141b2e;border:1px solid #2a3552;border-radius:16px;padding:18px 22px;display:flex;flex-direction:column;align-items:center;gap:10px;max-height:94vh;overflow:auto;min-width:260px}' +
      '#netLobby .nl-card{color:#f3f6fb}' +
      '#netLobby .btn{background:#2f4170;color:#fff;border:1px solid #5b72a8}' +
      '#netLobby .btn.ghost{background:transparent;color:#e8edf5;border:1px solid #6b7da6}' +
      '#netLobby #nlCodeIn{background:#f3f6fb;color:#0b1222}' +
      '#netLobby .nl-title{font-weight:800;font-size:20px;letter-spacing:1px;color:#ffffff}' +
      '#netLobby #nlPick{display:flex;flex-direction:column;gap:10px}' +
      '#netLobby .nl-code{font-weight:800;font-size:40px;letter-spacing:8px;color:#ffd166}' +
      '#netLobby .nl-dim{color:#c9d2e0;font-size:13px;text-align:center}' +
      '#netLobby #nlCodeIn{font:800 30px system-ui;width:160px;text-align:center;text-transform:uppercase;border-radius:10px;border:0;padding:8px}' +
      '#netLobby #nlJoin{display:flex;gap:10px;align-items:center}' +
      '#netLobby #nlQr img{border-radius:6px;max-height:42vh}';
    document.head.appendChild(st);
    var tap = function (id, fn) { el(id).addEventListener('pointerup', function (e) { e.stopPropagation(); e.preventDefault(); fn(); }); };
    tap('nlHost', startHost);
    tap('nlJoinBtn', function () { el('nlPick').style.display = 'none'; el('nlJoin').style.display = 'flex'; el('nlCodeIn').focus(); });
    tap('nlGo', function () { var c = el('nlCodeIn').value.trim(); if (c.length === 4) startGuest(c); });
    tap('nlClose', function () { if (!linked) leave(); hideLobby(); });
    box.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  }
  function showLobby() { buildLobby(); box.style.display = 'flex'; refreshLobby(); }
  function hideLobby() { if (box) box.style.display = 'none'; }
  function lobbyOpen() { return !!(box && box.style.display === 'flex'); }
  function refreshLobby() {
    if (!box) return;
    var s = el('nlStatus');
    if (linked) {
      var kind = path === 'direct' ? (pathKind === 'host' ? 'direct · same wifi' : 'direct · internet') : 'via server';
      if (role === 'host') {
        s.textContent = 'Connected (' + kind + '). Pick the pitch…';
        el('nlWait').style.display = 'none';
        // straight on to the pitch list: the host picks, both phones start
        if (!inMatch && lobbyOpen()) setTimeout(function () { if (linked && !inMatch) { hideLobby(); openPitchSelect(); } }, 1200);
      } else {
        s.textContent = 'Connected (' + kind + '). The host picks the pitch…';
        el('nlJoin').style.display = 'none';
      }
      el('nlPick').style.display = 'none';
    }
  }
  function startHost() {
    role = 'host';
    code = Array.from({ length: 4 }, function () { return 'ABCDEFGHJKMNPQRSTUVWXYZ'[Math.floor(Math.random() * 23)]; }).join('');
    el('nlPick').style.display = 'none'; el('nlWait').style.display = 'block';
    el('nlCode').textContent = code;
    var url = 'https://elefantistvan-creator.github.io/blaze-kick-game/?join=' + code;
    loadScript('https://unpkg.com/qrcode-generator@1.4.4/qrcode.js', function () {
      try { var q = qrcode(0, 'M'); q.addData(url); q.make(); el('nlQr').innerHTML = q.createImgTag(5, 20); } catch (e) {}
    }, function () {});
    el('nlStatus').textContent = 'Connecting…';
    connect(function () { if (!linked) el('nlStatus').textContent = 'Waiting for the other phone…'; },
            function () { el('nlStatus').textContent = 'No connection to the server.'; });
  }
  function startGuest(c) {
    role = 'guest'; code = c.toUpperCase();
    showLobby();
    el('nlPick').style.display = 'none'; el('nlJoin').style.display = 'none';
    el('nlStatus').textContent = 'Connecting…';
    connect(function () {
      el('nlStatus').textContent = 'Linking…';
      send({ t: 'hello', r: 1 }, 1);
      var tries = 0, iv = setInterval(function () { if (linked || ++tries > 10) { clearInterval(iv); if (!linked) el('nlStatus').textContent = 'No answer for code ' + code + '.'; return; } send({ t: 'hello', r: 1 }, 1); }, 1500);
    }, function () { el('nlStatus').textContent = 'No connection to the server.'; });
  }
  function leave() {
    if (linked) send({ t: 'bye', r: 1 }, 1);
    try { if (dc) dc.close(); if (pc) pc.close(); } catch (e) {}
    clients.forEach(function (c) { try { c.end(true); } catch (e) {} });
    clients = []; pc = null; dc = null; role = null; linked = false; inMatch = false; path = 'relay'; lastSeq = -1; seq = 0;
    if (box) { el('nlPick').style.display = 'flex'; el('nlWait').style.display = 'none'; el('nlJoin').style.display = 'none'; el('nlStatus').textContent = ''; }
  }

  function toast(t) {
    var d = document.createElement('div');
    d.textContent = t;
    d.style.cssText = 'position:fixed;left:50%;top:14%;transform:translateX(-50%);z-index:9500;background:#141b2e;color:#fff;padding:10px 16px;border-radius:10px;border:1px solid #2a3552;font:600 15px system-ui';
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600);
  }

  // a QR from the other phone opens the game with ?join=CODE
  function autoJoin() {
    var c = new URLSearchParams(location.search).get('join');
    if (c && c.length === 4) setTimeout(function () { startGuest(c); }, 600);
  }

  return {
    isHost: isHost, isGuest: isGuest, active: function () { return inMatch; },
    linked: function () { return linked; }, role: function () { return role; },
    hostStart: hostStart, hostStep: hostStep, hostHoldGoal: hostHoldGoal, hostEnd: hostEnd, localExit: localExit,
    guestOwnHit: guestOwnHit, guestFrame: guestFrame, guestNoGoal: guestNoGoal,
    localPause: localPause, touchSide: touchSide, showLobby: showLobby, lobbyOpen: lobbyOpen,
    leave: leave, autoJoin: autoJoin, rtt: rtt
  };
})();
