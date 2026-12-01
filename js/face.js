// Oko a Blaze Kickben – fent középen lebeg, a pálya felső széle fölött.
// Végig a LABDÁT nézi (fejmozgással), és a meccs alaphelyzeteire vált érzést.
// Az érzések István saját beállításai az Oko oldalról (számozott lista, lásd FEEL).
//   alap:              1 nyugodt
//   gyors labda:       4 meglepett   (a labda sebessége a meccs eddigi átlagának másfélszerese fölött)
//   gól neked:         3 boldog      (kb. 2 mp)
//   kapott gól:        6 szomorú     (kb. 2 mp)
//   hosszú passzolgatás (10+ ütés gól nélkül): 8 álmos
// 1 játékos módban és online is látszik (egy telefonon kettesben nem). Online mindkét telefonon a saját játékosának szurkol.
var Face = (function(){
  var FEEL = {
    1:{ open:1, smile:0, tilt:0, pupil:1, browY:0, browTilt:0, squeeze:0 },
    3:{ open:1.2, smile:0.9, tilt:0.05, pupil:1.5, browY:0.35, browTilt:0.2, squeeze:1 },
    4:{ open:1.4, smile:0, tilt:1, pupil:1.5, browY:1, browTilt:-0.05, squeeze:0 },
    6:{ open:1.4, smile:0.9, tilt:1, pupil:1, browY:1, browTilt:0.9, squeeze:1 },
    8:{ open:0.25, smile:0.5, tilt:-0.15, pupil:1.25, browY:-1, browTilt:-0.3, squeeze:1 }
  };
  var host, cv, oko = null, builtFor = -1, shown = false;
  var cur = 0, want = 1, wantSince = 0, holdUntil = 0, lastGoal = null, avgSpd = 0;
  var cvRect = null, rectAt = 0;   // a vászon helye: ritkán kérdezzük le (nem minden képkockában)

  function init() { host = document.getElementById('bkFace'); cv = document.getElementById('c'); }

  function build() {
    var R = Math.max(12, Math.round(PLY * 0.6));   // 50%-kal nagyobb: belelóghat a pályába
    host.innerHTML = '';
    oko = Oko(host, { size: R, shadow: false, rim: true, lowfx: true });
    cur = 0;
    builtFor = Math.round(PLY);
  }
  function setMood(n) { if (n !== cur) { cur = n; oko.setExpr(FEEL[n]); } }

  var frame = 0;
  function tick() {
    if (!host || !window.Oko) return;
    if ((++frame & 1) && shown) return;   // Oko 30 kép/mp-vel frissül (a játék 60-nal) – a mozgáson nem látszik, a telefonnak könnyebb
    var online = typeof NetMP !== 'undefined' && NetMP.active && NetMP.active();
    var cd = typeof countdown !== 'undefined' && countdown > 0;
    var show = (!is2P || online) && (running || goalScored || cd);
    if (show !== shown) {
      host.style.display = show ? '' : 'none'; shown = show; if (show) { avgSpd = 0; lastGoal = null; }
      // online a felvett bónuszok kiírása is fent középen van: a két kiírás Oko két oldalára kerül
      var bar = document.getElementById('bonusBanner');
      if (bar) { bar.classList.toggle('oko', show && online); bar.style.setProperty('--okoW', (Math.max(12, Math.round(PLY * 0.6)) * 4 + 16) + 'px'); }
    }
    if (!show) return;
    if (builtFor !== Math.round(PLY)) build();

    var now = performance.now();
    if (!cvRect || now - rectAt > 1000) { cvRect = cv.getBoundingClientRect(); rectAt = now; }
    var r = cvRect;
    var target = cd || !ballVisible ? { x: r.left + W / 2, y: r.top + H / 2 } : { x: r.left + bx * r.width / W, y: r.top + by * r.height / H };

    // érzés
    var sp = Math.hypot(bvx, bvy);
    if (running && !goalScored && sp > 0) avgSpd = avgSpd ? avgSpd * 0.995 + sp * 0.005 : sp;
    if (goalScored !== lastGoal) {
      // melyik kapu a „miénk”: 1 játékosnál és online vendégként a bal oldali játékos vagyunk (a jobb kapuba lövünk),
      // online házigazdaként a jobb oldali (a bal kapuba lövünk)
      var mine = online && NetMP.role && NetMP.role() === 'host' ? 'left' : 'right';
      if (goalScored === mine) { want = 3; holdUntil = now + 2000; oko.jump(2, { down: true }); }   // a te gólod: két ugrás
      else if (goalScored) { want = 6; holdUntil = now + 2000; }                                     // kapott gól
      lastGoal = goalScored;
    }
    if (now > holdUntil) {
      var w = 1;
      if (running && !goalScored && !cd) {
        if (avgSpd && sp > avgSpd * 1.5) { w = 4; holdUntil = now + 700; }    // gyors labda: csodálkozik, kicsit kitart
        else if (rallyHits >= 10) w = 8;                                         // hosszú passzolgatás: álmos
      }
      want = w;
    }
    if (want !== cur) setMood(want);

    // elhelyezés: a gömb közepe a pálya fölötti sáv közepén
    // a gömb teljesen látsszon felül (ugrás és lebegés is belefér); lefelé belelóghat a pályába
    var Rr = Math.max(12, Math.round(PLY * 0.6));
    var cyO = Math.max(PLY * 0.5, Rr * 1.12 + 2);
    oko.update({ cx: W / 2, floor: oko.floorFor(cyO), target: target, origin: { x: r.left + (W / 2) * r.width / W, y: r.top + cyO * r.height / H } });
  }
  return { init: init, tick: tick };
})();
Face.init();
