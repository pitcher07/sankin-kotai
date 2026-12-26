// 脇本陣（4.2-01・4.2-02）。データは本陣と同じ kind: honjin で、term が「脇本陣」のもの。本陣（shuku.js の honjin）と分けて、ここで作る。
// 根拠（設計書 design/wakihonjin.md）：大熊喜邦『東海道宿駅と其の本陣の研究』九章。脇本陣の多くは大きな旅籠から進んだもので、
//   二階建ての家が道に面し、唐破風などの「門兼玄関入口」で格を示した（門を建てる余地のない形）。門と玄関を構えた、本陣に近いものもあった。
//   p.waki「玄関」（既定）：門なし。道に面した二階屋の端に唐破風の玄関（平塚宿 安兵衛宅の間取り図・舞坂宿 茗荷屋）
//   p.waki「門」          ：道に面した二階屋の脇に、短い塀と小さな門。門の奥に唐破風の玄関（追分宿 油屋の絵〈文政頃〉・鵜沼宿の復元）
// p.front_m＝家の間口(m。なければ敷地の幅に入る間数)、p.genkan_side＝玄関（門）を寄せる側（道から見て「左」〈既定〉・「右」）、p.mon＝暖簾の紋、p.sekifuda＝関札
// 座標は shuku.js と同じ（原点は敷地の正面のまん中、-z が道、+x が道から見て左）。u＝玄関の側の端から測った、家の間口の方向の長さ
(function () {
  const E = window.EDO3D, FA = E.Facilities, K = 1.818;
  const { box, frontPlane, frontPlaneM, gableRoof, hisashi, lambert, roofMat, texMat, wallOf, signMat, norenMat, koshiMat, PALETTE } = E.Machiya.parts;
  const { SW, P, grp, rowFns, pine, stoneMat, shojiBand, fudaMat, wall } = FA.shukuParts;
  const isWaki = (p) => p.term === "脇本陣" || p.form === "waki"; // form「waki」：本陣でも、この形（道に面した家・脇の門か玄関）で作る（平塚宿の加藤本陣の絵図。2026-11-28）
  E.FACILITY_CHARS = (E.FACILITY_CHARS || "") + "脇本陣";

  const G = 1.5 * K, GW = 1.15, GS = 4.6, H1 = 3.0, EAVE = 5.5, FZ = 2.2; // 玄関の間の幅・門の柱の間の半分・門のある区画の幅・1階の高さ・2階の軒・表の板の間の奥行
  function dims(p) {
    const w = p.w || 18, d = p.d || 32, hw = w / 2, gate = p.waki === "門", s = p.genkan_side === "右" ? -1 : 1; // s：玄関の側（+1＝道から見て左）
    const edge = s * (hw - 0.2), room = w - 0.4 - (gate ? GS : 0), want = p.front_m || Math.floor((room + 0.05) / K) * K, W = Math.min(room, want);
    const xe = gate ? edge - s * GS : edge, xf = xe - s * W, X = (u) => xe - s * u; // 家の玄関側の端・反対の端
    const md = Math.min(9.1, d * 0.4), rw = Math.min(9.1, W * 0.62), rb = Math.max(md + 4, Math.min(d - 7, md + 11.8)); // 主屋の奥行・奥の座敷の棟の幅と奥の端
    const gx = gate ? edge - s * GS / 2 : X(G / 2), gz = gate ? 5.7 : 0, wz = gz + 1.45; // 玄関のまん中と正面の線（門のある形では、脇の棟の前）・脇の棟の前の壁
    return { w, d, hw, gate, s, edge, W, xe, xf, X, md, rw, rb, gx, gz, wz, rest: room - W, zoned: gate ? 0 : G };
  }

  // 2階の連子格子（幅 0.9m 分を1枚に描き、間口に合わせて繰り返す）
  const renji = () => texMat("waki-renji", 128, 128, (c, w, h) => { c.fillStyle = "#2a2420"; c.fillRect(0, 0, w, h); c.fillStyle = "#e6dcc4"; c.fillRect(0, h * 0.08, w, h * 0.84); c.fillStyle = "rgba(42,36,32,0.45)"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#6f5238"; for (let x = 4; x < w; x += 16) c.fillRect(x, 0, 8, h); c.fillRect(0, 0, w, 6); c.fillRect(0, h * 0.5 - 3, w, 6); c.fillRect(0, h - 6, w, 6); }, { repeat: true });
  // 板塀（近くは Blender の hei の板塀を 1m ずつ）
  function plank(g, ground, x0, z0, x1, z1) {
    const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.4) return; const n = Math.max(1, Math.round(L / 3)), ax = Math.abs(x1 - x0) > Math.abs(z1 - z0), F = new THREE.Group();
    for (let i = 0; i < n; i++) { const a = [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n], b = [x0 + ((x1 - x0) * (i + 1)) / n, z0 + ((z1 - z0) * (i + 1)) / n], ga = ground(...a), gb = ground(...b), lo = Math.min(ga, gb) - 0.1, top = Math.max(ga, gb) + 1.8;
      F.add(box(ax ? L / n + 0.02 : 0.06, top - lo, ax ? 0.06 : L / n + 0.02, wallOf("wood"), (a[0] + b[0]) / 2, (top + lo) / 2, (a[1] + b[1]) / 2)); F.add(box(0.12, top - lo + 0.1, 0.12, lambert(PALETTE.woodDark), a[0], (top + lo) / 2, a[1])); }
    g.add(SW(F, ["hei"], () => E.Models.chunks(rowFns("hei", x0, z0, x1, z1, (a, b, c, e) => Math.max(ground(a, b), ground(c, e)), { only: ["dodai_itabei"], ground })), 80));
  }
  // 唐破風の屋根（遠く用の簡単な形）：曲線を 8 つの面にして z0〜z1 に押し出す。wall があれば正面の妻もふさぐ
  const HW = 1.9, ky = (x) => { const u = Math.min(1, Math.abs(x) / HW); return 3.02 + 0.95 * (0.5 + 0.5 * Math.cos(Math.PI * u)) ** 0.72 + 0.06 * u ** 8; };
  function karahafu(z0, z1) {
    const n = 10, g = new THREE.Group(), v = [], un = [], fr = [], ty = [], T = 0.2;
    const quad = (a, A, B, C, D) => a.push(...A, ...B, ...C, ...A, ...C, ...D);
    for (let i = 0; i < n; i++) { const a = -HW + (2 * HW * i) / n, b = a + (2 * HW) / n, ya = ky(a), yb = ky(b);
      quad(v, [a, ya, z0], [a, ya, z1], [b, yb, z1], [b, yb, z0]); quad(un, [a, ya - T, z0], [b, yb - T, z0], [b, yb - T, z1], [a, ya - T, z1]);
      quad(fr, [a, ya, z0], [b, yb, z0], [b, yb - 0.36, z0], [a, ya - 0.36, z0]);
      const c = -HW + 0.3 + ((2 * HW - 0.6) * i) / n, e = c + (2 * HW - 0.6) / n; quad(ty, [c, 2.8, z0 + 0.35], [c, Math.max(2.8, ky(c) - T), z0 + 0.35], [e, Math.max(2.8, ky(e) - T), z0 + 0.35], [e, 2.8, z0 + 0.35]); }
    const mesh = (a, m) => { const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute(a, 3)); q.setAttribute("uv", new THREE.Float32BufferAttribute(a.filter((_, k) => k % 3 !== 1), 2)); q.computeVertexNormals(); g.add(new THREE.Mesh(q, m)); };
    mesh(v, roofMat("ita")); mesh(un, lambert(PALETTE.nokiura, { side: THREE.DoubleSide })); mesh(fr, lambert(PALETTE.woodDark, { side: THREE.DoubleSide })); mesh(ty, lambert(PALETTE.gable, { side: THREE.DoubleSide }));
    g.add(box(0.4, 0.26, z1 - z0 - 0.1, lambert(0x3f454c), 0, ky(0) + 0.1, (z0 + z1) / 2 + 0.05)); g.add(box(0.42, 0.5, 0.14, lambert(0x3f454c), 0, ky(0) + 0.12, z0 + 0.06)); // 棟と鬼
    return g;
  }
  // 玄関（H の座標。原点は玄関のまん中・正面の線・床の高さ）。近くは Blender の waki_genkan
  function genkan(x, z, gH) {
    const F = new THREE.Group(), wood = lambert(PALETTE.woodDark), fl = lambert(PALETTE.floor), PX = G / 2; F.position.set(x, 0, z);
    for (const s of [-1, 1]) { const b = Math.min(0, gH(x + s * PX, z + 0.1)) - 0.1; F.add(box(0.22, 2.72 - b, 0.22, wood, s * PX, (2.72 + b) / 2, 0.1)); F.add(box(0.08, 2.72, 1.35, wallOf("plaster"), s * PX, 1.36, 0.82)); F.add(box(0.16, 0.16, 2.2, wood, s * PX, 2.78, -0.2)); }
    F.add(box(G - 0.2, 0.42, 1.32, fl, 0, 0.21, 0.8)); { const b = Math.min(0, gH(x - 0.9, z - 0.25), gH(x + 0.9, z - 0.25)) - 0.1; F.add(box(1.9, 0.22 - b, 0.38, fl, 0, (0.22 + b) / 2, -0.09)); } F.add(box(G, 0.38, 0.16, wood, 0, 2.5, 0.1)); F.add(box(G + 0.7, 0.26, 0.17, wood, 0, 2.75, -0.98)); // 式台・踏み段・鴨居・虹梁
    F.add(frontPlane(G - 0.2, 1.75, shojiBand(), 0, 0.45 + 0.875, 1.44, 1)); F.add(box(G, 2.72, 0.04, wallOf("plaster"), 0, 1.36, 1.48)); F.add(karahafu(-1.35, 1.5));
    const R = new THREE.Group(); R.add(F); // 印は、位置を動かしていない組につける（近くの形は H の座標で置くため）
    return SW(R, ["waki_genkan"], () => P("waki_genkan", { x, z, ground: gH }));
  }
  // 表門（遠く用の簡単な形）。近くは Blender の waki_mon
  function gateW(g, ground, gx) {
    const wood = lambert(PALETTE.woodDark), F = new THREE.Group();
    for (const s of [-1, 1]) { const x = gx + s * GW, b = ground(x, 0.15) - 0.1, b2 = ground(x, 1.35) - 0.1;
      F.add(box(0.28, 2.72 - b, 0.28, wood, x, (2.72 + b) / 2, 0.15)); F.add(box(0.19, 2.72 - b2, 0.19, wood, x, (2.72 + b2) / 2, 1.35)); F.add(box(0.08, 0.13, 1.2, wood, x, 2.06, 0.75)); F.add(box(0.06, 2.3, 1.0, lambert(0x4a3828), x - s * 0.17, 1.23, 0.8)); }
    F.add(box(GW * 2 + 0.68, 0.3, 0.26, wood, gx, 2.57, 0.15));
    const r = gableRoof(GW * 2 + 1.3, -0.6, 1.5, 3.21, 3.72, roofMat("kawara"), { front: 0.35, back: 0.35, side: 0.1 }); r.position.x = gx - GW - 0.65; F.add(r);
    g.add(SW(F, ["waki_mon"], () => P("waki_mon", { x: gx, ground })));
  }
  // 切妻の棟（x0〜x1・z0〜z1、棟は x の向き）を、壁つきで建てる。plain＝白壁に腰板
  function wing(H, x0, x1, z0, z1, eave, over) {
    const a = Math.min(x0, x1), F = Math.abs(x1 - x0); H.add(box(F - 0.1, eave, z1 - z0, wallOf("plaster"), a + F / 2, eave / 2, (z0 + z1) / 2)); H.add(box(F - 0.06, 0.75, z1 - z0 + 0.04, wallOf("wood"), a + F / 2, 0.375, (z0 + z1) / 2));
    const r = gableRoof(F, z0, z1, eave, eave + 0.45 * (z1 - z0) / 2, roofMat("kawara"), over); r.position.x = a; H.add(r);
  }

  function waki(p, ground = () => 0) {
    const g = new THREE.Group(), D = dims(p), { w, d, hw, gate, s, W, xe, xf, X, md, rw, rb, gx, gz, wz, rest } = D, wood = lambert(PALETTE.woodDark), kawara = roofMat("kawara"), plaster = wallOf("plaster");
    // 家は1つの高さに据え、地面が低い所は石の基礎で埋める（本陣と同じ）
    const pts = [[xe, 0], [xf, 0], [xe, md], [xf, md], [xe, rb], [xe - s * rw, rb], ...(gate ? [[D.edge, gz], [D.edge, wz + 5]] : [])].map(([x, z]) => ground(x, z));
    const hy = Math.min(2.5, Math.max(0, ...pts)), lo = Math.min(0, ...pts), H = new THREE.Group(), gH = (x, z) => ground(x, z) - hy; H.position.y = hy; g.add(H);
    const fo = hy - lo > 0.05 ? hy - lo + 0.3 : 0, foot = (x0, x1, z0, z1) => { if (fo) H.add(box(Math.abs(x1 - x0) + 0.1, fo, z1 - z0 + 0.1, stoneMat(), (x0 + x1) / 2, -fo / 2 + 0.02, (z0 + z1) / 2)); };
    foot(xe, xf, 0.15, md); foot(xe, xe - s * rw, md, rb);
    const span = (u0, u1, h, t, mat, y, z) => box(u1 - u0, h, t, mat, X((u0 + u1) / 2), y, z); // u0〜u1 の箱
    const face = (u0, u1, h, mat, y, z, rep = 1) => frontPlane(u1 - u0, h, mat, X((u0 + u1) / 2), y, z, rep);

    // ---- 主屋（道に面した二階建て） ----
    // 割り付け（玄関の側から）：[玄関 1間半] 板の間（表の広い板敷き）・入口の土間・勝手の座敷（平塚宿 安兵衛宅と同じ並び。門のある形では玄関の間がない）
    const u0 = gate ? 0 : G, R = W - u0, uA = u0 + R * 0.42, uB = uA + Math.min(3.6, R * 0.25);
    H.add(span(0.05, W - 0.05, H1, md - FZ, wallOf("wood"), H1 / 2, FZ + (md - FZ) / 2));
    if (!gate) { H.add(span(0.05, G, H1, FZ - 1.5, wallOf("wood"), H1 / 2, 1.5 + (FZ - 1.5) / 2)); H.add(genkan(gx, gz, gH)); }
    // 板の間：床・奥の腰高障子・柱
    H.add(span(u0 + 0.05, uA, 0.45, FZ, lambert(PALETTE.floor), 0.225, FZ / 2)); H.add(span(u0 + 0.05, uA, 0.12, 0.1, wood, 0.42, 0.02));
    H.add(face(u0 + 0.1, uA - 0.05, 0.75, wallOf("wood"), 0.45 + 0.375, FZ - 0.02)); H.add(face(u0 + 0.1, uA - 0.05, 1.3, shojiBand(), 1.2 + 0.65, FZ - 0.015, Math.max(1, Math.round((uA - u0) / 1.8))));
    H.add(span(u0 + 0.05, uA, 0.12, 0.12, wood, 2.56, FZ - 0.05)); H.add(span(u0 + 0.05, uA, 0.45, 0.04, plaster, 2.78, FZ - 0.02));
    // 入口：暗い土間の口と、大戸の枠・暖簾
    H.add(face(uA + 0.1, uB - 0.1, H1 - 0.3, lambert(PALETTE.interior), (H1 - 0.3) / 2, FZ - 0.02));
    H.add(span(uA + 0.1, uA + 0.95, 2.2, 0.05, lambert(0x4a3828), 1.1, 0.12));                                                  // 片寄せた大戸
    { const n = Math.max(1, Math.round((uB - uA - 0.3) / 1.4)), pw = (uB - uA - 0.3) / n; H.add(span(uA + 0.1, uB - 0.1, 0.05, 0.05, wood, 2.5, -0.1)); for (let i = 0; i < n; i++) H.add(frontPlane(pw - 0.1, 0.9, norenMat(p.noren || "藍", p.mon || "菱"), X(uA + 0.15 + pw * (i + 0.5)), 2.04, -0.1)); }
    // 勝手の座敷：格子
    H.add(span(uB, W - 0.05, H1, FZ - 0.1, wallOf("wood"), H1 / 2, 0.1 + (FZ - 0.1) / 2)); H.add(frontPlaneM(W - uB - 0.2, H1 - 0.45, koshiMat(), X((uB + W) / 2), (H1 - 0.45) / 2 + 0.15, 0.09));
    // 境の壁（板の間と土間の間は開けて、両端の壁）・柱・鴨居・天井
    if (gate) H.add(box(0.08, H1, FZ, wallOf("wood"), X(0.09), H1 / 2, FZ / 2));
    for (const u of [...(gate ? [0.12] : []), (u0 + uA) / 2, uA, uB, W - 0.12]) H.add(box(0.2, H1, 0.2, wood, X(u), H1 / 2, 0.1));
    H.add(span(u0 + 0.05, W - 0.05, 0.28, 0.16, wood, H1 - 0.14, 0.1)); H.add(span(u0 + 0.05, uB, 0.05, FZ, lambert(PALETTE.nokiura), H1 - 0.03, FZ / 2));
    // 2階：連子格子を並べ、上下に白壁と板。両端に袖壁
    const h2 = EAVE - H1;
    H.add(span(0.05, W - 0.05, h2, md, plaster, H1 + h2 / 2, md / 2)); H.add(span(0.05, W - 0.05, 0.5, 0.05, wallOf("wood"), H1 + 0.25, -0.015));
    const n2 = Math.max(2, Math.round((W - 0.5) / K)), pu = (W - 0.5) / n2;
    for (let i = 0; i < n2; i++) { const a = 0.25 + pu * i; H.add(face(a + 0.08, a + pu - 0.08, 1.35, renji(), H1 + 1.2, -0.012, 2)); }
    for (let i = 0; i <= n2; i++) H.add(box(0.14, h2 - 0.1, 0.1, wood, X(0.25 + pu * i), H1 + h2 / 2, -0.03));
    for (const y of [H1 + 0.5, H1 + 1.9]) H.add(span(0.1, W - 0.1, 0.1, 0.14, wood, y, -0.04));
    for (const u of [0.1, W - 0.1]) { H.add(box(0.16, h2 - 0.82, 0.5, plaster, X(u), H1 + 0.38 + (h2 - 0.82) / 2, -0.25)); H.add(box(0.24, 0.08, 0.65, lambert(0x3f454c), X(u), H1 + 0.4, -0.3)); }
    { const r = gableRoof(W, 0, md, EAVE, EAVE + 0.45 * md / 2, kawara, { front: 0.85, back: 0.5, side: 0.15 }); r.position.x = Math.min(xe, xf); H.add(r); H.add(box(W + 0.5, 0.36, 0.5, lambert(0x3f454c), (xe + xf) / 2, EAVE + 0.45 * md / 2 + 0.16, md / 2)); }
    // 庇と、それを受ける腕木・持ち送り（玄関の所は唐破風があるので庇を切る）
    { const ua = gate ? 0 : G + 0.42, L = W - ua, h = hisashi(L, H1 - 0.02, 1.15, kawara); h.position.x = Math.min(X(ua), X(W)); H.add(h);
      const n = Math.max(2, Math.round(L / K)); for (let i = 0; i <= n; i++) { const u = Math.min(W - 0.1, ua + 0.1 + ((L - 0.2) * i) / n); H.add(box(0.1, 0.14, 1.0, wood, X(u), H1 - 0.56, -0.5)); const t = box(0.07, 0.5, 0.1, wood, X(u), H1 - 0.78, -0.22); t.rotation.x = 0.7; H.add(t); } }
    // 看板懸け：庇の上、板の間と入口の境に「脇本陣」の板（form「waki」の本陣は「本陣」）（小さな屋根つき。通りの両方から読める）
    { const x = X(uA), z = -0.62, y0 = H1 - 0.34, bt = y0 + 0.28, sg = signMat(p.term === "脇本陣" ? "脇本陣" : "本陣");
      for (const dz of [-0.28, 0.28]) H.add(box(0.07, 1.7, 0.07, wood, x, y0 + 0.75, z + dz)); H.add(box(0.06, 1.2, 0.46, wood, x, bt + 0.6, z));
      for (const k of [-1, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 1.14), sg); q.rotation.y = (k * Math.PI) / 2; q.position.set(x + k * 0.034, bt + 0.6, z); H.add(q); const rr = box(0.36, 0.04, 0.95, roofMat("ita"), x + k * 0.15, y0 + 1.62, z); rr.rotation.z = -k * 0.5; H.add(rr); } }

    // ---- 門のある形：短い塀と門、奥の脇の棟とその前の玄関 ----
    if (gate) {
      const e = D.edge; gateW(g, ground, gx);
      wall(g, ground, Math.min(e, gx + s * (GW + 0.18)), 0.15, Math.max(e, gx + s * (GW + 0.18)), 0.15); wall(g, ground, Math.min(xe + s * 0.05, gx - s * (GW + 0.18)), 0.15, Math.max(xe + s * 0.05, gx - s * (GW + 0.18)), 0.15);
      plank(g, ground, e, 0.15, e, wz); foot(xe, e - s * 0.2, wz, wz + 6.4);
      wing(H, xe - s * 0.1, e - s * 0.2, wz, wz + 6.4, 3.0, { front: 0.6, back: 0.5, side: 0.3 }); H.add(genkan(gx, gz, gH));
    }
    // ---- 奥：座敷の棟（上段の間）・庭・土蔵・まわりの板塀 ----
    wing(H, xe, xe - s * rw, md, rb, 3.2, { front: 0, back: 0.7, side: 0.4 });
    H.add(face(0.3, rw - 0.3, 0.1, wood, 2.4, rb + 0.02));
    { const k = E.Machiya.build({ kind: "dozo", F: 4.6, D: 5.5, lod: "high" }), kx = s > 0 ? -hw + 0.8 : hw - 5.4, kz = d - 6.3; k.position.set(kx, Math.max(ground(kx, kz), ground(kx + 4.6, kz + 5.5)), kz); g.add(k); }
    { const tx = xe - s * (rw + 1.6 < W - 1 ? rw + 1.8 : rw - 1.5), tz = Math.min(d - 2, rb + 2.4); pine(g, tx, ground(tx, tz), tz, 0.8); }
    for (const x of [-hw + 0.1, hw - 0.1]) plank(g, ground, x, gate && Math.sign(x) === s ? wz : md, x, d - 0.1);
    plank(g, ground, -hw + 0.1, d - 0.1, hw - 0.1, d - 0.1);
    if (rest > 0.5) { const a = xf - s * 0.05, b = -s * (hw - 0.1); plank(g, ground, Math.min(a, b), 0.35, Math.max(a, b), 0.35); } // 家の脇の空き地の前
    // 関札（本陣と同じ。玄関・門の脇）
    if (p.sekifuda) { const x = gx + s * (gate ? -GW - 1.0 : G / 2 + 0.1), b = ground(x, -1.6) - 0.1; g.add(box(0.14, 3.6 - b, 0.14, lambert(PALETTE.wood), x, (3.6 + b) / 2, -1.6)); g.add(box(0.44, 1.5, 0.05, lambert(0xc8b490), x, 2.8, -1.7)); g.add(frontPlane(0.38, 1.44, fudaMat(p.sekifuda), x, 2.8, -1.73)); }
    return g;
  }

  // 歩けない所（置いた向きの長方形 [x0, x1, z0, z1]）
  function blocks(p) {
    const { d, hw, gate, s, W, xe, xf, md, rw, rb, gx, gz, wz, edge, rest } = dims(p), r = (a, b, z0, z1) => [Math.min(a, b), Math.max(a, b), z0, z1], out = [];
    out.push(r(xe, xf, 0, md), r(xe, xe - s * rw, md, rb), s > 0 ? [-hw + 0.8, -hw + 5.4, d - 6.3, d - 0.8] : [hw - 5.4, hw - 0.8, d - 6.3, d - 0.8]);
    for (const x of [-hw + 0.1, hw - 0.1]) out.push([x - 0.1, x + 0.1, gate && Math.sign(x) === s ? wz : md, d]);
    out.push([-hw, hw, d - 0.2, d]);
    if (rest > 0.5) out.push(r(xf, -s * hw, 0.25, 0.45));
    if (gate) out.push(r(edge, gx + s * (GW + 0.05), 0, 0.3), r(xe, gx - s * (GW + 0.05), 0, 0.3), [gx - GW - 0.15, gx - GW + 0.2, 0, 1.45], [gx + GW - 0.2, gx + GW + 0.15, 0, 1.45], r(edge, edge - s * 0.12, 0.15, wz),
      r(xe, edge, wz, wz + 6.4), [gx - G / 2 - 0.1, gx + G / 2 + 0.1, gz - 0.3, wz]);
    else out.push([gx - G / 2 + 0.3, gx + G / 2 - 0.3, -0.35, 0]);
    return out;
  }
  const hon = FA.kinds.honjin, honB = FA.blockOf.honjin;
  FA.kinds.honjin = (p, ground) => (isWaki(p) ? waki(p, ground) : hon(p, ground));
  FA.blockOf.honjin = (p) => (isWaki(p) ? blocks(p) : honB(p));
  FA.wakiDims = dims;
})();
