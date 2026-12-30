// 三島宿の部品（WBS 7.2-05。2026-12-29。設計書 design/shuku/mishima-shuku.md）。施設の種類：
//   taisha（三嶋大社の境内）・kakedoi（千貫樋。谷を渡す木の樋）・tokinokane（時の鐘）
// 三嶋大社の根拠：江戸後期の姿は『東海道分間延絵図』（文化3年〈1806〉）の並び・色（朱の鳥居、石垣、二つの池、総門、三重の塔、朱の楼門と回廊、舞殿、朱の拝殿・本殿、細長い朱の社）。
//   間の長さは今の境内から。今の社殿は安政の地震（1854）のあとの再建なので、形の手本にはしていない。建物の大きさは舞殿・拝殿・本殿が今の建物、ほかは創作。
// 座標：原点は参道の軸が街道の端に来る所、-z が街道の方、+x が道から見て左（西）。
// p.parts：[{ k, x, z, w?, d?, rot?（正面の向き。90＝左〈+x〉、-90＝右を向く）, s?, name?, term? }]（scene.json に書いたまま。池は scene.json の ponds）
(function () {
  const E = window.EDO3D, FA = E.Facilities;
  const { box, frontPlane, gableRoof, lambert, roofMat, wallOf, PALETTE } = E.Machiya.parts;
  const { hipRoof, pine, leafTree, stoneMat, wall, SW, P, shojiBand } = FA.shukuParts;
  const RED = () => lambert(0xb5452e), RED_D = () => lambert(0x8c3626), WHITE = () => wallOf("plaster"), WOOD = () => lambert(PALETTE.woodDark), DARK = () => lambert(0x2b2723), GREEN = () => lambert(0x56705a), GOLD = () => lambert(0xb99a4a);
  // 屋根の材（両面）：檜皮（ひわだ。赤茶）と瓦
  const DS = {}, roofDS = (k) => DS[k] || (DS[k] = Object.assign(roofMat(k === "hiwada" ? "kaya" : "kawara").clone(), { side: THREE.DoubleSide }, k === "hiwada" ? { color: new THREE.Color(0xb48a78) } : {}));
  const cyl = (r0, r1, h, mat, x, y, z, n = 10) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), mat); m.position.set(x, y, z); return m; };
  // 面の並びを1つの形にする（点3つか4つ）
  function faces(list, mat) {
    const v = [], uv = []; for (const q of list) for (const k of q.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) { v.push(...q[k]); uv.push(q[k][0] + q[k][2] * 0.3, q[k][1] * 1.4 + Math.abs(q[k][2])); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return new THREE.Mesh(g, mat);
  }
  // 建物の据える高さ：足もとの四隅とまん中の高いほう（地形をならさない広い境内なので、低い所は石の基壇で埋める）
  function seat(ground, x, z, w, d) { const hs = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([a, b]) => ground(x + (a * w) / 2, z + (b * d) / 2)); return { hy: Math.max(...hs), lo: Math.min(...hs) }; }
  // 腰屋根（四方へ下る軒）：軒の四角 ±ex・±ez（高さ eave）から、上の四角 ±ix・±iz（高さ top）へ
  function skirt(g, ex, ez, ix, iz, eave, top, mat) {
    const A = [[-ex, eave, -ez], [ex, eave, -ez], [ex, eave, ez], [-ex, eave, ez]], B = [[-ix, top, -iz], [ix, top, -iz], [ix, top, iz], [-ix, top, iz]];
    g.add(faces([0, 1, 2, 3].map((k) => { const m = (k + 1) % 4; return [A[m], A[k], B[k], B[m]]; }), mat));
    g.add(box(ex * 2, 0.16, ez * 2, RED_D(), 0, eave - 0.08, 0)); // 軒裏
  }
  // 入母屋の屋根（棟は x の向き）：下は四方へ下る軒、上は切妻。w×d＝壁の外形
  function irimoya(g, w, d, eave, ridge, over, mat, cap = 0x3f454c) {
    const ex = w / 2 + over, ez = d / 2 + over, iz = ez * 0.52, ix = ex - (ez - iz) * 0.9, h1 = eave + (ridge - eave) * 0.42; skirt(g, ex, ez, ix, iz, eave, h1, mat);
    const X = ix + 0.35, Z = iz + 0.2, y = h1 - 0.08;
    g.add(faces([[[X, y, -Z], [-X, y, -Z], [-X, ridge, 0], [X, ridge, 0]], [[-X, y, Z], [X, y, Z], [X, ridge, 0], [-X, ridge, 0]]], mat));
    for (const s of [-1, 1]) { const x = s * (ix - 0.25), t = [[x, h1 - 0.05, -iz], [x, h1 - 0.05, iz], [x, ridge - 0.15, 0]]; g.add(faces([s > 0 ? t : [t[1], t[0], t[2]]], lambert(0xd9cdb6, { side: THREE.DoubleSide }))); }
    g.add(box(2 * X + 0.2, 0.42, 0.46, lambert(cap), 0, ridge + 0.12, 0));
  }
  // 朱の柱と白壁の箱：柱は間（およそ span m）ごと。y0〜y1。open：正面のまん中を何 m あけて見せるか（黒い戸の口）。door：正面の戸（"shoji"・"ita"・null）
  function body(g, w, d, y0, y1, o = {}) {
    const h = y1 - y0, m = (y0 + y1) / 2, nx = Math.max(1, Math.round(w / (o.span || 2.6))), nz = Math.max(1, Math.round(d / (o.span || 2.6))), red = RED(), t = o.post || 0.28;
    g.add(box(w - 0.12, h, d - 0.12, WHITE(), 0, m, 0));
    for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) g.add(box(t, h, t, red, -w / 2 + (w * i) / nx, m, (s * d) / 2));
    for (let i = 1; i < nz; i++) for (const s of [-1, 1]) g.add(box(t, h, t, red, (s * w) / 2, m, -d / 2 + (d * i) / nz));
    for (const y of [y0 + 0.16, y0 + h * 0.42, y1 - 0.14]) { for (const s of [-1, 1]) { g.add(box(w + 0.1, 0.2, 0.12, red, 0, y, (s * d) / 2)); g.add(box(0.12, 0.2, d + 0.1, red, (s * w) / 2, y, 0)); } } // 長押・貫
    const bw = w / nx, front = -d / 2 - 0.06;
    for (let i = 0; i < nx; i++) { const x = -w / 2 + bw * (i + 0.5), c = Math.abs(i - (nx - 1) / 2) < (o.doors ?? 1.1); if (o.door && c) g.add(frontPlane(bw - t, h - 0.45, o.door === "shoji" ? shojiBand() : RED_D(), x, m - 0.08, front, 1));
      else if (o.renji) g.add(frontPlane(bw - t - 0.3, h * 0.36, GREEN(), x, y0 + h * 0.68, front)); }
  }
  // 石段（正面のまん中。高さ h を上る）
  function steps(g, w, h, zf, down) { const n = Math.max(2, Math.round(h / 0.2)); for (let i = 0; i < n; i++) { const top = (h * (i + 1)) / n, z = zf - (n - 1 - i) * 0.32 - 0.16; g.add(box(w, top + down, 0.34, stoneMat(), 0, (top - down) / 2, z)); } return n * 0.32; }
  // 部品を置く組：据える高さ・向き（rot：度）
  function put(g, ground, v, w, d) { const q = Math.abs(v.rot || 0) === 90, { hy, lo } = seat(ground, v.x, v.z, q ? d : w, q ? w : d), H = new THREE.Group(); H.position.set(v.x, hy, v.z); H.rotation.y = -((v.rot || 0) * Math.PI) / 180; g.add(H); return { H, dn: hy - lo + 0.3 }; } // rot 90：正面（-z）が +x を向く

  // ---------- 三嶋大社 ----------
  // 大きな鳥居（明神鳥居の形）：丸い柱を少し内へ傾け、笠木・島木・貫・額束。s＝大きさ（1＝柱の間 4.4m・高さ 6m）
  function torii(g, ground, v) {
    const s = v.s || 1, G = new THREE.Group(), red = RED(), base = Math.min(ground(v.x - 2.3 * s, v.z), ground(v.x + 2.3 * s, v.z), ground(v.x, v.z)); G.position.set(v.x, base, v.z); g.add(G);
    for (const k of [-1, 1]) { const p = cyl(0.24 * s, 0.3 * s, 5.4 * s, red, k * 2.2 * s, 2.65 * s, 0); p.rotation.z = k * 0.035; G.add(p); G.add(cyl(0.42 * s, 0.46 * s, 0.5, stoneMat(), k * 2.3 * s, 0.1, 0)); }
    G.add(box(5.4 * s, 0.26 * s, 0.34 * s, red, 0, 4.25 * s, 0));                                                       // 貫
    G.add(box(5.6 * s, 0.32 * s, 0.42 * s, red, 0, 5.4 * s, 0));                                                        // 島木
    for (const k of [-1, 1]) { const b = box(3.35 * s, 0.3 * s, 0.62 * s, lambert(0x3a3330), k * 1.62 * s, 5.74 * s, 0); b.rotation.z = k * 0.055; G.add(b); } // 笠木（両端が反る）
    G.add(box(0.7 * s, 0.86 * s, 0.14 * s, lambert(0x3a3330), 0, 4.82 * s, -0.1 * s)); G.add(box(0.5 * s, 0.66 * s, 0.03, GOLD(), 0, 4.82 * s, -0.19 * s)); // 額
  }
  // 石垣（正面。v.x0〜v.x1、奥行 1.6m、高さ h）：地面の低い所から積む。4m ごとに高さを決める
  function ishigaki(g, ground, v) { const L = v.x1 - v.x0, n = Math.max(1, Math.round(L / 4)), h = v.h || 1.2;
    for (let i = 0; i < n; i++) { const a = v.x0 + (L * i) / n, b = v.x0 + (L * (i + 1)) / n, c = (a + b) / 2, { hy, lo } = seat(ground, c, v.z, b - a, 1.6); g.add(box(b - a + 0.02, hy + h - lo + 0.3, 1.6, stoneMat(), c, (hy + h + lo - 0.3) / 2, v.z)); g.add(box(b - a + 0.02, 0.16, 1.76, lambert(0x8d877d), c, hy + h + 0.08, v.z)); } }
  // 総門：三間一戸の門（まん中を通る）。w×d、瓦の入母屋
  function somon(g, ground, v) { const w = v.w || 8.4, d = v.d || 4.6, { H, dn } = put(g, ground, v, w, d), red = RED();
    H.add(box(w + 1.2, dn + 0.18, d + 1.2, stoneMat(), 0, (0.18 - dn) / 2, 0));
    for (const x of [-w / 2, -1.7, 1.7, w / 2]) for (const z of [-d / 2, 0, d / 2]) H.add(cyl(0.2, 0.22, 4.1, red, x, 2.2, z, 8));
    for (const k of [-1, 1]) { const c = (k * (w / 2 + 1.7)) / 2, bw = w / 2 - 1.7; H.add(box(bw, 3.1, 0.12, WHITE(), c, 1.75, 0)); H.add(box(bw, 0.8, 0.16, RED_D(), c, 0.6, 0)); H.add(box(0.08, 3.4, 1.55, RED_D(), k * 1.55, 1.9, 0.85)); } // わきの壁・開けた扉
    for (const z of [-d / 2, 0, d / 2]) { H.add(box(w + 0.5, 0.3, 0.26, red, 0, 4.15, z)); H.add(box(w + 0.2, 0.2, 0.14, red, 0, 3.45, z)); }
    irimoya(H, w, d, 4.4, 7.2, 1.5, roofDS("kawara")); }
  // 楼門：二階建ての朱の門。下は三間（まん中を通る。わきは白壁と連子）、上は縁を回した部屋、瓦の入母屋
  function romon(g, ground, v) { const w = v.w || 9.6, d = v.d || 5.6, { H, dn } = put(g, ground, v, w, d), red = RED();
    H.add(box(w + 1.6, dn + 0.3, d + 1.6, stoneMat(), 0, (0.3 - dn) / 2, 0));
    for (const x of [-w / 2, -1.9, 1.9, w / 2]) for (const z of [-d / 2, 0, d / 2]) H.add(cyl(0.24, 0.26, 4.4, red, x, 2.5, z, 10));
    for (const k of [-1, 1]) { const c = (k * (w / 2 + 1.9)) / 2, bw = w / 2 - 1.9; H.add(box(bw, 3.9, d - 0.2, WHITE(), c, 2.25, 0)); for (const s of [-1, 1]) { H.add(box(bw - 0.4, 1.9, 0.06, GREEN(), c, 2.7, s * (d / 2 - 0.06))); for (const y of [0.55, 1.6, 3.85]) H.add(box(bw, 0.18, 0.14, red, c, y, s * (d / 2 - 0.04))); }
      H.add(box(0.1, 3.7, 1.8, RED_D(), k * 1.72, 2.15, d / 2 - 1.0)); }
    for (const z of [-d / 2, 0, d / 2]) H.add(box(w + 0.5, 0.34, 0.3, red, 0, 4.72, z));
    H.add(box(w + 2.0, 0.18, d + 2.0, RED_D(), 0, 5.1, 0));                                                             // 縁
    for (const s of [-1, 1]) { for (const y of [5.5, 5.95]) { H.add(box(w + 1.9, 0.09, 0.09, red, 0, y, s * (d / 2 + 0.92))); H.add(box(0.09, 0.09, d + 1.9, red, s * (w / 2 + 0.92), y, 0)); }
      for (let i = 0; i <= 6; i++) H.add(box(0.1, 0.9, 0.1, red, (-0.5 + i / 6) * (w + 1.84), 5.6, s * (d / 2 + 0.92))); }    // 高欄
    { const U = new THREE.Group(); H.add(U); body(U, w - 0.8, d - 0.8, 5.19, 7.7, { door: "ita", doors: 0.6, renji: true, span: 2.9 }); irimoya(U, w - 0.8, d - 0.8, 7.85, 11.3, 2.0, roofDS("kawara")); } }
  // 回廊：楼門の両わきに延びる屋根つきの廊下。外（-z）は白壁と連子の窓、内は柱だけ。6m ほどずつ、地面の高さに合わせる
  function kairo(g, ground, v) { const L = v.x1 - v.x0, n = Math.max(1, Math.round(L / 5.4)), D = v.d || 3.0, red = RED();
    for (let i = 0; i < n; i++) { const a = v.x0 + (L * i) / n, b = v.x0 + (L * (i + 1)) / n, c = (a + b) / 2, l = b - a, { hy, lo } = seat(ground, c, v.z, l, D), dn = hy - lo + 0.3, K = new THREE.Group(); K.position.set(c, hy, v.z); g.add(K);
      K.add(box(l + 0.02, dn + 0.35, D + 0.8, stoneMat(), 0, (0.35 - dn) / 2, 0)); K.add(box(l + 0.02, 2.5, 0.14, WHITE(), 0, 1.6, -D / 2)); K.add(box(l + 0.02, 0.6, 0.2, RED_D(), 0, 0.65, -D / 2));
      for (const k of [-0.25, 0.25]) K.add(box(l / 2 - 0.7, 1.0, 0.22, GREEN(), k * l, 1.95, -D / 2));
      for (const x of [-l / 2, 0]) for (const z of [-D / 2, D / 2]) K.add(box(0.22, 2.6, 0.22, red, x, 1.65, z)); if (i === n - 1) for (const z of [-D / 2, D / 2]) K.add(box(0.22, 2.6, 0.22, red, l / 2, 1.65, z));
      for (const z of [-D / 2, D / 2]) { K.add(box(l + 0.02, 0.2, 0.26, red, 0, 2.95, z)); K.add(box(l + 0.02, 0.12, 0.24, red, 0, 2.55, z)); }
      const r = gableRoof(l, -D / 2, D / 2, 3.05, 4.25, roofMat("kawara"), { front: 0.75, back: 0.75, side: 0.02 }); r.position.x = -l / 2; K.add(r); } }
  // 舞殿：壁のない吹き放しの建物。高い床に縁、柱だけ
  function buden(g, ground, v) { const w = v.w || 14, d = v.d || 13, { H, dn } = put(g, ground, v, w, d), red = RED(), F = 1.0, w1 = w - 3, d1 = d - 3;
    H.add(box(w, dn + 0.3, d, stoneMat(), 0, (0.3 - dn) / 2, 0)); H.add(box(w1 + 1.6, 0.16, d1 + 1.6, lambert(PALETTE.floor), 0, F, 0)); H.add(box(w1 + 1.3, F - 0.3, d1 + 1.3, DARK(), 0, (F + 0.2) / 2, 0));
    for (let i = 0; i <= 3; i++) for (let j = 0; j <= 3; j++) { if (i % 3 && j % 3) continue; H.add(cyl(0.2, 0.2, 4.0, red, (-0.5 + i / 3) * w1, F + 2.0, (-0.5 + j / 3) * d1, 8)); }
    for (const s of [-1, 1]) { H.add(box(w1 + 0.4, 0.34, 0.26, red, 0, F + 3.85, (s * d1) / 2)); H.add(box(0.26, 0.34, d1 + 0.4, red, (s * w1) / 2, F + 3.85, 0)); H.add(box(w1, 0.5, 0.06, RED_D(), 0, F + 3.4, (s * d1) / 2)); H.add(box(0.06, 0.5, d1, RED_D(), (s * w1) / 2, F + 3.4, 0));
      H.add(box(w1 + 1.6, 0.08, 0.08, red, 0, F + 0.75, s * (d1 / 2 + 0.75))); H.add(box(0.08, 0.08, d1 + 1.6, red, s * (w1 / 2 + 0.75), F + 0.75, 0)); }
    irimoya(H, w1, d1, F + 4.15, F + 8.3, 2.0, roofDS("hiwada")); }
  // 拝殿：石の基壇、朱の柱と白壁、正面に向拝（張り出しの屋根）と石段、檜皮の入母屋
  function haiden(g, ground, v) { const w = v.w || 22, d = v.d || 16, w1 = w - 3, d1 = d - 4, { H, dn } = put(g, ground, v, w, d), red = RED(), B = 1.3;
    H.add(box(w, B + dn, d - 1, stoneMat(), 0, (B - dn) / 2, 0.5)); H.add(box(w1 + 2.2, 0.16, d1 + 2.2, lambert(PALETTE.floor), 0, B + 0.1, 0.5));
    const U = new THREE.Group(); U.position.z = 0.5; H.add(U); body(U, w1, d1, B + 0.18, B + 4.9, { door: "shoji", doors: 1.6, renji: true, span: 2.7, post: 0.34 }); irimoya(U, w1, d1, B + 5.2, B + 11.2, 2.6, roofDS("hiwada"));
    const z0 = 0.5 - d1 / 2, kw = 8.4, kz = z0 - 4.0; for (const k of [-1, 1]) { const gl = ground(v.x + (k * kw) / 2, v.z + kz) - H.position.y; H.add(box(0.38, B + 4.1 - gl, 0.38, red, (k * kw) / 2, (B + 4.1 + gl) / 2, kz)); }
    H.add(box(kw + 0.9, 0.4, 0.36, red, 0, B + 4.1, kz)); { const r = gableRoof(kw + 2.2, kz - 0.4, z0 + 1.6, B + 4.4, B + 6.2, roofDS("hiwada"), { front: 0.9, back: 0, side: 0.3 }); r.position.x = -(kw + 2.2) / 2; H.add(r); }
    { const S = new THREE.Group(); S.position.z = 1 - d / 2; H.add(S); steps(S, kw - 1.2, B, 0, dn); } }
  // 本殿：拝殿の奥。床の高い大きな社。朱の柱・白壁、檜皮の切妻（棟に千木と鰹木）
  function honden(g, ground, v) { const w = v.w || 16, d = v.d || 16, w1 = w - 4, d1 = d - 5, { H, dn } = put(g, ground, v, w, d), B = 1.3, F = 2.2;
    H.add(box(w, B + dn, d, stoneMat(), 0, (B - dn) / 2, 0)); H.add(box(w1 - 0.4, F - B + 0.1, d1 - 0.4, DARK(), 0, (F + B) / 2, 0)); H.add(box(w1 + 2, 0.18, d1 + 2, lambert(PALETTE.floor), 0, F, 0));
    body(H, w1, d1, F + 0.09, F + 5.2, { door: "ita", doors: 0.6, span: 3, post: 0.36 });
    const E0 = F + 5.4, R = F + 11.4, r = gableRoof(w1, -d1 / 2, d1 / 2, E0, R, roofDS("hiwada"), { front: 2.6, back: 1.8, side: 1.6 }); r.position.x = -w1 / 2; H.add(r);
    H.add(box(w1 + 3.4, 0.5, 0.7, lambert(0x4a3a30), 0, R + 0.15, 0)); for (let i = 0; i < 7; i++) { const k = cyl(0.17, 0.17, 1.5, lambert(0x6e5a44), (-0.5 + (i + 0.5) / 7) * w1, R + 0.55, 0, 8); k.rotation.x = Math.PI / 2; H.add(k); } // 鰹木
    for (const s of [-1, 1]) for (const t of [-1, 1]) { const c = box(0.2, 3.2, 0.26, lambert(0x6e5a44), s * (w1 / 2 + 1.35), R + 0.9, t * 0.55); c.rotation.x = t * 0.62; H.add(c); } }                    // 千木
  // 三重の塔：初重 5m 四方。朱の柱と白壁、瓦の軒を三つ重ね、上に相輪
  function to(g, ground, v) { const w = v.w || 5.2, { H, dn } = put(g, ground, v, w + 2, w + 2);
    H.add(box(w + 2, dn + 0.8, w + 2, stoneMat(), 0, (0.8 - dn) / 2, 0)); let y = 0.8;
    for (let i = 0; i < 3; i++) { const s = w * (1 - 0.13 * i), hh = i ? 2.0 : 3.1, ex = s / 2 + 1.75 - i * 0.1, last = i === 2; body(H, s, s, y, y + hh, { door: "ita", doors: 0.6, renji: true, span: s / 3 + 0.01, post: 0.22 });
      if (i) H.add(box(s + 1.0, 0.12, s + 1.0, RED_D(), 0, y + 0.04, 0));
      const nx = w * (1 - 0.13 * (i + 1)) / 2; skirt(H, ex, ex, last ? 0.2 : nx + 0.35, last ? 0.2 : nx + 0.35, y + hh + 0.1, y + hh + (last ? 2.3 : 1.15), roofDS("kawara")); y += hh + (last ? 2.3 : 1.0); }
    const k = lambert(0x5c5a4a); H.add(box(0.7, 0.4, 0.7, k, 0, y + 0.1, 0)); H.add(cyl(0.07, 0.09, 4.6, k, 0, y + 2.4, 0, 6)); for (let i = 0; i < 9; i++) H.add(cyl(0.42 - i * 0.025, 0.42 - i * 0.025, 0.08, k, 0, y + 0.9 + i * 0.28, 0, 10)); { const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), k); b.position.set(0, y + 4.7, 0); H.add(b); } }
  // 小さな社（切妻・朱の柱）：境内の末社・摂社。細長い棟（w が大きい）にもそのまま使う
  function yashiro(g, ground, v) { const w = v.w || 4, d = v.d || 3.6, { H, dn } = put(g, ground, v, w + 1, d + 1), h = Math.min(3.0, 2.0 + d * 0.22);
    H.add(box(w + 1.2, dn + 0.5, d + 1.4, stoneMat(), 0, (0.5 - dn) / 2, 0)); body(H, w, d, 0.5, 0.5 + h, { door: "ita", doors: w > 8 ? 9 : 0.6, span: 2.0, post: 0.2 });
    const r = gableRoof(w, -d / 2, d / 2, 0.5 + h + 0.05, 0.5 + h + d * 0.5, roofDS(v.kawara ? "kawara" : "hiwada"), { front: 0.9, back: 0.6, side: 0.55 }); r.position.x = -w / 2; H.add(r); H.add(box(w + 1.2, 0.26, 0.34, lambert(0x4a3a30), 0, 0.5 + h + d * 0.5 + 0.08, 0)); }
  // 鐘楼（寺の部品。v.base＝石の台の高さ）
  function shoro(g, ground, v) { const by0 = seat(ground, v.x, v.z, 5, 5), b = v.base || 0, by = by0.hy + b, B = new THREE.Group(); B.position.set(v.x, by, v.z);
    if (b) { g.add(box(5.6, by - by0.lo + 0.3, 5.6, stoneMat(), v.x, (by + by0.lo - 0.3) / 2, v.z)); const S = new THREE.Group(); S.position.set(v.x, by0.hy, v.z - 2.8); g.add(S); steps(S, 1.8, b, 0, by0.hy - by0.lo + 0.3); }
    const flat = b ? () => 0 : (x, z) => ground(v.x + x, v.z + z) - by;
    B.add(box(4.2, 0.7, 4.2, stoneMat(), 0, 0.2, 0)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(box(0.26, 3.6, 0.26, WOOD(), sx * 1.5, 0.55 + 1.8, sz * 1.5)); B.add(hipRoof(-1.6, 1.6, -1.6, 1.6, 4.15, 5.6, roofMat("kawara"), 0.9)); B.add(cyl(0.5, 0.6, 1.2, lambert(0x4a5a4e), 0, 2.8, 0));
    g.add(SW(B, ["tera_shoro"], () => P("tera_shoro", { ground: flat }))); }
  // 石燈籠（句碑の所と同じ部品）
  function toro(g, ground, v) { const T = FA.kinds.toro({}, (x, z) => ground(v.x + x, v.z + z)); T.position.set(v.x, 0, v.z); g.add(T); }
  // 池の中の島（r＝半径）：石で囲い、上は草。hashi：右（-x）の岸へ渡す朱の反り橋の長さ。池は scene.json の ponds（地面は水面までくり抜かれるので、島は形で作る）
  function shima(g, ground, v) { const r = v.r || 4, y = ground(v.x, v.z), G = new THREE.Group(), red = RED(); G.position.set(v.x, y, v.z); g.add(G);
    { const m = cyl(r, r + 0.35, 2.6, stoneMat(), 0, -1.28, 0, 14); m.scale.z = 1.18; G.add(m); const t = cyl(r - 0.25, r - 0.1, 0.1, lambert(0x8a8f5c), 0, 0.03, 0, 14); t.scale.z = 1.18; G.add(t); }
    const L = v.hashi || 0, n = 8, w = 1.7, x0 = -(r - 0.7), yA = (t) => 0.12 + 0.95 * Math.sin(Math.PI * t); if (!L) return;
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, xa = x0 - L * a, xb = x0 - L * b, ya = yA(a), yb = yA(b), l = Math.hypot(xb - xa, yb - ya) + 0.03, ang = Math.atan2(yb - ya, xb - xa); const seg = (h, d, mat, dy, z) => { const m = box(l, h, d, mat, (xa + xb) / 2, (ya + yb) / 2 + dy, z); m.rotation.z = ang; G.add(m); };
      seg(0.1, w, lambert(PALETTE.floor), 0, 0); for (const k of [-1, 1]) { seg(0.24, 0.16, red, -0.14, k * (w / 2 - 0.05)); seg(0.09, 0.09, red, 0.8, k * (w / 2 - 0.05)); seg(0.07, 0.07, red, 0.45, k * (w / 2 - 0.05)); } }
    for (let i = 0; i <= 4; i++) for (const k of [-1, 1]) G.add(box(0.13, 1.0, 0.13, red, x0 - (L * i) / 4, yA(i / 4) + 0.45, k * (w / 2 - 0.05)));
    for (const t of [0.33, 0.67]) for (const k of [-1, 1]) G.add(box(0.18, yA(t) + 2.2, 0.18, red, x0 - L * t, (yA(t) - 2.2) / 2, k * 0.6)); }
  // 塀（{ k: "hei", x0, z0, x1, z1 }）
  const hei = (g, ground, v) => wall(g, ground, v.x0, v.z0, v.x1, v.z1);

  // 敷石の参道（{ k: "shikiishi", x0, x1, z0, z1 }。2026-12-29 ユーザーの要望。敷き方・幅は創作）：切石を互い違いに敷いた帯。両わきに縁の石。地面のいちばん高い所に合わせて 4cm 上げる
  let kiriMat = null; function kiriishi() { if (kiriMat) return kiriMat; const N = 512, cv = document.createElement("canvas"); cv.width = cv.height = N; const c = cv.getContext("2d"); let sd = 4177; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    c.fillStyle = "#7d7563"; c.fillRect(0, 0, N, N); const row = N / 4, cols = 3; // 2.4m 四方に、奥行 0.6m・幅 0.8m の石を 4 段
    for (let j = 0; j < 4; j++) for (let i = -1; i <= cols; i++) { const w = N / cols, x = (i + (j % 2 ? 0.5 : 0)) * w, k = ((i + (j % 2 ? 1 : 0) + cols * 2) % cols) + j * 7, v = 172 + ((k * 37) % 29) - 12, t = ((k * 53) % 11) - 5; c.fillStyle = `rgb(${v + 6 + t},${v + 2},${v - 9 - t})`; c.fillRect(x + 3, j * row + 3, w - 6, row - 6); }
    for (let k = 0; k < 700; k++) { c.fillStyle = r() < 0.5 ? "rgba(255,250,238,0.10)" : "rgba(60,56,46,0.09)"; const s = 2 + r() * 9; c.fillRect(r() * N, r() * N, s, s * 0.7); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.encoding = THREE.sRGBEncoding; return (kiriMat = new THREE.MeshLambertMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); }
  function shikiishi(g, ground, v) { const { x0, x1, z0, z1 } = v, nx = Math.max(1, Math.ceil(x1 - x0)), nz = Math.max(1, Math.ceil(z1 - z0)), R = 0.7, top = (x, z) => Math.max(ground(x, z), ground(x + R, z), ground(x - R, z), ground(x, z + R), ground(x, z - R)) + 0.04, P = [], U = [], I = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz; P.push(x, top(x, z), z); U.push((x - (x0 + x1) / 2) / 2.4 + 0.5, z / 2.4); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    // 縁：まわりを一回りして、石の厚みを地面の下まで下ろす
    const edge = [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]; for (const [ax, az, bx, bz] of edge) { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az))); for (let i = 0; i < n; i++) { const q = [i / n, (i + 1) / n].map((t) => [ax + (bx - ax) * t, az + (bz - az) * t]), k = P.length / 3; for (const [x, z] of q) { const y = top(x, z); P.push(x, y, z, x, y - 0.35, z); U.push(0.02, 0.02, 0.02, 0.05); } I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, kiriishi()); m.receiveShadow = true; g.add(m); }

  const MAKE = { shikiishi, torii, ishigaki, somon, romon, kairo, buden, haiden, honden, to, yashiro, shoro, toro, hei, shima,
    matsu: (g, ground, v) => pine(g, v.x, ground(v.x, v.z), v.z, v.s || 1.3), ki: (g, ground, v) => leafTree(g, v.x, ground(v.x, v.z), v.z, v.s || 1.4) };
  FA.kinds.taisha = (p, ground = () => 0) => { const g = new THREE.Group(); for (const v of p.parts || []) { const f = MAKE[v.k]; if (f) f(g, ground, v); else console.warn("taisha の知らない部品", v.k); } return g; };
  // 歩くときに当たる所
  const SIZE = { somon: [8.4, 4.6], romon: [9.6, 5.6], buden: [14, 13], haiden: [22, 16], honden: [16, 16], to: [7.2, 7.2], yashiro: [4, 3.6], shoro: [4.2, 4.2], toro: [0.9, 0.9], matsu: [0.6, 0.6], ki: [0.7, 0.7] };
  FA.blockOf.taisha = (p) => { const out = [];
    for (const v of p.parts || []) { let [w, d] = [v.w || SIZE[v.k]?.[0] || 1, v.d || SIZE[v.k]?.[1] || 1]; if (v.k === "to") w = d = (v.w || 5.2) + 2; if (Math.abs(v.rot || 0) === 90) [w, d] = [d, w]; const r = (x, z, a, b) => out.push([x - a / 2, x + a / 2, z - b / 2, z + b / 2]);
      if (v.k === "torii") for (const s of [-1, 1]) r(v.x + s * 2.28 * (v.s || 1), v.z, 0.9 * (v.s || 1), 0.9 * (v.s || 1));
      else if (v.k === "ishigaki") r((v.x0 + v.x1) / 2, v.z, v.x1 - v.x0, 1.7);
      else if (v.k === "kairo") r((v.x0 + v.x1) / 2, v.z, v.x1 - v.x0, (v.d || 3) + 0.8);
      else if (v.k === "somon") for (const s of [-1, 1]) r(v.x + (s * (w / 2 + 1.5)) / 2, v.z, w / 2 - 1.5, d + 0.3);
      else if (v.k === "romon") for (const s of [-1, 1]) r(v.x + (s * (w / 2 + 1.7)) / 2, v.z, w / 2 - 1.7, d + 0.4);
      else if (v.k === "hei") { const x0 = Math.min(v.x0, v.x1), x1 = Math.max(v.x0, v.x1), z0 = Math.min(v.z0, v.z1), z1 = Math.max(v.z0, v.z1); out.push([x0 - 0.15, x1 + 0.15, z0 - 0.15, z1 + 0.15]); }
      else if (v.k === "haiden") { r(v.x, v.z + 0.5, w, d - 1); r(v.x, v.z - d / 2 - 0.6, 7.4, 2.4); }
      else if (v.k === "shima" || v.k === "shikiishi") continue; // 池の中（水で入れない）
      else if (v.k === "matsu" || v.k === "ki") r(v.x, v.z, 0.5 * (v.s || 1), 0.5 * (v.s || 1));
      else r(v.x, v.z, w + (v.k === "yashiro" ? 1.2 : 0), d + (v.k === "yashiro" ? 1.4 : 0)); }
    return out; };
  // 用語の札：建物ごとに（[用語, 高さ, 半径, 奥へのずれ, 名前, 横へのずれ]）
  const GL = { torii: ["鳥居", 6.5, 3], somon: ["総門", 6, 5], romon: ["楼門", 10, 6], buden: ["舞殿", 8, 8], haiden: ["拝殿", 11, 12], honden: ["本殿", 13, 9], to: ["三重塔", 15, 4], shoro: ["鐘楼", 6, 3] };
  FA.gloss.taisha = (p) => (p.parts || []).filter((v) => GL[v.k] || v.term).map((v) => { const [t, h, r] = GL[v.k] || [v.term, 4, Math.max(v.w || 4, v.d || 4) / 2 + 1]; return [v.term || t, h * (v.k === "torii" ? v.s || 1 : 1), r, v.z, v.name || `${p.name}の${t}`, v.x]; });

  // ---------- 千貫樋（掛樋） ----------
  // 原点は樋のまん中、x が樋の向き（len_m）。樋の底は、足もとの地面のいちばん低い所から h_m（既定 3.3m。川床から樋の上の端までで 1丈5尺＝約4.5m になる）。両端は谷の両岸の地面の高さになり、石積みの台（形は創作）で受ける
  const doi = (p) => ({ L: p.len_m || 71, W: p.w_m || 1.82, H: p.h_m || 3.3, D: p.dep_m || 0.45, B: 5 });
  const doiY = (p, ground) => { const { L, H } = doi(p); let lo = Infinity; for (let x = -L / 2; x <= L / 2; x += 1) lo = Math.min(lo, ground(x, 0)); return lo + H; };
  FA.kinds.kakedoi = (p, ground = () => 0) => {
    const g = new THREE.Group(), { L, W, D, B } = doi(p), Y = doiY(p, ground), wood = lambert(0x6b543c), dark = WOOD(), x0 = -L / 2 + B, x1 = L / 2 - B, n = Math.max(2, Math.round((x1 - x0) / 5.4));
    // 樋：底板・両わきの板・水・上の貫（板は 5.4m ごとに継ぐ）
    for (let i = 0; i < Math.round(L / 5.4); i++) { const m = Math.round(L / 5.4), l = L / m, x = -L / 2 + l * (i + 0.5); g.add(box(l - 0.03, 0.12, W + 0.3, wood, x, Y - 0.06, 0)); for (const s of [-1, 1]) g.add(box(l - 0.03, D + 0.1, 0.1, wood, x, Y + D / 2, s * (W / 2 + 0.05))); }
    g.add(box(L, 0.04, W, lambert(0x5d7f88), 0, Y + D * 0.7, 0));
    for (let i = 0; i <= Math.round(L / 1.8); i++) { const x = -L / 2 + 0.2 + ((L - 0.4) * i) / Math.round(L / 1.8); g.add(box(0.12, 0.12, W + 0.5, dark, x, Y + D + 0.08, 0)); for (const s of [-1, 1]) g.add(box(0.12, D + 0.3, 0.1, dark, x, Y + D / 2, s * (W / 2 + 0.15))); }
    for (const s of [-1, 1]) g.add(box(L, 0.24, 0.22, dark, 0, Y - 0.24, s * (W / 2 - 0.15)));                               // 桁
    // 足（木組みの橋脚）：2本の柱を外へ開き、貫と筋かいを入れる
    for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; if (Y - 0.6 - Math.max(ground(x, -W), ground(x, W), ground(x, 0)) < 0.25) continue; /* 岸の上：足はいらない */ g.add(box(0.26, 0.26, W + 1.0, dark, x, Y - 0.48, 0));
      for (const s of [-1, 1]) { const zt = W / 2, zb = W / 2 + 0.75, gl = ground(x, s * zb) - 0.25, h = Y - 0.6 - gl, ln = Math.hypot(h, zb - zt), c = box(0.26, ln, 0.26, dark, x, (Y - 0.6 + gl) / 2, (s * (zt + zb)) / 2); c.rotation.x = -s * Math.atan2(zb - zt, h); g.add(c); }
      const h = Y - ground(x, 0); if (h > 1.8) for (const k of h > 3.4 ? [0.33, 0.68] : [0.5]) g.add(box(0.12, 0.2, W + 1.5 - k * 0.7, dark, x, Y - 0.6 - (h - 0.6) * (1 - k), 0)); }
    // 両端の石積みの台
    for (const s of [-1, 1]) { const c = s * (L / 2 - B / 2 + 1), { lo } = seat(ground, c, 0, B + 2, W + 2); g.add(box(B + 2, Y - 0.12 - lo + 0.3, W + 2.2, stoneMat(), c, (Y - 0.12 + lo - 0.3) / 2, 0)); }
    return g;
  };
  FA.blockOf.kakedoi = (p) => { const { L, W, B } = doi(p), out = [], n = Math.max(2, Math.round((L - 2 * B) / 5.4)); for (const s of [-1, 1]) { const c = s * (L / 2 - B / 2 + 1); out.push([c - B / 2 - 1, c + B / 2 + 1, -W / 2 - 1.1, W / 2 + 1.1]); }
    for (let i = 0; i <= n; i++) { const x = -L / 2 + B + ((L - 2 * B) * i) / n; for (const s of [-1, 1]) out.push([x - 0.2, x + 0.2, s * (W / 2 + 0.6) - 0.25, s * (W / 2 + 0.6) + 0.25]); } return out; };
  FA.gloss.kakedoi = (p) => ["掛樋", 6.5, (p.len_m || 71) / 4, 0, p.name];

  // ---------- 時の鐘 ----------
  // 石の台（高さ 1.4m）の上の鐘つき堂。敷地 w×d、正面は街道の方（-z）。まわりは生け垣でなく、ひくい木の柵
  FA.kinds.tokinokane = (p, ground = () => 0) => { const g = new THREE.Group(), d = p.d || 8, w = p.w || 8, v = { x: 0, z: d / 2 + 0.6, base: 1.4 }; shoro(g, ground, v);
    for (const [x0, z0, x1, z1] of [[-w / 2, 0.2, -w / 2, d], [w / 2, 0.2, w / 2, d], [-w / 2, d, w / 2, d]]) { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 1.6); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; g.add(box(0.1, 1.3, 0.1, WOOD(), x, ground(x, z) + 0.45, z)); if (i < n) { const xb = x0 + ((x1 - x0) * (i + 1)) / n, zb = z0 + ((z1 - z0) * (i + 1)) / n, y = (ground(x, z) + ground(xb, zb)) / 2; for (const h of [0.45, 0.9]) g.add(box(Math.abs(xb - x) + 0.06, 0.07, Math.abs(zb - z) + 0.06, WOOD(), (x + xb) / 2, y + h, (z + zb) / 2)); } } }
    return g; };
  FA.blockOf.tokinokane = (p) => { const d = p.d || 8, w = p.w || 8, z = d / 2 + 0.6; return [[-2.8, 2.8, z - 2.8, z + 2.8], [-0.9, 0.9, z - 5, z - 2.8], [-w / 2 - 0.1, -w / 2 + 0.1, 0.2, d], [w / 2 - 0.1, w / 2 + 0.1, 0.2, d], [-w / 2, w / 2, d - 0.1, d + 0.1]]; };
  FA.gloss.tokinokane = (p) => ["時の鐘", 7, 3, (p.d || 8) / 2, p.name];
})();
