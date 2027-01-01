// 急な川の岸のしつらえ（富士川。10.1-06。2026-12-31。設計は design/dochu/fujikawa.md）
//   scene.kawagishi：川岸に置く物の並び（scene.json の kawagishi をそのまま）
//     { kind: "jakago", line_ll, rows }   蛇籠：竹で編んだ長い籠に石を詰めた物を、岸の線に沿って並べる（rows 列。2列より多いときは上にも積む）
//     { kind: "dashi", ll, to_ll }        杭出し：岸から川へつき出した2列の杭と横木。間に蛇籠
//     { kind: "ushi", ll, yaw }           牛：丸太を三角に組んだ水よけ。蛇籠で重しをする
//     { kind: "takase", ll, yaw, uku, nimotsu }  高瀬舟。uku は水に浮かべてつなぐ（なければ岸に上げる）。nimotsu は "kome"・"shio"・なし
//     { kind: "ishihara", ring_ll, n }    石の川原：範囲の中に丸い石を n 個まく（道の上・水の中には置かない。道に近いほど多い）
//     { kind: "shiogoya", ll, yaw }       塩焼き小屋：浜の、屋根が低く下りた茅葺きの小屋。戸のない口から、海水を煮つめる釜と塩が見える。屋根の煙出しから煙（蒲原宿。10.1-07）
//     { kind: "tawara", ll, yaw, n }      浜に積んだ米俵 n 俵（三段までの山）。下に丸太を敷く（蒲原の浜の廻米。10.1-07）
//   scene.hayase：早瀬の白波。[{ name, line_ll（上流 → 下流）, w }]。川の水面のすぐ上に、流れの向きに動く白い筋の帯を張る
// 形・大きさは創作（蛇籠・牛という水よけがあったことは絵図と一般の知識）。用語の札「蛇籠」「杭出し」「牛」「高瀬舟」
(function () {
  const E = window.EDO3D;
  const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
  const merge = (l) => THREE.BufferGeometryUtils.mergeBufferGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)), false);
  let bands = [], puffs = [], obi = []; // obi：早瀬の帯の形（Godot へ書き出す用。tools/godot/export_fune.js）

  // 蛇籠の表：石の上に、竹の六つ目の編み目
  function kagoTex() {
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 128; const c = cv.getContext("2d"); let sd = 77; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    c.fillStyle = "#6d6a62"; c.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 260; i++) { const x = rnd() * 256, y = rnd() * 128, r = 6 + rnd() * 9, k = 120 + rnd() * 70; c.fillStyle = `rgb(${k},${k - 3},${k - 12})`; c.beginPath(); c.ellipse(x, y, r, r * 0.75, rnd() * 3, 0, 7); c.fill(); }
    c.strokeStyle = "#8a7440"; c.lineWidth = 3.4; for (let x = -128; x < 384; x += 21.33) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 74, 128); c.stroke(); c.beginPath(); c.moveTo(x, 128); c.lineTo(x + 74, 0); c.stroke(); }
    c.lineWidth = 2.6; for (let y = 8; y < 128; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 4); t.anisotropy = 4; t.encoding = THREE.sRGBEncoding; return t;
  }
  // 早瀬の白い筋：流れの向き（縦）に長い、とぎれとぎれの筋
  function namiTex() {
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = 1024; const c = cv.getContext("2d"); let sd = 991; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 230; i++) { const x = rnd() * 512, y = rnd() * 1024, L = 26 + rnd() * 110, w = 1.6 + rnd() * 4.2, b = (rnd() - 0.5) * 26, a = 0.35 + rnd() * 0.55;
      for (const oy of [0, -1024, 1024]) { c.fillStyle = `rgba(246,248,246,${a})`; c.beginPath(); c.moveTo(x, y + oy); c.quadraticCurveTo(x + b + w, y + oy + L / 2, x, y + oy + L); c.quadraticCurveTo(x + b - w, y + oy + L / 2, x, y + oy); c.fill(); } }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.encoding = THREE.sRGBEncoding; return t;
  }

  const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g; };
  // 米俵：長さ 76cm・径 44cm。両端の丸い「さんだわら」と、縄5本
  const tawaraGeo = () => { const l = [paint(new THREE.CylinderGeometry(0.2, 0.2, 0.72, 10, 1), 0xc2a866)]; for (const s of [-1, 1]) l.push(paint(new THREE.CylinderGeometry(s > 0 ? 0.15 : 0.215, s > 0 ? 0.215 : 0.15, 0.05, 10, 1).translate(0, s * 0.375, 0), 0xb39653)); for (const v of [-0.27, -0.135, 0, 0.135, 0.27]) l.push(paint(new THREE.CylinderGeometry(0.212, 0.212, 0.035, 10, 1, true).translate(0, v, 0), 0x8c7038)); return merge(l).rotateX(Math.PI / 2); };
  // 煙の帯：煙出しから立ち上り、風下へたなびいて細く消える。空はあとから塗る作り（style.js）なので、透ける煙は空の前で消える → 透けない帯にして、色を上へ行くほど空に近づける（浮世絵の塩浜の煙のかき方）
  // 横に4点・縦に KN 段。横の広がりは、いつも見ている人のほうへ向ける（update）
  const KN = 22, KX4 = [-0.5, -0.16, 0.2, 0.5];
  function kemuriObi() {
    const pos = new Float32Array((KN + 1) * 4 * 3), col = [], idx = [], c0 = new THREE.Color(0x9d9c98), c1 = new THREE.Color(0xd9d4c6), c = new THREE.Color();
    for (let i = 0; i <= KN; i++) for (let j = 0; j < 4; j++) { const u = i / KN; c.copy(c0).lerp(c1, Math.min(1, u * 1.15)); const k = j === 1 || j === 2 ? 1.07 : 0.96; col.push(Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k)); if (i < KN && j < 3) { const a = i * 4 + j; idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.frustumCulled = false; m.userData.normalMat = KUU; m.name = "塩焼き小屋の煙"; return m;
  }
  // 塩焼き小屋：間口 5.4m・奥行 7.6m。茅の屋根が低く下り、妻の口（+z）が開いている。中に土の釜と塩の山
  function shioGoya() {
    const l = [], add = (g, c) => l.push(paint(g.index ? g.toNonIndexed() : g, c)), W = 5.4, D = 7.6, eave = 1.35, ridge = 4.1, B = (w, h, d, x, y, z, c) => add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
    const ang = Math.atan2(ridge - eave, W / 2 + 0.5), sl = Math.hypot(ridge - eave, W / 2 + 0.5);
    for (const s of [-1, 1]) { add(new THREE.BoxGeometry(sl + 0.12, 0.36, D + 1.1).rotateZ(-s * ang).translate(s * (W / 4 + 0.25), (ridge + eave) / 2, 0), 0x9a8a62); add(new THREE.BoxGeometry(0.3, 0.12, D + 1.16).rotateZ(-s * ang).translate(s * (W / 2 + 0.42), eave - 0.02, 0), 0x7a6a48); }
    B(0.5, 0.3, D + 1.2, 0, ridge + 0.2, 0, 0x7a6a48); B(1.0, 0.5, 1.7, 0, ridge + 0.5, 0, 0x6a5a40); for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.95, 0.14, 2.1).rotateZ(-s * 0.55).translate(s * 0.36, ridge + 0.92, 0), 0x9a8a62); // 棟の煙出し
    for (const s of [-1, 1]) { B(0.1, 1.3, D, s * W / 2, 0.65, 0, 0x6f5a41); for (const z of [-D / 2, -D / 6, D / 6, D / 2]) B(0.18, 1.5, 0.18, s * W / 2, 0.75, z, 0x5d4a35); }
    const tri = (z) => { const sh = new THREE.Shape(); sh.moveTo(-W / 2, 1.3); sh.lineTo(W / 2, 1.3); sh.lineTo(0.12, ridge - 0.05); sh.lineTo(-0.12, ridge - 0.05); return new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false }).translate(0, 0, z); };
    add(tri(-D / 2 - 0.05), 0x8f7d57); B(W, 1.3, 0.1, 0, 0.65, -D / 2, 0x6f5a41);
    for (const s of [-1, 1]) { B(1.3, 2.0, 0.1, s * (W / 2 - 0.65), 1.0, D / 2, 0x6f5a41); B(0.18, 2.5, 0.18, s * 1.35, 1.25, D / 2, 0x5d4a35); } B(3.2, 0.2, 0.2, 0, 2.4, D / 2, 0x5d4a35);
    B(2.7, 0.72, 3.3, 0, 0.36, -0.6, 0x8b7a63); B(2.3, 0.1, 2.9, 0, 0.75, -0.6, 0x4c4a46); B(2.1, 0.06, 2.7, 0, 0.8, -0.6, 0xdfe3e2); B(0.7, 0.42, 0.1, 0, 0.24, 1.07, 0x2c1d14); B(0.42, 0.22, 0.06, 0, 0.18, 1.11, 0xd8743a); // 土の釜・海水・火の口
    add(new THREE.ConeGeometry(0.55, 0.55, 9).translate(-1.75, 0.28, 2.2), 0xf1efe8); add(new THREE.ConeGeometry(0.4, 0.42, 9).translate(-1.6, 0.21, 1.3), 0xf1efe8); // 塩の山
    for (let i = 0; i < 9; i++) add(new THREE.CylinderGeometry(0.08, 0.08, 1.4, 6).rotateX(Math.PI / 2).translate(1.75 + (i % 3) * 0.17, 0.09 + Math.floor(i / 3) * 0.16, 1.9), 0x7d684b); // 薪
    const m = new THREE.Mesh(merge(l), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.name = "塩焼き小屋"; return m;
  }

  E.Kawagishi = {
    build(scene, items, hayase) {
      const root = new THREE.Group(); root.name = "川岸"; const kago = [], kui = [], maru = [], ishi = [], tawara = [], kemuri = [], gl = E.Kaido?.glossaryItems || [], BR = E.Kaido?.blockRects || [], WY = E.WATER_LEVEL - 0.6;
      const term = (t, sub, x, z, r, top) => gl.push({ it: { type: "fac", x, z, r, top, y: Math.max(WY, E.elevLocal(x, z)), info: { term: t, sub } }, xs: [x - r, x + r], zs: [z - r, z + r] });
      const M = (x, y, z, yaw, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, yaw, rz, "YXZ")), new THREE.Vector3(sx, sy, sz));
      // a から b への丸太
      const log = (a, b, r) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(); maru.push(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(r, l, r))); };
      const KL = 4.6, KR = 0.31, G = (x, z) => Math.max(WY - 0.35, E.elevLocal(x, z)); let sd = 5; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      let n = { jakago: 0, dashi: 0, ushi: 0, takase: 0 };
      for (const it of items) {
        if (it.kind === "jakago") { const P = it.line_ll.map((p) => E.toLocal(...p)); let acc = 0, last = P[0];
          for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
            for (let s = -acc; s < L; s += KL + 0.12) { if (s < 0) continue; const m = [a[0] + u[0] * (s + KL / 2), a[1] + u[1] * (s + KL / 2)], yaw = Math.atan2(u[0], u[1]);
              for (let r = 0; r < (it.rows || 1); r++) { const o = (r - ((it.rows || 1) - 1) / 2) * KR * 2.02, x = m[0] + u[1] * o, z = m[1] - u[0] * o; kago.push(M(x, G(x, z) + KR * 0.72, z, yaw + (rnd() - 0.5) * 0.05)); }
              if ((it.rows || 1) >= 2) kago.push(M(m[0], G(...m) + KR * 2.3, m[1], yaw + (rnd() - 0.5) * 0.06)); BR.push([m[0], m[1], yaw, KR * 2 * (it.rows || 1) + 0.2, KL]); n.jakago++;
              if (Math.hypot(m[0] - last[0], m[1] - last[1]) > 11) { term("蛇籠", "川の水よけ", m[0], m[1], 5, 1.4); last = m; } }
            acc = (L + acc) % (KL + 0.12) ? 0 : 0; } }
        if (it.kind === "dashi") { const a = E.toLocal(...it.ll), b = E.toLocal(...it.to_ll), L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], v = [-u[1], u[0]], top = Math.max(WY + 1.25, G(...a) + 0.25), yaw = Math.atan2(u[0], u[1]); n.dashi++;
          for (const o of [-0.85, 0.85]) { for (let s = 0; s <= L; s += 0.95) { const x = a[0] + u[0] * s + v[0] * o, z = a[1] + u[1] * s + v[1] * o, y0 = WY - 1.4, h = top - y0 + (rnd() - 0.5) * 0.28; kui.push(M(x, y0 + h / 2, z, 0, 1, h, 1, (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.05)); }
            log([a[0] + v[0] * o, top - 0.3, a[1] + v[1] * o], [b[0] + v[0] * o, top - 0.3, b[1] + v[1] * o], 0.09); }
          for (let s = KL / 2; s < L; s += KL + 0.1) for (const [o, y] of [[-0.36, 0], [0.36, 0], [0, 0.52]]) { const x = a[0] + u[0] * s + v[0] * o, z = a[1] + u[1] * s + v[1] * o; kago.push(M(x, top - 0.92 + y, z, yaw)); }
          BR.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, yaw, 2.2, L]); for (let s = 3; s < L; s += 8) term("杭出し", "川の水よけ", a[0] + u[0] * s, a[1] + u[1] * s, 4, 1.6); }
        if (it.kind === "ushi") { const [x, z] = E.toLocal(...it.ll), y = G(x, z) - 0.1, yaw = it.yaw || 0, cs = Math.cos(yaw), sn = Math.sin(yaw), at = (lx, ly, lz) => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs]; n.ushi++;
          log(at(0, 0.1, -3.4), at(0, 2.7, 2.6), 0.13); // 棟木：川上へ高く、後ろは地面へ
          for (const [k, h] of [[1.9, 2.55], [0.1, 1.75], [-1.7, 0.98]]) { log(at(-h * 0.62, 0, k), at(0.16, h + 0.32, k + 0.05), 0.095); log(at(h * 0.62, 0, k), at(-0.16, h + 0.32, k + 0.05), 0.095); log(at(-h * 0.5, h * 0.24, k), at(h * 0.5, h * 0.24, k), 0.08); }
          for (const s of [-1, 1]) log(at(s * 1.25, 0.5, 2.3), at(s * 0.42, 0.26, -2.2), 0.08);
          for (const [lx, ly] of [[-0.62, 0.72], [0, 0.78], [0.62, 0.72], [-0.3, 1.24], [0.32, 1.24]]) { const p = at(lx, ly - 0.05, 0.4); kago.push(M(p[0], p[1], p[2], yaw, 0.86, 0.86, 0.78)); }
          BR.push([x, z, yaw, 3.4, 6.4]); term("牛", "川の水よけ", x, z, 3.2, 3); }
        if (it.kind === "ishihara") { const R = it.ring_ll.map((p) => E.toLocal(...p)), xs = R.map((p) => p[0]), zs = R.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
          const inR = (x, z) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if ((R[i][1] > z) !== (R[j][1] > z) && x < ((R[j][0] - R[i][0]) * (z - R[i][1])) / (R[j][1] - R[i][1]) + R[i][0]) c = !c; return c; };
          const RD = (window.EDO_DATA.roads?.features || []).flatMap((f) => { const c = f.geometry.coordinates.map((p) => E.toLocal(...p)); return c.slice(1).map((b, i) => [c[i], b, (f.properties.width_m || 4) / 2]); });
          const dR = (x, z) => { let m = 1e9; for (const [a, b, h] of RD) { const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(a[0] + dx * u - x, a[1] + dz * u - z) - h); } return m; };
          for (let k = 0, t = 0; k < it.n && t < it.n * 14; t++) { const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0); if (!inR(x, z) || E.isWaterAt?.(x, z)) continue; const d = dR(x, z); if (d < 0.5 || rnd() > (d < 60 ? 1 : 60 / d)) continue;
            const s = 0.1 + Math.pow(rnd(), 3) * 0.55; ishi.push(M(x, E.elevLocal(x, z) + s * 0.12, z, rnd() * 6.3, s, s * (0.5 + rnd() * 0.25), s * (0.7 + rnd() * 0.5), (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3)); k++; } n.ishi = ishi.length; }
        if (it.kind === "tawara") { const [x, z] = E.toLocal(...it.ll), y = G(x, z), yaw = it.yaw || 0, cs = Math.cos(yaw), sn = Math.sin(yaw), N = it.n || 24, W = Math.ceil(N / 5 / 2) * 2, D = 0.44, LT = 0.76; let k = 0; n.tawara = (n.tawara || 0) + N;
          const at = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs]; // 俵は奥行 z の向きに寝かせ、2列に並べて、上の段は1つずつ減らして積む
          for (const lz of [-1, -0.3, 0.3, 1].map((v) => v * LT * 0.86)) { const a = at(-W / 4 * D - 0.3, lz), b = at(W / 4 * D + 0.3, lz); log([a[0], y + 0.07, a[1]], [b[0], y + 0.07, b[1]], 0.07); }
          for (let r = 0; k < N && r < 5; r++) for (const lz of [-LT / 2 - 0.02, LT / 2 + 0.02]) { const m = Math.max(1, W / 2 + 1 - r); for (let i = 0; i < m && k < N; i++, k++) { const p = at((i - (m - 1) / 2) * D, lz + (rnd() - 0.5) * 0.05); tawara.push(M(p[0], y + 0.14 + D / 2 + r * D * 0.84, p[1], yaw + (rnd() - 0.5) * 0.05)); } }
          BR.push([x, z, yaw, (W / 2 + 1) * D + 0.3, LT * 2 + 0.3]); term("米俵", "浜から舟で送る年貢米", x, z, 2.2, 2.2); }
        if (it.kind === "shiogoya") { const [x, z] = E.toLocal(...it.ll), yaw = it.yaw || 0, g = new THREE.Group(), y = Math.min(...[[-3, -4], [3, -4], [-3, 4], [3, 4]].map(([a, b]) => E.elevLocal(x + a * Math.cos(yaw) + b * Math.sin(yaw), z - a * Math.sin(yaw) + b * Math.cos(yaw)))); n.shiogoya = (n.shiogoya || 0) + 1;
          g.add(shioGoya()); g.position.set(x, y, z); g.rotation.y = yaw; root.add(g); BR.push([x, z, yaw, 5.4, 7.6]); term("塩焼き小屋", "海の水を煮つめて塩を作る", x, z, 4.6, 4.6); kemuri.push([x, y + 4.5, z]); }
        if (it.kind === "takase") { const [x, z] = E.toLocal(...it.ll), { g } = E.Boats.mesh("takase", it.nimotsu); if (g.userData.ro) g.userData.ro.visible = false; if (g.userData.sao) g.userData.sao.visible = false;
          g.position.set(x, it.uku ? WY - 0.12 : E.elevLocal(x, z) + 0.05, z); g.rotation.set(0.01, it.yaw || 0, 0.015, "YXZ"); root.add(g); term("高瀬舟", "富士川の舟運", x, z, 6, 1.6); n.takase++; }
      }
      const inst = (g, m, l, name) => { if (!l.length) return; const im = new THREE.InstancedMesh(g, m, l.length); l.forEach((v, i) => im.setMatrixAt(i, v)); im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.name = name; root.add(im); };
      inst(new THREE.CylinderGeometry(KR, KR, KL, 9, 1).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ map: kagoTex() }), kago, "蛇籠");
      inst(new THREE.CylinderGeometry(0.085, 0.1, 1, 7), lam(0x6f5a41), kui, "杭"); inst(new THREE.CylinderGeometry(1, 1, 1, 7), lam(0x7d684b), maru, "丸太");
      if (tawara.length) inst(tawaraGeo(), new THREE.MeshLambertMaterial({ vertexColors: true }), tawara, "米俵");
      for (const [i, [x, y, z]] of kemuri.entries()) for (const k of [0, 1, 2]) { const m = kemuriObi(); root.add(m); puffs.push({ m, x: x + [0, 0.3, -0.25][k], y: y + 0.1, z: z + [0.5, -0.6, 0][k], k: i * 2.1 + k * 2.3, L: [13, 9.5, 6.5][k], h: [1, 0.8, 0.62][k] }); } // 煙は1棟に2筋
      if (ishi.length) { const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), lam(0xffffff), ishi.length), c = new THREE.Color(); ishi.forEach((v, i) => { im.setMatrixAt(i, v); const k = 0.5 + rnd() * 0.24; im.setColorAt(i, c.setRGB(k, k * 0.985, k * 0.94)); }); im.frustumCulled = false; im.receiveShadow = true; im.name = "川原の石"; root.add(im); }
      // 早瀬の白波：川筋の線を 8m ごとに割った帯
      if (hayase.length) { const tex = namiTex();
        for (const h of hayase) { const P = h.line_ll.map((p) => E.toLocal(...p)), Q = [], B = E.bounds; let len = 0; const at = [];
          for (let i = 1; i < P.length; i++) { const L = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]), k = Math.max(1, Math.round(L / 8)); for (let j = i === 1 ? 0 : 1; j <= k; j++) Q.push([P[i - 1][0] + (P[i][0] - P[i - 1][0]) * j / k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * j / k]); }
          const pos = [], uv = [], idx = [], W = h.w * 0.93; let row = 0, prev = false;
          for (let i = 0; i < Q.length; i++) { const a = Q[Math.max(0, i - 2)], b = Q[Math.min(Q.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; if (i) len += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]);
            const inB = Q[i][0] > B.minX - 40 && Q[i][0] < B.maxX + 40 && Q[i][1] > B.minZ - 40 && Q[i][1] < B.maxZ + 40; if (!inB) { prev = false; continue; }
            for (const s of [-1, 1]) { pos.push(Q[i][0] - u[1] * W / 2 * s, 0, Q[i][1] + u[0] * W / 2 * s); uv.push((s + 1) / 2 * W / 26, -len / 46); }
            if (prev) idx.push(row - 2, row - 1, row, row - 1, row + 1, row); row += 2; prev = true; }
          if (!idx.length) continue;
          obi.push({ pos, uv, idx, y: WY + 0.035 });
          const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
          const mk = (sp, op, off) => { const t = tex.clone(); t.needsUpdate = true; t.offset.set(off, 0); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide })); m.position.y = WY + 0.035 + off * 0.02; m.renderOrder = 3; m.name = "早瀬の白波"; m.userData.normalMat = KUU; bands.push({ t, sp, m }); root.add(m); };
          mk(2.1 / 46, 0.72, 0); mk(3.1 / 46, 0.5, 0.37); } }
      scene.add(root); return n;
    },
    // Godot へ書き出す（10.1-11）：早瀬の帯の形と、煙の立つ所・長さ L・太さ h・ずれ k。Godot の tools/kawagishi.gd が同じ決まりで動かす
    _godot: () => ({ hayase: obi, kemuri: puffs.map(({ x, y, z, k, L, h }) => ({ x, y, z, k, L, h })) }),
    update(t, cam) { const ak = 1 - 0.8 * (E.Lights?.night || 0); // 光を受けない板なので、夜は暗くする
      for (const b of bands) { b.t.offset.y = (t * b.sp) % 1; b.m.material.color.setScalar(ak); }
      for (const p of puffs) { const a = p.m.geometry.attributes.position, dx = (cam?.position.x ?? p.x) - p.x, dz = (cam?.position.z ?? p.z + 1) - p.z, l = Math.hypot(dx, dz) || 1, rx = dz / l, rz = -dx / l; // 見ている人から見て横の向き
        if (l > 700) { p.m.visible = false; continue; } p.m.visible = true;
        // 帯の幅は、なびく向き（見ている人から見た）に直角にとる。先は丸くおわる
        const C = []; for (let i = 0; i <= KN; i++) { const u = i / KN, sw = Math.sin(u * 9.5 - t * 0.6 + p.k) * (0.12 + u) * 0.8; C.push([p.x + p.L * 0.6 * u * u + rx * sw, p.y + p.L * (0.95 * u - 0.33 * u * u), p.z - p.L * 0.2 * u * u + rz * sw]); }
        for (let i = 0; i <= KN; i++) { const u = i / KN, w = p.h * (0.34 + 0.95 * u) * Math.min(1, Math.sqrt((1 - u) * 4.5)) * (0.85 + 0.25 * Math.sin(u * 15 - t * 1.1 + p.k)), A = C[Math.max(0, i - 1)], B = C[Math.min(KN, i + 1)], dr = (B[0] - A[0]) * rx + (B[2] - A[2]) * rz, dy = B[1] - A[1], q = Math.hypot(dr, dy) || 1, nr = dy / q, ny = -dr / q;
          for (let j = 0; j < 4; j++) { const k = KX4[j] * w; a.setXYZ(i * 4 + j, C[i][0] + rx * nr * k, C[i][1] + ny * k, C[i][2] + rz * nr * k); } }
        a.needsUpdate = true; p.m.material.color.setScalar(ak); } },
  };
  // 輪郭線のもとになる「面の向き」の描画では、白波を描かない
  const KUU = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
})();
