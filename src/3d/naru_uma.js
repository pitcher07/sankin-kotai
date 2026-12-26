// 馬になって走る（7.9-04。設計は design/naru.md）。Godot 版の tools/naru.gd と同じ決まり・同じ数
// ・進む：速足、Shift（指では大きく倒す）で駆け足、後ろへ。左右で曲がる。体は、見ている向きへあとから付いてくる
// ・通れない所は歩くとき（walk.js）と同じ。前にいる人は、わきへよける（people.js の setKake）
// ・歩みは進んだ長さで送るので、ひづめは滑らない。ひづめが着く時刻に音を鳴らす
(function () {
  const E = window.EDO3D, { TAU, lerp, clamp, wrap, mod, oi, step } = E.NaruKazu, M = Math;
  const NAMI = 1.5, HAYA = 3.6, KAKE = 7.6, ATO = 0.9;               // 並足（指で少し倒したとき）・速足・駆け足・後ろへ（m/秒）
  const KUBI = 0.75, UMA_R = 0.40;                                   // 馬のまん中から、当たりを見る点（首の付け根の先）まで・当たりの半径（m）
  const TSUKU = [[0.02, 0.24, 0.52, 0.74], [0.02, 0.52], [0.02, 0.16, 0.31, 0.48]]; // ひづめが着く時刻（1 周期 1）：並足・速足・駆け足
  const ASHI = ["stand", "walk", "hayaashi", "kakeashi"], ATAMA = [0, 1.54, 0.868];
  let K, cam, kata = null, mi = 0, P = null, h = 0, spd = 0, gait = 0, uph = 0, y = 0, sl = 0, urate = 0, jikan = 0, atama = [1.54, 0.868];
  const X4 = new THREE.Matrix4();

  // 馬の頭のゆれ（高さ・前後）：今の足なみで混ぜる
  function kubi() {
    if (!kata) return [1.54, 0.868]; const n = kata.bones.indexOf("Atama"), at = (k) => kata.honeAt(k, uph / TAU, n, ATAMA).slice(1), mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
    if (gait < 1) return mix([1.54, 0.868], at("walk"), gait); const i = M.min(M.floor(gait) - 1, 1); return mix(at(ASHI[i + 1]), at(ASHI[i + 2]), gait - 1 - i);
  }
  const hohaba = () => { if (!kata) return 1.22; const S = ["walk", "walk", "hayaashi", "kakeashi"].map((k) => kata.clips[k].stride), i = M.min(M.floor(gait), 2); return lerp(S[i], S[i + 1], gait - i); }; // 1 周期で進む長さ
  function hizume(a, b, ushiro) {
    if (M.abs(a - b) < 1e-6 || gait < 0.4) return; const g = clamp(M.round(gait) - 1, 0, 2);
    TSUKU[g].forEach((t, i) => { if (!(ushiro ? a >= t && b < t : (a < t && b >= t) || (b < a - 0.5 && (t > a || t <= b)))) return;
      E.Audio?.hizume(E.Walk.onBridge(...P), [0.42, 0.62, [0.60, 0.72, 0.72, 0.95][i % 4]][g] * (0.85 + M.random() * 0.25), 0.94 + M.random() * 0.10 + (i % 2 ? 0.05 : 0)); });
  }
  const kabe = (x, z) => E.Walk.blockedAt(x, z) && !E.isWaterAt?.(x, z);
  // うしろから見る目：馬のまわり。家の壁の中に入る所では、馬の方へ寄せる
  function ushiro(x, y0, z) {
    const cp = M.cos(K.pitch), d = [-M.sin(K.yaw) * cp, M.sin(K.pitch), -M.cos(K.yaw) * cp]; let p = [x, y0, z];
    for (let i = 1; i < 16; i++) { const q = [x - d[0] * 0.3 * i, y0 - d[1] * 0.3 * i + 0.02 * i, z - d[2] * 0.3 * i], g = E.elevLocal(q[0], q[2]);
      if (q[1] < g + 4 && i > 2 && (kabe(q[0], q[2]) || kabe(q[0] - d[0] * 0.95, q[2] - d[2] * 0.95))) break; // 軒は壁より 1m ほど出ているので、その手前で止める
      q[1] = M.max(q[1], g + 0.5); p = q; }
    return p;
  }

  function hashiru(dt) {
    jikan += dt; const i = K.input(), gy0 = E.Walk.groundY;
    if (!P || M.hypot(P[0] - K.pos[0], P[1] - K.pos[1]) > 1.5) { // はじめ・町を移った・舟を下りた：見ている向きに立つ
      h = K.yaw + M.PI; spd = gait = urate = 0; y = gy0(K.pos[0] - M.sin(h) * KUBI, K.pos[1] - M.cos(h) * KUBI); atama = [1.54, 0.868]; if (K.pitch < -0.5 || K.pitch > 0.3 || M.abs(K.pitch) < 0.01) K.pitch = -0.1; }
    const k = clamp(M.abs(spd) / KAKE, 0, 1); K.yaw -= i.s * lerp(2, 1.25, k) * dt;
    let want = i.f > 0.15 ? (i.run ? KAKE : i.f < 0.55 && M.abs(i.s) < 0.55 ? NAMI : HAYA) : i.f < -0.35 ? -ATO : 0;
    const df = wrap(K.yaw + M.PI - h); if (want > 0 && M.abs(df) > 0.9) want = M.min(want, 1.4); // 大きく向きを変える間は、ゆっくり
    const h0 = h; if (want || i.s || M.abs(spd) > 0.4) { const r = lerp(2.8, 1.7, k); h += clamp(df * 5, -r, r) * dt; }
    spd = step(spd, want, dt * (M.abs(want) < M.abs(spd) || want * spd < 0 ? 4.8 : 2.8));
    const o = K.pos, d0 = spd * dt; if (M.abs(spd) > 0.02) K.move(M.sin(h) * d0, M.cos(h) * d0, UMA_R);
    const mx = K.pos[0] - o[0], mz = K.pos[1] - o[1]; let L = M.hypot(mx, mz);
    if (M.abs(spd) > 0.3) {
      if (L < 0.35 * M.abs(d0)) spd = step(spd, 0, dt * 16); // ぶつかった：止まる
      else if (spd > 0 && L > 0.004) { const s = wrap(M.atan2(mx, mz) - h); if (M.abs(s) > 0.05 && M.abs(s) < 1.4) { h += s * dt * 2.5; K.yaw += s * dt * 2.5; } } } // 壁に沿って進むときは、体と目も少しずつそちらへ
    h = wrap(h); const fx = M.sin(h), fz = M.cos(h); urate += (wrap(h - h0) / dt - urate) * oi(dt, 5);
    // 足なみ：速さで、立つ → 並足 → 速足 → 駆け足
    const s = L > 0.0004 ? M.abs(spd) : 0; let g = s < 0.12 ? 0 : s < 1.9 || spd < 0 ? 1 : s < (gait > 2.5 ? 4.6 : 5.4) ? 2 : 3;
    if (!g && M.abs(urate) > 0.25) { g = 1; L = M.max(L, M.abs(urate) * 0.35 * dt); } // その場で向きを変えるときは、足ぶみ
    gait = step(gait, g, dt * (gait < 1 || g < gait ? 3 : 2.4)); const u0 = uph / TAU; P = [K.pos[0], K.pos[1]];
    uph = mod(uph + (L / hohaba()) * TAU * (spd < 0 ? -1 : 1), TAU); hizume(u0, uph / TAU, spd < 0);
    // 足もと：体の前と後ろの高さ
    const cx = P[0] - fx * KUBI, cz = P[1] - fz * KUBI; let gf = gy0(cx + fx * 0.5, cz + fz * 0.5), gb = gy0(cx - fx * 0.5, cz - fz * 0.5), gy = (gf + gb) / 2;
    if (M.abs(gf - gb) > 0.9) gf = gb = gy = gy0(...P); // 後ろ半分が石垣の外などに出ている：前の足もとに合わせる
    y = M.abs(gy - y) < 1.5 ? lerp(y, gy, oi(dt, 12)) : gy; sl = lerp(sl, clamp(gf - gb, -0.5, 0.5), oi(dt, 8));
    kata = kata || E.NaruKata.make("uma", THREE.DoubleSide);
    if (kata) { const n = M.min(M.floor(gait), 2), w = gait - n, t = (c) => (c === "stand" ? jikan / 15 : uph / TAU), m = kata.mesh;
      kata.pose([[ASHI[n], t(ASHI[n]), 1 - w], [ASHI[n + 1], t(ASHI[n + 1]), w]]); m.visible = true;
      m.matrix.makeRotationY(h).multiply(X4.set(1, 0, 0, 0, 0, 1, sl, 0, 0, 0, 1, 0, 0, 0, 0, 1)).setPosition(cx, y, cz); m.matrixWorldNeedsUpdate = true; } // 坂では、脚を立てたまま前後の高さだけをずらす
    // 目：頭のゆれを、半分ほどにして伝える
    const at = kubi(); atama = atama.map((v, j) => v + (at[j] - v) * oi(dt, 2.2)); const e = atama.map((v, j) => v + (at[j] - v) * 0.38);
    K.fov(mi ? 58 : 62 + 7 * clamp((s - HAYA) / (KAKE - HAYA), 0, 1), 48); K.kata = lerp(K.kata, clamp(urate * 0.035 * k, -0.06, 0.06), oi(dt, 4));
    if (!mi) { const ez = 0.26 + e[1] - 0.868; cam.position.set(cx + fx * ez, y + 1.86 + e[0] - 1.54 + sl * ez, cz + fz * ez); } else cam.position.set(...ushiro(cx + fx * 0.2, y + 1.45 + (e[0] - 1.54) * 0.3, cz + fz * 0.2));
    cam.rotation.set(K.pitch, K.yaw, K.kata); K.y = y;
    if (E.Audio) E.Audio.hayasa = clamp(s / KAKE - 0.3, 0, 0.7);
    E.People.setKake?.([P[0], P[1], fx, fz, spd > 0.6 || want > 0 ? 4 + M.max(spd, 1) * 1.7 : 1.2]); // 前にいる人は、わきへよける
  }

  E.NaruUma = {
    MI: ["馬の目", "うしろから"], init(k) { K = k; cam = k.camera; }, hashiru, get mi() { return mi; }, set mi(v) { mi = v; },
    yameru() { P = null; if (kata) kata.mesh.visible = false; E.People.setKake?.(null); }, kakusu() { if (kata) kata.mesh.visible = false; },
    get _iro() { return { pos: K.pos.map((v) => +v.toFixed(2)), h: +h.toFixed(2), spd: +spd.toFixed(2), gait: +gait.toFixed(2), y: +y.toFixed(2), sl: +sl.toFixed(2) }; }, // 確かめ用
  };
})();
