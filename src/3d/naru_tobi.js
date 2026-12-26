// 鳶になって飛ぶ・とまる（7.9-04。設計は design/naru.md）。Godot 版の tools/naru.gd と同じ決まり・同じ数
// ・飛ぶ：押した向き（見ている向きで）へ、なめらかに速くなる。上がる・速く飛ぶ・宙で止まるときは羽ばたき、そのまま進むときは羽ばたきとすべりをくり返し、下りるときは翼を広げてすべる
// ・家に向かって飛ぶと、屋根の上へ浮き上がる（壁を通りぬけない）。地面・水面の下へはもぐらない
// ・とまる：前に見えている屋根・木・塀などへ降りる。本当の高さは、降り始めに真上から小さな絵を描いて測る（hakaru）
(function () {
  const E = window.EDO3D, { TAU, lerp, clamp, wrap, mod, oi, smooth } = E.NaruKazu, M = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const SPEED = 12, FAST = 5;                                        // 飛ぶ速さ（m/秒）・速くの倍率
  const HZ = 1.9, HABA = [1.8, 3.0], KAKKU = [3.0, 6.5];             // 羽ばたきの速さ（1 秒に何回）・羽ばたきとすべりの長さ（秒）
  const ME = [V(0, -0.78, -3.2), V(0, -0.40, -1.15)];                // 目から見た鳥の場所：うしろから・背中ごし
  const ME_TOMARI = [V(0, -0.30, -2.1), V(0, -0.20, -0.95), V(0, -0.13, -0.02)]; // とまっているとき（3 つめは鳥の目）
  const ASHI = 0.162, TOMARU_R = 45, MAP_N = 128, TAKASA = 600;      // 体のまん中から足の裏まで・とまる所を探す広さ・高さを測る絵の細かさ・これより上へは上がらない（m）
  const NG = new Set(["橋", "太鼓橋", "日本橋", "海苔ひび", "網干し", "渡し場", "湊", "放生池", "土塁", "枡形", "千人溜", "雛市", "刑場"]); // とまる所にしない物（用語の名）
  const ranr = (a) => a[0] + M.random() * (a[1] - a[0]), len2 = M.hypot;

  let K, cam, kata = null;                    // K：walk.js の持ち物（見ている向き・場所・押しているキー）
  const eye = V(), vel = V(), rel = V(), b = V(), bv = V(), me = V(), T = V(), p0 = V(), v0 = V(), v1 = V();
  let o0 = 0, o1 = 0; // 前かがみ（とまっているとき、尾が屋根・横木に入らないように、尾を持ち上げる角度）：いま・めざす
  let mi = 0, yaw0 = 0, rate = 0, dev = 0, pit = 0, roll = 0, muki = 0, agaru = 0, lift = 0;
  let st = "haba", ca = "haba", cb = "haba", mz = 0, bt = 0.4, tm = 0, ph = 0, jikan = 0;
  let to = 0, toT = 0, toSec = 1, age = 0, mukiE = null, habaN = -1, hanashi = false, yoru = 1, mawari = []; // to：0 飛んでいる・1 降りていく・2 とまっている・3 飛び立つ
  let koho = null, kohoT = 0, kae = 0;
  const Q = new THREE.Quaternion(), EU = new THREE.Euler(0, 0, 0, "YXZ"), basis = () => Q.setFromEuler(EU.set(K.pitch, K.yaw, 0, "YXZ"));

  // ---------- 高さ ----------
  const jimen = (x, z) => M.max((E.groundMeshY || E.elevLocal)(x, z), E.isWaterAt?.(x, z) ? E.WATER_LEVEL - 0.6 : -1e9);
  const pip = (x, z, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const a = q[i], d = q[j]; if ((a[1] > z) !== (d[1] > z) && x < ((d[0] - a[0]) * (z - a[1])) / (d[1] - a[1]) + a[0]) c = !c; } return c; };
  const segD = (x, z, a, d) => { const dx = d[0] - a[0], dz = d[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return len2(a[0] + dx * t - x, a[1] + dz * t - z); };
  // (x, z) の家・塀などのいちばん高い所（用語の札の物の表から）。通れない所だけ。何もなければ -Infinity
  function yaneY(x, z) {
    const l = E.Glossary.items(x, z); if (!l || !E.Walk.blockedAt(x, z) || E.isWaterAt?.(x, z)) return -Infinity;
    let h = -Infinity; for (const it of l) { const t = it.y + it.top; if (t > h && (it.type === "bld" ? pip(x, z, it.q) : it.type === "fac" ? len2(x - it.x, z - it.z) < it.r : segD(x, z, it.a, it.b) < 0.5)) h = t; }
    return h;
  }

  // ---------- 真上から見て高さを測る（とまる所の、いま見えている屋根・枝の本当の高さ） ----------
  let rt = null, rt2, ocam, quad, qs, qc, buf; const tk = new Float32Array(MAP_N * MAP_N); let tkC = null, tkM = 12;
  function hako() {
    const N = MAP_N, opt = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    rt = new THREE.WebGLRenderTarget(N, N, { ...opt, depthTexture: new THREE.DepthTexture(N, N, THREE.UnsignedIntType) }); rt2 = new THREE.WebGLRenderTarget(N, N, { ...opt, depthBuffer: false });
    ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 90); ocam.up.set(0, 0, -1); buf = new Uint8Array(N * N * 4);
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: rt.depthTexture } }, vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: "uniform highp sampler2D t; varying vec2 u; void main() { float d = min(texture2D(t, u).x, 0.99999); vec3 e = fract(d * vec3(1.0, 255.0, 65025.0)); e -= vec3(e.y, e.z, 0.0) / 255.0; gl_FragColor = vec4(e, 1.0); }" }));
    quad.frustumCulled = false; qs = new THREE.Scene(); qs.add(quad); qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  // (x, z) のまわり m 四方。h は測る所のおよその高さ。人・自分の姿は写さない。
  // dekita を渡すと、待たずに返り、測り終えたら（ふつう数コマあと。matsu）呼ぶ。GPU の絵ができるのをその場で待つと、0.1〜0.7 秒止まることがあったため（7.9-07）
  let machi = null, pbo = null;
  function hakaru(x, z, h, m, dekita) {
    if (!rt) hako();
    const R = E.renderer, top = h + 14, hide = E.scene.children.filter((o) => o.visible && (o.name === "人" || o.name === "tobi" || o.name === "uma")), t0 = R.getRenderTarget(), au = R.shadowMap.autoUpdate;
    ocam.left = ocam.bottom = -m / 2; ocam.right = ocam.top = m / 2; ocam.position.set(x, top, z); ocam.lookAt(x, top - 10, z); ocam.updateProjectionMatrix(); ocam.updateMatrixWorld();
    for (const o of hide) o.visible = false; R.shadowMap.autoUpdate = false; E.Kaido.update?.(ocam, ocam.position); // 林・並木の塊は、画面に入るものだけ出してあるので、この目に合わせて出し直す（このコマのあとで、main.js がもとの目に合わせる）
    try { R.setRenderTarget(rt); R.clear(); R.render(E.scene, ocam); R.setRenderTarget(rt2); R.render(qs, qc);
      const gl = R.getContext(); if (machi) { gl.deleteSync(machi.f); machi = null; }
      if (dekita && gl.fenceSync) { pbo = pbo || gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, buf.length, gl.STREAM_READ); gl.readPixels(0, 0, MAP_N, MAP_N, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        machi = { f: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), x, z, top, m, dekita }; gl.flush(); }
      else R.readRenderTargetPixels(rt2, 0, 0, MAP_N, MAP_N, buf); }
    finally { R.setRenderTarget(t0); R.shadowMap.autoUpdate = au; for (const o of hide) o.visible = true; }
    if (!machi) { yomitoru(x, z, top, m); dekita?.(); }
  }
  // 測り終えたか（毎コマ）。終わっていれば、高さの表にして、待っていた続きをする
  function matsu() {
    if (!machi) return; const gl = E.renderer.getContext(), s = gl.clientWaitSync(machi.f, 0, 0); if (s === gl.TIMEOUT_EXPIRED) return;
    const o = machi; machi = null; gl.deleteSync(o.f); if (s === gl.WAIT_FAILED) return;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, buf); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); yomitoru(o.x, o.z, o.top, o.m); o.dekita();
  }
  function yomitoru(x, z, top, m) {
    for (let j = 0; j < MAP_N; j++) for (let i = 0; i < MAP_N; i++) { const p = ((MAP_N - 1 - j) * MAP_N + i) * 4; tk[j * MAP_N + i] = top - 0.05 - (buf[p] / 255 + buf[p + 1] / 65025 + buf[p + 2] / 16581375) * 89.95; } // 絵の下の行が南（＋z）
    tkC = [x, z]; tkM = m;
  }
  // 測った高さ（測った所の外は、家の表と地面の高さ）
  function taka(x, z) {
    if (tkC) { const i = M.floor(((x - tkC[0]) / tkM + 0.5) * MAP_N), j = M.floor(((z - tkC[1]) / tkM + 0.5) * MAP_N); if (i >= 0 && j >= 0 && i < MAP_N && j < MAP_N) return tk[j * MAP_N + i]; }
    return M.max(yaneY(x, z), jimen(x, z));
  }
  // 測った中で、とまる所：(x, z) のまわり r m の、高くて近い所（k：1m 離れるごとに、高さ何 m 分ひかえめにするか）。ue より高い物（となりの木など）は選ばない
  function erabu(x, z, r, k, ue) {
    let best = -1e9; const o = V(x, -1e9, z), e = tkM / MAP_N;
    for (let j = 1; j < MAP_N - 1; j++) for (let i = 1; i < MAP_N - 1; i++) {
      const X = tkC[0] + ((i + 0.5) / MAP_N - 0.5) * tkM, Z = tkC[1] + ((j + 0.5) / MAP_N - 0.5) * tkM, L = len2(X - x, Z - z); if (L > r + e) continue;
      const n = j * MAP_N + i, h = tk[n]; if (h > ue) continue;
      const h2 = (tk[n - 1] + tk[n + 1] + tk[n - MAP_N] + tk[n + MAP_N]) / 4, s = h - k * L - M.min(h - h2, 1.5) * 0.6; // 屋根の端・細い物の先より、まわりも同じ高さの所
      if (s > best) { best = s; o.set(X, h - clamp(h - h2, 0, 0.10) * 0.5, Z); } }
    return o;
  }

  // 屋根の途中・枝の途中なら、そばの棟・てっぺんまで上がる（1 回に 1.5m まで、4 回まで）
  function noboru(q, ue) { for (let i = 0; i < 4; i++) { const n = erabu(q.x, q.z, 1.5, 0.15, ue); if (n.y < q.y + 0.08) break; q = n; } return q; }

  // ---------- 動きの切りかえ ----------
  function ugoki(s, sec) { if (sec <= 0) { ca = cb = s; mz = 0; } else if (cb !== s) { if (cb !== ca && mz > 0.5) ca = cb; cb = s; mz = 0; bt = sec; } st = s; }
  const maze = (dt) => { if (ca !== cb && (mz += dt / bt) >= 1) { ca = cb; mz = 0; } };
  const haOto = (f0, f1, k = 1) => { if (f1 < f0) E.Audio?.habataki(0.5 * (0.85 + M.random() * 0.3) * k, 0.8 * (0.95 + M.random() * 0.1)); }; // 打ちおろしの始まりで、羽音を 1 つ
  const X4 = new THREE.Matrix4(), Y4 = new THREE.Matrix4();
  function kaku() { // 姿を置く
    kata = kata || E.NaruKata.make("tobi", THREE.FrontSide); if (!kata) return;
    kata.mesh.visible = mi < 2; if (mi > 1) return;
    const t = (k) => { const c = kata.clips[k]; return c.sec ? jikan / c.sec : ph / TAU; }, w = ca === cb ? 0 : mz * mz * (3 - 2 * mz);
    kata.pose(w ? [[ca, t(ca), 1 - w], [cb, t(cb), w]] : [[ca, t(ca), 1]]);
    kata.mesh.matrix.makeRotationY(muki).multiply(X4.makeRotationX(o0 - pit)).multiply(Y4.makeRotationZ(roll)).setPosition(b.x + M.sin(muki) * M.sin(o0) * ASHI, b.y - (1 - M.cos(o0)) * ASHI, b.z + M.cos(muki) * M.sin(o0) * ASHI); kata.mesh.matrixWorldNeedsUpdate = true;
  }
  const meIma = () => (to >= 2 ? ME_TOMARI[mi] : mi < 2 ? ME[mi] : to ? ME_TOMARI[2] : ME[1]);

  // ---------- 飛ぶ ----------
  function hajime(o) { // o：{ eye：目の場所, lift：地面から飛び立つ }
    vel.set(0, 0, 0); rel.set(0, 0, 0); yaw0 = K.yaw; rate = dev = roll = agaru = 0; pit = 0.3; tm = 0.8; to = 0; koho = null; kohoT = 0; mawari = []; yoru = 1; eye.copy(o.eye); me.copy(ME[M.min(mi, 1)]); ugoki("haba", 0);
    lift = o.lift ? 2.2 : 0; if (o.lift) vel.set(-M.sin(K.yaw) * 2, 3, -M.cos(K.yaw) * 2); muki = K.yaw + M.PI;
  }
  function tobu(dt) {
    jikan += dt; const i = K.input(), v = V(i.s, i.u, -i.f); if (to) { tomaruNow(dt, v); return owari(dt); }
    if (lift > 0) { lift -= dt; if (v.y < 0 || eye.y - jimen(eye.x, eye.z) > 10) lift = 0; }
    const want = v.clone(); if (want.length() > 1) want.normalize(); basis(); want.applyQuaternion(Q).multiplyScalar(SPEED * (i.run ? FAST : 1)); if (lift > 0) want.y += 5;
    const wl = want.length(), vl = vel.length(), a = wl - vl; vel.lerp(want, oi(dt, a > 0 ? 2.6 : 3.4)); if (!wl && vel.length() < 0.05) vel.set(0, 0, 0);
    eye.addScaledVector(vel, dt); const B = E.bounds; eye.x = clamp(eye.x, B.minX, B.maxX); eye.z = clamp(eye.z, B.minZ, B.maxZ);
    const g = jimen(eye.x, eye.z); if (eye.y < g + 1) { eye.y = g + 1; vel.y = M.max(vel.y, 0); } if (eye.y > g + TAKASA && vel.y > 0) { eye.y = M.max(g + TAKASA, eye.y - vel.y * dt); vel.y = 0; }
    yane(dt);
    // 向き・傾き
    const r = wrap(K.yaw - yaw0) / M.max(dt, 1e-4); yaw0 = K.yaw; rate += (clamp(r, -3.5, 3.5) - rate) * oi(dt, 5);
    const sp = vel.length(), hv = len2(vel.x, vel.z), go = clamp((sp - 1) / 4, 0, 1), th = K.yaw + M.PI; // go：0 宙で止まる・1 進んでいる
    let d = hv > 0.5 ? wrap(M.atan2(vel.x, vel.z) - th) : 0; d = M.abs(d) > 2 ? 0 : clamp(d, -1.2, 1.2) * clamp(hv / 4, 0, 1); // 後ろへは、前を向いたまま羽ばたいて下がる
    dev += (d - dev) * oi(dt, 4); pit += (lerp(0.42, clamp(M.atan2(vel.y, M.max(hv, 4)) * 0.85, -0.95, 0.75), go) - pit) * oi(dt, 4);
    roll += (-clamp(rate * 0.42, -0.95, 0.95) - (d - dev) * 0.5 - dev * 0.25 - roll) * oi(dt, 5);
    // 羽ばたきと、すべり
    tm -= dt;
    if (agaru > 0 || sp < 3 || vel.y > 1.5 || a > 3 || (i.run && sp > 20)) { ugoki("haba", 0.4); tm = M.max(tm, 0.7); }
    else if (vel.y < -3 && sp > 5) { ugoki("kakku", 0.4); tm = 0.6; }
    else if (tm <= 0) { ugoki(st === "haba" ? "kakku" : "haba", 0.4); tm = ranr(st === "haba" ? HABA : KAKKU); }
    maze(dt);
    const f0 = ph / TAU, w = ca === cb ? (st === "haba" ? 1 : 0) : st === "haba" ? mz : 1 - mz; // w：羽ばたきの強さ
    ph = mod(ph + dt * TAU * HZ * (1 + 0.40 * (1 - go) + (i.run ? 0.35 : 0) * go + (vel.y > 2 ? 0.25 : 0)), TAU); if (w > 0.5) haOto(f0, ph / TAU, mi ? 1 : 0.8);
    K.kata = clamp(-roll * 0.14, -0.12, 0.12);
    // 鳥の置き場所：目の少し前の下。曲がるときは内側へ、速くなるときは前へ、ゆっくりずれる
    me.lerp(ME[M.min(mi, 1)], oi(dt, 2.2)); const D = -me.z;
    rel.lerp(V(-rate * 0.10 * D - dev * 0.12 * D, clamp(vel.y * 0.006, -0.05, 0.08) * D, -clamp(a * 0.012, -0.10, 0.18) * D), oi(dt, 3.5));
    basis(); b.copy(me).add(rel).applyQuaternion(Q).add(eye); b.y += M.sin(ph + 0.6) * 0.012 * D * w; b.y = M.max(b.y, jimen(b.x, b.z) + 0.14 * D);
    muki = th + dev; cam.position.copy(eye); if (mi === 2) cam.position.y -= M.sin(ph + 0.4) * 0.018 * w; cam.rotation.set(K.pitch, K.yaw, K.kata);
    if (E.Audio) E.Audio.hayasa = clamp(sp / 40, 0, 1);
    sagasu(dt);
    if (v.y < 0 && !v.x && !v.z && hv < 2.5) { const yh = yaneY(b.x, b.z); if (b.y - yh < 1.9) oriru({ p: V(b.x, yh, b.z), r: 1.3, M: 11, k: 0.9 }); } // 屋根のすぐ上で、まっすぐ下りていく：そのままとまる
    owari(dt);
  }
  function owari(dt) { o0 += ((to === 2 || (to === 1 && toSec - toT < 0.5) ? o1 : 0) - o0) * oi(dt, 6); kaku(); K.pos = [eye.x, eye.z]; K.y = eye.y; K.near(to || eye.y - jimen(eye.x, eye.z) < 14 ? 0.1 : 0.3); }
  // 家に向かって飛ぶと、屋根の上へ浮き上がる。目と鳥の、これから 0.6 秒の間に通る所を見る
  function yane(dt) {
    basis(); const m = me.clone().applyQuaternion(Q); let need = 0, ima = false;
    for (const o of mi < 2 ? [V(), m] : [V()]) for (let i = 0; i < 6; i++) { const x = eye.x + o.x + vel.x * 0.12 * i, z = eye.z + o.z + vel.z * 0.12 * i, n = yaneY(x, z) + 0.55 - eye.y - o.y; if (n > need) need = n; if (n > 0 && !i) ima = true; }
    if (need > 0) { eye.y += M.min(need, M.max(7, vel.length() * 1.1) * (ima ? 2.5 : 1) * dt); vel.y = M.max(vel.y, 0); agaru = 0.4; } else agaru = M.max(0, agaru - dt);
  }

  // ---------- とまる ----------
  // とまる所の候補：見ている向きにいちばん近い、45m までの屋根の棟・塀の上・木や施設のてっぺん（用語の札の物の表から）
  function sagasu(dt) {
    if ((kohoT -= dt) > 0) return; kohoT = 0.15; koho = null; let best = 1e9; const d = V(0, 0, -1).applyQuaternion(basis()), C = E.Glossary.CELL, n = M.ceil(TOMARU_R / C), mita = new Set();
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const it of E.Glossary.items(b.x + i * C, b.z + j * C) || []) {
      if (it.top < 2.45 || it.when || it.bridge || NG.has(it.info.term) || mita.has(it)) continue; mita.add(it);
      const q = itadaki(it, d), L = q.distanceTo(b); if (L > TOMARU_R) continue;
      const e = q.clone().sub(eye), kaku = e.angleTo(d); let s = kaku + L / 70;
      if (kaku > 0.62) { if (len2(e.x, e.z) > 7 || e.y > 0) continue; s += 0.5; } // 見ている向きになくても、すぐ下の屋根ならよい
      if (s < best) { best = s; const f = it.type === "fac"; koho = { p: q, r: it.type === "bld" ? 2.2 : f ? clamp(it.r, 1.6, 9) : 1, M: f ? clamp(it.r * 2 + 2, 8, 24) : 11, k: f ? 0.25 : 0.6 }; } }
  }
  // 物の、とまる所：家は棟（正面と平行な線）・塀は上のふちの、見ている線にいちばん近い点。木・施設はまん中のてっぺん
  function itadaki(it, d) {
    const h = it.y + it.top; if (it.type === "fac") return V(it.x, h, it.z);
    let a = it.a, c = it.b;
    if (it.type === "bld") { const q = it.q; if (q.length < 4) return V(q[0][0], h, q[0][1]); const ox = q[3][0] - q[0][0], oz = q[3][1] - q[0][1], ol = len2(ox, oz) || 1, m = (it.mune ?? ol / 2) / ol; a = [q[0][0] + ox * m, q[0][1] + oz * m]; c = [q[1][0] + ox * m, q[1][1] + oz * m]; }
    const L = len2(c[0] - a[0], c[1] - a[1]); if (L < 1.2) return V((a[0] + c[0]) / 2, h, (a[1] + c[1]) / 2);
    const A = V(a[0], h, a[1]), U = V((c[0] - a[0]) / L, 0, (c[1] - a[1]) / L), w = eye.clone().sub(A), bb = d.dot(U), den = 1 - bb * bb, t = den > 1e-4 ? M.max(0, (bb * w.dot(U) - w.dot(d)) / den) : 0, m = M.min(0.9, L * 0.4);
    return A.addScaledVector(U, clamp(w.addScaledVector(d, t).dot(U), m, L - m));
  }
  function tomaru() { // Space・「とまる」：とまる／飛び立つ／やめる
    if (to === 2) tobitatsu(); else if (to === 1) { vel.copy(bv); to = 0; ugoki("haba", 0.3); }
    else if (!to) { kohoT = 0; basis(); sagasu(0); if (koho) oriru(koho); else E.Naru.hitokoto("屋根や木に近づくと、とまれます"); }
  }
  function oriru(k) {
    if (mi === 2) { b.copy(eye); b.y -= 0.12; me.copy(ME_TOMARI[2]); } // 鳥の目のときは、目の所に鳥がいることにする
    bv.copy(vel).clampLength(0, 28); to = 1; koho = null; lift = 0; tkC = null; michi(k.p); // まず、表の高さへ降り始める。本当の高さが分かったら、そこから道を引き直す
    hakaru(k.p.x, k.p.z, k.p.y, k.M, () => { if (to === 1) sadameru(k); });
  }
  // 降りる所を、測った高さで決める
  function sadameru(k) {
    let q = noboru(erabu(k.p.x, k.p.z, k.r, k.k, k.p.y + 5), k.p.y + 5); if (q.y < jimen(q.x, q.z) + 1) q = k.p; // まだ家が立っていない（読み込みの途中）：表の高さへ降りて、立ったら測り直す（naoru）
    if (q.y < jimen(q.x, q.z) + 1) { vel.copy(bv); to = 0; ugoki("haba", 0.3); E.Naru.hitokoto("ここにはとまれません"); return; }
    if (toSec - toT < 0.35 && q.distanceTo(T) < 1.5) { T.copy(q); mukiErabu(); return; } // もう着くところ：行き先だけ直す
    michi(q); mukiErabu();
  }
  // とまる向き：来た向きから 80 度までで、尾の先の下があいている向き。棟なら、棟をまたぐ向きになる
  function mukiErabu() {
    const m = len2(T.x - p0.x, T.z - p0.z) > 0.8 ? M.atan2(T.x - p0.x, T.z - p0.z) : muki; let best = 1e9;
    for (let i = -8; i <= 8; i++) { const a = m + (i * M.PI) / 18; let s = M.abs(i) * 0.012; for (const L of [0.24, 0.36, 0.42]) s += M.max(0, taka(T.x - M.sin(a) * L, T.z - M.cos(a) * L) - (T.y + 0.02 - L * 0.36)) * 2; if (s < best) { best = s; mukiE = a; } }
    maekagami();
  }
  // その向きで尾が当たるなら、足を軸に前へかがんで、尾を上げる
  function maekagami() { o1 = 0; if (mukiE !== null) for (const L of [0.12, 0.2, 0.28, 0.36, 0.42]) o1 = M.max(o1, M.atan((taka(T.x - M.sin(mukiE) * L, T.z - M.cos(mukiE) * L) - (T.y + 0.02 - L * 0.36)) / L)); o1 = clamp(o1, 0, 0.5); }
  // 降りる道：いまの速さから、なめらかに曲がって止まる曲がり線。とちゅうに家があれば、上へふくらませる
  function michi(q) {
    T.copy(q); p0.copy(b); v0.copy(bv); const e = V(T.x, T.y + ASHI, T.z), L = p0.distanceTo(e); toSec = clamp((1.9 * L) / M.max(v0.length(), 9), 1.25, 5); toT = 0;
    const hd = V(e.x - p0.x, 0, e.z - p0.z); if (hd.length() > 0.8) hd.normalize(); else hd.set(M.sin(muki), 0, M.cos(muki)); v1.copy(hd).multiplyScalar(1.3); v1.y = -0.45; age = 0;
    for (let i = 1; i < 9; i++) { const s = i / 10, x = sen(s), n = M.max(yaneY(x.x, x.z), jimen(x.x, x.z)) + 0.8 - x.y; if (n > 0) age = M.max(age, n / (4 * s * (1 - s))); }
    age = M.min(age, 14); habaN = -1; mukiE = null;
  }
  const sen = (s) => { const s2 = s * s, s3 = s2 * s, o = V().addScaledVector(p0, 2 * s3 - 3 * s2 + 1).addScaledVector(v0, toSec * (s3 - 2 * s2 + s)).addScaledVector(T, 3 * s2 - 2 * s3).addScaledVector(v1, toSec * (s3 - s2)); o.y += ASHI * (3 * s2 - 2 * s3) + age * 4 * s * (1 - s); return o; };
  // 足もとの高さを測り直す（近くの家が細かい形に替わると、棟の高さと場所が少し変わる）。そばにもっと高い棟があれば、そこへ寄る。大きく変わっていたら（1.2m より）、広めに探してとまり直す
  function naoru() { hakaru(T.x, T.z, T.y, 12, () => { if (to === 2) naotta(); }); }
  function naotta() {
    const ue = T.y + 5, q = erabu(T.x, T.z, 0.12, 0, ue), n = noboru(M.abs(q.y - T.y) < 1.2 ? q : erabu(T.x, T.z, 2.2, 0.6, ue), ue);
    if (n.y < jimen(n.x, n.z) + 1) return; // まだ家が立っていない
    if (n === q) { T.y = q.y; mukiE === null ? mukiErabu() : maekagami(); return; }
    T.copy(n); p0.set(T.x - M.sin(muki) * 2, T.y, T.z - M.cos(muki) * 2); mukiErabu();
  }
  function tobitatsu() { to = 3; toT = 0; ph = TAU * 0.97; ugoki("tojiru", 0.12); }
  // 降りていく・とまっている・飛び立つ間の毎コマ。鳥を先に決めて、目をそのうしろに置く
  function tomaruNow(dt, v) {
    matsu(); if (!to) return; toT += dt; let f0 = ph / TAU; const oshita = v.lengthSq() > 0;
    if (to === 1) {
      const q = sen(M.min(toT / toSec, 1)); bv.copy(q).sub(b).divideScalar(M.max(dt, 1e-4)); b.copy(q);
      const nokori = toSec - toT, hv = len2(bv.x, bv.z), m0 = muki;
      if (nokori < 0.7 && mukiE !== null) muki += wrap(mukiE - muki) * oi(dt, 5); else if (hv > 1) muki += wrap(M.atan2(bv.x, bv.z) - muki) * oi(dt, 4.5);
      rate += (wrap(muki - m0) / M.max(dt, 1e-4) - rate) * oi(dt, 5); roll += ((nokori > 0.5 ? -clamp(rate * 0.42, -0.8, 0.8) : 0) - roll) * oi(dt, 5);
      if (nokori < 0.8) { // とまる前：体を起こし、脚を出して、大きく羽ばたく。着くときに、翼がちょうど上に来るように羽ばたきの速さを合わせる
        if (habaN < 0) { habaN = (TAU * M.max(2, M.round(2.8 * nokori + ph / TAU)) - ph) / M.max(nokori, 0.1); ugoki("oriru", 0.35); }
        ph += habaN * dt; pit += -pit * oi(dt, 7);
      } else { ugoki(hv > (st === "kakku" ? 4 : 5) && bv.y < 0.5 ? "kakku" : "haba", 0.4); ph += dt * TAU * HZ * 1.2; pit += (clamp(M.atan2(bv.y, M.max(hv, 4)) * 0.85, -0.7, 0.6) - pit) * oi(dt, 4); }
      if (toT >= toSec) { b.copy(T); b.y += ASHI; to = 2; toT = 0; ph = f0 = 0; bv.set(0, 0, 0); hanashi = !oshita; ugoki("tojiru", 0.10); mawari = [0.2, 1.7]; kae = E.Town.kae; }
      if (!K.miteiru()) { K.yaw += wrap(muki + M.PI - K.yaw) * oi(dt, 0.9); K.pitch += (-0.16 - K.pitch) * oi(dt, 1.1); } // 目：自分で見回していなければ、鳥のうしろへゆっくり回り、少し見下ろす向きに
      if (E.Audio) E.Audio.hayasa = clamp(bv.length() / 40, 0, 1);
    } else if (to === 2) {
      pit = 0; roll *= M.exp(-dt * 8); if (mukiE !== null) muki += wrap(mukiE - muki) * oi(dt, 5);
      if (st === "tojiru") { ph = TAU * 0.97 * smooth(0, 1, toT / 0.55); if (toT > 0.6) ugoki("tatsu", 0.35); }
      // まわりの高さを測り直す（近くの作り込みに替わると、屋根の高さが少し変わる）。足もとと、目が屋根に入らないようにするのに使う
      if (mawari.length && toT > mawari[0]) { mawari.shift(); naoru(); }
      if (E.Town.kae !== kae) { kae = E.Town.kae; if (!mawari.length || mawari[0] > toT + 1) mawari.unshift(toT + 1); } // 近くの家の形が替わった（替わり続けるあいだは、1 秒に 1 回まで）
      b.x += (T.x - b.x) * oi(dt, 4); b.y += (T.y + ASHI - b.y) * oi(dt, 4); b.z += (T.z - b.z) * oi(dt, 4); hanashi = hanashi || !oshita; // 降りる前から押したままのキーでは、飛び立たない
      if (hanashi && toT > 0.7 && (v.z < 0 || v.y > 0)) tobitatsu(); if (E.Audio) E.Audio.hayasa = 0;
    } else { // 飛び立つ：体を見ている向きへ向けながら翼を上げ、けって上がる
      muki += wrap(K.yaw + M.PI - muki) * oi(dt, 9); ph = TAU * 0.97 * (1 - smooth(0, 1, toT / 0.38));
      if (toT > 0.40) { to = 0; ph = f0 = 0; vel.set(-M.sin(K.yaw) * 5, 3.6, -M.cos(K.yaw) * 5); rel.set(0, 0, 0); dev = rate = pit = roll = 0; tm = 1.8; yaw0 = K.yaw; ugoki("haba", 0.25); haOto(1, 0); }
    }
    maze(dt); if (to === 1 && (st === "oriru" || st === "haba")) haOto(f0, mod(ph, TAU) / TAU); ph = mod(ph, TAU); muki = wrap(muki); yaw0 = K.yaw;
    // 目
    K.kata += (0 - K.kata) * oi(dt, 4); const s = to !== 1 ? 1 : smooth(0.25, 1, toT / toSec);
    me.lerp(mi < 2 ? ME[mi].clone().lerp(ME_TOMARI[mi], s) : ME_TOMARI[2], oi(dt, 5)); basis(); const m = me.clone().applyQuaternion(Q); let k = 1;
    if (to !== 1 && mi < 2) for (let i = 4; i < 13; i++) { const f = i / 12; if (b.y - m.y * f < taka(b.x - m.x * f, b.z - m.z * f) + 0.16) { k = M.max(0.30, (i - 1) / 12); break; } } // 屋根・葉の中に目が入る所では、鳥の方へ寄る
    yoru += (k - yoru) * oi(dt, k < yoru ? 10 : 3); eye.copy(b).addScaledVector(m, -yoru); if (mi < 2) eye.y = M.max(eye.y, taka(eye.x, eye.z) + 0.16);
    cam.position.copy(eye); cam.rotation.set(K.pitch, K.yaw, K.kata);
  }

  E.NaruTobi = {
    MI: ["うしろから", "背中ごし", "鳥の目"], init(k) { K = k; cam = k.camera; }, jumbi(R) { if (!rt) hako(); R.setRenderTarget(rt2); R.compile(qs, qc); }, hajime, tobu, tomaru, yaneY, jimen,
    get mi() { return mi; }, set mi(v) { mi = v; rel.set(0, 0, 0); me.copy(meIma()); },
    get to() { return to; }, get eye() { return eye; }, get tori() { return b; }, get muki() { return muki; },
    get koho() { return !to && koho ? koho.p : null; }, get saki() { return to === 1 ? T : null; }, hakaru, // saki：降りていく先（main.js が、そこの家を先に作り込む）
    kakusu() { if (kata) kata.mesh.visible = false; },
    taka, get _iro() { return { to: ["飛んでいる", "降りていく", "とまっている", "飛び立つ"][to], st, eye: eye.toArray().map((v) => +v.toFixed(2)), tori: b.toArray().map((v) => +v.toFixed(2)), hayasa: +vel.length().toFixed(1), jimen: +(eye.y - jimen(eye.x, eye.z)).toFixed(1), ashi: +(b.y - ASHI - taka(b.x, b.z)).toFixed(2), koho: koho?.p.toArray().map((v) => +v.toFixed(1)) || null }; }, // 確かめ用
  };
})();
