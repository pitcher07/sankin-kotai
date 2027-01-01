// 城の部品（4.3 の小田原宿で足した。4.2-05 で資料に合わせて作り直した。設計と根拠は design/shiro.md）：
//   天守・櫓・城門・枡形（施設の種類 tenshu・yagura・shiromon・masugata）と、堀・土塁・城の木（castle の層。E.buildCastle）。
// データは tools/lib/castle.mjs（scene.json の castle）。武家屋敷は本陣の部品（shuku.js の honjin。用語は「武家屋敷」）を使う。
// 座標：施設は原点が置く点。-z が正面、x が左右、y が上（shuku.js と同じ）。ground(x, z)：その位置の地面の高さ（置いた点からの差）
// 遠くはここの図形、近くは Blender の部品（外形と寸法は tools/blender/ の tenshu・tsukeyagura・yagura・yagura_hira・shiromon_*・shirogaki と同じ）
(function () {
  const E = window.EDO3D, D = window.EDO_DATA, FA = E.Facilities;
  const { box, gableRoof, lambert, roofMat, wallOf, PALETTE } = E.Machiya.parts;
  const { pine, leafTree, stoneMat, wall } = FA.shukuParts;
  const plaster = () => wallOf("plaster"), kawara = () => roofMat("kawara"), DARK = lambert(0x2b2723), WOOD = lambert(PALETTE.woodDark), CAP = lambert(0x3f454c);
  // Blender の部品（4.7-08）：図形の組（遠くから見る形）に、近くで差しかえる Blender の部品の置き方をつける（3d/models.js の E.Models.swap。切りかえは town.js）
  const SW = (far, names, near, d) => E.Models.swap(far, names, near, d), P = (n, o) => E.Models.place(n, o);

  // ---------- 図形（遠くから見る形）の部品 ----------
  let PDS = null, KDS = null;
  const plasterDS = () => PDS || (PDS = wallOf("plaster", { side: THREE.DoubleSide })), kawaraDS = () => KDS || (KDS = Object.assign(kawara().clone(), { side: THREE.DoubleSide }));
  // 四角・三角の面の並びを1つの形にする。面は点3つか4つ
  function faces(list, mat) {
    const v = [], uv = [];
    for (const q of list) for (const k of q.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) { v.push(...q[k]); uv.push(q[k][0] + q[k][2], q[k][1] * 1.4); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  }
  // 石垣の台：上の端 top（w×d）から、下の端 lo へ batter だけ広がる（四角い台形）
  function stoneBase(g, w, d, cx, cz, lo, top, batter) {
    const b = (s, t, u) => [cx + s * (w / 2 + u), cz + t * (d / 2 + u)], n = 3, rows = [];
    for (let i = 0; i <= n; i++) { const t = i / n, u = batter * Math.pow(1 - t, 1.5), y = lo + (top - lo) * t; rows.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, q]) => { const [x, z] = b(s, q, u); return [x, y, z]; })); }
    const f = []; for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const A = rows[i], B = rows[i + 1], m = (k + 1) % 4; f.push([A[m], A[k], B[k], B[m]]); }
    f.push([rows[n][3], rows[n][2], rows[n][1], rows[n][0]]);
    g.add(faces(f, stoneMat()));
  }
  // 白壁と、窓（黒い四角。wins＝{側: [a, …]}）
  const SIDE = { f: (a, d) => [a, -d], b: (a, d) => [a, d], l: (a, d) => [-d, a], r: (a, d) => [d, a] };
  function walls(g, w, d, cx, cz, y0, y1, wins = {}, yc = 0, hh = 1.4) {
    g.add(box(w, y1 - y0, d, plaster(), cx, (y0 + y1) / 2, cz));
    for (const s in wins) for (const a of wins[s]) { const [x, z] = SIDE[s](a, (s === "f" || s === "b" ? d : w) / 2 + 0.02), fb = s === "f" || s === "b"; g.add(box(fb ? 0.72 : 0.06, hh, fb ? 0.06 : 0.72, DARK, cx + x, yc, cz + z)); }
  }
  const eaveSlab = (g, ex, ez, y, cx, cz) => g.add(box(ex * 2, 0.3, ez * 2, plaster(), cx, y - 0.17, cz));
  // 腰屋根：軒の四角 ±ex・±ez（高さ eave）から、上の壁の四角 ±ix・±iz（高さ top）へ
  function skirt(g, ex, ez, ix, iz, eave, top, cx = 0, cz = 0) {
    const R = (x, z, y) => [[cx - x, y, cz - z], [cx + x, y, cz - z], [cx + x, y, cz + z], [cx - x, y, cz + z]], A = R(ex, ez, eave), B = R(ix, iz, top), f = [];
    for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; f.push([A[m], A[k], B[k], B[m]]); }
    g.add(faces(f, kawara())); eaveSlab(g, ex, ez, eave, cx, cz);
  }
  // 入母屋：棟は x の向き（alongZ なら z の向き）。xv＝妻の破風の位置
  function irimoya(g, ex, ez, eave, ridge, xv, cx = 0, cz = 0, alongZ = false) {
    const T = new THREE.Group(), tg = (ex - xv) / ez, yg = eave + (ridge - eave) * tg - 0.25 * Math.sin(Math.PI * tg), zb = ez * (1 - tg);
    const A = [[-ex, eave, -ez], [ex, eave, -ez], [ex, eave, ez], [-ex, eave, ez]], B = [[-xv, yg, -zb], [xv, yg, -zb], [xv, yg, zb], [-xv, yg, zb]], f = [];
    for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; f.push([A[m], A[k], B[k], B[m]]); }
    f.push([[xv, yg, -zb], [-xv, yg, -zb], [-xv, ridge, 0], [xv, ridge, 0]], [[-xv, yg, zb], [xv, yg, zb], [xv, ridge, 0], [-xv, ridge, 0]]);
    T.add(faces(f, kawara())); eaveSlab(T, ex, ez, eave, 0, 0);
    const x = xv - 0.06; T.add(faces([[[x, yg, zb], [x, yg, -zb], [x, ridge - 0.3, 0]], [[-x, yg, -zb], [-x, yg, zb], [-x, ridge - 0.3, 0]]], plasterDS()));
    T.add(box(xv * 2, 0.6, 0.5, CAP, 0, ridge + 0.2, 0));
    T.position.set(cx, 0, cz); if (alongZ) T.rotation.y = Math.PI / 2; g.add(T); return T;
  }
  // 側 s（f・b・l・r）に向けた組（中は -z が外）
  const ROT = { f: 0, b: Math.PI, l: Math.PI / 2, r: -Math.PI / 2 };
  const sideGroup = (g, s, cx = 0, cz = 0) => { const T = new THREE.Group(); T.position.set(cx, 0, cz); T.rotation.y = ROT[s]; g.add(T); return T; };
  // 千鳥破風・張出しの切妻：front・back＝中心からの距離、a0＝軒に沿う位置（側の向きで左右が入れかわらないよう、左右対称に使う）、half＝半幅、yr＝棟、drop＝棟から軒先まで
  function dormer(g, s, front, back, a0, half, yr, drop, wallY) {
    const T = sideGroup(g, s), y = yr - drop, zf = -front, zb = -back;
    T.add(faces([[[a0, yr, zf], [a0 - half, y, zf], [a0 - half, y, zb], [a0, yr, zb]], [[a0 + half, y, zf], [a0, yr, zf], [a0, yr, zb], [a0 + half, y, zb]]], kawaraDS()));
    const zw = zf + 0.5, h = half * 0.95; T.add(faces(wallY < y ? [[[a0 - h, y, zw], [a0 + h, y, zw], [a0, yr - 0.3, zw]], [[a0 - h, wallY, zw], [a0 + h, wallY, zw], [a0 + h, y, zw], [a0 - h, y, zw]]] : [[[a0 - h, y, zw], [a0 + h, y, zw], [a0, yr - 0.3, zw]]], plasterDS()));
  }
  // 軒唐破風：軒のまん中を丸く持ち上げる。d＝中心から軒先、W＝半幅、H＝高さ、slope＝屋根の勾配
  function kara(g, s, d, W, H, eave, slope) {
    const T = sideGroup(g, s), n = 8, yAt = (a) => eave + 0.05 + H * 0.5 * (1 + Math.cos((Math.PI * a) / W)), top = [], brd = [];
    for (let i = 0; i < n; i++) { const a = -W + (2 * W * i) / n, b = -W + (2 * W * (i + 1)) / n, ya = yAt(a), yb = yAt(b), za = -d + (ya - eave) / slope, zb = -d + (yb - eave) / slope;
      top.push([[b, yb, -d - 0.1], [a, ya, -d - 0.1], [a, ya, za], [b, yb, zb]]); brd.push([[a, ya - 0.45, -d - 0.1], [b, yb - 0.45, -d - 0.1], [b, yb, -d - 0.1], [a, ya, -d - 0.1]]); }
    T.add(faces(top, kawaraDS())); T.add(faces(brd, plasterDS()));
    T.add(faces(Array.from({ length: n }, (_, i) => { const a = -W + (2 * W * i) / n, b = -W + (2 * W * (i + 1)) / n; return [[a, eave - 0.3, -d + 0.4], [b, eave - 0.3, -d + 0.4], [b, yAt(b) - 0.2, -d + 0.4], [a, yAt(a) - 0.2, -d + 0.4]]; }), plasterDS()));
  }
  const shachi = (g, x, y, z) => { g.add(box(0.45, 1.5, 0.4, CAP, x, y + 0.75, z)); g.add(box(0.8, 0.5, 0.45, CAP, x * 0.985, y + 0.25, z)); };
  // 地面の高さを、四角（x0..x1・z0..z1）の9点で測る
  const sampleBox = (ground, x0, x1, z0, z1) => { const v = []; for (const a of [0, 0.5, 1]) for (const b of [0, 0.5, 1]) v.push(ground(x0 + (x1 - x0) * a, z0 + (z1 - z0) * b)); return v; };

  // ---------- 天守 ----------
  // 宝永の天守（1706〜1870）。-z が東（平側）、+x が南（妻側）。p.dai_m＝天守台の高さ（まわりの地面から石垣の上まで。なければ 10.9m＝文久図の換算）
  // 天守台の上の端 B は、東の地面（本丸の広場。z=−16〜−20）の高さ＋dai_m。付櫓は南（tsukeyagura。同じ原点）
  const TB = (p, ground) => Math.max(...[-6, 0, 6].flatMap((x) => [-17, -21].map((z) => ground(x, z)))) + (p.dai_m || 10.9);
  function tenshu(p, ground = () => 0) {
    const g = new THREE.Group(), T = new THREE.Group(), B = TB(p, ground), lo = Math.min(...sampleBox(ground, -14, 14, -12, 12)) - 0.5;
    const W1 = 22, D1 = 18, W2 = 18.2, D2 = 14.2, W3 = 14.2, D3 = 10.3, E1 = 6.8, T1 = 10.4, E2 = 14, T2 = 17.2, E3 = 20.9, RG = 27;
    stoneBase(T, W1 + 0.9, D1 + 0.9, 0, 0, lo - B, 0, 2.6);
    stoneBase(T, W1 - 3, 6.4, 0, -D1 / 2 - 3.2, lo - B, -5, 1.2); // 東の低い段
    const long1 = [-9.4, -7.3, -5.2, 5.2, 7.3, 9.4], long2 = [-7.2, -4.4, -3.4, -0.6, 0.6, 3.4, 4.4, 7.2], sh2 = [-5.4, -2.6, -1.6, 1.6, 2.6, 5.4], long3 = [-5.6, -2.9, -0.55, 0.55, 2.9, 5.6], sh3 = [-3.5, -0.55, 0.55, 3.5];
    walls(T, W1, D1, 0, 0, 0, 8.0, { f: long1, b: long1, l: [-7, -5, 5, 7], r: [-6.6, -3.9, 3.9, 6.6] }, 2.35, 1.6);
    for (const [s, d, back] of [["f", D1 / 2, D2 / 2], ["b", D1 / 2, D2 / 2], ["l", W1 / 2, W2 / 2]]) { const G = sideGroup(T, s); // 張出し
      G.add(box(6.8, 6.1, 1, plaster(), 0, 0.55 + 3.05, -d - 0.5)); for (const a of [-2.5, -0.6, 0.6, 2.5]) G.add(box(0.72, 1.5, 0.06, DARK, a, 2.35, -d - 1.02));
      dormer(T, s, d + 2.65, back - 0.2, 0, 4.4, 10.1, 3.9, 6.2); }
    skirt(T, W1 / 2 + 2, D1 / 2 + 2, W2 / 2, D2 / 2, E1, T1);
    walls(T, W2, D2, 0, 0, T1 - 0.4, 15, { f: long2, b: long2, l: sh2, r: sh2 }, T1 + 1.25, 1.35);
    skirt(T, W2 / 2 + 1.9, D2 / 2 + 1.9, W3 / 2, D3 / 2, E2, T2);
    for (const s of ["l", "r"]) kara(T, s, W2 / 2 + 1.9, 3, 1.35, E2, 0.82);
    for (const s of ["f", "b"]) for (const a of [-4.4, 4.4]) dormer(T, s, D2 / 2 + 1.25, D3 / 2 - 0.1, a, 2.75, T2 + 0.15, 2.55, 99);
    walls(T, W3, D3, 0, 0, T2 - 0.4, 22, { f: long3, b: long3, l: sh3, r: sh3 }, T2 + 1.25, 1.3);
    irimoya(T, W3 / 2 + 1.8, D3 / 2 + 1.8, E3, RG, W3 / 2 - 0.4);
    for (const s of ["f", "b"]) kara(T, s, D3 / 2 + 1.8, 3, 1.35, E3, 0.88);
    for (const s of [-1, 1]) shachi(T, s * (W3 / 2 - 0.9), RG + 0.5, 0);
    T.position.y = B;
    const far = new THREE.Group(); far.add(T);
    g.add(SW(far, ["tenshu"], () => P("tenshu", { y: B, ground: (x, z) => Math.min(ground(x, z), lo + 0.15) }), 350));
    // 付櫓
    const A = new THREE.Group(), hs = sampleBox(ground, 8.5, 22.6, -14.2, 5), lo2 = Math.min(...hs) - 0.5, S = new THREE.Group();
    stoneBase(S, 9.6, 14.8, 15.55, -4.6, lo2 - B, -0.8, 2.2);
    walls(S, 7, 13.8, 16.4, -4.6, -0.8, 2.9, { f: [-2.4, 2.4], r: [-4.6, -1.6, 1.6, 4.6] }, 1.0, 1.1); S.add(box(2.1, 3.2, 4.2, plaster(), 11.9, 0.8, -0.9));
    S.add(box(1.5, 2.1, 0.1, lambert(0x3e3226), 16.4, 0.35, -11.55));
    irimoya(S, 13.8 / 2 + 1.2, 3.5 + 1.2, 2.3, 5.7, 13.8 / 2 - 0.5, 16.4, -4.6, true); S.position.y = B; A.add(S);
    g.add(SW(A, ["tsukeyagura"], () => P("tsukeyagura", { y: B, ground: (x, z) => Math.min(ground(x, z), lo2 + 0.15) }), 250));
    return g;
  }
  FA.kinds.tenshu = tenshu;
  FA.blockOf.tenshu = () => [[-14, 14, -17, 12], [10.5, 22.6, -14.2, 5]];
  FA.gloss.tenshu = (p) => ["天守", 40, 15, 0, p.name];

  // ---------- 櫓 ----------
  // p.hira：かぎの手に折れた平櫓。なければ二重櫓（桁行 6間・梁間 4間）。p.dai_m＝石垣の台の高さ（地面の高い所から。なければ 1.2m）
  // p.tiers＝3：三重櫓（沼津城の本丸。10.1-03。2026-12-30）。一重目（14.6×10.7m）の上に、二重櫓をそのまま載せた形（近くの形も上の2重は Blender の二重櫓、一重目と石垣はここの図形）。大きさ・形は創作
  const Y3 = { w: 14.6, d: 10.7, up: 5.0 };
  function yagura3(p, ground) {
    const g = new THREE.Group(), T = new THREE.Group(), { w, d, up } = Y3, hs = sampleBox(ground, -w / 2, w / 2, -d / 2, d / 2), lo = Math.min(...hs) - 0.6, B = Math.max(...hs) + (p.dai_m || 3);
    stoneBase(T, w + 0.6, d + 0.6, 0, 0, lo - B, 0, 0.9);
    walls(T, w, d, 0, 0, 0, 4.4, { f: [-5.6, -3.2, -0.9, 0.9, 3.2, 5.6], b: [-4.4, 0, 4.4], l: [-3, 0, 3], r: [-3, 0, 3] }, 1.9, 1.15);
    skirt(T, w / 2 + 1.6, d / 2 + 1.6, 5.9, 3.95, 3.5, 5.5); T.position.y = B; g.add(T);
    const U = yagura({ dai_m: 0.01, upper: true }, () => 0); U.position.y = B + up - 0.01; g.add(U);
    return g;
  }
  function yagura(p, ground = () => 0) {
    if (p.tiers === 3) return yagura3(p, ground);
    const g = new THREE.Group(), Y = new THREE.Group(), w = 12.4, d = p.hira ? 10.4 : 8.5, hs = sampleBox(ground, -w / 2, w / 2, -d / 2, d / 2), lo = Math.min(...hs) - 0.6, B = Math.max(...hs) + (p.dai_m || 1.2);
    if (!p.upper) stoneBase(Y, w, d, 0, 0, lo - B, 0, 0.5); // upper：三重櫓の上の2重（石垣なし）
    if (p.hira) {
      walls(Y, 11.8, 4.9, 0, -2.45, 0, 3.6, { f: [-4.2, -1.4, 1.4, 4.2] }, 1.8, 1.0); walls(Y, 4.9, 9.8, -3.45, 0, 0, 3.6, { l: [-3.2, 0.2, 3] }, 1.8, 1.0);
      irimoya(Y, 7.05, 3.6, 3, 5.6, 5.5, 0, -2.45); irimoya(Y, 4.85, 3.6, 3, 5.56, 3.3, -3.45, 1.2, true);
    } else {
      walls(Y, 11.8, 7.9, 0, 0, 0, 4.2, { f: [-4.2, -1.5, 1.5, 4.2], b: [-3, 3], l: [-1.7, 1.7], r: [-1.7, 1.7] }, 1.85, 1.1);
      skirt(Y, 7.4, 5.45, 4.6, 2.95, 3.3, 5.5); walls(Y, 9.2, 5.9, 0, 0, 5.1, 8.5, { f: [-0.45, 0.45], b: [-0.45, 0.45], l: [0], r: [0] }, 6.65, 1.1);
      irimoya(Y, 6, 4.35, 7.7, 11.6, 4.1); for (const s of ["f", "b"]) kara(Y, s, 4.35, 1.9, 0.95, 7.7, 0.9);
      for (const s of [-1, 1]) shachi(Y, s * 3.7, 12, 0);
    }
    Y.position.y = B; const far = new THREE.Group(); far.add(Y); const n = p.hira ? "yagura_hira" : "yagura";
    g.add(SW(far, [n], () => P(n, { y: B, ground: (x, z) => Math.min(ground(x, z), lo + 0.15), ...(p.upper ? { drop: ["dodai_*"] } : {}) }), 250));
    return g;
  }
  FA.kinds.yagura = yagura;
  FA.blockOf.yagura = (p) => (p.tiers === 3 ? [[-Y3.w / 2 - 0.9, Y3.w / 2 + 0.9, -Y3.d / 2 - 0.9, Y3.d / 2 + 0.9]] : p.hira ? [[-6.7, 6.7, -5.7, 5.7]] : [[-6.7, 6.7, -4.8, 4.8]]);
  FA.gloss.yagura = (p) => [p.tiers === 3 ? "三重櫓" : "隅櫓", p.tiers === 3 ? 22 : p.hira ? 8 : 15, 7, 0, p.name]; // 「櫓」は舟の櫓（ろ）として用語辞書にあるので、城の櫓は「隅櫓」

  // ---------- 城門 ----------
  // gate＝"korai"（高麗門：鏡柱2本に切妻屋根、控柱の上にも小さな切妻屋根）、"yagura"（櫓門：左右の石垣の上に白壁の櫓を渡し、その下を門にする）。
  // span_m＝柱の間（通れる幅）。扉は内（+z）へ開けてある。len_m＝櫓門の櫓の長さ（なければ 19.7m＝十間）。wing_m＝高麗門の両わきの塀の長さ（なければ 6m。0 なら塀なし）
  function doors(g, hw, h) { for (const s of [-1, 1]) g.add(box(0.1, h, hw - 0.1, lambert(0x3e3226), s * (hw - 0.2), h / 2 + 0.05, (hw - 0.1) / 2 + 0.3)); }
  function koraimon(g0, ground, span, wing = 6) {
    const hw = span / 2, g = new THREE.Group();
    for (const s of [-1, 1]) { const x = s * hw, b = ground(x, 0) - 0.1, b2 = ground(x, 2.3) - 0.1;
      g.add(box(0.6, 3.98 - b, 0.44, WOOD, x, (3.98 + b) / 2, 0)); g.add(box(0.34, 3.6 - b2, 0.34, WOOD, x, (3.6 + b2) / 2, 2.3)); for (const y of [1.3, 3.1]) g.add(box(0.14, 0.2, 2.1, WOOD, x, y, 1.2));
      const r = gableRoof(2.7, -0.8, 0.8, 3.65, 4.15, kawara(), { front: 0, back: 0, side: 0 }); r.rotation.y = -Math.PI / 2; r.position.set(x, 0, 0.35); g.add(r); // 控柱の上の小屋根（棟は z の向き）
      if (wing > 0) wall(g0, ground, s * (hw + 0.4), 0.2, s * (hw + 0.4 + wing), 0.2); } // 両わきの塀
    g.add(box(span + 1.5, 0.55, 0.6, WOOD, 0, 4.22, 0)); // 冠木
    { const r = gableRoof(span + 2.7, -1.0, 1.0, 5.18, 5.95, kawara(), { front: 0.5, back: 0.5, side: 0 }); r.position.x = -(span + 2.7) / 2; g.add(r); g.add(box(span + 2.6, 0.35, 0.36, CAP, 0, 6.1, 0)); g.add(box(span + 1.8, 0.2, 2.1, lambert(PALETTE.nokiura), 0, 4.75, 0)); }
    doors(g, hw, 3.7);
    g0.add(SW(g, ["shiromon_korai"], () => P("shiromon_korai", { sx: span / 4.2, ground }), 120));
  }
  const YL = 19.7, YH = 4.8; // 櫓門の櫓の長さ・石垣の高さ
  function yaguramon(g0, ground, span, len) {
    const hw = span / 2, sx = len / YL, g = new THREE.Group(), Z0 = -0.5, DP = 5.9, CZ = Z0 + DP / 2;
    for (const s of [-1, 1]) { const x0 = hw + 0.45, x1 = len / 2 + 0.4, xc = s * (x0 + x1) / 2, hs = sampleBox(ground, xc - 3, xc + 3, Z0, Z0 + DP), lo = Math.min(...hs) - 0.5;
      stoneBase(g, x1 - x0, DP + 1, xc, CZ, lo, YH, 0.55);
      for (const [z, a] of [[Z0 + 0.22, 0.56], [Z0 + DP - 0.4, 0.4]]) { const b = ground(s * hw, z) - 0.1; g.add(box(a, YH - b, a, WOOD, s * (hw + 0.2), (YH + b) / 2, z)); } }
    g.add(box(span + 0.8, 0.55, 0.55, WOOD, 0, 4.02, Z0 + 0.22)); g.add(box(span + 0.8, 0.4, DP, WOOD, 0, YH - 0.2, CZ));
    g.add(faces([[[-hw - 0.9, YH - 0.5, Z0 - 1.4], [hw + 0.9, YH - 0.5, Z0 - 1.4], [hw + 0.9, YH + 0.25, Z0 + 0.1], [-hw - 0.9, YH + 0.25, Z0 + 0.1]]], kawaraDS())); // 門の上の庇
    walls(g, len, DP, 0, CZ, YH, YH + 4, { f: [-7 * sx, -4.6 * sx, -1.9, 0, 1.9, 4.6 * sx, 7 * sx], b: [-6.4, -2.2, 2.2, 6.4] }, YH + 1.65, 1.2);
    irimoya(g, len / 2 + 1.5, DP / 2 + 1.5, YH + 3.2, YH + 6.9, len / 2 - 0.6, 0, CZ);
    for (const s of [-1, 1]) shachi(g, s * (len / 2 - 0.9), YH + 7.3, CZ);
    doors(g, hw, 3.7);
    // Blender の櫓門は柱の間 5m・櫓 19.7m。長さの違う門は x を伸ばす（柱の間も同じ割合で広がる）
    g0.add(SW(g, ["shiromon_yagura"], () => P("shiromon_yagura", { sx, ground }), 200));
  }
  const gateSpan = (p) => p.span_m || (p.gate === "korai" ? 4.2 : 5 * ((p.len_m || YL) / YL));
  function shiromon(p, ground = () => 0) {
    const g = new THREE.Group(), span = gateSpan(p);
    if (p.gate === "korai") koraimon(g, ground, span, p.wing_m ?? 6); else yaguramon(g, ground, 5 * ((p.len_m || YL) / YL), p.len_m || YL);
    return g;
  }
  FA.kinds.shiromon = shiromon;
  FA.blockOf.shiromon = (p) => { const hw = gateSpan(p) / 2, wing = p.wing_m ?? 6, L = (p.len_m || YL) / 2 + 0.9;
    return p.gate === "korai" ? [[-hw - 0.35, -hw + 0.3, -0.3, 0.3], [hw - 0.3, hw + 0.35, -0.3, 0.3], [-hw - 0.2, -hw + 0.2, 2.1, 2.5], [hw - 0.2, hw + 0.2, 2.1, 2.5], ...(wing > 0 ? [[-hw - 0.4 - wing, -hw - 0.35, 0.0, 0.45], [hw + 0.35, hw + 0.4 + wing, 0.0, 0.45]] : [])]
      : [[-L, -hw - 0.1, -1.2, 6], [hw + 0.1, L, -1.2, 6]]; };
  FA.gloss.shiromon = (p) => [p.gate === "korai" ? "高麗門" : "櫓門", p.gate === "korai" ? 6.5 : 13, 5, 1.5, p.name];

  // ---------- 枡形 ----------
  // 櫓門と、直角に向く外の門を、石垣と土塀で四角く囲んだ所。門は別の施設（shiromon）で置き、ここは囲みだけ。
  // p.walls [{ a:[x,z], b:[x,z], t: 石垣の厚み, h: 石垣の高さ（なければ 3）, hei: 土塀を置く側（-1・0・1。厚みの向き＝線の右が +）、hei_cut: 土塀の両端を切りつめる長さ [始め, 終わり] }]（線は x か z に沿う）、p.saku [{ a, b }]（柵）、
  // p.dote [{ a, b, t, h }]（低い土手）。高さは、囲みの中の地面の高い所から
  const HEI = 2.0;
  function eachWall(p, fn) { for (const w of p.walls || []) { const [ax, az] = w.a, [bx, bz] = w.b, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L; fn(w, ax, az, bx, bz, L, ux, uz); } }
  function masugata(p, ground = () => 0) {
    const g = new THREE.Group(), [X0, X1, Z0, Z1] = p.box, G0 = Math.max(...sampleBox(ground, X0 + 4, X1 - 4, Z0 + 4, Z1 - 4));
    eachWall(p, (w, ax, az, bx, bz, L, ux, uz) => {
      const n = Math.max(1, Math.round(L / 12)), t = w.t || 4;
      for (let i = 0; i < n; i++) { // 12m ほどの区切りごとに1つの組（近くの形に差しかえる）
        const W = new THREE.Group(), x0 = ax + (bx - ax) * i / n, z0 = az + (bz - az) * i / n, x1 = ax + (bx - ax) * (i + 1) / n, z1 = az + (bz - az) * (i + 1) / n, l = L / n;
        const alongX = Math.abs(ux) > 0.5, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = alongX ? l / 2 : t / 2, hz = alongX ? t / 2 : l / 2, lo = Math.min(...sampleBox(ground, cx - hx, cx + hx, cz - hz, cz + hz)) - 0.4, top = G0 + (w.h || 3);
        stoneBase(W, hx * 2, hz * 2, cx, cz, lo, top, 0.35);
        const off = (w.hei || 0) * (t / 2 - 0.7), px = -uz * off, pz = ux * off; // 線の右（進む向きの右手）が +
        const [k0, k1] = w.hei_cut || [0, 0], h0 = i === 0 ? k0 : 0, h1 = i === n - 1 ? k1 : 0, HA = [x0 + ux * h0 + px, z0 + uz * h0 + pz], HB = [x1 - ux * h1 + px, z1 - uz * h1 + pz], hl = l - h0 - h1; // 土塀の線（両端を hei_cut だけ切りつめる）
        if (w.hei !== undefined) { const B = (th, h, y, m) => W.add(box(alongX ? hl : th, h, alongX ? th : hl, m, (HA[0] + HB[0]) / 2, top + y, (HA[1] + HB[1]) / 2)); B(0.32, 1.55, 0.8, plaster()); B(1.1, 0.22, 1.72, CAP); B(0.3, 0.2, 1.92, CAP); }
        g.add(SW(W, ["shirogaki"], () => { const fs = [], men = { only: ["dodai_men"], ground: () => lo + 0.3 }, h2 = t / 2, rx = -uz * h2, rz = ux * h2; // (rx, rz)＝線の右へ厚みの半分。men は -z（線の左）を向くので、右の面は逆向きに並べる
          const row = (a, b) => fs.push(() => E.Models.along(new THREE.Group(), "shirogaki", a, b, () => top, men, 2));
          row([x0 - rx, z0 - rz], [x1 - rx, z1 - rz]); row([x1 + rx, z1 + rz], [x0 + rx, z0 + rz]);
          if (i === 0) row([x0 + rx, z0 + rz], [x0 - rx, z0 - rz]); if (i === n - 1) row([x1 - rx, z1 - rz], [x1 + rx, z1 + rz]); // 両端の面
          fs.push(() => E.Models.along(new THREE.Group(), "shirogaki", [x0, z0], [x1, z1], () => top, { only: ["ten"], sz: t }, 2));
          for (const [ok, x, z, k] of [[i === 0, x0, z0, -1], [i === n - 1, x1, z1, 1]]) if (ok) for (const s of [-1, 1]) fs.push(() => { // 角の稜線：面どうしのすき間をふさぐ角石（下へ広がる四角すいの台）
            const K = new THREE.Group(), cx2 = x + rx * s - ux * k * 0.2 - rx * s / h2 * 0.2, cz2 = z + rz * s - uz * k * 0.2 - rz * s / h2 * 0.2; stoneBase(K, 0.42, 0.42, cx2, cz2, lo, top + 0.005, 0.5); return K; });
          if (w.hei !== undefined) fs.push(() => E.Models.along(new THREE.Group(), "shirogaki", HA, HB, () => top, { only: ["hei"], ground }, 2));
          return E.Models.chunks(fs, 1); }, 120));
      }
    });
    // 低い土手（草）と柵
    for (const d of p.dote || []) { const alongX = Math.abs(d.b[0] - d.a[0]) > Math.abs(d.b[1] - d.a[1]), cx = (d.a[0] + d.b[0]) / 2, cz = (d.a[1] + d.b[1]) / 2, l = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]), t = d.t || 2, h = d.h || 1, hx = alongX ? l / 2 : t / 2, hz = alongX ? t / 2 : l / 2;
      const lo = Math.min(...sampleBox(ground, cx - hx, cx + hx, cz - hz, cz + hz)) - 0.3, M = new THREE.Group(); stoneBase(M, Math.max(0.6, hx * 2 - (alongX ? 0 : h)), Math.max(0.6, hz * 2 - (alongX ? h : 0)), cx, cz, lo, ground(cx, cz) + h, 0.8);
      M.children[0].material = lambert(0x7d8a52); g.add(M); }
    const BAR = lambert(0x6a5038);
    for (const s of p.saku || []) { const l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), n = Math.max(1, Math.round(l / 0.45)), y = s.y || 0, M = new THREE.Group();
      for (let i = 0; i <= n; i++) { const x = s.a[0] + (s.b[0] - s.a[0]) * i / n, z = s.a[1] + (s.b[1] - s.a[1]) * i / n, b = ground(x, z) - 0.1; M.add(box(0.11, 2.1 + y, 0.11, BAR, x, b + 1.05 + y / 2, z)); }
      const k = Math.max(1, Math.round(l / 3)), alongX = Math.abs(s.b[0] - s.a[0]) > Math.abs(s.b[1] - s.a[1]);
      for (let i = 0; i < k; i++) { const x = s.a[0] + (s.b[0] - s.a[0]) * (i + 0.5) / k, z = s.a[1] + (s.b[1] - s.a[1]) * (i + 0.5) / k; for (const h of [0.8, 1.6]) M.add(box(alongX ? l / k : 0.07, 0.09, alongX ? 0.07 : l / k, BAR, x, ground(x, z) + h + y, z)); }
      g.add(M); }
    return g;
  }
  FA.kinds.masugata = masugata;

  // ---------- 御殿（kind "goten"。二の丸御殿〈御屋形〉。2026-11-28 WBS 4.3-01-03） ----------
  // 藩主の住まい・政庁。玄関（唐破風）から遠侍・大広間・書院・奥（御殿）へ、入母屋の瓦屋根の棟を雁行（ずらしながら奥へ）に連ねた形。
  // 間取り・棟の数・大きさは創作（城内図の画像が手に入っていない。ふつうの御殿の構えから）。まわりは練塀と表門（shuku.js の honjin の門は使わない）。
  // p.w・p.d：敷地。棟は [x 中心, z 中心, 幅, 奥行, 軒の高さ] を敷地の座標（正面 -z）で並べる
  const GOTEN = [[-0.18, 0.2, 0.26, 0.16, 4.2, "玄関"], [-0.02, 0.27, 0.34, 0.2, 4.6, "遠侍"], [0.2, 0.42, 0.42, 0.24, 5.2, "大広間"], [-0.12, 0.55, 0.36, 0.18, 4.6, "書院"], [0.1, 0.75, 0.46, 0.2, 4.6, "奥"], [-0.3, 0.8, 0.24, 0.16, 4.0, "台所"]];
  function goten(p, ground = () => 0) {
    const g = new THREE.Group(), w = p.w || 70, d = p.d || 80, G = Math.max(...sampleBox(ground, -w / 2 + 4, w / 2 - 4, 6, d - 4)), SHOJI = lambert(0xe9e1cc), FLOOR = lambert(0x6b5a48);
    for (const [fx, fz, fw, fd, eave] of GOTEN) {
      const x = fx * w, z = fz * d, bw = fw * w, bd = fd * d, B = new THREE.Group(); B.position.set(x, G, z); g.add(B);
      const lo = Math.min(...sampleBox(ground, x - bw / 2, x + bw / 2, z - bd / 2, z + bd / 2)) - G - 0.2;
      B.add(box(bw + 1.6, 0.9 - lo, bd + 1.6, stoneMat(), 0, (0.9 + lo) / 2, 0));                    // 基壇
      B.add(box(bw + 1.0, 0.12, bd + 1.0, FLOOR, 0, 0.95, 0));                                     // 縁側
      B.add(box(bw, eave - 1.0, bd, SHOJI, 0, (eave + 1.0) / 2, 0));                              // 障子と白壁
      for (let a = -bw / 2; a <= bw / 2 + 0.01; a += bw / Math.max(2, Math.round(bw / 2.7))) for (const s of [-1, 1]) B.add(box(0.2, eave - 1.0, 0.22, WOOD, a, (eave + 1.0) / 2, s * (bd / 2 + 0.05))); // 柱（長いほうの面）
      B.add(box(bw + 0.1, 0.35, bd + 0.1, WOOD, 0, eave - 0.2, 0));                              // 長押・桁
      const ex = bw / 2 + 1.6, ez = bd / 2 + 1.6, along = bw >= bd; // 入母屋は長いほうに棟
      irimoya(B, along ? ex : ez, along ? ez : ex, eave + 0.2, eave + 0.2 + Math.min(ex, ez) * 0.75, (along ? ex : ez) * 0.55, 0, 0, !along);
    }
    // 玄関の唐破風（正面）
    { const [fx, fz, fw, fd, eave] = GOTEN[0], x = fx * w, z = fz * d - (fd * d) / 2; const K = new THREE.Group(); K.position.set(x, G, z); g.add(K); kara(K, "f", 0.5, 2.6, 1.4, eave + 0.2, 0.9); K.add(box(5.4, 0.25, 3.2, WOOD, 0, eave - 0.3, -1.6)); for (const s of [-1, 1]) K.add(box(0.26, eave - 1.0, 0.26, WOOD, s * 2.5, (eave + 1.0) / 2, -3.0)); }
    // 練塀（正面のまん中に表門の口 5m）と表門（棟門：2本の柱に切妻の屋根）
    const NER = plaster(), cap = (L, x, z, along) => g.add(box(along ? L + 0.1 : 1.0, 0.18, along ? 1.0 : L + 0.1, CAP, x, G + 2.55, z));
    const seg = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), along = Math.abs(x1 - x0) > Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lo = Math.min(ground(x0, z0), ground(x1, z1), ground(cx, cz)) - 0.2;
      g.add(box(along ? L : 0.45, G + 2.45 - lo, along ? 0.45 : L, NER, cx, (G + 2.45 + lo) / 2, cz)); cap(L, cx, cz, along); };
    const hw = w / 2, gw = 2.6; seg(-hw, 0, -gw, 0); seg(gw, 0, hw, 0); seg(-hw, 0, -hw, d); seg(hw, 0, hw, d); seg(-hw, d, hw, d);
    for (const s of [-1, 1]) g.add(box(0.36, 4.0 + G - ground(s * gw, 0), 0.36, WOOD, s * gw, (4.0 + G + ground(s * gw, 0)) / 2, 0));
    g.add(box(gw * 2 + 0.6, 0.4, 0.45, WOOD, 0, G + 3.7, 0)); const R = gableRoof(gw * 2 + 2.4, -1.6, 1.6, G + 3.9, G + 5.2, kawara(), { front: 0.1, back: 0.1, side: 0.1 }, true); R.position.x = -gw - 1.2; g.add(R);
    for (const s of [-1, 1]) g.add(box(gw - 0.2, 3.4, 0.1, lambert(0x3e3226), s * (gw / 2), G + 1.7, 0.6)); // 扉（内へ開けた形を、柱の内に寄せて置く）
    return g;
  }
  FA.kinds.goten = goten;
  // 歩けない所：練塀（門の口をあける）と各棟。建物の下は通れない
  FA.blockOf.goten = (p) => { const w = p.w || 70, d = p.d || 80, hw = w / 2, out = [[-hw, -2.6, -0.3, 0.3], [2.6, hw, -0.3, 0.3], [-hw - 0.3, -hw + 0.3, 0, d], [hw - 0.3, hw + 0.3, 0, d], [-hw, hw, d - 0.3, d + 0.3]];
    for (const [fx, fz, fw, fd] of GOTEN) out.push([fx * w - (fw * w) / 2 - 0.8, fx * w + (fw * w) / 2 + 0.8, fz * d - (fd * d) / 2 - 0.8, fz * d + (fd * d) / 2 + 0.8]); return out; };
  FA.gloss.goten = (p) => ["御殿", 9, (p.w || 70) / 2, (p.d || 80) / 2, p.name];
  FA.blockOf.masugata = (p) => { const out = []; const add = (a, b, t) => out.push([Math.min(a[0], b[0]) - (a[0] === b[0] ? t / 2 : 0), Math.max(a[0], b[0]) + (a[0] === b[0] ? t / 2 : 0), Math.min(a[1], b[1]) - (a[1] === b[1] ? t / 2 : 0), Math.max(a[1], b[1]) + (a[1] === b[1] ? t / 2 : 0)]);
    for (const w of p.walls || []) add(w.a, w.b, (w.t || 4) + 0.6); for (const s of p.saku || []) add(s.a, s.b, 0.4); for (const d of p.dote || []) add(d.a, d.b, d.t || 2); return out; };
  FA.gloss.masugata = (p) => ["枡形", 5, Math.min(9, (p.box[1] - p.box[0]) / 2 - 3), (p.box[2] + p.box[3]) / 2, p.name];

  // ---------- 堀・土塁・城の木（castle の層） ----------
  // 池（ponds の層。2026-11-20 南湖の鶴嶺八幡宮）も堀と同じに描く：水面・縁（石組み／土手）・歩けない所・池の橋
  const MOATS = [...(D.castle?.features || []), ...(D.ponds?.features || [])].filter((f) => f.properties.kind === "moat").map((f) => ({ ...f.properties, P: f.geometry.coordinates[0].slice(0, -1).map((c) => E.toLocal(...c)) }));
  const DORUI = (D.castle?.features || []).filter((f) => f.properties.kind === "dorui").map((f) => ({ ...f.properties, P: f.geometry.coordinates.map((c) => E.toLocal(...c)) }));
  // 歩けない所（walk.js）：堀の多角形・土塁の帯（四角の並び）
  // 堀にかけた橋（城の施設の kobashi。欄干橋）の上は通れる：[中心x, 中心z, 回し, x0, x1, z0, z1]（walk.js の rect。地面は削っていないので、橋の上は地面の高さを歩く）
  const BRIDGES = (D.facilities?.features || []).filter((f) => f.properties.kind === "kobashi" && (f.properties.castle || f.properties.pond)).map((f) => { const p = f.properties, [x, z] = E.toLocal(...f.geometry.coordinates), hw = (p.span_m || 5) / 2 - 0.25, hl = (p.length_m || 5) / 2;
    return [x, z, -(p.bearing || 0) * Math.PI / 180, -hw, hw, -hl, hl]; });
  E.Castle = { moats: MOATS, walkPolys: MOATS.map((m) => m.P), bridges: BRIDGES, walkStrips: DORUI.map((d) => ({ P: d.P, w: d.width_m })) };

  E.buildCastle = function (scene) {
    if (!D.castle && !D.ponds) return null;
    const B = E.bounds, O = E.OUTER || 0, W = B.maxX - B.minX, H = B.maxZ - B.minZ;
    const grp = new THREE.Group(); grp.name = D.castle ? "城" : "池";
    // 城の橋（欄干橋）の橋板を、歩く足場（E.bridgeDecks。walk.js の足もとの高さ。人も同じ）に足す。
    // 橋板の上面は、置いた点の地面から 0.11m＋deck_m（shuku.js の kobashi）。たもとの 1.2m はなだらかに上げる（段にしない）
    for (const f of D.facilities?.features || []) { const p = f.properties; if (p.kind !== "kobashi" || !(p.castle || p.pond)) continue;
      const [x, z] = E.toLocal(...f.geometry.coordinates), b = ((p.bearing || 0) * Math.PI) / 180, ux = Math.sin(b), uz = -Math.cos(b), L = p.length_m || 5, top = E.elevLocal(x, z) + 0.11 + (p.deck_m || 0);
      const A = [x - ux * L / 2, z - uz * L / 2], g0 = E.elevLocal(...A), g1 = E.elevLocal(x + ux * L / 2, z + uz * L / 2), R = Math.min(0.2, 1.2 / L);
      if (p.arch_m) { const y0 = E.elevLocal(x, z); E.bridgeDecks.push({ A, ux, uz, L, w: (p.span_m || 3) - 0.3, T: 0.11, term: p.term, name: p.name, yAt: (t) => y0 + E.Facilities.archY(p, t) }); continue; } // 太鼓橋：反りに沿って歩く（shuku.js の taikobashi と同じ式）
      if (p.slope) { E.bridgeDecks.push({ A, ux, uz, L, w: (p.span_m || 5) - 0.3, T: 0, yAt: (t) => g0 + (g1 - g0) * t + 0.11 + (p.deck_m || 0) }); continue; } // 傾けた橋（slope。常盤木橋）：両端の地面を結ぶ
      E.bridgeDecks.push({ A, ux, uz, L, w: (p.span_m || 5) - 0.3, T: 0, yAt: (t) => (t < R ? g0 + (top - g0) * (t / R) : t > 1 - R ? g1 + (top - g1) * ((1 - t) / R) : top) }); }
    const GY = (x, z) => (E.groundMeshY || E.elevLocal)(x, z); // 地面の三角形の上の高さ（ground.js）
    // 水面：多角形を三角形に分けて水面の高さに張る。波の模様は海・川の水面（ground.js）と同じ写し方（同じ画像・同じ流れ）。下が透けないよう不透明
    // 沼（ponds の numa。浮島沼。10.1-04）は、空の広く映る水なので、堀より明るい色の別の面にする
    for (const numa of [false, true]) { const wv = [], wuv = [], wi = [];
    for (const m of MOATS) { if (!!m.numa !== numa) continue;
      const base = wv.length / 3, tri = THREE.ShapeUtils.triangulateShape(m.P.map(([x, z]) => new THREE.Vector2(x, z)), []);
      for (const [x, z] of m.P) { wv.push(x, m.level, z); wuv.push((x - (B.minX - O)) / (W + 2 * O), ((B.maxZ + O) - z) / (H + 2 * O)); }
      for (const t of tri) wi.push(base + t[0], base + t[1], base + t[2]);
    }
    if (!wi.length) continue;
    const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.Float32BufferAttribute(wv, 3)); wg.setAttribute("uv", new THREE.Float32BufferAttribute(wuv, 2)); wg.setIndex(wi); wg.computeVertexNormals();
    const water = new THREE.Mesh(wg, new THREE.MeshLambertMaterial(E.waterTexture ? { map: E.waterTexture, color: numa ? new THREE.Color(1.5, 1.56, 1.5) : 0xb8c4b4, side: THREE.DoubleSide } : { color: 0x4f6a62, side: THREE.DoubleSide }));
    if (E.waterNormal) water.userData.normalMat = E.waterNormal; // 冬の雪を水面に積もらせない（ground.js の水面と同じ。10.1-11）
    water.name = numa ? "沼の水面" : "堀の水面"; grp.add(water); }
    // 縁：石垣（bank＝ishigaki。水の中から地面より 15cm 上まで、陸がわへ厚み 0.9m の天端）か、土の土手（dote。陸の縁から水の中へ 2.8m かけて下る草の斜面。縁の外 0.5m も草で覆う）
    const gv = [], gvAll = gv, gvPond = []; // gvPond：池の土手（まわりの草地になじむ、少し暗い草の色）
    // 石垣は 20m ほどの区切りごとに1つの組にし、近くでは Blender の堀の石垣（mizu の dodai_hori を 1m ずつ）に差しかえる（4.7-08）。
    // 石の色の違い（3通り）は、縁の辺ごとに材質を分けて出す（前は頂点の色。町と同じまとめ方〈town.js の staticMerger〉に入れるため）
    const STONE = [0xffffff, 0xededed, 0xf7f5f2], st = E.Tex.tex("T009"), stoneMats = STONE.map((c) => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: st || null, color: st ? c : 0x8a847a }));
    const merger = E.Town.staticMerger(), CH = 20;
    let cur = null; const flush = () => { if (!cur) return; const G = new THREE.Group(), c = cur; cur = null;
      c.v.forEach((v, k) => { if (!v.length) return; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(c.uv[k], 2)); g.computeVertexNormals(); G.add(new THREE.Mesh(g, stoneMats[k])); });
      merger.add(new THREE.Group().add(E.Models.swap(G, ["mizu"], () => { const N = new THREE.Group();
        // 区切りは縁の地面の高さに沿って傾けて置き、石は今の図形と同じ石の質感の画像つきの材質にする（用水と同じ。2026-11-22）
        for (const e of c.edges) E.Models.along(N, "mizu", e.a, e.b, null, { only: ["dodai_hori"], ground: (x, z) => Math.min(GY(x, z), e.bed), yAt: e.top, mats: { stone: stoneMats[0] } });
        // 堀が陸へ食いこむ角（入り隅）：部品の石垣は上ほど陸がわへ 0.6m 引っこむ（勾配）ので、2つの面の間が上へ行くほど三角にあく。2枚の三角の面でうめる（2026-12-30 沼津城）
        // 地面の高さが変わる所では、1m ごとの石垣が別々に傾き、つなぎ目が三角にあいて奥の地面が見える。石垣のすぐ裏に、同じ勾配の石の面を1枚入れておく
        { const v = [], uv = [], D = 3.15, w = 0.6;
          for (const e of c.edges) { const L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), n = Math.max(1, Math.round(L)), Q = Array.from({ length: n + 1 }, (_, i) => { const p = [e.a[0] + ((e.b[0] - e.a[0]) * i) / n, e.a[1] + ((e.b[1] - e.a[1]) * i) / n], y = e.top(p) + 0.12, at = (o, yy) => [p[0] + e.n[0] * o, yy, p[1] + e.n[1] * o]; return [at(0.08, Math.min(y - D, e.bed)), at(w + 0.08, y), (L * i) / n, y]; });
            for (let i = 0; i < n; i++) { const [a0, a1, ua, ya] = Q[i], [b0, b1, ub, yb] = Q[i + 1]; v.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1); uv.push(ua, ya - D, ub, yb - D, ub, yb, ua, ya - D, ub, yb, ua, ya); } }
          for (const k of c.kado) { const o = w / Math.max(0.35, 1 + k.n[0] * k.m[0] + k.n[1] * k.m[1]), y = k.y + 0.15, T = [k.p[0], Math.min(y - D, k.bed), k.p[1]], A = [k.p[0] + k.n[0] * w, y, k.p[1] + k.n[1] * w], M = [k.p[0] + (k.n[0] + k.m[0]) * o, y, k.p[1] + (k.n[1] + k.m[1]) * o], C = [k.p[0] + k.m[0] * w, y, k.p[1] + k.m[1] * w];
          v.push(...T, ...A, ...M, ...T, ...M, ...C); uv.push(0.5, 0, 0, D, 0.6, D, 0.5, 0, 0.6, D, 1.2, D); }
          const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); N.add(new THREE.Mesh(g, stoneMats[0])); }
        return N; }, 80))); };
    for (const m of MOATS) {
      const P = m.P, n = P.length; let A = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; A += a[0] * b[1] - b[0] * a[1]; }
      const sgn = A > 0 ? -1 : 1, bed = m.level - 1.0; let run = 0; flush(); // 堀ごとに区切りを分ける
      for (let i = 0; i < n; i++) {
        const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
        const nx = (sgn * -(b[1] - a[1])) / L, nz = (sgn * (b[0] - a[0])) / L; // 陸がわの向き
        const top = (p) => Math.max(GY(p[0] + nx * 1.2, p[1] + nz * 1.2), GY(p[0] + nx * 0.3, p[1] + nz * 0.3), GY(p[0] - nx * 0.3, p[1] - nz * 0.3)); // 縁のまわりの地面の三角形の高いほう
        if (m.bank === "dote") {
          // 長い辺は 3m ごとに区切る（両端の高さだけで1枚の面にすると、辺のまん中で地面が高い所〈坂の途中の堀〉で土手が地面に潜った。2026-11-28）
          // 池から川が流れ出る口（sawa.js の水路が池に入る所）には土手を置かない（三島宿の小浜の池。7.2-05）
          const nearS = m.pond && E.Sawa && [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]].some((p) => E.Sawa.near(p[0], p[1], 4)), SN = Math.max(1, Math.ceil(L / (nearS ? 1 : 3))), gv = m.pond ? gvPond : gvAll;
          for (let si = 0; si < SN; si++) { const sa = [a[0] + ((b[0] - a[0]) * si) / SN, a[1] + ((b[1] - a[1]) * si) / SN], sb = [a[0] + ((b[0] - a[0]) * (si + 1)) / SN, a[1] + ((b[1] - a[1]) * (si + 1)) / SN];
          if (nearS && E.Sawa.near((sa[0] + sb[0]) / 2, (sa[1] + sb[1]) / 2, 0.4)) continue;
          const ta = top(sa) + 0.06, tb = top(sb) + 0.06, ia = [sa[0] - nx * 2.8, sa[1] - nz * 2.8], ib = [sb[0] - nx * 2.8, sb[1] - nz * 2.8], oa = [sa[0] + nx * 0.5, sa[1] + nz * 0.5], ob = [sb[0] + nx * 0.5, sb[1] + nz * 0.5];
          const lv = m.level - 0.4;
          gv.push(oa[0], ta, oa[1], ob[0], tb, ob[1], sb[0], tb, sb[1], oa[0], ta, oa[1], sb[0], tb, sb[1], sa[0], ta, sa[1]); // 縁の外の草
          // 斜面：縁から水の中へ 2.8m（まっすぐ下る）
          const K = [0, 0.7, 1.4, 2.1, 2.8], hs = (p, t) => K.map((k) => t - ((t - lv) * k) / 2.8), HA = hs(sa, ta), HB = hs(sb, tb);
          for (let q = 0; q < K.length - 1; q++) { const k0 = K[q], k1 = K[q + 1], A0 = [sa[0] - nx * k0, sa[1] - nz * k0], A1 = [sa[0] - nx * k1, sa[1] - nz * k1], B0 = [sb[0] - nx * k0, sb[1] - nz * k0], B1 = [sb[0] - nx * k1, sb[1] - nz * k1];
            gv.push(A0[0], HA[q], A0[1], B0[0], HB[q], B0[1], B1[0], HB[q + 1], B1[1], A0[0], HA[q], A0[1], B1[0], HB[q + 1], B1[1], A1[0], HA[q + 1], A1[1]); }
          if (HA[4] > lv + 0.01 || HB[4] > lv + 0.01) gv.push(ia[0], HA[4], ia[1], ib[0], HB[4], ib[1], ib[0], lv, ib[1], ia[0], HA[4], ia[1], ib[0], lv, ib[1], ia[0], lv, ia[1]); // 内の端を水の中へ
          }
          const tb = top(b) + 0.06, ib = [b[0] - nx * 2.8, b[1] - nz * 2.8], lv = m.level - 0.4; // 角の三角（下）で使う
          // 陸が堀へ出っぱった角（次の辺が陸の側へ折れる所）：この辺と次の辺の斜面の間があくので、角の三角でうめる（2026-11-27 小田原宿の南堀の角）
          let j = (i + 1) % n, c = P[(j + 1) % n]; while (Math.hypot(c[0] - b[0], c[1] - b[1]) < 0.05 && j !== i) { j = (j + 1) % n; c = P[(j + 1) % n]; }
          const Lc = Math.hypot(c[0] - b[0], c[1] - b[1]), cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), side = (b[0] - a[0]) * nz - (b[1] - a[1]) * nx;
          if (Lc > 0.05 && cr * side > 1e-6 && !(m.pond && E.Sawa?.near(b[0], b[1], 0.4))) { const gv = m.pond ? gvPond : gvAll; const mx = (sgn * -(c[1] - b[1])) / Lc, mz = (sgn * (c[0] - b[0])) / Lc; gv.push(b[0], tb, b[1], ib[0], lv, ib[1], b[0] - mx * 2.8, lv, b[1] - mz * 2.8); }
        } else {
          const ta = top(a) + 0.15, tb = top(b) + 0.15, a2 = [a[0] + nx * 0.9, a[1] + nz * 0.9], b2 = [b[0] + nx * 0.9, b[1] + nz * 0.9], u0 = run, u1 = run + L; run = u1;
          if (!cur || cur.len > CH) { flush(); cur = { v: [[], [], []], uv: [[], [], []], edges: [], kado: [], len: 0 }; }
          const k3 = i % 3, quad = (Q, UV) => { for (const k of [0, 1, 2, 0, 2, 3]) { cur.v[k3].push(...Q[k]); cur.uv[k3].push(...UV[k]); } };
          // 近くの石垣の向き：部品の +z（天端の側）が陸がわ（nx, nz）を向くように、線の向きを決める
          const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, fw = -uz * nx + ux * nz > 0;
          cur.edges.push({ a: fw ? a : b, b: fw ? b : a, top, bed, n: [nx, nz] }); cur.len += L;
          { let j = (i + 1) % n, c = P[(j + 1) % n]; while (Math.hypot(c[0] - b[0], c[1] - b[1]) < 0.05 && j !== i) { j = (j + 1) % n; c = P[(j + 1) % n]; } // 次の辺が水の側へ折れる角（入り隅。土手の角の三角とは逆の向き）
            const Lc = Math.hypot(c[0] - b[0], c[1] - b[1]), cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), side = (b[0] - a[0]) * nz - (b[1] - a[1]) * nx;
            if (Lc > 0.05 && (cr * side) / (L * L * Lc) < -0.05) cur.kado.push({ p: b, y: top(b), bed, n: [nx, nz], m: [(sgn * -(c[1] - b[1])) / Lc, (sgn * (c[0] - b[0])) / Lc] }); }
          quad([[a[0], bed, a[1]], [b[0], bed, b[1]], [b[0], tb, b[1]], [a[0], ta, a[1]]], [[u0, bed], [u1, bed], [u1, tb], [u0, ta]]); // 水がわの面
          quad([[a[0], ta, a[1]], [b[0], tb, b[1]], [b2[0], tb, b2[1]], [a2[0], ta, a2[1]]], [[u0, 0], [u1, 0], [u1, 0.9], [u0, 0.9]]); // 天端
          quad([[a2[0], ta, a2[1]], [b2[0], tb, b2[1]], [b2[0], tb - 1.2, b2[1]], [a2[0], ta - 1.2, a2[1]]], [[u0, ta], [u1, tb], [u1, tb - 1.2], [u0, ta - 1.2]]); // 陸がわの面（地面の下へ）
        }
      }
    }
    flush(); grp.add(merger.finish("堀の石垣"));
    // 土塁：線に沿って、台形の断面（下の幅 width_m、上の幅 2m、高さ height_m）の土の土手。草の色。両端は斜めに下ろす
    for (const d of DORUI) {
      const P = d.P.filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 0.05), hw = d.width_m / 2, h = d.height_m, tw = 1.0, n = P.length; if (n < 2) continue;
      const dir = P.slice(1).map((b, i) => { const L = Math.hypot(b[0] - P[i][0], b[1] - P[i][1]); return [(b[0] - P[i][0]) / L, (b[1] - P[i][1]) / L]; });
      const nrm = P.map((_, i) => { const a = dir[Math.max(0, i - 1)], b = dir[Math.min(n - 2, i)], k = 1 + a[0] * b[0] + a[1] * b[1]; return k < 0.3 ? [-b[1], b[0]] : [-(a[1] + b[1]) / k, (a[0] + b[0]) / k]; }); // 折れ目は、両がわの法線の間の向き（角で開かないように。2026-11-25）
      const pt = (i, o, y) => [P[i][0] + nrm[i][0] * o, y, P[i][1] + nrm[i][1] * o], gl = (p) => GY(p[0], p[2]) - 0.3, low = (p) => [p[0], gl(p), p[2]];
      const C = P.map((p, i) => { const g = GY(...p); return [low(pt(i, -hw, 0)), pt(i, -tw, g + h), pt(i, tw, g + h), low(pt(i, hw, 0))]; });
      for (let i = 0; i < n - 1; i++) for (const k of [0, 1, 2]) { const p = C[i][k], q = C[i + 1][k], r = C[i + 1][k + 1], s = C[i][k + 1]; gv.push(...p, ...q, ...r, ...p, ...r, ...s); }
      for (const [i, s] of [[0, -1], [n - 1, 1]]) { const u = dir[Math.min(n - 2, i)], e = (o) => low([C[i][1][0] + (C[i][2][0] - C[i][1][0]) * o + u[0] * s * (hw - tw), 0, C[i][1][2] + (C[i][2][2] - C[i][1][2]) * o + u[1] * s * (hw - tw)]), E1 = e(0), E2 = e(1); // 端：斜めに下ろす
        gv.push(...C[i][1], ...C[i][2], ...E2, ...C[i][1], ...E2, ...E1, ...C[i][0], ...C[i][1], ...E1, ...C[i][2], ...C[i][3], ...E2); }
    }
    if (gv.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(gv, 3)); g.computeVertexNormals();
      grp.add(Object.assign(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x7d8a52, side: THREE.DoubleSide })), { name: "土塁・土手" })); }
    if (gvPond.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(gvPond, 3)); g.computeVertexNormals(); grp.add(Object.assign(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x667244, side: THREE.DoubleSide })), { name: "池の土手" })); }
    // 木：松（pine）と広葉樹（leafTree）。土塁の上の木は土塁の高さに。材質ごとに1つの形にまとめる
    const tg = new THREE.Group();
    for (const f of D.castle?.features || []) { const p = f.properties; if (p.kind !== "tree") continue; const [x, z] = E.toLocal(...f.geometry.coordinates), y = E.elevLocal(x, z) + (p.on_dorui || 0) - 0.1;
      (p.tree === "matsu" ? pine : leafTree)(tg, x, y, z, p.s); }
    tg.updateMatrixWorld(true);
    const byMat = new Map(); tg.traverse((o) => { if (!o.isMesh) return; const geo = o.geometry.clone().applyMatrix4(o.matrixWorld); if (geo.index) geo.toNonIndexed && geo.copy(geo.toNonIndexed()); (byMat.get(o.material) || byMat.set(o.material, []).get(o.material)).push(geo); });
    for (const [mat, geos] of byMat) { const keep = ["position", "normal"]; for (const g of geos) for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
      const merged = THREE.BufferGeometryUtils.mergeBufferGeometries(geos); if (merged) grp.add(Object.assign(new THREE.Mesh(merged, mat), { name: "城の木" })); }
    scene.add(grp);
    // 用語の札（glossary.js）：堀は縁の点ごと（15m おき）、土塁は線の点ごと
    const items = E.Kaido?.glossaryItems; if (items) {
      for (const m of MOATS) { if (m.pond && !m.numa) continue; let last = null; for (const p of m.P) { if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 15) continue; last = p;
        items.push({ it: { type: "fac", x: p[0], z: p[1], r: 9, top: 1.5, y: m.level - 0.5, info: { term: m.numa ? m.term : "堀", name: m.name } }, xs: [p[0] - 9, p[0] + 9], zs: [p[1] - 9, p[1] + 9] }); } }
      for (const d of DORUI) for (let i = 0; i < d.P.length - 1; i++) { const a = d.P[i], b = d.P[i + 1], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
        for (let k = 0; k < n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n, r = d.width_m / 2;
          items.push({ it: { type: "fac", x, z, r, top: d.height_m + 0.3, y: E.elevLocal(x, z) - 0.3, info: { term: "土塁", name: d.name } }, xs: [x - r, x + r], zs: [z - r, z + r] }); } } }
    return { moats: MOATS.length, dorui: DORUI.length };
  };
})();
