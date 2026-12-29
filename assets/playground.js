/* Multi-agent playground. Little agents share a slide, swings and a seesaw,
   and team up in pairs to carry coffee beans to the cup. Click to drop a bean.
   Easter egg: some time after 10 s a giant bean falls. Two agents cannot lift it, so they call
   a third, then a fourth. Open the page with ?bigbean to see it after 3 s. */
(() => {
const cv = document.getElementById('playground'), c = cv.getContext('2d');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const DAY = {
  sky:['#bcd3da','#f4e4c8'], sun:'#fff3d6', cloud:'#fbf6ea', far:'#c3c5a0', mid:'#adb788', ground:['#bcc48f','#a5b07a'], sand:'#e5d0a5',
  tuft:'#8d9a64', trunk:'#8a6244', leaf:['#8fa06a','#a3b17a'], wood:'#8f5f3d', woodLit:'#b98457', metal:'#bf5700', slide:'#e9a552',
  cup:'#fbf6ec', cupShade:'#e2d5c0', coffee:'#5a3521', crema:'#a8713f', bean:'#6b4028', beanLit:'#8f5b3b', shadow:'rgba(60,50,25,.2)', ink:'#35281f', link:'#fffaf0', veil:null };
const NIGHT = {
  sky:['#1b2036','#4c3b4a'], sun:'#f3e6c8', cloud:'#3b3a50', far:'#3a3d48', mid:'#32393c', ground:['#39423a','#2b332f'], sand:'#5a5046',
  tuft:'#4d5a4a', trunk:'#3f3029', leaf:['#34423a','#3e4d42'], wood:'#5e4231', woodLit:'#80593f', metal:'#d97a2b', slide:'#c98a43',
  cup:'#e4d8c6', cupShade:'#b7a895', coffee:'#3a2217', crema:'#8a5b34', bean:'#7a4c31', beanLit:'#a06a48', shadow:'rgba(0,0,0,.32)', ink:'#241b17', link:'#ffd9a0', veil:'rgba(24,20,40,.13)' };
const COATS = ['#d9691a','#f0c987','#8c5a3c','#7f9a86','#d98f7c','#6d8ba3','#f4ead6','#c9a13b'];

const W = 400, TAU = Math.PI * 2;
let H = 800, S = 1, hz = 240, G = 560, T = 0, P = DAY, mouse = null;
const rnd = (a, b) => a + Math.random() * (b - a), lerp = (a, b, t) => a + (b - a) * t;
const Y = f => hz + G * f;

/* Places: x in 0..400, f is depth from horizon (0) to bottom (1) */
const slide = {x: 42, f: .2, who: null}, swing = {x: 306, f: .15, who: [null, null], amp: [0, 0]};
const saw = {x: 112, f: .5, who: [null, null], a: .24, t: 0}, cup = {x: 312, f: .83, splash: 0, full: 0};
const agents = COATS.map((coat, i) => ({i, coat, x: rnd(60, 340), f: rnd(.3, .9), z: 0, st: 'idle', t: rnd(0, 2), dir: 1, hop: rnd(0, 9), blink: rnd(0, 4), rot: 0, up: 0}));
let beans = [], nextBean = 1;
let big = null, age = -14, bigAfter = /[?&]bigbean/.test(location.search) ? 3 : 10, shake = 0, pop = 0; // age is 0 when the page opens

const free = a => a.st === 'idle' || (a.st === 'go' && a.then === 'idle');
const go = (a, x, f, then, fast) => Object.assign(a, {st: 'go', tx: x, tf: f, then, fast});
function walk(a, dt, v) {
  const dx = a.tx - a.x, dy = (a.tf - a.f) * G, d = Math.hypot(dx, dy);
  if (d < 2.5) return true;
  const s = Math.min(d, v * dt); a.x += dx / d * s; a.f += dy / d * s / G;
  if (Math.abs(dx) > 1) a.dir = Math.sign(dx);
  a.hop += dt * v / 5; return false;
}
function wander(a) {
  let x, f; do { x = rnd(28, 372); f = rnd(.27, .96); } while ((x > 235 && f > .68 && f < .93) || (x < 200 && f > .38 && f < .56));
  go(a, x, f, 'idle');
}
function decide(a) {
  if (big && big.crew.length < 4) return wander(a); // stay available for the giant bean
  const r = Math.random(), s = Math.random() < .5 ? 0 : 1;
  if (r < .3 && !slide.who) { slide.who = a; go(a, slide.x + 8, slide.f + .006, 'climb'); }
  else if (r < .55 && !swing.who[s]) { swing.who[s] = a; go(a, swing.x - 25 + s * 50, swing.f + .012, 'swing'); }
  else if (r < .85 && !saw.who[0] && !saw.who[1]) {
    const b = agents.filter(o => o !== a && free(o)).sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x))[0];
    if (!b) return wander(a);
    const [l, m] = a.x < b.x ? [a, b] : [b, a];
    saw.who = [l, m]; saw.t = 0; l.pal = m; m.pal = l;
    go(l, saw.x - 60, saw.f + .012, 'saw'); go(m, saw.x + 60, saw.f + .012, 'saw');
  } else wander(a);
}
const rest = a => { a.st = 'idle'; a.t = rnd(.4, 2.2); a.z = a.rot = a.up = 0; a.pal = null; a.team = false; };
function drop(x, f) { if (beans.length < 4) beans.push({x, f, z: 260, vz: 0, st: 'fall', crew: null, r: rnd(-.5, .5)}); }

/* ---------- Giant bean ---------- */
const K = 2.7, SPOT = [[-52, .001], [52, .001], [-21, .034], [21, .034]], HOLD = [[-33, -.004], [33, -.004], [-12, .012], [12, .012]];
const say = (a, text, t = 1.1) => { a.say = text; a.sayT = t; };
function hire(b) {
  const a = agents.filter(free).sort((p, q) => Math.hypot(p.x - b.x, (p.f - b.f) * G) - Math.hypot(q.x - b.x, (q.f - b.f) * G))[0];
  if (!a) return null;
  const [dx, df] = SPOT[b.crew.length]; b.crew.push(a); a.team = true; go(a, b.x + dx, b.f + df, 'help', true); return a;
}
function stepBig(dt) {
  age += dt; shake = Math.max(0, shake - dt * 1.8); pop = Math.max(0, pop - dt * .6);
  if (!big) {
    if (age > bigAfter && (bigAfter === 3 || Math.random() < dt / 3)) { const f = rnd(.66, .93); big = {k: K, x: rnd(74, 110), f, z: Y(f) + 60, vz: 0, r: -.12, st: 'fall', crew: [], t: 0, dust: 0, cue: 0}; }
    return;
  }
  const b = big, crew = b.crew, next = st => { b.st = st; b.t = 0; b.cue = 0; };
  b.t += dt; b.dust = Math.max(0, b.dust - dt * 1.3);
  for (const a of crew) if (a.st === 'help') { a.dir = Math.sign(b.x - a.x) || 1; a.up = 0; }
  if (b.st === 'fall') {
    b.vz += 620 * dt; b.z -= b.vz * dt;
    if (b.z < 0) {
      b.z = 0;
      if (b.vz > 200) { b.vz *= -.2; shake = b.dust = 1; agents.filter(free).forEach(a => { rest(a); a.t = 1.2; a.dir = Math.sign(b.x - a.x) || 1; say(a, '!'); }); }
      else next('wait');
    }
  } else if (b.st === 'wait') { // the first two come over
    if (b.t > .8 && crew.length < 2) hire(b);
    if (crew.length === 2 && crew.every(a => a.st === 'help')) next('heave');
  } else if (b.st === 'heave') {
    const n = crew.length, pull = Math.max(0, Math.sin(b.t * 6));
    crew.forEach(a => a.up = 1); b.z = pull * (n === 2 ? 3 : 9); b.r = -.12 + Math.sin(b.t * 6) * (n === 2 ? .04 : .1);
    if (n === 4 ? b.t > .9 : b.t > 2.1) { b.z = 0; next(n === 4 ? 'lift' : 'talk'); }
  } else if (b.st === 'talk') { // "...", "?", "!" and then they ask someone else
    const [p, q] = crew.length === 2 ? crew : [crew[2], crew[0]];
    [[.1, p, '…'], [1, q, '?'], [1.9, p, '!']].forEach(([t, a, w], i) => { if (b.t > t && b.cue === i) { say(a, w, .9); b.cue++; } });
    if (b.t > 2.7) next('ask');
  } else if (b.st === 'ask') {
    const boss = crew[b.want ? b.want - 2 : 0];
    if (!b.want) { const n = crew.length, a = hire(b); if (a) { b.want = n + 1; say(crew[n - 2], '!', 1); say(a, '?', 1); } else if (b.t > b.cue) { say(crew[0], '?', 1); b.cue = b.t + 2; } }
    else { if (boss.st === 'help') { boss.up = 1; boss.dir = Math.sign(crew[b.want - 1].x - boss.x) || 1; } if (crew.every(a => a.st === 'help')) { b.want = 0; next('heave'); } }
  } else if (b.st === 'lift') {
    const u = Math.min(1, b.t), e = u * u * (3 - 2 * u); b.z = e * 38; b.r = -.12 * (1 - e);
    crew.forEach((a, i) => { a.up = 1; a.x = b.x + lerp(SPOT[i][0], HOLD[i][0], e); a.f = b.f + lerp(SPOT[i][1], HOLD[i][1], e); });
    if (u === 1) { next('carry'); b.tug = rnd(1, 1.8); }
  } else if (b.st === 'carry') { // four opinions about the way to the cup
    b.tug -= dt; const row = b.tug < 0;
    if (row && !b.cue) { b.cue = 1; const i = Math.floor(rnd(0, 4)); say(crew[i], '!', .9); say(crew[(i + 1 + Math.floor(rnd(0, 3))) % 4], '?', .9); }
    if (b.tug < -1.1) { b.tug = rnd(1.5, 2.4); b.cue = 0; }
    const w = {x: b.x, f: b.f, tx: cup.x - 98, tf: cup.f + .01, hop: 0}, done = !row && walk(w, dt, 24);
    if (row) b.x += Math.sin(b.tug * 11) * 34 * dt; else { b.x = w.x; b.f = w.f; }
    b.z = 38 + Math.sin(b.t * 9) * 1.5; b.r += ((row ? Math.sin(b.tug * 11) * .2 : Math.sin(b.t * 4) * .06) - b.r) * Math.min(1, dt * 12);
    crew.forEach((a, i) => { a.up = 1; a.x = b.x + HOLD[i][0]; a.f = b.f + HOLD[i][1]; a.dir = row ? (i % 2 ? 1 : -1) : 1; a.hop += dt * (row ? 14 : 8); });
    if (done) { next('toss'); b.x0 = b.x; crew.forEach(a => { a.st = 'cheer'; a.t = -.9; }); }
  } else if (b.st === 'toss') {
    b.x = lerp(b.x0, cup.x, b.t); b.z = lerp(38, 50, b.t) + Math.sin(b.t * Math.PI) * 95; b.r += dt * 6.3; b.k = lerp(K, 1.7, b.t);
    if (b.t >= 1) { big = null; cup.splash = cup.full = pop = shake = 1; bigAfter = age + rnd(40, 80); agents.filter(free).forEach(a => { rest(a); a.st = 'cheer'; a.t = 0; }); }
  }
  // Passers-by walk around it
  if (big && b.z < 60) for (const a of agents) if (free(a)) { const dx = a.x - b.x, dy = (a.f - b.f) * G, d = Math.hypot(dx, dy * 1.8) || 1; if (d < 74) { const p = (74 - d) * Math.min(1, dt * 4); a.x = Math.max(16, Math.min(W - 16, a.x + dx / d * p)); a.f = Math.max(.2, Math.min(.98, a.f + dy / d * p / G)); } }
}

function step(dt) {
  T += dt; stepBig(dt);
  if ((nextBean -= dt) < 0) { nextBean = rnd(9, 15); if (!beans.length && !big) drop(rnd(60, 220), rnd(.62, .92)); }
  for (const a of agents) {
    if (a.sayT > 0) a.sayT -= dt;
    a.blink -= dt; if (a.blink < -.13) a.blink = rnd(1.5, 5);
    if (a.st === 'idle') { if ((a.t -= dt) < 0) decide(a); }
    else if (a.st === 'go') { if (walk(a, dt, a.fast ? 88 : 46)) { a.st = a.then; a.t = 0; if (a.then === 'idle') rest(a); if (a.then === 'swing') a.t = rnd(8, 15); } }
    else if (a.st === 'climb') { a.t += dt; a.hop += dt * 9; a.z = Math.min(80, a.t * 52); a.dir = 1; if (a.z >= 80) { a.x += dt * 34; if (a.x > slide.x + 32) { a.st = 'slide'; a.t = 0; } } }
    else if (a.st === 'slide') {
      a.t += dt * (.5 + a.t); const t = Math.min(1, a.t), u = 1 - t, b = (p, q, r, s) => u*u*u*p + 3*u*u*t*q + 3*u*t*t*r + t*t*t*s;
      a.x = slide.x + b(32, 62, 74, 136); a.z = b(80, 74, 12, 7); a.up = 1; a.rot = .35 * Math.sin(t * Math.PI);
      if (t === 1) { slide.who = null; rest(a); go(a, slide.x + 172, slide.f + .05, 'idle'); }
    }
    else if (a.st === 'swing') { if ((a.t -= dt) < 0) { const s = swing.who.indexOf(a); if (swing.amp[s] < .06) { swing.who[s] = null; rest(a); wander(a); } } }
    else if (a.st === 'cheer') { a.t += dt; a.z = Math.abs(Math.sin(a.t * 8)) * 12; a.up = 1; if (a.t > 1.1) { rest(a); wander(a); } }
  }
  swing.who.forEach((a, s) => {
    const on = a && a.st === 'swing', want = on && a.t > 0 ? .5 : 0;
    swing.amp[s] += (want - swing.amp[s]) * dt * (want ? .6 : 1.5);
    if (on) { const g = Math.sin(T * 2.5) * swing.amp[s]; a.x = swing.x - 25 + s * 50 + Math.sin(g) * 74; a.z = 104 - Math.cos(g) * 74 - 15; a.rot = -g; a.f = swing.f + .003; a.dir = Math.cos(T * 2.5) > 0 ? 1 : -1; }
  });
  { // The seesaw only moves once both partners are on it
    const [l, r] = saw.who, both = l && r && l.st === 'saw' && r.st === 'saw';
    if (both) { saw.t += dt; saw.a = Math.cos(saw.t * 2.3) * .24; if (saw.t > 11) { saw.who = [null, null]; rest(l); rest(r); wander(l); wander(r); } }
    if (saw.who[0]) saw.who.forEach((a, k) => { if (a.st === 'saw') { const e = k ? 1 : -1; a.x = saw.x + e * 52; a.z = 22 + e * Math.sin(saw.a) * 52; a.rot = -saw.a; a.dir = -e; a.up = both ? 1 : 0; a.f = saw.f + .004; } });
  }
  for (const b of beans) {
    if (b.st === 'fall') { b.vz += 620 * dt; b.z -= b.vz * dt; if (b.z < 0) { b.z = 0; if (b.vz > 130) b.vz *= -.38; else b.st = 'rest'; } }
    else if (b.st === 'rest' && !(big && big.crew.length < 4)) {
      const near = agents.filter(free).sort((p, q) => Math.hypot(p.x - b.x, (p.f - b.f) * G) - Math.hypot(q.x - b.x, (q.f - b.f) * G)).slice(0, 2);
      if (near.length === 2) {
        near.sort((p, q) => p.x - q.x); b.crew = near; b.st = 'call'; near[0].pal = near[1]; near[1].pal = near[0];
        go(near[0], b.x - 21, b.f + .004, 'ready', true); go(near[1], b.x + 21, b.f + .004, 'ready', true);
      }
    }
    else if (b.st === 'call') { b.crew.forEach((a, k) => { if (a.st === 'ready') { a.dir = k ? -1 : 1; } }); if (b.crew.every(a => a.st === 'ready')) { b.st = 'carry'; b.crew.forEach(a => a.st = 'carry'); } }
    else if (b.st === 'carry') {
      b.z += (31 - b.z) * Math.min(1, dt * 6); const w = {x: b.x, f: b.f, tx: cup.x - 78, tf: cup.f + .012, hop: 0}, done = walk(w, dt, 38); b.x = w.x; b.f = w.f;
      b.crew.forEach((a, k) => { a.x = b.x + (k ? 17 : -17); a.f = b.f + .001; a.up = 1; a.dir = 1; a.hop += dt * 8; });
      if (done) { b.st = 'toss'; b.t = 0; b.x0 = b.x; b.crew.forEach(a => { a.st = 'cheer'; a.t = 0; }); }
    }
    else if (b.st === 'toss') { b.t += dt * 1.5; b.x = lerp(b.x0, cup.x, b.t); b.z = lerp(31, 48, b.t) + Math.sin(b.t * Math.PI) * 58; b.r += dt * 7; if (b.t >= 1) { b.st = 'gone'; cup.splash = 1; cup.full = Math.min(1, cup.full + .12); } }
  }
  beans = beans.filter(b => b.st !== 'gone');
  cup.splash = Math.max(0, cup.splash - dt * 1.1);
  // Keep walkers from overlapping
  for (const a of agents) for (const b of agents) if (a.i < b.i && [a, b].every(o => o.st === 'go' || o.st === 'idle')) {
    const dx = b.x - a.x, dy = (b.f - a.f) * G, d = Math.hypot(dx, dy) || 1;
    if (d < 27) { const p = (27 - d) * .5 * Math.min(1, dt * 5); a.x -= dx / d * p; b.x += dx / d * p; a.f -= dy / d * p / G; b.f += dy / d * p / G; }
  }
}

/* ---------- Drawing ---------- */
const oval = (x, y, rx, ry, col, rot = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fill(); };
const line = (col, w, ...p) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
const grad = (y0, y1, [a, b]) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };

function agent(a) {
  const moving = a.st === 'go' || a.st === 'carry' || a.st === 'climb' || (a.team && big && big.st === 'carry'), bob = moving ? Math.abs(Math.sin(a.hop)) * 2.6 : Math.sin(T * 2.4 + a.i) * .5;
  const y = Y(a.f);
  if (a.z < 60) oval(a.x, y, 12, 3.6, P.shadow);
  c.save(); c.translate(a.x, y - a.z); c.rotate(a.rot);
  const k = moving ? Math.sin(a.hop) * 3 : 0;
  oval(-5 + k, -2, 4, 2.7, P.ink); oval(5 - k, -2, 4, 2.7, P.ink);
  c.translate(0, -bob);
  c.lineCap = 'round';
  for (const e of [-1, 1]) line(a.coat, 4, e * 10, -14, e * 15, a.up ? -26 : -9 + k * e * .6);
  line(P.ink, 1.5, 0, -31, a.dir * 1.5, -37); oval(a.dir * 1.5, -38.500, 2.6, 2.6, a.pal || a.team ? '#ffb347' : P.woodLit);
  const body = new Path2D(); body.moveTo(-12, -12); body.bezierCurveTo(-13, -38, 13, -38, 12, -12); body.bezierCurveTo(12, -1, -12, -1, -12, -12);
  c.fillStyle = a.coat; c.fill(body);
  c.save(); c.clip(body); c.globalAlpha = .17; c.fillStyle = '#3a2010'; c.beginPath(); c.rect(-20, -40, 40, 45); c.ellipse(-3.500, -19, 13.500, 16.500, 0, 0, TAU); c.fill('evenodd'); c.globalAlpha = .25; oval(-6, -28, 6, 5, '#fff'); c.restore();
  // Eyes follow the pointer when it is close, otherwise the way it is heading
  let lx = a.dir * 2.4, ly = 0;
  if (mouse) { const dx = mouse.x - a.x, dy = mouse.y - (y - a.z - 20), d = Math.hypot(dx, dy); if (d < 150) { lx = dx / d * 2.6; ly = dy / d * 1.8; } }
  for (const e of [-1, 1]) {
    if (a.blink < 0) line(P.ink, 1.5, lx + e * 4.4 - 1.8, -20, lx + e * 4.4 + 1.8, -20);
    else { oval(lx + e * 4.4, -20 + ly, 2, 2.6, P.ink); oval(lx + e * 4.4 + .6, -21 + ly, .7, .7, '#fff'); }
    c.globalAlpha = .4; oval(lx + e * 8, -15.500 + ly, 2.2, 1.4, '#d8532b'); c.globalAlpha = 1;
  }
  c.strokeStyle = P.ink; c.lineWidth = 1.2; c.beginPath(); c.arc(lx, -16.500 + ly, 1.9, .2, Math.PI - .2); c.stroke();
  c.restore();
}
function bean(b) {
  const y = Y(b.f), k = b.k || 1; if (b.k) oval(b.x, y, 38 * Math.max(.2, 1 - b.z / 800), 9 * Math.max(.2, 1 - b.z / 800), P.shadow); else if (b.z < 200) oval(b.x, y, 13 - b.z * .03, 4, P.shadow);
  if (b.dust) { c.globalAlpha = b.dust * .8; for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { const u = 1 - b.dust; oval(b.x + e * (34 + u * (22 + i * 13)), y - i * 5 * u - 2, 5 + u * 7, 4 + u * 5, P.sand); } c.globalAlpha = 1; }
  c.save(); c.translate(b.x, y - b.z - 9 * k); c.rotate(b.r); c.scale(k, k); oval(0, 0, 15, 10, P.bean); oval(-3, -3.500, 9, 4, P.beanLit);
  c.strokeStyle = P.ink; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-14, 1); c.bezierCurveTo(-5, -5, 5, 6, 14, -1); c.stroke(); c.restore();
}
function drawSlide() {
  const x = slide.x, y = Y(slide.f); oval(x + 80, y + 3, 98, 12, P.sand); oval(x + 74, y, 74, 5, P.shadow);
  line(P.wood, 5, x + 34, y, x + 34, y - 78); c.lineCap = 'round';
  for (let i = 1; i < 6; i++) line(P.woodLit, 3, x, y - i * 14, x + 15, y - i * 14);
  line(P.metal, 4, x, y, x, y - 100); line(P.metal, 4, x + 15, y, x + 15, y - 80);
  line(P.woodLit, 6, x, y - 79, x + 36, y - 79);
  const chute = (o, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x + 32, y - 79 + o); c.bezierCurveTo(x + 62, y - 73 + o, x + 74, y - 11 + o, x + 138, y - 6 + o); c.stroke(); };
  chute(2, P.metal, 11); chute(-1, P.slide, 7);
  line(P.metal, 4, x, y - 100, x + 32, y - 100, x + 34, y - 80);
}
function drawSwing() {
  const x = swing.x, y = Y(swing.f), h = 108; oval(x, y + 4, 78, 11, P.sand); c.lineCap = 'round';
  for (const e of [-1, 1]) { line(P.wood, 5, x + e * 54, y - h, x + e * 67, y + 2); line(P.woodLit, 5, x + e * 54, y - h, x + e * 44, y - 5); }
  line(P.metal, 6, x - 58, y - h, x + 58, y - h);
  swing.amp.forEach((m, s) => {
    const g = Math.sin(T * 2.5) * m, px = x - 25 + s * 50, dx = Math.sin(g) * 78, dy = Math.cos(g) * 78;
    oval(px + dx, y, 12, 3, P.shadow);
    for (const e of [-9, 9]) line(P.ink, 1.3, px + e, y - h, px + e + dx, y - h + dy);
    c.save(); c.translate(px + dx, y - h + dy); c.rotate(-g); line(P.woodLit, 5, -11, 0, 11, 0); c.restore();
  });
}
function drawSaw() {
  const x = saw.x, y = Y(saw.f); oval(x, y + 2, 86, 12, P.sand); oval(x, y, 60, 5, P.shadow);
  c.fillStyle = P.metal; c.beginPath(); c.moveTo(x - 14, y); c.lineTo(x, y - 24); c.lineTo(x + 14, y); c.fill();
  c.save(); c.translate(x, y - 20); c.rotate(-saw.a); c.lineCap = 'round'; line(P.wood, 8, -64, 1, 64, 1); line(P.slide, 5, -64, -1, 64, -1);
  for (const e of [-1, 1]) line(P.ink, 2.4, e * 36, -2, e * 36, -13); c.restore(); oval(x, y - 20, 3, 3, P.ink);
}
function drawCup() {
  const x = cup.x, y = Y(cup.f), r = 46, top = y - 56; oval(x + 6, y + 2, 66, 12, P.shadow); oval(x, y - 1, 60, 11, P.cupShade); oval(x, y - 4, 58, 10, P.cup);
  c.strokeStyle = P.cup; c.lineWidth = 9; c.beginPath(); c.ellipse(x + 46, y - 34, 16, 14, 0, -1.4, 1.7); c.stroke();
  const b = new Path2D(); b.moveTo(x - r, top); b.bezierCurveTo(x - r, y - 14, x - 30, y - 3, x, y - 3); b.bezierCurveTo(x + 30, y - 3, x + r, y - 14, x + r, top);
  c.fillStyle = P.cup; c.fill(b); c.save(); c.clip(b); c.fillStyle = P.cupShade; c.beginPath(); c.rect(x - 60, y - 70, 120, 80); c.ellipse(x - 9, y - 44, 47, 40, 0, 0, TAU); c.fill('evenodd'); c.restore();
  oval(x, top, r, 11, P.cupShade); const lv = 4 - cup.full * 3; oval(x, top + lv, r - 5, 8, P.coffee);
  c.strokeStyle = P.crema; c.lineWidth = 1.6; c.beginPath(); c.ellipse(x, top + lv, r - 10, 5.500, 0, 0, TAU); c.stroke();
  if (cup.splash) { c.globalAlpha = cup.splash; c.beginPath(); c.ellipse(x, top + lv, (1 - cup.splash) * 34, (1 - cup.splash) * 6, 0, 0, TAU); c.stroke(); for (let i = -2; i < 3; i++) { const u = 1 - cup.splash; oval(x + i * 16 * u, top - Math.sin(u * Math.PI) * (30 - Math.abs(i) * 5), 2.6, 2.6, P.coffee); } c.globalAlpha = 1; }
  // A small face, since everyone here has one
  for (const e of [-1, 1]) { oval(x + e * 10 - 6, y - 30, 2.2, 2.8, P.ink); c.globalAlpha = .3; oval(x + e * 17 - 6, y - 25, 3.4, 2, '#d8532b'); c.globalAlpha = 1; }
  c.strokeStyle = P.ink; c.lineWidth = 1.5; c.beginPath(); c.arc(x - 6, y - 27, 3.2, .2, Math.PI - .2); c.stroke();
  c.lineCap = 'round'; c.strokeStyle = P.cup; c.lineWidth = 4;
  for (let i = -1; i < 2; i++) { c.globalAlpha = .5; c.beginPath(); for (let j = 0; j <= 12; j++) c.lineTo(x + i * 16 + Math.sin(j * .55 + T * 1.6 + i) * 4, top - 12 - j * 2.6); c.stroke(); } c.globalAlpha = 1;
}
function links() {
  // Dotted arcs: partners signalling each other on the way to a shared task
  const arc = (a, b) => { const y0 = Y(a.f) - a.z - 44, y1 = Y(b.f) - b.z - 44; c.beginPath(); c.moveTo(a.x, y0); c.quadraticCurveTo((a.x + b.x) / 2, Math.min(y0, y1) - 34, b.x, y1); c.stroke(); };
  c.setLineDash([.1, 7]); c.lineCap = 'round'; c.lineDashOffset = -T * 22; c.strokeStyle = P.link; c.lineWidth = 3;
  for (const a of agents) if (a.pal && a.i < a.pal.i && [a, a.pal].some(o => o.st === 'go')) arc(a, a.pal);
  if (big) big.crew.forEach((a, i) => { if (i && a.st === 'go') arc(big.crew[Math.max(0, i - 2 + (i === 1))], a); });
  c.setLineDash([]);
}
function bubbles() {
  const held = big && (big.st === 'carry' || big.st === 'lift');
  for (const a of agents) if (a.sayT > 0) {
    const up = held && a.team, x = Math.max(14, Math.min(W - 14, up ? big.x + (a.x - big.x) * 1.5 : a.x + 9)), y = Y(a.f) - a.z - (up ? 116 : 56), k = Math.min(1, a.sayT * 6);
    c.save(); c.translate(x, y); c.scale(k, k); c.fillStyle = '#fffaf0'; c.beginPath(); c.roundRect(-11, -11, 22, 20, 8); c.moveTo(-6, 7); c.lineTo(-7, 14); c.lineTo(1, 8); c.fill();
    c.fillStyle = a.say === '!' ? '#bf5700' : '#35281f'; c.font = "bold 15px 'PT Mono',monospace"; c.textAlign = 'center'; c.fillText(a.say, 0, a.say === '…' ? 2 : 4); c.restore();
  }
  // Little beans fly out of the cup when the giant one lands in it
  if (pop) for (let i = 0; i < 9; i++) { const u = (1 - pop) * 1.5, a = (i - 4) / 4; if (u < 1) { c.globalAlpha = Math.min(1, (1 - u) * 3); c.save(); c.translate(cup.x + a * 74 * u, Y(cup.f) - 58 - Math.sin(u * Math.PI * .8) * (62 + (i * 37) % 60)); c.rotate(u * 7 + i); oval(0, 0, 6, 4, P.bean); line(P.ink, 1, -5, 0, 5, 0); c.restore(); c.globalAlpha = 1; } }
}
const spots = Array.from({length: 34}, (_, i) => ({x: (i * 137.5) % 396 + 2, f: .06 + ((i * .618) % 1) * .93, k: i % 4}));
function hill(col, base, amp, ph) { c.fillStyle = col; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 8) c.lineTo(x, base - Math.sin(x * .011 + ph) * amp - Math.sin(x * .023 + ph * 2) * amp * .35); c.lineTo(W, H); c.fill(); }
function tree(x, y, r) { line(P.trunk, r * .28, x, y, x, y - r * 1.5); oval(x, y - r * 1.9, r, r * 1.08, P.leaf[0]); oval(x - r * .25, y - r * 2.15, r * .66, r * .66, P.leaf[1]); }

function draw() {
  const night = document.documentElement.dataset.theme === 'dark'; P = night ? NIGHT : DAY;
  c.setTransform(S, 0, 0, S, 0, 0);
  c.fillStyle = grad(0, hz + 20, P.sky); c.fillRect(0, 0, W, H);
  if (night) { for (let i = 0; i < 40; i++) { c.globalAlpha = .35 + .35 * Math.sin(T + i * 2); oval((i * 97.3) % W, (i * 53.7) % (hz * .8), 1, 1, '#fff'); } c.globalAlpha = 1; oval(88, hz * .3, 21, 21, P.sun); oval(97, hz * .3 - 5, 18, 18, '#232640'); }
  else { c.globalAlpha = .35; oval(88, hz * .32, 40, 40, P.sun); c.globalAlpha = 1; oval(88, hz * .32, 24, 24, P.sun); }
  [[60, .5, 1, 5], [250, .24, 1.25, 3.500], [390, .55, .8, 6]].forEach(([x, f, k, v]) => { const cx = (x + T * v) % (W + 140) - 70, cy = hz * f; c.globalAlpha = night ? .7 : .92; oval(cx, cy, 34 * k, 11 * k, P.cloud); oval(cx - 11 * k, cy - 8 * k, 15 * k, 13 * k, P.cloud); oval(cx + 10 * k, cy - 11 * k, 17 * k, 15 * k, P.cloud); c.globalAlpha = 1; });
  hill(P.far, hz - 16, 20, 1.2); hill(P.mid, hz - 2, 12, 3.4);
  tree(22, hz + 12, 24); tree(222, hz + 6, 17); tree(200, hz + 14, 23); tree(384, hz + 18, 27);
  c.fillStyle = grad(hz, H, P.ground); c.beginPath(); c.moveTo(0, hz + 10); c.quadraticCurveTo(W / 2, hz - 8, W, hz + 12); c.lineTo(W, H); c.lineTo(0, H); c.fill();
  for (const s of spots) { const y = Y(s.f); if (s.k) { for (const e of [-1, 0, 1]) line(P.tuft, 1.5, s.x + e * 2, y, s.x + e * 4.500, y - 5 - (e ? 0 : 2)); } else { oval(s.x, y, 2.6, 2.2, P.cloud); oval(s.x, y, 1.1, 1, P.metal); } }
  const all = [[slide.f, drawSlide], [swing.f, drawSwing], [saw.f, drawSaw], [cup.f, drawCup], ...agents.map(a => [a.f, () => agent(a)]), ...beans.map(b => [b.st === 'toss' ? cup.f + .01 : b.f + .003, () => bean(b)])];
  if (big) all.push([big.st === 'toss' ? cup.f + .01 : big.f + .003, () => bean(big)]);
  c.save(); if (shake) c.translate(0, Math.sin(shake * 28) * shake * 4);
  all.sort((p, q) => p[0] - q[0]).forEach(o => o[1]());
  links(); bubbles(); c.restore();
  if (P.veil) { c.fillStyle = P.veil; c.fillRect(0, 0, W, H); for (let i = 0; i < 14; i++) { const x = (i * 83 + Math.sin(T * .5 + i) * 22 + W) % W, y = Y(((i * .37) % 1) * .9) - 24 + Math.cos(T * .7 + i * 2) * 14, g = .5 + .5 * Math.sin(T * 2 + i * 1.7); c.globalAlpha = g * .22; oval(x, y, 7, 7, '#ffd27a'); c.globalAlpha = g; oval(x, y, 1.6, 1.6, '#ffe7a8'); } c.globalAlpha = 1; }
}

/* ---------- Loop: runs only while the panel is on screen ---------- */
let last = 0, raf = 0;
function frame(now) { raf = requestAnimationFrame(frame); step(Math.min(.05, (now - last) / 1000 || 0)); last = now; draw(); }
function run() { const on = cv.clientWidth > 0 && !still.matches && !document.hidden; if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } if (!on && raf) { cancelAnimationFrame(raf); raf = 0; } if (!on && cv.clientWidth) draw(); }
function size() {
  const w = cv.clientWidth, h = cv.clientHeight;
  if (w) { const d = Math.min(2, devicePixelRatio || 1); cv.width = w * d; cv.height = h * d; S = w * d / W; H = h * W / w; hz = H * .29; G = H - hz - 8; draw(); }
  run();
}
const at = e => { const r = cv.getBoundingClientRect(); return {x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height}; };
cv.addEventListener('pointermove', e => mouse = at(e)); cv.addEventListener('pointerleave', () => mouse = null);
cv.addEventListener('click', e => { const p = at(e); drop(Math.max(40, Math.min(W - 40, p.x)), Math.max(.27, Math.min(.96, (p.y - hz) / G))); });
document.addEventListener('visibilitychange', run); still.addEventListener('change', run);
new MutationObserver(() => raf || size()).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
for (let i = 0; i < 420; i++) step(1 / 30); // open with everyone already playing
new ResizeObserver(size).observe(cv);
})();
