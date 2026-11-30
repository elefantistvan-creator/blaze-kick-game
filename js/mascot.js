// Arcocska – emoji-szerű kis fej, alatta külön lebegő kis kéz. Önálló, bármelyik projektbe átvihető.
// Használat:  const m = Mascot(hostElem, { size:64, mood:'idle', style:'line' });   // style:'line' = csak vonalak
//             m.react('happy')  // 2,2 mp-ig, aztán vissza az alaphangulatba
//             m.set('think')    // tartós alaphangulat
// Hangulatok: idle · happy · good · oops · meh · sad · dk · think · wave · nod · point
// Élő (folyamatos) állapotok: focus · worry · panic · hope · bored   ·   m.watch(x,y) = ezt nézze (pl. a labdát)
// A szeme követi az ujjat / egeret, magától pislog, néha körbenéz; a kéz finoman lebeg.
'use strict';
(function(){
  const C = { face:'#ffcf3f', edge:'#f0a91c', line:'#b67a0c', cheek:'#ff8f7a', ink:'#3a2410', tongue:'#e8566a' };
  const EYES = [[44,50],[76,50]];
  const all = new Set();
  let px = null, py = null;

  const css = document.createElement('style');
  css.textContent = `
  .msc{display:inline-block;line-height:0;flex:none;vertical-align:middle}
  .msc svg{overflow:visible;display:block;width:100%;height:100%}
  .msc .hf{transform-box:view-box;transform-origin:60px 100px}
  .msc .hn{transition:transform .3s cubic-bezier(.3,1.4,.5,1)}
  .msc .fl{animation:mscF 2.6s ease-in-out infinite}
  .msc.a-bounce .hf{animation:mscB .55s ease}
  .msc.a-nod .hf{animation:mscN .6s ease}
  .msc.a-shake .hf{animation:mscS .45s ease}
  .msc.a-tilt .hf{animation:mscT 1s ease}
  .msc.a-wave .hw{animation:mscW .9s ease}
  .msc.a-pop .hw{animation:mscP .5s ease}
  .msc .hw{transform-box:fill-box;transform-origin:50% 100%}
  .msc .lid{transition:height .12s ease}
  .msc .low{transition:height .12s ease,y .12s ease}
  .msc .brow{transition:transform .2s ease}
  .msc .pu{transition:transform .08s linear}
  @keyframes mscF{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
  @keyframes mscB{0%,100%{transform:translateY(0)}35%{transform:translateY(-8px) scale(1.03)}65%{transform:translateY(2px)}}
  @keyframes mscN{0%,100%{transform:rotate(0)}30%{transform:translateY(4px) rotate(3deg)}70%{transform:rotate(-1deg)}}
  @keyframes mscS{0%,100%{transform:translateX(0)}20%{transform:translateX(-5px)}40%{transform:translateX(5px)}60%{transform:translateX(-3px)}80%{transform:translateX(3px)}}
  @keyframes mscT{0%,100%{transform:rotate(0)}40%,70%{transform:rotate(-9deg)}}
  @keyframes mscW{0%,100%{transform:rotate(0)}20%,60%{transform:rotate(-24deg)}40%,80%{transform:rotate(20deg)}}
  @keyframes mscP{0%{transform:scale(.6)}60%{transform:scale(1.15)}100%{transform:scale(1)}}
  @media (prefers-reduced-motion:reduce){.msc *{animation:none!important;transition:none!important}}`;
  document.head.appendChild(css);

  // kézformák (a kéz saját 0,0 pontja a csukló közepe, felfelé néz); HG = a kéz színátmenete
  const P = `fill="url(#HG)" stroke="${C.line}" stroke-width="2" stroke-linejoin="round"`;
  const HANDS = {
    open: `
      <rect x="-15" y="-31" width="7" height="17" rx="3.5" ${P} transform="rotate(-14 -11 -16)"/>
      <rect x="-7.5" y="-36" width="7" height="22" rx="3.5" ${P}/>
      <rect x="0.5" y="-35" width="7" height="21" rx="3.5" ${P}/>
      <rect x="8" y="-30" width="6.5" height="17" rx="3.25" ${P} transform="rotate(10 11 -16)"/>
      <rect x="-15" y="-20" width="30" height="22" rx="10" ${P}/>
      <rect x="-21" y="-17" width="7.5" height="16" rx="3.75" ${P} transform="rotate(-48 -17 -6)"/>`,
    thumb: `
      <rect x="-9" y="-19" width="25" height="21" rx="8" ${P}/>
      <circle cx="12" cy="-15" r="4.6" ${P}/><circle cx="12" cy="-7" r="4.6" ${P}/><circle cx="12" cy="0" r="4.2" ${P}/>
      <rect x="-15" y="-37" width="9.5" height="24" rx="4.75" ${P} transform="rotate(-14 -10 -16)"/>
      <path d="M-6 -12 h14 M-6 -5 h14" stroke="${C.line}" stroke-width="1.5" stroke-linecap="round" opacity=".55"/>`,
    point: `
      <rect x="-14" y="-17" width="26" height="19" rx="8" ${P}/>
      <circle cx="-9" cy="-17" r="4.4" ${P}/><circle cx="-1" cy="-18" r="4.4" ${P}/>
      <rect x="4" y="-42" width="7.5" height="29" rx="3.75" ${P} transform="rotate(8 8 -14)"/>
      <rect x="-18" y="-9" width="15" height="7.5" rx="3.75" ${P} transform="rotate(-20 -10 -5)"/>`
  };

  // szájak: [d, kitöltött-e]
  const MOUTH = {
    smile: ['M46 76 Q60 87 74 76', 0],
    grin:  ['M42 72 Q60 98 78 72 Q60 78 42 72 Z', 1],
    o:     ['M60 72 a6 8 0 1 0 0.1 0 Z', 1],
    flat:  ['M50 79 Q60 81 70 79', 0],
    wavy:  ['M46 80 q3.5 -4 7 0 t7 0 t7 0 t7 0', 0],
    frown: ['M48 83 Q60 74 72 83', 0],
    side:  ['M54 80 Q63 79 70 74', 0],
    open:  ['M48 74 Q60 90 72 74 Q60 78 48 74 Z', 1]
  };

  // lid = felső szemhéj (0 = tágra nyílt) · low = alsó szemhéj (mosolygó szem) · brow = [fel/le, dőlés]
  // mouth · hand = kézforma · hp = kéz helye · hr = kéz dőlése · look = kötött nézés · anim · pr = pupilla
  const MOODS = {
    idle:  { lid:3, low:0, brow:[0,0],   mouth:'smile', hand:'open',  hp:[60,148], hr:0 },
    happy: { lid:2, low:9, brow:[-4,0],  mouth:'grin',  hand:'thumb', hp:[90,146], hr:8,  anim:'bounce' },
    good:  { lid:2, low:6, brow:[-2,0],  mouth:'smile', hand:'thumb', hp:[88,148], hr:6,  anim:'nod' },
    oops:  { lid:0, low:0, brow:[-7,12], mouth:'o',     hand:'open',  hp:[30,140], hr:-18, anim:'shake', pr:4 },
    meh:   { lid:6, low:0, brow:[1,-10], mouth:'wavy',  hand:'open',  hp:[60,150], hr:0,  anim:'nod' },
    sad:   { lid:7, low:0, brow:[2,-14], mouth:'frown', hand:'open',  hp:[60,152], hr:0,  anim:'tilt' },
    dk:    { lid:4, low:3, brow:[-1,-6], mouth:'flat',  hand:'open',  hp:[92,142], hr:10, anim:'wave' },
    think: { lid:5, low:0, brow:[-2,9],  mouth:'side',  hand:'point', hp:[84,128], hr:-25, look:[-0.7,-0.8] },
    wave:  { lid:2, low:5, brow:[-2,0],  mouth:'smile', hand:'open',  hp:[94,140], hr:10, anim:'wave' },
    nod:   { lid:3, low:2, brow:[0,0],   mouth:'smile', hand:'open',  hp:[60,148], hr:0,  anim:'nod' },
    point: { lid:2, low:3, brow:[-2,0],  mouth:'smile', hand:'point', hp:[94,144], hr:35, anim:'pop' },
    // folyamatos (élő) állapotok – nincs mozdulat, hogy képkockánként váltva se rángasson
    focus: { lid:2, low:0, brow:[-1,0],  mouth:'flat',  hand:'open',  hp:[60,148], hr:0 },
    worry: { lid:0, low:0, brow:[-3,-12],mouth:'wavy',  hand:'point', hp:[66,124], hr:-8 },
    panic: { lid:0, low:0, brow:[-7,-15],mouth:'o',     hand:'open',  hp:[28,132], hr:-22, pr:4 },
    hope:  { lid:0, low:2, brow:[-6,0],  mouth:'open',  hand:'thumb', hp:[94,140], hr:-6 },
    bored: { lid:8, low:0, brow:[2,0],   mouth:'flat',  hand:'open',  hp:[60,152], hr:0 }
  };

  let uid = 0;
  function svg(id, line){
    if(line) return svgLine(id);
    const eye = ([x,y],i) => `
      <clipPath id="ec${id}${i}"><ellipse cx="${x}" cy="${y}" rx="9" ry="12"/></clipPath>
      <ellipse cx="${x}" cy="${y}" rx="9" ry="12" fill="#fff"/>
      <g class="pu"><ellipse cx="${x}" cy="${y+1}" rx="5.6" ry="6.6" fill="${C.ink}" class="pc"/><circle cx="${x+2}" cy="${y-2}" r="2" fill="#fff"/></g>
      <g clip-path="url(#ec${id}${i})">
        <rect class="lid" x="${x-10}" y="${y-13}" width="20" height="3" fill="url(#FG${id})"/>
        <rect class="low" x="${x-10}" y="${y+13}" width="20" height="0" fill="url(#FG${id})"/></g>
      <path class="brow" d="M${x-7} ${y-19} Q${x} ${y-23} ${x+7} ${y-19}" stroke="${C.ink}" stroke-width="3" fill="none" stroke-linecap="round" style="transform-box:view-box;transform-origin:${x}px ${y-20}px"/>`;
    return `<svg viewBox="0 0 120 170">
      <defs>
        <radialGradient id="FG${id}" cx="40%" cy="32%" r="75%"><stop offset="0" stop-color="#ffe27a"/><stop offset=".6" stop-color="${C.face}"/><stop offset="1" stop-color="${C.edge}"/></radialGradient>
        <radialGradient id="HG${id}" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="${C.face}"/></radialGradient>
      </defs>
      <ellipse cx="60" cy="163" rx="22" ry="3.5" fill="#000" opacity=".18"/>
      <g class="hf">
        <circle cx="60" cy="58" r="46" fill="url(#FG${id})" stroke="${C.line}" stroke-width="2"/>
        <ellipse cx="36" cy="26" rx="10" ry="4.5" fill="#fff" opacity=".35" transform="rotate(-35 36 26)"/>
        <ellipse cx="30" cy="72" rx="7" ry="4.5" fill="${C.cheek}" opacity=".45"/><ellipse cx="90" cy="72" rx="7" ry="4.5" fill="${C.cheek}" opacity=".45"/>
        ${EYES.map(eye).join('')}
        <path class="mo" d="" stroke="${C.ink}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
        <path class="tg" d="M52 83 Q60 91 68 83 Q60 80 52 83 Z" fill="${C.tongue}" style="display:none"/>
      </g>
      <g class="hn" style="transform:translate(60px,148px)"><g class="fl"><g class="hw"></g></g></g>
    </svg>`;
  }

  // VONALAS stílus: nincs kitöltött fej, csak vonalak (fehér, enyhe árnyékkal – sötét és zöld háttéren is látszik)
  const LC = '#ffffff';
  function svgLine(id){
    const eye = ([x,y],i) => `
      <clipPath id="ec${id}${i}"><ellipse class="eyc" cx="${x}" cy="${y}" rx="9" ry="12"/></clipPath>
      <ellipse class="eyo" cx="${x}" cy="${y}" rx="9" ry="12" fill="none" stroke="${LC}" stroke-width="2.6"/>
      <g clip-path="url(#ec${id}${i})"><g class="pu"><ellipse cx="${x}" cy="${y+1}" rx="4.6" ry="5.4" fill="${LC}" class="pc"/></g></g>
      <path class="brow" d="M${x-7} ${y-19} Q${x} ${y-23} ${x+7} ${y-19}" stroke="${LC}" stroke-width="3" fill="none" stroke-linecap="round" style="transform-box:view-box;transform-origin:${x}px ${y-20}px"/>`;
    return `<svg viewBox="0 0 120 170">
      <defs><filter id="OL${id}" x="-20%" y="-20%" width="140%" height="140%">
        <feMorphology in="SourceAlpha" operator="erode" radius="2.3" result="e"/>
        <feComposite in="SourceGraphic" in2="e" operator="out"/></filter></defs>
      <g class="hf">
        <circle cx="60" cy="58" r="46" fill="none" stroke="${LC}" stroke-width="2.2" opacity=".85"/>
        ${EYES.map(eye).join('')}
        <path class="mo" d="" stroke="${LC}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
        <path class="tg" d="" style="display:none"/>
      </g>
      <g class="hn" style="transform:translate(60px,148px)"><g class="fl"><g class="hw" filter="url(#OL${id})"></g></g></g>
    </svg>`;
  }

  function Mascot(host, o={}){
    const id = ++uid;
    const wrap = document.createElement('span');
    wrap.className = 'msc';
    const size = o.size || 64;
    wrap.style.width = size+'px'; wrap.style.height = Math.round(size*170/120)+'px';
    const line = o.style === 'line';
    if(line) wrap.style.filter = 'drop-shadow(0 1px 1.5px rgba(0,0,0,.65))';
    wrap.innerHTML = svg(id, line);
    host.appendChild(wrap);
    const q = s => wrap.querySelectorAll(s), one = s => wrap.querySelector(s);
    let mood = 'idle', base = o.mood || 'idle', backT = null, glance = null, handNow = '', tgt = null;

    function apply(name){
      const m = MOODS[name] || MOODS.idle; mood = name;
      q('.lid').forEach(r=>r.setAttribute('height', m.lid));
      if(line){ const ry = Math.max(1.6, 12 - m.lid*1.05 - m.low*0.8); q('.eyo,.eyc').forEach(e=>e.setAttribute('ry', ry)); }
      q('.low').forEach((r,i)=>{ r.setAttribute('y', EYES[i][1]+13-m.low); r.setAttribute('height', m.low); });
      q('.brow').forEach((b,i)=>{ b.style.transform = `translateY(${m.brow[0]}px) rotate(${i===0?m.brow[1]:-m.brow[1]}deg)`; });
      q('.pc').forEach(c=>{ const r = m.pr||5.6; c.setAttribute('rx', r); c.setAttribute('ry', r*1.18); });
      const [d, filled] = MOUTH[m.mouth];
      const mo = one('.mo'); mo.setAttribute('d', d); mo.setAttribute('fill', filled && !line ? C.ink : 'none');
      one('.tg').style.display = m.mouth==='grin' && !line ? '' : 'none';
      if(m.hand !== handNow){
        let h = HANDS[m.hand].replace(/url\(#HG\)/g, `url(#HG${id})`);
        if(line) h = h.replace(/fill="url\(#HG\d+\)"/g, `fill="${LC}"`).replace(/stroke="[^"]*"/g, 'stroke="none"').replace(/<path[^>]*\/>/g, '');   // vonalasnál: kitöltött forma, a szűrő csak a körvonalát hagyja meg
        one('.hw').innerHTML = h; handNow = m.hand;
      }
      one('.hn').style.transform = `translate(${m.hp[0]}px,${m.hp[1]}px) rotate(${m.hr}deg)`;
      wrap.className = 'msc';
      if(m.anim){ void wrap.offsetWidth; wrap.classList.add('a-'+m.anim); }
      track();
    }
    function blink(){
      if(!wrap.isConnected) return;
      if(line){
        const es = q('.eyo,.eyc'), keep = [...es].map(e=>e.getAttribute('ry'));
        es.forEach(e=>e.setAttribute('ry', 1.4));
        setTimeout(()=>es.forEach((e,i)=>e.setAttribute('ry', keep[i])), 130);
        setTimeout(blink, 2500 + Math.random()*3500); return;
      }
      const lids = q('.lid'), keep = [...lids].map(l=>l.getAttribute('height'));
      lids.forEach(l=>l.setAttribute('height', 26));
      setTimeout(()=>lids.forEach((l,i)=>l.setAttribute('height', keep[i])), 130);
      setTimeout(blink, 2500 + Math.random()*3500);
    }
    function track(){
      const m = MOODS[mood] || MOODS.idle;
      const r = wrap.getBoundingClientRect(); if(!r.width) return;
      q('.pu').forEach((p,i)=>{
        let dx = 0, dy = 0;
        if(m.look){ dx = m.look[0]; dy = m.look[1]; }
        else if(glance){ dx = glance[0]; dy = glance[1]; }
        else if(tgt || px!==null){
          const qx = tgt ? tgt[0] : px, qy = tgt ? tgt[1] : py;
          const ex = r.left + EYES[i][0]/120*r.width, ey = r.top + EYES[i][1]/170*r.height;
          const vx = qx-ex, vy = qy-ey, dd = Math.hypot(vx,vy) || 1, k = Math.min(1, dd/70);
          dx = vx/dd*k; dy = vy/dd*k;
        }
        p.style.transform = `translate(${dx*3.4}px,${dy*4.6}px)`;
      });
    }
    function idleGlance(){
      if(!wrap.isConnected) return;
      if(mood==='idle' && !tgt && Math.random()<.5){ glance = [Math.random()*2-1, Math.random()*1.4-.7]; track(); setTimeout(()=>{ glance=null; track(); }, 900); }
      setTimeout(idleGlance, 4000 + Math.random()*4000);
    }
    const api = {
      el: wrap, track,
      watch(x, y){ tgt = (x==null) ? null : [x, y]; track(); },   // képernyő-koordináta; null = vissza az ujjhoz
      set(name){ base = name; clearTimeout(backT); apply(name); },
      react(name, ms=2200){ clearTimeout(backT); apply(name); backT = setTimeout(()=>apply(base), ms); },
      get mood(){ return mood; }
    };
    all.add(api);
    apply(base);
    setTimeout(blink, 1200 + Math.random()*2000);
    setTimeout(idleGlance, 3000);
    return api;
  }

  const move = (x,y) => { px = x; py = y; all.forEach(a=>{ if(!a.el.isConnected) all.delete(a); else a.track(); }); };
  window.addEventListener('pointermove', e=>move(e.clientX, e.clientY), { passive:true });
  window.addEventListener('pointerdown', e=>move(e.clientX, e.clientY), { passive:true });
  Mascot.moods = Object.keys(MOODS);
  window.Mascot = Mascot;
})();
