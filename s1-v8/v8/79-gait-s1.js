/* Procedural walk for the Rocketbox rigs (Hassan / Sami).
   The retargeted walk clip kept the feet 14-30 cm above the floor and moved them without
   moving the body, so the character glided and hovered. This replaces it with a planted-foot
   gait: every foot is anchored in world space while it is on the ground and is moved with a
   two-bone IK solve, so the soles stay on the floor plane at every speed and every stop.
   Upper body keeps the normal clips (idle/talk); arms swing on top of them. */
(function () {
  const T = window.THREE; if (!T) return;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const smooth = u => u * u * (3 - 2 * u);
  const V3 = () => new T.Vector3(), QT = () => new T.Quaternion();

  const DEF = {
    cadence: 2.0,      // steps per second
    swingTime: 0.34,    // seconds a foot is in the air
    maxStep: 0.78,      // longest step length (m)
    minStep: 0.26,
    stepAhead: 0.45,     // fraction of step length the foot is planted ahead of the hip
    spread: 0.085,      // half distance between the feet
    lift: 0.075,        // swing clearance (m)
    drop: 0.05,        // pelvis drop while walking (knee bend, m)
    bob: 0.03,         // body bob (m)
    sway: 0.02,         // lateral body sway (m)
    lean: 0.03,        // forward lean (rad)
    armSwing: 0.38,     // shoulder swing (rad)
    armBend: 0.16,      // elbow bend while walking (rad)
    pelvisYaw: 0.07,    // pelvis counter-rotation (rad)
    weightIn: 0.16,     // seconds to blend into the gait
    weightOut: 0.22,    // seconds to blend out
    kneeOut: 0.12,      // knee points slightly outward
    seatHip: 0.032,     // pelvis bone above the chair seat surface
    seatReach: 0.40     // ankle distance in front of the hip while seated
  };

  function boneOf(A, n) { return A.bones[n]; }

  // rotate bone `b` so the direction to its child matches `dir` (world space)
  let palmOffRef = null;   // palm-to-bone offset of the approved (teacher) hand mesh
  function aim(A, b, child, dir, out) {
    const p = b.getWorldPosition(V3()), c = child.getWorldPosition(V3());
    const cur = c.sub(p).normalize();
    if (cur.lengthSq() < 1e-8 || dir.lengthSq() < 1e-8) return;
    const q = QT().setFromUnitVectors(cur, dir.clone().normalize());
    const pw = b.parent.getWorldQuaternion(QT());
    const m = pw.clone().invert().multiply(q).multiply(pw);
    b.quaternion.premultiply(m);
    b.updateMatrixWorld(true);
  }
  function setWorldQuat(b, qw) {
    const pw = b.parent.getWorldQuaternion(QT()).invert();
    b.quaternion.copy(pw.multiply(qw));
    b.updateMatrixWorld(true);
  }

  function attach(A) {
    if (A.gait || !A.bones.Bip01_L_Thigh) return null;
    const B = A.bones;
    const need = ['Bip01_Pelvis', 'Bip01_L_Thigh', 'Bip01_L_Calf', 'Bip01_L_Foot', 'Bip01_R_Thigh', 'Bip01_R_Calf', 'Bip01_R_Foot', 'Bip01_L_Toe0', 'Bip01_R_Toe0', 'Bip01_L_UpperArm', 'Bip01_R_UpperArm', 'Bip01_L_Forearm', 'Bip01_R_Forearm'];
    if (need.some(n => !B[n])) return null;

    A.root.updateMatrixWorld(true);
    const g = A.gait = {
      w: 0, t: 0, lastStep: -9, side: 0, cfg: Object.assign({}, DEF),
      feet: {}, sole: 0, ankleH: 0.118, L: {}, qFlat: {}, lastPos: null, lastSpeed: 0, started: false
    };
    // leg lengths + foot geometry from the current (rest/idle) pose
    ['L', 'R'].forEach(s => {
      const th = B['Bip01_' + s + '_Thigh'], ca = B['Bip01_' + s + '_Calf'], ft = B['Bip01_' + s + '_Foot'];
      g.L[s] = { thigh: th.getWorldPosition(V3()).distanceTo(ca.getWorldPosition(V3())),
        calf: ca.getWorldPosition(V3()).distanceTo(ft.getWorldPosition(V3())) };
      const ua = B['Bip01_' + s + '_UpperArm'], fa = B['Bip01_' + s + '_Forearm'], hd = B['Bip01_' + s + '_Hand'];
      if (ua && fa && hd) { g.L[s].armUp = ua.getWorldPosition(V3()).distanceTo(fa.getWorldPosition(V3())); g.L[s].armLo = fa.getWorldPosition(V3()).distanceTo(hd.getWorldPosition(V3())); }
      const bodyQ = A.el.object3D.getWorldQuaternion(QT());
      g.qFlat[s] = bodyQ.clone().invert().multiply(ft.getWorldQuaternion(QT()));
      const fp = ft.getWorldPosition(V3());
      g.feet[s] = { planted: fp.clone(), pos: fp.clone(), state: 'plant', u: 0, from: fp.clone(), to: fp.clone() };
      const hdB = B['Bip01_' + s + '_Hand'];
      if (hdB) {
        const rt = new T.Vector3(1, 0, 0).applyQuaternion(bodyQ).normalize();
        g.handRest = g.handRest || {};
        g.handRest[s] = { q: hdB.getWorldQuaternion(QT()).clone(), palm: rt.clone() };
        const fb = Object.keys(B).filter(n => new RegExp('Bip01_' + s + '_(Finger|Thumb)').test(n));
        g.fingerRest = g.fingerRest || {};
        g.fingerRest[s] = fb.map(n => ({ b: B[n], q: B[n].quaternion.clone() }));
        const chains = [];
        for (let k = 0; k <= 4; k++) {
          const nm = ['Bip01_' + s + '_Finger' + k, 'Bip01_' + s + '_Finger' + k + '1', 'Bip01_' + s + '_Finger' + k + '2'].filter(n => B[n]);
          if (!nm.length) continue;
          chains.push({ thumb: k === 0, b: nm.map(n => B[n]), q0: nm.map(n => B[n].quaternion.clone()),
            theta: (k === 0 ? [0.06, 0.10, 0.08] : [0.10, 0.16, 0.10]) });
        }
        g.fingerChains = g.fingerChains || {};
        g.fingerChains[s] = chains;
        g.handDrop = g.handDrop || {}; g.handDrop[s] = undefined;
        const fOnly = Object.keys(B).filter(n => new RegExp('Bip01_' + s + '_Finger').test(n));
        if (fOnly.length) {
          const acc = new T.Vector3();
          fOnly.forEach(n => acc.add(B[n].getWorldPosition(V3())));
          acc.multiplyScalar(1 / fOnly.length).sub(hdB.getWorldPosition(V3()));
          if (acc.lengthSq() > 1e-8) g.handRest[s].fingers = acc.normalize();
        }
        // palm axis measured from this model's own bones: finger direction crossed with index->pinky across the knuckles
        const iT = B['Bip01_' + s + '_Finger12'], pT = B['Bip01_' + s + '_Finger42'];
        const mB = B['Bip01_' + s + '_Finger2'], mT = B['Bip01_' + s + '_Finger22'];
        if (iT && pT && mB && mT) {
          const fdir = mT.getWorldPosition(V3()).sub(mB.getWorldPosition(V3())).normalize();
          const across = pT.getWorldPosition(V3()).sub(iT.getWorldPosition(V3())).normalize();
          const pn = new T.Vector3().crossVectors(fdir, across).normalize();
          const inward = A.el.object3D.getWorldPosition(V3()).sub(hdB.getWorldPosition(V3())); inward.y = 0;
          if (inward.lengthSq() > 1e-6 && pn.dot(inward.normalize()) < 0) pn.negate();
          g.handRest[s].palmN = pn.clone();
          // palm thickness for this model: how far the palm surface sits from the hand bone along the palm axis
          if (A.sk && A.sk.geometry && A.sk.skeleton) {
            const geo = A.sk.geometry, pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
            const hIdx = A.sk.skeleton.bones.findIndex(b => b.name === 'Bip01_' + s + '_Hand');
            if (hIdx >= 0) {
              const hp = hdB.getWorldPosition(V3());
              let pt = 0, nv = 0; const vv = V3();
              for (let i = 0; i < pos.count; i++) {
                let best = 0, bi = -1;
                for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bi = si.getComponent(i, k); } }
                if (bi !== hIdx) continue;
                vv.fromBufferAttribute(pos, i); A.sk.applyBoneTransform(i, vv); A.sk.localToWorld(vv);
                const d = vv.sub(hp).dot(pn);
                if (d > pt) pt = d;
                nv++;
              }
              if (nv) {
                g.handRest[s].palmThick = pt;
                const ds = [];
                for (let i = 0; i < pos.count; i++) {
                  let best = 0, bi = -1;
                  for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bi = si.getComponent(i, k); } }
                  if (bi !== hIdx) continue;
                  vv.fromBufferAttribute(pos, i); A.sk.applyBoneTransform(i, vv); A.sk.localToWorld(vv);
                  ds.push(vv.sub(hp).dot(pn));
                }
                ds.sort((a, b) => a - b);
                const p90 = ds[Math.floor(ds.length * 0.9)] || 0;
                g.palmOff = g.palmOff || {};
                g.palmOff[s] = p90;
                if (A.key === 'teacher' && palmOffRef === null) palmOffRef = p90;
                console.log('PALMOFF', A.key, s, +p90.toFixed(3), 'nv', nv);
              }
            }
          }
        }
      }
    });
    // lowest vertex of the skinned mesh in this pose -> sole offset under the ankle
    let minY = 1e9;
    if (A.sk) {
      const v = V3(), pos = A.sk.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); A.sk.applyBoneTransform(i, v); A.sk.localToWorld(v); if (v.y < minY) minY = v.y; }
    }
    // shoe vertices: every vertex low enough to be part of a foot (checked against the floor each frame)
    g.footVerts = [];
    if (A.sk) {
      const v = V3(), pos = A.sk.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); A.sk.localToWorld(v); if (v.y < 0.26) g.footVerts.push(i); }
    }
    // thigh radius (top of the thigh above the bone), measured once on the clean standing pose
    ['L', 'R'].forEach(s2 => {
      const th = B['Bip01_' + s2 + '_Thigh'], ca = B['Bip01_' + s2 + '_Calf'];
      const a0 = th.getWorldPosition(V3()).clone(), a1 = ca.getWorldPosition(V3()).clone();
      const ax = a1.clone().sub(a0), L = ax.length(); ax.normalize();
      const handP = B['Bip01_' + s2 + '_Hand'].getWorldPosition(V3()).clone();
      let r = 0;
      if (A.sk) {
        const v = V3(), pos = A.sk.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i); A.sk.applyBoneTransform(i, v); A.sk.localToWorld(v);
          if (handP.distanceTo(v) < 0.18) continue;
          const rel = v.clone().sub(a0); const t = rel.dot(ax);
          if (t < L * 0.25 || t > L * 0.75) continue;
          const perp = rel.clone().sub(ax.clone().multiplyScalar(t)).length();
          if (perp < 0.14 && perp > r) r = perp;
        }
      }
      g.thighR = g.thighR || {};
      g.thighR[s2] = (r > 0.03) ? r : 0.08;
    });
    const ankleY = B['Bip01_L_Foot'].getWorldPosition(V3()).y;
    g.sole = isFinite(minY) ? (ankleY - minY) : 0.118;   // ankle height above the sole
    g.ankleH = g.sole;
    g.hipY = B['Bip01_L_Thigh'].getWorldPosition(V3()).y;
    return g;
  }

  /* drop the whole model until the lowest shoe vertex touches the floor plane (y = 0) */
  function groundClamp(A) {
    const g = A.gait; if (!g || !g.footVerts || !g.footVerts.length || !A.sk) return 0;
    A.root.updateMatrixWorld(true);
    const v = V3(), pos = A.sk.geometry.attributes.position; let minY = 1e9;
    for (let k = 0; k < g.footVerts.length; k++) { v.fromBufferAttribute(pos, g.footVerts[k]); A.sk.applyBoneTransform(g.footVerts[k], v); A.sk.localToWorld(v); if (v.y < minY) minY = v.y; }
    if (minY > 1e8) return 0;
    const off = -minY;
    A.root.position.y += off;
    A.root.updateMatrixWorld(true);
    return off;
  }

  /* one step of the gait.
     opts: { speed, yaw, pos (entity world position), fwd, right, dt } */
  function update(A, dt, opts) {
    const g = A.gait; if (!g) return;
    const c = g.cfg, B = A.bones;
    const speed = Math.max(0, opts.speed || 0);
    const moving = speed > 0.12;
    const fwd = opts.fwd.clone().setY(0).normalize(), right = opts.right.clone().setY(0).normalize();
    const body = opts.pos.clone();
    g.t += dt;

    // ---- blend weight
    const target = moving ? 1 : 0;
    const rate = 1 / (moving ? c.weightIn : c.weightOut);
    g.w += clamp(target - g.w, -rate * dt, rate * dt);
    const seatedNow = !!A.el.__seated || A.c.stand === false;
    if (!seatedNow) g.seatW = 0;
    if (g.w <= 0 && !moving) { g.w = 0; g.feet.L.state = 'plant'; g.feet.R.state = 'plant'; if (!seatedNow) groundClamp(A); return; }

    const stepLen = clamp(speed / c.cadence, c.minStep, c.maxStep);
    const stride = moving ? stepLen * c.stepAhead : 0;

    // ---- step triggers: one foot at a time, always the rear one
    const hipY = B['Bip01_L_Thigh'].getWorldPosition(V3()).y;
    const maxH = Math.sqrt(Math.max(0.04, Math.pow(g.L.L.thigh + g.L.L.calf - 0.03, 2) - Math.pow(hipY - g.ankleH, 2)));
    if (moving) {
      const L = g.feet.L, R = g.feet.R;
      if (L.state !== 'swing' && R.state !== 'swing') {
        const alongL = L.planted.clone().sub(body).dot(fwd), alongR = R.planted.clone().sub(body).dot(fwd);
        const rear = alongL < alongR ? 'L' : 'R';
        const rearAlong = Math.min(alongL, alongR);
        const since = g.t - g.lastStep;
        let pick = null;
        if (!g.started) { g.started = true; pick = rear; }
        else if (since > c.swingTime * 0.45 && rearAlong < -Math.min(stepLen * 0.3, maxH * 0.8)) pick = rear;
        if (pick) {
          const f = g.feet[pick];
          f.state = 'swing'; f.u = 0; f.from.copy(f.planted);
          const land = body.clone().addScaledVector(fwd, speed * c.swingTime);
          const ahead = Math.min(stepLen * 0.45, maxH * 0.92);
          const to = land.addScaledVector(fwd, ahead).addScaledVector(right, pick === 'L' ? -c.spread : c.spread);
          to.y = g.ankleH; f.to.copy(to);
          g.lastStep = g.t;
        }
      }
    } else {
      ['L', 'R'].forEach(s2 => {
        const f = g.feet[s2];
        if (f.state === 'swing') { const home = body.clone().addScaledVector(right, s2 === 'L' ? -c.spread : c.spread); home.y = g.ankleH; f.to.copy(home); }
      });
    }

    // ---- foot positions
    ['L', 'R'].forEach(s => {
      const f = g.feet[s];
      if (f.state === 'swing') {
        f.u = clamp(f.u + dt / c.swingTime, 0, 1);
        const u = smooth(f.u);
        f.pos.copy(f.from).lerp(f.to, u);
        f.pos.y = g.ankleH + Math.sin(Math.PI * clamp(f.u, 0, 1)) * c.lift * (0.55 + 0.45 * Math.min(1, speed / 1.2));
        if (f.u >= 1) { f.state = 'plant'; f.planted.copy(f.to); f.planted.y = g.ankleH; f.pos.copy(f.planted); }
      } else {
        f.pos.copy(f.planted);
      }
    });

    // ---- body: bob, sway, lean (applied on the model root, IK keeps the feet down)
    const cyc = Math.min(g.feet.L.state === 'swing' ? g.feet.L.u : 1, 1);
    const phase = (g.t * c.cadence * Math.PI);
    const bobY = moving ? -c.drop + c.bob * Math.cos(2 * phase) : 0;
    const swayX = moving ? c.sway * Math.sin(phase) * g.w : 0;
    A.root.position.set(swayX * (opts.right.x), bobY * g.w, swayX * (opts.right.z));

    // torso lean + pelvis counter rotation, applied after the mixer pose is in place
    const yawQ = QT().setFromAxisAngle(new T.Vector3(0, 1, 0), c.pelvisYaw * Math.sin(phase) * g.w);
    const leanQ = QT().setFromAxisAngle(right, c.lean * g.w);
    addLocal(B['Bip01_Pelvis'], yawQ);
    addLocal(B['Bip01_Spine'], leanQ);

    // arms swing opposite to the legs
    const swing = Math.sin(phase) * c.armSwing * g.w;
    addLocal(B['Bip01_L_UpperArm'], QT().setFromAxisAngle(right, swing));
    addLocal(B['Bip01_R_UpperArm'], QT().setFromAxisAngle(right, -swing));
    addLocal(B['Bip01_L_Forearm'], QT().setFromAxisAngle(right, -Math.abs(swing) * 0.5 - c.armBend * g.w));
    addLocal(B['Bip01_R_Forearm'], QT().setFromAxisAngle(right, -Math.abs(swing) * 0.5 - c.armBend * g.w));

    A.root.updateMatrixWorld(true);

    // ---- leg IK
    ['L', 'R'].forEach(s => {
      const th = B['Bip01_' + s + '_Thigh'], ca = B['Bip01_' + s + '_Calf'], ft = B['Bip01_' + s + '_Foot'];
      const saved = [th.quaternion.clone(), ca.quaternion.clone(), ft.quaternion.clone()];
      const hip = th.getWorldPosition(V3());
      const ankle = g.feet[s].pos.clone();
      // keep the ankle target inside the leg's reach: slide it horizontally instead of letting the foot hover
      {
        const rel = ankle.clone().sub(hip);
        const horiz = Math.hypot(rel.x, rel.z);
        const maxHoriz = Math.sqrt(Math.max(0.0004, Math.pow(g.L[s].thigh + g.L[s].calf - 0.02, 2) - rel.y * rel.y));
        if (horiz > maxHoriz && horiz > 1e-6) { const k = maxHoriz / horiz; ankle.x = hip.x + rel.x * k; ankle.z = hip.z + rel.z * k; }
      }
      const d = hip.distanceTo(ankle);
      const l1 = g.L[s].thigh, l2 = g.L[s].calf;
      const dc = clamp(d, Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.004);
      const dir = ankle.clone().sub(hip).normalize();
      // knee bends forward: build the bend plane from the leg direction and the body side axis
      const side = right.clone().multiplyScalar(s === 'L' ? 1 : -1);
      let axis = new T.Vector3().crossVectors(dir, side);
      if (axis.lengthSq() < 1e-6) axis.set(0, 0, 1);
      axis.normalize();
      const perp = new T.Vector3().crossVectors(axis, dir).normalize();
      if (perp.dot(fwd) < 0) perp.negate();
      const cosT = clamp((l1 * l1 + dc * dc - l2 * l2) / (2 * l1 * dc), -1, 1);
      const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
      const thighDir = dir.clone().multiplyScalar(cosT).add(perp.clone().multiplyScalar(sinT)).normalize();
      if (window.__gaitDbg) window.__gaitDbg.push({ s, hip: hip.toArray().map(v => +v.toFixed(3)), target: ankle.toArray().map(v => +v.toFixed(3)), d: +d.toFixed(3), dir: dir.toArray().map(v => +v.toFixed(2)), thigh: thighDir.toArray().map(v => +v.toFixed(2)) });
      const ankle2 = hip.clone().add(dir.clone().multiplyScalar(dc));   // reachable ankle (clamped distance)
      const knee = hip.clone().add(thighDir.clone().multiplyScalar(l1));
      aim(A, th, ca, thighDir);
      aim(A, ca, ft, ankle2.clone().sub(knee).normalize());
      // foot: keep the sole flat on the floor, toe slightly down while landing/lifting
      const bodyQ = A.el.object3D.getWorldQuaternion(QT());
      let pitch = 0;
      const f = g.feet[s];
      if (f.state === 'swing') { const u = f.u; pitch = (u < 0.5 ? -0.22 * Math.sin(Math.PI * u * 2) * 0.6 : 0.18 * Math.sin(Math.PI * (u - 0.5) * 2)); }
      const qFoot = bodyQ.clone().multiply(g.qFlat[s]).multiply(QT().setFromAxisAngle(new T.Vector3(1, 0, 0), pitch * g.w));
      setWorldQuat(ft, qFoot);
      // blend the solved pose back in by weight
      const w = g.w;
      const solved = [th.quaternion.clone(), ca.quaternion.clone(), ft.quaternion.clone()];
      [th, ca, ft].forEach((b, i) => { b.quaternion.copy(saved[i].clone().slerp(solved[i], w)); });
      th.updateMatrixWorld(true); ca.updateMatrixWorld(true); ft.updateMatrixWorld(true);
    });
    A.root.updateMatrixWorld(true);
    if (!seatedNow) groundClamp(A);
  }

  // additive rotation in the bone's current parent frame
  function addLocal(b, dq) {
    if (!b) return;
    const pw = b.parent.getWorldQuaternion(QT());
    const m = pw.clone().invert().multiply(dq).multiply(pw);
    b.quaternion.premultiply(m);
    b.updateMatrixWorld(true);
  }


  /* seated pose: built with IK from the chair, not from the baked sit clip.
     hips on the seat, thighs horizontal and parallel, shins vertical, feet flat and forward,
     torso upright, hands resting on the thighs. */
  function seated(A, dt, opts) {
    const g = A.gait; if (!g || !A.bones.Bip01_L_Thigh) return;
    const c = g.cfg, B = A.bones;
    const fwd = opts.fwd.clone().setY(0).normalize(), right = opts.right.clone().setY(0).normalize();
    const seat = opts.seat || null;
    const seatTop = (seat && seat.top != null) ? seat.top : 0.475;
    const pelTarget = seatTop + c.seatHip;         // pelvis bone just above the seat surface
    g.seatW = Math.min(1, (g.seatW || 0) + Math.max(dt, 0.05) * 3);   // dt floor: settles even at low frame rates
    A.root.updateMatrixWorld(true);

    // ---- hips over the seat centre, at seat height
    const pelV = B['Bip01_Pelvis'].getWorldPosition(V3());
    const dy = pelTarget - pelV.y;
    if (Math.abs(dy) > 0.0015) { A.root.position.y += dy; A.root.updateMatrixWorld(true); }
    if (seat && seat.x != null) {
      const ex = seat.x - pelV.x, ez = seat.z - pelV.z, dist = Math.hypot(ex, ez);
      if (dist > 0.004) {
        const bodyQ = A.el.object3D.getWorldQuaternion(QT());
        const d = new T.Vector3(ex, 0, ez).applyQuaternion(bodyQ.clone().invert());
        A.root.position.x += d.x; A.root.position.z += d.z;
        A.root.updateMatrixWorld(true);
      }
    }

    // ---- torso upright: bring the pelvis->neck axis back to vertical
    {
      const pel = B['Bip01_Pelvis'].getWorldPosition(V3()), nk = B['Bip01_Neck'].getWorldPosition(V3());
      const axis = nk.clone().sub(pel).normalize();
      const q = QT().setFromUnitVectors(axis, new T.Vector3(0, 1, 0));
      // then lean the whole torso back a few degrees so the back rests on the backrest
      const lean = QT().setFromAxisAngle(right, 0.07);
      const upright = lean.multiply(q).slerp(QT().identity(), 1 - g.seatW);
      addLocal(B['Bip01_Spine'], upright);
      A.root.updateMatrixWorld(true);
    }

    // ---- legs: thigh horizontal forward, shin vertical, foot flat
    const solveLegs = (ankleY) => ['L', 'R'].forEach(s2 => {
      const th = B['Bip01_' + s2 + '_Thigh'], ca = B['Bip01_' + s2 + '_Calf'], ft = B['Bip01_' + s2 + '_Foot'];
      const sideSign = (s2 === 'L') ? -1 : 1;
      const saved = [th.quaternion.clone(), ca.quaternion.clone(), ft.quaternion.clone()];
      const hip = th.getWorldPosition(V3());
      // knee a little wider than the hip (knees apart, feet under them), thigh length kept exact
      const kneeY = ankleY + g.L[s2].calf;                            // shin exactly vertical
      const dy = hip.y - kneeY;
      const h = Math.sqrt(Math.max(0.04, g.L[s2].thigh * g.L[s2].thigh - dy * dy));
      const kdir = fwd.clone().addScaledVector(right, sideSign * 0.16).normalize();
      const knee = hip.clone().addScaledVector(kdir, h); knee.y = kneeY;
      const ankle = knee.clone(); ankle.y = ankleY;
      aim(A, th, ca, knee.clone().sub(hip).normalize());
      aim(A, ca, ft, ankle.clone().sub(knee).normalize());
      const bodyQ = A.el.object3D.getWorldQuaternion(QT());
      setWorldQuat(ft, bodyQ.clone().multiply(g.qFlat[s2]));
      const solved = [th.quaternion.clone(), ca.quaternion.clone(), ft.quaternion.clone()];
      [th, ca, ft].forEach((b, i) => { b.quaternion.copy(saved[i].clone().slerp(solved[i], g.seatW)); b.updateMatrixWorld(true); });
    });
    // ankle height above the floor for a flat foot: 0.109 m, measured from the shoe geometry of
    // both Rocketbox models (the attach-time probe value is pose-dependent, so the seated pose
    // uses the measured constant; the frame report shows the resulting sole).
    solveLegs(0.109);

    // ---- arms: hands resting on the thighs, elbows out and slightly back
    ['L', 'R'].forEach(s2 => {
      const ua = B['Bip01_' + s2 + '_UpperArm'], fa = B['Bip01_' + s2 + '_Forearm'], hd = B['Bip01_' + s2 + '_Hand'];
      if (!ua || !fa || !hd || !g.L[s2].armUp) return;
      const saved = [ua.quaternion.clone(), fa.quaternion.clone(), hd.quaternion.clone()];
      const sh = ua.getWorldPosition(V3());
      const sideSign = (s2 === 'L') ? -1 : 1;   // +right axis is the body's right; the L hand lies toward -right
      const lap = (A.key === 'supervisor');     // Sami rests his hands in his lap, below the desk line
      // wrist target: on top of the thigh, a little forward of the hip
      const thY = B['Bip01_' + s2 + '_Thigh'].getWorldPosition(new T.Vector3()).y;
      const surf = thY + 0.078;   // trouser surface above the thigh bone (measured on both models)
      // wrist sits above the thigh's own axis at mid-thigh, so the hand lands on the trouser surface
      const thB = B['Bip01_' + s2 + '_Thigh'].getWorldPosition(new T.Vector3());
      const caB = B['Bip01_' + s2 + '_Calf'].getWorldPosition(new T.Vector3());
      const thMid = thB.clone().lerp(caB, 0.42);
      const outW = new T.Vector3(thMid.x - pelV.x, 0, thMid.z - pelV.z);
      if (outW.lengthSq() > 1e-6) thMid.add(outW.normalize().multiplyScalar(0.040));
      const drop = (g.handDrop && g.handDrop[s2]) || 0;
      const pThick = (g.handRest[s2] && g.handRest[s2].palmThick) || 0.010;
      const myOff = (g.palmOff && g.palmOff[s2]) || 0;
      const corr = (A.key !== 'teacher' && palmOffRef !== null && myOff > palmOffRef) ? -(myOff - palmOffRef) : 0;
      let wrist = new T.Vector3(thMid.x, surf + pThick - 0.014 + corr + drop, thMid.z);
      if (lap) {
        // forearms down at the sides, hands low in the lap between the thighs
        wrist = pelV.clone().addScaledVector(fwd, 0.205).addScaledVector(right, sideSign * 0.095);
        wrist.y = 0.618;
      }
      const l1 = g.L[s2].armUp, l2 = g.L[s2].armLo;
      const d = sh.distanceTo(wrist);
      const dc = clamp(d, Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.006);
      const dir = wrist.clone().sub(sh).normalize();
      const hint = right.clone().multiplyScalar(sideSign * 1.4).addScaledVector(fwd, -0.05).normalize();
      let ax = new T.Vector3().crossVectors(dir, hint); if (ax.lengthSq() < 1e-6) ax.set(0, 0, 1); ax.normalize();
      const perp = new T.Vector3().crossVectors(ax, dir).normalize();
      if (perp.dot(hint) < 0) perp.negate();
      const cosT = clamp((l1 * l1 + dc * dc - l2 * l2) / (2 * l1 * dc), -1, 1);
      const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
      const upDir = dir.clone().multiplyScalar(cosT).add(perp.clone().multiplyScalar(sinT)).normalize();
      const elbow = sh.clone().addScaledVector(upDir, l1);
      const wr2 = sh.clone().addScaledVector(dir, dc);
      aim(A, ua, fa, upDir);
      aim(A, fa, hd, wr2.clone().sub(elbow).normalize());
      const hr = g.handRest && g.handRest[s2];
      const palmDown = new T.Vector3(0, -1, 0);
      let handF = null;
      if (hr) {
        const qi = hr.q.clone().invert();
        const fW0 = hr.fingers || new T.Vector3(0, -1, 0);
        const fL = fW0.clone().applyQuaternion(qi).normalize();
        const nL = (hr.palmN || hr.palm).clone().applyQuaternion(qi).normalize();
        const thDir = caB.clone().sub(thB); thDir.y = 0;
        if (thDir.lengthSq() < 1e-6) thDir.copy(fwd); thDir.normalize();
        const dirH = thDir;
        const foreDir = wr2.clone().sub(elbow).normalize();
        const fW = foreDir.clone().lerp(dirH, 0.60).normalize();
        fW.y = Math.min(fW.y, -0.12); fW.normalize();
        const nW = new T.Vector3(0, -1, 0);   // palm down in world, both sides; the palm axis itself is measured per model
        const nLn = nL.clone().normalize();
        const fLn = fL.clone().addScaledVector(nLn, -fL.dot(nLn)).normalize();
        const nWn = nW.clone().normalize();
        const fWn = fW.clone().addScaledVector(nWn, -fW.dot(nWn)).normalize();
        const A4 = new T.Matrix4().makeBasis(fLn, nLn, new T.Vector3().crossVectors(fLn, nLn));
        const B4 = new T.Matrix4().makeBasis(fWn, nWn, new T.Vector3().crossVectors(fWn, nWn));
        setWorldQuat(hd, new T.Quaternion().setFromRotationMatrix(B4.multiply(A4.transpose())));
        handF = fWn.clone();
      }
      const solved = [ua.quaternion.clone(), fa.quaternion.clone(), hd.quaternion.clone()];
      [ua, fa, hd].forEach((b, i) => { b.quaternion.copy(saved[i].clone().slerp(solved[i], g.seatW)); b.updateMatrixWorld(true); });
      // relaxed resting hand: progressive curl toward the palm, fingers brought together, thumb along the thigh
      if (g.fingerChains && g.fingerChains[s2] && handF && g.seatW > 0.001) {
        const aK = new T.Vector3().crossVectors(handF, palmDown).normalize();
        const handPos = hd.getWorldPosition(new T.Vector3());
        const w = g.seatW;
        g.fingerChains[s2].forEach(ch => {
          const p0 = ch.b[0].getWorldPosition(new T.Vector3());
          const pT = ch.b[ch.b.length - 1].getWorldPosition(new T.Vector3());
          const axis = ch.thumb ? new T.Vector3().crossVectors(pT.sub(p0).normalize(), palmDown).normalize() : aK.clone();
          const o = p0.clone().sub(handPos).dot(aK);
          const phi = ch.thumb ? 0 : clamp(Math.atan2(o, 0.085) * 0.55, -0.45, 0.45) * w;
          // M14's idle clip holds the fingers closed; the desk pose keeps only a light curl
          ch.b.forEach((bone, j) => {
            const pq = bone.parent.getWorldQuaternion(new T.Quaternion()).invert();
            const q = new T.Quaternion().setFromAxisAngle(axis.clone().applyQuaternion(pq).normalize(), ch.theta[j] * w);
            if (j === 0 && phi) q.premultiply(new T.Quaternion().setFromAxisAngle(palmDown.clone().applyQuaternion(pq).normalize(), phi));
            bone.quaternion.copy(q.multiply(ch.q0[j]));
            bone.updateMatrixWorld(true);
          });
        });
        if (g.handDrop && g.seatW > 0.99 && A.sk && A.sk.skeleton) {
          A.root.updateMatrixWorld(true);
          const hb = hd.getWorldPosition(new T.Vector3());
          const skel = A.sk.skeleton.bones;
          const tIdx = skel.findIndex(b => b.name === 'Bip01_' + s2 + '_Thigh');
          const geo = A.sk.geometry, pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
          const v = V3();
          let fab = -1e9, low = 1e9;
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i); A.sk.applyBoneTransform(i, v); A.sk.localToWorld(v);
            if (hb.distanceTo(v) < 0.075) low = Math.min(low, v.y);
            if (Math.abs(v.x - hb.x) < 0.045 && Math.abs(v.z - hb.z) < 0.045 && v.y < hb.y && v.y > hb.y - 0.12) {
              let best = 0, bi = -1;
              for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bi = si.getComponent(i, k); } }
              if (bi === tIdx) fab = Math.max(fab, v.y);
            }
          }
          const hIdx = skel.findIndex(b => b.name === 'Bip01_' + s2 + '_Hand');
          if (hIdx >= 0) {
            let hMin = 1e9;
            for (let i = 0; i < pos.count; i++) {
              let best = 0, bi = -1;
              for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bi = si.getComponent(i, k); } }
              if (bi !== hIdx) continue;
              v.fromBufferAttribute(pos, i); A.sk.applyBoneTransform(i, v); A.sk.localToWorld(v);
              if (v.y < hMin) hMin = v.y;
            }
            if (hMin < 1e8) {
              g.palmOff = g.palmOff || {};
              g.palmOff[s2] = hb.y - hMin;
              if (A.key === 'teacher' && palmOffRef === null) palmOffRef = g.palmOff[s2];
              if (!g.poLogged) { g.poLogged = {}; }
              if (!g.poLogged[s2]) { g.poLogged[s2] = 1; console.log('PALMOFF', A.key, s2, +g.palmOff[s2].toFixed(3), 'ref', palmOffRef === null ? -1 : +palmOffRef.toFixed(3)); }
            }
          }
          if (fab > -1e8 && low < 1e8) { g.handDrop[s2] = 0; }
        }
      }
    });
    A.root.updateMatrixWorld(true);
  }

  /* seat placement only: hips on the seat centre, no bone posing.
     used when a model's own sit clip drives the body, so the clip's pose is left alone. */
  function placeSeated(A, dt, opts) {
    const g = A.gait; if (!g || !A.bones.Bip01_L_Thigh) return;
    const c = g.cfg, B = A.bones;
    const seat = opts.seat || null;
    const seatTop = (seat && seat.top != null) ? seat.top : 0.475;
    const pelTarget = seatTop + c.seatHip;
    A.root.updateMatrixWorld(true);
    const pelV = B['Bip01_Pelvis'].getWorldPosition(V3());
    const dy = pelTarget - pelV.y;
    if (Math.abs(dy) > 0.0015) { A.root.position.y += dy; A.root.updateMatrixWorld(true); }
    if (seat && seat.x != null) {
      const ex = seat.x - pelV.x, ez = seat.z - pelV.z, dist = Math.hypot(ex, ez);
      if (dist > 0.004) {
        const bodyQ = A.el.object3D.getWorldQuaternion(QT());
        const d = new T.Vector3(ex, 0, ez).applyQuaternion(bodyQ.clone().invert());
        A.root.position.x += d.x; A.root.position.z += d.z;
        A.root.updateMatrixWorld(true);
      }
    }
    // the clip's legs are a touch shorter than this chair needs: settle him until the soles touch the floor
    const sy = soleY(A);
    if (sy !== null && Math.abs(sy) > 0.002) { A.root.position.y -= sy; A.root.updateMatrixWorld(true); }
  }

  /* lowest shoe vertex in world space, for measurement */
  function soleY(A) {
    const g = A.gait; if (!g || !g.footVerts || !A.sk) return null;
    A.root.updateMatrixWorld(true);
    const v = V3(), pos = A.sk.geometry.attributes.position; let minY = 1e9;
    for (let k = 0; k < g.footVerts.length; k++) { v.fromBufferAttribute(pos, g.footVerts[k]); A.sk.applyBoneTransform(g.footVerts[k], v); A.sk.localToWorld(v); if (v.y < minY) minY = v.y; }
    return minY;
  }

  window.RBGait = { attach, update, seated, placeSeated, groundClamp, soleY, DEF };
})();
