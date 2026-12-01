// Oko – sötét fagolyó világító, képernyőszerű szemekkel, mellette két kis lebegő gömbkéz (nincsenek hozzánőve).
// NÉZ: nem szemgolyóval, hanem FEJMOZGÁSSAL – az arca (szemek + szemöldök) a gömbön a célpont felé fordul,
// a fénypötty a helyén marad, így a golyó elfordulni látszik; a szem csak minimálisan mozdul fel/le.
// Lassan lebeg, pislog. Kifejezés (érzés) csúszkákkal, minden simítva változik:
//   open     szemnyitottság (0 csukott … 1 normál … 1.4 tágra nyílt)
//   smile    mosolygó szem (0 … 1 = félhold „^” szem)
//   tilt     ferdeség (−1 dühös: belső sarok le … +1 szomorú: belső sarok fel)
//   pupil    szem szélessége (0.5 … 1.5)
//   browY    szemöldök (−1 lent … +1 fent)
//   browTilt szemöldök dőlése (−1 belül le, dühös … +1 belül fel, aggódó)
//   squeeze  kezek összehúzása (0 … 1)
//
// Használat:  const o = Oko(hostElem, { size: 60 });        // size = a gömb sugara px-ben
//             o.setExpr({ open:1.2, smile:0.4 })            // amit nem adsz meg, alapértékre áll
//             o.update({ cx, floor, target:{x,y} })         // minden képkockán; cx, floor a host szülőjében (px), target képernyő-koordináta
'use strict';
(function(){
  const NS = 'http://www.w3.org/2000/svg', EC = '#8ff2da';
  const clamp = (v,a,b) => v<a?a:v>b?b:v;
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for(const k in attrs) e.setAttribute(k, attrs[k]); if(parent) parent.appendChild(e); return e; };
  const DEF = { open:1, smile:0, tilt:0, pupil:1, browY:0, browTilt:0, squeeze:0 };
  let uid = 0;

  function Oko(host, o={}){
    const id = ++uid, R = o.size || 60;
    const W = Math.ceil(R*4), H = Math.ceil(R*2.75), cx = W/2, cy = R*1.2;
    const shadowY = cy + R*1.32;
    host.style.position = 'absolute'; host.style.width = W+'px'; host.style.height = H+'px'; host.style.pointerEvents = 'none';

    const svg = el('svg', { width:W, height:H, viewBox:`0 0 ${W} ${H}`, style:'overflow:visible;display:block', 'aria-hidden':'true' }, host);
    const defs = el('defs', {}, svg);
    const rg = el('radialGradient', { id:`oB${id}`, cx:'38%', cy:'32%', r:'72%' }, defs);
    [['0','#5c4b3c'],['.55','#3a2e25'],['1','#221a14']].forEach(([of,c])=>el('stop', { offset:of, 'stop-color':c }, rg));
    const hg = el('radialGradient', { id:`oH${id}`, cx:'38%', cy:'30%', r:'75%' }, defs);
    [['0','#5c4b3c'],['1','#2a2019']].forEach(([of,c])=>el('stop', { offset:of, 'stop-color':c }, hg));
    const gl = el('filter', { id:`oG${id}`, x:'-60%', y:'-60%', width:'220%', height:'220%' }, defs);
    el('feGaussianBlur', { in:'SourceGraphic', stdDeviation:Math.max(1.2, R*0.05), result:'b' }, gl);
    const fm = el('feMerge', {}, gl); el('feMergeNode', { in:'b' }, fm); el('feMergeNode', { in:'SourceGraphic' }, fm);
    const cp = el('clipPath', { id:`oC${id}` }, defs); el('circle', { cx:0, cy:0, r:R*0.97 }, cp);

    const shadow = el('ellipse', { cx, cy:shadowY, rx:R*0.78, ry:R*0.12, fill:'#000', opacity:'.32' }, svg);
    if(o.shadow === false) shadow.style.display = 'none';
    const bodyG = el('g', {}, svg);                          // lebegés + billenés
    el('circle', { cx:0, cy:0, r:R, fill:`url(#oB${id})` }, bodyG);
    if(o.rim) el('circle', { cx:0, cy:0, r:R - 0.5, fill:'none', stroke:'#cfe9ff', 'stroke-width':1, opacity:'.28' }, bodyG);   // halvány perem sötét háttér elé
    const grain = el('g', { 'clip-path':`url(#oC${id})`, stroke:'#6b5847', 'stroke-width':Math.max(1, R*0.03), fill:'none', opacity:'.45' }, bodyG);
    el('path', { d:`M${-R*1.1} ${-R*0.2} Q0 ${-R*0.4} ${R*1.1} ${-R*0.12}` }, grain);
    el('path', { d:`M${-R*1.1} ${R*0.38} Q0 ${R*0.22} ${R*1.1} ${R*0.46}` }, grain);
    el('ellipse', { cx:-R*0.32, cy:-R*0.5, rx:R*0.3, ry:R*0.16, fill:'#fff', opacity:'.12', transform:'rotate(-18)' }, bodyG);
    const face = el('g', {}, bodyG);
    // lowfx: telefonbarát mód – elmosás-szűrő helyett olcsó „ragyogás” (széles, halvány szegély a szem mögött)
    const fx = o.lowfx ? {} : { filter:`url(#oG${id})` };
    const halos = o.lowfx ? [0,1].map(()=>el('path', { fill:'none', stroke:EC, 'stroke-width':Math.max(2, R*0.11), 'stroke-linejoin':'round', opacity:'.28' }, face)) : null;
    const eyes = [el('path', { fill:EC, ...fx }, face), el('path', { fill:EC, ...fx }, face)];
    const brows = [0,1].map(()=>el('path', { fill:'none', stroke:EC, 'stroke-width':Math.max(1.4, R*0.045), 'stroke-linecap':'round', opacity:'.9', ...fx }, face));
    const hands = [-1,1].map(()=>{
      const g = el('g', {}, svg);
      el('circle', { cx:0, cy:0, r:R*0.2, fill:`url(#oH${id})` }, g);
      if(o.rim) el('circle', { cx:0, cy:0, r:R*0.2 - 0.4, fill:'none', stroke:'#cfe9ff', 'stroke-width':0.8, opacity:'.28' }, g);
      el('circle', { cx:-R*0.06, cy:-R*0.07, r:R*0.06, fill:'#fff', opacity:'.13' }, g);
      return g;
    });

    // --- állapot ---
    const E = { ...DEF }; let T = { ...DEF };
    let tx = 0, ty = 0, ex = 0, ey = 0, last = 0, t0 = performance.now();
    let blinkStart = -1, blinkDur = 120, nextBlink = 0;
    let hopStart = -1, hopN = 0, hopDown = false;          // ugrás
    let lastL = null, lastT = null, hostRect = null;        // elhelyezés gyorsítótár (nincs képkockánkénti layout-lekérdezés)
    const hp = [null, null];                                  // kezek simított helye (lekésve követnek)

    function eyePath(i, x, y, lid){
      const w = R*0.145*E.pupil*(1 - 0.22*Math.abs(tx)), hgt = R*0.185;
      const open = Math.max(0.05, E.open*lid);
      const top = hgt*open, bot = Math.max(-top*0.5, hgt*open*(1 - 1.5*E.smile));
      const inner = -E.tilt*hgt*0.55, outer = E.tilt*hgt*0.12;   // belső sarok a fej közepe felé
      const yL = y + (i===0 ? outer : inner), yR = y + (i===0 ? inner : outer), k = 1.3;
      return `M${x-w} ${yL} C${x-w} ${yL-top*k} ${x+w} ${yR-top*k} ${x+w} ${yR} C${x+w} ${yR+bot*k} ${x-w} ${yL+bot*k} ${x-w} ${yL} Z`;
    }

    function update(s){
      const L = Math.round(s.cx - cx), Tp = Math.round(s.floor - shadowY);
      if(L !== lastL || Tp !== lastT){ host.style.left = L+'px'; host.style.top = Tp+'px'; lastL = L; lastT = Tp; hostRect = null; }
      const now = performance.now(), dt = last ? Math.min(100, now-last) : 16.7; last = now;
      const a = 1 - Math.exp(-dt/140);
      for(const k in DEF) E[k] += (T[k] - E[k]) * a;

      // fej: a célpont felé fordul (lassabb), a szem kicsit előbb mozdul fel/le (gyorsabb)
      let ox, oy;
      if(s.origin){ ox = s.origin.x; oy = s.origin.y; }                       // a hívó adja: a gömb közepe a képernyőn
      else { if(!hostRect) hostRect = host.getBoundingClientRect(); ox = hostRect.left + cx; oy = hostRect.top + cy; }
      const vx = s.target.x - ox, vy = s.target.y - oy, d = Math.hypot(vx, vy) || 1, kk = Math.min(1, d/(R*4));
      const wantX = clamp(vx/d*kk, -1, 1), wantY = clamp(vy/d*kk, -1, 1);
      tx += (wantX - tx) * (1 - Math.exp(-dt/170));
      ty += (wantY - ty) * (1 - Math.exp(-dt/170));
      ey += (wantY - ey) * (1 - Math.exp(-dt/70));

      // pislogás 2,4–5,8 mp-enként; tágra nyílt szemnél ritkábban, álmosnál gyakrabban és lassabban
      const sleepy = clamp(1 - E.open, 0, 1);
      if(!nextBlink) nextBlink = now + 1500;
      if(blinkStart < 0 && now >= nextBlink){
        blinkStart = now; blinkDur = 120 + 180*sleepy;
        nextBlink = now + (2400 + Math.random()*3400) * (E.open > 1.1 ? 1.8 : 1) * (1 - 0.5*sleepy);
      }
      let lid = 1;
      if(blinkStart >= 0){ const p = (now-blinkStart)/blinkDur; if(p >= 1) blinkStart = -1; else lid = Math.max(0.05, p < 0.45 ? 1 - p/0.45 : (p-0.45)/0.55); }

      // lebegés
      const t = (now - t0)/1000, bob = Math.sin(t*1.6)*R*0.035;
      // ugrás: hopN ugrás egymás után; down: a „talaj” lejjebb van, a csúcs a normál helyen (kevés hely fölötte)
      let jy = 0, sq = 0;
      if(hopStart >= 0){
        const ph = (now - hopStart)/380;                       // egy ugrás 380 ms
        if(ph >= hopN) hopStart = -1;
        else {
          const h = Math.abs(Math.sin(Math.PI*ph)), env = Math.min(1, ph/0.15, (hopN-ph)/0.15), A = R*0.75;
          jy = hopDown ? A*(1-h)*env : -A*h;
          sq = 0.13*(1-h)*env;                                  // földet éréskor lapul
        }
      }
      const by0 = cy + bob + jy;
      bodyG.setAttribute('transform', `translate(${cx} ${by0}) rotate(${(tx*5).toFixed(2)}) scale(${(1+sq).toFixed(3)} ${(1-sq).toFixed(3)})`);
      shadow.setAttribute('rx', R*0.78*(1 - bob/R*0.6)); shadow.setAttribute('opacity', (0.32 - bob/R*0.4).toFixed(3));
      grain.setAttribute('transform', `translate(${(tx*R*0.16).toFixed(2)} ${(ty*R*0.06).toFixed(2)})`);

      // arc a gömbön: fordul a célpont felé; a szem minimálisan fel/le
      const fx = tx*R*0.34, fy = ty*R*0.17 + (ey - ty)*R*0.04 + ey*R*0.03;
      const exs = [-R*0.3, R*0.3], eyY = -R*0.04;
      for(let i=0;i<2;i++){
        const x = fx + exs[i]*(1 - 0.18*Math.abs(tx)) + (i===0 ? -1 : 1)*0;
        const ed = eyePath(i, x, fy + eyY, lid);
        eyes[i].setAttribute('d', ed); if(halos) halos[i].setAttribute('d', ed);
        const bw = R*0.15*E.pupil, by = fy + eyY - R*0.3 - E.browY*R*0.08;
        brows[i].setAttribute('d', `M${x-bw} ${by} Q${x} ${by - R*0.05} ${x+bw} ${by}`);
        const ang = (i===0 ? -1 : 1) * E.browTilt * 16;
        brows[i].setAttribute('transform', `rotate(${ang.toFixed(1)} ${x} ${by})`);
      }

      // kezek: külön lebegnek, a fordulást kicsit követik; szorításnál közelebb és feljebb jönnek
      // a kezek lekésve, rugósan követik a testet (ugrásnál, fordulásnál is)
            hands.forEach((g,i)=>{
        const side = i===0 ? -1 : 1;
        const wx = cx + side*R*(1.45 - 0.22*E.squeeze) + tx*R*0.18;
        const wy = by0 + R*0.35 - E.squeeze*R*0.12 + Math.sin(t*1.9 + i*1.7)*R*0.05;
        if(!hp[i]) hp[i] = { x:wx, y:wy };
        const a2 = 1 - Math.exp(-dt/(i===0 ? 150 : 190));          // a két kéz kicsit eltérő késéssel
        hp[i].x += (wx - hp[i].x)*a2; hp[i].y += (wy - hp[i].y)*a2;
        g.setAttribute('transform', `translate(${hp[i].x.toFixed(2)} ${hp[i].y.toFixed(2)})`);
      });
    }
    // center: a gömb közepe kerüljön ide (a host szülőjében, px) – lebegő elhelyezéshez árnyék nélkül
    return { update, setExpr(x){ T = { ...DEF, ...(x||{}) }; }, DEF, floorFor(centerY){ return centerY - cy + shadowY; },
      jump(n=2, opt={}){ hopStart = performance.now(); hopN = n; hopDown = !!opt.down; } };
  }
  Oko.DEF = DEF;
  window.Oko = Oko;
})();
