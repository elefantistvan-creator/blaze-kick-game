

// FIX LÉPÉSKÖZ: a fizika mindig 60 lépés/másodperc, a képfrissítéstől függetlenül.
// Régen képkockánként lépett a labda -> ha a telefon belassult (melegedés, sok
// meccs után), a LABDA is lassult; 120 Hz-es kijelzőn pedig kétszer gyorsabb volt.
var SIM_DT = 1000 / 60, simAcc = 0, simLast = 0;
// SIMA RAJZ: a labdát a két utolsó fizika-lépés KÖZÖTT rajzoljuk (interpoláció).
// Enélkül egyenetlen képkockáknál egyszer 0, máskor 2 lépés jut egy képre -> a labda "akad".
var ibx = null, iby = null;
function loop(t) {
  t = t || performance.now();
  var el = simLast ? t - simLast : SIM_DT;
  simLast = t;
  if (el > 250) el = SIM_DT;              // háttérből visszatérés: ne ugorjon előre
  simAcc += el;
  var steps = 0;
  while (simAcc >= SIM_DT && steps < 5) {
    ibx = bx; iby = by;                   // a lépés előtti helyzet
    if (running) {
      if (is2P) { updateBonus2P(); updateBall(); updateBallRotation(); }
      else      { updateAI(); updateBall(); updateBallRotation(); }
      updateTrail(); coolPads();
    }
    if (typeof NetMP !== 'undefined') { NetMP.hostStep(); NetMP.guestFrame(); }   // online: state out / paddles out
    simAcc -= SIM_DT; steps++;
  }
  if (steps >= 5) simAcc = 0;             // nagyon lassú gépen inkább lassuljon, mint hogy bepótoljon
  // Menüben nem rajzolunk: a takaró képernyő mögött a pálya feleslegesen fűtötte a telefont
  var idle = !running && !paused && !(countdown > 0) && !goalScored &&
             typeof Screens !== 'undefined' && Screens.anyOpen && Screens.anyOpen();
  if (!idle) {
    var a = simAcc / SIM_DT, sx = bx, sy = by;
    // csak sima mozgásnál: teleport (kezdőrúgás, gól, online javítás) után nem húzunk köztes képet
    if (ibx !== null && a > 0 && a < 1 && Math.abs(bx - ibx) + Math.abs(by - iby) < BR * 4) {
      bx = ibx + (bx - ibx) * a; by = iby + (by - iby) * a;
    }
    draw(); bx = sx; by = sy;
    updateTapHints();
  }
  if (typeof Face !== 'undefined') Face.tick();   // arcocska: élőben követi a meccset
  requestAnimationFrame(loop);
}

function endGame(won) {
  running = false;
  if (typeof NetMP !== 'undefined') NetMP.hostEnd();   // online: tell the guest
  if (is2P) {
    is2P = false; pb = null;
    // 2P: won=true -> a JOBB oldal (1. játékos) nyert (sc2>=7), won=false -> 2. játékos
    // A JOBB oldal (1. játékos) góljai az sc2-ben vannak (a bal kapuba lőtt gól sc2++).
    // HIBA VOLT: a "won" paramétert vette alapul, ami fordítva jött -> "Player 2 wins" 7:0-s P1 győzelemnél.
    Screens.showResult2P(sc2 >= 7 ? 1 : 2, sc2, sc1);
    return;
  }
  var earned = 0;
  lastCoinReward = 0;
  lastCoinDoubled = false;
  if (bkMode === 'stage') {
    // FONTOS: az "első teljesítés" a recordWin ELŐTT dől el
    var firstClear = (Progress.stars(currentStage) === 0);
    if (won) {
      earned = Progress.recordWin(currentStage, sc2);   // sc2 = kapott gólok
      lastCoinReward = coinsForMatch(true, currentStage, earned, firstClear);
      // Shop: Double coins — GYŐZELEMNÉL vált be, és csak akkor fogy el.
      // Vereségnél megmarad: nem lehet vele rosszul járni, csak később nyerni vele.
      if (Progress.invCount('doubleCoins') > 0) {
        Progress.useInv('doubleCoins');
        lastCoinReward *= 2;
        lastCoinDoubled = true;
      }
    } else {
      Progress.recordLoss(currentStage);
      lastCoinReward = coinsForMatch(false, currentStage, 0, false);
    }
    Progress.addCoins(lastCoinReward);
  }
  Shop.reset();
  Screens.showResult(won, sc1, sc2, earned);
}

// --- Immerzív: teljes képernyő visszakérése, ha a rendszer elvette ---
function reRequestFullscreen() {
  if (window.BKApp) return;               // az app eleve teljes képernyős
  var el = document.documentElement;
  if (document.fullscreenElement || document.webkitFullscreenElement) return;
  if (el.requestFullscreen) { el.requestFullscreen().catch(function(){}); }
  else if (el.webkitRequestFullscreen) { el.webkitRequestFullscreen(); }
}
// Ha játék közben felbukkant a rendszersáv (fullscreen elveszett), érintésre visszakérjük
document.addEventListener('pointerdown', function() {
  if (running && !paused && !document.fullscreenElement && !document.webkitFullscreenElement) {
    reRequestFullscreen();
  }
}, true);
document.addEventListener('visibilitychange', function() {
  if (!document.hidden && running && !paused) reRequestFullscreen();
});

// --- Szünet ---
function pauseGame() {
  if (!running || paused) return;
  paused = true; running = false;
  if (typeof NetMP !== 'undefined') NetMP.localPause(true);
  var po = document.getElementById('pauseOverlay');
  if (po) po.style.display = 'flex';
}
function resumeGame() {
  var po = document.getElementById('pauseOverlay');
  if (po) po.style.display = 'none';
  if (!paused) return;
  paused = false;
  if (typeof NetMP !== 'undefined') NetMP.localPause(false);
  reRequestFullscreen();
  running = true;
}
function exitToMenu() {
  if (typeof NetMP !== 'undefined') NetMP.localExit();
  paused = false; running = false; is2P = false; pb = null;
  Shop.reset();
  var po = document.getElementById('pauseOverlay');
  if (po) po.style.display = 'none';
  var ib = document.getElementById('itemBar'); if (ib) ib.style.display='none';
  Screens.show('menu');
}

function doStart() {
  initAudio();
  paused = false;
  // ⚡ A szuperütés MECCS ELEJÉN tölve indul — de a meccsen BELÜL a gól
  // nem tölti újra (különben a töltőidő értelmét vesztené).
  if (typeof resetPowerCooldown === 'function') resetPowerCooldown();
  var po = document.getElementById('pauseOverlay');
  if (po) po.style.display = 'none';
  // Véletlenszerű napszak
  isNight = Math.random() > 0.5;
  reRequestFullscreen();
  sc1=0; sc2=0; s1El.textContent='0'; s2El.textContent='0';
  spd=baseSpd; goalTime=0; running=false; gameStartTime=0;
  touchLeft=null; touchRight=null; lastLeftY=null; lastRightY=null;
  pb=null; powerLeft=null; powerRight=null; goalBalls=[];
  fireTrail=[]; burnMarks=[];
  setup();
  var ms = document.getElementById('menuScreen');    if (ms) ms.style.display='none';
  var ss = document.getElementById('stagesScreen');  if (ss) ss.style.display='none';
  var rs = document.getElementById('resultScreen');  if (rs) rs.style.display='none';
  var sh = document.getElementById('shopScreen');    if (sh) sh.style.display='none';

  // Visszaszámlálás 3-2-1
  countdown = 3; countdownStart = Date.now();
  if (typeof Sound !== 'undefined') Sound.whistle();   // bírói sípszó a "3"-nál (6. seasontől)
  var cdInterval = setInterval(function() {
    countdown--;
    if (countdown <= 0) {
      clearInterval(cdInterval);
      countdown = 0;
      running = true;
      gameStartTime = Date.now();
      schedulePowerBall();
    } else {
      countdownStart = Date.now();
    }
  }, 1000);
}

function showHowTo() {
  document.getElementById('howToOverlay').style.display = 'flex';
}
function hideHowTo() {
  document.getElementById('howToOverlay').style.display = 'none';
}
var howToBackBtn = document.getElementById('howToBackBtn');
if (howToBackBtn) {
  howToBackBtn.addEventListener('pointerup', function(e){ e.stopPropagation(); e.preventDefault(); hideHowTo(); });
}
document.getElementById('howToOverlay').addEventListener('pointerdown', function(e){
  e.stopPropagation();
});

function bindBtn(id, fn) {
  var el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('pointerup', function(e){ e.stopPropagation(); e.preventDefault(); fn(); });
}



// Szünet gomb + overlay gombok
var pauseBtn = document.getElementById('pauseBtn');
if (pauseBtn) pauseBtn.addEventListener('pointerup', function(e){ e.stopPropagation(); e.preventDefault(); pauseGame(); });
bindBtn('resumeBtn', resumeGame);
bindBtn('exitBtn', exitToMenu);
var pauseOv = document.getElementById('pauseOverlay');
if (pauseOv) pauseOv.addEventListener('pointerdown', function(e){ e.stopPropagation(); });

// --- Új képernyők bekötése ---
bindBtn('startBtn', function () {
  var ss = document.getElementById('startScreen');
  if (ss) ss.style.display = 'none';
  if (typeof startBlazeIntro === 'function') startBlazeIntro();
});
bindBtn('miStage',        openStages);bindBtn('miOnline',       function(){ if (typeof NetMP !== 'undefined') NetMP.showLobby(); });
bindBtn('miTwo',          openPitchSelect);
bindBtn('miShop',         openShop);
bindBtn('shopBackBtn',    function(){ Screens.show('menu'); });
bindBtn('miSettings',     function(){ Screens.show('settings'); });
bindBtn('miHow',          showHowTo);
bindBtn('miExit',         exitGame);
bindBtn('stagesBackBtn',  function(){ Screens.show('menu'); });
bindBtn('pitchBackBtn',   function(){ Screens.show('menu'); });
if (typeof NetMP !== 'undefined') NetMP.autoJoin();   // opened from the other phone's QR (?join=CODE)
bindBtn('settingsBackBtn',function(){ Screens.show('menu'); });
bindBtn('resetProgressBtn', resetProgress);

// --- Hang ki/be kapcsoló (Settings) ---
function updateSoundLabel() {
  var b = document.getElementById('miSound');
  if (!b || typeof Sound === 'undefined') return;
  var on = Sound.isEnabled();
  b.innerHTML = '<span class="ico">' + (on ? '🔊' : '🔇') + '</span> Sound: ' + (on ? 'ON' : 'OFF');
}
function toggleSound() {
  if (typeof Sound === 'undefined') return;
  var on = !Sound.isEnabled();
  Sound.setEnabled(on);
  try { localStorage.setItem('bk_sound', on ? '1' : '0'); } catch (e) {}
  if (on) {
    Sound.unlock();
    var m = document.getElementById('menuScreen');
    if (m && m.style.display !== 'none') Sound.menu();
  }
  updateSoundLabel();
}
(function () {   // induláskor a mentett állapot
  if (typeof Sound === 'undefined') return;
  try { if (localStorage.getItem('bk_sound') === '0') Sound.setEnabled(false); } catch (e) {}
  updateSoundLabel();
})();
bindBtn('miSound', toggleSound);

// --- Vibráció ki/be (Settings) ---
function updateVibeLabel() {
  var b = document.getElementById('miVibe');
  if (!b || typeof Haptics === 'undefined') return;
  if (!Haptics.isSupported()) {          // pl. iOS Safari: nincs Vibration API
    b.className = 'menu-item soon';
    b.innerHTML = '<span class="ico">📳</span> Vibration: not supported';
    return;
  }
  var on = Haptics.isEnabled();
  b.innerHTML = '<span class="ico">' + (on ? '📳' : '📴') + '</span> Vibration: ' + (on ? 'ON' : 'OFF');
}
function toggleVibe() {
  if (typeof Haptics === 'undefined' || !Haptics.isSupported()) return;
  var on = !Haptics.isEnabled();
  Haptics.setEnabled(on);
  if (on) Haptics.paddle();              // azonnali visszajelzés: érzed, mit kapcsoltál be
  updateVibeLabel();
}
bindBtn('miVibe', toggleVibe);
updateVibeLabel();

// --- Csúszka-érzékenység 1-5 (Settings) ---
// Körbeér: 5 után újra 1. Egy gomb, nincs szükség csúszka-widgetre.
function updateSensLabel() {
  var b = document.getElementById('miSens');
  if (!b || typeof getSensLevel !== 'function') return;
  var v = getSensLevel();
  var bar = '';
  for (var i = 1; i <= 5; i++) bar += (i <= v ? '●' : '○');
  b.innerHTML = '<span class="ico">🎚</span> Sensitivity: ' + bar + ' ' + v;
}
function cycleSens() {
  if (typeof setSensLevel !== 'function') return;
  setSensLevel(getSensLevel() % 5 + 1);   // 1->2->3->4->5->1
  updateSensLabel();
  if (typeof Haptics !== 'undefined') Haptics.paddle();
}
bindBtn('miSens', cycleSens);
updateSensLabel();

// --- Profilnév ---
bindBtn('miName',     function () { openNamePrompt(false); });
bindBtn('nameOkBtn',  saveNameFromPrompt);
bindBtn('nameSkipBtn', closeNamePrompt);
(function () {
  var inp = document.getElementById('nameInput');
  if (inp) inp.addEventListener('keydown', function (e) {
    if (e.key === 'Enter')  { e.preventDefault(); saveNameFromPrompt(); }
    if (e.key === 'Escape') { e.preventDefault(); closeNamePrompt(); }
  });
  applyName();
})();
bindBtn('resultRetryBtn', retryStage);
bindBtn('resultNextBtn',  nextStage);
bindBtn('resultMenuBtn',  backToMenu);

window.addEventListener('resize', function(){ if(running) setup(); });

// Hang-feloldás az első felhasználói interakcióra (mobil autoplay-tiltás).
// Ha a menü már látszik (a videó tap nélkül ért véget), itt indul a menü-zene.
(function () {
  function unlockOnce() {
    if (typeof Sound === 'undefined') return;
    Sound.unlock();
    var m = document.getElementById('menuScreen');
    if (m && m.style.display !== 'none') Sound.menu();
    document.removeEventListener('pointerdown', unlockOnce);
    document.removeEventListener('keydown', unlockOnce);
  }
  document.addEventListener('pointerdown', unlockOnce);
  document.addEventListener('keydown', unlockOnce);
})();

setup(); loop();

// --- Android-app horgok (a MainActivity hívja) ---
// Vissza gomb: true = a játék kezelte, false = főmenüben vagyunk -> az app bezárul
window.bkBack = function () {
  var ho = document.getElementById('howToOverlay');
  if (ho && ho.style.display === 'flex') { hideHowTo(); return true; }
  if (running) { pauseGame(); return true; }
  if (paused) { resumeGame(); return true; }
  var ms = document.getElementById('menuScreen');
  if (ms && getComputedStyle(ms).display !== 'none') return false;
  if (typeof countdown !== 'undefined' && countdown > 0) return true;
  Screens.show('menu'); return true;
};
// Az app háttérbe kerül (hívás, kikapcsolt képernyő): meccs közben szünet
window.bkAppPause = function () { if (running) pauseGame(); };
