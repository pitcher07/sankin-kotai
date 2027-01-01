// 川の往来（3.10）。日本橋川・堀を、荷を積んだ荷足舟（にたりぶね）、客を乗せた猪牙舟（ちょきぶね）、屋根舟が行き来する。
// 水域に「岸からの距離」の升目（2m）を作り、舟は前方の距離が大きい向きへ舵を切って進む（岸に寄らず川筋に沿う）。
// 行き止まりでは向きを変え、地図の端に近づいたら別の川筋から出直す。船頭・客は people.js が舟の上に描く（E.Boats.list）
// 渡し舟（4.3 川崎宿の六郷の渡し）：場面の ferries（両岸の舟着き a・b。tools/build_scene.mjs）の間を行き来する（initFerries）。
// 4.4-01 で、馬船（umabune）・舳先の竿・舟の今の様子（止まっている岸・着くまでの秒）を足した。足軽が舟に乗るのは watashi.js
// 4.7-08 で、目から NEAR_IN m 内の舟は Blender の舟（fune_<種類>。櫓 ro・竿 sao は別の物で、今と同じく動かす）に差しかえるようにした。
// 舟は動くので、町の部品（town.js）の区画ごとの切りかえではなく、舟ごとに毎コマ距離を見て、今の形（far）と Blender の形（near）の見える・見えないを入れかえる
(function () {
  const E = window.EDO3D;
  const CELL = 2, LOOK = 9;
  let dist = null, gw = 0, gh = 0, x0 = 0, z0 = 0, spots = [];
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const dAt = (x, z) => { const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL); return i < 0 || j < 0 || i >= gw || j >= gh ? 0 : dist[j * gw + i]; };

  // 岸からの距離（2回なめる距離変換。地図の外は岸とみなす）
  function buildField() {
    const B = E.bounds; x0 = B.minX; z0 = B.minZ; gw = Math.ceil((B.maxX - B.minX) / CELL); gh = Math.ceil((B.maxZ - B.minZ) / CELL);
    dist = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) dist[j * gw + i] = i && j && i < gw - 1 && j < gh - 1 && E.isWaterAt(x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL) ? 1e6 : 0;
    const a = CELL, b = CELL * Math.SQRT2;
    for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) { const k = j * gw + i; if (dist[k]) dist[k] = Math.min(dist[k], dist[k - 1] + a, dist[k - gw] + a, dist[k - gw - 1] + b, dist[k - gw + 1] + b); }
    for (let j = gh - 2; j > 0; j--) for (let i = gw - 2; i > 0; i--) { const k = j * gw + i; if (dist[k]) dist[k] = Math.min(dist[k], dist[k + 1] + a, dist[k + gw] + a, dist[k + gw + 1] + b, dist[k + gw - 1] + b); }
    // 舟を出す所：川の真ん中あたり（岸から6m以上）で、地図の端から30m以上内側
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (dist[j * gw + i] >= 6 && Math.min(i, j, gw - i, gh - j) * CELL > 30) spots.push([x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL]);
  }
  // 川筋に沿う向き（まわりで岸からの距離が最も大きく保てる向き）
  const bestHeading = (x, z, around) => { let best = -1, bh = around;
    for (let k = 0; k < 16; k++) { const h = around + (k / 16) * Math.PI * 2, d = dAt(x + Math.sin(h) * LOOK, z + Math.cos(h) * LOOK); if (d > best) { best = d; bh = h; } } return bh; };
  function place(b) {
    const s = spots[Math.floor(rnd() * spots.length)]; b.x = s[0]; b.z = s[1]; b.yaw = bestHeading(b.x, b.z, rnd() * 6.28);
  }

  // ---------- 形 ----------
  const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
  const HULL = lam(0x4a3828), DECK = lam(0x8a6c4c), POLE = lam(0x6a5038);
  const BALE = lam(0xb89a62), CRATE = lam(0x7a6048), MUSHIRO = lam(0xa89060), SUDARE = lam(0xc8b07a, { transparent: true, opacity: 0.75, side: THREE.DoubleSide });
  // 舟の胴：上から見た形（艫は四角、舳先はとがる）を高さ h に押し出す。前が +z
  function hull(L, Bm, h) {
    const s = new THREE.Shape();
    s.moveTo(-Bm / 2, L / 2); s.lineTo(Bm / 2, L / 2); s.lineTo(Bm / 2, -L * 0.15); s.quadraticCurveTo(Bm * 0.35, -L * 0.42, 0, -L / 2); s.quadraticCurveTo(-Bm * 0.35, -L * 0.42, -Bm / 2, -L * 0.15); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); // 押し出しが上へ。形の y → -z（舳先が +z）
    return new THREE.Mesh(g, [DECK, HULL]);
  }
  const bx = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
  function boatMesh(kind, ni) {
    // 渡し舟（watashi）は旅人を乗せる小船（馬入の渡しの小船は長さ5間2尺〈約9.7m〉・20人ほど）。馬船（umabune）は馬が荷を積んだまま横向きに乗る大きな舟（平田船は長さ7間〈約13m〉・幅9尺〈約2.7m〉）。
    // 大きさは国交省「東海道への誘い 川」1201 の馬入の渡しの解説から。形は創作
    const g = new THREE.Group(), T = { choki: [7.5, 1.2], nitari: [9.0, 2.0], yane: [8.0, 1.9], watashi: [10.0, 2.4], umabune: [12.5, 3.0], takase: [13.2, 1.9] }[kind], L = T[0], Bm = T[1];
    g.add(hull(L, Bm, 0.42));
    for (const s of [-1, 1]) g.add(bx(0.08, 0.12, L * 0.7, HULL, s * (Bm / 2 - 0.04), 0.48, -L * 0.05)); // 舷（ふなべり）
    // 櫓：艫から斜め後ろの水へ下ろす
    const ro = new THREE.Group(); ro.position.set(0.25, 0.9, -L / 2 + 0.2); ro.rotation.x = -1.05; ro.add(bx(0.06, 0.06, 3.6, POLE, 0, 0, -1.6)); g.add(ro); g.userData.ro = ro;
    if (kind === "nitari") { // 荷：俵と箱を積み、筵をかける
      for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.8, 8).rotateZ(Math.PI / 2), BALE); m.position.set(i % 2 ? 0.42 : -0.42, 0.7, -0.4 + Math.floor(i / 2) * 0.9); g.add(m); }
      g.add(bx(0.9, 0.5, 0.7, CRATE, 0, 0.67, 1.6)); g.add(bx(1.5, 0.05, 1.2, MUSHIRO, 0, 1.03, 0.05));
    }
    if (kind === "yane") { // 屋根舟：4本の柱に板屋根、まわりに簾
      for (const [x, z] of [[-0.8, -1.4], [0.8, -1.4], [-0.8, 1.6], [0.8, 1.6]]) g.add(bx(0.07, 1.4, 0.07, POLE, x, 1.12, z));
      g.add(bx(1.9, 0.08, 3.6, DECK, 0, 1.85, 0.1));
      for (const s of [-1, 1]) g.add(bx(0.02, 0.5, 3.0, SUDARE, s * 0.82, 1.55, 0.1));
    }
    if (kind === "watashi") { // 渡し舟：幅の広い平らな舟。客が座る床板と、腰掛けの横木
      g.add(bx(Bm - 0.3, 0.05, L * 0.62, DECK, 0, 0.44, 0.1));
      for (const z of [-2.2, -0.6, 1.0, 2.6]) g.add(bx(Bm - 0.2, 0.08, 0.12, HULL, 0, 0.5, z));
    }
    if (kind === "takase") { // 高瀬舟（富士川の笹舟。長さ 13〜13.5m・幅 1.6〜2.1m。富士市の解説）：細長い平底で、舳先が高く反る。中ほどに米俵か塩の俵を積む
      const he = bx(Bm * 0.3, 0.07, 1.9, HULL, 0, 0.58, L / 2 - 0.7); he.rotation.x = -0.26; g.add(he); // 反り上がった舳先
      if (ni) for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 7).rotateZ(Math.PI / 2), ni === "shio" ? MUSHIRO : BALE); m.position.set(i < 8 ? (i % 2 ? 0.38 : -0.38) : (i % 2 ? 0.2 : -0.2), i < 8 ? 0.66 : 1.05, -2.2 + (i < 8 ? Math.floor(i / 2) : (i - 8) * 0.75 + 0.4) * 0.56); g.add(m); }
    }
    if (kind === "umabune") { // 馬船：馬を横向きに立たせる広い床板。両端に低い横木（馬が落ちないよう、床の縁に低い板）
      g.add(bx(Bm - 0.3, 0.05, L * 0.7, DECK, 0, 0.44, 0.1));
      for (const s of [-1, 1]) g.add(bx(0.06, 0.3, L * 0.62, HULL, s * (Bm / 2 - 0.12), 0.6, 0.1));
    }
    if (kind === "watashi" || kind === "umabune" || kind === "takase") { // 渡しの船頭の竿：舳先の船頭が持ち、川底を突いて舟を押す（update で動かす）
      const sao = new THREE.Group(); sao.position.set(-0.55, 1.5, L / 2 - 1.3); sao.rotation.z = -0.3;
      sao.add(bx(0.05, 4.8, 0.05, POLE, 0, -1.2, 0)); g.add(sao); g.userData.sao = sao;
    }
    // 軽くするため、櫓と胴（材質が2つ）以外の部品を材質ごとに1つの形にまとめる（舟1艘を描く回数を十数回 → 数回に）
    const byMat = new Map();
    for (const o of [...g.children]) { if (!o.isMesh || Array.isArray(o.material)) continue;
      o.updateMatrix(); const geo = o.geometry.clone().applyMatrix4(o.matrix); (byMat.get(o.material) || byMat.set(o.material, []).get(o.material)).push(geo.index ? geo.toNonIndexed() : geo); g.remove(o); }
    for (const [mat, list] of byMat) g.add(new THREE.Mesh(THREE.BufferGeometryUtils.mergeBufferGeometries(list, false), mat));
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // 今の形を1つの組（far）に入れ、近くの形（near）は初めて近づいたときに作る
    const far = new THREE.Group(); far.add(...g.children); g.add(far); g.userData.far = far; g.userData.kind = kind;
    return { g, L };
  }
  // ---------- 近くと遠く（4.7-08） ----------
  const NEAR_IN = 100, NEAR_OUT = 120;
  function nearOf(g) {
    const u = g.userData; if (u.near !== undefined) return u.near; u.near = null;
    const name = "fune_" + u.kind; if (!E.Models?.has(name) || location.hash.includes(",noglb")) return null;
    try { const n = E.Models.place(name); n.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); n.visible = false;
      u.nearRo = n.getObjectByName("ro"); u.nearSao = n.getObjectByName("sao"); E.Style?.adopt(n); g.add(n); u.near = n; } catch (e) { console.warn("舟の部品を置けない", name, e); }
    return u.near;
  }
  // 目からの距離で、今の形と Blender の形を入れかえる。櫓・竿の動きは、今の形の角度を Blender の形にも渡す（Blender の櫓・竿は傾けた形で作ってあるので、振る・突く角度だけ）
  function swapBoat(b, cam) {
    const u = b.g.userData; if (!cam) return;
    const d = Math.hypot(b.x - cam.x, b.y - cam.y, b.z - cam.z), want = u.isNear ? d < NEAR_OUT : d < NEAR_IN;
    if (want !== !!u.isNear) { const n = want ? nearOf(b.g) : u.near; if (want && !n) return; u.isNear = want; u.far.visible = !want; if (n) n.visible = want; }
    if (u.isNear) { if (u.nearRo) u.nearRo.rotation.y = u.ro.rotation.y; if (u.nearSao && u.sao) u.nearSao.rotation.x = u.sao.rotation.x; }
  }

  const list = [];
  // 渡し舟の1艘を動かす。周期 T（行き・待つ・帰り・待つ）の中の時刻で、位置・向きを決める。
  // 往きは向こう岸へ向かって右がわ（lane）を通り、着くと桟橋の先で客の乗り降りの間止まり、そのあいだに向きを変え、反対がわへ寄る
  const ease = (t) => t * t * (3 - 2 * t);
  function ferryStep(b) {
    const F = b.ferry, T = 2 * (F.wait + F.cross), tt = ((b.t + F.offset) % T + T) % T;
    const leg = tt < F.wait + F.cross ? 0 : 1, lt = tt - leg * (F.wait + F.cross); // leg 0：a で待って b へ。1：b で待って a へ
    const dir = leg ? -1 : 1, from = leg ? 1 : 0;
    // 乗り降りのための今の様子：dock＝止まって客を乗せている岸（0＝a・1＝b。渡っている間は null）、dockLeft＝出るまでの秒、next＝向かっている岸、eta＝着くまでの秒（watashi.js）
    if (lt < F.wait) { b.dock = from; b.dockLeft = F.wait - lt; b.next = from; b.eta = 0; } else { b.dock = null; b.dockLeft = 0; b.next = 1 - from; b.eta = F.cross - (lt - F.wait); }
    let q, yaw, lane;
    const yawOf = (d) => Math.atan2(F.u[0] * d, F.u[1] * d);
    if (lt < F.wait) { // 待つ：着いたときの向き・がわから、出るときの向き・がわへ（はじめの 12 秒で回る）
      const k = ease(Math.min(1, lt / 12)); q = from; lane = -dir * F.lane + (2 * dir * F.lane) * k;
      const y0 = yawOf(-dir); let d = yawOf(dir) - y0; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw = y0 + d * k;
    } else { const k = ease((lt - F.wait) / F.cross); q = from + dir * k; lane = dir * F.lane; yaw = yawOf(dir);
      // 急な流れ（nagare_m。富士川）：舳先を川上へ少し向けたまま、川下へふくらんで渡る。岸の近くで綱に引かれて舟着きへ戻る（岸に着く前の 1/4 で戻る）
      if (F.nagare) { const t = (lt - F.wait) / F.cross, f = Math.sin(Math.PI * Math.pow(t, 1.35)); lane += F.nagare * f * f; yaw -= dir * Math.sign(F.nagare) * 0.34 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (t < 0.87 ? 1 : 0); } }
    b.x = F.A[0] + F.u[0] * F.len * q + F.n[0] * lane; b.z = F.A[1] + F.u[1] * F.len * q + F.n[1] * lane; b.yaw = yaw;
  }
  // 川筋の線を下る（高瀬舟）
  function kudariStep(b, dt) { const K = b.kudari; K.s += K.v * dt; if (K.s >= K.len.at(-1)) K.s = 0;
    const P = (s) => { let i = 1; while (i < K.len.length - 1 && K.len[i] < s) i++; const u = Math.max(0, Math.min(1, (s - K.len[i - 1]) / (K.len[i] - K.len[i - 1] || 1))), a = K.pts[i - 1], c = K.pts[i]; return [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u]; };
    const a = P(Math.max(0, K.s - 14)), c = P(Math.min(K.len.at(-1), K.s + 14)), l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, u = [(c[0] - a[0]) / l, (c[1] - a[1]) / l], p = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], off = K.off + Math.sin(b.t * 0.11) * 3;
    b.x = p[0] - u[1] * off; b.z = p[1] + u[0] * off; b.yaw = Math.atan2(u[0], u[1]) + Math.sin(b.t * 0.23) * 0.06; }
  // 舟 b が岸 k に着いて乗れるようになるまでの秒（止まって客を乗せている間なら 0）
  const etaTo = (b, k) => { const F = b.ferry; if (b.dock === k) return 0; if (b.dock !== null) return b.dockLeft + F.cross; return b.next === k ? b.eta : b.eta + F.wait + F.cross; };
  const ferries = [];
  E.Boats = {
    list, ferries, etaTo, mesh: boatMesh,
    // 浜に上げた舟と網干し（scene.hama。2026-11-27 小田原宿の千度小路の浜。tools/lib/jokamachi.mjs）：[{ kind: "fune"｜"ami", ll, yaw }]。動かない。
    // 舟は猪牙舟の形（長さ 7.5m）を浜の地面に置き、舳先を海へ向けて少し傾ける（櫓は外す）。網干しは2本の柱と横木に、網（黒い目の粗い布）を掛けた台
    initBeached(scene, items) {
      const g = new THREE.Group(); g.name = "浜の舟・網干し"; const NET = new THREE.MeshLambertMaterial({ color: 0x3b3a34, transparent: true, opacity: 0.78, side: THREE.DoubleSide });
      for (const it of items) { const [x, z] = E.toLocal(...it.ll), y = E.elevLocal(x, z);
        if (it.kind === "fune") { const { g: m } = boatMesh("choki"); if (m.userData.ro) m.userData.ro.visible = false; m.position.set(x, y + 0.05, z); m.rotation.set(0.04, it.yaw, 0.05); g.add(m); }
        else { const m = new THREE.Group(), L = 4.2; for (const s of [-1, 1]) m.add(bx(0.1, 2.0, 0.1, POLE, s * L / 2, 1.0, 0)); m.add(bx(L + 0.3, 0.08, 0.08, POLE, 0, 1.95, 0));
          const net = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.2, 1.5), NET); net.position.set(0, 1.2, 0.02); m.add(net); m.position.set(x, y, z); m.rotation.y = it.yaw; g.add(m); } }
      scene.add(g); return items.length; },
    // 渡し舟：ferries＝[{ name, a, b（経度・緯度）, boats（渡し舟の数）, umabune（馬船の数） }]。舟は周期をずらして出す（渡し舟どうしは等しい間隔、馬船はその間）
    // 夜は1艘目の渡し舟だけ出す（馬入の渡しは船頭が昼夜を限らず詰めていた。国交省 1201）。ほかの舟は人通りと同じ割合で、夜は出ない
    initFerries(scene, list0) {
      const group = new THREE.Group(); group.name = "渡し舟"; let n = 0;
      for (const fr of list0) {
        const A = E.toLocal(...fr.a), B = E.toLocal(...fr.b), dx = B[0] - A[0], dz = B[1] - A[1], len = Math.hypot(dx, dz), u = [dx / len, dz / len];
        // 岸で止まるのは 20 秒（前は 30 秒。川崎で渡し舟を 90 秒ほど待つことがあった。2026-11-20 ユーザーの指摘）
        const cross = len / 1.1, wait = 20, nw = fr.boats || 2, nu = fr.umabune || 0, T = 2 * (wait + cross), kinds = [...Array(nw).fill("watashi"), ...Array(nu).fill("umabune")];
        const F0 = { name: fr.name, A, B, u, len, boats: [] }; ferries.push(F0);
        kinds.forEach((kind, i) => {
          const { g, L } = boatMesh(kind);
          // 出る時刻のずらし方：渡し舟どうしは周期を等しく分け（どの岸でも次の渡し舟までの待ちが同じ長さになるように）、馬船はその間に入れる
          const offset = kind === "watashi" ? (i / nw) * T : ((i - nw + 0.5) / Math.max(nu, nw)) * T;
          // n：往き（a→b）の右がわ。3D は x＝東・z＝南なので、進む向き u の右は (-u.z, u.x)
          const b = { kind, g, L, x: 0, z: 0, yaw: 0, y: E.WATER_LEVEL - 0.6, rank: i === 0 ? 0.1 : kind === "umabune" ? 0.5 : 0.3 + i * 0.05, t: 0, fr: F0, ferry: { A, u, n: [-u[1], u[0]], len, lane: 2.8, cross, wait, offset, ...(fr.nagare_m ? { nagare: fr.nagare_m * (fr.nagare || 1) } : {}) } };
          ferryStep(b); list.push(b); F0.boats.push(b); group.add(g); n++;
        });
      }
      scene.add(group); return n;
    },
    // 高瀬舟（scene.takase。富士川の舟運。10.1-06。2026-12-31）：[{ line_ll（上流 → 下流）, n, speed, source }]。川筋の線を、荷を積んで下る。下の端まで来たら上から出直す
    // 線からのずれ（off）と舟どうしの間（s）は舟ごと。急な流れなので櫓はこがず、舳先と艫の竿で向きを直す
    initTakase(scene, list0) {
      const group = new THREE.Group(); group.name = "高瀬舟"; let n = 0;
      for (const t of list0) { const pts = t.line_ll.map((p) => E.toLocal(...p)), len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        for (let i = 0; i < (t.n || 2); i++) { const { g, L } = boatMesh("takase", "kome"); g.userData.ro.visible = false;
          const b = { kind: "takase", g, L, x: 0, z: 0, yaw: 0, y: E.WATER_LEVEL - 0.6, rank: 0.2 + i * 0.12, t: i * 3.7, kudari: { pts, len, s: (i + 0.3) / (t.n || 2) * len.at(-1), v: t.speed || 2.4, off: (i % 3 - 1) * 5 } }; list.push(b); group.add(g); kudariStep(b, 0); n++; } }
      scene.add(group); return n; },
    init(scene) {
      buildField(); if (!spots.length) return 0;
      const group = new THREE.Group(); group.name = "川の舟";
      for (const [kind, n] of [["choki", 6], ["nitari", 7], ["yane", 2]]) for (let i = 0; i < n; i++) {
        const { g, L } = boatMesh(kind), b = { kind, g, L, x: 0, z: 0, yaw: 0, y: E.WATER_LEVEL - 0.6, speed: kind === "choki" ? 2.2 + rnd() * 0.6 : kind === "yane" ? 0.8 : 0.9 + rnd() * 0.4, steer: 0, rank: rnd() * 0.9, t: rnd() * 10, side: rnd() < 0.5 ? 1 : -1 };
        place(b); list.push(b); group.add(g);
      }
      scene.add(group); this.group = group;
      return list.length;
    },
    // 毎コマ：舟を進める。夜は人通りと同じ割合だけ出す
    update(dt) {
      dt = Math.min(dt, 0.1); // 1コマで大きく進めない（画面を離れて戻ったときなどに、渡し舟が向こう岸の止まりを飛ばして戻ってしまわないように。watashi.js）
      const frac = E.People?.frac ?? 1;
      for (const b of list) {
        b.g.visible = b.rank <= Math.max(0.15, frac) || b === E.Watashi?.riding?.b; // 足軽が乗っている舟は、夜になっても消さない
        b.t += dt;
        if (b.tome) continue; // つないだ舟（initBeached の uku）
        if (b.kudari) { // 川を下る高瀬舟
          kudariStep(b, dt); b.y = E.WATER_LEVEL - 0.6 + Math.sin(b.t * 1.7) * 0.04; b.g.position.set(b.x, b.y - 0.1, b.z); b.g.rotation.set(Math.sin(b.t * 1.3) * 0.018, b.yaw, Math.sin(b.t * 1.6) * 0.02, "YXZ");
          const sao = b.g.userData.sao; if (sao) { const p = (b.t / 4) % 1; sao.rotation.x = p < 0.7 ? -0.2 + 0.7 * (p / 0.7) : 0.5 - 0.7 * ((p - 0.7) / 0.3); }
          const B = E.bounds; if (b.x < B.minX + 4 || b.x > B.maxX - 4 || b.z < B.minZ + 4 || b.z > B.maxZ - 4) b.g.visible = false; continue; }
        if (b.ferry) { // 渡し舟：決まった2点の間を行き来する
          const y0 = b.yaw; ferryStep(b); b.dyaw = b.yaw - y0; b.y = E.WATER_LEVEL - 0.6 + Math.sin(b.t * 1.3) * 0.03;
          b.g.position.set(b.x, b.y - 0.12, b.z); b.g.rotation.set(Math.sin(b.t * 0.9) * 0.012, b.yaw, Math.sin(b.t * 1.1) * 0.015, "YXZ");
          b.g.userData.ro.rotation.y = b.dock === null ? Math.sin(b.t * 2.2) * 0.25 : 0;
          // 竿：渡っている間は、舳先から川底を突いて後ろへ押し（3秒で1回）、すばやく前へ戻す。止まっている間は立てて持つ
          const sao = b.g.userData.sao; if (sao) { const p = (b.t / 3) % 1; sao.rotation.x = b.dock !== null ? 0.1 : p < 0.75 ? -0.25 + 0.85 * (p / 0.75) : 0.6 - 0.85 * ((p - 0.75) / 0.25); }
          swapBoat(b, E.camera?.position);
          continue; }
        // 前方の扇の中で、岸から最も遠い向きへ（まっすぐを少しひいきする）。前に舟がいたら、相手と反対の側へよける
        let best = -1, bh = b.yaw;
        for (const dh of [-0.7, -0.35, 0, 0.35, 0.7]) { const h = b.yaw + dh, d = dAt(b.x + Math.sin(h) * LOOK, b.z + Math.cos(h) * LOOK) - Math.abs(dh) * 1.2; if (d > best) { best = d; bh = h; } }
        let avoid = 0;
        for (const o of list) { if (o === b || !o.g.visible) continue; const rx = o.x - b.x, rz = o.z - b.z, ahead = rx * Math.sin(b.yaw) + rz * Math.cos(b.yaw), side = rx * Math.cos(b.yaw) - rz * Math.sin(b.yaw);
          if (ahead > 0 && ahead < 16 && Math.abs(side) < 3.5) avoid = side > 0 ? -1 : 1; }
        bh += avoid * 0.35 * (dAt(b.x, b.z) > 6 ? 1 : 0);
        const stuck = best < 3; if (stuck) bh = bestHeading(b.x, b.z, b.yaw + Math.PI * 0.5); // 行き止まり：ゆっくり回って向きを変える
        let d = bh - b.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        const rate = stuck ? 0.6 : 0.3; b.yaw += Math.max(-rate * dt, Math.min(rate * dt, d));
        const v = b.speed * (stuck ? 0.15 : best < 5 ? 0.5 : 1);
        b.x += Math.sin(b.yaw) * v * dt; b.z += Math.cos(b.yaw) * v * dt;
        const B = E.bounds; if (Math.min(b.x - B.minX, B.maxX - b.x, b.z - B.minZ, B.maxZ - b.z) < 12 || dAt(b.x, b.z) < 1) place(b); // 地図の端・岸に着いたら出直す
        b.y = E.WATER_LEVEL - 0.6 + Math.sin(b.t * 1.3) * 0.03;
        b.g.position.set(b.x, b.y - 0.12, b.z); b.g.rotation.set(Math.sin(b.t * 0.9) * 0.015, b.yaw, Math.sin(b.t * 1.1) * 0.02, "YXZ");
        b.g.userData.ro.rotation.y = Math.sin(b.t * 2.2) * 0.25; // 櫓を左右に振る
        swapBoat(b, E.camera?.position);
      }
    },
    // Godot へ書き出す（tools/godot/export_fune.js。6.6-05）：岸からの距離の升目と、舟の近くの形（Blender の舟）を作って渡す
    _godot() { for (const b of list) nearOf(b.g); return { CELL, LOOK, dist, gw, gh, x0, z0, NEAR_IN, NEAR_OUT }; },
    // 点 (x, y, z) にある舟の用語（glossary.js）
    pick(x, y, z) {
      for (const b of list) { if (!b.g.visible) continue; const rx = x - b.x, rz = z - b.z, al = rx * Math.sin(b.yaw) + rz * Math.cos(b.yaw), sd = rx * Math.cos(b.yaw) - rz * Math.sin(b.yaw);
        if (Math.abs(al) < b.L / 2 && Math.abs(sd) < (b.kind === "watashi" ? 1.3 : b.kind === "umabune" ? 1.6 : 1.1) && y < b.y + 2.2) return { term: { choki: "猪牙舟", nitari: "荷足舟", yane: "屋根舟", watashi: "渡し舟", umabune: "馬船", takase: "高瀬舟" }[b.kind] }; }
      return null;
    },
  };
})();
