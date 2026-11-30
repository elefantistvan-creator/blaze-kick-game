// Arcocska a Blaze Kickben: fent középen ül, végig a LABDÁT nézi, és élőben éli át a meccset.
// Nem utólag reagál: minden képkockánál a játék állása alapján dönti el, mit érez.
//   - a labda a te kapud felé tart, és célba menne  -> aggódik (közel: pánik)
//   - a labda az ellenfél kapuja felé tart, és célba menne -> reménykedik
//   - hosszú passzolgatás, nincs veszély -> unatkozik
//   - pillanatok: gól neked / kapott gól / védés a kapud előtt / kapufa
// Csak 1 játékos módban látszik (2P-ben és online nem).
var Face = (function(){
  var m = null, host = null, cv = null;
  var cur = 'focus', want = 'focus', wantSince = 0;
  var lastGoal = null, lastVx = 0, busyUntil = 0, shown = false;

  function init() {
    host = document.getElementById('bkFace'); cv = document.getElementById('c');
    if (!host || !window.Mascot) return;
    m = Mascot(host, { size: 46, mood: 'focus', style: 'line' });
  }

  // hol érné el a labda az adott gólvonalat (a felső/alsó falról visszapattanva)
  function projectY(xLine) {
    if (!bvx) return null;
    var t = (xLine - bx) / bvx; if (t < 0) return null;
    var top = PLY + BR, h = PLH - 2*BR, y = by + bvy * t;
    if (h <= 0) return y;
    var r = (y - top) % (2*h); if (r < 0) r += 2*h;
    return top + (r <= h ? r : 2*h - r);
  }
  function onTarget(yAt) { return yAt !== null && yAt > GY - BR && yAt < GY + GH + BR; }
  function flash(mood, ms) { m.react(mood, ms); busyUntil = performance.now() + ms; }

  function tick() {
    if (!m) return;
    var online = typeof NetMP !== 'undefined' && NetMP.active && NetMP.active();
    var show = !is2P && !online && (running || goalScored || (typeof countdown !== 'undefined' && countdown > 0));
    if (show !== shown) { host.style.display = show ? '' : 'none'; shown = show; if (!show) { lastGoal = null; lastVx = 0; } }
    if (!show) return;

    // a szeme a labdán
    var r = cv.getBoundingClientRect();
    if (ballVisible) m.watch(r.left + bx * r.width / W, r.top + by * r.height / H); else m.watch(null);

    var now = performance.now();

    // pillanatok
    if (goalScored !== lastGoal) {
      if (goalScored === 'right') flash('happy', 1700);      // a te gólod
      else if (goalScored === 'left') flash('sad', 1700);    // kapott gól
      lastGoal = goalScored;
    }
    if (!goalScored && bvx && lastVx && (bvx > 0) !== (lastVx > 0)) {
      var post = Math.min(Math.abs(by - GY), Math.abs(by - (GY + GH))) < BR * 3;
      if (bx < PLX + PLW * 0.12) flash(post ? 'oops' : 'good', 900);   // a te kapud előtt: kapufa / védés
      else if (bx > PLX + PLW * 0.88 && post) flash('oops', 900);       // az ő kapufájuk: majdnem!
    }
    lastVx = bvx;
    if (now < busyUntil) return;

    // folyamatos állapot
    var w = 'focus';
    if (!goalScored && running && Date.now() - goalTime > 1200) {
      if (bvx < 0 && onTarget(projectY(PLX))) {
        var d = (bx - PLX) / PLW;
        w = d < 0.25 ? 'panic' : d < 0.55 ? 'worry' : 'focus';
      } else if (bvx > 0 && onTarget(projectY(PLX + PLW))) {
        if ((PLX + PLW - bx) / PLW < 0.35) w = 'hope';
      }
      if (w === 'focus' && rallyHits >= 10) w = 'bored';
    }
    if (w !== want) { want = w; wantSince = now; }
    if (want !== cur && now - wantSince > 120) { cur = want; m.set(cur); }   // 120 ms türelem: ne villogjon
  }

  return { init: init, tick: tick };
})();
Face.init();
