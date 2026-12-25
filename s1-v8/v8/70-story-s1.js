/* القصة الأولى: جاهزية المعمل وتشغيل منظومة العرض
   Scenes 1-10, 4 decision points (q1-q4) with 8 consequence scenes (c1-c8), spiral branching, 2-error support rule.
   Listens to Input events only; speaks through UI.line; draws through Classroom; logs through Logger. */
const Story = (function () {
  const C = CONFIG, S = () => Classroom.state.s1, $ = id => document.getElementById(id);
  const WHOKEY = { 'أ. حسن': 'teacher', 'أ. سامي': 'supervisor' };
  const Q = new URLSearchParams(location.search);
  let state = 'boot', paused = false, speaking = false, lastLine = null, helpClicks = 0, errCount = {}, calAttempts = 0, calFail = 0, taskText = '', reflect = '', pendingAct = null, runToken = 0;
  const media = new Set(); const _pl = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { media.add(this); return _pl.apply(this, arguments); };

  const rawWait = ms => new Promise(r => setTimeout(r, C.fast ? ms * 0.05 : ms));
  const wait = async ms => { let t = 0; const step = 100; while (t < ms) { await rawWait(Math.min(step, ms - t) / (C.fast ? 1 : 1)); if (!paused) t += step; } };
  const log = (ev, o) => Logger.log(ev, Object.assign({ state: state }, o || {}));
  const rigEl = () => $('rig'), rig = () => rigEl().object3D.position;
  const walkEnabled = v => rigEl().setAttribute('wasd-controls', 'enabled', v);
  const people = () => Classroom.state.people;
  function go(s) { state = s; document.body.dataset.story = s; log('state_enter'); const st = $('status'); if (st) st.textContent = (st.textContent.split(' | ')[0] || '') + ' | scene: ' + s; }
  function task(t) { taskText = t; UI.objective(t); }

  /* ---------- speech ---------- */
  async function L(id) {
    const ln = C.LINES[id], who = ln[0], k = WHOKEY[who];
    let pos = null; if (k) { try { pos = Classroom.worldPos(k); } catch (e) {} }
    lastLine = id; speaking = true; log('line', { target: id });
    if (k) Classroom.talk(k, true);
    try { await UI.line(who, ln[1], { id: id, pos: pos }); } finally { if (k) Classroom.talk(k, false); speaking = false; }
  }
  const sfx = (k, at) => { try { AudioEngine.sfx(k, at); } catch (e) {} };
  function banner(t, ms) { const b = $('banner'); b.textContent = t; b.classList.add('show'); if (ms) setTimeout(() => b.classList.remove('show'), ms); }
  function hideBanner() { $('banner').classList.remove('show'); }
  async function whiteout(on) { $('whiteout').classList.toggle('on', on); await wait(1000); }
  const glow = (id, on) => { const g = S().glow[id]; if (g) g.setAttribute('visible', !!on); };

  /* ---------- input: wait for one of the targets ---------- */
  Input.on(ev => { if (ev.type === 'activate' && pendingAct) pendingAct(ev.target); });
  function waitFor(ids, onOther) {
    return new Promise(res => {
      pendingAct = t => { if (ids.includes(t)) { pendingAct = null; res(t); } else if (onOther) onOther(t); };
    });
  }

  /* ---------- camera: only on the learner's own action ---------- */
  function lookAtPoint(pt, fov, ms) {
    return new Promise(res => {
      const cam = $('cam'), lc = cam.components['look-controls'], yo = lc.yawObject, po = lc.pitchObject, p = rig();
      if (!saved) saved = { y: yo.rotation.y, p: po.rotation.x };
      const y0 = yo.rotation.y, p0 = po.rotation.x, f0 = cam.getAttribute('camera').fov;
      let y1 = Math.atan2(-(pt[0] - p.x), -(pt[2] - p.z)); while (y1 - y0 > Math.PI) y1 -= 2 * Math.PI; while (y1 - y0 < -Math.PI) y1 += 2 * Math.PI;
      const p1 = Math.atan2(pt[1] - 1.6, Math.hypot(pt[0] - p.x, pt[2] - p.z)), t0 = performance.now(), d = C.fast ? 1 : ms;
      (function st() { const k = Math.min(1, (performance.now() - t0) / d), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        yo.rotation.y = y0 + (y1 - y0) * e; po.rotation.x = p0 + (p1 - p0) * e; cam.setAttribute('camera', 'fov', f0 + (fov - f0) * e);
        if (k < 1) requestAnimationFrame(st); else res(); })();
    });
  }
  let saved = null;
  function unzoom() {   // returns the learner's own view after a close-up he asked for
    const cam = $('cam'), lc = cam.components['look-controls'], yo = lc.yawObject, po = lc.pitchObject, sv = saved; saved = null; cam.setAttribute('camera', 'fov', 72);
    if (!sv) return; const y0 = yo.rotation.y, p0 = po.rotation.x, t0 = performance.now(), d = C.fast ? 1 : 600;
    (function st() { const k = Math.min(1, (performance.now() - t0) / d); yo.rotation.y = y0 + (sv.y - y0) * k; po.rotation.x = p0 + (sv.p - p0) * k; if (k < 1) requestAnimationFrame(st); })();
  }
  function stepTo(x, z, ms) {   // used only when the learner taps a stand mark (touch / no keyboard)
    return new Promise(res => { const p = rig(), x0 = p.x, z0 = p.z, t0 = performance.now(), d = C.fast ? 1 : ms;
      (function s() { const k = Math.min(1, (performance.now() - t0) / d), e = k * k * (3 - 2 * k); p.x = x0 + (x - x0) * e; p.z = z0 + (z - z0) * e; if (k < 1) requestAnimationFrame(s); else res(); })(); });
  }
  function moveEl(el, x, z, ms) {
    return new Promise(res => { const p = el.object3D.position, x0 = p.x, z0 = p.z, t0 = performance.now(), d = C.fast ? 1 : ms;
      (function s() { const k = Math.min(1, (performance.now() - t0) / d); p.x = x0 + (x - x0) * k; p.z = z0 + (z - z0) * k; if (k < 1) requestAnimationFrame(s); else res(); })(); });
  }
  function walkPath(el, pts, speed) {
    return new Promise(async res => { const p = el.object3D.position; let x = p.x, z = p.z;
      for (const q of pts) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < 0.02) continue; const ele = 'teacher';
        faceEl(ele, q[0], q[1]); await wait(250); await moveEl(el, q[0], q[1], d / (speed || 1.2) * 1000); x = q[0]; z = q[1]; }
      res(); });
  }
  function sitDown(who, x, z, faceX, faceZ) { const el = people()[who]; el.object3D.position.set(x, 0, z); faceEl(who, faceX, faceZ); el.__seated = true; }
  function faceEl(who, x, z) { const el = people()[who], p = el.object3D.position; const yaw = Math.atan2(x - p.x, z - p.z) * 180 / Math.PI + 180; Classroom.turn(who, yaw); }

  /* ---------- decision runner (spiral branching) ---------- */
  async function decide(q) {
    state = q.id; go(q.id); let attempts = 0, removed = {};
    for (;;) {
      const opts = q.opts.filter(o => !removed[o.key]);
      const showHint = attempts >= 2;
      const ch = await new Promise(res => {
        $('choices-prompt').textContent = q.prompt; const box = $('choices-list'); box.innerHTML = '';
        q.opts.forEach(o => {
          const b = document.createElement('button'); b.className = 'choice' + (removed[o.key] ? ' gone' : '') + (showHint && o.ok ? ' hint' : ''); b.textContent = o.text;
          b.onclick = () => { $('choices').classList.remove('show'); res(o); }; box.appendChild(b);
        });
        $('choices').classList.add('show');
      });
      attempts++;
      log('decision', { target: q.id + '_' + ch.key, expected: q.id + '_' + q.opts.find(o => o.ok).key, correct: ch.ok, attempt: attempts });
      if (ch.ok) { return ch; }
      errCount[q.id] = (errCount[q.id] || 0) + 1; log('error', { target: q.id + '_' + ch.key, expected: q.id + '_' + q.opts.find(o => o.ok).key, correct: false, attempt: attempts, detail: q.id + '_' + ch.key });
      removed[ch.key] = true;
      await ch.cons();
      if (attempts >= 2) {   // second error: the right option is framed and explained
        const ok = q.opts.find(o => o.ok); log('support_hint', { target: q.id + '_' + ok.key }); }
    }
  }

  /* ---------- simulated windows ---------- */
  function sim(title, buttons) {
    return new Promise(res => { $('sim-title').textContent = title; const b = $('sim-body'); b.innerHTML = '';
      buttons.forEach(x => { const e = document.createElement('button'); e.innerHTML = x.html || ''; if (!x.html) e.textContent = x.text; e.onclick = () => { if (x.keep) { res(x); return; } $('sim').classList.remove('show'); res(x); }; b.appendChild(e); });
      $('sim').classList.add('show'); });
  }
  const closeSim = () => $('sim').classList.remove('show');

  /* ---------- scenes ---------- */
  async function begin() {
    const tok = ++runToken;
    const st = Q.get('scene'); walkEnabled(false);
    Classroom.Board.draw('off'); Classroom.Board.draw('off', null, 'pc'); S().setClock(7, 15);
    const t = people().teacher; t.object3D.position.set(0.9, 0, 3.95); faceEl('teacher', 0.9, 3.0);
    rig().x = 3.8; rig().z = 4.4;
    if (st) { await jump(st); return; }
    if (Q.get('tut') !== '0') {
      // sound check + guide voice from the very first screen
      sfx('ding');
      UI.say('إرشاد', TUT_INTRO, 60000);
      await new Promise(res => { let d = false; const fin = () => { if (!d) { d = true; res(); } }; const a = tutVoice('t_intro', fin); if (!a) setTimeout(fin, 6000); else setTimeout(fin, 22000); });
      UI.clearSay();
      await tutorial();
    }
    await scene1();
  }

  /* ---------- intro corner in the corridor (unified, no story content): 7 short tasks ---------- */
  const X0 = 40; let tutText = '', helpDone = false, repDone = false;
  function mk(tag, at, pos, size, col, extra) { const e = document.createElement(tag); e.setAttribute('position', pos.join(' ')); if (size) { e.setAttribute('width', size[0]); e.setAttribute('height', size[1]); if (size[2] !== undefined) e.setAttribute('depth', size[2]); }
    e.setAttribute('material', 'color:' + col + '; roughness:0.85'); Object.keys(extra || {}).forEach(k => e.setAttribute(k, extra[k])); at.appendChild(e); return e; }
  const TUT_INTRO = 'أنت أخصائي تكنولوجيا تعليم تحت التدريب. أمامك 45 دقيقة قبل أول حصة، وعليك تجهيز الفصل الذكي مع أ. حسن. تتخذ قراراتك بنفسك وتنفذ الخطوات بيدك. ضع السماعات وارفع الصوت: الحوار مسموع ومكتوب.';
  let tutAudio = null, tutId = '';
  function tutVoice(id, onend) {
    try { if (tutAudio) { tutAudio.onended = null; tutAudio.pause(); } } catch (e) {}
    tutAudio = null; const u = C.FILES && C.FILES[id]; if (!u) return null;
    try { const a = new Audio(u); a.volume = (window.__vol == null ? 1 : window.__vol); a.onended = () => { if (onend) onend(); }; a.onerror = () => { if (onend) onend(); }; const pr = a.play(); if (pr && pr.catch) pr.catch(() => { if (onend) onend(); }); tutAudio = a; log('tutorial_voice', { id }); return a; } catch (e) { if (onend) onend(); return null; }
  }
  function tutNote(t) { tutText = t; task(t); const n = '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf((t || '')[0])]; tutId = n ? 't_' + n : ''; if (tutId) tutVoice(tutId); }
  async function tutorial() {
    go('tut'); const root = document.createElement('a-entity'); root.id = 'corridor'; $('classroom').parentNode.appendChild(root);
    mk('a-plane', root, [X0, 0, -0.5], [5, 8], '#c9c1af', { rotation: '-90 0 0' }); mk('a-plane', root, [X0, 3.2, -0.5], [5, 8], '#f4f1ea', { rotation: '90 0 0' });
    mk('a-plane', root, [X0 - 2.5, 1.6, -0.5], [8, 3.2], '#f1ede2', { rotation: '0 90 0' }); mk('a-plane', root, [X0 + 2.5, 1.6, -0.5], [8, 3.2], '#f1ede2', { rotation: '0 -90 0' });
    mk('a-plane', root, [X0, 1.6, 3.5], [5, 3.2], '#f1ede2', { rotation: '0 180 0' }); mk('a-plane', root, [X0, 1.6, -4.5], [5, 3.2], '#f1ede2');
    [-1.5, 1.5].forEach(z => mk('a-box', root, [X0, 3.15, z], [0.3, 0.05, 1.3], '#fff', { material: 'color:#fff; emissive:#fffbe8; emissiveIntensity:1.2' }));
    // door to the smart classroom
    const door = mk('a-box', root, [X0, 1.05, -4.46], [1.1, 2.1, 0.06], '#7b4b2a'); mk('a-box', root, [X0 + 0.4, 1.0, -4.4], [0.05, 0.05, 0.08], '#d9d9d9');
    // welcome board on the left wall, facing +x
    const wb = mk('a-box', root, [X0 - 2.45, 1.7, -1.2], [0.04, 0.9, 1.5], '#1b3a6b');
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 300; const g = cv.getContext('2d'); g.fillStyle = '#1b3a6b'; g.fillRect(0, 0, 512, 300); g.fillStyle = '#ffd479'; g.textAlign = 'center'; g.direction = 'rtl'; g.font = '700 54px Cairo, Tahoma'; g.fillText('مرحباً بك', 256, 120); g.fillStyle = '#fff'; g.font = '700 34px Cairo, Tahoma'; g.fillText('مدرسة النور الإعدادية', 256, 190); g.fillText('الفصل الذكي', 256, 240);
    const wp = mk('a-plane', root, [X0 - 2.42, 1.7, -1.2], [1.45, 0.85], '#fff', { rotation: '0 90 0', material: 'shader:flat; side:double' }); wp.addEventListener('loaded', () => { const m = wp.getObject3D('mesh'); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; m.material.map = t; m.material.color.set(0xffffff); m.material.needsUpdate = true; });
    mk('a-plane', root, [X0, 2.6, -4.42], [1.8, 0.3], '#1b3a6b', { material: 'shader:flat; color:#1b3a6b' });
    // table with lamp, test cable, basket, simulated screen
    mk('a-box', root, [X0 + 1.4, 0.38, -2.2], [1.6, 0.76, 0.8], '#a9784a');
    const lampTop = mk('a-sphere', root, [X0 + 1.0, 1.0, -2.2], null, '#444', { radius: 0.1, material: 'color:#555; emissive:#000; emissiveIntensity:0' }); mk('a-cylinder', root, [X0 + 1.0, 0.88, -2.2], null, '#333', { radius: 0.02, height: 0.25 });
    const lampBtn = mk('a-box', root, [X0 + 1.0, 0.79, -2.0], [0.07, 0.03, 0.07], '#c33', { class: 'interactable', 'data-target': 't-lamp', 'data-label': 'زر مصباح الطاولة' });
    const cab = mk('a-box', root, [X0 + 1.45, 0.79, -2.0], [0.28, 0.02, 0.04], '#1b1b1b', { class: 'interactable', 'data-target': 't-cable', 'data-label': 'كابل تجريبي' });
    const bask = mk('a-box', root, [X0 + 1.85, 0.8, -2.2], [0.3, 0.1, 0.3], '#8a6a3a', { class: 'interactable', 'data-target': 't-basket', 'data-label': 'سلة الأدوات' });
    mk('a-box', root, [X0 + 1.5, 1.25, -2.45], [0.6, 0.38, 0.03], '#1a1a1a'); mk('a-box', root, [X0 + 1.5, 0.98, -2.43], [0.04, 0.4, 0.03], '#222');
    const simScr = mk('a-plane', root, [X0 + 1.5, 1.25, -2.43], [0.55, 0.33], '#fff', { material: 'shader:flat; color:#0c1f3d', class: 'interactable', 'data-target': 't-ready', 'data-label': 'شاشة التجربة' });
    // two lit spots to find
    const dotH = mk('a-sphere', root, [X0 - 1.2, 2.05, -0.2], null, '#ffd479', { radius: 0.07, material: 'shader:flat; color:#ffd479', animation: 'property:scale; to:1.4 1.4 1.4; dir:alternate; dur:600; loop:true' });
    const dotD = mk('a-sphere', root, [X0, 2.35, -4.38], null, '#ffd479', { radius: 0.07, material: 'shader:flat; color:#ffd479', animation: 'property:scale; to:1.4 1.4 1.4; dir:alternate; dur:600; loop:true' });
    const mark = mk('a-ring', root, [X0 + 1.4, 0.015, -1.2], null, '#ffd479', { 'radius-inner': 0.32, 'radius-outer': 0.4, rotation: '-90 0 0', material: 'shader:flat; color:#ffd479; side:double', visible: 'false' });
    Classroom.refreshRaycaster();
    // place Hassan and the learner
    const T = people().teacher; T.object3D.position.set(X0 - 1.2, 0, -0.2); rig().x = X0; rig().z = 2.4; faceEl('teacher', X0, 2.4);
    const R = () => rig(); const yawLook = $('cam').components['look-controls'];
    const reset0 = () => { yawLook.yawObject.rotation.y = 0; yawLook.pitchObject.rotation.x = 0; }; reset0();
    UI.cine('ركن التهيئة', 'تدرّب على أدوات التحكم قبل بدء القصة'); await wait(2400); UI.cineHide(); await wait(600);
    walkEnabled(true); log('tutorial_start');
    const T7 = n => log('step_complete', { step: 'tut_' + n });
    // 1) look around: find both lit spots
    tutNote('١. أدر رأسك (اسحب بالفأرة / الإصبع) حتى ترى النقطتين المضاءتين: أ. حسن واللافتة فوق الباب');
    await new Promise(res => { const seen = {}; const iv = setInterval(() => { const cam = document.querySelector('a-scene').camera, v = new THREE.Vector3(), d = new THREE.Vector3(); cam.getWorldDirection(d); cam.getWorldPosition(v);
      [['h', dotH], ['d', dotD]].forEach(a => { const p = new THREE.Vector3(); a[1].object3D.getWorldPosition(p); p.sub(v).normalize(); if (p.dot(d) > Math.cos(0.3)) { seen[a[0]] = true; a[1].setAttribute('visible', false); } }); if (seen.h && seen.d) { clearInterval(iv); res(); } }, 200); });
    sfx('ding'); T7(1);
    // 2) walk to the table mark
    tutNote('٢. توجّه إلى علامة الوقوف أمام الطاولة (مفاتيح الحركة W A S D / اللمس على العلامة)'); mark.setAttribute('visible', true);
    await new Promise(res => { const iv = setInterval(() => { if (Math.hypot(R().x - (X0 + 1.4), R().z + 1.2) < 0.7) { clearInterval(iv); res(); } }, 150); pendingAct = null; });
    mark.setAttribute('visible', false); sfx('ding'); T7(2);
    // 3) lamp
    tutNote('٣. اضغط زر مصباح الطاولة'); await waitFor(['t-lamp']); lampTop.setAttribute('material', 'emissive', '#ffe9a0'); lampTop.setAttribute('material', 'emissiveIntensity', 1.5); sfx('click'); T7(3);
    // 4) cable into the basket (drag or tap cable then basket)
    tutNote('٤. التقط الكابل التجريبي وضعه داخل السلة (اسحبه بالفأرة / الإصبع، أو انقر عليه ثم على السلة)');
    await dragItem(cab, [X0 + 1.45, 0.79, -2.0], [X0 + 1.85, 0.86, -2.2], 't-cable', 't-basket'); sfx('plug'); T7(4);
    // 5) ready button on the simulated screen
    const ready = document.createElement('div'); tutNote('٥. المس زر «جاهز» على الشاشة التجريبية');
    await waitFor(['t-ready']); const r = await sim('شاشة تجريبية', [{ text: 'جاهز' }]); sfx('ding'); banner('تمت التجربة بنجاح', 2200); T7(5);
    // 6) help + repeat
    helpDone = false; repDone = false; tutNote('٦. اضغط زر «مساعدة» ثم زر «أعد آخر جملة» في الأعلى'); await new Promise(res => { const iv = setInterval(() => { if (helpDone && repDone) { clearInterval(iv); res(); } }, 200); });
    sfx('ding'); T7(6);
    // 7) door
    tutNote('٧. توجّه إلى باب الفصل الذكي وافتحه (انقر عليه)');
    const dh = mk('a-box', root, [X0, 1.05, -4.4], [1.1, 2.1, 0.2], '#fff', { class: 'interactable', 'data-target': 't-door', 'data-label': 'باب الفصل الذكي', material: 'opacity:0; transparent:true; depthWrite:false' }); Classroom.refreshRaycaster();
    await waitFor(['t-door']); sfx('door'); await whiteout(true); T7(7); log('tutorial_end');
    root.parentNode.removeChild(root); task(''); UI.clearSay(); helpClicks = 0;
    const T2 = people().teacher; T2.object3D.position.set(0.9, 0, 3.95); faceEl('teacher', 0.9, 3.0); rig().x = 3.8; rig().z = 4.4; reset0(); walkEnabled(false); tutText = ''; Classroom.refreshRaycaster();
    await whiteout(false);
  }
  /* drag an item (mouse/touch) to a goal, or tap it and then tap the goal */
  function dragItem(item, home, goal, idItem, idGoal) {
    return new Promise(res => {
      const sc = document.querySelector('a-scene'), ray = new THREE.Raycaster(), V2 = new THREE.Vector2(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -home[1]), hp = new THREE.Vector3();
      let drag = false, sel = false;
      const ndc = e => { const r = sc.canvas.getBoundingClientRect(); V2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(V2, sc.camera); };
      const onItem = e => { ndc(e); const m = item.getObject3D('mesh'); return m && ray.intersectObject(m, true).length > 0; };
      const fin = () => { cleanup(); item.setAttribute('position', goal.join(' ')); item.classList.remove('interactable'); res(); };
      const down = e => { if (onItem(e)) { drag = true; sel = true; e.stopImmediatePropagation(); e.preventDefault(); $('cam').setAttribute('look-controls', 'enabled', false); } };
      const move = e => { if (!drag) return; ndc(e); if (ray.ray.intersectPlane(pl, hp)) item.object3D.position.set(hp.x, home[1] + 0.05, hp.z); };
      const up = () => { if (!drag) return; drag = false; $('cam').setAttribute('look-controls', 'enabled', true); const p = item.object3D.position; if (Math.hypot(p.x - goal[0], p.z - goal[2]) < 0.25) fin(); else item.object3D.position.set(home[0], home[1], home[2]); };
      const cleanup = () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); pendingAct = null; };
      window.addEventListener('pointerdown', down, true); window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true);
      pendingAct = t => { if (t === idItem) { sel = true; item.object3D.position.y += 0.05; } else if (t === idGoal && sel) fin(); };
    });
  }
  async function jump(n) {
    n = +n; const T = people().teacher; T.object3D.position.set(1.0, 0, -3.4);
    rig().x = 3.5; rig().z = -1.5; S().mark.setAttribute('visible', false);
    S().setClock(7, 15 + n * 3);
    if (n >= 3) await scene3(); else await scene2();
  }
  async function scene1() {
    go('s1'); UI.cine('الأحد  —  الساعة 7:15 صباحاً', 'مدرسة النور الإعدادية  —  الفصل الذكي'); await wait(2800); UI.cineHide(); await wait(1000);
    Classroom.setMood('teacher', 'talk'); await L('h_s1a');
    sfx('ring', Classroom.worldPos('teacher')); Classroom.setMood('teacher', 'idle'); await wait(2100);
    await L('h_s1b'); Classroom.setMood('teacher', 'talk'); await L('h_s1c');
    task('تقدّم نحو مكتب المعلم (قف على العلامة المضيئة)'); walkEnabled(true);
    walkPath(people().teacher, [[0.9, 3.0], [0.5, 2.6], [0.5, -1.0], [1.7, -1.2]]).then(() => faceEl('teacher', 3.5, -1.5));
    S().mark.setAttribute('visible', true);
    const near = () => Math.hypot(rig().x - 3.5, rig().z + 1.5) < 0.7;
    await new Promise(res => { const iv = setInterval(() => { if (near()) { clearInterval(iv); res(); } }, 150); pendingAct = t => { if (t === 'mark') { pendingAct = null; clearInterval(iv); stepTo(3.5, -2.0, 2200).then(res); } }; });
    pendingAct = null; S().mark.setAttribute('visible', false); walkEnabled(false); log('step_complete', { step: 'reach_desk' });
    await scene2();
  }
  async function scene2() {
    go('s2'); S().setClock(7, 18); task(''); faceEl('teacher', 3.5, -1.5); Classroom.setMood('teacher', 'idle');
    glow('strip', true); setTimeout(() => glow('strip', false), 3500);
    const ch = await decide({ id: 'q1', prompt: 'الأجهزة كلها مطفأة، ومفتاح المشترك مضاء، والوقت محدود قبل الحصة الأولى. ما الخطوة الأولى؟',
      opts: [
        { key: 'a', text: 'تشغيل الحاسب وجهاز العرض فوراً لتوفير الوقت.', cons: async () => { sfx('spark', [3.3, 0.6, -4.3]); await flashSpark(); await L('h_e1'); } },
        { key: 'b', text: 'فحص التوصيلات الكهربائية والكابلات قبل تشغيل أي جهاز.', ok: true },
        { key: 'c', text: 'بدء معايرة السبورة التفاعلية مباشرةً.', cons: async () => { sfx('buzz'); Classroom.Board.draw('off'); await boardFlash(); await L('h_e2'); } }] });
    await L('h_ok1'); await scene3();
  }
  async function flashSpark() {
    const s = S(), lt = document.createElement('a-entity'); lt.setAttribute('position', '3.3 0.65 -4.2'); lt.setAttribute('light', 'type:point; color:#ffb060; intensity:2; distance:2');
    $('classroom').appendChild(lt); await wait(260); lt.setAttribute('light', 'intensity', 0.4); await wait(220); lt.parentNode.removeChild(lt);
  }
  async function boardFlash() { const f = Classroom.state.board; await wait(500); }

  /* scene 3: modelling + the four-connection check */
  async function scene3() {
    go('s3'); S().setClock(7, 20); task(''); people().teacher.__seated = false;
    walkPath(people().teacher, [[1.0, -1.2], [1.2, -3.0]], 1.2).then(() => faceEl('teacher', 3.4, -4.4)); Classroom.setMood('teacher', 'talk');
    await L('h_model'); Classroom.setMood('teacher', 'note');
    walkPath(people().teacher, [[1.2, -2.2], [0.8, -1.0], [0.8, 2.6], [0.8, 3.45]]).then(async () => { await moveEl(people().teacher, 0, 3.45, 700); sitDown('teacher', 0, 3.45, 0, 6); });
    const spots = {
      strip: { id: 'strip-switch', glow: 'strip', pt: [3.55, 0.9, -4.4], title: 'مشترك الكهرباء ومفتاحه المضاء', good: true },
      proj: { id: 'proj-cable', glow: 'proj', pt: [3.35, 0.65, -4.35], title: 'كابل طاقة جهاز العرض (بين المشترك والمقبس الجداري)', good: false },
      sig: { id: 'sig-plug', glow: 'sig', pt: [4.1, 0.25, -3.1], title: 'كابل الإشارة (HDMI) المتصل بالحاسب', good: false },
      usb: { id: 'usb-cable', glow: 'usb', pt: [0.93, 0.8, -4.34], title: 'كابل تفاعل السبورة (USB)', good: true } };
    const done = {}; ['strip', 'proj', 'sig'].forEach(k => glow(spots[k].glow, true));
    task('افحص المواضع الثلاثة المتبقية (انقر على كل موضع المضاء) ثم حدّد حالة كل منها');
    let sigFixed = false;
    while (!(done.strip && done.proj && done.sig && sigFixed)) {
      const ids = Object.values(spots).map(s => s.id).concat(['sig-plug']);
      const t = await waitFor(ids), k = Object.keys(spots).find(x => spots[x].id === t);
      log('inspect', { target: k });
      if (k === 'usb') { await lookAtPoint(spots.usb.pt, 48, 700); await sim('كابل تفاعل السبورة (USB): سليم وتم التحقق منه', [{ text: 'تمام' }]); unzoom(); continue; }
      if (done[k] && !(k === 'sig' && !sigFixed)) continue;
      await lookAtPoint(spots[k].pt, 46, 700);
      let judged = false;
      while (!judged) {
        const j = await sim(spots[k].title, [{ text: 'سليم', v: true }, { text: 'يحتاج إلى معالجة', v: false }]);
        const corr = j.v === spots[k].good; log('judgement', { target: k, expected: spots[k].good ? 'sound' : 'needs_fix', correct: corr });
        if (corr) { judged = true; sfx('ding'); done[k] = true; glow(spots[k].glow, false); }
        else { errCount.check = (errCount.check || 0) + 1; log('error', { target: k, detail: 'check_' + k, correct: false }); AudioEngine.error(); if (k === 'proj') await L('h_recheck'); }
      }
      unzoom();
      if (k === 'sig') { task('ثبّت كابل الإشارة: اسحب طرفه إلى منفذ الحاسب'); glow('sig', true); await fixSignal(); sigFixed = true; glow('sig', false); task('افحص المواضع المتبقية'); }
    }
    log('step_complete', { step: 'check_connections' }); task('');
    await scene4();
  }
  async function fixSignal() {
    const s = S(), plug = s.sigPlug, home = s.sigHome; const sc = document.querySelector('a-scene');
    await lookAtPoint([4.1, 0.25, -3.1], 46, 600);
    const port = Classroom.state.s1.hit('sig-port', 'منفذ الحاسب', [home[0], home[1], home[2]], [0.16, 0.12, 0.1]); Classroom.refreshRaycaster();
    let sel = false;
    const ray = new THREE.Raycaster(), V2 = new THREE.Vector2(), pl = new THREE.Plane(new THREE.Vector3(0, 0, 1), 3.06), hitp = new THREE.Vector3();
    const cam = () => sc.camera;
    const toPlane = e => { const r = sc.canvas.getBoundingClientRect(); V2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(V2, cam()); return ray.ray.intersectPlane(pl, hitp) ? hitp : null; };
    const pickPlug = e => { const r = sc.canvas.getBoundingClientRect(); V2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(V2, cam()); const m = plug.getObject3D('mesh'); return m && ray.intersectObject(m, true).length > 0; };
    const setSig = (x, y, z) => { plug.object3D.position.set(x, y, z); const c = new THREE.CatmullRomCurve3([new THREE.Vector3(x, y, z + 0.05), new THREE.Vector3(x - 0.05, 0.08, -2.95), new THREE.Vector3(3.9, 0.02, -3.2), new THREE.Vector3(3.88, 0.02, -3.6), new THREE.Vector3(4.05, 0.06, -3.7)], false, 'catmullrom', 0.25);
      s.sigCable.geometry.dispose(); s.sigCable.geometry = new THREE.TubeGeometry(c, 40, 0.005, 6, false); };
    const insert = () => { setSig(home[0], home[1], home[2] + 0.03); sfx('plug', home); log('step_complete', { step: 'signal_plug' }); };
    await new Promise(res => {
      let dragging = false; const lc = () => $('cam').components['look-controls'];
      const down = e => { if (pickPlug(e)) { dragging = true; sel = true; e.stopImmediatePropagation(); e.preventDefault(); $('cam').setAttribute('look-controls', 'enabled', false); } };
      const move = e => { if (!dragging) return; const p = toPlane(e); if (p) setSig(Math.max(3.7, Math.min(4.3, p.x)), Math.max(0.1, Math.min(0.6, p.y)), -3.06); };
      const up = e => { if (!dragging) return; dragging = false; $('cam').setAttribute('look-controls', 'enabled', true); const p = plug.object3D.position;
        if (Math.hypot(p.x - home[0], p.y - home[1]) < 0.07) { cleanup(); insert(); res(); } else setSig(4.08, 0.2, -3.06); };
      const clickAct = t => { if (t === 'sig-plug') { sel = true; glow('sig', true); } else if (t === 'sig-port' && sel) { cleanup(); insert(); res(); } };
      const cleanup = () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); pendingAct = null; if (port.parentNode) port.parentNode.removeChild(port); };
      window.addEventListener('pointerdown', down, true); window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true);
      pendingAct = clickAct;
    });
    unzoom(); await wait(400);
  }

  /* scene 4: q2 */
  async function scene4() {
    S().setClock(7, 25); go('s4');
    glow('proj', true); setTimeout(() => glow('proj', false), 3000);
    await decide({ id: 'q2', prompt: 'غلاف كابل طاقة جهاز العرض متآكل، والأسلاك الداخلية تكاد تظهر. ما التصرف الصحيح؟',
      opts: [
        { key: 'a', text: 'لف موضع التآكل بشريط عازل والاستمرار في التشغيل.', cons: async () => { tapeOn(true); await wait(900); sfx('buzz'); smoke(); await wait(2500); await L('h_e3'); tapeOn(false); } },
        { key: 'b', text: 'استبدال الكابل التالف بكابل سليم من خزانة الأدوات بعد إغلاق مصدر الكهرباء.', ok: true },
        { key: 'c', text: 'ترك الكابل كما هو لأن الحصة قريبة، وإبلاغ أ. حسن بعد انتهاء الحصة.', cons: async () => { faceEl('teacher', -2.9, -4.5); Classroom.setMood('teacher', 'point'); S().safetyGlow.setAttribute('material', 'opacity', 0.35); await L('h_e4'); S().safetyGlow.setAttribute('material', 'opacity', 0); Classroom.setMood('teacher', 'note'); faceEl('teacher', -3.9, 4.4); } }] });
    await L('h_ok2'); await scene5();
  }
  let tapeMesh = null, smokeEls = [];
  function tapeOn(on) {
    const r = $('classroom').object3D;
    if (on && !tapeMesh) { tapeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.07, 12), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4 })); tapeMesh.position.set(3.37, 0.72, -4.36); tapeMesh.rotation.z = 0.2; tapeMesh.rotation.x = 0.4; r.add(tapeMesh); }
    if (!on && tapeMesh) { r.remove(tapeMesh); tapeMesh = null; }
  }
  function smoke() {
    for (let i = 0; i < 6; i++) { const e = document.createElement('a-sphere'); e.setAttribute('radius', 0.05 + i * 0.012); e.setAttribute('position', '3.37 0.75 -4.3'); e.setAttribute('material', 'shader:flat; color:#9a9a9a; transparent:true; opacity:0.45');
      e.setAttribute('animation', 'property:position; to:' + (3.3 + i * 0.03) + ' ' + (1.5 + i * 0.1) + ' -4.2; dur:' + (2200 + i * 200) + '; easing:linear'); $('classroom').appendChild(e); smokeEls.push(e); setTimeout(() => e.parentNode && e.parentNode.removeChild(e), 3400); }
  }

  /* scene 5: close the source, replace the cable */
  const SW = { on: true };
  function setStrip(on) { SW.on = on; const s = S(); s.sw.setAttribute('material', 'color', on ? '#c80000' : '#3a1010'); s.sw.setAttribute('material', 'emissive', on ? '#ff1a1a' : '#000000'); s.sw.setAttribute('material', 'emissiveIntensity', on ? 1.4 : 0); s.led.setAttribute('light', 'intensity', on ? 0.5 : 0); sfx('click', [3.6, 0.9, -4.4]); log('strip_switch', { detail: on ? 'on' : 'off' }); }
  async function scene5() {
    go('s5'); S().setClock(7, 27); const s = S();
    const ph = s.hit('plug-strip', 'طرف الكابل عند المشترك', [3.4, 0.86, -4.38], [0.12, 0.1, 0.1]), pw = s.hit('plug-wall', 'طرف الكابل عند المقبس', [3.2, 0.38, -4.35], [0.12, 0.1, 0.1]);
    Classroom.refreshRaycaster();
    let stopped = false;
    task('أغلق مفتاح المشترك أولاً (انقر عليه)'); glow('strip', true);
    // 1) switch off first; touching the damaged cable while it is on is blocked
    for (;;) { const t = await waitFor(['strip-switch', 'proj-cable', 'plug-strip', 'plug-wall'], async o => {}); if (t === 'strip-switch') { setStrip(false); glow('strip', false); break; }
      log('error', { target: 'touch_live_cable', detail: 'safety_block', correct: false }); errCount.safety = (errCount.safety || 0) + 1; AudioEngine.error(); await L('h_stop'); }
    log('step_complete', { step: 'switch_off' });
    // 2) unplug both ends
    task('انزع طرفي الكابل التالف (المشترك والمقبس الجداري)'); let rem = {};
    while (!(rem.a && rem.b)) { const t = await waitFor(['plug-strip', 'plug-wall']); rem[t === 'plug-strip' ? 'a' : 'b'] = true; sfx('plug', [3.3, 0.6, -4.3]); }
    s.cable.visible = false; s.worn.object3D.visible = false; log('step_complete', { step: 'unplug' });
    // 3) cabinet: second shelf
    task('اذهب إلى خزانة الأدوات وافتحها (انقر على الخزانة)'); glow('shelf', false);
    await waitFor(['cabinet']); s.cabDoor.setAttribute('animation', 'property:rotation; to:0 -105 0; dur:600'); sfx('door', [2, 1, -4.1]); s.spare.setAttribute('visible', true); glow('shelf', true);
    task('خذ كابل الطاقة السليم من الرف الثاني'); await waitFor(['spare-cable']); s.spare.setAttribute('visible', false); glow('shelf', false); sfx('click', [2, 0.85, -4.1]); log('step_complete', { step: 'take_spare' });
    // 4) connect the new cable
    task('وصّل الكابل السليم بين المقبس الجداري والمشترك'); rem = {};
    while (!(rem.a && rem.b)) { const t = await waitFor(['plug-strip', 'plug-wall']); rem[t === 'plug-strip' ? 'a' : 'b'] = true; sfx('plug', t === 'plug-strip' ? [3.4, 0.86, -4.4] : [3.2, 0.36, -4.4]); }
    s.newCable = s.tube([[3.4, 0.86, -4.42], [3.38, 0.72, -4.38], [3.3, 0.56, -4.34], [3.22, 0.42, -4.37], [3.2, 0.35, -4.39]], '#1e1e1e', 0.0085);
    log('step_complete', { step: 'new_cable' });
    // 5) switch on again
    task('أعد فتح مفتاح المشترك'); glow('strip', true); await waitFor(['strip-switch']); setStrip(true); glow('strip', false);
    [ph, pw].forEach(e => e.parentNode && e.parentNode.removeChild(e)); task('');
    await L('h_safe'); log('step_complete', { step: 'cable_replaced' });
    await scene6();
  }

  /* scene 6: q3 start-up order */
  async function scene6() {
    go('s6'); S().setClock(7, 32); Classroom.refreshRaycaster();
    const ch = await decide({ id: 'q3', prompt: 'التوصيلات آمنة الآن. بأي تسلسل نشغّل منظومة العرض والسبورة التفاعلية؟',
      opts: [
        { key: 'a', text: 'تشغيل الحاسب وفتح برنامج السبورة مباشرةً دون تشغيل جهاز العرض أو التأكد من مصدر الإدخال.', cons: async () => { Classroom.Board.draw('off'); Classroom.Board.draw('software', null, 'pc'); sfx('boot'); await wait(2600); await L('h_e5'); Classroom.Board.draw('off', null, 'pc'); } },
        { key: 'b', text: 'تشغيل جهاز العرض والتأكد من مصدر الإدخال، ثم تشغيل الحاسب، ثم فتح برنامج السبورة بعد استقرار ظهور الصورة.', ok: true },
        { key: 'c', text: 'تشغيل جهاز العرض ثم محاولة الكتابة باللمس على السبورة قبل تشغيل الحاسب وبرنامج التفاعل.', cons: async () => { Classroom.Board.draw('blue'); sfx('boot'); await wait(1800); AudioEngine.boardTap(false); await wait(1200); await L('h_e6'); Classroom.Board.draw('off'); } }] });
    // learner performs the right sequence
    const s = S(); task('شغّل جهاز العرض بجهاز التحكم (انقر عليه)'); glow('proj', false);
    const rg = s.hit('remote', 'جهاز التحكم', [2.55, 0.8, -3.15], [0.2, 0.12, 0.28]); await waitFor(['remote']); Classroom.Board.draw('blue'); sfx('boot'); log('step_complete', { step: 'projector_on' });
    task('راجع مصدر الإدخال على السبورة (انقر على السبورة)'); await waitFor(['board']); sfx('ding'); log('step_complete', { step: 'input_source' });
    task('شغّل الحاسب (انقر على زر التشغيل في الحاسب)'); const pb = s.hit('pc-power', 'زر تشغيل الحاسب', [4.12, 0.38, -3.18], [0.14, 0.12, 0.1]); Classroom.refreshRaycaster();
    await waitFor(['pc-power']); sfx('boot'); await wait(1500); Classroom.Board.draw('desktop'); Classroom.Board.draw('desktop', null, 'pc'); log('step_complete', { step: 'pc_on' });
    task('افتح برنامج السبورة بعد ظهور سطح المكتب (انقر على الحاسب)'); await waitFor(['pc']);
    await sim('سطح المكتب', [{ html: '<b>برنامج السبورة</b>  🖱' }]); Classroom.Board.draw('software'); Classroom.Board.draw('software', null, 'pc'); sfx('ding'); log('step_complete', { step: 'software_open' });
    [rg, pb].forEach(e => e.parentNode && e.parentNode.removeChild(e)); task('');
    await L('h_ok3'); await scene7();
  }

  /* scene 7: picture check */
  async function scene7() {
    go('s7'); S().setClock(7, 42); Classroom.Board.draw('clipped'); await wait(600);
    banner('الصورة ظاهرة، لكن أطرافها خارج حدود السبورة.', 4200);
    S().safetyGlow.setAttribute('position', '0 1.6 -4.40'); S().safetyGlow.setAttribute('width', 2.7); S().safetyGlow.setAttribute('height', 1.55); S().safetyGlow.setAttribute('material', 'opacity', 0.35);
    await L('h_img'); hideBanner(); S().safetyGlow.setAttribute('material', 'opacity', 0); S().safetyGlow.setAttribute('position', '-2.9 1.7 -4.46'); S().safetyGlow.setAttribute('width', 0.9); S().safetyGlow.setAttribute('height', 1.1);
    task('افتح إعدادات العرض في الحاسب واختر الدقة المناسبة (انقر على الحاسب)');
    await waitFor(['pc']);
    for (;;) {
      const r = await sim('إعدادات العرض: الدقة', [{ html: '1024 × 768', v: 'x' }, { html: '1920 × 1080  <small>(موصى به لهذه الشاشة)</small>', v: 'ok' }, { html: '1280 × 1024', v: 'y' }]);
      log('resolution_choice', { target: r.v, expected: 'ok', correct: r.v === 'ok' });
      if (r.v === 'ok') { Classroom.Board.draw('software'); break; }
      errCount.resolution = (errCount.resolution || 0) + 1; log('error', { target: 'resolution_' + r.v, detail: 'resolution', correct: false });
      Classroom.Board.draw(r.v === 'x' ? 'stretched' : 'clipped'); await L('h_resbad'); await waitFor(['pc']);
    }
    task(''); await wait(400); await L('h_resok'); log('step_complete', { step: 'resolution' });
    await scene8();
  }

  /* scene 8: q4 */
  async function scene8() {
    go('s8'); S().setClock(7, 54);
    const ph = $('phone'); ph.innerHTML = '📱 رسالة صوتية من أ. سامي'; ph.classList.add('show'); sfx('ring', [0.5, 1.4, -2.6]);
    await L('s_msg');
    await decide({ id: 'q4', prompt: 'ردّ على رسالة أ. سامي:',
      opts: [
        { key: 'a', text: 'الموافقة على تأجيل المعايرة إلى ما بعد الحصة كما طلب المعلم.', cons: async () => { await whiteout(true); banner('بعد 20 دقيقة — أثناء الحصة', 2600); showClass(true); Classroom.Board.draw('whiteboard'); await whiteout(false);
          await wait(800); Classroom.Board.stroke([[760, 300], [900, 250], [1020, 330], [900, 440], [760, 300]], [-170, 90]); sfx('laugh'); await wait(2200); await whiteout(true); showClass(false); hideBanner(); Classroom.Board.clearInk(); Classroom.Board.draw('software'); await whiteout(false); await L('h_e7'); } },
        { key: 'b', text: 'تنفيذ المعايرة الآن لأنها تستغرق أقل من دقيقة، وإرسال رد نصي للمعلم يوضح سبب ضرورتها.', ok: true },
        { key: 'c', text: 'الاكتفاء بتكبير حجم الصورة على السبورة بدلاً من المعايرة.', cons: async () => { Classroom.Board.draw('zoomed'); await wait(900); Classroom.Board.stroke([[600, 300], [760, 330], [900, 300]], [-150, 80]); AudioEngine.boardTap(false); await wait(1500); Classroom.Board.clearInk(); Classroom.Board.draw('software'); await L('h_e8'); } }] });
    ph.innerHTML = '📱 رد نصي:<br>المعايرة تستغرق أقل من دقيقة، وبدونها لن يظهر القلم في موضع اللمس لأن جهاز العرض نُقل الأسبوع الماضي.'; await wait(1200);
    await L('s_reply'); ph.classList.remove('show'); await scene9();
  }
  function showClass(on) {
    const st = Classroom.state; const pos = [[-3.5, 1.8], [-2.1, 0.2], [2.1, 1.8], [3.5, 0.2], [-3.5, 0.2]];
    st.students.forEach(s => s.setAttribute('visible', on)); const sam = st.people.supervisor; sam.setAttribute('visible', on);
    if (on) { sam.object3D.position.set(3.0, 0, -3.0 + 0.7); sam.object3D.rotation.y = 0; }
  }

  /* scene 9: calibration */
  async function scene9() {
    go('s9'); S().setClock(7, 56); const ct = Classroom.state.calTargets, order = C.calibrationOrder;
    task('افتح أمر «معايرة السبورة» من قائمة برنامج السبورة (انقر على الحاسب)'); await waitFor(['pc']);
    await sim('برنامج السبورة', [{ text: 'تجربة الكتابة' }, { text: 'معايرة السبورة', v: 'cal' }, { text: 'خروج' }].filter(x => true));
    const showT = k => Object.keys(ct).forEach(x => { ct[x].group.setAttribute('visible', x === k); ct[x].hit.classList.toggle('interactable', x === k); }); Classroom.refreshRaycaster();
    Classroom.Board.draw('settings', { done: 0 }); let attempt = 0;
    for (let i = 0; i < 4;) {
      const k = order[i]; showT(k); task('المس مركز العلامة المضيئة (' + (i + 1) + ' من 4)');
      pendingAct = null; const t = await waitFor(['cal-' + k, 'board'], null);
      if (t === 'cal-' + k) { AudioEngine.boardTap(true); i++; Classroom.Board.draw('settings', { done: i }); }
      else { calFail++; calAttempts++; log('calibration_attempt_end', { correct: false, attempt: ++attempt }); AudioEngine.boardTap(false); UI.say('', 'المس مركز العلامة تماماً', 2500); }
    }
    calAttempts++; log('calibration_attempt_end', { correct: true, attempt: ++attempt }); showT(null); Classroom.refreshRaycaster();
    Classroom.Board.draw('calibrated'); sfx('ding'); task('ارسم خطاً تجريبياً قصيراً على السبورة (اسحب على السبورة)'); await wait(1600);
    Classroom.Board.clearInk(); Classroom.Board.draw('whiteboard');
    await drawLine(); task(''); await L('h_calok'); log('step_complete', { step: 'calibration' });
    await scene10();
  }
  function drawLine() {
    return new Promise(res => {
      const sc = document.querySelector('a-scene'), ray = new THREE.Raycaster(), V2 = new THREE.Vector2(), pl = new THREE.Plane(new THREE.Vector3(0, 0, 1), 4.385), hp = new THREE.Vector3(); const B = Classroom.Board;
      let drawing = false, pts = [], len = 0;
      const toBoard = e => { const r = sc.canvas.getBoundingClientRect(); V2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(V2, sc.camera); if (!ray.ray.intersectPlane(pl, hp)) return null;
        const u = (hp.x + 1.2) / 2.4, v = (1.6 + 0.675 - hp.y) / 1.35; if (u < 0 || u > 1 || v < 0 || v > 1) return null; return [u * B.W, v * B.H]; };
      const down = e => { const p = toBoard(e); if (!p) return; drawing = true; window.__boardDrawing = true; pts = [p]; $('cam').setAttribute('look-controls', 'enabled', false); e.stopImmediatePropagation(); };
      const move = e => { if (!drawing) return; const p = toBoard(e); if (!p) return; const q = pts[pts.length - 1]; len += Math.hypot(p[0] - q[0], p[1] - q[1]); B.stroke([q, p], [0, 0], '#111'); pts.push(p); };
      const up = () => { if (!drawing) return; drawing = false; window.__boardDrawing = false; $('cam').setAttribute('look-controls', 'enabled', true); if (len > 120) { cleanup(); res(); } };
      const cleanup = () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); };
      window.addEventListener('pointerdown', down, true); window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true);
    });
  }

  /* scene 10: close, reflection, log */
  async function scene10() {
    go('s10'); S().setClock(8, 0); showClass(true); sfx('door', [3.8, 1, 4.9]);
    await L('s_end'); faceEl('teacher', rig().x, rig().z);
    await L('h_end1'); await L('h_q');
    const ch = await new Promise(res => {
      $('choices-prompt').textContent = 'لماذا بدأنا بفحص التوصيلات قبل التشغيل، مع أن الوقت كان ضيقاً؟'; const box = $('choices-list'); box.innerHTML = '';
      [['a', 'لأن التعليمات الإدارية بالمدرسة تطلب ذلك فقط.'], ['b', 'لأن الفحص يكشف ما قد يعرض الأجهزة والتلاميذ للخطر، ويوفر وقت البحث عن سبب العطل بعد التشغيل.'], ['c', 'لأن تشغيل الأجهزة يستغرق وقتاً أطول من فحصها.']].forEach(o => {
        const b = document.createElement('button'); b.className = 'choice'; b.textContent = o[1]; b.onclick = () => { $('choices').classList.remove('show'); res(o[0]); }; box.appendChild(b); });
      $('choices').classList.add('show'); });
    reflect = ch; log('reflection', { target: ch, expected: 'b', correct: ch === 'b' }); await L(ch === 'b' ? 'h_rok' : 'h_rbad');
    await finish();
  }
  async function finish() {
    go('done'); log('session_end'); UI.clearSay(); walkEnabled(false);
    UI.cine('تمت مهمة اليوم الأول بنجاح', 'غداً — الإثنين: زيارة موجهة العلوم للفصل الذكي'); await wait(3600);
    UI.cineHide(); UI.summary(Object.assign(Logger.summary(), {})); const tb = $('sum-table');
    [['نقرات المساعدة', helpClicks], ['إجابة سؤال التأمل', reflect || '-']].forEach(r => { const tr = document.createElement('tr'); tr.innerHTML = '<th></th><td></td>'; tr.children[0].textContent = r[0]; tr.children[1].textContent = r[1]; tb.appendChild(tr); });
    UI.show('end'); if (document.pointerLockElement) document.exitPointerLock();
  }

  /* ---------- session controls ---------- */
  function pause(on) {
    paused = on; $('pause-ov').classList.toggle('show', on); log(on ? 'pause' : 'resume');
    media.forEach(m => { try { if (on) { if (!m.paused) { m.__wasPlaying = true; m.pause(); } } else if (m.__wasPlaying) { m.__wasPlaying = false; m.play(); } } catch (e) {} });
    try { on ? speechSynthesis.pause() : speechSynthesis.resume(); } catch (e) {}
    walkEnabled(!on && (state === 's1'));
  }
  function help() { helpClicks++; helpDone = true; log('help_click'); UI.say('المهمة', taskText || 'اتخذ القرار المناسب من الخيارات المعروضة.', 6000); }
  function repeat() { repDone = true; if (state === 'tut') { log('repeat_instruction'); UI.say('المهمة', tutText, 5000); if (tutId) tutVoice(tutId); return; } if (speaking || !lastLine) return; log('repeat_line', { target: lastLine }); const ln = C.LINES[lastLine], k = WHOKEY[ln[0]]; speaking = true; UI.line(ln[0], ln[1], { id: lastLine, pos: (() => { try { return Classroom.worldPos(k); } catch (e) { return null; } })() }).then(() => speaking = false); }
  document.addEventListener('DOMContentLoaded', () => {
    $('btn-help').onclick = help; $('btn-repeat').onclick = repeat; $('btn-pause').onclick = () => pause(true); $('btn-resume').onclick = () => pause(false);
    $('btn-restart').onclick = () => { if (confirm('إعادة الموقف من البداية؟')) location.reload(); }; $('btn-menu').onclick = () => { if (confirm('العودة إلى القائمة الرئيسة؟ سيُحفظ سجل الجلسة تلقائياً.')) location.reload(); };
    $('vol').oninput = e => { const v = +e.target.value; media.forEach(m => { m.volume = v; }); window.__vol = v; try { UI.setMuted(v === 0); } catch (x) {} };
  });
  return { begin, state: () => state };
})();
