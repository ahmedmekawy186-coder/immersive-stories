/* مشهد الفصل الذكي / Smart classroom + computer lab (procedural placeholders, no external 3D assets in v1).
   World: x right, -z toward the front wall (board at z=-4.5), y up, meters. Room 10 x 9.5 x 3.2. */
const Classroom = (function () {
  const THREE = AFRAME.THREE;
  const state = { fixtures: [], pointLights: [], screens: [], fans: [], board: null, calTargets: {}, people: {} };
  const POS = { teacher: [0.9, 0, 3.95], supervisor: [4.5, 0, -1.3], pc: [3.0, 0.9, -3.3], board: [0, 1.6, -4.4] };

  const MOB = false;   // full quality on every device (phones included); optimisation is done by merging static geometry + adaptive pixel ratio
  function E(parent, tag, attrs) {
    attrs = attrs || {};
    if (tag === 'a-sphere') { attrs['segments-width'] = attrs['segments-width'] || 14; attrs['segments-height'] = attrs['segments-height'] || 10; }
    if (tag === 'a-cylinder') attrs['segments-radial'] = attrs['segments-radial'] || 12;
    if (tag === 'a-cone') attrs['segments-radial'] = attrs['segments-radial'] || 8;
    const el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(k => el.setAttribute(k, attrs[k]));
    parent.appendChild(el); return el;
  }
  const P = a => a.join(' ');
  function box(parent, pos, size, color, extra) {
    const el = boxEl(parent, pos, size, color, extra);
    if (!extra && parent.id === 'classroom') el.setAttribute('data-merge', '1');
    return el;
  }
  function boxEl(parent, pos, size, color, extra) {
    return E(parent, 'a-box', Object.assign({ position: P(pos), width: size[0], height: size[1], depth: size[2],
      material: 'color:' + color + '; roughness:0.85; metalness:0.05' }, extra || {}));
  }
  function applyCanvas(el, canvas, srgb) {
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const set = () => { const m = el.getObject3D('mesh'); if (m) { m.material.map = tex; m.material.color.set(0xffffff); m.material.needsUpdate = true; } };
    if (el.getObject3D && el.getObject3D('mesh')) set(); else el.addEventListener('loaded', set);
    return tex;
  }
  function canvasOf(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
  function rtlText(ctx, text, x, y, font, color, align) {
    ctx.direction = 'rtl'; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle'; ctx.font = font; ctx.fillStyle = color; ctx.fillText(text, x, y);
  }
  function sign(parent, text, pos, rotY, w, h, bg, fg) {
    const c = canvasOf(512, Math.round(512 * h / w), (g, W, H) => {
      g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, W - 16, H - 16);
      const lines = text.split('\n'); let fs = Math.round(H / (lines.length + 1.4)); const fnt = z => '700 ' + z + 'px Cairo, Tahoma, sans-serif'; g.direction = 'rtl'; g.font = fnt(fs); const mw = Math.max.apply(null, lines.map(l => g.measureText(l).width)); if (mw > W - 56) fs = Math.floor(fs * (W - 56) / mw); lines.forEach((l, i) => rtlText(g, l, W / 2, H * (i + 1) / (lines.length + 1), fnt(fs), fg));
    });
    const el = E(parent, 'a-plane', { position: P(pos), rotation: '0 ' + rotY + ' 0', width: w, height: h, material: 'shader:flat; side:double' });
    applyCanvas(el, c); return el;
  }
  function wall(parent, pos, rotY, w, h, color) {
    return E(parent, 'a-plane', { position: P(pos), rotation: '0 ' + rotY + ' 0', width: w, height: h, material: 'color:' + color + '; roughness:1; side:double' });
  }

  /* ---------- people (simple articulated placeholders; facing -z by default) ---------- */
  function person(parent, o) {
    const root = E(parent, 'a-entity', { position: P(o.pos), rotation: '0 ' + (o.rotY || 0) + ' 0' });
    const skin = o.skin || '#c99a74', shirt = o.shirt || '#ffffff', pants = o.pants || '#2b2f3a';
    const hipY = o.seated ? 0.5 : 0.82;
    if (o.seated) {
      [-0.1, 0.1].forEach(x => { box(root, [x, hipY, -0.22], [0.15, 0.15, 0.45], pants);
        E(root, 'a-cylinder', { position: P([x, 0.27, -0.44]), radius: 0.065, height: 0.5, material: 'color:' + pants });
        box(root, [x, 0.03, -0.5], [0.12, 0.06, 0.26], '#1a1a1a'); });
    } else {
      [-0.1, 0.1].forEach(x => { E(root, 'a-cylinder', { position: P([x, hipY / 2, 0]), radius: 0.075, height: hipY, material: 'color:' + pants });
        box(root, [x, 0.03, -0.05], [0.12, 0.06, 0.26], '#1a1a1a'); });
    }
    box(root, [0, hipY + 0.29, 0], [0.42, 0.58, 0.25], shirt);
    if (o.tie) box(root, [0, hipY + 0.38, -0.13], [0.06, 0.34, 0.01], o.tie);
    if (o.jacket) { box(root, [-0.17, hipY + 0.29, -0.005], [0.1, 0.6, 0.27], o.jacket); box(root, [0.17, hipY + 0.29, -0.005], [0.1, 0.6, 0.27], o.jacket); }
    const head = E(root, 'a-entity', { position: P([0, hipY + 0.78, 0]) });
    E(head, 'a-sphere', { radius: 0.115, scale: '1 1.15 1', material: 'color:' + skin + '; roughness:0.8' });
    E(head, 'a-sphere', { radius: 0.12, position: '0 0.05 0.02', scale: '1.0 0.8 1.0', material: 'color:' + (o.hair || '#1c1612') });
    [-0.04, 0.04].forEach(x => E(head, 'a-sphere', { radius: 0.014, position: P([x, 0.02, -0.105]), material: 'color:#101010' }));
    const mouth = box(head, [0, -0.058, -0.108], [0.034, 0.008, 0.01], '#5a1f1f');
    const marker = E(head, 'a-cone', { position: '0 0.33 0', rotation: '180 0 0', 'radius-bottom': 0.055, 'radius-top': 0, height: 0.11, material: 'shader:flat; color:#ffd479', visible: 'false' });
    if (o.mustache) box(head, [0, -0.04, -0.108], [0.08, 0.018, 0.02], '#1c1612');
    if (o.glasses) { [-0.04, 0.04].forEach(x => E(head, 'a-torus', { radius: 0.025, 'radius-tubular': 0.003, position: P([x, 0.02, -0.112]), material: 'color:#222' })); }
    const arms = [-1, 1].map(s => {
      const piv = E(root, 'a-entity', { position: P([s * 0.26, hipY + 0.52, 0]) });
      E(piv, 'a-cylinder', { position: '0 -0.24 0', radius: 0.045, height: 0.5, material: 'color:' + (o.jacket || shirt) });
      E(piv, 'a-sphere', { position: '0 -0.5 0', radius: 0.05, material: 'color:' + skin });
      if (o.seated) piv.object3D.rotation.x = 1.1;
      return piv;
    });
    root.__parts = { arms, head, mouth, marker, seated: !!o.seated }; root.__phase = Math.random() * 6;
    root.setAttribute('person-anim', 'mood:' + (o.mood || 'idle'));
    return root;
  }

  /* ---------- textures ---------- */
  function floorTexture() {
    const c = canvasOf(256, 256, (g, W, H) => {
      g.fillStyle = '#c9c1af'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#bdb5a2' : '#d0c8b6'; g.fillRect(i * 128 + 2, j * 128 + 2, 124, 124); }
    });
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 9.5); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function desktopCanvas(on) {
    return canvasOf(256, 160, (g, W, H) => {
      if (!on) { g.fillStyle = '#050607'; g.fillRect(0, 0, W, H); return; }
      const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#1f5fa8'); gr.addColorStop(1, '#0d2f63'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,0.2)'; for (let i = 0; i < 4; i++) g.fillRect(14, 12 + i * 26, 22, 18);
      g.fillStyle = '#10182a'; g.fillRect(0, H - 14, W, 14);
    });
  }
  function windowCanvas() {
    return canvasOf(256, 180, (g, W, H) => {
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#8fc4ee'); gr.addColorStop(1, '#e8f3fb'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = '#c9b18d'; [[10, 110, 50, 70], [70, 90, 60, 90], [140, 120, 45, 60], [195, 100, 55, 80]].forEach(r => g.fillRect(r[0], r[1], r[2], r[3]));
      g.fillStyle = '#7a5a3a'; g.fillRect(118, 70, 5, 110); g.fillStyle = '#3f7d3a'; for (let a = 0; a < 6; a++) { g.beginPath(); g.ellipse(120 + Math.cos(a) * 18, 70 + Math.sin(a) * 6, 20, 4, a, 0, 6.3); g.fill(); }
    });
  }

  /* ---------- board ---------- */
  const Board = (function () {
    const W = 1280, H = 720; const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; let g = canvas.getContext('2d');
    const gMain = g; const cpc = document.createElement('canvas'); cpc.width = W; cpc.height = H; const gpc = cpc.getContext('2d');
    let tex = null, plane = null, texPC = null; let strokes = [];
    const font = (w, s) => w + ' ' + s + 'px Cairo, Tahoma, sans-serif';
    function slide(dim) {
      g.fillStyle = '#f7f9fc'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#1b3a6b'; g.fillRect(0, 0, W, 130);
      rtlText(g, 'مقدمة في تكنولوجيا التعليم', W - 60, 68, font(700, 64), '#fff', 'right');
      ['عناصر الوسائط المتعددة', 'النص والصورة والصوت والفيديو', 'متى نستخدم كل عنصر داخل الدرس؟'].forEach((t, i) => {
        g.fillStyle = '#e8a33d'; g.beginPath(); g.arc(W - 70, 250 + i * 120, 14, 0, 6.3); g.fill();
        rtlText(g, t, W - 110, 250 + i * 120, font(600, 52), '#1d2b44', 'right');
      });
      g.fillStyle = '#2e9d57'; g.beginPath(); g.arc(70, 66, 12, 0, 6.3); g.fill();
      if (dim) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, W, H); }
    }
    function desktop(sw, o) {
      o = o || {};
      const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#1f6fc2'); gr.addColorStop(1, '#0d2f63'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      [['الحاسب', 0], ['المستندات', 1], ['الإنترنت', 2], ['برنامج السبورة', 3]].forEach(a => { const x = W - 120, y = 60 + a[1] * 140; g.fillStyle = a[1] === 3 ? '#e8a33d' : 'rgba(255,255,255,0.85)'; g.fillRect(x, y, 70, 70); rtlText(g, a[0], x + 35, y + 100, font(600, 26), '#fff'); });
      g.fillStyle = '#10182a'; g.fillRect(0, H - 56, W, 56); g.fillStyle = '#2e6fd0'; g.fillRect(W - 70, H - 48, 60, 40);
      rtlText(g, o.clock || '7:40', 90, H - 28, font(600, 28), '#fff');
      if (sw) { g.fillStyle = '#f7f9fc'; g.fillRect(200, 80, W - 460, H - 220); g.fillStyle = '#1b3a6b'; g.fillRect(200, 80, W - 460, 60); rtlText(g, 'برنامج السبورة التفاعلية', W - 280, 112, font(700, 34), '#fff', 'right'); }
    }
    function drawInk() { strokes.forEach(st => { g.strokeStyle = st.col || '#111'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); st.pts.forEach((p, i) => i ? g.lineTo(p[0] + st.off[0], p[1] + st.off[1]) : g.moveTo(p[0] + st.off[0], p[1] + st.off[1])); g.stroke(); }); }
    function draw(mode, o, target) {
      o = o || {}; const prev = g; if (target === 'pc') g = gpc;
      if (mode === 'off') { g.fillStyle = '#040506'; g.fillRect(0, 0, W, H); }
      else if (mode === 'blue') { g.fillStyle = '#0a3fd0'; g.fillRect(0, 0, W, H); rtlText(g, 'HDMI 1', W - 60, 60, font(700, 40), '#fff', 'right'); rtlText(g, 'لا توجد إشارة', W / 2, H / 2, font(700, 70), '#fff'); }
      else if (mode === 'desktop') desktop(false, o);
      else if (mode === 'software') desktop(true, o);
      else if (mode === 'clipped') { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.save(); g.translate(-110, -70); g.scale(1.22, 1.22); desktop(false, o); g.restore(); }
      else if (mode === 'stretched') { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.save(); g.translate(0, 0); g.scale(0.78, 1); desktop(false, o); g.restore(); }
      else if (mode === 'whiteboard') { g.fillStyle = '#fbfbf6'; g.fillRect(0, 0, W, H); g.fillStyle = '#1b3a6b'; g.fillRect(0, 0, W, 90); rtlText(g, 'الدورة الدموية', W - 50, 46, font(700, 52), '#fff', 'right'); }
      else if (mode === 'zoomed') { g.fillStyle = '#fbfbf6'; g.fillRect(0, 0, W, H); g.save(); g.scale(1.5, 1.5); g.fillStyle = '#1b3a6b'; g.fillRect(0, 0, W, 70); rtlText(g, 'الدورة الدموية', W / 1.5 - 40, 36, font(700, 40), '#fff', 'right'); g.restore(); }
      else if (mode === 'lesson') slide(false);
      else if (mode === 'frozen') {
        slide(true);
        g.fillStyle = 'rgba(160,20,20,0.92)'; g.fillRect(W / 2 - 330, H / 2 + 20, 660, 100);
        rtlText(g, 'السبورة لا تستجيب للمس', W / 2, H / 2 + 70, font(700, 48), '#fff');
        g.fillStyle = '#ff4d4d'; g.beginPath(); g.moveTo(W / 2, 70); g.lineTo(W / 2 + 80, 210); g.lineTo(W / 2 - 80, 210); g.closePath(); g.fill();
        g.fillStyle = '#fff'; g.fillRect(W / 2 - 6, 105, 12, 60); g.beginPath(); g.arc(W / 2, 185, 8, 0, 6.3); g.fill();
      } else if (mode === 'settings') {
        g.fillStyle = '#0c1f3d'; g.fillRect(0, 0, W, H);
        g.fillStyle = '#13335f'; g.fillRect(0, 0, W, 120);
        rtlText(g, 'إعدادات السبورة  ›  معايرة اللمس', W - 50, 62, font(700, 56), '#fff', 'right');
        rtlText(g, 'المس نقاط المعايرة الأربع بالترتيب الصحيح', W / 2, H / 2 - 20, font(600, 52), '#cfe4ff');
        rtlText(g, 'إذا أخطأت في الترتيب تُعاد المعايرة من البداية', W / 2, H / 2 + 60, font(400, 38), '#8fb2dd');
        const ok = o.done || 0; for (let i = 0; i < 4; i++) { g.fillStyle = i < ok ? '#35d07f' : '#274b7c'; g.beginPath(); g.arc(W / 2 + 90 - i * 60, H - 120, 18, 0, 6.3); g.fill(); }
        if (o.hint) rtlText(g, o.hint, W / 2, H - 50, font(600, 36), '#ffd479');
      } else if (mode === 'calibrated') {
        g.fillStyle = '#0c3b26'; g.fillRect(0, 0, W, H);
        rtlText(g, 'تمت المعايرة بنجاح', W / 2, H / 2, font(700, 78), '#7bffb2');
      }
      if (target !== 'pc' && ['whiteboard', 'zoomed', 'desktop', 'software'].includes(mode)) drawInk();
      g = prev; if (tex) tex.needsUpdate = true; if (texPC) texPC.needsUpdate = true;
    }
    function stroke(pts, off, col) { const st = { pts: pts, off: off || [0, 0], col: col }; strokes.push(st); const pg = g; g.strokeStyle = col || '#111'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0] + st.off[0], p[1] + st.off[1]) : g.moveTo(p[0] + st.off[0], p[1] + st.off[1])); g.stroke(); if (tex) tex.needsUpdate = true; }
    function clearInk() { strokes = []; }
    function attach(el) { plane = el; tex = applyCanvas(el, canvas); draw('off'); draw('off', null, 'pc'); }
    function attachPC(el) { texPC = applyCanvas(el, cpc); }
    return { draw, attach, attachPC, stroke, clearInk, getTex: () => tex, getTexPC: () => texPC, W, H };
  })();

  /* ---------- build ---------- */
  function build(scene) {
    const root = E(scene, 'a-entity', { id: 'classroom' });
    // shell
    const fl = E(root, 'a-plane', { rotation: '-90 0 0', position: '0 0 0.25', width: 10, height: 9.5, material: 'roughness:0.6; side:double' });
    fl.addEventListener('loaded', () => { const m = fl.getObject3D('mesh'); m.material.map = floorTexture(); m.material.needsUpdate = true; });
    E(root, 'a-plane', { rotation: '90 0 0', position: '0 3.2 0.25', width: 10, height: 9.5, material: 'color:#f4f1ea; side:double' });
    const walls = [[[0, 1.6, -4.5], 0, 10], [[0, 1.6, 5], 180, 10], [[-5, 1.6, 0.25], 90, 9.5], [[5, 1.6, 0.25], -90, 9.5]];
    walls.forEach(w => {
      wall(root, w[0], w[1], w[2], 3.2, '#f1ede2');
      const d = [w[0][0], 0.55, w[0][2]]; const off = 0.012;
      if (w[1] === 0) d[2] += off; else if (w[1] === 180) d[2] -= off; else if (w[1] === 90) d[0] += off; else d[0] -= off;
      wall(root, d, w[1], w[2], 1.1, '#5f93ab');
    });

    // windows on the right wall (x=5)
    const winCanvas = windowCanvas();
    [-2.6, 0.6, 3.6].forEach(z => {
      const w = E(root, 'a-plane', { position: P([4.97, 1.9, z]), rotation: '0 -90 0', width: 1.8, height: 1.3, material: 'shader:flat; side:double' });
      applyCanvas(w, winCanvas);
      if (MOB) return;
      box(root, [4.95, 1.9, z], [0.05, 1.4, 0.06], '#9aa0a6'); box(root, [4.95, 1.9, z - 0.9], [0.05, 1.4, 0.06], '#9aa0a6'); box(root, [4.95, 1.9, z + 0.9], [0.05, 1.4, 0.06], '#9aa0a6');
      box(root, [4.95, 1.25, z], [0.05, 0.06, 1.86], '#9aa0a6'); box(root, [4.95, 2.55, z], [0.05, 0.06, 1.86], '#9aa0a6');
    });
    // door (back wall right)
    box(root, [3.8, 1.05, 4.96], [1.05, 2.1, 0.06], '#7b4b2a'); box(root, [3.35, 1.0, 4.92], [0.05, 0.05, 0.08], '#d9d9d9');
    sign(root, 'معمل الحاسب الآلي', [3.8, 2.55, 4.96], 180, 1.6, 0.4, '#1b3a6b', '#ffffff');
    // front wall dressing
    sign(root, 'الفصل الذكي', [0, 2.95, -4.46], 0, 1.8, 0.3, '#1b3a6b', '#ffd479');
    // left wall: fuse box, AC, notice
    box(root, [-4.93, 1.6, -3.2], [0.12, 0.6, 0.45], '#8e9399');
    box(root, [-4.86, 1.7, -3.2], [0.03, 0.08, 0.12], '#c0392b');
    sign(root, 'لوحة الكهرباء\nخطر', [-4.86, 2.05, -3.2], 90, 0.4, 0.25, '#c0392b', '#ffffff');
    box(root, [-4.75, 2.7, 0.5], [0.4, 0.35, 1.2], '#e9eaec');
    sign(root, 'تعليمات استخدام المعمل\nحافظ على الأجهزة', [-4.97, 1.8, 2.6], 90, 1.1, 0.8, '#fff6dc', '#6b4b00');
    // ceiling lights + point lights
    [-3.0, 0, 3.0].forEach(x => [-2.5, 0.5, 3.5].forEach(z => {
      state.fixtures.push(box(root, [x, 3.15, z], [0.3, 0.06, 1.3], '#ffffff', { material: 'color:#ffffff; emissive:#fffbe8; emissiveIntensity:1.2' }));
    }));
    (MOB ? [] : [[-2.5, -2.0], [2.5, -2.0], [-2.5, 2.2], [2.5, 2.2]]).forEach(p => {
      state.pointLights.push(E(root, 'a-entity', { position: P([p[0], 2.9, p[1]]), light: 'type:point; intensity:0.75; distance:10; decay:1.2; color:#fff6e0' }));
    });
    // ceiling fans (removed in v6 to match the reference)
    [].forEach(p => {
      const f = E(root, 'a-entity', { position: P([p[0], 3.0, p[1]]), animation: MOB ? 'enabled:false' : 'property:rotation; to:0 360 0; dur:1800; loop:true; easing:linear' });
      E(f, 'a-cylinder', { radius: 0.05, height: 0.2, material: 'color:#444' });
      [0, 120, 240].forEach(a => { const b = E(f, 'a-entity', { rotation: '0 ' + a + ' 0' }); box(b, [0.5, -0.1, 0], [0.9, 0.02, 0.16], '#5b3d26'); });
      state.fans.push(f);
    });

    // lab stations
    const rows = [0.2, 1.8, 3.4];
    const screenOn = desktopCanvas(true), screenOff = desktopCanvas(false);
    state.screenTex = { on: new THREE.CanvasTexture(screenOn), off: new THREE.CanvasTexture(screenOff) };
    state.screenTex.on.colorSpace = state.screenTex.off.colorSpace = THREE.SRGBColorSpace;
    [-1, 1].forEach(side => rows.forEach((z, r) => {
      const cx = side * 2.8;
      box(root, [cx, 0.74, z], [2.9, 0.05, 0.75], '#b78a55');                 // desk top
      [-1.35, 1.35].forEach(dx => box(root, [cx + dx, 0.37, z], [0.05, 0.74, 0.7], '#8a8f95'));
      box(root, [cx, 0.5, z - 0.3], [2.8, 0.5, 0.02], '#9c7448');             // modesty panel
      [-0.7, 0.7].forEach(dx => {
        const sx = cx + dx;
        box(root, [sx, 0.77, z - 0.05], [0.1, 0.03, 0.18], '#222'); box(root, [sx, 0.88, z - 0.06], [0.04, 0.2, 0.04], '#222');
        box(root, [sx, 1.08, z - 0.08], [0.55, 0.36, 0.04], '#1a1a1a');
        const scr = E(root, 'a-plane', { position: P([sx, 1.08, z - 0.055]), width: 0.5, height: 0.31, material: 'shader:flat' });
        scr.addEventListener('loaded', () => { const m = scr.getObject3D('mesh'); m.material.map = state.screenTex.on; m.material.color.set(0xffffff); m.material.needsUpdate = true; });
        state.screens.push(scr);
        if (MOB) return;
        box(root, [sx, 0.775, z + 0.2], [0.42, 0.02, 0.14], '#2a2a2a'); box(root, [sx + 0.3, 0.775, z + 0.2], [0.06, 0.02, 0.1], '#2a2a2a');
        box(root, [sx - dx * 0.35 + (dx > 0 ? 0.55 : -0.55) * 0, 0.4, z - 0.2], [0.2, 0.4, 0.4], '#2d2d30');  // tower under desk
        // chair
        box(root, [sx, 0.45, z + 0.78], [0.42, 0.05, 0.42], '#2c3e50'); box(root, [sx, 0.7, z + 0.98], [0.42, 0.45, 0.05], '#2c3e50');
        box(root, [sx, 0.22, z + 0.78], [0.05, 0.4, 0.05], '#555');
      });
    }));
    [[-3.2, 0.2], [2.3, 1.8], [3.6, 0.2], [-2.0, 1.8]].forEach(p => { box(root, [p[0], 0.82, p[1] + 0.15], [0.2, 0.1, 0.12], '#f2f2f2'); box(root, [p[0], 0.82, p[1] + 0.2], [0.16, 0.07, 0.03], '#151515'); });
    state.students = [];
    // seated students (placeholders)
    const sCols = ['#ffffff', '#c9d6e8', '#e8d6c9', '#d9e8c9'];
    [[-3.5, 1.8], [-2.1, 0.2], [2.1, 1.8], [3.5, 0.2], [-3.5, 0.2]].forEach((p, i) => {
      state.students.push(person(root, { pos: [p[0], 0, p[1] + 0.72], rotY: 0, seated: true, shirt: sCols[i % 4], pants: '#2f3b52', hair: i % 2 ? '#2a1f18' : '#111', skin: i % 2 ? '#b98a64' : '#d1a47d', mood: 'type' }));
    });
    // teacher desk + PC (interactive)
    box(root, [3.0, 0.38, -3.3], [1.7, 0.76, 0.75], '#a9784a');
    box(root, [3.0, 0.8, -3.3], [0.5, 0.03, 0.2], '#222'); box(root, [3.0, 0.9, -3.32], [0.04, 0.2, 0.04], '#222'); box(root, [3.0, 1.12, -3.32], [0.62, 0.4, 0.04], '#1a1a1a');
    const tscr = E(root, 'a-plane', { position: '3.0 1.12 -3.295', width: 0.56, height: 0.34, material: 'shader:flat' });
    tscr.setAttribute('height', 0.315);   // 16:9 like the board
    /* mirrored display: the PC monitor shows the very same canvas as the board (set after Board.attach below) */
    box(root, [3.0, 0.775, -3.1], [0.42, 0.02, 0.14], '#2a2a2a'); box(root, [4.12, 0.24, -3.45], [0.22, 0.48, 0.45], '#2d2d30'); box(root, [4.02, 0.38, -3.225], [0.012, 0.012, 0.01], '#3ddc84');
    // signal cable from PC to board
    /* cables (tubes) are added after the board exists, see below */

    // interactive board
    box(root, [0, 1.6, -4.43], [2.62, 1.55, 0.08], '#22272e');
    const bd = E(root, 'a-plane', { id: 'board-screen', position: '0 1.6 -4.385', width: 2.4, height: 1.35, material: 'shader:flat' });
    Board.attach(bd); state.board = Board;
    Board.attachPC(tscr);
    // ---- wiring: a real setup (PC to display, mains, network, keyboard and mouse) ----
    { const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
      const cable = (pts, col, r, rough) => { const c = new THREE.CatmullRomCurve3(pts.map(V3), false, 'catmullrom', 0.25); const g = new THREE.TubeGeometry(c, Math.max(24, pts.length * 14), r || 0.006, 6, false); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: rough === undefined ? 0.55 : rough })); const e = E(root, 'a-entity', {}); e.object3D.add(m); return m; };
      const plug = (p, sz, col) => box(root, p, sz, col || '#1b1b1b');
      const TW = [4.02, 0.3, -3.45];                  // tower back/left port area
      // display cable: monitor back -> down the back of the desk -> floor -> tower
      cable([[3.0, 1.0, -3.345], [3.0, 0.86, -3.42], [3.0, 0.78, -3.66], [3.02, 0.5, -3.69], [3.1, 0.03, -3.7], [3.6, 0.02, -3.62], [3.95, 0.05, -3.5], TW], '#111', 0.006);
      // PC -> board (HDMI + USB touch), runs along the wall base then up behind the board
      cable([TW, [3.9, 0.025, -3.9], [3.3, 0.02, -4.25], [2.0, 0.02, -4.33], [0.95, 0.02, -4.35], [0.92, 0.3, -4.38], [0.9, 0.7, -4.385], [0.9, 0.9, -4.38]], '#1a1a1a', 0.0065);
      cable([TW, [3.9, 0.03, -3.95], [3.3, 0.028, -4.28], [2.0, 0.028, -4.36], [1.0, 0.028, -4.37], [0.98, 0.3, -4.39], [0.96, 0.7, -4.39], [0.96, 0.9, -4.38]], '#2b2f36', 0.004);
      plug([0.9, 0.925, -4.37], [0.05, 0.03, 0.02], '#333'); plug([0.96, 0.925, -4.37], [0.03, 0.02, 0.015], '#444');
      // mains: board power to a wall socket, PC power to a socket
      box(root, [-0.9, 0.34, -4.41], [0.08, 0.08, 0.012], '#e9e9e4'); box(root, [4.2, 0.34, -4.41], [0.08, 0.08, 0.012], '#e9e9e4'); box(root, [3.9, 0.34, -4.41], [0.08, 0.06, 0.012], '#e9e9e4');
      cable([[-0.5, 0.92, -4.375], [-0.55, 0.7, -4.39], [-0.8, 0.4, -4.4], [-0.9, 0.34, -4.39]], '#161616', 0.008);
      plug([-0.9, 0.34, -4.395], [0.05, 0.05, 0.03], '#222');
      cable([[4.12, 0.02, -3.68], [4.15, 0.02, -3.95], [4.2, 0.1, -4.3], [4.2, 0.34, -4.39]], '#161616', 0.008);
      plug([4.2, 0.34, -4.395], [0.05, 0.05, 0.03], '#222');
      // network: blue cable from the tower to a wall socket
      cable([[4.1, 0.1, -3.67], [4.0, 0.02, -4.0], [3.95, 0.04, -4.3], [3.9, 0.34, -4.39]], '#2a74d8', 0.0045);
      plug([3.9, 0.34, -4.395], [0.03, 0.025, 0.02], '#2a74d8');
      // monitor power
      cable([[3.0, 0.98, -3.35], [3.12, 0.84, -3.5], [3.3, 0.77, -3.67], [3.7, 0.03, -3.72], [4.0, 0.02, -3.6], [4.12, 0.1, -3.62]], '#161616', 0.0055);
      // keyboard + mouse cables to the tower (along the desk, behind it)
      box(root, [3.38, 0.775, -3.1], [0.06, 0.02, 0.1], '#2a2a2a');
      cable([[3.0, 0.775, -3.17], [3.0, 0.775, -3.4], [3.1, 0.775, -3.7], [3.3, 0.03, -3.75], [3.9, 0.025, -3.6], [4.05, 0.3, -3.5]], '#222', 0.0035);
      cable([[3.38, 0.775, -3.15], [3.4, 0.775, -3.4], [3.4, 0.775, -3.7], [3.5, 0.03, -3.77], [3.95, 0.025, -3.62], [4.05, 0.33, -3.5]], '#222', 0.003);
    }
    box(root, [0, 0.82, -4.4], [1.2, 0.06, 0.12], '#22272e');   // marker tray
    // calibration targets (hidden until needed)
    const spots = { tl: [-1.0, 2.1], tr: [1.0, 2.1], br: [1.0, 1.1], bl: [-1.0, 1.1] };
    Object.keys(spots).forEach(k => {
      const g = E(root, 'a-entity', { id: 'cal-' + k, position: P([spots[k][0], spots[k][1], -4.37]), visible: 'false' });
      E(g, 'a-ring', { 'radius-inner': 0.12, 'radius-outer': 0.15, material: 'shader:flat; color:#7fe9ff; side:double' });
      box(g, [0, 0, 0], [0.38, 0.018, 0.005], '#7fe9ff'); box(g, [0, 0, 0], [0.018, 0.38, 0.005], '#7fe9ff');
      sign(g, String(['tl','tr','br','bl'].indexOf(k)+1), [0,-.28,.005],0,.18,.18,'#0c1f3d','#ffffff');
      const hit = E(g, 'a-circle', { radius: 0.26, position: '0 0 0.02', 'data-target': 'cal-' + k, 'data-label': 'نقطة معايرة', material: 'opacity:0; transparent:true; depthWrite:false' });
      state.calTargets[k] = { group: g, hit: hit, spot: spots[k] };
    });
    const bhit = E(root, 'a-plane', { class: 'interactable', 'data-target': 'board', 'data-label': 'السبورة التفاعلية', position: '0 1.6 -4.36', width: 2.4, height: 1.35, material: 'opacity:0; transparent:true; depthWrite:false' });

    // people
    state.people.teacher = person(root, { pos: POS.teacher, rotY: 150, shirt: '#cfd9e6', pants: '#33363d', tie: '#7a1f1f', mustache: true, skin: '#c99a74', mood: 'talk' });
    state.people.supervisor = person(root, { pos: POS.supervisor, rotY: 110, seated: true, shirt: '#ffffff', jacket: '#4a4f57', pants: '#3c4048', tie: '#1d3557', glasses: true, hair: '#6e6e6e', skin: '#c19470', mood: 'idle' });
    { const ch = E(root, 'a-entity', { position: P(POS.supervisor), rotation: '0 110 0' });
      box(ch, [0, 0.45, 0.08], [0.45, 0.05, 0.45], '#7b3b2a'); box(ch, [0, 0.72, 0.3], [0.45, 0.5, 0.05], '#7b3b2a'); box(ch, [0, 0.22, 0.08], [0.05, 0.4, 0.05], '#555');
      // small desk for the supervisor, same family as the lab stations (top 0.74, 0.05 thick, grey legs, wooden panel)
      box(ch, [0, 0.74, -0.65], [1.05, 0.05, 0.62], '#b78a55');
      [-0.5, 0.5].forEach(dx => box(ch, [dx, 0.37, -0.65], [0.05, 0.74, 0.58], '#8a8f95'));
      box(ch, [0, 0.5, -0.94], [1.0, 0.5, 0.02], '#9c7448'); }

    // teacher's chair at the seat spot used by scene 3 (there was none, so he sat on empty floor)
    { const tc = E(root, 'a-entity', { position: '0 0 3.45', rotation: '0 180 0' });
      box(tc, [0, 0.45, 0.08], [0.46, 0.06, 0.46], '#2c3e50');
      box(tc, [0, 0.74, 0.3], [0.46, 0.52, 0.05], '#2c3e50');
      box(tc, [0, 0.22, 0.08], [0.05, 0.44, 0.05], '#555');
      box(tc, [0, 0.045, 0.08], [0.44, 0.03, 0.44], '#4a4a4d'); }

    // ======== Story 1 props (lab readiness) ========
    { const S1 = state.s1 = { clock: null };
      const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
      const tube = (pts, col, r, extra) => { const c = new THREE.CatmullRomCurve3(pts.map(V3), false, 'catmullrom', 0.25); const g = new THREE.TubeGeometry(c, Math.max(20, pts.length * 12), r, 6, false); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.7 }, extra || {}))); root.object3D.add(m); return m; };
      const hit = (id, label, pos, size) => E(root, 'a-box', { class: 'interactable', 'data-target': id, 'data-label': label, position: P(pos), width: size[0], height: size[1], depth: size[2], material: 'opacity:0; transparent:true; depthWrite:false' });
      S1.hit = hit; S1.tube = tube;
      // hide the class and the second adult until scene 10
      state.students.forEach(s => s.setAttribute('visible', false));
      state.people.supervisor.setAttribute('visible', false);
      // power strip, wall-mounted at ~0.9 m beside the teacher desk
      box(root, [3.55, 0.9, -4.44], [0.5, 0.075, 0.05], '#e6e6e1');
      [-0.17, -0.05, 0.07, 0.17].forEach(dx => box(root, [3.55 + dx, 0.9, -4.412], [0.06, 0.04, 0.005], '#2a2a2a'));
      S1.sw = boxEl(root, [3.76, 0.9, -4.41], [0.05, 0.04, 0.02], '#d00', { material: 'color:#c80000; emissive:#ff1a1a; emissiveIntensity:1.4' });
      S1.led = E(root, 'a-entity', { position: '3.76 0.93 -4.35', light: 'type:point; color:#ff3030; intensity:0.5; distance:0.6' });
      S1.swHit = hit('strip-switch', 'مفتاح المشترك', [3.55, 0.9, -4.36], [0.7, 0.2, 0.12]);
      // wall socket for the projector cable
      box(root, [3.2, 0.34, -4.41], [0.08, 0.08, 0.012], '#e9e9e4');
      // projector power cable: strip -> wall socket, worn jacket near the strip
      S1.cable = tube([[3.4, 0.86, -4.42], [3.37, 0.72, -4.36], [3.25, 0.56, -4.31], [3.2, 0.42, -4.36], [3.2, 0.35, -4.39]], '#202020', 0.0085);
      box(root, [3.2, 0.34, -4.395], [0.05, 0.05, 0.03], '#222');
      S1.worn = E(root, 'a-entity', { position: '3.37 0.72 -4.36' });
      { const g = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.075, 10), new THREE.MeshStandardMaterial({ color: 0xcdb892, roughness: 0.9 })); g.rotation.z = 0.2; g.rotation.x = 0.4; S1.worn.object3D.add(g);
        const cu = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.05, 6), new THREE.MeshStandardMaterial({ color: 0xb87333, metalness: 0.7, roughness: 0.4 })); cu.position.set(0.006, 0.0, 0.004); cu.rotation.z = 0.5; S1.worn.object3D.add(cu); }
      S1.wornHit = hit('proj-cable', 'كابل طاقة جهاز العرض', [3.3, 0.65, -4.33], [0.3, 0.45, 0.12]);
      S1.glow = {};
      const glow = (id, pos, r) => { const g = E(root, 'a-entity', { position: P(pos), visible: 'false' });
        E(g, 'a-ring', { 'radius-inner': r, 'radius-outer': r + 0.045, material: 'shader:flat; color:#ffd479; side:double; transparent:true; opacity:1', animation: 'property:scale; from:1 1 1; to:1.18 1.18 1.18; dir:alternate; dur:650; loop:true; easing:easeInOutSine' });
        E(g, 'a-circle', { radius: r, position: '0 0 -0.005', material: 'shader:flat; color:#ffd479; side:double; transparent:true; opacity:0.2; depthTest:false', animation: 'property:material.opacity; from:0.08; to:0.3; dir:alternate; dur:650; loop:true' });
        S1.glow[id] = g; return g; };
      glow('strip', [3.55, 0.9, -4.38], 0.3); glow('proj', [3.3, 0.6, -4.3], 0.3); glow('sig', [4.12, 0.3, -3.18], 0.2); glow('usb', [0.93, 0.9, -4.34], 0.18);
      // projector on the ceiling
      box(root, [0, 3.0, 0.8], [0.38, 0.12, 0.3], '#dcdcd8'); box(root, [0, 3.1, 0.8], [0.05, 0.12, 0.05], '#888'); E(root, 'a-cylinder', { position: '0 2.99 0.62', rotation: '90 0 0', radius: 0.05, height: 0.05, material: 'color:#111' });
      S1.projLight = E(root, 'a-sphere', { position: '0.13 3.0 0.8', radius: 0.012, material: 'shader:flat; color:#222' });
      // signal cable: HDMI plug hanging loose beside the PC, port on the tower front
      box(root, [4.12, 0.3, -3.225], [0.07, 0.025, 0.012], '#0a0a0a');
      S1.sigPlug = boxEl(root, [4.08, 0.2, -3.06], [0.055, 0.02, 0.07], '#cfcfcf', { material: 'color:#cfcfcf; metalness:0.5; roughness:0.4' });
      S1.sigCable = tube([[4.08, 0.2, -3.0], [4.0, 0.08, -2.95], [3.9, 0.02, -3.2], [3.88, 0.02, -3.6], [4.05, 0.06, -3.7]], '#1a1a1a', 0.005);
      S1.sigHit = hit('sig-plug', 'كابل الإشارة', [4.08, 0.2, -3.06], [0.18, 0.14, 0.2]);
      S1.sigHome = [4.12, 0.3, -3.255];
      // USB touch cable (checked, good): label near the board
      S1.usbHit = hit('usb-cable', 'كابل تفاعل السبورة', [0.93, 0.5, -4.34], [0.2, 0.8, 0.1]);
      // spare-cable cabinet (second shelf lit)
      box(root, [2.0, 0.75, -4.26], [0.9, 1.5, 0.4], '#8d939a');
      [0.35, 0.8, 1.2].forEach(y => box(root, [2.0, y, -4.1], [0.82, 0.02, 0.01], '#6f757c'));
      S1.cabDoor = E(root, 'a-entity', { position: '1.56 0.75 -4.05' });
      boxEl(S1.cabDoor, [0.44, 0, 0], [0.88, 1.46, 0.025], '#a7adb4'); boxEl(S1.cabDoor, [0.8, 0, 0.02], [0.03, 0.14, 0.02], '#444');
      S1.cabHit = hit('cabinet', 'خزانة الأدوات', [2.0, 0.75, -4.0], [0.9, 1.5, 0.1]);
      S1.spare = E(root, 'a-torus', { position: '2.0 0.83 -4.2', rotation: '90 0 0', radius: 0.1, 'radius-tubular': 0.01, material: 'color:#202020; roughness:0.7', visible: 'false' });
      S1.spareHit = hit('spare-cable', 'كابل طاقة سليم', [2.0, 0.85, -4.1], [0.3, 0.2, 0.2]);
      glow('shelf', [2.0, 0.85, -4.04], 0.28);
      // remote control on the desk
      S1.remote = box(root, [2.55, 0.78, -3.15], [0.05, 0.015, 0.16], '#222', {}); S1.remoteHit = hit('remote', 'جهاز التحكم', [2.55, 0.8, -3.15], [0.2, 0.12, 0.28]);
      // wall clock (right of the board) and safety board (left)
      S1.clockCanvas = canvasOf(256, 256, () => {});
      S1.clockTex = new THREE.CanvasTexture(S1.clockCanvas); S1.clockTex.colorSpace = THREE.SRGBColorSpace;
      S1.setClock = (hh, mm) => { const c = S1.clockCanvas, g = c.getContext('2d'); g.clearRect(0, 0, 256, 256); g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.lineWidth = 10; g.strokeStyle = '#222'; g.stroke();
        g.fillStyle = '#111'; g.font = 'bold 22px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 1; i <= 12; i++) g.fillText(String(i), 128 + Math.sin(i * Math.PI / 6) * 92, 128 - Math.cos(i * Math.PI / 6) * 92);
        const hand = (a, l, w) => { g.lineWidth = w; g.strokeStyle = '#111'; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * l, 128 - Math.cos(a) * l); g.stroke(); };
        hand(((hh % 12) + mm / 60) * Math.PI / 6, 58, 9); hand(mm * Math.PI / 30, 88, 6); S1.clockTex.needsUpdate = true; S1.digital && S1.digital.set(hh, mm); };
      S1.setClock(7, 15);
      const cl = E(root, 'a-circle', { position: '-2.2 2.55 -4.455', radius: 0.26, material: 'shader:flat; side:double' });
      cl.addEventListener('loaded', () => { const m = cl.getObject3D('mesh'); m.material.map = S1.clockTex; m.material.color.set(0xffffff); m.material.needsUpdate = true; });
      S1.safety = sign(root, 'إرشادات السلامة\n١ أغلق المصدر أولاً\n٢ الكابل التالف يُستبدل\n٣ لا تلمس بيدين مبتلتين', [-2.9, 1.7, -4.455], 0, 0.75, 0.95, '#fff6dc', '#8a1f1f');
      S1.safetyGlow = E(root, 'a-plane', { position: '-2.9 1.7 -4.46', width: 0.9, height: 1.1, material: 'shader:flat; color:#ffd479; transparent:true; opacity:0.0' });
      // back desk for Hassan's report
      box(root, [0, 0.38, 4.38], [1.4, 0.76, 0.7], '#a9784a'); box(root, [0, 0.78, 4.38], [0.36, 0.02, 0.25], '#2a2a2a'); box(root, [0, 0.9, 4.5], [0.34, 0.22, 0.01], '#1a1a1a');
      { const hc = E(root, 'a-entity', { position: '0 0 3.53', rotation: '0 180 0' });
        box(hc, [0, 0.45, 0.08], [0.45, 0.05, 0.45], '#2a3550'); box(hc, [0, 0.72, 0.3], [0.45, 0.5, 0.05], '#2a3550'); box(hc, [0, 0.22, 0.08], [0.05, 0.4, 0.05], '#222'); }
      E(root, 'a-entity', { position: '3.2 2.7 -2.6', light: 'type:point; color:#fff4dd; intensity:0.9; distance:7' });
      // tutorial corner trigger mark on the floor in front of the teacher desk
      S1.mark = E(root, 'a-ring', { position: '3.5 0.015 -1.5', rotation: '-90 0 0', 'radius-inner': 0.32, 'radius-outer': 0.4, material: 'shader:flat; color:#ffd479; side:double; transparent:true; opacity:0.95', animation: 'property:scale; from:1 1 1; to:1.15 1.15 1.0; dir:alternate; dur:800; loop:true' });
      S1.markHit = hit('mark', 'علامة الوقوف', [3.5, 0.08, -1.5], [0.9, 0.16, 0.9]);
    }
    // hit boxes
    const hitStyle = 'opacity:0; transparent:true; depthWrite:false';
    E(root, 'a-box', { class: 'interactable', 'data-target': 'pc', 'data-label': 'حاسب المعلم', position: '3.0 0.95 -3.3', width: 0.9, height: 0.8, depth: 0.5, material: hitStyle });
    // hit planes for calibration targets must be raycastable even when hidden-> toggled via class
    Object.keys(state.calTargets).forEach(k => state.calTargets[k].hit.classList.remove('interactable'));
  }


  /* Merge all static boxes into one mesh per material: ~250 draw calls -> ~15, identical look. */
  function mergeStatic(done) {
    const root = document.getElementById('classroom'), sc = document.querySelector('a-scene'); let tries = 0;
    const iv = setInterval(() => {
      const els = [...root.querySelectorAll('[data-merge]')];
      if (!els.every(e => e.getObject3D('mesh')) && ++tries < 40) return;
      clearInterval(iv);
      try {
        const before = sc.renderer.info.render.calls; sc.object3D.updateMatrixWorld(true);
        const groups = {};
        els.forEach(e => { const m = e.getObject3D('mesh'); if (!m) return; const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld);
          const k = m.material.color.getHexString() + '|' + m.material.roughness + '|' + m.material.metalness + '|' + (m.material.map ? m.material.map.uuid : ''); (groups[k] = groups[k] || { mat: m.material, geos: [] }).geos.push(g); });
        Object.keys(groups).forEach(k => {
          const G = groups[k]; let nv = 0, ni = 0; G.geos.forEach(g => { nv += g.attributes.position.count; ni += g.index.count; });
          const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni); let vo = 0, io = 0;
          G.geos.forEach(g => { pos.set(g.attributes.position.array, vo * 3); nor.set(g.attributes.normal.array, vo * 3); uv.set(g.attributes.uv.array, vo * 2);
            for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.array[i] + vo; vo += g.attributes.position.count; io += g.index.count; g.dispose(); });
          const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
          const mesh = new THREE.Mesh(geo, G.mat.clone()); mesh.frustumCulled = false; root.object3D.add(mesh);
        });
        els.forEach(e => e.parentNode && e.parentNode.removeChild(e));
        console.log('merged static boxes:', els.length, 'entities into', Object.keys(groups).length, 'meshes');
      } catch (err) { console.warn('merge skipped', err); }
      if (done) done();
    }, 150);
  }

  function refreshRaycaster() {
    const sc = document.querySelector('a-scene'); if (sc.components.raycaster) sc.components.raycaster.refreshObjects();
  }
  function showCalibration(show) {
    Object.keys(state.calTargets).forEach(k => {
      const t = state.calTargets[k]; t.group.setAttribute('visible', show);
      t.hit.classList.toggle('interactable', show);
      t.group.querySelectorAll('a-ring,a-box').forEach(e => e.setAttribute('material', 'shader:flat; color:#7fe9ff'));
    });
    refreshRaycaster();
  }
  function markTarget(k, color) {
    state.calTargets[k].group.querySelectorAll('a-ring,a-box').forEach(e => e.setAttribute('material', 'shader:flat; color:' + color));
  }
  function setPower(on) {
    state.fixtures.forEach(f => f.setAttribute('material', 'color:#ffffff; emissive:' + (on ? '#fffbe8' : '#000000') + '; emissiveIntensity:' + (on ? 1.2 : 0)));
    state.pointLights.forEach(l => l.setAttribute('light', 'intensity', on ? 0.75 : 0));
    const amb = document.getElementById('ambient'); if (amb) amb.setAttribute('light', 'intensity', on ? (MOB ? 0.95 : 0.45) : 0.16);
    const hm = document.getElementById('hemi'); if (hm) hm.setAttribute('light', 'intensity', on ? (MOB ? 0.7 : 0.35) : 0.1);
    const sn = document.getElementById('sun'); if (sn) sn.setAttribute('light', 'intensity', on ? 0.4 : 0.18);
    state.fans.forEach(f => f.setAttribute('animation', 'enabled', on));
    state.screens.forEach(s => { const m = s.getObject3D('mesh'); if (m) { m.material.map = on ? state.screenTex.on : state.screenTex.off; m.material.needsUpdate = true; } });
  }
  function smoothTurn(el, yaw) {
    let cur = el.object3D.rotation.y * 180 / Math.PI; let d = ((yaw - cur) % 360 + 540) % 360 - 180;
    el.removeAttribute('animation__turn');
    el.setAttribute('animation__turn', { property: 'rotation', to: '0 ' + (cur + d) + ' 0', dur: 900, easing: 'easeInOutQuad' });
  }
  function faceTeacherTo(x, z) {
    const p = state.people.teacher.object3D.position; const yaw = Math.atan2(x - p.x, z - p.z) * 180 / Math.PI + 180;
    smoothTurn(state.people.teacher, yaw);
  }
  function setMood(who, mood) {
    try { window.dispatchEvent(new CustomEvent('v5-mood', { detail: { who: who, mood: mood } })); } catch (e) {}
    if (who === 'students') { state.students.forEach(s => s.setAttribute('person-anim', 'mood', mood)); return; }
    state.people[who].setAttribute('person-anim', 'mood', mood);
  }
  /* who: teacher | supervisor | student. Mouth moves, head bobs, a small yellow marker floats over the speaker. */
  function talk(who, on) {
    const el = who === 'student' ? state.students[0] : state.people[who]; if (!el) return;
    el.__speaking = !!on; try { window.dispatchEvent(new CustomEvent('v5-talk', { detail: { who: who, on: !!on } })); } catch (e) {} const p = el.__parts; if (p) p.marker.setAttribute('visible', !!on);
  }
  function turn(who, yawDeg) { smoothTurn(state.people[who], yawDeg); }
  function worldPos(who) {
    if (who === 'student') { const v = new THREE.Vector3(); state.students[0].object3D.getWorldPosition(v); return [v.x, 1.2, v.z]; }
    const v = new THREE.Vector3(); state.people[who].object3D.getWorldPosition(v); return [v.x, v.y + 1.5, v.z];
  }

  AFRAME.registerComponent('person-anim', {
    schema: { mood: { default: 'idle' } },
    tick(t) {
      if (MOB && t - (this.__last || 0) < 60) return; this.__last = t;
      const el = this.el, p = el.__parts; if (!p) return; const m = this.data.mood, s = t / 1000, ph = el.__phase || 0, sin = Math.sin;
      const [L, R] = p.arms, sit = p.seated, base = sit ? 1.1 : 0.05;   // +x swings the arm FORWARD (-z)
      const arm = (a, x, z) => { a.object3D.rotation.x = x; a.object3D.rotation.z = z || 0; };
      let hx = 0, hy = 0;
      switch (m) {
        case 'type': arm(L, base + sin(s * 7 + ph) * 0.05); arm(R, base + sin(s * 8 + ph) * 0.05); hy = sin(s * 0.5 + ph) * 0.1; hx = 0.12; break;
        case 'chat': arm(L, base + sin(s * 2 + ph) * 0.06); arm(R, base + sin(s * 2.4 + ph) * 0.06); hy = sin(s * 1.4 + ph) * 0.7; break;
        case 'gasp': arm(L, 2.3 + sin(s * 6 + ph) * 0.05, 0.25); arm(R, 2.3 + sin(s * 6 + ph + 1) * 0.05, -0.25); hx = -0.18; break;
        case 'talk': arm(L, 0.5 + sin(s * 2.2) * 0.3, 0.1); arm(R, 0.9 + sin(s * 2.6 + 1) * 0.4, -0.1); hy = sin(s * 0.7) * 0.25; break;
        case 'point': arm(L, 0.1, 0.05); arm(R, 1.6 + sin(s * 1.5) * 0.04, -0.12); break;
        case 'anxious': arm(L, 2.4 + sin(s * 9) * 0.15, 0.5); arm(R, 2.4 + sin(s * 9 + 2) * 0.15, -0.5); hy = sin(s * 3.5) * 0.4; hx = 0.05; break;
        case 'calm': arm(L, 0.2, 0); arm(R, 0.2, 0); break;
        case 'note': arm(L, base, 0); arm(R, 1.25 + sin(s * 6) * 0.06, 0); hx = 0.35; break;
        case 'watch': arm(L, base, 0); arm(R, base, 0); hy = 0.7; hx = 0.03; break;
        default: arm(L, base + sin(s * 0.8 + ph) * 0.03); arm(R, base + sin(s * 0.8 + ph + 1) * 0.03); hy = sin(s * 0.4 + ph) * 0.15;
      }
      if (el.__speaking) { p.mouth.object3D.scale.y = 1 + Math.abs(sin(s * 13)) * 3.2; hx += sin(s * 6) * 0.04; p.marker.object3D.position.y = 0.33 + sin(s * 6) * 0.025; } else p.mouth.object3D.scale.y = 1;
      const h = p.head.object3D.rotation; h.x += (hx - h.x) * 0.12; h.y += (hy - h.y) * 0.12;
    }
  });

  return { build, mergeStatic, setPower, showCalibration, markTarget, setMood, talk, turn, worldPos, faceTeacherTo, Board, state, POS, refreshRaycaster };
})();
