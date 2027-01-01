// 原宿の帯笑園（たいしょうえん。facilities の hanazono。10.1-04。2026-12-30）：花と鉢物を見せる庭。w×d＝敷地。
// 座標は shuku.js と同じ：原点は正面のまん中、-z が道の方、+z が奥。
// 史料に見えるもの：主屋と茶室「望嶽亭」の間の前庭、石畳（延段）、奥の庭、花壇と鉢の棚、芍薬・万年青・松葉蘭・桜草、門の額「帯笑園」（沼津市のパンフレット・解説）。並び・大きさ・形は創作
// 花は季節で変わる（春 芍薬・桜草、夏 蓮の鉢、秋 菊、雛のころ 桜草。冬は葉だけ）。kaido.js のしかけ（E.Hana.build）で描く
(function () {
  const E = window.EDO3D, D = window.EDO_DATA, FA = E.Facilities;
  const { box, frontPlane, lambert, roofMat, texMat, wallOf, PALETTE } = E.Machiya.parts, { hipRoof, pine, leafTree, leafMat, stoneMat, gateS, gateBlocks } = FA.shukuParts;
  const GATE = 1.3;
  // 花壇：[x0, x1, z0, z1, 花]、鉢の棚：[x, z, 長さ]（棚は x の向き）、茶室：[x, z]
  const plan = (p) => { const hw = p.w / 2, d = p.d, z1 = d * 0.56;
    return { beds: [[-hw + 2, -1.6, 7, 10.4, "shaku"], [1.6, hw - 9, 7, 10.4, "shaku"], [-hw + 2, -1.6, 12, 15, "kiku"], [1.6, hw - 9, 12, 15, "sakuraso"], [-hw + 2, -1.6, 16.6, 19.4, "sakuraso"], [1.6, hw - 9, 16.6, 19.4, "kiku"]],
      shelves: [[-hw * 0.52, z1 + 1.5, hw * 0.8], [-hw * 0.52, z1 + 5, hw * 0.8], [hw * 0.36, z1 + 1.5, hw * 0.5]], tea: [hw - 5, 12.5], hasu: [[hw * 0.2, z1 + 5.2], [hw * 0.2 + 1.5, z1 + 5.4], [hw * 0.2 + 3, z1 + 5.2]], z1 }; };
  const potMat = () => [lambert(0x5f7d8c), lambert(0x8a5a42), lambert(0xd8d2c2), lambert(0x4a5a4a)];
  const pots = (p) => plan(p).shelves.flatMap(([x, z, L], k) => { const o = []; for (const [t, y] of [[0, 0.95], [0.5, 0.5]]) for (let i = 0, n = Math.floor(L / 0.62); i < n; i++) o.push([x - L / 2 + (L * (i + 0.5)) / n, y, z - t, (i * 7 + k * 3 + (t ? 2 : 0)) % 4]); return o; });
  function hanazono(p, ground = () => 0) {
    const g = new THREE.Group(), hw = p.w / 2, d = p.d, A = plan(p), green = [0x5c7440, 0x647c47, 0x566d3b].map((c) => leafMat(c)), soil = lambert(0x6e553c), W = lambert(PALETTE.woodDark), pale = lambert(PALETTE.wood);
    // まわりの生垣（2.5m ごとに地面に合わせる）
    const hedge = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2.5)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, h = 1.62 + ((i * 7) % 5) * 0.05, th = 0.64 + ((i * 3) % 4) * 0.04; g.add(box(x0 === x1 ? th : L / n + 0.05, h + 0.4, x0 === x1 ? L / n + 0.05 : th, green[(i * 5) % 3], x, ground(x, z) + h / 2 - 0.2, z)); } };
    hedge(-hw, 0.35, -GATE - 0.4, 0.35); hedge(GATE + 0.4, 0.35, hw, 0.35); hedge(-hw + 0.35, 0, -hw + 0.35, d); hedge(hw - 0.35, 0, hw - 0.35, d); hedge(-hw, d - 0.35, hw, d - 0.35);
    gateS(g, ground, 0, GATE, "honjin_mon");
    { const y = ground(0, 0); g.add(box(1.7, 0.66, 0.07, lambert(0x3b2f26), 0, y + 2.75, -0.35)); g.add(frontPlane(1.55, 0.52, texMat("gaku-taisho", 256, 86, (c, w, h) => { c.fillStyle = "#cdb98a"; c.fillRect(0, 0, w, h); c.fillStyle = "#2a211a"; c.font = `58px ${FA.BRUSH}`; c.textAlign = "center"; c.textBaseline = "middle"; ["園", "笑", "帯"].forEach((t, i) => c.fillText(t, (w * (i + 0.5)) / 3, h / 2 + 2)); }), 0, y + 2.75, -0.39)); } // 額は右から読む
    // 石畳（延段）：門から奥の棚の前まで。長い石と小さな石を取りまぜる
    { const st = [lambert(0xa39c8c), lambert(0x8f897c), lambert(0xb1a999)]; for (let z = 1.2, i = 0; z < A.z1; z += 0.92, i++) { const a = 0.55 + ((i * 37) % 10) * 0.05; for (const [x, w, k] of [[-0.72 + a / 2, a, i % 3], [(a - 0.72 + 0.72) / 2 + 0.03, 1.44 - a - 0.06, (i + 1) % 3]]) g.add(box(w, 0.12, 0.86, st[k], x, ground(x, z) + 0.03, z)); } }
    // 花壇：低い石の縁と土。葉の株（花は E.Hana）
    for (const [x0, x1, z0, z1] of A.beds) { const xc = (x0 + x1) / 2, zc = (z0 + z1) / 2, y = Math.max(ground(x0, z0), ground(x1, z0), ground(x0, z1), ground(x1, z1)), w = x1 - x0, l = z1 - z0; g.add(box(w, 0.7, l, soil, xc, y - 0.1, zc));
      for (const z of [z0, z1]) g.add(box(w + 0.3, 0.8, 0.22, stoneMat(), xc, y - 0.08, z)); for (const x of [x0, x1]) g.add(box(0.22, 0.8, l, stoneMat(), x, y - 0.08, zc)); }
    // 鉢の棚：2段の板の台に、色の違う鉢。奥の棚には葭簀の日よけ
    A.shelves.forEach(([x, z, L], k) => { const y = ground(x, z); for (const [t, h] of [[0, 0.92], [0.5, 0.47]]) g.add(box(L + 0.3, 0.06, 0.42, pale, x, y + h, z - t)); for (let i = 0; i <= Math.ceil(L / 1.8); i++) { const px = x - L / 2 + (L * i) / Math.ceil(L / 1.8); g.add(box(0.08, 1.1, 0.08, W, px, y + 0.45, z + 0.1)); g.add(box(0.08, 0.7, 0.08, W, px, y + 0.2, z - 0.6)); }
      if (k < 2) { for (const s of [-1, 1]) for (const [q, h] of [[0.5, 2.3], [-1.2, 2.05]]) g.add(box(0.09, h, 0.09, W, x + (s * L) / 2, y + h / 2, z + q)); const r = box(L + 0.8, 0.05, 2.3, lambert(0xb9a26a), x, y + 2.2, z - 0.35); r.rotation.x = -0.14; g.add(r); } });
    const pm = potMat(); for (const [x, y, z, c] of pots(p)) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.12, 0.26, 8), pm[c]); m.position.set(x, ground(x, z) + y + 0.13, z); g.add(m); }
    for (const [x, z] of A.hasu) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.45, 0.6, 12), pm[1]); m.position.set(x, ground(x, z) + 0.28, z); g.add(m); }
    // 茶室「望嶽亭」：小さな寄棟の茅葺。前（-z でなく庭の側）をあける
    { const [x, z] = A.tea, y = ground(x, z) + 0.05, F = new THREE.Group(); F.add(box(4.4, 0.4, 4.4, lambert(PALETTE.floor), 0, 0.3, 0)); for (const [a, b] of [[-2, -2], [2, -2], [2, 2], [-2, 2], [-2, 0]]) F.add(box(0.13, 2.4, 0.13, W, a, 1.2, b));
      F.add(box(4.0, 1.9, 0.1, wallOf("plaster"), 0, 1.4, 2)); F.add(box(0.1, 1.9, 4.0, wallOf("plaster"), 2, 1.4, 0)); F.add(box(4.0, 0.5, 0.1, wallOf("plaster"), 0, 2.1, -2)); F.add(hipRoof(-2.3, 2.3, -2.3, 2.3, 2.4, 4.4, roofMat("kaya"), 0.8, PALETTE.woodDark)); F.position.set(x, y, z); g.add(F); }
    // 奥の庭：松と石、広葉樹
    for (const [x, z, s] of trees(p)) (s > 1 ? leafTree : pine)(g, x, ground(x, z) - 0.05, z, s > 1 ? s - 0.35 : s);
    { const st = stoneMat(), geo = new THREE.IcosahedronGeometry(1, 0); for (const [x, z, s] of [[-hw * 0.25, d - 6, 0.8], [-hw * 0.25 + 1.2, d - 5.4, 0.5], [hw * 0.45, d - 7, 0.9], [hw * 0.45 - 1.1, d - 7.6, 0.45]]) { const m = new THREE.Mesh(geo, st); m.scale.set(s, s * 0.8, s * 0.8); m.rotation.y = x; m.position.set(x, ground(x, z) + s * 0.3, z); g.add(m); } }
    return g;
  }
  const trees = (p) => { const hw = p.w / 2, d = p.d; return [[-hw + 4, d - 6, 0.95], [hw * 0.15, d - 4.2, 0.85], [hw - 4, d - 9, 1.0], [-hw * 0.6, d - 11, 0.8], [hw - 3.4, d * 0.55, 1.15], [-hw + 3, 4, 0.8]]; };
  FA.kinds.hanazono = hanazono;
  FA.blockOf.hanazono = (p) => { const hw = p.w / 2, d = p.d, A = plan(p); return [[-hw, -GATE - 0.1, 0, 0.7], [GATE + 0.1, hw, 0, 0.7], [-hw, -hw + 0.7, 0, d], [hw - 0.7, hw, 0, d], [-hw, hw, d - 0.7, d], ...gateBlocks(0, GATE), ...A.beds.map((b) => b.slice(0, 4)), ...A.shelves.map(([x, z, L]) => [x - L / 2, x + L / 2, z - 0.8, z + 0.3]),
    ...A.hasu.map(([x, z]) => [x - 0.6, x + 0.6, z - 0.6, z + 0.6]), [A.tea[0] - 2.2, A.tea[0] + 2.2, A.tea[1] - 2.2, A.tea[1] + 2.2], ...trees(p).map(([x, z]) => [x - 0.3, x + 0.3, z - 0.3, z + 0.3])]; };
  FA.gloss.hanazono = (p) => { const A = plan(p); return [["花園", 4, 2.2, 0.5, p.name], ["花壇", 1.4, 4, 8.7, null, A.beds[0][0] + 5], ["花壇", 1.4, 4, 13.5, null, A.beds[3][0] + 3], ["鉢植え", 1.6, 4, A.shelves[0][1], null, A.shelves[0][0]], ["鉢植え", 1.6, 3, A.shelves[2][1], null, A.shelves[2][0]], ["茶室", 4.5, 2.6, A.tea[1], "望嶽亭", A.tea[0]]]; };

  // ---------- 花（季節で変わる） ----------
  const list = (D.facilities?.features || []).filter((f) => f.properties.kind === "hanazono"); if (!list.length) return;
  const merge = (l) => THREE.BufferGeometryUtils.mergeBufferGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)), false), ico = (r, x, y, z, sy = 1) => new THREE.IcosahedronGeometry(r, 0).scale(1, sy, 1).translate(x, y, z);
  E.Hana = { build({ instC, lam, add, LEAF }) {
    const S = (haru, natsu, aki, hina, shogatsu, fuyu) => ({ haru, natsu, aki, hina, shogatsu, fuyu });
    Object.assign(LEAF, { hanaHa: S(0x6a9048, 0x5f8a44, 0x7f8f4a, 0x7f9a55, 0x7c7f50, 0x7c7f50), shaku: S(0xe39ab0, null, null, null, null, null), kiku: S(null, null, 0xe6c04a, null, null, null), sakuraso: S(0xd98fbd, null, null, 0xd98fbd, null, null), hasu: S(null, 0xeeb8c4, null, null, null, null), omoto: S(0x44703c, 0x44703c, 0x4a7040, 0x44703c, 0x4a7040, 0x4a7040) });
    const kabu = merge([ico(0.24, 0, 0.2, 0, 0.9), ico(0.17, 0.2, 0.15, 0.1), ico(0.17, -0.16, 0.14, -0.14)]), flo = merge([[0, 0.5, 0], [0.18, 0.42, 0.1], [-0.17, 0.44, -0.1], [0.02, 0.4, -0.2]].map(([x, y, z]) => ico(0.085, x, y, z, 0.7))), low = merge([[0, 0.3, 0], [0.16, 0.27, 0.1], [-0.15, 0.28, -0.1], [0.04, 0.27, -0.18], [-0.05, 0.29, 0.18]].map(([x, y, z]) => ico(0.055, x, y, z, 0.7))),
      ha = merge(Array.from({ length: 7 }, (_, k) => new THREE.OctahedronGeometry(1, 0).scale(0.035, 0.17, 0.012).translate(0, 0.17, 0).rotateZ(-0.35 - 0.1 * (k % 3)).rotateY(k * 0.9))), lotus = merge([ico(0.2, 0, 0.75, 0, 0.8), new THREE.CylinderGeometry(0.34, 0.1, 0.06, 8).translate(0.3, 0.55, 0.1), new THREE.CylinderGeometry(0.3, 0.1, 0.06, 8).translate(-0.28, 0.45, -0.1)]);
    const M = { kabu: [], shaku: [], kiku: [], sakuraso: [], omoto: [], hasu: [] };
    for (const f of list) { const p = f.properties, [X, Z] = E.toLocal(...f.geometry.coordinates), r = -(p.bearing || 0) * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r), A = plan(p), at = (x, z, up = 0, rot = 0, s = 1) => { const wx = X + x * cs + z * sn, wz = Z - x * sn + z * cs; return new THREE.Matrix4().makeTranslation(wx, (E.groundMeshY || E.elevLocal)(wx, wz) + up, wz).multiply(new THREE.Matrix4().makeRotationY(rot)).multiply(new THREE.Matrix4().makeScale(s, s, s)); };
      A.beds.forEach(([x0, x1, z0, z1, k]) => { const st = k === "shaku" ? 0.78 : 0.62; for (let x = x0 + 0.45, i = 0; x < x1 - 0.3; x += st, i++) for (let z = z0 + 0.45, j = 0; z < z1 - 0.3; z += st, j++) { const h = Math.sin(i * 12.9 + j * 78.2) * 43758.5, u = h - Math.floor(h), m = at(x + (u - 0.5) * 0.2, z + (((u * 7) % 1) - 0.5) * 0.2, 0.24, u * 6, k === "sakuraso" ? 0.7 + u * 0.2 : 0.85 + u * 0.35); M.kabu.push(m); if (u > 0.12) M[k].push(m); } });
      for (const [x, y, z] of pots(p)) M.omoto.push(at(x, z, y + 0.24, x * 5, 0.9 + ((x * 13.7) % 1) * 0.3)); for (const [x, z] of A.hasu) M.hasu.push(at(x, z, 0.1, x, 1)); }
    const m = () => lam(0xffffff, { side: THREE.DoubleSide });
    add("hanaHa", instC(kabu, m(), M.kabu, [kabu, null])); add("shaku", instC(flo, m(), M.shaku, [flo, null])); add("kiku", instC(flo, m(), M.kiku, [flo, null])); add("sakuraso", instC(low, m(), M.sakuraso, [low, null])); add("omoto", instC(ha, m(), M.omoto, [ha, null])); add("hasu", instC(lotus, m(), M.hasu, [lotus, null]));
  } };
})();
