// 沼の葦原（あしはら。10.1-04 浮島ヶ原。2026-12-30）。場面のデータの yoshi の層（升目。tools/lib/yoshi.mjs）から、池・沼（ponds）の水の上に葦を描く。
// ・茂みの面（遠くから見える形）：升目の上に、葦の高さほどの、でこぼこした面を張る。水ぎわは水面まで下ろす
// ・葦の株（近く。目から 550m まで）：葉の束。水ぎわに多く、茂みの中はまばら。遠いほど簡単な形にし、その先は面だけ
// ・穂：秋から冬だけ
// 色は季節で変わる（kaido.js の LEAF の yoshi・yoshiho）。まとめ方・遠くの省き方・季節は kaido.js のしかけ（K）を使う
// 池・沼の中は歩けない（castle.js の walkPolys）ので、当たりは持たない
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const LIST = D.yoshi || [];
  if (!LIST.length) return;
  let seed = 9107; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const merge = (l) => THREE.BufferGeometryUtils.mergeBufferGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)), false);
  const hash = (i, j) => { const s = Math.sin(i * 91.7 + j * 253.3) * 24634.6345; return s - Math.floor(s); };
  // 株（高さ 1 で作り、葦の高さに伸ばす。横は m）：n 本の細長い葉の束。中ほどがふくらみ、上は細くとがる。外の束ほど低く、外へ傾く。長い葉を途中から横へ出す
  const taba = (n, w, leaf) => merge([...Array.from({ length: n }, (_, k) => { const u = k / n, len = 1.06 - 0.3 * u - (k % 3) * 0.05, g = new THREE.OctahedronGeometry(1, 0).scale(w * (1 - 0.2 * u), len / 2, w * 0.7), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i)) < 0.01) p.setY(i, -len * 0.12);
      return g.translate(0, len / 2, 0).rotateZ(-(0.02 + 0.16 * u)).translate(0.05 + 0.42 * Math.sqrt(u), 0, 0).rotateY(k * 2.4); }),
    ...Array.from({ length: leaf }, (_, k) => new THREE.OctahedronGeometry(1, 0).scale(0.05, 0.2, 0.09).translate(0, 0.17, 0).rotateZ(-0.62).translate(0.16 + 0.1 * (k % 3), 0.42 + 0.09 * (k % 4), 0).rotateY(k * 1.9 + 0.7))]);
  const NEAR = taba(10, 0.13, 4), MID = taba(4, 0.27, 0);
  // 穂（秋〜冬）：細い房が、外へうなだれる。1 つの穂は、上の太い房と、先の細い房の 2 つ（前は幅の広いひし形で、近くで札のように見えた）
  const HO = merge(Array.from({ length: 7 }, (_, k) => { const u = k / 7; return merge([new THREE.OctahedronGeometry(1, 0).scale(0.05, 0.07, 0.04).translate(0, 0.05, 0).rotateZ(-0.3), new THREE.OctahedronGeometry(1, 0).scale(0.032, 0.06, 0.028).translate(0, 0.05, 0).rotateZ(-0.95).translate(0.03, 0.085, 0)]).translate(0.06 + 0.44 * Math.sqrt(u), 1.0 - 0.3 * u, 0).rotateY(k * 2.4); }));
  E.Yoshi = { build({ inst, instC, chunks, lam, add, root, glossaryItems }) {
    const tufts = [], place = (x, y, z, h, w) => tufts.push(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(rnd() * 6.28)).multiply(new THREE.Matrix4().makeScale(w, h, w)));
    for (const Y of LIST) { const s = Y.step_m, on = (i, j) => i >= 0 && j >= 0 && i < Y.cols && j < Y.rows && Y.values.charCodeAt(j * Y.cols + i) === 49, H = Y.h_m, L = Y.level;
      // 升の角：葦のない升にふれる角（茂みのふち）は低く、内へ寄せる（ふちが升目の四角に見えないように）
      const corner = (i, j) => { const n = [[-1, -1], [0, -1], [-1, 0], [0, 0]].filter(([a, b]) => on(i + a, j + b)), edge = n.length < 4, r1 = hash(i, j), r2 = hash(i + 311, j + 77); let x = Y.minX + i * s, z = Y.minZ + j * s;
        if (edge && n.length) { const cx = n.reduce((t, v) => t + v[0] + 0.5, 0) / n.length, cz = n.reduce((t, v) => t + v[1] + 0.5, 0) / n.length; x += cx * s * (0.35 + 0.75 * r1); z += cz * s * (0.35 + 0.75 * r2); } else { x += (r1 - 0.5) * s * 0.5; z += (r2 - 0.5) * s * 0.5; }
        return [x, L + H * (edge ? 0.5 + 0.2 * r2 : 0.72 + 0.2 * hash(i + 17, j + 5)), z]; };
      const B = Math.max(1, Math.round(220 / s));
      for (let bj = 0; bj < Y.rows; bj += B) for (let bi = 0; bi < Y.cols; bi += B) { const v = [], c = [];
        const put = (a, ka, b, kb, d, kd) => { for (const [p, k] of [[a, ka], [b, kb], [d, kd]]) { v.push(...p); c.push(k, k, k); } };
        for (let j = bj; j < Math.min(Y.rows, bj + B); j++) for (let i = bi; i < Math.min(Y.cols, bi + B); i++) { if (!on(i, j)) continue;
          const a = corner(i, j), b = corner(i + 1, j), d = corner(i + 1, j + 1), e = corner(i, j + 1), k = 0.86 + 0.2 * hash(i + 7, j + 31), k2 = 0.86 + 0.2 * hash(i + 57, j + 3);
          put(a, k, e, k, d, k); put(a, k2, d, k2, b, k2);
          for (const [n, p, q] of [[on(i, j - 1), b, a], [on(i, j + 1), e, d], [on(i - 1, j), a, e], [on(i + 1, j), d, b]]) { if (n) continue; const lo = (t) => [t[0], L - 0.15, t[2]]; // 水ぎわ：水面まで下ろす（下ほど暗い）
            put(p, 0.8, lo(p), 0.5, lo(q), 0.5); put(p, 0.8, lo(q), 0.5, q, 0.8);
            for (let m = 0; m < 3; m++) { const t = (m + rnd()) / 3, o = 0.3 + rnd() * 0.9, mx = (a[0] + d[0]) / 2, mz = (a[2] + d[2]) / 2, x = p[0] + (q[0] - p[0]) * t, z = p[2] + (q[2] - p[2]) * t, w = Math.hypot(mx - x, mz - z) || 1; place(x + ((mx - x) / w) * o * 0.4, L - 0.1, z + ((mz - z) / w) * o * 0.4, H * (0.8 + rnd() * 0.28), 0.9 + rnd() * 0.5); } }
          if (rnd() < 0.75) place(Y.minX + (i + 0.2 + rnd() * 0.6) * s, L - 0.1, Y.minZ + (j + 0.2 + rnd() * 0.6) * s, H * (0.95 + rnd() * 0.22), 1.3 + rnd() * 0.7); }
        if (!v.length) continue;
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); g.computeBoundingSphere();
        const im = inst(g, Object.assign(lam(0xffffff, { side: THREE.DoubleSide, vertexColors: true }), { name: "葦原" }), [new THREE.Matrix4()]); im.frustumCulled = false; im.castShadow = false; im.userData.sphere = g.boundingSphere.clone(); chunks.push(im);
        const G = new THREE.Group().add(im); G.userData.parts = [im]; G.name = "葦原"; add("yoshi", G); }
      // 用語の札：水ぎわの升を 14m ほどおきに
      const last = []; for (let j = 0; j < Y.rows; j++) for (let i = 0; i < Y.cols; i++) { if (!on(i, j) || (on(i - 1, j) && on(i + 1, j) && on(i, j - 1) && on(i, j + 1))) continue; const x = Y.minX + (i + 0.5) * s, z = Y.minZ + (j + 0.5) * s; if (last.some((p) => Math.hypot(p[0] - x, p[1] - z) < 14)) continue; last.push([x, z]);
        glossaryItems.push({ it: { type: "fac", x, z, r: 5, top: H * 1.1, y: L, info: { term: "葦", sub: Y.name } }, xs: [x - 5, x + 5], zs: [z - 5, z + 5] }); }
    }
    // 田舟（ponds[].yoshi.fune）：長さ 4.6m・幅 1m ほどの平底の舟。前後が少し反り上がり、中に刈った葦の束。hito は棹をさして立つ人（菅笠）。止まったまま（形は創作）
    const fs = LIST.flatMap((Y) => (Y.fune || []).map((f) => ({ ...f, y: Y.level, name: Y.name })));
    if (fs.length) { const bx = (w, h, d, x, y, z, rx = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), W = lam(0x7d6547), IN = lam(0x5e4a34), KUSA = lam(0xa99a58), KI = lam(0x4c5a6a), KASA = lam(0xc2a868), HADA = lam(0xc99b78);
      const ita = merge([...[-0.47, 0.47].flatMap((x) => [bx(0.05, 0.36, 3.2, x, 0.14, 0), bx(0.05, 0.36, 0.8, x, 0.24, 1.94, -0.25), bx(0.05, 0.36, 0.8, x, 0.24, -1.94, 0.25)]), bx(0.94, 0.05, 0.86, 0, 0.12, 1.94, -0.25), bx(0.94, 0.05, 0.86, 0, 0.12, -1.94, 0.25), bx(0.94, 0.34, 0.05, 0, 0.3, 2.34), bx(0.94, 0.34, 0.05, 0, 0.3, -2.34)]), soko = merge([bx(0.94, 0.05, 3.3, 0, 0.0, 0), bx(0.94, 0.05, 0.16, 0, 0.26, 0.7), bx(0.94, 0.05, 0.16, 0, 0.26, -0.9)]);
      const kusa = merge([[-0.2, 0.2], [0.2, 0.2], [0, 0.42]].map(([x, y]) => new THREE.CylinderGeometry(0.17, 0.2, 1.5, 7).rotateX(Math.PI / 2).translate(x, y, 1.35)));
      const mi = merge([bx(0.34, 0.75, 0.24, 0, 0.42, -1.3), bx(0.42, 0.55, 0.27, 0, 1.03, -1.3), bx(0.1, 0.1, 0.5, 0.2, 1.1, -1.1), bx(0.1, 0.1, 0.5, -0.2, 1.2, -1.1)]), kao = new THREE.SphereGeometry(0.11, 7, 6).translate(0, 1.44, -1.3), kasa = new THREE.ConeGeometry(0.33, 0.19, 10).translate(0, 1.58, -1.3), sao = new THREE.CylinderGeometry(0.025, 0.03, 3.6, 5).rotateX(0.28).translate(0.28, 1.1, -0.95);
      const M = (l) => l.map((f) => new THREE.Matrix4().makeTranslation(f.p[0], f.y, f.p[1]).multiply(new THREE.Matrix4().makeRotationY(f.yaw))), all = M(fs), hito = M(fs.filter((f) => f.hito)), G = new THREE.Group(); G.name = "田舟";
      for (const [g, m, l] of [[ita, W, all], [soko, IN, all], [kusa, KUSA, all], ...(hito.length ? [[mi, KI, hito], [kao, HADA, hito], [kasa, KASA, hito], [sao, W, hito]] : [])]) { const im = new THREE.InstancedMesh(g, m, l.length); l.forEach((q, i) => im.setMatrixAt(i, q)); im.frustumCulled = false; G.add(im); } root.add(G);
      for (const f of fs) glossaryItems.push({ it: { type: "fac", x: f.p[0], z: f.p[1], r: 2.4, top: 1, y: f.y, info: { term: "田舟", sub: f.name } }, xs: [f.p[0] - 2.4, f.p[0] + 2.4], zs: [f.p[1] - 2.4, f.p[1] + 2.4] }); }
    // 組の名前は、Godot に書き出したときの見分け（色の読み方。edo_scene.gd）に使う
    add("yoshi", Object.assign(instC(NEAR, Object.assign(lam(0xffffff, { side: THREE.DoubleSide }), { name: "葦" }), tufts, [MID, null]), { name: "葦" }));
    add("yoshiho", Object.assign(instC(HO, Object.assign(lam(0xffffff, { side: THREE.DoubleSide }), { name: "葦の穂" }), tufts.filter((_, i) => i % 2 === 0), [null, null]), { name: "葦の穂" }));
    return tufts.length;
  } };
})();
