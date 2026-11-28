// ============================================================
// BALL3D — valódi gömbként guruló focilabda
//
// A labdának van egy 3D tájolása (3x3 forgatási mátrix). Minden fizikai
// lépésben a mozgás irányára merőleges tengely körül fordul el, pont annyit,
// amennyit egy a földön guruló labda fordulna (a csavar a függőleges tengely
// körül forgatja). Rajzoláskor a 12 fekete ötszög és a varratok a gömbről
// vetülnek a képre: a pereme felé összenyomódnak, a túloldalra átfordulnak.
// A minta a csonka ikozaéder (a klasszikus 32 foltos labda).
// ============================================================
var Ball3D = (function () {
  var MAIN = { M: [1,0,0, 0,1,0, 0,0,1] };  // a játéklabda tájolása (test -> világ: x jobbra, y le, z a néző felé)
  var M = MAIN.M;                            // az éppen kezelt labdáé (a kapuban pihenőknek saját van)
  var ROLL = 0.5;                         // a valódi gurulás fele: 60 kép/mp mellett a teljes
                                          // sebesség már villódzna (kocsikerék-hatás)
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0]/l, v[1]/l, v[2]/l]; }

  // --- a minta: ikozaéder csúcsai = ötszögek közepe ---
  var t = (1 + Math.sqrt(5)) / 2, V = [], E = [], i, j;
  [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]]
    .forEach(function (p) { V.push(norm(p)); });
  var d0 = 1e9;
  for (i = 0; i < 12; i++) for (j = i+1; j < 12; j++) {
    var d = Math.hypot(V[i][0]-V[j][0], V[i][1]-V[j][1], V[i][2]-V[j][2]);
    if (d < d0 - 1e-6) d0 = d;
  }
  for (i = 0; i < 12; i++) for (j = i+1; j < 12; j++)
    if (Math.abs(Math.hypot(V[i][0]-V[j][0], V[i][1]-V[j][1], V[i][2]-V[j][2]) - d0) < 1e-6) E.push([i, j]);
  function third(a, b) { return norm([a[0]+(b[0]-a[0])/3, a[1]+(b[1]-a[1])/3, a[2]+(b[2]-a[2])/3]); }
  // ötszögek: minden csúcs körül a szomszéd élek harmadoló pontjai, körbe rendezve
  var PENT = V.map(function (c, ci) {
    var pts = [];
    E.forEach(function (e) { if (e[0] === ci) pts.push(third(c, V[e[1]])); else if (e[1] === ci) pts.push(third(c, V[e[0]])); });
    var u = norm(pts[0].map(function (x, k) { return x - c[k]*(pts[0][0]*c[0]+pts[0][1]*c[1]+pts[0][2]*c[2]); }));
    var w = [c[1]*u[2]-c[2]*u[1], c[2]*u[0]-c[0]*u[2], c[0]*u[1]-c[1]*u[0]];
    pts.sort(function (p, q) {
      return Math.atan2(p[0]*w[0]+p[1]*w[1]+p[2]*w[2], p[0]*u[0]+p[1]*u[1]+p[2]*u[2]) -
             Math.atan2(q[0]*w[0]+q[1]*w[1]+q[2]*w[2], q[0]*u[0]+q[1]*u[1]+q[2]*u[2]);
    });
    return { c: c, pts: pts };
  });
  // varratok a hatszögek között: minden ikozaéder-él középső harmada
  var SEAM = E.map(function (e) { return [third(V[e[0]], V[e[1]]), third(V[e[1]], V[e[0]])]; });

  function rot(axis, ang) {               // Rodrigues: R = I cos + [k]x sin + kk^T (1-cos)
    var x = axis[0], y = axis[1], z = axis[2], c = Math.cos(ang), s = Math.sin(ang), C = 1 - c;
    return [c+x*x*C, x*y*C-z*s, x*z*C+y*s,  y*x*C+z*s, c+y*y*C, y*z*C-x*s,  z*x*C-y*s, z*y*C+x*s, c+z*z*C];
  }
  function mul(A, B) {
    var R = [], r, k;
    for (r = 0; r < 3; r++) for (k = 0; k < 3; k++) R[r*3+k] = A[r*3]*B[k] + A[r*3+1]*B[3+k] + A[r*3+2]*B[6+k];
    return R;
  }
  function ortho() {                      // a kerekítési hibák ne torzítsák el a labdát
    var a = norm([M[0], M[3], M[6]]), b = [M[1], M[4], M[7]];
    var d = a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; b = norm([b[0]-a[0]*d, b[1]-a[1]*d, b[2]-a[2]*d]);
    var c = [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    M = [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]];
  }
  function W(p) { return [M[0]*p[0]+M[1]*p[1]+M[2]*p[2], M[3]*p[0]+M[4]*p[1]+M[5]*p[2], M[6]*p[0]+M[7]*p[1]+M[8]*p[2]]; }

  // egy fizikai lépés: vx,vy px/lépés, r sugár, spin = csavar (rad/lépés)
  function step(vx, vy, r, spin, o) {
    o = o || MAIN; M = o.M;
    var v = Math.hypot(vx, vy);
    if (v > 1e-4 && r > 0) M = mul(rot([-vy/v, vx/v, 0], (v / r) * ROLL), M);
    if (spin) M = mul(rot([0, 0, 1], spin), M);
    ortho(); o.M = M;
  }

  // a pont a képen; a túloldali pontot a peremre húzzuk (így a folt szépen "lebukik")
  function scr(p, r) {
    if (p[2] >= 0) return [p[0]*r, p[1]*r];
    var l = Math.hypot(p[0], p[1]) || 1; return [p[0]/l*r, p[1]/l*r];
  }

  // rajz: MÁR eltolt rendszerben (közép = 0,0), a gömb alapszíne már fent van
  function paint(r, fill, seam, o) {
    M = (o || MAIN).M;
    ctx.save();
    if (!o && typeof ballSquishDir === 'number') ctx.rotate(-ballSquishDir);   // a minta ne forogjon a lapulással
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI*2); ctx.clip();
    if (seam && r > 5) {
      ctx.strokeStyle = seam; ctx.lineWidth = Math.max(0.6, r*0.05); ctx.beginPath();
      SEAM.forEach(function (s) {
        var a = W(s[0]), b = W(s[1]);
        if (a[2] < -0.05 && b[2] < -0.05) return;
        var pa = scr(a, r), pb = scr(norm([(a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2]), r), pc = scr(b, r);
        ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.lineTo(pc[0], pc[1]);
      });
      ctx.stroke();
    }
    ctx.fillStyle = fill;
    PENT.forEach(function (P) {
      var c = W(P.c); if (c[2] < -0.35) return;          // teljesen a túloldalon
      ctx.beginPath();
      for (var k = 0; k < 5; k++) {
        var a = W(P.pts[k]), b = W(P.pts[(k+1)%5]);
        var m = norm([(a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2]);   // ívelt oldal
        var pa = scr(a, r), pm = scr(m, r);
        if (k === 0) ctx.moveTo(pa[0], pa[1]); else ctx.lineTo(pa[0], pa[1]);
        ctx.lineTo(pm[0], pm[1]);
      }
      ctx.closePath(); ctx.fill();
    });
    // gömbárnyék a perem felé: ettől lesz gömb, nem korong
    var g = ctx.createRadialGradient(-r*0.25, -r*0.3, r*0.45, 0, 0, r*1.02);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = g; ctx.fillRect(-r, -r, 2*r, 2*r);
    ctx.restore();
  }

  // másolat a játéklabda tájolásáról: a gól után a kapuba pottyanó labda ugyanazzal az arcával folytatja
  function snap() { return { M: MAIN.M.slice() }; }
  return { step: step, paint: paint, snap: snap };
})();
