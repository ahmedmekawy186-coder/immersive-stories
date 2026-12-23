/* Rocketbox (MIT) characters for Story 1: Hassan (teacher entity) and Sami (supervisor entity).
   Real face morph targets (visemes) driven by precomputed audio visemes (V8VIS) + voice envelope (V8ENV).
   Procedural life layer: blinks, saccades, gaze, head/neck micro motion, breathing, brows, expressions, listener reactions.
   Story logic untouched: same entities, same voice element, same person-anim mood. */
(function () {
  const T = window.THREE; if (!T) return;
  const CFG = {
    teacher: { file: 'v8/rb/61-hassan2.glb?v=1', extra: 'v8/rb/hassan-sit.json?v=2', who: 'h_', stand: true, seat: { x: 0, z: 3.348, top: 0.475 } },
    supervisor: { file: 'v8/rb/62-sami2.glb?v=1', who: 's_', stand: false, headLift: 0, seat: { x: 4.596, z: -1.335, top: 0.475 } }
  };
  const actors = [];
  const R = (a, b) => a + Math.random() * (b - a);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const QX = (a) => new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), a);
  const QY = (a) => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), a);
  const QZ = (a) => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), a);
  const VIS = { A: ['AA_VI_10_aa', 0.95], E: ['AA_VI_11_E', 0.8], I: ['AA_VI_12_I', 0.75], O: ['AA_VI_13_O', 0.9], U: ['AA_VI_14_U', 0.9], P: ['AA_VI_01_PP', 1], S: ['AA_VI_07_SS', 0.8], F: ['AA_VI_02_FF', 0.85] };
  const VNAMES = ['AA_VI_01_PP', 'AA_VI_02_FF', 'AA_VI_07_SS', 'AA_VI_10_aa', 'AA_VI_11_E', 'AA_VI_12_I', 'AA_VI_13_O', 'AA_VI_14_U'];
  const SMILE = /(ok|calok|safe|end|resok|rok)/, CONCERN = /(bad|rbad|resbad|stop|recheck)/;

  // hide the old placeholder person until the Rocketbox model is ready (no pop-in)
  function hidePH(el) { if (!el || !el.object3D) return; el.object3D.children.forEach(o => { if (!o.__rbKeep) o.visible = false; }); }
  function build(key, el) {
    const c = CFG[key]; if (!el || !c || el.__rb) return; el.__rb = true;
    const Ld = T.GLTFLoader; if (!Ld) return;
    new Ld().load(c.file, g => {
      const root = g.scene; root.rotation.y = Math.PI;
      el.__rbReady = true; hidePH(el);
      el.removeAttribute('v5-person');
      const grp = new T.Group(); grp.__rbKeep = true; grp.add(root); el.object3D.add(grp);
      let sk = null; const sks = []; const bones = {};
      root.traverse(o => { if (o.isSkinnedMesh && o.morphTargetDictionary) { sk = sk || o; sks.push(o); } if (o.isBone) bones[o.name] = o; if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
      root.updateMatrixWorld(true);
      const mixer = new T.AnimationMixer(root), acts = {};
      g.animations.forEach(a => { acts[a.name] = mixer.clipAction(a); acts[a.name].setLoop(T.LoopRepeat); });
      if (c.walk) fetch(c.walk).then(r => r.json()).then(j => {
        const tr = j.tracks.map(t => /quaternion$/.test(t.name) ? new T.QuaternionKeyframeTrack(t.name, t.times, t.values) : new T.VectorKeyframeTrack(t.name, t.times, t.values));
        acts.walk = mixer.clipAction(new T.AnimationClip('walk', j.duration, tr)); acts.walk.setLoop(T.LoopRepeat);
      }).catch(e => console.warn('walk clip', e));
      if (c.extra) fetch(c.extra).then(r => r.json()).then(jj => { Object.keys(jj).forEach(k => { const j = jj[k];
        const tr = j.tracks.map(t => /quaternion$/.test(t.name) ? new T.QuaternionKeyframeTrack(t.name, t.times, t.values) : new T.VectorKeyframeTrack(t.name, t.times, t.values));
        acts[k] = mixer.clipAction(new T.AnimationClip(k, j.duration, tr)); acts[k].setLoop(T.LoopRepeat); }); }).catch(e => console.warn('extra clips', e));
      const rest = {};
      Object.keys(bones).forEach(n => { const w = new T.Quaternion(); bones[n].getWorldQuaternion(w); const p = bones[n].parent; const pw = new T.Quaternion(); if (p) p.getWorldQuaternion(pw); rest[n] = { pw, l: bones[n].quaternion.clone() }; });
      const A = {
        key, el, c, root, mixer, acts, cur: null, sk, sks, bones, rest, morph: {}, vis: {}, t: Math.random() * 50,
        blink: { next: R(1.5, 4), t: -1, dbl: false }, sac: { next: 0.5, ox: 0, oy: 0 }, eye: { yaw: 0, pit: 0 }, gaze: { mode: 'player', until: 0, ax: 0, ay: 0 },
        head: { yaw: 0, pit: 0, rol: 0 }, nod: { t: -1, amp: 0 }, brow: 0, exp: { smile: 0, concern: 0 }, prevEnv: 0, phrase: { silent: 9, lastClip: 0 }, listenNext: 3, lastVoice: ''
      };
      A.setM = (n, v) => { sks.forEach(m => { const i = m.morphTargetDictionary[n]; if (i !== undefined) m.morphTargetInfluences[i] = v; }); };
      play(A, c.stand ? 'idle' : 'sit', 0);
      A.mixer.update(0); root.updateMatrixWorld(true);
      try { if (window.RBGait) window.RBGait.attach(A); } catch (e) { console.warn('gait attach', e); }
      actors.push(A); window.__rb = actors;
    }, undefined, e => console.warn('rb load', key, e));
  }
  function play(A, name, fade) {
    if (A.cur === name || !A.acts[name]) return; const n = A.acts[name], o = A.acts[A.cur];
    n.reset().play(); if (o && fade !== 0) { n.crossFadeFrom(o, fade === undefined ? 0.45 : fade, false); } else if (o) o.stop(); A.cur = name;
  }
  function voice() { const VE = window.__voiceEl; return (VE && !VE.paused && VE.__id) ? VE : null; }
  // additive rotation in the bone parent's rest-world frame
  function addRot(A, name, dq) {
    const b = A.bones[name], r = A.rest[name]; if (!b || !r) return;
    const m = r.pw.clone().invert().multiply(dq).multiply(r.pw); b.quaternion.premultiply(m);
  }
  function camPos() { const v = new T.Vector3(); const c = document.getElementById('cam'); if (c) c.object3D.getWorldPosition(v); return v; }
  function aimAngles(A, worldPos) {
    const hp = new T.Vector3(); A.bones.Bip01_Head.getWorldPosition(hp);
    const e = A.el.object3D.worldToLocal(worldPos.clone()), h = A.el.object3D.worldToLocal(hp.clone());
    const mx = -(e.x - h.x), my = e.y - h.y, mz = -(e.z - h.z); // entity local -> model frame (root rotated PI)
    return { yaw: Math.atan2(mx, mz), pit: -Math.atan2(my, Math.hypot(mx, mz)), d: Math.hypot(mx, my, mz) };
  }
  function other(A) { return actors.find(o => o !== A); }
  function life(A, dt, VE) {
    A.t += dt; const t = A.t;
    const id = VE ? String(VE.__id) : '';
    const mine = VE && id.indexOf(A.c.who) === 0, theirs = VE && !mine;
    if (VE) A.lastVoice = id;
    let env = 0, vch = '0';
    if (mine) { const e = window.V8ENV && V8ENV[id], k = Math.floor(VE.currentTime * 25); if (e) env = ((e.charCodeAt(k) || 48) - 48) / 9; const v = window.V8VIS && V8VIS[id]; vch = (v && v[k]) || (env > 0.15 ? 'A' : '0'); }
    // ---- phrase tracking for gestures
    if (mine) { if (env > 0.12) { if (A.phrase.silent > 0.35) A.phrase.onset = true; A.phrase.silent = 0; } else A.phrase.silent += dt; } else A.phrase.silent += dt;
    // ---- visemes (real morph targets)
    const target = {}; if (mine && env > 0.06) { const vv = VIS[vch]; if (vv) { target[vv[0]] = Math.min(1, vv[1] * 0.95) * clamp(0.5 + env * 0.8, 0, 1); if (vch === 'E' || vch === 'I') target['AA_VI_10_aa'] = 0.22 * env; } }
    let jaw = mine ? clamp(env * 0.38, 0, 0.4) : 0;
    VNAMES.forEach(n => { const cur = A.vis[n] || 0, tg = target[n] || 0; A.vis[n] = cur + (tg - cur) * Math.min(1, dt * 26); A.setM(n, A.vis[n]); });
    A.jawS = (A.jawS || 0) + (jaw - (A.jawS || 0)) * Math.min(1, dt * 20); A.setM('AK_25_JawOpen', A.jawS);
    A.setM('AK_27_MouthClose', mine ? 0 : 0.05 + 0.02 * Math.sin(t * 1.3));
    // ---- expressions tied to the line being spoken (or heard)
    let ts = 0, tc = 0, tb = 0;
    if (VE) { const k = id.replace(/^[a-z]_/, ''); if (SMILE.test(k)) ts = mine ? 0.45 : 0.3; if (CONCERN.test(k)) { tc = mine ? 0.55 : 0.4; } if (/^(q|img)/.test(k)) tb = 0.12; }
    A.exp.smile += (ts - A.exp.smile) * Math.min(1, dt * 2.2); A.exp.concern += (tc - A.exp.concern) * Math.min(1, dt * 2.2);
    // brow emphasis on envelope rises while speaking
    let bpulse = 0; if (mine) { if (env > 0.62 && A.prevEnv <= 0.62) { A.brow = 0.5 + R(0, 0.3); A.nod = { t: 0, amp: R(0.03, 0.06) }; } A.prevEnv = env; }
    A.brow *= Math.exp(-dt * 4.5);
    const idleBrow = 0.04 + 0.03 * Math.sin(t * 0.7 + 1);
    const browUp = clamp(idleBrow + A.brow + tb + A.exp.concern * 0.5, 0, 1);
    A.setM('AK_03_BrowInnerUp', clamp(browUp + A.exp.concern * 0.4, 0, 1));
    A.setM('AK_04_BrowOuterUpLeft', clamp(A.brow * 0.7 + tb * 0.6 + 0.02, 0, 1)); A.setM('AK_05_BrowOuterUpRight', clamp(A.brow * 0.6 + tb * 0.6 + 0.03, 0, 1));
    A.setM('AK_01_BrowDownLeft', A.exp.concern * 0.25); A.setM('AK_02_BrowDownRight', A.exp.concern * 0.25);
    A.setM('AK_44_MouthSmileLeft', clamp(A.exp.smile + (mine ? 0.04 : 0.02), 0, 1)); A.setM('AK_45_MouthSmileRight', clamp(A.exp.smile * 0.95 + 0.02, 0, 1));
    A.setM('AK_30_MouthFrownLeft', A.exp.concern * 0.35 * (mine ? (1 - env * 0.8) : 1)); A.setM('AK_31_MouthFrownRight', A.exp.concern * 0.35 * (mine ? (1 - env * 0.8) : 1));
    const squint = A.exp.smile * 0.35 + A.exp.concern * 0.12; A.setM('AK_19_EyeSquintLeft', squint); A.setM('AK_20_EyeSquintRight', squint);
    // ---- blinks at irregular intervals
    const B = A.blink; B.next -= dt;
    if (B.next <= 0 && B.t < 0) { B.t = 0; B.dbl = Math.random() < 0.13; B.next = R(1.8, 6.2); }
    let bl = 0; if (B.t >= 0) { B.t += dt; const u = B.t; bl = u < 0.07 ? u / 0.07 : u < 0.2 ? 1 - (u - 0.07) / 0.13 : 0; if (u > 0.22) { if (B.dbl) { B.dbl = false; B.t = 0; } else B.t = -1; } }
    const lidDrop = (A.eye.pit > 0 ? A.eye.pit * 0.6 : 0); bl = clamp(Math.max(bl, lidDrop * 0.5), 0, 1);
    A.setM('AK_09_EyeBlinkLeft', bl); A.setM('AK_10_EyeBlinkRight', bl * 0.97);
    // ---- gaze: player / speaker / away (thinking), plus micro-saccades
    const G = A.gaze; G.until -= dt;
    if (G.until <= 0) {
      const r = Math.random(); let mode = 'player';
      if (mine) mode = r < 0.62 ? 'player' : r < 0.82 ? 'away' : 'down';
      else if (theirs) mode = r < 0.45 ? 'speaker' : r < 0.9 ? 'player' : 'down';
      else mode = r < 0.55 ? 'player' : r < 0.8 ? 'away' : 'down';
      if (mine && A.phrase.onset) mode = 'away';
      G.mode = mode; G.until = mode === 'player' ? R(1.4, 3.6) : R(0.6, 1.4); G.ax = R(0.12, 0.3) * (Math.random() < 0.5 ? -1 : 1); G.ay = R(-0.22, -0.08);
      if (mode !== 'player') B.next = Math.min(B.next, 0.05); // blink on gaze shift
    }
    A.sac.next -= dt; if (A.sac.next <= 0) { A.sac.next = R(0.3, 1.5); A.sac.ox = R(-0.025, 0.025); A.sac.oy = R(-0.02, 0.02); }
    const cp = camPos(); let aim = aimAngles(A, cp);
    if (G.mode === 'speaker' && other(A)) { const op = new T.Vector3(); other(A).bones.Bip01_Head.getWorldPosition(op); aim = aimAngles(A, op); }
    let tyaw = aim.yaw, tpit = aim.pit;
    if (G.mode === 'away') { tyaw = aim.yaw + G.ax; tpit = aim.pit + G.ay; }
    if (G.mode === 'down') { tyaw = aim.yaw * 0.4; tpit = 0.28; }
    // limit to front hemisphere; head takes 40% of the turn, eyes the rest
    tyaw = clamp(tyaw, -1.1, 1.1); tpit = clamp(tpit, -0.5, 0.5);
    const hy = clamp(tyaw * 0.4, -0.5, 0.5), hp = clamp(tpit * 0.3, -0.25, 0.25);
    A.head.yaw += (hy - A.head.yaw) * Math.min(1, dt * 3); A.head.pit += (hp - A.head.pit) * Math.min(1, dt * 3);
    const ey = clamp(tyaw - A.head.yaw + A.sac.ox, -0.45, 0.45), ep = clamp(tpit - A.head.pit + A.sac.oy, -0.3, 0.3);
    A.eye.yaw += (ey - A.eye.yaw) * Math.min(1, dt * 28); A.eye.pit += (ep - A.eye.pit) * Math.min(1, dt * 28);
    // ---- micro head motion, breathing, nods
    const mh = (f, p) => Math.sin(t * f + p);
    let nodP = 0; if (A.nod.t >= 0) { A.nod.t += dt; const u = A.nod.t / 0.55; if (u >= 1) A.nod.t = -1; else nodP = A.nod.amp * Math.sin(Math.PI * u); }
    if (theirs) { A.listenNext -= dt; if (A.listenNext <= 0) { A.listenNext = R(2.2, 4.2); A.nod = { t: 0, amp: R(0.05, 0.1) }; B.next = Math.min(B.next, 0.1); } }
    const hSpeak = mine ? 0.012 * env : 0;
    const dqHead = QY(A.head.yaw + 0.012 * mh(0.43, 1) + 0.008 * mh(1.1, 2)).multiply(QX(A.head.pit + nodP + hSpeak + 0.014 * mh(0.37, 3) + 0.006 * mh(0.9, 5))).multiply(QZ(0.014 * mh(0.31, 4) + (A.exp.concern ? 0.03 : 0)));
    const dqNeck = QY(A.head.yaw * 0.4).multiply(QX(nodP * 0.5 + 0.006 * mh(0.5, 6)));
    if (!A.c.stand) ['Bip01_Neck','Bip01_Head'].forEach(n => { const b = A.bones[n], r = A.rest[n]; if (b && r) b.quaternion.copy(r.l); });
    addRot(A, 'Bip01_Neck', dqNeck); addRot(A, 'Bip01_Head', dqHead);
    const br = Math.sin(t * 2 * Math.PI / 4.3);
    addRot(A, 'Bip01_Spine1', QX(-0.012 * br)); addRot(A, 'Bip01_Spine2', QX(-0.016 * br));
    addRot(A, 'Bip01_L_Clavicle', QZ(0.012 * br)); addRot(A, 'Bip01_R_Clavicle', QZ(-0.012 * br));
    if (A.c.headLift) addRot(A, 'Bip01_Head', QZ(A.c.headLift));
    // ---- eyes
    ['Bip01_LEye', 'Bip01_REye'].forEach(n => { const b = A.bones[n], r = A.rest[n]; if (!b) return; const dq = QY(A.eye.yaw).multiply(QX(A.eye.pit)); b.quaternion.copy(r.l); const m = r.pw.clone().invert().multiply(dq).multiply(r.pw); b.quaternion.premultiply(m); });
    return { env, mine, theirs };
  }
  const clock = new T.Clock();
  function step(dt) {
    actors.forEach(A => {
      const VE = voice(); let mood = 'idle';
      try { const pa = A.el.getAttribute('person-anim'); if (pa && pa.mood) mood = pa.mood; } catch (e) {}
      const mine = VE && String(VE.__id).indexOf(A.c.who) === 0;
      // body: gestures start with each phrase onset, relax in pauses
      let want;
      const seated = !A.c.stand || (A.el && A.el.__seated && A.acts.sit);
      if (!seated) {
        if (false) want = 'point';
        else if (mine && (A.phrase.silent < 0.9)) {
          want = A.cur === 'talk' || A.cur === 'talk2' ? A.cur : (A.phrase.alt = !A.phrase.alt) ? 'talk' : 'talk2';
          if (A.phrase.onset && A.cur !== 'point') { want = A.cur === 'talk' ? 'talk2' : 'talk'; }
        } else want = 'idle';
      } else want = (mine && A.phrase.silent < 0.9 && A.acts.sittalk) ? 'sittalk' : 'sit';
      if (A.phrase.onset) { A.phrase.onset = false; if (A.cur === want && (want === 'talk' || want === 'talk2')) { A.acts[want].time = 0; } }
      { const pp = A.el.object3D.position; if (A.lp) { const sp = Math.hypot(pp.x - A.lp.x, pp.z - A.lp.z) / Math.max(dt, 0.001); A.spd = (A.spd || 0) * 0.75 + Math.min(sp, 3) * 0.25; } A.lp = { x: pp.x, z: pp.z }; }
      { const sitting = seated && A.c.stand; const tg = sitting ? [-0.4, -0.38] : [0, 0]; A.__ro = A.__ro || [0, 0]; A.__ro[0] += (tg[0] - A.__ro[0]) * Math.min(1, dt * 6); A.__ro[1] += (tg[1] - A.__ro[1]) * Math.min(1, dt * 6); if (A.c.stand) { A.root.position.x = A.__ro[0]; A.root.position.y = A.__ro[1]; } }
      play(A, want, 0.3);
      if (!window.__paused) A.mixer.update(dt);
      if (!window.__paused) life(A, dt, VE);
      // planted-foot gait: replaces the broken retargeted walk clip, keeps the soles on the floor
      if (window.RBGait && A.gait && !window.__paused) {
        const yaw = A.el.object3D.rotation.y;
        const fwd = new T.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const right = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
        const pos = new T.Vector3(); A.el.object3D.getWorldPosition(pos);
        try {
          // a model that ships its own sit clip keeps the clip pose; only the seat placement is ours
          if (seated && A.key === 'supervisor' && window.RBGait.placeSeated) window.RBGait.placeSeated(A, dt, { pos, fwd, right, seat: A.c.seat });
          else if (seated) window.RBGait.seated(A, dt, { pos, fwd, right, seat: A.c.seat });
          else window.RBGait.update(A, dt, { speed: A.spd || 0, pos, fwd, right });
        } catch (e) { console.warn('gait', e); }
      }
    });
  }
  window.__rbStep = step;
  function tick() {
    const dt = Math.min(0.1, clock.getDelta());
    if (!window.__manual) step(dt);
    requestAnimationFrame(tick);
  }
  function boot() {
    const C = (typeof Classroom !== 'undefined') ? Classroom : null; const p = C && C.state && C.state.people;
    if (!p || !p.teacher || !p.supervisor || !p.teacher.object3D.children.length) return setTimeout(boot, 400);
    const t0 = Date.now(), hi = setInterval(() => { [p.teacher, p.supervisor].forEach(e => { if (Date.now() - t0 < 40000 || e.__rbReady) hidePH(e); else e.object3D.children.forEach(o => { o.visible = true; }); }); if (Date.now() - t0 > 41000) clearInterval(hi); }, 150);
    hidePH(p.teacher); hidePH(p.supervisor);
    setTimeout(() => { build('teacher', p.teacher); build('supervisor', p.supervisor); }, 300);
    requestAnimationFrame(tick);
  }
  window.addEventListener('load', () => setTimeout(boot, 500));
})();
