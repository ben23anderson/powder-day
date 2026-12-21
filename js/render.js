'use strict';
// Drawing. Terrain and trees are baked to off-screen canvases; everything else is drawn each frame.

const UI = {
  tool: 'select', liftType: 'double', liftFast: false, level: null, width: 'm', surface: 'g', density: 2, brush: 50,
  sel: null, hover: null, draw: null, liftA: null, preview: null, map: false, tab: 'mountain', menu: false
};
const cam = { x: 0, y: 0, z: 0.4 };
const BK = 0.5;                                   // baked layers are half world resolution
const TREE_C = ['#2F5D46', '#3E6B53', '#4A7A5F'];
const GLOW = ['rgba(242,193,78,.6)', 'rgba(242,140,40,.55)'];
let cv, ctx, dpr = 1, vw = 100, vh = 100;
let shadeCv, groundCv, treeCv, contours;
const tr = { x: 0, y: 0, r: 0, c: 0 };

function initCanvas() {
  cv = $('cv'); ctx = cv.getContext('2d');
  const fit = () => {
    const r = cv.parentElement.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    vw = Math.max(50, r.width); vh = Math.max(50, r.height);
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
  };
  fit();
  new ResizeObserver(fit).observe(cv.parentElement);
}
function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

function bakeWorld() {
  const w = G.world, sw = Math.round(w.W / 8), sh = Math.round(w.H / 8);
  shadeCv = mk(sw, sh);
  const sc = shadeCv.getContext('2d'), img = sc.createImageData(sw, sh), px = img.data, k = w.vert / FT;
  for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) {
    const x = (i + 0.5) * 8, y = (j + 0.5) * 8, e = heightOf(w, x, y);
    const gx = (heightOf(w, x + 10, y) - heightOf(w, x - 10, y)) / 20 * k, gy = (heightOf(w, x, y + 10) - heightOf(w, x, y - 10)) / 20 * k;
    const sdw = clamp(0.93 + (gx + gy) * 0.42, 0.6, 1.08), t = Math.pow(e, 0.7), o = (j * sw + i) * 4;
    px[o] = clamp((178 + 76 * t) * sdw, 0, 255); px[o + 1] = clamp((196 + 58 * t) * sdw, 0, 255); px[o + 2] = clamp((210 + 45 * t) * sdw, 0, 255); px[o + 3] = 255;
  }
  sc.putImageData(img, 0, 0);
  contours = buildContours(w);
  groundCv = mk(w.W * BK, w.H * BK);
  const g = groundCv.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(shadeCv, 0, 0, groundCv.width, groundCv.height);
  g.setTransform(BK, 0, 0, BK, 0, 0);
  drawContours(g, 0, 0, w.W, w.H, 1 / BK);
  treeCv = mk(w.W * BK, w.H * BK);
  bakeTrees(null);
}
function drawContours(c, x0, y0, x1, y1, px) {
  const T = contours.tile;
  c.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    c.strokeStyle = pass ? '#A9BBCA' : '#C3D0DC'; c.lineWidth = (pass ? 1.3 : 0.8) * px;
    for (let tj = Math.floor(y0 / T); tj <= Math.floor(y1 / T); tj++) for (let ti = Math.floor(x0 / T); ti <= Math.floor(x1 / T); ti++) {
      const t = contours.tiles.get(tj * 1000 + ti);
      if (t) c.stroke(pass ? t.major : t.minor);
    }
  }
}
// Repaint trees on the baked layer; box limits it to one rectangle (world units).
function bakeTrees(box) {
  if (!treeCv) return;
  const w = G.world, c = treeCv.getContext('2d');
  const b = box || { x0: 0, y0: 0, x1: w.W, y1: w.H };
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(Math.floor(b.x0 * BK), Math.floor(b.y0 * BK), Math.ceil((b.x1 - b.x0) * BK) + 1, Math.ceil((b.y1 - b.y0) * BK) + 1);
  c.save();
  c.beginPath(); c.rect(Math.floor(b.x0 * BK), Math.floor(b.y0 * BK), Math.ceil((b.x1 - b.x0) * BK) + 1, Math.ceil((b.y1 - b.y0) * BK) + 1); c.clip();
  c.setTransform(BK, 0, 0, BK, 0, 0);
  drawTrees(c, b.x0 - 10, b.y0 - 10, b.x1 + 10, b.y1 + 10);
  c.restore();
  G.dirty = true;
}
function drawTrees(c, x0, y0, x1, y1) {
  const w = G.world;
  const i0 = Math.max(0, Math.floor(x0 / FC)), i1 = Math.min(w.fw - 1, Math.floor(x1 / FC));
  const j0 = Math.max(0, Math.floor(y0 / FC)), j1 = Math.min(w.fh - 1, Math.floor(y1 / FC));
  for (let col = 0; col < 3; col++) {
    c.fillStyle = TREE_C[col]; c.beginPath();
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (w.forest[j * w.fw + i] && treeIn(i, j, tr) && tr.c === col) { c.moveTo(tr.x + tr.r, tr.y); c.arc(tr.x, tr.y, tr.r, 0, 6.2832); }
    }
    c.fill();
  }
}

const toScreenX = (x) => (x - cam.x) * cam.z + vw / 2, toScreenY = (y) => (y - cam.y) * cam.z + vh / 2;
const toWorldX = (sx) => (sx - vw / 2) / cam.z + cam.x, toWorldY = (sy) => (sy - vh / 2) / cam.z + cam.y;
function fitZoom() { return Math.min(vw / G.world.W, vh / G.world.H); }
function clampCam() {
  const w = G.world;
  cam.z = clamp(cam.z, fitZoom() * 0.85, 3);
  cam.x = clamp(cam.x, 0, w.W); cam.y = clamp(cam.y, 0, w.H);
}

function drawFrame() {
  const c = ctx, w = G.world, z = cam.z, map = UI.map;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = map ? '#FBFAF6' : '#B9C7D2';
  c.fillRect(0, 0, vw, vh);
  c.setTransform(dpr * z, 0, 0, dpr * z, dpr * (vw / 2 - cam.x * z), dpr * (vh / 2 - cam.y * z));
  const x0 = Math.max(0, toWorldX(0)), y0 = Math.max(0, toWorldY(0)), x1 = Math.min(w.W, toWorldX(vw)), y1 = Math.min(w.H, toWorldY(vh));
  const px = 1 / z;                                // one screen pixel in world units
  G.view = { x0, y0, x1, y1 };

  // ground
  c.imageSmoothingEnabled = true;
  if (map) c.globalAlpha = 0.6;
  if (z < 0.9) c.drawImage(groundCv, 0, 0, w.W, w.H);
  else { c.drawImage(shadeCv, 0, 0, w.W, w.H); drawContours(c, x0, y0, x1, y1, px); }
  c.globalAlpha = 1;
  if (z < 0.9) c.drawImage(treeCv, 0, 0, w.W, w.H); else drawTrees(c, x0 - 10, y0 - 10, x1 + 10, y1 + 10);

  drawZone(c, px, map);

  // flat circles: base areas round lodges, leveled pads round lift stations
  const hostHi = !map && ((UI.edit && UI.edit.moved && UI.edit.snap && UI.edit.snap.pad) || (UI.hover && UI.hover.pad && (UI.tool === 'lift' || UI.tool === 'trail')) || null);
  // Pads that touch a lodge's base area melt into one plaza, so a base reads as one village, not a pile of circles.
  const plaza = (n) => !n.lodge && G.lodges.some((L) => Math.hypot(L.node.x - n.x, L.node.y - n.y) < PAD.lodge + n.pad * 0.6);
  for (let pass = 0; pass < 2; pass++) for (const n of G.nodes) {
    if (!n.pad) continue;
    const merged = !n.lodge && plaza(n);
    if (pass === 0 && !merged && !n.lodge) continue;      // lodge plazas first, then the stand-alone pads on top
    if (pass === 1 && (merged || n.lodge)) continue;
    c.beginPath(); c.arc(n.x, n.y, n.pad, 0, 6.2832);
    c.fillStyle = n.lodge || merged ? (map ? '#EFE8DA' : '#E9E4DA') : (map ? 'rgba(255,255,255,.75)' : 'rgba(250,248,243,.94)');
    c.fill();
    if (merged && n !== hostHi) continue;
    if (n.lodge && n !== hostHi && G.nodes.some((m) => m.pad && !m.lodge && plaza(m) && Math.hypot(m.x - n.x, m.y - n.y) < PAD.lodge + m.pad * 0.6)) continue;
    c.strokeStyle = n === hostHi ? '#E0A82E' : 'rgba(140,128,108,.55)';
    c.lineWidth = (n === hostHi ? 3 : 1.2) * px;
    if (n !== hostHi) c.setLineDash([4 * px, 3 * px]);
    c.stroke(); c.setLineDash([]);
  }
  drawPaths(c, px, map);
  drawLots(c, px, map, UI.sel && UI.sel.obj);

  c.lineCap = 'round'; c.lineJoin = 'round';
  // crowd glow under busy stretches
  if (!map) for (let g = 0; g < 2; g++) {
    c.strokeStyle = GLOW[g]; c.beginPath();
    let any = false, lw = 0;
    for (const t of G.trails) {
      const S = t.S;
      for (let b = 0; b < t.heat.length; b++) {
        const hot = t.heat[b];
        if (g ? hot < 2.2 : (hot < 1.3 || hot >= 2.2)) continue;
        const a = b * BIN, e = Math.min(S.n - 1, a + BIN);
        c.moveTo(S.xs[a], S.ys[a]);
        for (let i = a + 1; i <= e; i++) c.lineTo(S.xs[i], S.ys[i]);
        any = true; lw = Math.max(lw, t.w);
      }
    }
    if (any) { c.lineWidth = Math.max(lw + 16, 9 * px); c.stroke(); }
  }
  // trails: white casing, colour, then surface texture
  const sel = UI.sel && UI.sel.obj, editing = UI.edit && UI.edit.moved ? UI.edit.obj : null;
  for (const t of G.trails) {
    if (t === editing) continue;
    if (t === sel) { c.strokeStyle = '#F2C14E'; c.lineWidth = Math.max(t.w + 10, 8 * px); c.stroke(t.path); }
    c.strokeStyle = '#FFFFFF'; c.lineWidth = Math.max((t.cat ? t.w * 0.55 : t.w) + 4, 4.4 * px); c.stroke(t.path);
  }
  for (const t of G.trails) {
    if (t === editing) continue;
    c.strokeStyle = (!map && lensTrailColor(t)) || (t.open || map ? (t.avy && !map ? '#A9B4BF' : LEVELS[t.level].color) : '#8B98A5');
    if (t.cat) {                                      // catwalk: a narrow dashed road
      c.lineWidth = Math.max(t.w * 0.55, 2 * px); c.setLineDash([Math.max(10, 7 * px), Math.max(6, 4 * px)]); c.stroke(t.path); c.setLineDash([]);
      continue;
    }
    c.lineWidth = Math.max(t.w, 2.4 * px); c.stroke(t.path);
    if (z > 0.35 && !map && UI.lens !== 'snow') drawSnowTexture(c, t, px);   // the snow: corduroy lines, powder, moguls, ice…
  }
  drawCoverage(c, px);
  drawParks(c, px, map);
  drawLamps(c, px);
  drawAvalanche(c, px, map);
  if (!map) drawRaceGates(c, px);
  // lifts
  for (const l of G.lifts) {
    if (l === editing) continue;
    const col = (!map && lensLiftColor(l)) || (map || l.open ? '#B23A2E' : '#7C8792');
    if (l === sel) { c.strokeStyle = '#F2C14E'; c.lineWidth = Math.max(9, 7 * px); c.beginPath(); liftLine(c, l); c.stroke(); }
    const loop = !map && z > 0.4 && l.type !== 'carpet', off = l.type === 'gondola' || l.type === 'tram' ? 3.4 : l.type === 'rope' ? 1.6 : 2.6;
    c.strokeStyle = col; c.lineWidth = Math.max(l.type === 'tram' || l.type === 'gondola' ? 3 : l.type === 'rope' ? 1.4 : 2.2, (l.type === 'rope' ? 1 : 1.5) * px) * (loop ? 0.6 : 1);
    c.beginPath(); if (loop) { liftLineOff(c, l, off); liftLineOff(c, l, -off); } else liftLine(c, l); c.stroke();   // close up: both sides of the cable loop
    const s = Math.max(5.5, 3.2 * px);
    c.fillStyle = col;
    c.fillRect(l.a.x - s, l.a.y - s * 0.75, s * 2, s * 1.5); c.fillRect(l.b.x - s, l.b.y - s * 0.75, s * 2, s * 1.5);
    if (l.m) { c.fillRect(l.m.x - s, l.m.y - s * 0.75, s * 2, s * 1.5); c.strokeStyle = '#fff'; c.lineWidth = Math.max(1.2, px); c.strokeRect(l.m.x - s, l.m.y - s * 0.75, s * 2, s * 1.5); }
    if (!map && z > 0.4) {
      const sp = l.spec;
      c.fillStyle = '#2B2B2B';
      const p = {};
      if (l.type === 'tram') {                        // two cars shuttle: one up while the other comes down
        const f = Math.min(1, l.acc / sp.ride), d = f * l.len;
        liftPosOff(l, d, off, p); c.fillRect(p.x - 7, p.y - 5, 14, 10);
        liftPosOff(l, l.len - d, -off, p); c.fillRect(p.x - 7, p.y - 5, 14, 10);
      } else {
        const gap = Math.max(sp.speed * sp.interval * 1.5, 9), q = l.type === 'gondola' ? 2.6 : l.type === 'carpet' ? 1 : l.type === 'rope' ? 0.9 : 1.8;
        const ph = (sp.speed * G.simTime + l.id * 7) % gap;
        for (let d = ph; d < l.len; d += gap) {
          liftPosOff(l, d, loop ? off : 0, p); c.fillRect(p.x - q, p.y - q, q * 2, q * 2);                  // going up
          if (loop) { liftPosOff(l, l.len - d, -off, p); c.fillRect(p.x - q, p.y - q, q * 2, q * 2); }      // coming back down the other side
        }
      }
    }
  }
  drawBreakdowns(c, px, map);
  drawWaitRings(c, px, map);
  // lodges
  for (const L of G.lodges) drawLodge(c, L.node.x, L.node.y, L === sel);
  drawBuildings(c, px, map, sel);
  drawSeatRings(c, px, map);
  drawWeenies(c, px, map);
  drawPatrols(c, px, !map && (UI.tool === 'patrol' || (UI.sel && UI.sel.kind === 'patrol') || (UI.edit && UI.edit.kind === 'patrol')), sel);

  if (!map) drawNight(c, px);
  // skiers
  if (!map) {
    const r = Math.max(2.5, 1.5 * px), small = r * z * dpr < 2.2, jackets = G.meta.jackets && has('jackets'), moodV = UI.lens === 'mood';
    for (let lv = 0; lv < (moodV ? 4 : jackets ? 3 : 1); lv++) {
      c.fillStyle = moodV ? MOOD_COLORS[lv] : jackets ? ['#1E7A49', '#1F6FD1', '#111111'][lv] : '#111111';
      c.beginPath();
      for (const s of G.skiers) {
        if (moodV ? moodBucket(s.mood || 1) !== lv : jackets && s.lv !== lv) continue;
        if (s.x < x0 - 5 || s.x > x1 + 5 || s.y < y0 - 5 || s.y > y1 + 5) continue;
        if (small) c.rect(s.x - r, s.y - r, r * 2, r * 2); else { c.moveTo(s.x + r, s.y); c.arc(s.x, s.y, r, 0, 6.2832); }
      }
      if (!small) { c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.6 * px; c.stroke(); }   // pale edge so dots show on black runs
      c.fill();
    }
  }
  if (!map) { drawIncidents(c, px); drawFollow(c, px); drawBubbles(c, px); drawArea(c, px); drawParkEd(c, px); drawPreview(c, px); drawEdit(c, px); }

  // labels in screen space
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.textBaseline = 'middle'; c.lineJoin = 'round';
  const halo = map ? '#FBFAF6' : '#FFFFFF';
  for (const p of w.peaks) {
    const sx = toScreenX(p.x), sy = toScreenY(p.y);
    if (sx < -80 || sx > vw + 80 || sy < -40 || sy > vh + 40) continue;
    c.fillStyle = p.extreme ? '#8E1B12' : '#13263A'; c.beginPath(); c.moveTo(sx, sy - 8); c.lineTo(sx + 8, sy + 6); c.lineTo(sx - 8, sy + 6); c.closePath(); c.fill();
    if (p.extreme) { c.beginPath(); c.moveTo(sx + 6, sy - 3); c.lineTo(sx + 12, sy + 6); c.lineTo(sx, sy + 6); c.closePath(); c.fill(); }   // a second spire marks an extreme peak
    if (z > 0.16) {
      c.textAlign = 'center';
      label(c, p.name, sx, sy - 30, map ? '600 14px Fraunces, serif' : '700 13px Inter, sans-serif', '#13263A', halo);
      label(c, fmt(feetOfH(p.h)) + ' ft' + (p.extreme ? ' · extreme' : ''), sx, sy - 16, '500 11px Inter, sans-serif', p.extreme ? '#8E1B12' : '#3A4955', halo);
    }
  }
  if (z > (map ? 0.2 : 0.42)) {
    c.textAlign = 'left';
    for (const t of G.trails) {
      const S = t.S, i = Math.floor(S.n * 0.45), sx = toScreenX(S.xs[i]), sy = toScreenY(S.ys[i]);
      if (sx < -100 || sx > vw + 20 || sy < -20 || sy > vh + 20) continue;
      label(c, (t.cat ? (map ? t.name + ' (catwalk)' : '⋯ ' + t.name) : map ? t.name : LEVELS[t.level].sym + ' ' + t.name) + (t.park ? (map ? ' Terrain Park' : ' · park') : ''), sx + t.w * z / 2 + 7, sy, map ? 'italic 500 15px Fraunces, serif' : '600 12px Inter, sans-serif', '#13263A', halo);
    }
  }
  c.textAlign = 'center';
  G.lifts.forEach((l, n) => {
    const lp = l.m ? liftPos(l, l.len1 * 0.5) : { x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2 };   // keep the name clear of a mid-station
    const sx = toScreenX(lp.x), sy = toScreenY(lp.y);
    if (sx < -60 || sx > vw + 60 || sy < -20 || sy > vh + 20) return;
    if (map) {
      c.fillStyle = '#B23A2E'; c.beginPath(); c.arc(sx, sy, 10, 0, 6.2832); c.fill();
      c.fillStyle = '#FFFFFF'; c.font = '700 11px Inter, sans-serif'; c.fillText(String(n + 1), sx, sy + 0.5);
    } else if (z > 0.5) {
      let ang = Math.atan2(l.uy, l.ux); if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI;
      c.save(); c.translate(sx, sy); c.rotate(ang);
      label(c, l.name.toUpperCase() + (l.broken ? ' · STOPPED' : l.hold ? ' · WIND HOLD' : l.closed ? ' · CLOSED' : ''), 0, -9, '600 10px Inter, sans-serif', l.hold || l.broken ? '#B02A1D' : '#3A4955', halo);
      c.restore();
    }
  });
  if (!map && UI.edit && UI.edit.moved) {
    const e = UI.edit;
    c.textAlign = 'left';
    label(c, e.msg || (e.kind === 'trail' && e.an ? LEVELS[e.an.level].sym + ' ' + fmt(Math.max(0, e.an.drop)) + ' ft drop · ' + Math.round(e.an.max_pitch) + '° steepest' : e.kind === 'lift' ? liftDragText(e) : 'Release to move'), toScreenX(e.x) + 16, toScreenY(e.y) - 16, '700 12px Inter, sans-serif', e.msg ? '#B02A1D' : '#13263A', '#FFFFFF');
  } else if (!map && UI.preview && UI.preview.text && UI.hover) {
    c.textAlign = 'left';
    label(c, UI.preview.text, toScreenX(UI.hover.x) + 16, toScreenY(UI.hover.y) - 16, '700 12px Inter, sans-serif', UI.preview.bad ? '#B02A1D' : '#13263A', '#FFFFFF');
  }
  if ((z > 1.05 || UI.area) && !map) {             // building names only up close, so the base doesn't fill with labels
    c.textAlign = 'center';
    for (const b of G.buildings) {
      if (UI.area && !inArea(UI.area, b.x, b.y, 30)) continue;
      const sx = toScreenX(b.x), sy = toScreenY(b.y);
      if (sx < -60 || sx > vw + 60 || sy < -20 || sy > vh + 30) continue;
      const full = b.type === 'parking' ? lotFill('B' + b.id) : b.inside;
      label(c, BLD[b.type].name + (full ? ' · ' + fmt(full) + (b.type === 'parking' ? ' of ' + BLD.parking.seats : '') : ''), sx, sy + (b.type === 'parking' ? 30 : 16) * Math.min(1.4, z) + 6, '600 10px Inter, sans-serif', '#3A4955', halo);
    }
  }
  drawSnowfall(c, vw, vh);
}
function label(c, text, x, y, font, fill, halo) {
  c.font = font; c.strokeStyle = halo; c.lineWidth = 4; c.strokeText(text, x, y); c.fillStyle = fill; c.fillText(text, x, y);
}
function drawLodge(c, x, y, selected) {
  if (selected) { c.strokeStyle = '#F2C14E'; c.lineWidth = 4; c.strokeRect(x - 26, y - 20, 52, 34); }
  c.fillStyle = '#8A5A3C'; c.fillRect(x - 20, y - 4, 40, 15);
  c.fillStyle = '#6E452D'; c.beginPath(); c.moveTo(x - 24, y - 3); c.lineTo(x, y - 16); c.lineTo(x + 24, y - 3); c.closePath(); c.fill();
}

// What the player is in the middle of building.
function drawPreview(c, px) {
  const h = UI.hover, p = UI.preview;
  if (!h && !UI.draw && !UI.liftA) return;
  if (UI.tool === 'trees' || UI.tool === 'erase') {
    if (!h || UI.touch) return;
    c.strokeStyle = UI.tool === 'trees' ? '#1E7A49' : '#D93A2B'; c.lineWidth = 1.5 * px; c.setLineDash([5 * px, 4 * px]);
    c.beginPath(); c.arc(h.x, h.y, UI.brush, 0, 6.2832); c.stroke(); c.setLineDash([]);
    return;
  }
  if (UI.tool === 'facility') {                   // where a new facility would go, and what it links to
    if (!h || UI.touch) return;
    if (UI.bType === 'path') { c.strokeStyle = '#9C7A4F'; c.lineWidth = 1.5 * px; c.setLineDash([4 * px, 3 * px]); c.beginPath(); c.arc(h.x, h.y, PAVE_R, 0, 6.2832); c.stroke(); c.setLineDash([]); return; }
    if (UI.bType === 'parking') {
      const L = G.lodges.map((x) => x.node).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0], d = L ? Math.hypot(L.x - h.x, L.y - h.y) : Infinity;
      if (L && d <= LOT_MAX) { c.strokeStyle = d > LOT_WALK ? '#B02A1D' : '#E0A82E'; c.lineWidth = 2 * px; c.setLineDash([5 * px, 4 * px]); c.beginPath(); c.moveTo(h.x, h.y); c.lineTo(L.x, L.y); c.stroke(); c.setLineDash([]); }
      c.globalAlpha = L && d <= LOT_MAX ? 0.85 : 0.4; drawLotAt(c, h.x, h.y, 0, false); c.globalAlpha = 1;
      return;
    }
    const n = nearestNodeTo(h.x, h.y, LINK_R);
    if (n) { c.strokeStyle = '#E0A82E'; c.lineWidth = 2 * px; c.setLineDash([5 * px, 4 * px]); c.beginPath(); c.moveTo(h.x, h.y); c.lineTo(n.x, n.y); c.stroke(); c.setLineDash([]); }
    c.globalAlpha = n ? 0.8 : 0.4; drawBuildingAt(c, UI.bType, h.x, h.y); c.globalAlpha = 1;
    return;
  }
  if (UI.tool === 'patrol') {                     // where a new hut would reach
    if (!h || UI.touch) return;
    c.beginPath(); c.arc(h.x, h.y, PATROL.radius[0], 0, 6.2832); c.fillStyle = 'rgba(217,58,43,.06)'; c.fill();
    c.strokeStyle = 'rgba(217,58,43,.7)'; c.lineWidth = 1.6 * px; c.setLineDash([6 * px, 5 * px]); c.stroke(); c.setLineDash([]);
    return;
  }
  if (UI.tool === 'lift' && UI.liftA) {
    c.strokeStyle = p && p.bad ? '#D93A2B' : '#1F6FD1'; c.lineWidth = 2.5 * px; c.setLineDash([7 * px, 6 * px]);
    if (h && !UI.touch) { c.beginPath(); c.moveTo(UI.liftA.x, UI.liftA.y); c.lineTo(h.x, h.y); c.stroke(); c.setLineDash([]); }
    ring(c, UI.liftA.x, UI.liftA.y, 7 * px, '#1F6FD1', true);
  }
  if (UI.tool === 'trail' && UI.draw && p && p.S) {
    const S = p.S, lv = p.an.level, w = WIDTHS[UI.width].w;
    c.lineWidth = Math.max(w, 3 * px); c.globalAlpha = 0.8;
    for (let pass = 0; pass < 2; pass++) {
      c.strokeStyle = pass ? '#D93A2B' : LEVELS[lv].color; c.beginPath();
      for (let i = 1; i < S.n; i++) if (!!p.an.bad[i] === !!pass) { c.moveTo(S.xs[i - 1], S.ys[i - 1]); c.lineTo(S.xs[i], S.ys[i]); }
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  if (UI.tool === 'trail' && UI.draw) {           // the points placed so far, even before there is a line
    const big = UI.touch ? 7 : 4;
    UI.draw.pts.forEach((q, i) => { const del = UI.alt && i === UI.drawHot; ring(c, q[0], q[1], (del ? 6 : i === 0 ? big + 2 : big) * px, del ? '#D93A2B' : '#13263A', false); });
  }
  if (h && !UI.touch && (UI.tool === 'lift' || UI.tool === 'trail' || UI.tool === 'lodge')) ring(c, h.x, h.y, (h.node || h.trail || h.pad ? 9 : 5) * px, h.node || h.trail || h.pad ? '#F2C14E' : '#1F6FD1', false);
}
// The selected trail's or lift's handles, and the shape it will take while one is dragged.
function drawEdit(c, px) {
  const e = UI.edit;
  if (e && e.moved) {
    const o = e.obj;
    if (e.kind === 'trail') {
      c.globalAlpha = 0.28; c.strokeStyle = LEVELS[o.level].color; c.lineWidth = Math.max(o.w, 2.4 * px); c.stroke(o.path); c.globalAlpha = 1;
      const S = e.S, lv = e.an.level;
      c.lineWidth = Math.max(o.w, 3 * px);
      c.strokeStyle = '#FFFFFF'; c.lineWidth = Math.max(o.w + 4, 4.4 * px); c.beginPath(); c.moveTo(S.xs[0], S.ys[0]); for (let i = 1; i < S.n; i++) c.lineTo(S.xs[i], S.ys[i]); c.stroke();
      c.lineWidth = Math.max(o.w, 3 * px);
      for (let pass = 0; pass < 2; pass++) {
        c.strokeStyle = pass ? '#D93A2B' : LEVELS[lv].color; c.beginPath();
        for (let i = 1; i < S.n; i++) if ((!!e.an.bad[i] || !!e.msg) === !!pass) { c.moveTo(S.xs[i - 1], S.ys[i - 1]); c.lineTo(S.xs[i], S.ys[i]); }
        c.stroke();
      }
    } else if (e.kind === 'building') {
      const n = nearestNodeTo(e.x, e.y, LINK_R);
      if (n) { c.strokeStyle = '#E0A82E'; c.lineWidth = 2 * px; c.setLineDash([5 * px, 4 * px]); c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(n.x, n.y); c.stroke(); c.setLineDash([]); }
      c.globalAlpha = 0.75; drawBuildingAt(c, o.type, e.x, e.y); c.globalAlpha = 1;
    } else if (e.kind === 'patrol') {
      c.beginPath(); c.arc(e.x, e.y, patrolRadius(o), 0, 6.2832); c.strokeStyle = '#E0A82E'; c.lineWidth = 2.2 * px; c.setLineDash([6 * px, 5 * px]); c.stroke(); c.setLineDash([]);
      const s = Math.max(7, 6 * px); c.fillStyle = 'rgba(192,57,43,.7)'; c.fillRect(e.x - s, e.y - s, s * 2, s * 2);
    } else if (e.kind === 'lodge') {
      c.beginPath(); c.arc(e.x, e.y, PAD.lodge, 0, 6.2832); c.fillStyle = 'rgba(233,228,218,.75)'; c.fill();
      c.strokeStyle = e.msg ? '#D93A2B' : '#E0A82E'; c.lineWidth = 2.5 * px; c.stroke();
      if (!e.msg) for (const k of e.carried || []) {
        c.globalAlpha = 0.75; c.strokeStyle = LEVELS[k.lv].color; c.lineWidth = Math.max(k.t.w, 2.4 * px);
        c.beginPath(); c.moveTo(k.S.xs[0], k.S.ys[0]); for (let i = 1; i < k.S.n; i++) c.lineTo(k.S.xs[i], k.S.ys[i]); c.stroke(); c.globalAlpha = 1;
      }
      drawLodge(c, e.x, e.y, false);
    } else {
      c.globalAlpha = 0.28; c.strokeStyle = '#B23A2E'; c.lineWidth = Math.max(2.2, 1.5 * px);
      c.beginPath(); c.moveTo(o.a.x, o.a.y); c.lineTo(o.b.x, o.b.y); c.stroke(); c.globalAlpha = 1;
      const A = e.i === 0 ? e : o.a, B = e.i === 0 ? o.b : e;
      c.strokeStyle = e.msg ? '#D93A2B' : '#B23A2E'; c.lineWidth = 2.5 * px; c.setLineDash([7 * px, 6 * px]);
      c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.stroke(); c.setLineDash([]);
      if (!e.msg) for (const k of e.carried || []) {           // trails that come along with the station
        c.globalAlpha = 0.75; c.strokeStyle = LEVELS[k.lv].color; c.lineWidth = Math.max(k.t.w, 2.4 * px);
        c.beginPath(); c.moveTo(k.S.xs[0], k.S.ys[0]); for (let i = 1; i < k.S.n; i++) c.lineTo(k.S.xs[i], k.S.ys[i]); c.stroke(); c.globalAlpha = 1;
      }
      if (e.carry && !e.msg) { c.beginPath(); c.arc(e.x, e.y, e.own.pad, 0, 6.2832); c.strokeStyle = '#E0A82E'; c.lineWidth = 2 * px; c.stroke(); }
    }
    if (e.snap && (e.snap.node || e.snap.trail)) ring(c, e.x, e.y, 11 * px, '#F2C14E', false);
  }
  const hot = UI.hoverHandle;
  for (const h of handles()) {
    const isHot = hot && hot.i === h.i && hot.obj === h.obj, del = isHot && UI.alt && !h.end && (h.kind || (UI.sel && UI.sel.kind)) === 'trail';
    const inEdit = e && e.moved && e.obj === (h.obj || e.obj) && e.i === h.i;   // the handle being dragged follows the pointer
    ring(c, inEdit ? e.x : h.x, inEdit ? e.y : h.y, (h.end ? 7 : 5) * px * (isHot ? 1.3 : 1) * (UI.touch ? 1.6 : 1) * (UI.area ? 1.3 : 1) * (h.kind === 'feat' ? 0.55 : 1), del ? '#D93A2B' : h.kind === 'building' || h.kind === 'patrol' ? '#13263A' : h.end ? '#E0A82E' : '#13263A', false);
  }
}
function ring(c, x, y, r, col, fill) {
  c.beginPath(); c.arc(x, y, r, 0, 6.2832);
  if (fill) { c.fillStyle = col; c.fill(); } else { c.fillStyle = '#FFFFFF'; c.fill(); c.strokeStyle = col; c.lineWidth = r * 0.45; c.stroke(); }
}

// Small overview used by the mini-map and by save thumbnails.
function drawOverview(c, W, H, view) {
  const w = G.world, s = Math.max(W / w.W, H / w.H), ox = (W - w.W * s) / 2, oy = (H - w.H * s) / 2;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#B9C7D2'; c.fillRect(0, 0, W, H);
  c.setTransform(s, 0, 0, s, ox, oy);
  c.drawImage(shadeCv, 0, 0, w.W, w.H); c.drawImage(treeCv, 0, 0, w.W, w.H);
  c.lineCap = 'round';
  for (const t of G.trails) { c.strokeStyle = LEVELS[t.level].color; c.lineWidth = Math.max(t.w, 1.6 / s); c.stroke(t.path); }
  c.strokeStyle = '#B23A2E'; c.lineWidth = 1.2 / s;
  for (const l of G.lifts) { c.beginPath(); liftLine(c, l); c.stroke(); }
  c.fillStyle = '#8A5A3C';
  for (const L of G.lodges) c.fillRect(L.node.x - 3 / s, L.node.y - 2 / s, 6 / s, 4 / s);
  if (view) { c.strokeStyle = '#1F6FD1'; c.lineWidth = 2 / s; c.strokeRect(toWorldX(0), toWorldY(0), vw / cam.z, vh / cam.z); }
  return { s, ox, oy };
}
