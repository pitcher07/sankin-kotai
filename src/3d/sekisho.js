// 関所の部品（箱根の関所。WBS 9.3-02。2026-12-16。設計と根拠は design/shuku/hakone-sekisho.md）
// 施設の種類 sekisho（tools/lib/shuku_town.mjs が scene.json の shuku.sites から作る）。1つの施設に、御門・番所・厩・柵・石段などを全部持つ。
// 座標：施設の原点は両御門の間のまん中。-z が江戸口、+z が京口、x は江戸口を向いて右（+）。建物（p.parts）は { k, name, x, z, rot, w, d, … }（rot は施設の中の向き。建物の正面 -z をどちらへ向けるか）。
// 柵（p.saku）は点の並び [[x, z], …]、石段（p.stairs）は { a, b, w }。ground(x, z)：その位置の地面の高さ（置いた点からの差）
// 見た目は 2007 年の復元の関所（公式サイト）による：建物は渋墨塗りの黒い板壁・栩葺の屋根、御門は高麗門（高さ 6.1m）、遠見番所は二階建て。
// 間取り・中の道具・柵の形・石段の段の高さは創作（復元の関所の写真の説明と、施設内の地図の絵から推定）
(function () {
  const E = window.EDO3D, FA = E.Facilities;
  const { box, frontPlane, gableRoof, lambert, roofMat, texMat, PALETTE } = E.Machiya.parts;
  const { stoneMat } = FA.shukuParts;
  const SUMI = () => lambert(0x1f1c19), HASHIRA = () => lambert(0x1a1714), INNER = () => lambert(0xcbbf9f), TATAMI = () => lambert(0xb3a872), DOMA = () => lambert(0x8f7f66), IRON = () => lambert(0x3b3a38), POLE = () => lambert(0x6e5538);
  const FLOOR = () => lambert(PALETTE.floor), ROOF = () => roofMat("ita");
  const FL = { obansho: 0.65, kyusoku: 0.65, ashigaru: 0.5, toya: 0.45, tomi: 0.3 }; // 床の高さ（地面から）。土間・厩は地面
  const EAVE = 3.1; // 軒の高さ（床から）
  const DOOR = 2.0; // 大番所と上番休息所のつなぎ目の口の幅（創作）
  const KUTSU = (w, c = 0) => { const out = []; for (let x = -w / 2 + 1.5; x <= w / 2 - 1.4; x += 3.0) out.push(c + x); return out; }; // 沓脱石を置く所（3m おき）
  const AGARI = 3.8, GOKU = 4.2; // 足軽番所の左の端の揚屋・右の端の獄屋の幅
  const KUTSU_A = (w) => KUTSU(w - AGARI - GOKU, (AGARI - GOKU) / 2); // 足軽番所の踏み石：揚屋と獄屋の間の板の間の前だけ

  // ---------- 形をまとめる（柵の杭・石段の石など、数の多いもの） ----------
  function merger() {
    const geo = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler();
    const add = (key, G, x, y, z, ry = 0, rz = 0) => { m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(eu.set(0, ry, rz)), new THREE.Vector3(1, 1, 1)); G.applyMatrix4(m4); (geo.get(key) || geo.set(key, []).get(key)).push(G.index ? G.toNonIndexed() : G); };
    return { box: (key, sx, sy, sz, x, y, z, ry, rz) => add(key, new THREE.BoxGeometry(sx, sy, sz), x, y, z, ry, rz),
      build: (g, mats) => { for (const [k, list] of geo) g.add(new THREE.Mesh(THREE.BufferGeometryUtils.mergeBufferGeometries(list, false), mats[k])); } };
  }
  // 建物の中の座標 → 施設の座標
  const toFac = (p, a, b) => { const c = Math.cos(p.rot), s = Math.sin(p.rot); return [p.x + a * c + b * s, p.z - a * s + b * c]; };

  // ---------- 番所の建物（切妻・栩葺・渋墨の板壁） ----------
  // o.front："open"（大番所：縁と座敷を開け放つ）・"doma"（足軽番所：土間と板の間）・"stall"（厩）・"closed"
  function hall(g, pg, w, d, o = {}) {
    const fl = o.floor ?? 0.5, y0 = Math.max(...[[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [0, 0]].map(([a, b]) => pg(a, b)));
    const lo = Math.min(...[[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => pg(a, b))) - 0.3, F = y0 + fl, top = F + (o.eave ?? EAVE);
    const sumi = SUMI(), hb = HASHIRA(), z0 = -d / 2, z1 = d / 2;
    // 基壇（石）と床
    const doma = o.front === "doma" ? 2.2 : 0;
    if (fl > 0) g.add(box(w + 0.3, F - 0.1 - lo, d - doma + 0.15, stoneMat(), 0, (F - 0.1 + lo) / 2, (doma - 0.15) / 2)); // 床の下の基壇（土間の所を除く）
    if (fl <= 0 || doma) g.add(box(w + 0.3, y0 + 0.1 - lo, (doma || d) + 0.15, stoneMat(), 0, (y0 + 0.1 + lo) / 2, doma ? z0 + doma / 2 - 0.075 : 0)); // 土間・厩の低い基壇
    if (fl > 0) { const b = box(w, 0.1, d - doma, FLOOR(), 0, F - 0.05, doma / 2); g.add(doma || o.front === "closed" ? uchi(b) : b); } // 板の間（大番所の床は縁が外に出ているので、ふつうの面）
    if (doma) { g.add(box(w, 0.06, doma, DOMA(), 0, y0 + 0.12, z0 + doma / 2)); g.add(box(w, F - y0 - 0.12, 0.12, stoneMat(), 0, (F + y0 + 0.12) / 2 - 0.05, z0 + doma)); } // 土間と、板の間の框
    // 壁：裏・両わき
    const wy = (a) => [(top + a) / 2, top - a];
    // 壁の板（z の所に、x の向きに）。door：出入口のまん中の x（大番所と上番休息所のつなぎ目。幅 DOOR・高さ 2m の口をあけ、上は小壁）
    const wallZ = (z, door) => { const [cy, h] = wy(F); if (door == null) { g.add(box(w, h, 0.14, sumi, 0, cy, z)); return; }
      const a = door - DOOR / 2, b = door + DOOR / 2, [cy2, h2] = wy(F + 2.0); g.add(box(a + w / 2, h, 0.14, sumi, (a - w / 2) / 2, cy, z)); g.add(box(w / 2 - b, h, 0.14, sumi, (b + w / 2) / 2, cy, z)); g.add(box(DOOR, h2, 0.14, sumi, door, cy2, z)); };
    const windows = (z) => { for (let x = -w / 2 + 2; x < w / 2 - 1.5; x += 3.6) { g.add(box(1.6, 0.9, 0.06, lambert(0x1c1916), x, F + 1.5, z)); for (let k = -3; k <= 3; k++) g.add(box(0.05, 0.9, 0.05, lambert(0x6a5a46), x + k * 0.22, F + 1.5, z + Math.sign(z) * 0.04)); } }; // 格子窓（壁の外の面）
    wallZ(z1 - 0.07, o.backDoor); { const [cy, h] = wy(F); for (const s of [-1, 1]) g.add(box(0.14, h, d, sumi, s * (w / 2 - 0.07), cy, 0)); }
    if (o.backWindows) windows(z1 + 0.02);
    // 正面
    if (o.front === "closed") {
      wallZ(z0 + 0.07, o.frontDoor);
      if (o.frontDoor == null) windows(z0 - 0.02); // つなぎ目のある正面（上番休息所）は大番所に隠れるので窓を付けない
    } else {
      const n = o.bays || Math.max(2, Math.round(w / 1.9)), base = o.front === "stall" || doma ? y0 : F;
      for (let i = 0; i <= n; i++) { const x = -w / 2 + 0.11 + ((w - 0.22) * i) / n; g.add(box(0.2, top - base, 0.2, hb, x, (top + base) / 2, z0 + 0.1)); }
      g.add(box(w, 0.14, 0.16, hb, 0, base + 2.1, z0 + 0.1));                                   // 鴨居
      g.add(box(w, top - base - 2.17, 0.1, sumi, 0, (top + base + 2.17) / 2, z0 + 0.1));        // 小壁
      if (o.front === "stall") for (let i = 0; i < n; i++) { const xa = -w / 2 + ((w - 0.22) * (i + 0.5)) / n + 0.11; for (const y of [0.7, 1.2]) g.add(box((w - 0.22) / n - 0.3, 0.09, 0.09, POLE(), xa, y0 + y, z0 + 0.25)); } // 馬栓棒
    }
    // 屋根（切妻。棟は正面に並行）
    const ridge = top + (d / 2 + 0.7) * 0.42, r = gableRoof(w + 0.8, z0 - 0.1, z1 + 0.1, top + 0.05, ridge, ROOF(), { front: (o.eaveFront ?? 0.9), back: 0.8, side: 0.4 }); r.position.x = -(w + 0.8) / 2; g.add(r);
    for (const s of [-1, 1]) { const tri = new THREE.BufferGeometry(); tri.setAttribute("position", new THREE.Float32BufferAttribute([s * (w / 2 - 0.02), top, z0, s * (w / 2 - 0.02), top, z1, s * (w / 2 - 0.02), ridge - 0.1, 0], 3)); tri.computeVertexNormals(); g.add(new THREE.Mesh(tri, new THREE.MeshLambertMaterial({ color: 0x1f1c19, side: THREE.DoubleSide }))); } // 妻の壁
    return { F, y0, top, ridge };
  }

  // ---------- 各建物 ----------
const uchi = (m) => { m.userData.uchi = true; return m; }; // 家の中の面（畳・襖）には、雨だれ・泥はね・苔を付けない（town.js の collect。6.5-27）
  function obansho(g, pg, p) { // 大番所（面番所）：前に縁、奥に座敷。座敷には役人の机・硯箱・火鉢、奥の襖の上の鴨居に槍。記録の箱
    const { w, d } = p, dx = p._door, { F, top } = hall(g, pg, w, d, { front: "open", floor: FL.obansho, backDoor: dx }), z0 = -d / 2, en = 1.4, zp = z0 + 6.4;
    g.add(uchi(box(w - 0.3, 0.02, zp - z0 - en, TATAMI(), 0, F + 0.01, (z0 + en + zp) / 2)));                   // 畳
    for (let x = -w / 2 + 1.8; x < w / 2 - 1; x += 1.8) g.add(uchi(box(0.03, 0.025, zp - z0 - en, lambert(0x5d5440), x, F + 0.02, (z0 + en + zp) / 2))); // 畳の縁
    if (dx == null) g.add(uchi(box(w - 0.3, top - F, 0.1, INNER(), 0, (top + F) / 2, zp)));                     // 奥の襖
    else { // 奥の襖：まん中の2枚を引いて、裏の上番休息所へ通じる口をあける（2棟がつながる。公式サイト）。襖の裏は板敷きの通り
      const a = dx - DOOR / 2, b = dx + DOOR / 2, iw = w / 2 - 0.15;
      g.add(uchi(box(a + iw, top - F, 0.1, INNER(), (a - iw) / 2, (top + F) / 2, zp))); g.add(uchi(box(iw - b, top - F, 0.1, INNER(), (b + iw) / 2, (top + F) / 2, zp)));
      g.add(uchi(box(DOOR, top - F - 2.0, 0.1, INNER(), dx, (top + F + 2.0) / 2, zp))); g.add(uchi(box(DOOR + 0.1, 0.08, 0.14, HASHIRA(), dx, F + 2.0, zp)));
      for (const s of [-1, 1]) g.add(uchi(box(0.95, 1.95, 0.04, INNER(), dx + s * (DOOR / 2 + 0.5), F + 0.98, zp + 0.08))); } // 引いた襖（口の両わきに重ねる）
    for (const x of [-6, -2, 2, 6]) { g.add(uchi(box(1.0, 0.28, 0.45, lambert(0x2f2620), x, F + 0.14, z0 + 3.0))); g.add(uchi(box(0.28, 0.06, 0.2, lambert(0x1d1915), x + 0.25, F + 0.31, z0 + 3.0))); g.add(uchi(box(0.42, 0.32, 0.42, lambert(0x6b5a44), x - 0.9, F + 0.16, z0 + 3.4))); } // 机・硯箱・火鉢
    for (let k = 0; k < 4; k++) g.add(box(3.4, 0.05, 0.05, POLE(), -w / 2 + 4 + k * 3.8, F + 2.35, zp - 0.12)); // 鴨居に掛けた槍
    for (let k = 0; k < 6; k++) g.add(uchi(box(0.6, 0.45, 0.4, lambert(0x5a4632), w / 2 - 1.2 - (k % 3) * 0.65, F + 0.22 + Math.floor(k / 3) * 0.46, zp - 0.3))); // 記録の木箱
    for (const x of KUTSU(w)) { const b = pg(x, z0 - 0.45); g.add(box(1.1, (F + b) / 2 - b + 0.25, 0.6, stoneMat(), x, (F + b) / 2 - ((F + b) / 2 - b + 0.25) / 2, z0 - 0.45)); } // 沓脱石
    return F;
  }
  function ashigaru(g, pg, p) { // 足軽番所：前に土間、奥に板の間。右の端（江戸口の側）に獄屋（格子の部屋）
    const { w, d } = p, { F, y0, top } = hall(g, pg, w, d, { front: "doma", floor: FL.ashigaru, eaveFront: 1.6 }), z0 = -d / 2 + 2.2, x0 = w / 2 - 4.2, bar = lambert(0x4a3b2c);
    for (let x = x0; x <= w / 2 - 0.15; x += 0.16) g.add(box(0.07, top - F, 0.07, bar, x, (top + F) / 2, z0 + 0.06)); // 獄屋の格子（正面）
    for (let z = z0; z <= d / 2 - 0.15; z += 0.16) g.add(box(0.07, top - F, 0.07, bar, x0, (top + F) / 2, z));        // 獄屋の格子（わき）
    g.add(uchi(box(w - 4.5, top - F, 0.1, INNER(), -2.1, (top + F) / 2, d / 2 - 1.6)));                                     // 奥の板戸
    // 揚屋（左の端。不審な武士を留め置く部屋。公式サイトの足軽番所の解説）：畳を敷き、獄屋より細かい格子で囲む。広さ・格子の形は創作
    { const xb = -w / 2 + AGARI, z1 = d / 2 - 1.6, lat = lambert(0x6b5640);
      g.add(uchi(box(AGARI - 0.1, 0.04, z1 - z0 - 0.1, TATAMI(), -w / 2 + AGARI / 2, F + 0.02, (z0 + z1) / 2)));
      for (let x = -w / 2 + 0.15; x <= xb; x += 0.2) g.add(box(0.05, top - F, 0.05, lat, x, (top + F) / 2, z0 + 0.06)); // 正面の格子
      for (let z = z0; z <= z1; z += 0.2) g.add(box(0.05, top - F, 0.05, lat, xb, (top + F) / 2, z));                 // わきの格子
      g.add(box(AGARI, 0.08, 0.08, lat, -w / 2 + AGARI / 2, F + 1.9, z0 + 0.06)); g.add(box(0.08, 0.08, z1 - z0, lat, xb, F + 1.9, (z0 + z1) / 2)); } // 格子の貫
    for (const x of [-3.2, -1.3]) g.add(uchi(box(1.4, 0.12, 0.9, lambert(0x5a4836), x, F + 0.06, z0 + 1.6)));              // 板の間の円座の代わりの敷物
    g.add(uchi(box(0.5, 0.35, 0.5, lambert(0x6b5a44), 0.8, F + 0.18, z0 + 1.2)));                                           // 火鉢
    for (const x of KUTSU_A(w)) g.add(box(1.0, (F - y0) / 2 + 0.1, 0.5, stoneMat(), x, y0 + 0.12 + ((F - y0) / 2 + 0.1) / 2 - 0.1, z0 - 0.3)); // 框の前の踏み石
    for (let k = 0; k < 3; k++) g.add(box(0.06, 0.06, 1.8, POLE(), -w / 2 + 1.0 + k * 0.4, y0 + 1.0, -d / 2 + 0.5 + k * 0.1)); // 土間の壁ぎわの棒
    return F;
  }
  // 上番休息所：大番所の裏（湖の側）につながる棟（公式サイト）。番頭・横目付などの上番の役人が休む所。中の作りは創作（9.3-07。2026-12-17）：
  // 前（大番所の側）に入側（廊下 KY_RO）、奥に3間（江戸口の側から 上の間〈床の間〉・次の間・勝手〈囲炉裏の板の間〉）。大番所の奥の襖を引いた口から入る
  const KY_RO = 1.2, KY_X = [-3.5, 3.5], KY_GAP = 1.8; // 入側の幅・部屋の仕切りの x・仕切りの口の幅
  const kyRooms = (w) => { const iw = w / 2 - 0.14; return [(-iw + KY_X[0]) / 2, (KY_X[0] + KY_X[1]) / 2, (KY_X[1] + iw) / 2]; }; // 部屋のまん中の x
  function kyusoku(g, pg, p) {
    const { w, d } = p, { F, top } = hall(g, pg, w, d, { front: "closed", floor: p._fl ?? FL.kyusoku, frontDoor: p._door, backWindows: true }), z0 = -d / 2, z1 = d / 2 - 0.14, zr = z0 + KY_RO, iw = w / 2 - 0.14, H = top - F, fus = INNER(), dark = lambert(0x5d5440), wood = lambert(0x4a3b2c), rc = kyRooms(w);
    // 襖の仕切り（A→B。x か z の一方がそろう線）。gaps：口のまん中（線の上の x か z）。口の上は小壁
    const part = (A, B, gaps) => { const alongX = A[1] === B[1], lo = alongX ? A[0] : A[1], hi = alongX ? B[0] : B[1], seg = (a, b, y0, y1) => { if (b - a < 0.05) return; const m = (a + b) / 2;
        g.add(alongX ? box(b - a, y1 - y0, 0.08, fus, m, (y0 + y1) / 2, A[1]) : box(0.08, y1 - y0, b - a, fus, A[0], (y0 + y1) / 2, m)); };
      let t = lo; for (const c of gaps) { seg(t, c - KY_GAP / 2, F, top); seg(c - KY_GAP / 2, c + KY_GAP / 2, F + 1.9, top); t = c + KY_GAP / 2; } seg(t, hi, F, top); };
    const n0 = g.children.length;
    part([-iw, zr], [iw, zr], rc.map((x) => (Math.abs(x) < 1 && p._door != null ? p._door : x)));
    for (const x of KY_X) part([x, zr], [x, z1], [(zr + z1) / 2 + 0.6]);
    // 上の間・次の間は畳（縁の線は 1.8m おき）。勝手は板の間のまま
    g.add(box(KY_X[1] + iw, 0.02, z1 - zr, TATAMI(), (KY_X[1] - iw) / 2, F + 0.01, (zr + z1) / 2));
    for (let x = -iw + 1.8; x < KY_X[1] - 0.5; x += 1.8) g.add(box(0.03, 0.025, z1 - zr, dark, x, F + 0.02, (zr + z1) / 2));
    // 上の間：奥の壁に床の間（一段高い床・床柱・掛軸）
    { const x = rc[0], zb = z1 - 0.45; g.add(box(2.4, 0.16, 0.9, lambert(0x3a2e24), x, F + 0.08, zb)); g.add(box(0.13, H, 0.13, lambert(0x6b5136), x + 1.25, F + H / 2, zb - 0.45));
      g.add(box(0.6, 1.4, 0.02, lambert(0xe6dcc2), x, F + 1.45, z1 - 0.02)); g.add(box(0.7, 0.04, 0.04, wood, x, F + 2.17, z1 - 0.03)); g.add(box(0.7, 0.04, 0.04, wood, x, F + 0.73, z1 - 0.03));
      g.add(box(0.36, 0.9, 0.01, lambert(0x3d3a33), x, F + 1.45, z1 - 0.035)); } // 掛軸（墨の絵の所を濃く）
    // 次の間：火鉢・煙草盆・行灯
    { const x = rc[1] + 1.2; g.add(box(0.45, 0.32, 0.45, lambert(0x6b5a44), x, F + 0.16, 0.6)); g.add(box(0.3, 0.05, 0.3, lambert(0x2a2622), x, F + 0.33, 0.6));
      g.add(box(0.32, 0.14, 0.22, wood, x - 0.8, F + 0.07, 1.1)); g.add(box(0.3, 0.06, 0.3, wood, rc[1] - 2.2, F + 0.03, z1 - 0.6)); g.add(box(0.34, 0.62, 0.34, lambert(0xece2c6), rc[1] - 2.2, F + 0.4, z1 - 0.6)); }
    // 勝手：囲炉裏（縁の木・灰・炭）と自在鉤に掛けた鉄瓶、奥に戸棚と水甕
    { const x = rc[2], z = (zr + z1) / 2 - 0.4; for (const s of [-1, 1]) { g.add(box(1.8, 0.07, 0.15, wood, x, F + 0.035, z + s * 0.825)); g.add(box(0.15, 0.07, 1.8, wood, x + s * 0.825, F + 0.035, z)); }
      g.add(box(1.5, 0.02, 1.5, lambert(0x8d877c), x, F + 0.015, z)); for (const [a, b] of [[-0.15, 0.1], [0.12, -0.08], [0.02, 0.18]]) g.add(box(0.16, 0.06, 0.1, lambert(0x1e1b18), x + a, F + 0.05, z + b));
      g.add(box(0.05, top - F - 1.05, 0.05, lambert(0x2a221a), x, (top + F + 1.05) / 2, z)); g.add(box(0.34, 0.26, 0.34, lambert(0x1c1a18), x, F + 0.9, z));
      g.add(box(1.8, 1.8, 0.45, lambert(0x6b5136), x - 0.6, F + 0.9, z1 - 0.24)); g.add(box(0.55, 0.62, 0.55, lambert(0x6e4f34), iw - 0.5, F + 0.31, z1 - 0.5)); }
    g.children.slice(n0).forEach(uchi); // 部屋の中は、雨だれ・苔・雪なし
  }
  // 厩：馬 5 頭分の造り（公式サイト）。幕末にいたのは 2 頭で、空いた所には掃除の道具・火を消す道具を納め、納屋を兼ねた（公式サイト）。
  // 馬は 2 頭（江戸口の側の 2 つの仕切り）。毛色・道具の並び・飼葉桶の形は創作（9.3-07。2026-12-17）
  let HORSE = null;
  const horseGeo = () => { // 馬の胴と脚を1つの形に（Blender の動物の部品 dobutsu があればそれ、なければ行列の荷馬と同じ箱の形。前が +z。people.js と同じ置き方）
    if (HORSE) return HORSE; const list = [], LEGS = [[-0.15, 0.5], [0.15, 0.5], [-0.15, -0.5], [0.15, -0.5]], m4 = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
    const add = (geo, m) => { const G = geo.index ? geo.toNonIndexed() : geo.clone(); G.applyMatrix4(m); for (const k of Object.keys(G.attributes)) if (k !== "position" && k !== "normal") G.deleteAttribute(k); list.push(G); };
    const P = !location.hash.includes(",noglb") && E.Models?.has("dobutsu") && E.Models.pieces("dobutsu");
    if (P && (P.get("dobutsu_horse") || []).length && (P.get("dobutsu_horseLeg") || []).length) { for (const it of P.get("dobutsu_horse")) add(it.geo, it.m); for (const [x, z] of LEGS) for (const it of P.get("dobutsu_horseLeg")) add(it.geo, m4(x, 0.95, z).multiply(it.m)); }
    else { for (const [G, x, y, z, rx] of [[[0.45, 0.55, 1.4], 0, 1.2, 0, 0], [[0.25, 0.6, 0.3], 0, 1.55, 0.75, -0.6], [[0.2, 0.22, 0.45], 0, 1.78, 1.02, 0], [[0.06, 0.5, 0.06], 0, 1.05, -0.75, 0.3]]) add(new THREE.BoxGeometry(...G).rotateX(rx), m4(x, y, z));
      for (const [x, z] of LEGS) add(new THREE.BoxGeometry(0.1, 0.95, 0.1).translate(0, -0.475, 0), m4(x, 0.95, z)); }
    return (HORSE = THREE.BufferGeometryUtils.mergeBufferGeometries(list, false)); };
  function umaya(g, pg, p) {
    const { w, d } = p, N = 5, { y0 } = hall(g, pg, w, d, { front: "stall", floor: 0, eave: 2.7, bays: N }), z0 = -d / 2, z1 = d / 2 - 0.14, bw = (w - 0.22) / N, xc = (i) => -w / 2 + 0.11 + bw * (i + 0.5), fy = y0 + 0.12;
    const wood = lambert(0x6e5538), dark = lambert(0x4a3b2c), straw = lambert(0xb49a5c);
    for (let i = 1; i < N; i++) g.add(box(0.06, 1.25, d - 0.5, dark, -w / 2 + 0.11 + bw * i, fy + 0.62, 0.1)); // 仕切りの板
    // 馬（2頭。前の馬栓棒の上から顔を出す）・敷き藁・飼葉桶
    [[0, 0x6a4a30], [1, 0x3a2a1e]].forEach(([i, col]) => { const x = xc(i); g.add(box(bw - 0.12, 0.04, d - 0.4, straw, x, fy, 0.1));
      const h = new THREE.Mesh(horseGeo(), lambert(col)); h.position.set(x, fy, z0 + 1.75); h.rotation.y = Math.PI; h.userData.oki = { ox: false, ne: false, tie: [x + 0.12, fy + 1.12, z0 + 0.08], front: 1 }; g.add(h); // 印 oki：Godot では骨入りの馬を描く（town.js の takeOki。2026-12-23）
      g.add(box(0.9, 0.28, 0.38, wood, x + 0.55, fy + 0.62, z0 + 0.55)); for (const s of [-1, 1]) g.add(box(0.06, 0.5, 0.06, dark, x + 0.55 + s * 0.38, fy + 0.25, z0 + 0.55)); });
    // 納屋：手桶の積み（火消し）・梯子・鳶口・竹箒・熊手・莚の巻き・藁束
    { const x = xc(2), oke = lambert(0x7a5a3a); [[3, 0], [2, 1], [1, 2]].forEach(([n, r]) => { for (let k = 0; k < n; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.3, 10), oke); c.position.set(x + (k - (n - 1) / 2) * 0.36, fy + 0.15 + r * 0.3, z1 - 0.5); g.add(c); } });
      const lad = new THREE.Group(); for (const s of [-1, 1]) lad.add(box(0.07, 3.0, 0.07, wood, s * 0.22, 0, 0)); for (let k = -5; k <= 5; k++) lad.add(box(0.44, 0.04, 0.05, wood, 0, k * 0.27, 0)); lad.position.set(x + 0.85, fy + 1.45, z1 - 0.45); lad.rotation.x = 0.22; g.add(lad); }
    { const x = xc(3), pole = lambert(0x8a7050), iron = IRON(); for (let k = 0; k < 3; k++) { const t = new THREE.Group(); t.add(box(0.05, 2.6, 0.05, pole, 0, 0, 0)); t.add(box(0.04, 0.05, 0.22, iron, 0, 1.28, 0.08)); t.position.set(x - 0.7 + k * 0.22, fy + 1.28, z1 - 0.4); t.rotation.x = 0.2; g.add(t); }
      const hoki = new THREE.Group(); hoki.add(box(0.04, 1.4, 0.04, pole, 0, 0.3, 0)); hoki.add(box(0.28, 0.5, 0.06, straw, 0, -0.6, 0)); hoki.position.set(x + 0.2, fy + 0.85, z1 - 0.35); hoki.rotation.x = 0.2; g.add(hoki);
      const kuma = new THREE.Group(); kuma.add(box(0.04, 1.6, 0.04, pole, 0, 0, 0)); kuma.add(box(0.5, 0.06, 0.04, lambert(0x9a8a5a), 0, 0.8, 0.02)); kuma.position.set(x + 0.6, fy + 0.8, z1 - 0.35); kuma.rotation.x = 0.2; g.add(kuma);
      for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.3, 8), lambert(0xa28f62)); c.rotation.z = Math.PI / 2; c.position.set(x, fy + 0.17 + (k === 2 ? 0.3 : 0), z0 + 1.2 + (k === 2 ? 0.17 : k * 0.34)); g.add(c); } }
    { const x = xc(4); for (let k = 0; k < 5; k++) g.add(box(0.5, 0.42, 0.9, straw, x - 0.5 + (k % 3) * 0.52, fy + 0.21 + Math.floor(k / 3) * 0.42, z1 - 0.6)); }
  }
  function toya(g, pg, p) { // 外屋番所：3畳ほどの小屋。正面に屋根を大きく張り出し、その下で見張る
    const { w, d } = p, hw = 1.5, hd = 1.2, bz = d / 2 - hd, cs = [[-hw, bz - hd], [hw, bz - hd], [hw, bz + hd], [-hw, bz + hd]].map(([a, b]) => pg(a, b)), y0 = Math.max(...cs), lo = Math.min(...cs) - 0.3, F = y0 + FL.toya, top = F + 2.3, sumi = SUMI();
    g.add(box(2 * hw + 0.2, F - lo, 2 * hd + 0.2, stoneMat(), 0, (F + lo) / 2, bz)); // 石の台（坂の低い側まで）
    g.add(box(2 * hw, top - F, 2 * hd, sumi, 0, (top + F) / 2, bz));
    g.add(box(1.6, 0.8, 0.05, lambert(0x1c1916), 0, F + 1.3, bz - hd - 0.03)); for (let k = -3; k <= 3; k++) g.add(box(0.05, 0.8, 0.05, lambert(0x6a5a46), k * 0.22, F + 1.3, bz - hd - 0.06)); // 物見の格子窓
    for (const s of [-1, 1]) { const b = pg(s * (w / 2 - 0.2), -d / 2 + 0.2); g.add(box(0.16, top + 0.2 - b, 0.16, HASHIRA(), s * (w / 2 - 0.2), (top + 0.2 + b) / 2, -d / 2 + 0.2)); } // 張り出しの柱
    const r = gableRoof(w + 0.4, -d / 2 + 0.1, d / 2, top + 0.2, top + 1.2, ROOF(), { front: 0.4, back: 0.3, side: 0.2 }); r.position.x = -(w + 0.4) / 2; g.add(r);
  }
  function setchin(g, pg, p) { // 雪隠：板の小屋。床は四隅でいちばん高い所。石の台は坂の低い側の地面まで積む（9.4-05。前は台が 0.3m の厚さだけで、足軽番所の裏の坂では低い側が浮いた）
    const { w, d } = p, cs = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [0, 0]].map(([a, b]) => pg(a, b)), y0 = Math.max(...cs), lo = Math.min(...cs) - 0.3, top = y0 + 2.2;
    g.add(box(w + 0.1, y0 + 0.1 - lo, d + 0.1, stoneMat(), 0, (y0 + 0.1 + lo) / 2, 0)); g.add(box(w, 2.2, d, SUMI(), 0, y0 + 1.1, 0)); g.add(box(0.8, 1.6, 0.04, lambert(0x5e4a36), -w / 4, y0 + 0.9, -d / 2 - 0.02));
    const r = gableRoof(w + 0.4, -d / 2, d / 2, top, top + 0.6, ROOF(), { front: 0.3, back: 0.3, side: 0.2 }); r.position.x = -(w + 0.4) / 2; g.add(r);
  }
  // 御制札場：高い柱に、関所の定（正徳元年）を書いた大きな札。文は通説の読み下し（原典未照合）
  const SEISATSU = ["定", "一 関所を出入る輩 笠頭巾をとらせ通すべき事", "一 乗物にて出入る輩 戸をひらかせ通すべし", "  女乗物は女に見せ通すべき事", "一 公家門跡其外大名衆 前廉より其沙汰", "  有るべき間 改に及ばず 但し不審の事あらば", "  格別たるべき事", "右の旨相守るべきもの也", "正徳元年五月 日 奉行"];
  function seisatsu(g, pg) {
    const y0 = Math.max(pg(-1.3, 0), pg(1.3, 0)), W = 2.6, wood = HASHIRA(), B = 0.5;
    g.add(box(W + 0.5, B + 0.3, 1.4, stoneMat(), 0, y0 + B / 2 - 0.15, 0));
    for (const x of [-W / 2 + 0.15, W / 2 - 0.15]) g.add(box(0.2, 4.4, 0.2, wood, x, y0 + B + 2.2, 0));
    const tex = texMat("seisatsu:hakone", 320, 224, (c, w, h) => { c.fillStyle = "#e3d8bf"; c.fillRect(0, 0, w, h); c.fillStyle = "#1f1a16"; FA.tategaki(c, SEISATSU, w - 18, 8, 13, 34); });
    g.add(box(W - 0.2, 1.7, 0.08, lambert(0xc8b490), 0, y0 + B + 2.9, 0)); g.add(frontPlane(W - 0.3, 1.6, tex, 0, y0 + B + 2.9, -0.05));
    const r = gableRoof(W + 0.4, -0.6, 0.6, y0 + B + 3.95, y0 + B + 4.5, ROOF(), { front: 0.3, back: 0.3, side: 0.15 }); r.position.x = -(W + 0.4) / 2; g.add(r);
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) g.add(box(0.05, 0.8, 0.05, lambert(0x6a5a46), s * (W / 2 + 0.1), y0 + B + 0.4, -0.6 + k * 0.24)); // 低い柵
  }
  function mitsudogu(g, pg) { // 三つ道具建：左から刺股・突棒・袖搦を立て並べる台
    const y0 = pg(0, 0), wood = HASHIRA(), iron = IRON();
    for (const x of [-1.0, 1.0]) g.add(box(0.14, 1.9, 0.14, wood, x, y0 + 0.95, 0.25)); g.add(box(2.2, 0.1, 0.12, wood, 0, y0 + 1.7, 0.25)); g.add(box(2.2, 0.1, 0.3, wood, 0, y0 + 0.08, 0.15));
    [-0.6, 0, 0.6].forEach((x, i) => { g.add(box(0.05, 3.4, 0.05, POLE(), x, y0 + 1.75, 0.15));
      if (i === 0) { g.add(box(0.55, 0.05, 0.05, iron, x, y0 + 3.45, 0.15)); for (const s of [-1, 1]) g.add(box(0.04, 0.35, 0.04, iron, x + s * 0.26, y0 + 3.6, 0.15)); } // 刺股
      else if (i === 1) { g.add(box(0.5, 0.08, 0.06, iron, x, y0 + 3.5, 0.15)); for (let k = -2; k <= 2; k++) g.add(box(0.03, 0.1, 0.03, iron, x + k * 0.1, y0 + 3.58, 0.15)); } // 突棒
      else for (let k = 0; k < 4; k++) for (const s of [-1, 1]) g.add(box(0.14, 0.03, 0.03, iron, x + s * 0.07, y0 + 3.1 + k * 0.12, 0.15)); }); // 袖搦
  }
  function yaridate(g, pg) { // 鑓建・長柄建：槍と長柄を立て並べる台
    const y0 = pg(0, 0), wood = HASHIRA(), steel = lambert(0x9aa0a6);
    for (const x of [-1.6, 1.6]) g.add(box(0.14, 1.9, 0.14, wood, x, y0 + 0.95, 0.25)); g.add(box(3.4, 0.1, 0.12, wood, 0, y0 + 1.7, 0.25)); g.add(box(3.4, 0.1, 0.3, wood, 0, y0 + 0.08, 0.15));
    for (let k = 0; k < 8; k++) { const x = -1.4 + k * 0.4; g.add(box(0.04, 4.2, 0.04, k % 2 ? lambert(0x2b2622) : POLE(), x, y0 + 2.1, 0.15)); g.add(box(0.03, 0.35, 0.015, steel, x, y0 + 4.37, 0.15)); }
  }
  // 矢場（江戸口御門の外の湖の側。公式サイトの施設の地図）：番士が弓の稽古をした所。奥（正面 -z）に土を盛った安土と小さな屋根、的を2つ、手前に射る所の床几と矢立て。
  // 広さ・安土と屋根の形・的の大きさは創作（ふつうの弓の稽古場の形から）
  const YABA = { aw: 7.0, ad: 2.4 }; // 安土の幅・奥行
  function yaba(g, pg, p) {
    const { w, d } = p, y0 = Math.max(pg(0, -d / 2 + 1), pg(0, 0), pg(0, d / 2 - 1)), za = -d / 2 + 0.3, earth = lambert(0x7a644c), wood = HASHIRA();
    const lo = Math.min(pg(-w / 2, -d / 2), pg(w / 2, -d / 2)) - 0.3;
    g.add(box(YABA.aw, 1.9 - lo + y0, 1.2, earth, 0, (y0 + 1.9 + lo) / 2, za + 0.6));                               // 安土の背（土を盛る）
    const sl = box(YABA.aw, 0.35, 1.7, earth, 0, y0 + 0.95, za + 1.55); sl.rotation.x = 0.95; g.add(sl);             // 安土の斜めの面
    for (const x of [-YABA.aw / 2 - 0.1, YABA.aw / 2 + 0.1]) for (const z of [za + 0.1, za + YABA.ad]) g.add(box(0.14, 2.8, 0.14, wood, x, y0 + 1.4, z)); // 屋根の柱
    const r = gableRoof(YABA.aw + 0.6, za - 0.2, za + YABA.ad + 0.3, y0 + 2.8, y0 + 3.3, ROOF(), { front: 0.3, back: 0.2, side: 0.15 }); r.position.x = -(YABA.aw + 0.6) / 2; g.add(r);
    const tex = texMat("mato:hakone", 64, 64, (c, W, H) => { const R = W / 2; for (const [k, col] of [[1, "#f2eee4"], [0.8, "#1c1916"], [0.62, "#f2eee4"], [0.46, "#1c1916"], [0.3, "#f2eee4"], [0.16, "#1c1916"]]) { c.fillStyle = col; c.beginPath(); c.arc(R, R, R * k, 0, Math.PI * 2); c.fill(); } }, { transparent: true });
    for (const x of [-1.4, 1.4]) { const m = frontPlane(0.55, 0.55, tex, x, y0 + 0.55, za + 2.25); m.rotation.y = 0; g.add(m);
      g.add(box(0.04, 0.6, 0.04, POLE(), x, y0 + 0.3, za + 2.2)); }                                                    // 的と、的を立てる串
    const zs = d / 2 - 2.0; g.add(box(1.6, 0.06, 0.4, lambert(0x5a4836), -1.2, y0 + 0.42, zs + 0.8)); for (const x of [-1.85, -0.55]) g.add(box(0.06, 0.4, 0.3, wood, x, y0 + 0.2, zs + 0.8)); // 床几
    g.add(box(0.9, 0.08, 0.3, wood, 1.4, y0 + 0.9, zs + 1.0)); for (const x of [1.0, 1.8]) g.add(box(0.06, 0.95, 0.06, wood, x, y0 + 0.47, zs + 1.0)); // 矢立て
    for (let k = 0; k < 6; k++) g.add(box(0.015, 0.85, 0.015, lambert(0xb9a77d), 1.1 + k * 0.12, y0 + 1.25, zs + 1.0)); // 立てた矢
    g.add(box(1.2, 0.03, 0.06, lambert(0xe8e2d2), 0, y0 + 0.02, zs));                                                // 射る所のしるし
  }
  function sotsunagi(g, pg) { // 外繋：旅人の馬をつなぐ、太い柱と桁
    const wood = HASHIRA(); for (const x of [-1.8, 1.8]) { const b = pg(x, 0) - 0.2; g.add(box(0.3, 1.75 - b, 0.3, wood, x, (1.75 + b) / 2, 0)); }
    g.add(box(4.2, 0.26, 0.26, wood, 0, pg(0, 0) + 1.45, 0));
  }
  function tomi(g, pg, p) { // 遠見番所：関所で一つだけの二階建て。二階の四方に大きな窓
    const { w, d } = p, y0 = Math.max(...[[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => pg(a, b))), lo = Math.min(...[[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => pg(a, b))) - 0.3;
    const F = y0 + FL.tomi, F2 = F + 2.6, top = F2 + 2.2, sumi = SUMI(), hb = HASHIRA();
    g.add(box(w + 0.3, F - lo, d + 0.3, stoneMat(), 0, (F + lo) / 2, 0)); g.add(box(w, F2 - F, d, sumi, 0, (F2 + F) / 2, 0));
    g.add(box(w + 0.5, 0.14, d + 0.5, hb, 0, F2, 0));                                                     // 二階の床の縁
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.add(box(0.18, top - F2, 0.18, hb, a * (w / 2 - 0.09), (top + F2) / 2, b * (d / 2 - 0.09)));
    for (const s of [-1, 1]) { g.add(box(w, 0.8, 0.08, sumi, 0, F2 + 0.4, s * (d / 2 - 0.04))); g.add(box(0.08, 0.8, d, sumi, s * (w / 2 - 0.04), F2 + 0.4, 0)); // 腰の板
      g.add(box(w, 0.45, 0.08, sumi, 0, top - 0.22, s * (d / 2 - 0.04))); g.add(box(0.08, 0.45, d, sumi, s * (w / 2 - 0.04), top - 0.22, 0)); }   // 窓の上の小壁
    g.add(box(w - 0.3, 0.05, d - 0.3, lambert(0x1f1b17), 0, F2 + 0.1, 0));
    const r = gableRoof(w + 0.6, -d / 2, d / 2, top, top + 1.1, ROOF(), { front: 0.6, back: 0.6, side: 0.35 }); r.position.x = -(w + 0.6) / 2; g.add(r);
    g.add(box(0.7, 1.9, 0.05, lambert(0x5e4a36), 0, F + 0.95, -d / 2 - 0.03));                        // 一階の戸
  }
  // 高麗門：太い鏡柱2本に冠木と切妻の屋根、後ろ（関所の中）の控柱にも小さな屋根。扉は内へ開けてある。両わきに袖塀（p.wing：門の中心から袖塀の端まで）
  function mon(g, pg, p) {
    const span = p.span || 3.9, hw = span / 2, wood = HASHIRA(), sumi = SUMI(), H = 6.1, kz = 2.2, wing = p.wing || hw + 2;
    for (const s of [-1, 1]) { const x = s * hw, b = pg(x, 0) - 0.15, b2 = pg(x, kz) - 0.15;
      g.add(box(0.5, 4.55 - b, 0.42, wood, x, (4.55 + b) / 2, 0)); g.add(box(0.3, 3.5 - b2, 0.3, wood, x, (3.5 + b2) / 2, kz)); for (const y of [1.2, 3.0]) g.add(box(0.14, 0.18, kz, wood, x, y, kz / 2));
      const r = gableRoof(2.8, -0.75, 0.75, 3.55, 4.0, ROOF(), { front: 0, back: 0, side: 0 }); r.rotation.y = -Math.PI / 2; r.position.set(x, 0, -0.3); g.add(r); // 控柱の小屋根（棟は z。鏡柱の前 0.3m から控柱の後ろまで）
      g.add(box(0.1, 3.7, hw - 0.1, lambert(0x2f2925), x - s * 0.22, 1.9, (hw - 0.1) / 2 + 0.3));      // 開けた扉
      if (wing > hw + 0.6) { const x0 = s * (hw + 0.26), x1 = s * wing, xc = (x0 + x1) / 2, L = Math.abs(x1 - x0), bb = Math.min(pg(x0, 0), pg(x1, 0)) - 0.2; // 袖塀
        g.add(box(L, 2.6 - bb, 0.2, sumi, xc, (2.6 + bb) / 2, 0)); g.add(box(L + 0.1, 0.1, 0.6, lambert(0x5a4a3a), xc, 2.66, 0)); } }
    g.add(box(span + 1.6, 0.5, 0.5, wood, 0, 4.45, 0));                                                  // 冠木
    const r = gableRoof(span + 2.8, -1.05, 1.05, 5.05, H - 0.1, ROOF(), { front: 0.4, back: 0.4, side: 0 }); r.position.x = -(span + 2.8) / 2; g.add(r);
    g.add(box(span + 2.7, 0.28, 0.3, wood, 0, H - 0.05, 0));
  }
  const BUILD = { mon, obansho, kyusoku, ashigaru, umaya, toya, setchin, seisatsu, mitsudogu, yaridate, sotsunagi, tomi, yaba,
    ido: (g) => g.add(FA.kinds.ido()) };

  // ---------- 柵（黒い木の柵：丸太の杭を並べ、横木を2本。高さ 2.3m。形は創作） ----------
  function saku(M, ground, line) {
    for (let i = 0; i < line.length - 1; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 0.42)), ry = Math.atan2(-(bz - az), bx - ax);
      let prev = null;
      for (let k = 0; k <= n; k++) { if (i > 0 && k === 0) continue; const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, b = ground(x, z);
        M.box("kui", 0.16, 2.6, 0.16, x, b + 1.0, z); M.box("kui", 0.11, 0.18, 0.11, x, b + 2.37, z, Math.PI / 4);
        if (prev) { const [px, pz, pb] = prev, l = Math.hypot(x - px, z - pz); for (const y of [0.55, 1.85]) M.box("yoko", l + 0.05, 0.1, 0.1, (x + px) / 2, (b + pb) / 2 + y, (z + pz) / 2, ry, Math.atan2(b - pb, l)); }
        prev = [x, z, b]; } }
  }
  // ---------- 石段（遠見番所へ上る。地面の上に、踏み面の高さを段ごとにそろえた石を置く。段の高さは地形から） ----------
  const STEP = 0.38, RISE = 0.32; // 踏み面の奥行・1段の高さの上限（遠見番所への石段の下は 1m で 0.7m 上がる急な所）
  function stairTreads(ground, a, b, w) { // 下（a）から上（b）へ、段ごとの { x, z, y }（y は踏み面）。上へ行くほど低くならない
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / STEP)), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, out = []; let y = -Infinity;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) * L / n, x = a[0] + ux * t, z = a[1] + uz * t, g = Math.max(ground(x - uz * w / 2, z + ux * w / 2), ground(x, z), ground(x + uz * w / 2, z - ux * w / 2));
      y = Math.max(y, g + 0.05); out.push({ x, z, y, t: t / L }); }
    for (let i = out.length - 2; i >= 0; i--) out[i].y = Math.max(out[i].y, out[i + 1].y - RISE); // 1段の高さを RISE 以下に（急な所の下の段を持ち上げる。石は地面まで積む）
    return { L, ux, uz, out };
  }
  function stairs(M, ground, st) {
    const { ux, uz, out, L } = stairTreads(ground, st.a, st.b, st.w), ry = Math.atan2(-uz, ux), tl = L / out.length;
    for (const s of out) { const lo = Math.min(ground(s.x - uz * st.w / 2, s.z + ux * st.w / 2), ground(s.x + uz * st.w / 2, s.z - ux * st.w / 2), ground(s.x, s.z)) - 0.3; M.box("ishi", tl + 0.04, s.y - lo, st.w, s.x, (s.y + lo) / 2, s.z, ry); }
  }

  // 大番所と上番休息所のつなぎ目：大番所の裏の壁のまん中に口（_door。建物の中の x）をあけ、上番休息所の正面の同じ所にも口をあける。上番休息所の床は大番所の床にそろえる（_fl）
  const cornersTop = (v, ground) => Math.max(...[[-v.w / 2, -v.d / 2], [v.w / 2, -v.d / 2], [v.w / 2, v.d / 2], [-v.w / 2, v.d / 2], [0, 0]].map(([a, b]) => ground(...toFac(v, a, b))));
  function link(p, ground) { const ob = (p.parts || []).find((v) => v.k === "obansho"), ky = (p.parts || []).find((v) => v.k === "kyusoku"); if (!ob || !ky) return null;
    const [X, Z] = toFac(ob, 0, ob.d / 2), dX = X - ky.x, dZ = Z - ky.z, c = Math.cos(ky.rot), s = Math.sin(ky.rot); ob._door = 0; ky._door = Math.max(-ky.w / 2 + 1.5, Math.min(ky.w / 2 - 1.5, dX * c - dZ * s));
    if (ground) ky._fl = Math.max(0.3, cornersTop(ob, ground) + FL.obansho - cornersTop(ky, ground)); return { ob, ky }; }
  function sekisho(p, ground = () => 0) {
    const g = new THREE.Group(); link(p, ground);
    for (const v of p.parts || []) {
      const P = new THREE.Group(), y0 = ground(v.x, v.z), c = Math.cos(v.rot), s = Math.sin(v.rot), pg = (a, b) => ground(v.x + a * c + b * s, v.z - a * s + b * c) - y0;
      (BUILD[v.k] || (() => {}))(P, pg, v); P.position.set(v.x, y0, v.z); P.rotation.y = v.rot; g.add(P);
    }
    const M = merger(); for (const l of p.saku || []) saku(M, ground, l); for (const st of p.stairs || []) stairs(M, ground, st);
    M.build(g, { kui: lambert(0x1c1916), yoko: lambert(0x1c1916), ishi: stoneMat() });
    return g;
  }
  FA.kinds.sekisho = sekisho;

  // ---------- 歩けない所（walk.js）：建物の壁・柵・御門の柱。斜めの物は 0.5m 角を並べる ----------
  const DOT = 0.25;
  const lineDots = (out, a, b, r = DOT) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 0.4)); for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; out.push([x - r, x + r, z - r, z + r]); } };
  FA.blockOf.sekisho = (p) => {
    const out = []; link(p);
    for (const v of p.parts || []) { const T = (a, b) => toFac(v, a, b), wall = (a0, b0, a1, b1) => lineDots(out, T(a0, b0), T(a1, b1)), w = v.w || 0, d = v.d || 0, box4 = () => { wall(-w / 2, -d / 2, w / 2, -d / 2); wall(w / 2, -d / 2, w / 2, d / 2); wall(w / 2, d / 2, -w / 2, d / 2); wall(-w / 2, d / 2, -w / 2, -d / 2); };
      // z の所の x の向きの壁。gaps（x）の所に口（幅 2m。大番所の裏・上番休息所の正面は DOOR、部屋の仕切りは KY_GAP）をあける
      const gapX = (z, ...gaps) => { const G = gaps.filter((x) => x != null).sort((a, b) => a - b), hw = (G.length > 1 ? KY_GAP : DOOR) / 2; let x0 = -w / 2; for (const c of G) { if (c - hw > x0) wall(x0, z, c - hw, z); x0 = c + hw; } wall(x0, z, w / 2, z); };
      if (v.k === "mon") { const hw = (v.span || 3.9) / 2, wing = v.wing || hw + 2; for (const s of [-1, 1]) { lineDots(out, T(s * hw, 0), T(s * hw, 0), 0.32); lineDots(out, T(s * hw, 2.2), T(s * hw, 2.2)); wall(s * (hw + 0.3), 0, s * wing, 0); } }
      else if (v.k === "obansho") { wall(w / 2, -d / 2, w / 2, d / 2); wall(-w / 2, -d / 2, -w / 2, d / 2); gapX(-d / 2 + 6.4, v._door); if (v._door != null) gapX(d / 2, v._door); } // 正面の柱は当たりにしない（歩けない所の地図は 1m に 1〜2画素で、細い柱が壁になり、柱の間を通れなかった）
      else if (v.k === "ashigaru") { wall(w / 2, -d / 2, w / 2, d / 2); wall(-w / 2, -d / 2, -w / 2, d / 2); wall(-w / 2, d / 2 - 1.6, w / 2, d / 2 - 1.6); const x0 = w / 2 - GOKU, z0 = -d / 2 + 2.2, xb = -w / 2 + AGARI; wall(x0, z0, w / 2, z0); wall(x0, z0, x0, d / 2); wall(-w / 2, z0, xb, z0); wall(xb, z0, xb, d / 2 - 1.6); }
      else if (v.k === "yaba") { const za = -d / 2 + 0.3, zb = za + YABA.ad; wall(-YABA.aw / 2, zb, YABA.aw / 2, zb); wall(-YABA.aw / 2, za, -YABA.aw / 2, zb); wall(YABA.aw / 2, za, YABA.aw / 2, zb); }
      else if (v.k === "toya") { const hw = 1.5, hd = 1.2, bz = d / 2 - hd; wall(-hw, bz - hd, hw, bz - hd); wall(hw, bz - hd, hw, bz + hd); wall(hw, bz + hd, -hw, bz + hd); wall(-hw, bz + hd, -hw, bz - hd); }
      else if (v.k === "kyusoku") { wall(w / 2, -d / 2, w / 2, d / 2); wall(w / 2, d / 2, -w / 2, d / 2); wall(-w / 2, d / 2, -w / 2, -d / 2); gapX(-d / 2, v._door);
        const zr = -d / 2 + KY_RO, z1 = d / 2 - 0.14, rc = kyRooms(w); gapX(zr, ...rc.map((x) => (Math.abs(x) < 1 && v._door != null ? v._door : x))); for (const x of KY_X) { const zc = (zr + z1) / 2 + 0.6; wall(x, zr, x, zc - KY_GAP / 2); wall(x, zc + KY_GAP / 2, x, z1); } }
      else if (["umaya", "setchin", "tomi"].includes(v.k)) box4();
      else if (v.k === "seisatsu") { wall(-1.55, -0.6, 1.55, -0.6); wall(1.55, -0.6, 1.55, 0.6); wall(1.55, 0.6, -1.55, 0.6); wall(-1.55, 0.6, -1.55, -0.6); }
      else if (v.k === "mitsudogu") wall(-1.1, 0.2, 1.1, 0.2); else if (v.k === "yaridate") wall(-1.7, 0.2, 1.7, 0.2); else if (v.k === "sotsunagi") wall(-1.9, 0, 1.9, 0); else if (v.k === "ido") wall(-0.5, 0, 0.5, 0);
    }
    for (const l of p.saku || []) for (let i = 0; i < l.length - 1; i++) lineDots(out, l[i], l[i + 1], 0.2);
    return out;
  };
  // ---------- 用語の札（[用語, 高さ, 半径, 奥へのずれ z, 名前, 横へのずれ x]） ----------
  const TERM = { mon: ["高麗門", 6.5, 3], obansho: ["大番所", 6.5, 6], kyusoku: ["大番所", 6.5, 5], ashigaru: ["足軽番所", 5.5, 6], umaya: ["厩", 4, 4], toya: ["外屋番所", 4, 2.2], setchin: ["雪隠", 2.8, 1.3], seisatsu: ["高札場", 5.5, 1.6], mitsudogu: ["三つ道具", 3.8, 1.2], yaridate: ["三つ道具", 4.5, 1.8], sotsunagi: ["外繋", 2, 2], ido: ["井戸", 2.4, 0.8], tomi: ["遠見番所", 8, 2.5], yaba: ["矢場", 3.5, 4] };
  FA.gloss.sekisho = (p) => { const g = [["関所", 9, 6, 0, p.name, 0]];
    for (const v of p.parts || []) { const t = TERM[v.k]; if (t) g.push([t[0], t[1], t[2], v.z, v.name, v.x]); }
    for (const v of p.parts || []) if (v.k === "ashigaru") { const [x, z] = toFac(v, -v.w / 2 + AGARI / 2, 0.4); g.push(["揚屋", 2.6, 1.8, z, "揚屋", x]); }
    for (const h of p.hiroba || []) g.push(["千人溜", 2.5, 6, h.p[1], h.name, h.p[0]]);
    return g; };

  // 夜の行灯（6.5-27。2026-12-24）：大番所の座敷に2つ、足軽番所の板の間に1つ。床の上の [x, y, z]（場面の座標）を返す。lights.js が灯りと本体を置く。数・置き所は創作
  FA.akariSekisho = (f) => {
    const p = f.properties, [cx, cz] = E.toLocal(...f.geometry.coordinates), rot = -(p.bearing || 0) * Math.PI / 180, cs = Math.cos(rot), sn = Math.sin(rot), at = (lx, lz) => [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs], y00 = E.elevLocal(cx, cz), out = [];
    const gr = (lx, lz) => E.elevLocal(...at(lx, lz)) - y00;
    for (const v of p.parts || []) for (const [a, b] of { obansho: [[-4, 3.1], [4, 3.1]], ashigaru: [[-0.25, 4.3]] }[v.k] || []) { const [x, z] = at(...toFac(v, a, -v.d / 2 + b)); out.push([x, cornersTop(v, gr) + FL[v.k] + y00, z]); }
    return out;
  };

  // ---------- 歩く床（walk.js の E.stairDecks。石段の足場と同じ形）：大番所の縁と座敷・足軽番所の板の間・遠見番所への石段 ----------
  function sekishoDecks() {
    for (const f of window.EDO_DATA?.facilities?.features || []) { const p = f.properties; if (p.kind !== "sekisho") continue;
      const [cx, cz] = E.toLocal(...f.geometry.coordinates), rot = -(p.bearing || 0) * Math.PI / 180, cs = Math.cos(rot), sn = Math.sin(rot), at = (lx, lz) => [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs], y00 = E.elevLocal(cx, cz);
      const gr = (lx, lz) => E.elevLocal(...at(lx, lz)) - y00;
      const deck = (A, B, w, y) => { const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; E.stairDecks.push({ A, ux: (B[0] - A[0]) / L, uz: (B[1] - A[1]) / L, L, w, T: 0, yAt: typeof y === "function" ? y : () => y }); };
      const L = link(p, gr), topOf = (v) => cornersTop(v, gr) + FL[v.k] + y00; // 床の上面（大番所と同じ式。上番休息所は大番所の床にそろえる）
      for (const v of p.parts || []) { if (!["obansho", "ashigaru", "kyusoku"].includes(v.k)) continue;
        const c = Math.cos(v.rot), s = Math.sin(v.rot), F = (a, b) => [v.x + a * c + b * s, v.z - a * s + b * c], w = v.w, d = v.d;
        if (v.k === "kyusoku") { if (!L) continue; const zc = -0.15; deck(at(...F(-w / 2 + 0.2, zc)), at(...F(w / 2 - 0.2, zc)), d - 0.1, topOf(L.ob)); continue; } // 上番休息所：正面の壁の 0.1m 外（大番所の床と重ねる）から裏の壁の内まで
        const top = topOf(v), door = v.k === "obansho" && v._door != null;
        const z0 = v.k === "obansho" ? -d / 2 : -d / 2 + 2.2, z1 = v.k === "obansho" ? (door ? d / 2 + 0.12 : -d / 2 + 6.3) : d / 2 - 1.7, zc = (z0 + z1) / 2, x1 = v.k === "ashigaru" ? w / 2 - 4.3 : w / 2 - 0.2;
        deck(at(...F(-w / 2 + 0.2, zc)), at(...F(x1, zc)), z1 - z0, top);
        const ob = v.k === "obansho", zs = ob ? -d / 2 - 0.45 : -d / 2 + 1.9, hw = ob ? 0.55 : 0.5; // 沓脱石・踏み石（石のある所だけ。高さは床と地面の中ほど）
        for (const x of ob ? KUTSU(w) : KUTSU_A(w)) { const gy = gr(...F(x, zs)) + y00 + (ob ? 0 : 0.12); deck(at(...F(x - hw, zs)), at(...F(x + hw, zs)), ob ? 0.6 : 0.5, (top + gy) / 2); } }
      for (const st of p.stairs || []) { const tr = stairTreads(gr, st.a, st.b, st.w), A = at(...st.a), B = at(...st.b), n = tr.out.length;
        deck(A, B, st.w, (t) => tr.out[Math.max(0, Math.min(n - 1, Math.floor(t * n)))].y + y00); }
    }
  }
  const orig = E.buildStairDecks; E.buildStairDecks = () => { orig(); sekishoDecks(); }; sekishoDecks();
})();
