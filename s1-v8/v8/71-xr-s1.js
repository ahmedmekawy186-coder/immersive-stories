/* WebXR for Story 1: hands (pinch) and controllers (trigger). Calls Input.dispatch only; story logic is untouched.
   Pointing ray for hands: wrist -> index fingertip. Pinch (thumb + index) activates the target the ray hits. */
(function () {
  const T = () => window.THREE;
  function pick(scene, origin, dir) {
    const rc = new (T().Raycaster)(origin, dir.clone().normalize(), 0.05, 40);
    const objs = [...document.querySelectorAll('.interactable[data-target]')].map(e => e.object3D).filter(Boolean);
    const hits = rc.intersectObjects(objs, true);
    for (const h of hits) { let o = h.object; while (o) { if (o.el && o.el.dataset && o.el.dataset.target) return o.el; o = o.parent; } }
    return null;
  }
  window.__xrPick = pick;
  function activate(el, src) { if (el && typeof Input !== 'undefined') { window.dispatchEvent(new CustomEvent('hover-target', { detail: el.dataset })); Input.dispatch({ type: 'activate', target: el.dataset.target, source: src }); } }

  /* ---- In-headset panel: mirrors the 2D overlay (task, captions, choices, simulation, tool buttons) onto a canvas plane.
     Pointing + pinch/trigger clicks the real DOM button underneath, so story logic and the log are unchanged. ---- */
  const PW = 1024, PH = 720; let panelMesh = null, panelCtx = null, panelTex = null, rects = [], lastSig = '';
  const vis = (id) => { const e = document.getElementById(id); return e && e.classList.contains('show'); };
  function wrap(ctx, text, maxW) { const w = String(text || '').split(/\s+/), out = []; let ln = ''; for (const x of w) { const t = ln ? ln + ' ' + x : x; if (ctx.measureText(t).width > maxW && ln) { out.push(ln); ln = x; } else ln = t; } if (ln) out.push(ln); return out; }
  function content() {
    const L = { obj: (document.getElementById('obj-text') || {}).textContent || '', spk: (document.getElementById('sub-speaker') || {}).textContent || '', sub: (document.getElementById('sub-text') || {}).textContent || '', btns: [], prompt: '' };
    const add = (el, kind) => { if (el) L.btns.push({ el, text: el.textContent.trim(), kind }); };
    if (vis('choices')) { L.prompt = (document.getElementById('choices-prompt') || {}).textContent || ''; document.querySelectorAll('#choices-list .choice').forEach(e => add(e, 'choice')); }
    else if (vis('sim')) { L.prompt = (document.getElementById('sim-title') || {}).textContent || ''; document.querySelectorAll('#sim-body button').forEach(e => add(e, 'choice')); }
    else if (vis('end')) { document.querySelectorAll('#end button').forEach(e => add(e, 'choice')); }
    ['btn-help', 'btn-repeat', 'btn-pause'].forEach(id => { const e = document.getElementById(id); if (e) L.tools = (L.tools || []).concat([{ el: e, text: e.textContent.trim(), kind: 'tool' }]); });
    return L;
  }
  function draw() {
    const L = content(), sig = JSON.stringify([L.obj, L.spk, L.sub, L.prompt, L.btns.map(b => b.text), (L.tools || []).map(b => b.text)]);
    if (sig === lastSig) { rects.forEach((r, i) => { r.el = (r.src === 't' ? L.tools : L.btns)[r.i].el; }); return; } lastSig = sig;
    const c = panelCtx; c.clearRect(0, 0, PW, PH); rects = []; c.direction = 'rtl'; c.textAlign = 'right'; c.textBaseline = 'top';
    const box = (x, y, w, h, col) => { c.fillStyle = col; c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, 14) : c.rect(x, y, w, h); c.fill(); };
    let y = 8;
    if (L.obj) { c.font = '28px Cairo, Tahoma, sans-serif'; const ls = wrap(c, L.obj, PW - 60); const h = ls.length * 40 + 20; box(8, y, PW - 16, h, 'rgba(10,22,44,.88)'); c.fillStyle = '#ffd479'; ls.forEach((t, i) => c.fillText(t, PW - 28, y + 10 + i * 40)); y += h + 10; }
    if (L.prompt) { c.font = '28px Cairo, Tahoma, sans-serif'; const ls = wrap(c, L.prompt, PW - 60); const h = ls.length * 40 + 16; box(8, y, PW - 16, h, 'rgba(10,22,44,.92)'); c.fillStyle = '#fff'; ls.forEach((t, i) => c.fillText(t, PW - 28, y + 8 + i * 40)); y += h + 8; }
    c.font = '27px Cairo, Tahoma, sans-serif';
    L.btns.forEach((b, i) => { const ls = wrap(c, b.text, PW - 80), h = ls.length * 38 + 22; box(8, y, PW - 16, h, 'rgba(232,163,61,.95)'); c.fillStyle = '#14213d'; ls.forEach((t, k) => c.fillText(t, PW - 30, y + 11 + k * 38)); rects.push({ x: 8, y, w: PW - 16, h, el: b.el, src: 'b', i }); y += h + 8; });
    let by = PH - 8;
    const tl = L.tools || [], bw = (PW - 16 - (tl.length - 1) * 8) / Math.max(1, tl.length), th = 64; by -= th;
    tl.forEach((b, i) => { const x = PW - 8 - bw - i * (bw + 8); box(x, by, bw, th, 'rgba(10,22,44,.92)'); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '26px Cairo, Tahoma, sans-serif'; c.fillText(b.text, x + bw / 2, by + 16); c.textAlign = 'right'; rects.push({ x, y: by, w: bw, h: th, el: b.el, src: 't', i }); });
    if (L.sub) { c.font = '28px Cairo, Tahoma, sans-serif'; const txt = (L.spk ? L.spk + ': ' : '') + L.sub, ls = wrap(c, txt, PW - 60), h = ls.length * 40 + 20; by -= h + 8; box(8, by, PW - 16, h, 'rgba(10,22,44,.88)'); c.fillStyle = '#fff'; ls.forEach((t, i) => c.fillText(t, PW - 28, by + 10 + i * 40)); }
    panelTex.needsUpdate = true;
  }
  function ensurePanel(scene) {
    if (panelMesh) return; const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH; panelCtx = cv.getContext('2d');
    panelTex = new (T().CanvasTexture)(cv); if (T().SRGBColorSpace) panelTex.colorSpace = T().SRGBColorSpace;
    panelMesh = new (T().Mesh)(new (T().PlaneGeometry)(1.28, 0.9), new (T().MeshBasicMaterial)({ map: panelTex, transparent: true, depthTest: false, depthWrite: false })); panelMesh.renderOrder = 999; panelMesh.frustumCulled = false;
    panelMesh.position.set(0, -0.12, -1.2); panelMesh.visible = false; scene.camera.add(panelMesh);
  }
  function panelClick(origin, dir) {
    if (!panelMesh || !panelMesh.visible) return false;
    const rc = new (T().Raycaster)(origin, dir.clone().normalize(), 0.05, 5), h = rc.intersectObject(panelMesh, false)[0]; if (!h || !h.uv) return false;
    const px = h.uv.x * PW, py = (1 - h.uv.y) * PH, r = rects.find(r => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h);
    if (r && r.el) { r.el.click(); return true; } return true;
  }
  window.__xrPanel = { content, draw, ensure: (sc) => ensurePanel(sc), click: panelClick, rects: () => rects, show: (v) => { if (panelMesh) panelMesh.visible = v; }, get mesh() { return panelMesh; } };
  AFRAME.registerComponent('xr-panel', {
    init() { const sc = this.el; this.t = 0; sc.addEventListener('enter-vr', () => { ensurePanel(sc); panelMesh.visible = true; lastSig = ''; }); sc.addEventListener('exit-vr', () => { if (panelMesh) panelMesh.visible = false; }); },
    tick(t) { if (!panelMesh || !panelMesh.visible || t - this.t < 250) return; this.t = t; draw(); }
  });
  AFRAME.registerComponent('xr-hand-pick', {
    schema: { hand: { default: 'right' } },
    init() {
      const el = this.el;
      this.ray = new (T().Line)(new (T().BufferGeometry)().setFromPoints([new (T().Vector3)(), new (T().Vector3)(0, 0, -1)]), new (T().LineBasicMaterial)({ color: 0xffd479 }));
      this.ray.visible = false; el.sceneEl.object3D.add(this.ray);
      this.onPinch = () => {
        const c = el.components['hand-tracking-controls']; if (!c || !c.indexTipPosition || !c.wristObject3D) return;
        const tip = c.indexTipPosition.clone(), wr = new (T().Vector3)(); c.wristObject3D.getWorldPosition(wr);
        const dir = tip.clone().sub(wr);
        // a 3D target the hand points at wins over the panel; the panel only takes a pinch that hits nothing else
        const tgt = pick(el.sceneEl, wr, dir);
        if (tgt) { activate(tgt, 'xr-hand'); return; }
        if (panelClick(wr, dir)) return;
      };
      el.addEventListener('pinchstarted', this.onPinch);
    },
    tick() {
      const el = this.el, c = el.components['hand-tracking-controls']; if (!c || !c.indexTipPosition || !c.wristObject3D || !el.sceneEl.is('vr-mode')) { this.ray.visible = false; return; }
      const wr = new (T().Vector3)(); c.wristObject3D.getWorldPosition(wr); const tip = c.indexTipPosition, d = tip.clone().sub(wr).normalize();
      const p = this.ray.geometry.attributes.position; p.setXYZ(0, wr.x, wr.y, wr.z); const e = wr.clone().add(d.multiplyScalar(3)); p.setXYZ(1, e.x, e.y, e.z); p.needsUpdate = true;
      this.ray.geometry.computeBoundingSphere(); this.ray.visible = true; this.ray.frustumCulled = false;
    },
    remove() { this.el.removeEventListener('pinchstarted', this.onPinch); this.el.sceneEl.object3D.remove(this.ray); }
  });
  AFRAME.registerComponent('xr-ctrl-pick', {
    init() {
      const el = this.el;
      el.addEventListener('triggerdown', () => {
        const o = new (T().Vector3)(), q = new (T().Quaternion)(); el.object3D.getWorldPosition(o); el.object3D.getWorldQuaternion(q);
        const dir = new (T().Vector3)(0, 0, -1).applyQuaternion(q); if (panelClick(o, dir)) return; activate(pick(el.sceneEl, o, dir), 'xr-ctrl');
      });
    }
  });
  const build = () => {
    const scene = document.querySelector('a-scene'), rig = document.getElementById('rig'); if (!scene || !rig) return; scene.setAttribute('xr-panel', '');
    const mk = (h) => {
      const hand = document.createElement('a-entity'); hand.setAttribute('hand-tracking-controls', 'hand: ' + h + '; modelColor: #d9a98a'); hand.setAttribute('xr-hand-pick', 'hand: ' + h); rig.appendChild(hand);
      const ctl = document.createElement('a-entity'); ctl.setAttribute('laser-controls', 'hand: ' + h); ctl.setAttribute('raycaster', 'objects: .interactable; far: 40; showLine: true'); ctl.setAttribute('xr-ctrl-pick', ''); ctl.setAttribute('line', 'color: #ffd479'); rig.appendChild(ctl);
    };
    mk('left'); mk('right');
  };
  const go = () => { const sc0 = document.querySelector('a-scene'); if (!sc0) return; if (sc0.hasLoaded) build(); else sc0.addEventListener('loaded', build, { once: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
