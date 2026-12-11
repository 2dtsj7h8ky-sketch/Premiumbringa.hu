/* =========================================================================
   Premium Bringa: ünnepi réteg az időkorlátos akcióhoz (data.js: AKCIO).

   Ez a fájl CSAK a megjelenést adja: kötött ár, függődísz, visszaszámláló,
   hóesés, szalag, ünnepi blokkok. Az árlogika az app.js-ben van (window.PB.akcio);
   ha ez a fájl nem töltődik be, az akciós ár egyszerű szövegként akkor is megjelenik.

   Az akció idején kívül (előtte és utána) a fájl azonnal kilép, semmit nem módosít.
   ========================================================================= */
(function(){
  "use strict";
  const PB = window.PB, A = PB && PB.akcio;
  if(!A || !A.aktiv || !A.db) return;          /* nincs akció, vagy nincs akciós kerékpár: az oldal a szokott */

  const doc = document, html = doc.documentElement;
  const huFt = PB.huFt, esc = PB.esc;
  const RM = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const SZ = A.szoveg || {};
  const pct = A.szazalek;
  const NEV = A.nev;
  /* az akció a teljes elérhető készletre él-e (ha nem, a szövegek a darabszámot mondják, nem azt, hogy "minden") */
  const MIND = A.db >= A.keszlet;
  const KORE = MIND ? "minden készleten lévő kerékpárra" : `a készlet ${A.db} kerékpárjára`;
  html.classList.add("unnep");

  /* ---------------------------------------------------------------------
     KÖTÖTT MINTA (norvég pulóver). Pixelrács, amelyben minden cella egy "V" alakú szem.
     A szemeket SVG-minta (pattern) rajzolja, így egy ár néhány elemből áll, nem több százból.
     Színkódok a rácsban:  . = alapszín   k = krém   f = fenyőzöld   r = réz   p = piros
     --------------------------------------------------------------------- */
  const KW = 10, KH = 9;                       /* egy szem mérete SVG-egységben */
  const FONAL = {                              /* [árnyék a szemek között, fonal, fény] */
    p: ["#571619", "#A83031", "#C8504B"],
    k: ["#B3A68C", "#F3EADA", "#FFFDF6"],
    f: ["#0F2B22", "#225848", "#36785F"],
    r: ["#6E4628", "#C2895A", "#DEAF83"]
  };
  const szem = (id, f) =>
    `<pattern id="${id}" width="${KW}" height="${KH}" patternUnits="userSpaceOnUse">`
    + `<rect width="${KW}" height="${KH}" fill="${f[0]}"/>`
    + `<g fill="none" stroke-linecap="round">`
    + `<path stroke="${f[1]}" stroke-width="3.9" d="M2.4-8.3 4.5-.7M7.6-8.3 5.5-.7M2.4.7 4.5 8.3M7.6.7 5.5 8.3M2.4 9.7 4.5 17.3M7.6 9.7 5.5 17.3"/>`
    + `<path stroke="${f[2]}" stroke-width="1.5" stroke-opacity=".55" d="M2.2 1.7 3.8 7.2M7.8 1.7 6.2 7.2"/>`
    + `</g></pattern>`;
  const mintak = elo => Object.keys(FONAL).map(k => szem(elo + k, FONAL[k])).join("");

  /* a közös minták egyszer kerülnek az oldalba, minden kötött elem ezekre hivatkozik */
  (function(){
    const t = doc.createElement("div");
    t.innerHTML = `<svg class="pbk-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>${mintak("pbk-")}</defs></svg>`;
    const b = doc.body || html;
    b.insertBefore(t.firstChild, b.firstChild);
  })();

  /* rács → SVG. `onallo`: saját mintákkal (háttérképnek, data-URI-ban is működik) */
  function kotes(sorok, o){
    o = o || {};
    const alap = o.alap || "p", H = sorok.length, W = sorok[0].length, elo = o.onallo ? "k" : "pbk-";
    const d = {};
    sorok.forEach((s, y) => {
      let x = 0;
      while(x < W){
        const c = s[x];
        if(c === "." || c === alap || !FONAL[c]){ x++; continue; }
        let n = 1; while(x + n < W && s[x + n] === c) n++;
        (d[c] = d[c] || []).push(`M${x * KW} ${y * KH}h${n * KW}v${KH}h${-n * KW}z`);
        x += n;
      }
    });
    const w = W * KW, h = H * KH, cella = o.cella || 4.4;
    const pw = Math.round(W * cella), ph = Math.round(pw * h / w);
    const a11y = o.label ? ` role="img" aria-label="${esc(o.label)}"` : ' aria-hidden="true"';
    return `<svg${o.onallo ? ' xmlns="http://www.w3.org/2000/svg"' : ""} class="kot${o.cls ? " " + o.cls : ""}" viewBox="0 0 ${w} ${h}" width="${pw}" height="${ph}"${a11y} focusable="false">`
      + (o.onallo ? `<defs>${mintak("k")}</defs>` : "")
      + `<rect width="${w}" height="${h}" fill="url(#${elo}${alap}) ${FONAL[alap][1]}"/>`
      + Object.keys(d).map(c => `<path fill="url(#${elo}${c}) ${FONAL[c][1]}" d="${d[c].join("")}"/>`).join("")
      + `</svg>`;
  }
  const hatter = (sorok, o) => `url("data:image/svg+xml,${encodeURIComponent(kotes(sorok, Object.assign({ onallo: true }, o)))}")`;

  /* 5×7-es pixelbetűk (számok, Ft, %, mínusz) */
  const BETU = {
    "0":["01110","10001","10001","10001","10001","10001","01110"],
    "1":["00100","01100","00100","00100","00100","00100","01110"],
    "2":["01110","10001","00001","00010","00100","01000","11111"],
    "3":["01110","10001","00001","00110","00001","10001","01110"],
    "4":["00010","00110","01010","10010","11111","00010","00010"],
    "5":["11111","10000","11110","00001","00001","10001","01110"],
    "6":["01110","10000","10000","11110","10001","10001","01110"],
    "7":["11111","00001","00010","00100","00100","00100","00100"],
    "8":["01110","10001","10001","01110","10001","10001","01110"],
    "9":["01110","10001","10001","01111","00001","00001","01110"],
    "F":["1111","1000","1000","1110","1000","1000","1000"],
    "t":["0100","0100","1110","0100","0100","0100","0011"],
    "%":["11001","11010","00010","00100","01000","01011","10011"],
    "-":["0000","0000","0000","1111","0000","0000","0000"],
    " ":["0","0","0","0","0","0","0"]
  };
  /* szöveg → 7 sor; `n` = nagyítás (2: minden pixel 2×2 szem) */
  function betuk(txt, n){
    n = n || 1;
    let sor = ["", "", "", "", "", "", ""];
    Array.from(txt).forEach((ch, i) => {
      const g = BETU[ch] || BETU[" "];
      for(let r = 0; r < 7; r++) sor[r] += (i ? "0" : "") + g[r];
    });
    sor = sor.map(s => s.replace(/1/g, "k").replace(/0/g, "."));
    if(n === 1) return sor;
    const ki = [];
    sor.forEach(s => { const w = s.replace(/./g, c => c.repeat(n)); for(let i = 0; i < n; i++) ki.push(w); });
    return ki;
  }
  const mod = (a, n) => ((a % n) + n) % n;
  /* teljes szélességű sor: f(középtől mért eltolás) → színkód */
  const sor = (W, f) => { let s = ""; const c0 = Math.floor(W / 2); for(let c = 0; c < W; c++) s += f(c - c0); return s; };
  const ZIG_A = o => mod(o, 4) === 0 ? "k" : ".";
  const ZIG_B = o => mod(o, 2) === 1 ? "k" : ".";
  /* szöveg keretezve: fent és lent cikkcakk szegély */
  function tabla(szoveg, o){
    o = o || {};
    const t = betuk(szoveg, o.n), szel = o.szel == null ? 2 : o.szel;
    let W = t[0].length + 2 * szel; const paros = W % 2 === 0; if(paros) W++;
    const ures = sor(W, () => "."), bal = ".".repeat(szel), jobb = ".".repeat(szel + (paros ? 1 : 0));
    const kozep = t.map(s => bal + s + jobb);
    if(o.gazdag){
      const zold = sor(W, () => "f");
      return [ures, sor(W, ZIG_A), sor(W, ZIG_B), ures, zold, ures, ures].concat(kozep, [ures, ures, zold, ures, sor(W, ZIG_B), sor(W, ZIG_A), ures]);
    }
    const potty = sor(W, o => mod(o, 2) === 0 ? "k" : ".");
    return [ures, potty, ures].concat(kozep, [ures, potty, ures]);
  }
  const ezres = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

  /* norvég díszsáv csempéje: hópehely + rombusz fenyőzöld sávban, cikkcakk szegéllyel (16 szem széles) */
  const SAV = (function(){
    const P = "................", Fz = "ffffffffffffffff";
    const zA = "k...k...k...k...", zB = ".k.k.k.k.k.k.k.k";
    const m = ["fkffkffkffffffff", "ffkfkfkfffffkfff", "fffkkkfffffkfkff", "fkkkkkkkffkfrfkf", "fffkkkfffffkfkff", "ffkfkfkfffffkfff", "fkffkffkffffffff"];
    return [P, zA, zB, P, Fz].concat(m, [Fz, P, zB, zA, P]);
  })();
  const SZEGELY = ["....", ".k.k", "k...", "...."];           /* a szalag alsó szegélye */
  html.style.setProperty("--un-sav", hatter(SAV));
  html.style.setProperty("--un-szegely", hatter(SZEGELY));

  /* ---------------------------------------------------------------------
     ÁR és JELVÉNY: ezeket hívja az app.js a kártyákon, a kiemelt darabon és a termékoldalon
     --------------------------------------------------------------------- */
  function ar(b, a, hely){
    const uj = ezres(a), regi = huFt(b.ar);
    const cella = hely === "termek" ? 6 : hely === "kiemelt" ? 4.7 : 4.5;
    const k = kotes(tabla(uj + " Ft"), { cella, cls: "kot-ar", label: `${NEV}: ${uj} Ft` });
    if(hely === "termek"){
      const kul = Number(b.ar) - a;
      return `<div class="un-tar">
        <div class="un-tar-fej"><span class="un-tar-cim">${esc(NEV)} <b>−${pct}%</b></span><span class="un-tar-cd">még <b data-un-mini></b></span></div>
        <div class="un-tar-sor"><span class="un-tar-regi"><i>Korábbi ár</i><s>${regi} Ft</s></span>${k}</div>
        <p class="un-tar-meg"><b>${huFt(kul)} Ft-tal kevesebb</b>, ${esc(SZ.eddig || "")}.</p>
        <p class="un-tar-ut">${esc(SZ.utana || "Az akció után")} újra ${regi} Ft. <a href="keszlet.html#unnep-feltetelek">Az akció feltételei →</a></p>
      </div>`;
    }
    return `<span class="un-ar"><span class="un-regi"><span class="un-vh">Korábbi ár: </span><s>${regi} Ft</s></span>${k}</span>`;
  }
  const jelveny = hely =>
    `<span class="un-disz un-disz--${hely}" role="img" aria-label="${esc(NEV)}: ${pct}% kedvezmény"><span class="un-disz-g"><b>−${pct}%</b></span></span>`;
  window.PBUnnep = { ar, jelveny };

  /* ---------------------------------------------------------------------
     VISSZASZÁMLÁLÓ az akció végéig (másodpercre pontos, a `veg` pillanatáig)
     --------------------------------------------------------------------- */
  const p2 = n => String(n).padStart(2, "0");
  const cd = meret =>
    `<div class="un-cd${meret ? " un-cd--" + meret : ""}" data-un-cd role="timer" aria-label="Hátralévő idő az ünnepi árak végéig">`
    + [["d", "nap"], ["h", "óra"], ["m", "perc"], ["s", "mp"]].map(e => `<span class="un-cd-e"><b data-u="${e[0]}">00</b><i>${e[1]}</i></span>`).join("")
    + `</div>`;
  function ketyeg(){
    const ms = Math.max(0, A.veg - A.most()), mp = Math.floor(ms / 1000);
    const t = { d: Math.floor(mp / 86400), h: Math.floor(mp % 86400 / 3600), m: Math.floor(mp % 3600 / 60), s: mp % 60 };
    doc.querySelectorAll("[data-un-cd] [data-u]").forEach(b => {
      const u = b.dataset.u, v = u === "d" ? String(t.d) : p2(t[u]);
      if(b.textContent === v) return;
      b.textContent = v;
      if(!RM && b.dataset.el){ b.classList.remove("un-valt"); void b.offsetWidth; b.classList.add("un-valt"); }
      b.dataset.el = "1";
    });
    const mini = (t.d ? t.d + " nap " : "") + p2(t.h) + ":" + p2(t.m) + ":" + p2(t.s);
    doc.querySelectorAll("[data-un-mini]").forEach(el => { if(el.textContent !== mini) el.textContent = mini; });
    if(ms > 0) setTimeout(ketyeg, 1000 - (A.most() % 1000) + 12);
  }

  /* ---------------------------------------------------------------------
     HÓESÉS: finom, ritkás, három mélységi rétegben. Sötét háttéren fehér,
     világos háttéren halvány kékesszürke pelyhek. Kikapcsolható, a választás megmarad.
     --------------------------------------------------------------------- */
  const tar = { get: k => { try{ return window.localStorage.getItem(k); }catch(_){ return null; } },
                set: (k, v) => { try{ window.localStorage.setItem(k, v); }catch(_){} } };
  function hoeses(){
    if(RM) return null;
    const c = doc.createElement("canvas");
    c.className = "un-ho"; c.setAttribute("aria-hidden", "true");
    const ctx = c.getContext && c.getContext("2d");
    if(!ctx) return null;
    doc.body.appendChild(c);

    let W = 0, H = 0, P = [], savok = [], piszkos = true, megy = false, raf = 0, elozo = 0, t = 0, gorg = window.scrollY || 0;
    const rnd = (a, b) => a + Math.random() * (b - a);
    const sprite = (m, rajz) => { const s = doc.createElement("canvas"); s.width = s.height = m; rajz(s.getContext("2d"), m); return s; };
    const pont = szin => sprite(32, (g, m) => {
      const r = m / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
      gr.addColorStop(0, szin(1)); gr.addColorStop(.42, szin(.9)); gr.addColorStop(1, szin(0));
      g.fillStyle = gr; g.fillRect(0, 0, m, m);
    });
    const kristaly = szin => sprite(72, (g, m) => {
      g.translate(m / 2, m / 2); g.strokeStyle = szin(.95); g.lineWidth = m * .05; g.lineCap = "round";
      for(let i = 0; i < 6; i++){
        g.rotate(Math.PI / 3); g.beginPath();
        g.moveTo(0, 0); g.lineTo(0, -m * .44);
        g.moveTo(0, -m * .2); g.lineTo(m * .1, -m * .3); g.moveTo(0, -m * .2); g.lineTo(-m * .1, -m * .3);
        g.moveTo(0, -m * .32); g.lineTo(m * .07, -m * .39); g.moveTo(0, -m * .32); g.lineTo(-m * .07, -m * .39);
        g.stroke();
      }
    });
    const feher = a => `rgba(255,255,255,${a})`, kekes = a => `rgba(92,108,132,${a})`;
    const KEP = { s: [pont(feher), kristaly(feher)], v: [pont(kekes), kristaly(kekes)] };

    function uj(barhol){
      const z = Math.random();                              /* 0 = távoli, 1 = közeli */
      const k = z > .86 && Math.random() < .6;              /* néhány közeli pehely kristály */
      return {
        x: rnd(0, W), y: barhol ? rnd(-20, H) : rnd(-60, -10), z,
        r: k ? rnd(5.5, 8.5) : 1.1 + z * z * 3.4,
        v: 15 + z * 38 + rnd(0, 8),
        amp: rnd(6, 20), f: rnd(.35, .95), ph: rnd(0, 6.283),
        a: k ? rnd(.55, .8) : .32 + z * .5,
        k, rot: rnd(0, 6.283), vr: rnd(-.45, .45)
      };
    }
    function meretez(){
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.max(26, Math.min(84, Math.round(W * H / 15500)));
      while(P.length < n) P.push(uj(true));
      P.length = n;
      piszkos = true;
    }
    /* melyik sáv világos? (a szekciók háttérszínéből, egyszer kiszámolva) */
    const vcache = new WeakMap();
    function vilagos(el){
      if(vcache.has(el)) return vcache.get(el);
      const m = (getComputedStyle(el).backgroundColor || "").match(/[\d.]+/g);
      let v = false;
      if(m && m.length >= 3 && (m.length < 4 || Number(m[3]) > .5)) v = (.299 * m[0] + .587 * m[1] + .114 * m[2]) / 255 > .62;
      vcache.set(el, v); return v;
    }
    function savFriss(){
      savok = [];
      doc.querySelectorAll("body > header, body > section, body > footer, body > div, body > main > *").forEach(el => {
        const r = el.getBoundingClientRect();
        if(r.height < 8 || r.bottom < 0 || r.top > H) return;
        savok.push([r.top, r.bottom, vilagos(el)]);
      });
    }
    const vilagosE = y => { for(let i = 0; i < savok.length; i++) if(y >= savok[i][0] && y < savok[i][1]) return savok[i][2]; return false; };

    function kep(most){
      raf = 0;
      if(!megy) return;
      const dt = Math.min(.05, Math.max(0, (most - elozo) / 1000)); elozo = most; t += dt;
      const sy = window.scrollY || 0, ds = sy - gorg; gorg = sy;
      if(ds) piszkos = true;
      if(piszkos){ savFriss(); piszkos = false; }
      ctx.clearRect(0, 0, W, H);
      const szel = Math.sin(t * .11) * 9 + Math.sin(t * .037 + 2) * 6;
      for(let i = 0; i < P.length; i++){
        const p = P[i];
        p.y += p.v * dt - ds * (.1 + p.z * .22);
        p.x += szel * (.4 + p.z) * dt;
        if(p.y > H + 14){ P[i] = uj(false); continue; }
        if(p.y < -70) p.y = H + 10;
        if(p.x < -20) p.x += W + 40; else if(p.x > W + 20) p.x -= W + 40;
        const x = p.x + Math.sin(t * p.f + p.ph) * p.amp, vil = vilagosE(p.y), kepek = vil ? KEP.v : KEP.s;
        ctx.globalAlpha = p.a * (vil ? .62 : 1);
        if(p.k){
          p.rot += p.vr * dt;
          ctx.save(); ctx.translate(x, p.y); ctx.rotate(p.rot);
          ctx.drawImage(kepek[1], -p.r, -p.r, p.r * 2, p.r * 2);
          ctx.restore();
        } else ctx.drawImage(kepek[0], x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(kep);
    }
    let kell = tar.get("pb-ho") !== "ki";
    function allit(){
      const fusson = kell && !doc.hidden;
      if(fusson && !megy){ megy = true; elozo = performance.now(); gorg = window.scrollY || 0; if(!raf) raf = requestAnimationFrame(kep); }
      else if(!fusson && megy){ megy = false; if(raf){ cancelAnimationFrame(raf); raf = 0; } if(!kell) ctx.clearRect(0, 0, W, H); }
    }
    meretez();
    let rt = 0;
    window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(meretez, 120); });
    doc.addEventListener("visibilitychange", allit);
    allit();
    return { be: () => kell, valt: () => { kell = !kell; tar.set("pb-ho", kell ? "be" : "ki"); allit(); return kell; } };
  }

  /* ---------------------------------------------------------------------
     RAJZOK
     --------------------------------------------------------------------- */
  const PEHELY = `<svg class="un-pehely" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8"/><path d="M9.6 4.4 12 6.6l2.4-2.2M9.6 19.6 12 17.4l2.4 2.2M4.2 10.3l3.1-.9-.8-3.1M19.8 13.7l-3.1.9.8 3.1M19.8 10.3l-3.1-.9.8-3.1M4.2 13.7l3.1.9-.8 3.1"/></g></svg>`;

  /* fényfüzér: a hordozó szélességére szabva (izzók száma a szélességből) */
  function fuzer(host){
    const w = Math.max(300, Math.round(host.getBoundingClientRect().width || window.innerWidth));
    const iv = 5, koz = w / Math.max(6, Math.round(w / 46)), ivSz = koz * iv, y0 = 3, bel = 15;
    let ut = `M0 ${y0}`, izzok = "";
    const szinek = ["a", "p", "k", "z"];
    for(let x0 = 0, s = 0; x0 < w; x0 += ivSz, s++){
      ut += `Q${(x0 + ivSz / 2).toFixed(1)} ${y0 + bel * 2} ${(x0 + ivSz).toFixed(1)} ${y0}`;
      for(let i = 0; i < iv; i++){
        const u = (i + .5) / iv, x = x0 + ivSz * u, y = y0 + 4 * bel * u * (1 - u), n = s * iv + i;
        if(x > w + 6) break;
        izzok += `<g class="un-izzo un-izzo--${szinek[n % 4]}" style="animation-delay:${(-(n * 37 % 50) / 10).toFixed(1)}s" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle class="un-izzo-f" cy="9" r="12"/><rect x="-2.3" y="-.5" width="4.6" height="4.4" rx="1.2" class="un-izzo-f2"/><ellipse cy="9.4" rx="4.1" ry="5.7"/></g>`;
      }
    }
    host.innerHTML = `<svg viewBox="0 0 ${w} 42" width="${w}" height="42" aria-hidden="true" focusable="false"><path class="un-drot" d="${ut}"/>${izzok}</svg>`;
  }

  /* a logó bringája karácsonyfával a csomagtartón és Mikulás-sapkával a kormányon */
  const BRINGA = `<svg class="un-bringa" viewBox="0 0 520 300" aria-hidden="true" focusable="false">
    <ellipse class="ub-ho" cx="250" cy="270" rx="236" ry="15"/>
    <g class="ub-csik"><path d="M36 276h34M96 282h22M404 277h30M452 283h20"/></g>
    <g class="ub-kerek" style="transform-origin:150px 204px"><path class="ub-kullo" d="M150 150v108M96 204h108M111.8 165.8l76.4 76.4M188.2 165.8l-76.4 76.4"/></g>
    <g class="ub-kerek" style="transform-origin:324px 204px"><path class="ub-kullo" d="M324 150v108M270 204h108M285.8 165.8l76.4 76.4M362.2 165.8l-76.4 76.4"/></g>
    <circle class="ub-gumi" cx="150" cy="204" r="56"/><circle class="ub-gumi" cx="324" cy="204" r="56"/>
    <g class="ub-fa" style="transform-origin:140px 140px">
      <path class="ub-torzs" d="M140 124v16"/>
      <path class="ub-lomb" d="M103 126h74l-37-46zM111 97h58l-29-40zM120 69h40l-20-34z"/>
      <path class="ub-hofa" d="M140 35l8.6 14.6q-2.9 3.4-5.7 0-2.9 3.4-5.8 0-2.8 3.4-5.7 0z"/>
      <g class="ub-hofa"><circle cx="120" cy="69" r="3.6"/><circle cx="160" cy="69" r="3.6"/><circle cx="111" cy="97" r="3.8"/><circle cx="169" cy="97" r="3.8"/><circle cx="103" cy="126" r="4"/><circle cx="177" cy="126" r="4"/></g>
      <path class="ub-fuzer" d="M118 112q22 10 46-3M124 85q15 8 31-2"/>
      <g class="ub-gomb"><circle cx="128" cy="116" r="3.4"/><circle cx="150" cy="115" r="3.4"/><circle cx="139" cy="89" r="3.2"/><circle cx="162" cy="110" r="3.2"/><circle cx="140" cy="62" r="3"/></g>
      <path class="ub-csillag" d="M140 17l3.4 7.2 7.9 1-5.8 5.4 1.5 7.8-7-3.9-7 3.9 1.5-7.8-5.8-5.4 7.9-1z"/>
    </g>
    <path class="ub-tarto" d="M181 140H102M112 140l38 64"/>
    <path class="ub-vaz" d="M150 204 195.2 108.1 236.2 204H150M195.2 108.1l90.5 3.1L236.2 204M285.7 111.2 324 204M195.2 108.1l-1.5-11.6M285.7 111.2l-3.1-20.9M170.5 94.2l44.1-3.1M256.3 84.9l50.3 4.6"/>
    <g class="ub-agy"><circle cx="150" cy="204" r="6.5"/><circle cx="236.2" cy="204" r="6.5"/><circle cx="324" cy="204" r="6.5"/></g>
    <g class="ub-sapka" style="transform-origin:282px 86px">
      <path class="ub-sp" d="M262 82c0-20 10-37 25-38 11 0 15 18 15 38z"/>
      <path class="ub-sp2" d="M287 46c-13-9-31-4-38 12"/>
      <circle class="ub-bojt" cx="247" cy="61" r="8"/>
      <rect class="ub-perem" x="257" y="78" width="50" height="12" rx="6"/>
    </g>
  </svg>`;

  /* ---------------------------------------------------------------------
     BLOKKOK
     --------------------------------------------------------------------- */
  const FELTETELEK = () => {
    return `<ol class="un-felt-l">
      <li><b>Időszak.</b> ${esc(SZ.idoszak || "")}, magyar idő szerint. ${esc(SZ.utana || "Utána")} újra a korábbi árak érvényesek.</li>
      <li><b>Kedvezmény.</b> ${pct}% a kerékpár meghirdetett árából. Az áthúzott ár a kerékpár korábbi ára: a legalacsonyabb ár, amelyen az akció előtti 30 napban kínáltuk, a később felvett kerékpároknál a meghirdetésük óta érvényes ár.</li>
      <li><b>Mire érvényes.</b> Minden készleten lévő kerékpárra, amelyen az ünnepi ár szerepel. ${MIND ? "Ez most a teljes elérhető készlet." : `Ez most ${A.db} kerékpár.`}</li>
      <li><b>A készlet erejéig.</b> Minden kerékpárból egy darab van. Ami elkelt, arra az ünnepi ár megszűnik.</li>
      <li><b>Mikor érvényes a vásárlásra.</b> Az ünnepi ár arra a vásárlásra érvényes, amelyről az időszak alatt megállapodunk: személyesen, telefonon, e-mailben vagy üzenetben.</li>
      <li><b>Ami nem változik.</b> Számlát adunk, jár a 30 napos garancia, és megillet minden jog, amit a jogszabály a vásárlónak biztosít: a kellékszavatosság, távértékesítésnél (megrendelés és postai kézbesítés esetén) pedig a 14 napos, indokolás nélküli elállás is. Az akció ezeket semmiben nem korlátozza. Részletek az <a href="aszf.html">ÁSZF-ben</a>.</li>
    </ol>`;
  };

  /* szalag a fejléc fölött (minden oldalon) */
  function szalag(ho){
    const nav = doc.querySelector("nav.nav");
    if(!nav) return;
    const kesz = !!doc.getElementById("keszlet-grid");
    const el = doc.createElement("div");
    el.className = "un-szalag";
    el.innerHTML = `<div class="wrap">
      <a class="un-sz-l" href="${kesz ? "#unnep-feltetelek" : "keszlet.html"}">
        <span class="un-sz-cim">${PEHELY}Ünnepi árak</span>
        <span class="un-sz-t"><b>−${pct}%</b><span class="un-sz-h"> ${KORE}</span></span>
        <span class="un-sz-cd"><span class="un-sz-h">még </span><b data-un-mini></b></span>
        <span class="un-sz-go">${kesz ? "Feltételek" : "Megnézem"} <i aria-hidden="true">→</i></span>
      </a>
      ${ho ? `<button class="un-ho-k" type="button" aria-pressed="${ho.be()}" aria-label="Hóesés" title="Hóesés be vagy ki">${PEHELY}</button>` : ""}
    </div>`;
    nav.parentNode.insertBefore(el, nav);
    const k = el.querySelector(".un-ho-k");
    if(k) k.addEventListener("click", () => { k.setAttribute("aria-pressed", String(ho.valt())); });
  }

  /* főoldal: jelzés a nyitóban + részletező blokk közvetlenül a nyitó után */
  function fooldal(){
    const hero = doc.querySelector("header.hero");
    if(!hero || !doc.getElementById("hero-feature")) return;
    const kick = hero.querySelector(".kick");
    if(kick){
      const a = doc.createElement("a");
      a.className = "un-hero-jel mx-fade"; a.href = "#unnepi-arak";
      a.innerHTML = `${PEHELY}<span><b>Ünnepi árak</b> −${pct}% ${esc(SZ.rovid || SZ.eddig || "")}</span><i aria-hidden="true">↓</i>`;
      kick.parentNode.insertBefore(a, kick);
    }
    const s = doc.createElement("section");
    s.className = "un-blokk"; s.id = "unnepi-arak"; s.setAttribute("aria-labelledby", "un-blokk-cim");
    s.innerHTML = `<div class="un-kotsav" aria-hidden="true"></div>
      <div class="wrap un-blokk-r">
        <div class="un-blokk-sz">
          <span class="kick">Ünnepi árak · december</span>
          <h2 id="un-blokk-cim">Télen olcsóbb <em>a tavasz.</em></h2>
          <p class="un-lead">Decemberben kevesen keresnek kerékpárt, tavasszal mindenki. Ezért most mi engedünk az árból: ${esc(SZ.eddig || "")} ${MIND ? "minden készleten lévő kerékpárt" : `a készlet ${A.db} kerékpárját`} ${pct}%-kal a meghirdetett ára alatt ${MIND ? "vihetsz" : "viheted"} el. Ilyenkor érdemes igazán kerékpárt venni.</p>
          <div class="un-cta"><a class="btn btn-1" href="keszlet.html">Ünnepi árak a készletben →</a><a class="un-link" href="keszlet.html#unnep-feltetelek">Az akció feltételei</a></div>
        </div>
        <div class="un-panel">
          <div class="un-panel-rajz" aria-hidden="true">${BRINGA}</div>
          <span class="un-panel-cim">Az ünnepi árak végéig</span>
          ${cd()}
          <ul class="un-tenyek">
            <li><b>−${pct}%</b><span>a meghirdetett árból, ${KORE}</span></li>
            <li><b>Meddig</b><span>${esc(SZ.idoszak || "")}, magyar idő szerint</span></li>
            <li><b>Utána</b><span>${esc(SZ.utana || "")} újra a korábbi árak érvényesek</span></li>
            <li><b>Változatlan</b><span>a számla, a 30 nap garancia és minden jog, ami vásárlóként megillet</span></li>
          </ul>
        </div>
      </div>`;
    hero.parentNode.insertBefore(s, hero.nextSibling);
  }

  /* készlet: ünnepi nyitó (ez a nagy mutatvány) + feltételek */
  function keszlet(){
    if(!doc.getElementById("keszlet-grid")) return;
    const hero = doc.querySelector("header.page-hero"), w = hero && hero.querySelector(".wrap");
    if(!w) return;
    hero.classList.add("un-hero");
    const sz = doc.createElement("div"); sz.className = "un-h-sz";
    while(w.firstChild) sz.appendChild(w.firstChild);
    w.appendChild(sz);
    const kick = sz.querySelector(".kick"), h1 = sz.querySelector("h1"), p = sz.querySelector("p");
    if(kick) kick.textContent = "Ünnepi árak · " + (SZ.idoszak || "");
    if(h1) h1.innerHTML = MIND ? "A teljes készlet, <em>ünnepi áron.</em>" : "A készlet, <em>ünnepi árakkal.</em>";
    if(p) p.innerHTML = `${MIND ? "Minden készleten lévő kerékpár" : `A készlet ${A.db} kerékpárja`} most <b>${pct}%-kal olcsóbb</b> a meghirdetett áránál. A kártyákon áthúzva látod a korábbi árat, a kötött címkén az ünnepit. ${esc(SZ.utana || "")} újra a korábbi árak érvényesek.`;
    sz.insertAdjacentHTML("beforeend", `<div class="un-h-cd"><span class="un-panel-cim">Az ünnepi árak végéig</span>${cd("nagy")}</div>`);

    const art = doc.createElement("div"); art.className = "un-h-art"; art.setAttribute("aria-hidden", "true");
    art.innerHTML = `<div class="un-tabla"><i class="un-tabla-z"></i><i class="un-tabla-z"></i>${kotes(tabla("-" + pct + "%", { n: 2, szel: 5, gazdag: true }), { cella: 6.4, cls: "kot-tabla" })}</div>${BRINGA}`;
    w.appendChild(art);

    const f = doc.createElement("div"); f.className = "un-fuzer"; f.setAttribute("aria-hidden", "true");
    hero.insertBefore(f, hero.firstChild);
    fuzer(f);
    let ft = 0, fw = f.getBoundingClientRect().width;
    const ujra = () => { clearTimeout(ft); ft = setTimeout(() => { const sz = f.getBoundingClientRect().width; if(Math.abs(sz - fw) > 1){ fw = sz; fuzer(f); } }, 140); };
    if("ResizeObserver" in window) new ResizeObserver(ujra).observe(f); else window.addEventListener("resize", ujra);

    hero.insertAdjacentHTML("beforeend", `<svg class="un-domb" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M0 60V36C90 14 210 42 330 31S470 22 540 22H1140C1165 22 1180 14 1200 10V60z"/></svg>`);

    /* feltételek: a nyitó alatt, a szűrő előtt */
    const show = doc.querySelector("section.showroom .wrap");
    if(show){
      const d = doc.createElement("div");
      d.className = "un-felt"; d.id = "unnep-feltetelek";
      d.innerHTML = `<ul class="un-felt-t">
          <li><b>−${pct}%</b><span>a meghirdetett árból</span></li>
          <li><b>${esc(SZ.eddig || "")}</b><span>magyar idő szerint</span></li>
          <li><b>A készlet erejéig</b><span>ami elkelt, arra megszűnik</span></li>
          <li><b>Jogaid változatlanok</b><span>számla, garancia, elállás</span></li>
        </ul>
        <details class="un-felt-d"><summary><span>Az akció részletes feltételei</span></summary>${FELTETELEK()}</details>`;
      show.insertBefore(d, show.firstChild);
      const nyit = () => { if(location.hash === "#unnep-feltetelek"){ const det = d.querySelector("details"); if(det) det.open = true; } };
      nyit(); window.addEventListener("hashchange", nyit);
    }
  }

  /* előnézet / teszt jelzése, hogy senki ne nézze élő állapotnak */
  function jelzo(){
    if(!A.elonezet && !A.teszt) return;
    const el = doc.createElement("div");
    el.className = "un-elo";
    el.innerHTML = A.elonezet
      ? `<b>Előnézet</b><span>így indul az oldal az akció kezdetén</span><a href="?elonezet=ki">Kilépés</a>`
      : `<b>Teszt</b><span>${new Date(A.most()).toLocaleString("hu-HU", { timeZone: "Europe/Budapest" })}</span><a href="?most=ki">Vissza a mostani időhöz</a>`;
    doc.body.appendChild(el);
  }

  function indit(){
    const jogi = !!doc.querySelector("section.legal");
    const ho = jogi ? null : hoeses();
    szalag(ho);
    fooldal();
    keszlet();
    jelzo();
    ketyeg();
  }
  if(doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", indit); else indit();
})();
