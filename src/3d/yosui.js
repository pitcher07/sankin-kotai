// 道のまん中を流れる用水（4.3 の小田原宿で足した。小田原用水）。データは yosui の層（tools/build_scene.mjs が scene.json の shuku.yosui から作る）。
// 地面は削らず、水路の上の地面を描かない（ground.js）。そこに、石組みの両岸（地面の 6cm 上から底まで）・縁石・水面・底を描き、
// 横丁の口などに渡り板をかける。歩くときは水路に入れず、渡り板の上だけ渡れる（walk.js）。人は水路をよけて歩く（people.js の median_m）。
// 幅・深さ・石組み・渡り板の形は創作。
// 近くは Blender の石組み（mizu の dodai_yosui を 1m ずつ。底まで伸ばす）・縁石（yosui_fuchiishi）・渡り板（yosui_watari）に差しかえる（4.7-08。20m ほどの区切りごと。town.js の staticMerger）。水面と底は今の形
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const LINE = (D.yosui?.features || []).find((f) => f.properties.kind === "yosui");
  const P = LINE ? LINE.geometry.coordinates.map((c) => E.toLocal(...c)) : [];
  const W = LINE?.properties.width_m || 0.9, DEPTH = LINE?.properties.depth_m || 0.6, PLANK = 1.6; // 渡り板の幅（水路に沿う向き）
  const PLANKS = (D.yosui?.features || []).filter((f) => f.properties.kind === "watariita").map((f) => { const [x, z] = E.toLocal(...f.geometry.coordinates), b = ((f.properties.bearing || 0) * Math.PI) / 180; return { x, z, ux: Math.sin(b), uz: -Math.cos(b) }; });
  // 歩けない帯と、渡れる所（walk.js）
  E.Yosui = { line: P, width: W, walkStrips: P.length ? [{ P, w: W + 0.5 }] : [], planks: PLANKS.map((p) => ({ ...p, len: PLANK, w: W + 1.2 })) };

  E.buildYosui = function (scene) {
    if (P.length < 2) return null;
    const grp = new THREE.Group(); grp.name = "用水";
    const wv = [], bv = [], merger = E.Town.staticMerger(), CH = 20;
    let sv = [], suv = [], edges = [], clen = 0, stoneMat = null;
    const hw = W / 2, CAP = 0.5, TOP = 0.08; let run = 0; // 縁石の幅 CAP は、地面を描かない帯（ground.js。水路の幅＋0.5m）より外まで覆う
    const gy = (p) => (E.groundMeshY || E.elevLocal)(p[0], p[1]); // 地面の三角形の上の高さ（ground.js）
    // 点ごとの左右の向き（前後の向きの平均）
    const N = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; });
    const at = (i, o) => [P[i][0] + N[i][0] * o, P[i][1] + N[i][1] * o];
    // 点ごとの左右の縁石の高さ（縁石の内と外の地面の高いほう＋TOP）と、水路の底・水面の基準（低いほうの縁の地面）
    const TOPS = P.map((_, i) => [-1, 1].map((s) => Math.max(gy(at(i, s * hw)), gy(at(i, s * (hw + CAP)))) + TOP));
    const G = P.map((_, i) => Math.min(gy(at(i, -hw)), gy(at(i, hw))));
    // 石組みの区切りを1つの組にして、近くの形の置き方をつける
    const flush = () => { if (!sv.length) return; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(sv, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(suv, 2)); g.computeVertexNormals();
      const G = new THREE.Group().add(new THREE.Mesh(g, stoneMat)), es = edges; sv = []; suv = []; edges = []; clen = 0;
      merger.add(new THREE.Group().add(E.Models.swap(G, ["mizu"], () => { const N = new THREE.Group();
        // 石組みと縁石は、区切りを縁石の高さ（両端の点の間をなだらかにつないだ高さ）に沿って傾けて置く。石は今の図形と同じ石の質感の画像つきの材質にする
        // （前は道筋の点と点の間ごとに高いほうの高さで水平に置いていて、坂で段ができてがたがたに見え、石も無地で白っぽかった。2026-11-22 ユーザーの指摘）
        for (const e of es) { const L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) || 1, yAt = (p) => e.ya + (e.yb - e.ya) * Math.min(1, Math.hypot(p[0] - e.a[0], p[1] - e.a[1]) / L) - TOP;
          E.Models.along(N, "mizu", e.a, e.b, null, { only: ["dodai_yosui"], ground: () => e.bot, yAt, mats: { stone: stoneMat } });
          E.Models.along(N, "mizu", e.a, e.b, null, { only: ["yosui_fuchiishi"], yAt, mats: { stone: stoneMat } }); }
        return N; }, 80))); };
    { const t = E.Tex.tex("T009"); stoneMat = new THREE.MeshLambertMaterial({ map: t || null, color: t ? 0xd8d2c6 : 0x8a847a, side: THREE.DoubleSide }); }
    for (let i = 0; i < P.length - 1; i++) {
      const L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]), u0 = run, u1 = run + L; run = u1;
      if (clen > CH) flush(); clen += L;
      const ga = G[i], gb = G[i + 1];
      for (const s of [-1, 1]) { const ta = TOPS[i][s < 0 ? 0 : 1], tb = TOPS[i + 1][s < 0 ? 0 : 1];
        const a = at(i, s * hw), b = at(i + 1, s * hw), a2 = at(i, s * (hw + CAP)), b2 = at(i + 1, s * (hw + CAP));
        // 岸の石（内がわの面）と縁石（上の面）、縁石の外がわの面（地面の下まで）
        sv.push(a[0], ga - DEPTH, a[1], b[0], gb - DEPTH, b[1], b[0], tb, b[1], a[0], ga - DEPTH, a[1], b[0], tb, b[1], a[0], ta, a[1]);
        suv.push(u0, -DEPTH, u1, -DEPTH, u1, TOP, u0, -DEPTH, u1, TOP, u0, TOP);
        sv.push(a[0], ta, a[1], b[0], tb, b[1], b2[0], tb, b2[1], a[0], ta, a[1], b2[0], tb, b2[1], a2[0], ta, a2[1]);
        suv.push(u0, 0, u1, 0, u1, CAP, u0, 0, u1, CAP, u0, CAP);
        sv.push(a2[0], ta, a2[1], b2[0], tb, b2[1], b2[0], gb - 0.3, b2[1], a2[0], ta, a2[1], b2[0], gb - 0.3, b2[1], a2[0], ga - 0.3, a2[1]);
        suv.push(u0, TOP, u1, TOP, u1, -0.3, u0, TOP, u1, -0.3, u0, -0.3);
        // 近くの石組みと縁石：部品の +z（陸の側）が水路の外を向くように、右の岸（s＝1。線の左 N の側）は a→b、左の岸は b→a に並べる。上の端は縁石の上（TOPS）、下は水路の底まで
        edges.push(s > 0 ? { a, b, ya: ta, yb: tb, bot: Math.min(ga, gb) - DEPTH } : { a: b, b: a, ya: tb, yb: ta, bot: Math.min(ga, gb) - DEPTH }); // ya・yb：始め・終わりの縁石の上の高さ
      }
      const l0 = at(i, -hw), r0 = at(i, hw), l1 = at(i + 1, -hw), r1 = at(i + 1, hw);
      wv.push(l0[0], ga - 0.32, l0[1], r0[0], ga - 0.32, r0[1], r1[0], gb - 0.32, r1[1], l0[0], ga - 0.32, l0[1], r1[0], gb - 0.32, r1[1], l1[0], gb - 0.32, l1[1]);
      bv.push(l0[0], ga - DEPTH, l0[1], r0[0], ga - DEPTH, r0[1], r1[0], gb - DEPTH, r1[1], l0[0], ga - DEPTH, l0[1], r1[0], gb - DEPTH, r1[1], l1[0], gb - DEPTH, l1[1]);
    }
    const mesh = (v, mat, uv, name) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); if (uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.name = name; grp.add(m); return m; };
    flush();
    const mizu = mesh(wv, new THREE.MeshLambertMaterial({ color: 0x5d7f86, side: THREE.DoubleSide }), null, "用水の水面"); if (E.waterNormal) mizu.userData.normalMat = E.waterNormal; // 冬の雪を水面に積もらせない（10.1-11）
    mesh(bv, new THREE.MeshLambertMaterial({ color: 0x3e3a30, side: THREE.DoubleSide }), null, "用水の底");
    // 渡り板：水路を横切る厚板（幅 1.6m、長さ＝水路の幅＋縁石の外まで）
    const { box, lambert, PALETTE } = E.Machiya.parts, wood = lambert(PALETTE.wood), pg = new THREE.Group();
    // 渡り板は、石組みと一緒に材質ごとに1つの形にまとめる（56枚を1枚ずつ描くと重い）。近くは Blender の渡り板（yosui_watari。水路を横切る 2.0・沿う 1.6 で作った形を伸ばす）
    for (const p of PLANKS) { const y = Math.max(...[-1, 0, 1].map((k) => gy([p.x - p.uz * k * (W / 2 + 0.6), p.z + p.ux * k * (W / 2 + 0.6)]))), b = new THREE.Group(); b.position.set(p.x, y, p.z); b.rotation.y = Math.atan2(p.ux, p.uz);
      b.add(box(W + 1.2, 0.09, PLANK, wood, 0, TOP + 0.05, 0)); for (const s of [-0.5, 0, 0.5]) b.add(box(W + 1.2, 0.015, 0.03, lambert(PALETTE.woodDark), 0, TOP + 0.1, s * PLANK * 0.9));
      pg.add(E.Models.swap(b, ["mizu"], () => E.Models.place("mizu", { only: ["yosui_watari"], y: TOP + 0.095, sx: (W + 1.2) / 2.0, sz: PLANK / 1.6 }), 80)); }
    merger.add(pg);
    grp.add(merger.finish("用水の石組みと渡り板"));
    scene.add(grp);
    // 用語の札（glossary.js）：水路の線の上に 8m おき
    const items = E.Kaido?.glossaryItems; if (items) for (let i = 0; i < P.length; i += 4) { const [x, z] = P[i]; items.push({ it: { type: "fac", x, z, r: hw + 0.3, top: 0.5, y: G[i] - DEPTH, info: { term: "用水", name: LINE.properties.name } }, xs: [x - 1, x + 1], zs: [z - 1, z + 1] }); }
    return { length: Math.round(run), planks: PLANKS.length };
  };
})();
