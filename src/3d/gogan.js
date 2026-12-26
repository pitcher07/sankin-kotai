// 石垣の護岸（4.6-01 高輪で足した）。データは gogan の層（tools/build_scene.mjs が scene.json の sea.seawall から作る。海岸線にそった線）。
// 海ぎわを石垣で固めた岸。線の上に、水の中（水面の 1.5m 下）から陸の地面の 15cm 上まで石垣の面を立て、陸の側へ 0.9m の天端（上の平らな石）を置く。
// 形は城の堀の石垣（castle.js）と同じ。石垣の外（海の側）の水面より上の地面は描かない（ground.js）。高さ・積み方は推定
// 近くは Blender の護岸（mizu の dodai_gogan を 1m ずつ）に差しかえる（4.7-08）。20m ほどの区切りごとに切りかえる（town.js の staticMerger）
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const F = (D?.gogan?.features || []).filter((f) => f.properties.kind === "ishigaki");

  E.buildGogan = function (scene) {
    if (!F.length) return null;
    const GY = (x, z) => (E.groundMeshY || E.elevLocal)(x, z), isWater = E.isWaterAt || (() => false);
    const bed = E.WATER_LEVEL - 0.6 - 1.5, t = E.Tex.tex("T009");
    // 石の色の違い（3通り）は、区間ごとに材質を分けて出す（前は頂点の色。町と同じまとめ方に入れるため）
    const mats = [0xffffff, 0xededed, 0xf7f5f2].map((c) => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: t || null, color: t ? c : 0x8a847a }));
    const merger = E.Town.staticMerger(), CH = 20; let run = 0, nseg = 0, cur = null;
    const flush = () => { if (!cur) return; const c = cur, G = new THREE.Group(); cur = null;
      c.v.forEach((v, k) => { if (!v.length) return; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(c.uv[k], 2)); g.computeVertexNormals(); G.add(new THREE.Mesh(g, mats[k])); });
      merger.add(new THREE.Group().add(E.Models.swap(G, ["mizu"], () => { const N = new THREE.Group();
        // 区切りは陸の地面の高さに沿って傾けて置き、石は今の図形と同じ石の質感の画像つきの材質にする（用水と同じ。2026-11-22）
        for (const e of c.edges) E.Models.along(N, "mizu", e.a, e.b, null, { only: ["dodai_gogan"], ground: (x, z) => Math.min(GY(x, z), bed), yAt: e.top, mats: { stone: mats[0] } });
        return N; }, 80))); };
    for (const f of F) {
      const P = f.geometry.coordinates.map((c) => E.toLocal(...c)); flush();
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
        let nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L; // 線の左。陸の側でなければ向きを返す
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (isWater(m[0] + nx * 3, m[1] + nz * 3) && !isWater(m[0] - nx * 3, m[1] - nz * 3)) { nx = -nx; nz = -nz; }
        const top = (p) => Math.max(GY(p[0] + nx * 1.2, p[1] + nz * 1.2), GY(p[0] + nx * 0.4, p[1] + nz * 0.4)); // 陸の地面の三角形の高いほう
        const ta = top(a) + 0.15, tb = top(b) + 0.15, a2 = [a[0] + nx * 0.9, a[1] + nz * 0.9], b2 = [b[0] + nx * 0.9, b[1] + nz * 0.9], k3 = i % 3, u0 = run, u1 = run + L; run = u1;
        if (!cur || cur.len > CH) { flush(); cur = { v: [[], [], []], uv: [[], [], []], edges: [], len: 0 }; }
        const quad = (Q, UV) => { for (const k of [0, 1, 2, 0, 2, 3]) { cur.v[k3].push(...Q[k]); cur.uv[k3].push(...UV[k]); } };
        quad([[a[0], bed, a[1]], [b[0], bed, b[1]], [b[0], tb, b[1]], [a[0], ta, a[1]]], [[u0, bed], [u1, bed], [u1, tb], [u0, ta]]); // 海の側の面
        quad([[a[0], ta, a[1]], [b[0], tb, b[1]], [b2[0], tb, b2[1]], [a2[0], ta, a2[1]]], [[u0, 0], [u1, 0], [u1, 0.9], [u0, 0.9]]); // 天端
        quad([[a2[0], ta, a2[1]], [b2[0], tb, b2[1]], [b2[0], tb - 1.2, b2[1]], [a2[0], ta - 1.2, a2[1]]], [[u0, ta], [u1, tb], [u1, tb - 1.2], [u0, ta - 1.2]]); // 陸の側の面（地面の下へ）
        // 近くの護岸の向き：部品の +z（天端の側）が陸の側（nx, nz）を向くように、線の向きを決める
        const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, fw = -uz * nx + ux * nz > 0;
        cur.edges.push({ a: fw ? a : b, b: fw ? b : a, top }); cur.len += L;
        nseg++;
        if (i % 8 === 4) E.Kaido?.glossaryItems.push({ it: { type: "fac", x: m[0], z: m[1], r: 4, top: 1, y: (ta + tb) / 2 - 0.6, info: { term: f.properties.term || "護岸", sub: "石垣" } }, xs: [m[0] - 4, m[0] + 4], zs: [m[1] - 4, m[1] + 4] });
      }
    }
    flush();
    merger.finish("石垣の護岸", scene);
    return { segments: nseg };
  };
})();
