// 大名の上屋敷（WBS 8.6-01。2026-12-10）。施設の種類 "yashiki"：足軽の旅の終わりに、行列が門を入って前庭に並ぶ所（Godot の tools/yashiki.gd）。
// 座標：原点は表門のまん中・通りの線。-z が通り、+z が屋敷の奥、x が左右。敷地は間口 p.w（84m）・奥行 p.d（70m）ぶんだけ作る
//   （区画の残りは tools/build_kiriezu_scene.mjs の塀と長屋）。
// 並び：通りに面して、両番所つきの長屋門と 2 階建ての表長屋 → 前庭（砂利と敷石）→ 唐破風の玄関と御殿の棟。前庭の左右は塀で仕切り、中門の先は家来の長屋。
// 近くは Blender の部品（tools/blender/yashiki_*.py。形は yashiki_kata.py）、遠くはここの図形。形の根拠と創作の分けは design/edo/kiriezu-minami.md の「上屋敷」
(function () {
  const E = window.EDO3D, FA = E.Facilities;
  const { box, gableRoof, lambert, roofMat, wallOf, PALETTE } = E.Machiya.parts;
  const { pine, leafTree, stoneMat, wall, SW, P, gateS, gateBlocks } = FA.shukuParts;
  const DEP = 5.4, MX = 4.7, GATE = 1.85; // 表長屋の奥行・門の棟の半幅・門の口の半幅
  const NX = 32, NZ = 12, MG = 1.9;       // 前庭の仕切りの塀の x・中門の z・中門の柱の間の半分
  const GX = -14, GZ = 30, GP = 28.65;    // 玄関の x・御殿の正面の壁の z・玄関の奥の壁の z（御殿の縁側の前）
  // 御殿の棟 [x 中心, 正面の z, 横の倍率, 奥の倍率]（もとの部品は 26×13m）
  const TOU = [[-13, GZ, 1, 1], [12, GZ + 6, 0.92, 1.15], [-8, GZ + 19, 1.1, 1.1]];
  // 家来の長屋（仕切りの塀の外）：[x0, 区切りの数, z]
  const NAGAYA = [[-41.5, 1.6, 22], [33.5, 1.6, 22], [-41.5, 1.6, 38], [33.5, 1.6, 38]];
  const BAY = 5.454;
  const TOMO = [22, 30, 15.5, 25.5]; // 供待（供の者が待つ、壁のない腰掛け）x0, x1, z0, z1
  const dims = (p) => ({ hw: (p.w || 84) / 2, d: p.d || 70 });

  // 2 階建ての長屋の列：x0 から x1 まで、通りの側の線 z。rev：向きを返す（屋敷の内がわを -z に向ける）
  function nagaya(g, ground, x0, x1, z, rev, ends) {
    const L = x1 - x0, n = Math.max(1, Math.round(L / BAY)), l = L / n, y = Math.max(ground(x0, z), ground(x1, z), ground((x0 + x1) / 2, z), 0);
    const F = new THREE.Group(), zc = z + DEP / 2;
    F.add(box(L, 4.95, DEP - 0.2, wallOf("plaster"), (x0 + x1) / 2, y + 2.48, zc)); F.add(box(L + 0.02, 2.6, DEP - 0.15, lambert(0x5c6066), (x0 + x1) / 2, y + 1.2, zc));
    for (let x = x0 + l / 4; x < x1; x += l / 2) for (const s of [-1, 1]) F.add(box(1.35, 0.85, 0.1, lambert(0x2b2723), x, y + 3.95, zc + s * (DEP / 2 - 0.08)));
    const r = gableRoof(L, z, z + DEP, 4.95, 7.0, roofMat("kawara"), { front: 0.75, back: 0.75, side: 0.1 }); r.position.set(x0, y, 0); F.add(r);
    F.add(box(L, 0.4, 0.5, lambert(0x3f454c), (x0 + x1) / 2, y + 7.2, zc));
    const gy = (a, b) => ground(a, b);
    const at = (x, ry, only, sx) => P("yashiki_nagaya", { x, z: ry ? z + DEP : z, y, ry, only, sx, ground: gy });
    const fs = [];
    for (let i = 0; i < n; i++) fs.push(() => at(rev ? x0 + l * (i + 1) : x0 + l * i, rev ? Math.PI : 0, ["nagaya", "dodai_nagaya"], l / BAY));
    if (ends[0]) fs.push(() => at(x0, 0, ["tsuma", "dodai_tsuma"], 1));
    if (ends[1]) fs.push(() => at(x1, Math.PI, ["tsuma", "dodai_tsuma"], 1));
    g.add(SW(F, ["yashiki_nagaya"], () => E.Models.chunks(fs, 4), 110));
  }

  // 地面に敷く面（砂利・敷石）。2m の升目で地面に沿わせ、h だけ上げる
  function shiki(g, ground, x0, x1, z0, z1, h, mat) {
    const nx = Math.max(1, Math.ceil((x1 - x0) / 2)), nz = Math.max(1, Math.ceil((z1 - z0) / 2)), v = [], uv = [], id = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz; v.push(x, ground(x, z) + h, z); uv.push(x, z); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; id.push(a, b, a + 1, a + 1, b, b + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(id); geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, mat));
  }

  function yashiki(p, ground = () => 0) {
    const g = new THREE.Group(), { hw } = dims(p), WOOD = lambert(PALETTE.woodDark), kawara = roofMat("kawara");
    // 表長屋と、家来の長屋
    nagaya(g, ground, -hw, -MX, 0, false, [1, 0]); nagaya(g, ground, MX, hw, 0, false, [0, 1]);
    for (const [x, n, z] of NAGAYA) nagaya(g, ground, x, x + n * BAY, z, true, [1, 1]);
    // 表門（長屋門）と両番所
    { const F = new THREE.Group();
      for (const s of [-1, 1]) { F.add(box(0.5, 4.1, 0.45, WOOD, s * 2.06, 2.05, 0.2)); F.add(box(MX - 2.3, 4.1, 5.5, wallOf("plaster"), s * (MX + 2.3) / 2, 2.05, 2.95)); F.add(box(0.1, 3.9, 2, lambert(0x4a3828), s * 1.78, 2.05, 1.5)); }
      F.add(box(MX * 2, 2.0, 5.7, wallOf("plaster"), 0, 5.1, 2.85)); F.add(box(MX * 2, 0.5, 0.45, WOOD, 0, 4.35, 0.1));
      for (const x of [-3, 0, 3]) F.add(box(1.7, 0.8, 0.1, lambert(0x2b2723), x, 5.3, -0.03));
      const r = gableRoof(MX * 2 + 0.9, 0, 5.7, 6.1, 8.5, kawara, { front: 0.95, back: 0.95, side: 0 }); r.position.x = -MX - 0.45; F.add(r); F.add(box(MX * 2 + 0.6, 0.6, 0.6, lambert(0x3f454c), 0, 8.75, 2.85));
      g.add(SW(F, ["yashiki_mon"], () => P("yashiki_mon", { ground }), 140)); }
    for (const s of [-1, 1]) { const x = s * 6.9, F = new THREE.Group(); F.add(box(3.4, 2.75, 1.4, WOOD, x, 1.4, -0.6)); F.add(box(4.0, 0.16, 2.2, kawara, x, 3.2, -0.85));
      g.add(SW(F, ["yashiki_bansho"], () => P("yashiki_bansho", { x, ground }), 90)); }
    // 前庭：砂利と敷石（門 → 玄関）
    shiki(g, ground, -NX, NX, DEP + 0.2, GZ - 1.3, 0.03, lambert(0xb9b0a0));
    const ISHI = stoneMat();
    shiki(g, ground, -1.6, 1.6, 5.8, 23.4, 0.05, ISHI); shiki(g, ground, GX - 1.6, 1.6, 20.4, 23.4, 0.052, ISHI); shiki(g, ground, GX - 1.6, GX + 1.6, 23.4, GP - 4.4, 0.05, ISHI);
    // 仕切りの塀（左右と奥）と中門
    const Wz = GZ + 5;
    for (const s of [-1, 1]) {
      wall(g, ground, s * NX, DEP, s * NX, NZ - MG - 0.25); wall(g, ground, s * NX, NZ + MG + 0.25, s * NX, Wz); wall(g, ground, s < 0 ? -NX : 24.2, Wz, s < 0 ? -26.2 : NX, Wz);
      // 中門：柱の線は x＝±NX。前庭の側を正面にする（-x の門は +x を向く）
      const M = new THREE.Group(); M.position.set(s * NX, 0, NZ); M.rotation.y = s < 0 ? -Math.PI / 2 : Math.PI / 2; // 部品の -z を、前庭の側へ
      const cs = Math.cos(M.rotation.y), sn = Math.sin(M.rotation.y);
      gateS(M, (a, b) => ground(s * NX + a * cs + b * sn, NZ - a * sn + b * cs), 0, MG, "honjin_mon"); g.add(M);
    }
    // 御殿の棟と、唐破風の玄関
    for (const [x, z, sx, sz] of TOU) { const w = 26 * sx, d = 13 * sz, y = Math.max(ground(x, z), ground(x - w / 2, z), ground(x + w / 2, z)), F = new THREE.Group();
      F.add(box(w, 3.6, d, lambert(0xe9e1cc), x, y + 2.3, z + d / 2)); F.add(box(w + 2.4, 0.55, d + 1.4, WOOD, x, y + 0.28, z + d / 2 - 0.5));
      const r = gableRoof(w, z, z + d, 4.2, 9.4, kawara, { front: 1.9, back: 1.9, side: 1.9 }); r.position.set(x - w / 2, y, 0); F.add(r); F.add(box(w, 0.6, 0.6, lambert(0x3f454c), x, y + 9.6, z + d / 2));
      g.add(SW(F, ["yashiki_goten"], () => P("yashiki_goten", { x, z, y, sx, sz, ground }), 150)); }
    { const F = new THREE.Group(), y = ground(GX, GP - 2); for (const s of [-1, 1]) F.add(box(0.36, 3.3, 0.36, WOOD, GX + s * 3, y + 1.65, GP - 4.6)); F.add(box(5.6, 0.55, 3.7, lambert(PALETTE.floor), GX, y + 0.27, GP - 1.8)); F.add(box(3.2, 2.2, 0.1, lambert(0x2f2c29), GX, y + 1.65, GP - 0.06));
      const r = gableRoof(6.5, -4.1, 4.1, 3.75, 5.3, kawara, { front: 0, back: 0, side: 0 }); r.rotation.y = Math.PI / 2; r.position.set(GX, y, GP + 0.9); F.add(r);
      g.add(SW(F, ["yashiki_genkan"], () => P("yashiki_genkan", { x: GX, z: GP, y, ground }), 120)); }
    // 供待：柱と屋根だけの腰掛け（前庭の東）
    { const [x0, x1, z0, z1] = TOMO, y = ground((x0 + x1) / 2, (z0 + z1) / 2), xb = x1 - 4;
      const T = new THREE.Group(); T.position.set(0, y, 0); g.add(T);
      for (let z = z0 + 0.3; z <= z1; z += (z1 - z0 - 0.6) / 3) for (const x of [xb, x1 - 0.2]) T.add(box(0.18, 2.7, 0.18, WOOD, x, 1.3, z));
      T.add(box(0.7, 0.1, z1 - z0 - 0.8, lambert(PALETTE.floor), x1 - 0.7, 0.45, (z0 + z1) / 2)); T.add(box(0.1, 0.4, z1 - z0 - 0.8, WOOD, x1 - 1.0, 0.2, (z0 + z1) / 2)); T.add(box(0.08, 2.5, z1 - z0 - 0.4, lambert(PALETTE.wood), x1 - 0.1, 1.3, (z0 + z1) / 2));
      T.add(box(0.16, 0.2, z1 - z0, WOOD, xb, 2.6, (z0 + z1) / 2)); T.add(box(0.16, 0.2, z1 - z0, WOOD, x1 - 0.2, 2.6, (z0 + z1) / 2));
      const r = gableRoof(z1 - z0, -2.1, 1.9, 2.7, 3.7, kawara, { front: 0.5, back: 0.5, side: 0.4 }); r.rotation.y = -Math.PI / 2; r.position.set((xb + x1 - 0.2) / 2, 0, z0); T.add(r); }
    // 庭木
    for (const [x, z, s] of [[-28.5, 25.5, 1.2], [6.5, 27.5, 1.25], [24, 9.5, 1.0]]) pine(g, x, ground(x, z), z, s);
    for (const [x, z, s] of [[-29, 7.6, 0.9], [29, 32, 1.1]]) leafTree(g, x, ground(x, z), z, s);
    return g;
  }
  FA.yashikiParts = { nagaya }; // 切絵図の敷地の表長屋（shikichi.js。6.5-04）でも使う
  FA.kinds.yashiki = yashiki;
  FA.blockOf.yashiki = (p) => { const { hw } = dims(p), out = [];
    for (const s of [-1, 1]) { const r = (a, b, z0, z1) => out.push([Math.min(s * a, s * b), Math.max(s * a, s * b), z0, z1]);
      r(MX, hw, 0, DEP); r(GATE - 0.1, MX, 0, 5.8); r(5.1, 8.7, -1.4, 0.1);                                     // 表長屋・門のわき（扉を含む）・番所
      r(NX - 0.15, NX + 0.15, DEP, NZ - MG - 0.1); r(NX - 0.15, NX + 0.15, NZ + MG + 0.1, GZ + 5);               // 仕切りの塀
      for (const [a, b] of [[NZ - MG - 0.2, NZ - MG + 0.2], [NZ + MG - 0.2, NZ + MG + 0.2]]) r(NX, NX + 2.0, a, b); } // 中門の柱と扉
    out.push([-NX, -26, GZ + 4.85, GZ + 5.15], [24, NX, GZ + 4.85, GZ + 5.15]);
    for (const [x, n, z] of NAGAYA) out.push([x, x + n * BAY, z, z + DEP]);
    for (const [x, z, sx, sz] of TOU) out.push([x - 13.2 * sx, x + 13.2 * sx, z - 1.3, z + 13 * sz + 0.3]);
    out.push([GX - 2.9, GX + 2.9, GP - 3.7, GZ]); for (const s of [-1, 1]) out.push([GX + s * 3 - 0.25, GX + s * 3 + 0.25, GP - 4.85, GP - 4.35]);
    out.push([TOMO[1] - 1.1, TOMO[1], TOMO[2], TOMO[3]]); for (let z = TOMO[2] + 0.3; z <= TOMO[3]; z += (TOMO[3] - TOMO[2] - 0.6) / 3) out.push([TOMO[1] - 4.15, TOMO[1] - 3.85, z - 0.15, z + 0.15]);
    for (const [x, z] of [[-28.5, 25.5], [6.5, 27.5], [24, 9.5], [-29, 7.6], [29, 32]]) out.push([x - 0.35, x + 0.35, z - 0.35, z + 0.35]);
    return out; };
  // 用語の札：屋敷の全体に 1 つだと、中のどこを見ても同じ札になるので、門・番所・表長屋・玄関・御殿に分ける（[用語, 高さ, 半径, 奥へのずれ, 名前, 横へのずれ]）
  FA.gloss.yashiki = (p) => { const g = [[p.term || "上屋敷", 9, 2.4, 2.7, p.name]];
    for (const s of [-1, 1]) { g.push(["長屋門", 9, 1.4, 2.7, null, s * 3.7], ["番所", 3.6, 1.8, -0.6, null, s * 6.9], ["表長屋", 7, 3.4, 2.7, null, s * 9]); for (let k = 0; k < 4; k++) g.push(["表長屋", 7, 3.8, 2.7, null, s * (16 + 7 * k)]); }
    g.push(["式台", 1.6, 2.9, GP - 1.8, null, GX], ["唐破風", 6, 3.2, GP - 1.8, null, GX], ["供待", 3.6, 5, (TOMO[2] + TOMO[3]) / 2, null, (TOMO[0] + TOMO[1]) / 2]);
    for (const x of [-20, -5, 10]) g.push([p.term || "上屋敷", 8, 8, GZ + 8.5, p.name, x]);
    return g; };
})();
