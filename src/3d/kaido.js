// 道中の物（4.5）。宿場・道中の場面（data/scenes/、tools/build_scene.mjs）だけで使う。江戸の町では何もしない。
// ・地面の塗り分け：明治初期の土地利用（landuse の層）から、田・畑・林・村・河原などを塗り、田畑には区画（畦・畝）を描く。季節で塗り直す
// ・松並木（kaido の層の matsu）：街道の両側の大きな黒松。少し傾ける
// ・一里塚（ichirizuka）：道の両側に1対の塚（片側だけの所もある）。上に榎（えのき）・松・桜・栴檀・槻など（route.json の tree）
// ・農家（noka）：茅葺・寄棟の母屋。まわりに屋敷林
// ・林の木：土地利用が森林・竹林の所に、木をまとめて描く（InstancedMesh）
// 歩くときの当たり（農家・幹・塚）は blockRects・blockCircles で walk.js に渡し、用語の説明は glossaryItems で glossary.js に渡す。
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const LUD = D.landuse, active = !!(D.scene && LUD);
  let seed = 4242; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const merge = (l) => THREE.BufferGeometryUtils.mergeBufferGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)), false);
  const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
  // 葉の材質：名前「葉」は Godot の写実で葉の描き方を当てる印（6.5-03。tools/godot/export_page.js が材質の名前を書き出す）。竹は幹ごと1つの形なので「葉:竹」
  const leafM = (name = "葉") => Object.assign(lam(0xffffff), { name });

  // ---------- 土地利用の升目 ----------
  const lu = active ? Uint8Array.from(LUD.values, (ch) => ch.charCodeAt(0) - 48) : null;
  const luAt = (x, z) => { if (!lu) return 0; const i = Math.floor((x - LUD.minX) / LUD.step_m), j = Math.floor((z - LUD.minZ) / LUD.step_m); return i >= 0 && j >= 0 && i < LUD.cols && j < LUD.rows ? lu[j * LUD.cols + i] : 0; };
  // 区分ごとの地面の色（季節で変わるもの）。1 水田・2 畑・3 果樹園・4 森林・5 草地・6 村落・7 土手・8 砂地・9 湿地・10 水面・11 竹・12 塩田
  const SEASONAL = {
    1: { haru: "#8d7c55", natsu: "#6f9a4a", aki: "#c9a94c", hina: "#9a8a62", shogatsu: "#a08c64", fuyu: "#a08c64" }, // 田：春は田起こしの土、夏は青田、秋は実り、冬は刈り跡
    2: { haru: "#9aa65c", natsu: "#7c9a4c", aki: "#a8925e", hina: "#93a05a", shogatsu: "#8f8a5a", fuyu: "#8f8a5a" }, // 畑：麦の緑など
    5: { haru: "#a6b26c", natsu: "#82a054", aki: "#b8a468", hina: "#a8ac70", shogatsu: "#a8986e", fuyu: "#a8986e" }, // 草地
  };
  SEASONAL[7] = SEASONAL[5];
  const FIXED = { 0: "#cbbf98", 3: "#8a9a58", 4: "#56603e", 6: "#a4a670", 8: "#d9cba0", 9: "#7f8a5a", 10: "#5d5644", 11: "#6a8446", 12: "#d8d4c4" };
  const colorOf = (c, sn) => SEASONAL[c]?.[sn] || FIXED[c] || FIXED[0];
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  // 升目1つを1画素にした画像（季節ごと）。拡大して描くと境目がぼける
  function luImage(sn) {
    const cv = document.createElement("canvas"); cv.width = LUD.cols; cv.height = LUD.rows;
    const g = cv.getContext("2d"), img = g.createImageData(LUD.cols, LUD.rows);
    for (let k = 0; k < lu.length; k++) { const [r, gg, b] = hex(colorOf(lu[k], sn)); img.data.set([r, gg, b, 255], k * 4); }
    g.putImageData(img, 0, 0); return cv;
  }

  // ---------- 道（中心線）までの距離 ----------
  const ROAD = active ? D.roads.features.map((f) => f.geometry.coordinates.map((c) => E.toLocal(...c))) : [];
  const RG = new Map(), rk = (x, z) => Math.floor(x / 50) * 100003 + Math.floor(z / 50);
  // 区間を、その両端と中点が入る 50m 升目に登録する（区間は 20m ほどなので、これで漏れない）
  for (const line of ROAD) for (let i = 0; i < line.length - 1; i++) { const a = line[i], b = line[i + 1], seg = [a, b];
    for (const k of new Set([a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]].map((p) => rk(...p)))) (RG.get(k) || RG.set(k, []).get(k)).push(seg); }
  const roadDist = (x, z) => { let best = 999; const i0 = Math.floor(x / 50), j0 = Math.floor(z / 50);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const [a, b] of RG.get(i * 100003 + j) || []) {
      const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z)); }
    return best; };
  // 狭い街道（幅 4.5m までの石畳の山道。箱根・西坂）のすぐ脇の家か：正面の両端とまん中が、道のまん中から 2.7m より近い（2026-12-29）。
  // 店先の縁台・葭簀・立て看板が、行列の左右の列（まん中から 0.9m）の通り道に入るので、壁ぎわへ寄せる（machiya.js の s.semai）
  const SEMAI = active ? D.roads.features.filter((f) => ["major", "main"].includes(f.properties.grade) && f.properties.width_m <= 4.5).map((f) => f.geometry.coordinates.map((c) => E.toLocal(...c))) : [];
  const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); };
  const semai = (a, b) => SEMAI.some((l) => l.some((p, i) => i && [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b].some((q) => segD(q[0], q[1], l[i - 1], p) < 2.7)));
  // 田畑の区画の向き：道の全体の向きに合わせる
  const roadAng = ROAD.length ? Math.atan2(ROAD[0].at(-1)[1] - ROAD[0][0][1], ROAD[0].at(-1)[0] - ROAD[0][0][0]) : 0;

  // ---------- 地面の塗り分け（ground.js の地面の画像に描き足す） ----------
  function paintGround(ctx, ppm, sn) {
    if (!active) return;
    const B = E.bounds, X = (x) => (x - B.minX) * ppm, Y = (z) => (z - B.minZ) * ppm, S = LUD.step_m;
    ctx.save(); ctx.imageSmoothingEnabled = true;
    const lui = luImage(sn); // 端の升を 2 升ぶん外へ延ばしてから、正しい所に描く（升目の半端とぼけの分、地図の端に下地の白い筋が残っていた。2026-12-29）
    ctx.drawImage(lui, X(LUD.minX - 2 * S), Y(LUD.minZ - 2 * S), (LUD.cols + 4) * S * ppm, (LUD.rows + 4) * S * ppm);
    ctx.drawImage(lui, X(LUD.minX), Y(LUD.minZ), LUD.cols * S * ppm, LUD.rows * S * ppm);
    // 区画：道の向きにそろえた格子。田は 12×24m の区画を少しずつ違う色で塗り、畦（あぜ）を細く描く。畑は 6×28m の細長い区画に畝のすじ
    let sd = 77; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const cs = Math.cos(roadAng), sn2 = Math.sin(roadAng), cx = (B.minX + B.maxX) / 2, cz = (B.minZ + B.maxZ) / 2, R = Math.hypot(B.maxX - B.minX, B.maxZ - B.minZ) / 2;
    const plot = (cls, PW, PD, draw) => {
      for (let v = -R; v < R; v += PD) for (let u = -R + (Math.floor(v / PD) % 2) * PW * 0.5; u < R; u += PW) {
        const pu = u + PW / 2, pv = v + PD / 2, x = cx + pu * cs - pv * sn2, z = cz + pu * sn2 + pv * cs;
        if (luAt(x, z) !== cls || roadDist(x, z) < 4) continue;
        ctx.save(); ctx.translate(X(x), Y(z)); ctx.rotate(roadAng); draw(PW * ppm, PD * ppm); ctx.restore();
      }
    };
    const shade = (h, k) => { const [a, b, c] = hex(h).map((v) => Math.max(0, Math.min(255, Math.round(v * k)))); return `rgb(${a},${b},${c})`; };
    plot(1, 24, 12, (w, h) => { ctx.fillStyle = shade(colorOf(1, sn), 0.9 + r() * 0.2); ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = shade(colorOf(5, sn), 0.95); ctx.lineWidth = 0.5 * ppm; ctx.strokeRect(-w / 2, -h / 2, w, h); });
    plot(2, 28, 6, (w, h) => { ctx.fillStyle = shade(colorOf(2, sn), 0.88 + r() * 0.24); ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = shade(colorOf(2, sn), 0.78); ctx.lineWidth = 0.25 * ppm; for (let k = 1; k < 6; k++) { const y = -h / 2 + (h * k) / 6; ctx.beginPath(); ctx.moveTo(-w / 2, y); ctx.lineTo(w / 2, y); ctx.stroke(); } });
    // 沢・小川（streams の層）：岸の外の草の帯（幅＋1.8m）を描く。水路（岸・川床・水面）は sawa.js（4.4-09。前はここで地面に流れの色を描くだけだった）
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const [col, extra] of [["#a9a37c", 1.8]]) for (const f of D.streams?.features || []) { ctx.strokeStyle = col; ctx.lineWidth = (f.properties.width_m + extra) * ppm;
      ctx.beginPath(); f.geometry.coordinates.forEach((c, i) => { const [x, z] = E.toLocal(...c); i ? ctx.lineTo(X(x), Y(z)) : ctx.moveTo(X(x), Y(z)); }); ctx.stroke(); }
    // 農家の庭：家のまわりの踏み固めた土
    ctx.fillStyle = "#c9b78e";
    for (const f of D.kaido.features) { if (f.properties.kind !== "noka") continue; const [x, z] = E.toLocal(...f.geometry.coordinates), p = f.properties;
      ctx.save(); ctx.translate(X(x), Y(z)); ctx.rotate(-p.rot); ctx.beginPath(); ctx.ellipse(0, 0, (p.d / 2 + 6) * ppm, (p.w / 2 + 5) * ppm, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    ctx.restore();
  }
  // 右上の地図の、池・沼・城の堀（minimap.js が、敷地を塗ったあと・道の前に呼ぶ。前は社や城の敷地の色の下に隠れるか、底の土の色で茶色に見えた。2026-12-30）
  function paintMizu(g, ppm) {
    if (!active) return;
    const B = E.bounds, hori = (D.castle?.features || []).filter((f) => f.properties.kind === "moat" && f.geometry.type === "Polygon");
    g.fillStyle = "#5f86a6"; for (const f of [...(D.ponds?.features || []), ...hori]) { g.beginPath(); for (const ring of f.geometry.coordinates) ring.forEach((c, i) => { const [x, z] = E.toLocal(...c); i ? g.lineTo((x - B.minX) * ppm, (z - B.minZ) * ppm) : g.moveTo((x - B.minX) * ppm, (z - B.minZ) * ppm); }); g.fill("evenodd"); }
    // 葦の所は草の色を重ねる
    g.fillStyle = "#8f9f78"; for (const Y of D.yoshi || []) for (let j = 0, s = Y.step_m; j < Y.rows; j++) for (let i = 0; i < Y.cols; i++) if (Y.values.charCodeAt(j * Y.cols + i) === 49) g.fillRect((Y.minX + i * s - B.minX) * ppm, (Y.minZ + j * s - B.minZ) * ppm, s * ppm + 0.6, s * ppm + 0.6);
  }
  // 右上の地図の下地（minimap.js）：土地利用を淡く
  function paintMap(g, ppm) {
    if (!active) return;
    const B = E.bounds; g.save(); g.globalAlpha = 0.55; g.imageSmoothingEnabled = true;
    g.drawImage(luImage("natsu"), (LUD.minX - B.minX) * ppm, (LUD.minZ - B.minZ) * ppm, LUD.cols * LUD.step_m * ppm, LUD.rows * LUD.step_m * ppm); g.restore();
    g.strokeStyle = "#5f86a6"; g.lineCap = "round"; for (const f of D.streams?.features || []) { g.lineWidth = Math.max(1.5, f.properties.width_m * ppm);
      g.beginPath(); f.geometry.coordinates.forEach((c, i) => { const [x, z] = E.toLocal(...c); i ? g.lineTo((x - B.minX) * ppm, (z - B.minZ) * ppm) : g.moveTo((x - B.minX) * ppm, (z - B.minZ) * ppm); }); g.stroke(); }
  }

  // ---------- 形 ----------
  // 松：まっすぐでない太い幹と、枝先の平たい葉の塊を段違いに。高さ約10m（s で大きさを変える）
  const pineTrunk = merge([new THREE.CylinderGeometry(0.2, 0.32, 6, 6).translate(0, 3, 0), new THREE.CylinderGeometry(0.13, 0.2, 4, 5).rotateZ(0.25).translate(-0.5, 7.8, 0),
    new THREE.CylinderGeometry(0.07, 0.1, 2.6, 4).rotateZ(-1.0).translate(0.9, 7.0, 0.2), new THREE.CylinderGeometry(0.07, 0.1, 2.4, 4).rotateZ(1.1).rotateY(1.8).translate(-0.3, 8.6, -0.8)]);
  const pineCrown = merge([[2.0, 0.55, 1.9, -1.0, 9.6, 0], [1.6, 0.5, 1.5, 1.9, 7.6, 0.4], [1.5, 0.45, 1.4, -0.8, 8.6, -1.6], [1.3, 0.45, 1.2, -0.2, 10.4, 0.6], [1.1, 0.4, 1.0, 0.6, 9.0, 1.4]]
    .map(([rx, ry, rz, x, y, z]) => new THREE.SphereGeometry(1, 8, 4).scale(rx, ry, rz).translate(x, y, z)));
  // 広葉樹（林・屋敷林・一里塚の榎）：幹と、低い多面体の葉の塊2つ
  const leafTrunk = new THREE.CylinderGeometry(0.15, 0.25, 4, 5, 1, true).translate(0, 2, 0); // 上下のふたは見えないので作らない
  const leafCrown = merge([new THREE.IcosahedronGeometry(1, 0).scale(1, 0.85, 1).translate(0, 4.6, 0), new THREE.IcosahedronGeometry(0.75, 0).translate(0.6, 4.0, 0.3)]);
  const coneCrown = merge([new THREE.ConeGeometry(1.5, 3.2, 6).translate(0, 4.6, 0), new THREE.ConeGeometry(1.9, 2.6, 6).translate(0, 3.4, 0)]); // 林の中の針葉樹（遠目の形）
  const bamboo = merge([0, 1, 2, 3, 4].map((k) => new THREE.CylinderGeometry(0.05, 0.06, 7 + k * 0.6, 4).rotateZ((k - 2) * 0.05).translate(Math.cos(k * 1.3) * 0.5, 3.6, Math.sin(k * 1.3) * 0.5))
    .concat([new THREE.IcosahedronGeometry(1.1, 0).scale(1.2, 1.6, 1.2).translate(0, 7.0, 0)]));
  // 道ばたの笹やぶ（箱根竹。西坂。7.2-06。2026-12-29）：先のとがった葉の束が、根元から上へ・外へ開いて立つ株。高さ約 2m（s＝1）。
  // 細い葉を1枚ずつ描くと輪郭線で黒い棒に、丸い塊で描くと小さな木や岩に見えたので、幅のある葉の束（上寄りがふくらんだ、細長い八面体）を並べる
  const sasaTaba = (n, w) => merge(Array.from({ length: n }, (_, k) => { const u = k / n, len = 2.05 - 0.75 * u - (k % 3) * 0.12, g = new THREE.OctahedronGeometry(1, 0).scale(w * (1.05 - 0.25 * u), len / 2, w * 0.8), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i)) < 0.01) p.setY(i, len * 0.12);
    const d = 0.04 + 0.3 * Math.sqrt(u), ang = k * 2.4; return g.translate(0, len / 2, 0).rotateZ(-(0.06 + 0.5 * u)).translate(d, 0, 0).rotateY(ang); }));
  const sasaGeo = sasaTaba(15, 0.17);
  const LOD_SASA = [sasaTaba(6, 0.3), new THREE.OctahedronGeometry(0.72, 0).scale(1, 1.35, 1).translate(0, 0.95, 0)];
  // 遠くの林の木の簡単な形（2026-11-20。WBS 4.4-07-01-05。森林の多い場面の重さを下げる）。[中くらい（200m 先から）, 粗い（550m 先から）]。null はその距離では描かない
  // 広葉樹の葉：多面体2つ（40面）→ 1つ（20面）→ 八面体（8面）。幹：5角（10面）→ 3角（6面）→ 描かない。針葉樹：円錐2つ（24面）→ 1つ（5面）→ 4角（4面）
  const LOD_LEAF = [merge([new THREE.IcosahedronGeometry(1.15, 0).scale(1.05, 0.95, 1.05).translate(0.25, 4.35, 0.12)]), new THREE.OctahedronGeometry(1.3, 0).scale(1.1, 0.85, 1.1).translate(0.25, 4.35, 0.12)];
  const LOD_TRUNK = [new THREE.CylinderGeometry(0.15, 0.25, 4, 3, 1, true).translate(0, 2, 0), null];
  const LOD_CONE = [new THREE.ConeGeometry(1.9, 4.1, 5, 1, true).translate(0, 4.15, 0), new THREE.ConeGeometry(1.9, 4.1, 4, 1, true).translate(0, 4.15, 0)];
  const LOD_CTRUNK = [new THREE.CylinderGeometry(0.15, 0.2, 2.6, 3, 1, true).translate(0, 1.3, 0), null];
  const LOD_TAKE = [merge([new THREE.IcosahedronGeometry(1.1, 0).scale(1.2, 1.6, 1.2).translate(0, 7.0, 0), new THREE.CylinderGeometry(0.06, 0.08, 7, 3, 1, true).translate(0, 3.5, 0)]), new THREE.OctahedronGeometry(1.4, 0).scale(1.0, 1.5, 1.0).translate(0, 6.6, 0)];
  // 一里塚の塚：まるく盛り上げた土の形（回転体）。地面に0.5m 埋め、地面から約2.5m の高さ
  const mound = new THREE.LatheGeometry([[0, 3.0], [1.6, 2.85], [2.7, 2.4], [3.6, 1.6], [4.3, 0.6], [4.7, -0.5]].reverse().map(([r, y]) => new THREE.Vector2(r, y)), 18);

  // 季節の葉の色：松はいつも緑、林の広葉樹（高麗山の照葉樹）もほぼ緑、榎・屋敷林は落葉
  const LEAF = {
    matsu: { haru: 0x3f5f38, natsu: 0x3a5a34, aki: 0x3f5f38, hina: 0x3f5f38, shogatsu: 0x435f3c, fuyu: 0x4a6448 },
    ever: { haru: 0x4a6a3a, natsu: 0x3f6034, aki: 0x4a6638, hina: 0x48663a, shogatsu: 0x46603c, fuyu: 0x4a6040 },
    enoki: { haru: 0x9ab860, natsu: 0x5f8a44, aki: 0xb89a48, hina: 0xa8b878, shogatsu: null, fuyu: null },
    ichou: { haru: 0x9cc068, natsu: 0x5f8e42, aki: 0xe2b52e, hina: null, shogatsu: null, fuyu: null }, // 銀杏（名のある木 ki。春は芽吹き、秋は黄葉、冬は葉なし）
    sakura: { haru: 0xf2cfd8, natsu: 0x5a8a46, aki: 0xc07a4a, hina: 0xb89aa0, shogatsu: null, fuyu: null }, // 一里塚の桜（春は花の色、雛のころはつぼみ）
    sendan: { haru: 0xa4b47c, natsu: 0x6a9450, aki: 0xc0a850, hina: null, shogatsu: null, fuyu: null }, // 一里塚の栴檀（せんだん。芽吹きが遅く、春は若葉に薄紫の花が混じる色。秋は黄葉。2026-11-29 大磯）
    keyaki: { haru: 0x98b864, natsu: 0x58863f, aki: 0xb8703a, hina: null, shogatsu: null, fuyu: null }, // 一里塚の槻（つき＝欅。秋は赤茶の黄葉。2026-11-29 押切坂）
    mayumi: { haru: 0xa2bc6e, natsu: 0x628e48, aki: 0xc0564c, hina: null, shogatsu: null, fuyu: null }, // 一里塚のまゆみ（檀。低い落葉樹。秋は赤い紅葉と桃色の実。2026-12-15 箱根の葭原久保）
    momi: { haru: 0x3c5a3a, natsu: 0x385634, aki: 0x3c5a3a, hina: 0x3c5a3a, shogatsu: 0x3e5a3c, fuyu: 0x465e44 }, // 一里塚の樅（もみ。常緑の針葉樹。2026-12-17 箱根の畑宿）
    sasa: { haru: 0x84a846, natsu: 0x6c953a, aki: 0x8a9c48, hina: 0x84a846, shogatsu: 0x959a52, fuyu: 0x959a52 },
    yoshi: { haru: 0x9aa85c, natsu: 0x6f9a4c, aki: 0xb39d5c, hina: 0xbda878, shogatsu: 0xc2aa70, fuyu: 0xc2aa70 }, // 沼の葦（yoshi.js。春は枯れ残りに若い芽、夏は青葦、秋から冬は枯れた色）
    yoshiho: { haru: null, natsu: null, aki: 0x9c8468, hina: 0xcbbc98, shogatsu: 0xcdbd98, fuyu: 0xcdbd98 }, // 葦の穂
    take: { haru: 0x7a9a4a, natsu: 0x6a8e42, aki: 0x7a9448, hina: 0x7a9a4a, shogatsu: 0x76904a, fuyu: 0x76904a },
    cone: { haru: 0x3a5434, natsu: 0x36502f, aki: 0x3a5434, hina: 0x3a5434, shogatsu: 0x3c5438, fuyu: 0x445a40 },
    grass: { haru: 0x8aa458, natsu: 0x6f9447, aki: 0xa89a58, hina: 0x8a9a5a, shogatsu: 0x9a8e60, fuyu: 0x9a8e60 },
  };
  const inst = (geo, mat, list) => { const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); im.count = list.length;
    list.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; im.receiveShadow = true; return im; };
  // 塊に分けた InstancedMesh（CH m 四方ごと。小さくすると描画の回数が増え、大きくすると画面の外を省きにくい。Group に入れて返す）。Three.js r147 の InstancedMesh は、木1本の形の大きさで画面の外かどうかを決めてしまう
  // （林全体が見えていても消えることがある）ので、自分で塊ごとの球を持ち、毎コマ update() で見える・見えないを決める
  const CH = 220, chunks = [];
  const instC = (geo, mat, list, lod) => {
    const by = new Map(); for (const m of list) { const k = Math.floor(m.elements[12] / CH) + "," + Math.floor(m.elements[14] / CH); (by.get(k) || by.set(k, []).get(k)).push(m); }
    const g = new THREE.Group(); g.userData.parts = [];
    for (const l of by.values()) { const im = inst(geo, mat, l); im.frustumCulled = false;
      const c = new THREE.Vector3(); for (const m of l) c.add(new THREE.Vector3(m.elements[12], m.elements[13], m.elements[14])); c.divideScalar(l.length);
      let r = 0; for (const m of l) r = Math.max(r, Math.hypot(m.elements[12] - c.x, m.elements[13] - c.y, m.elements[14] - c.z));
      im.userData.sphere = new THREE.Sphere(c.add(new THREE.Vector3(0, 5, 0)), r + 14); if (lod) im.userData.lod = [geo, ...lod]; chunks.push(im); g.add(im); g.userData.parts.push(im); }
    return g; };
  const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
  // 立てる行列：位置・向き（rot）・傾き（lean を leanDir の向きへ）・大きさ
  const place = (x, y, z, rot, s, lean = 0, leanDir = 0) => new THREE.Matrix4().makeTranslation(x, y, z)
    .multiply(new THREE.Matrix4().makeRotationY(leanDir)).multiply(new THREE.Matrix4().makeRotationAxis(X, lean))
    .multiply(new THREE.Matrix4().makeRotationY(rot - leanDir)).multiply(new THREE.Matrix4().makeScale(s, s, s));

  // 農家：寄棟の茅葺屋根（棟は奥行の向き＝道に沿う。軒の出 0.9m、厚い茅の縁）。全部で1つの形にまとめる
  // Blender の農家（noka.glb。間口 12・奥行 8 で作った茅葺の寄棟。5.1-05）を、目から 90m の中の農家に置く（ki.js の目のまわりの木と同じしかけ。5.1-07）。
  // 部品の x（棟の向き）を家の z（道に沿う向き）に、部品の正面（-z）を道の側に向け、間口・奥行に合わせて伸ばす。
  // その外は、前の形（壁・寄棟の茅の屋根・軒の縁）を部品と同じ向き・大きさの1軒分の形にして並べる（前は家ごとに屋根の高さが奥行で変わったが、遠くなので 8m の奥行の高さにそろえた）。
  // 5.1-05 では全部の農家を Blender の形（990 三角形）にしていて、農家の多い場面で重かった（神奈川宿で 24万三角形）。部品がなければ null（前の形）
  function nokaBlender(list) {
    if (location.hash.includes(",noglb") || !E.Models?.has("noka") || !list.length || !E.Ki) return null;
    const r = new THREE.Matrix4(), mats = list.map((h) => new THREE.Matrix4().makeTranslation(h.x, h.y, h.z).multiply(r.makeRotationY(h.rot + (h.side > 0 ? Math.PI / 2 : -Math.PI / 2))).multiply(new THREE.Matrix4().makeScale(h.w / 12, 1, h.d / 8)));
    // 前の形の1軒分（部品の向き：x が棟、z が奥行。x ±6・z ±4・壁 -0.8〜2.7、軒の出 0.9）
    const pos = [], col = [], C = (h) => new THREE.Color(h), cw = C(0x7a644a), cr = C(0x9a8a62), ce = C(0x6e6046);
    const tri = (c, ...p) => { for (const q of p) { pos.push(...q); col.push(c.r, c.g, c.b); } }, quad = (c, p0, p1, p2, p3) => { tri(c, p0, p1, p2); tri(c, p0, p2, p3); };
    const W = 2.7, ex = 6.9, ez = 4.9, RH = ez * 2 * 0.62, rz = Math.max(0.3, ex - ez * 0.9), T = W - 0.45, wc = [[-6, -4], [6, -4], [6, 4], [-6, 4]], ec = [[-ex, -ez], [ex, -ez], [ex, ez], [-ex, ez]];
    for (let i = 0; i < 4; i++) { const p = wc[i], q = wc[(i + 1) % 4]; quad(cw, [p[0], -0.8, p[1]], [q[0], -0.8, q[1]], [q[0], W, q[1]], [p[0], W, p[1]]); }
    const e = ec.map(([x, z]) => [x, W, z]), r0 = [-rz, W + RH, 0], r1 = [rz, W + RH, 0];
    quad(cr, e[0], e[1], r1, r0); quad(cr, e[2], e[3], r0, r1); tri(cr, e[1], e[2], r1); tri(cr, e[3], e[0], r0);
    const e2 = ec.map(([x, z]) => [x, T, z]), w2 = wc.map(([x, z]) => [x, T, z]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(ce, e2[i], e2[j], e[j], e[i]); quad(ce, e2[j], e2[i], w2[i], w2[j]); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    const far = new E.InstancedChunks(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), mats, { CH: 600 }); far.castShadow = true; far.receiveShadow = true;
    if (!E.Ki.add({ model: "noka", mats })) return null;
    E.Ki.hide([far]);
    return new THREE.Group().add(far);
  }
  // blender：Blender の農家の組（nokaBlender）。あれば、今の図形は斜面で足りない足もとの壁（-0.8m より下）だけ作る
  function buildHomes(list, blender = null) {
    const wall = [], roof = [], edge = [];
    const P = (h, lx, ly, lz) => { const c = Math.cos(h.rot), s = Math.sin(h.rot); return [h.x + lx * c + lz * s, h.y + ly, h.z - lx * s + lz * c]; };
    const tri = (arr, a, b, c) => arr.push(...a, ...b, ...c);
    const quad = (arr, a, b, c, d) => { tri(arr, a, b, c); tri(arr, a, c, d); };
    for (const h of list) {
      const hx = h.d / 2, hz = h.w / 2, WALL = 2.7, base = h.base ?? -0.8; // x＝奥行の半分（道と直角）、z＝間口の半分（道に沿う）。足もとは地面に埋める（斜面では低い所の地面まで）
      const c = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
      if (blender) { if (base < -0.85) for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; quad(wall, P(h, a[0], base, a[1]), P(h, b[0], base, b[1]), P(h, b[0], -0.75, b[1]), P(h, a[0], -0.75, a[1])); } continue; }
      for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; quad(wall, P(h, a[0], base, a[1]), P(h, b[0], base, b[1]), P(h, b[0], WALL, b[1]), P(h, a[0], WALL, a[1])); }
      const ex = hx + 0.9, ez = hz + 0.9, RH = (ex * 2) * 0.62, rz = Math.max(0.3, ez - ex * 0.9); // 屋根の高さ（急勾配）、棟の長さの半分
      const e = [[-ex, WALL, -ez], [ex, WALL, -ez], [ex, WALL, ez], [-ex, WALL, ez]].map(([a, b, cc]) => P(h, a, b, cc));
      const r0 = P(h, 0, WALL + RH, -rz), r1 = P(h, 0, WALL + RH, rz);
      quad(roof, e[0], e[3], r1, r0); quad(roof, e[2], e[1], r0, r1); tri(roof, e[1], e[0], r0); tri(roof, e[3], e[2], r1); // 長い面2つ・妻側の三角2つ
      // 茅の厚い縁（軒先の 0.45m の帯）と軒裏（軒先の下から壁の上へ）
      const T = WALL - 0.45, e2 = [[-ex, -ez], [ex, -ez], [ex, ez], [-ex, ez]].map(([a, b]) => P(h, a, T, b)), wc = c.map(([a, b]) => P(h, a, T, b));
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(edge, e2[i], e2[j], e[j], e[i]); quad(edge, e2[j], e2[i], wc[i], wc[j]); }
    }
    const mesh = (arr, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; };
    const grp = new THREE.Group();
    if (blender) { if (wall.length) grp.add(mesh(wall, lam(0x7a644a, { side: THREE.DoubleSide }))); grp.add(blender); return grp; }
    grp.add(mesh(wall, lam(0x7a644a, { side: THREE.DoubleSide })), mesh(roof, lam(0x9a8a62, { side: THREE.DoubleSide })), mesh(edge, lam(0x6e6046, { side: THREE.DoubleSide })));
    return grp;
  }

  const groups = {}; // 季節で色を変える InstancedMesh：{ kind: [im, ...] }
  const K = {
    active, blockRects: [], blockCircles: [], glossaryItems: [],
    paintGround, paintMap, paintMizu,
    build(scene) {
      if (!active) return null;
      const root = new THREE.Group(), add = (kind, obj) => { for (const im of obj.userData.parts || [obj]) (groups[kind] = groups[kind] || []).push(im); root.add(obj); };
      const item = (term, sub, x, z, r, top) => this.glossaryItems.push({ it: { type: "fac", x, z, r, top, y: E.elevLocal(x, z), info: { term, sub } }, xs: [x - r, x + r], zs: [z - r, z + r] });
      const feats = D.kaido.features.map((f) => ({ ...f.properties, p: E.toLocal(...f.geometry.coordinates) }));
      // 宿場の敷地（blocks の層の四角形）の中かどうか。林の木・屋敷林を敷地の中に生やさないため
      const BQ = (D.blocks?.features || []).map((f) => f.geometry.coordinates[0].slice(0, 4).map((c) => E.toLocal(...c))), BG = new Map();
      for (const q of BQ) { const xs = q.map((v) => v[0]), zs = q.map((v) => v[1]);
        for (let i = Math.floor(Math.min(...xs) / 20); i <= Math.floor(Math.max(...xs) / 20); i++) for (let j = Math.floor(Math.min(...zs) / 20); j <= Math.floor(Math.max(...zs) / 20); j++) { const k = i * 100003 + j; (BG.get(k) || BG.set(k, []).get(k)).push(q); } }
      const pip = (x, z, q) => { let c = false; for (let i = 0, j = 3; i < 4; j = i++) { const a = q[i], b = q[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
      const inBlock = (x, z) => (BG.get(Math.floor(x / 20) * 100003 + Math.floor(z / 20)) || []).some((q) => pip(x, z, q));
      // 寺社の参道（門の前 z=0 から道の端 z=-setback_m まで。幅 ±3m）の上か。林の木を参道に生やさない（箱根湯本の正眼寺で、石段のまん中に林の木が立った。2026-12-17）
      const SANDO = (D.facilities?.features || []).filter((f) => /^(tera|jinja)$/.test(f.properties.kind) && f.properties.setback_m > 0).map((f) => { const [x, z] = E.toLocal(...f.geometry.coordinates), r = -(f.properties.bearing || 0) * Math.PI / 180; return { x, z, cs: Math.cos(r), sn: Math.sin(r), L: f.properties.setback_m + 1 }; });
      const onSando = (x, z) => SANDO.some((q) => { const dx = x - q.x, dz = z - q.z, lx = dx * q.cs - dz * q.sn, lz = dx * q.sn + dz * q.cs; return Math.abs(lx) < 3 && lz < 0.5 && lz > -q.L; });
      const onBridge = (x, z) => (E.bridgeDecks || []).some((d) => { const dx = x - d.A[0], dz = z - d.A[1], t = dx * d.ux + dz * d.uz, s = -dx * d.uz + dz * d.ux; return t > -6 && t < d.L + 6 && Math.abs(s) < d.w / 2 + 6; });
      // 目のまわりの木は Blender の木（ki.js。5.1-05）：組を登録できたら（部品があれば）、今の木の目のまわりを描かないようにする
      const ki = (objs, o) => { if (E.Ki?.add(o)) E.Ki.hide(objs); };
      // 松並木
      const pines = feats.filter((f) => f.kind === "matsu").map((f) => place(f.p[0], E.elevLocal(...f.p) - 0.1, f.p[1], f.rot, f.s, f.lean, f.leanDir));
      { const t = instC(pineTrunk, lam(0x5a4636), pines), c = instC(pineCrown, leafM(), pines); root.add(t); add("matsu", c); ki([t, c], { model: "ki_matsu", mats: pines, color: (sn) => LEAF.matsu[sn] }); }
      for (const f of feats) if (f.kind === "matsu") { this.blockCircles.push([f.p[0], f.p[1], 0.35 * f.s]); item(f.matsubara ? "松原" : "松並木", f.matsubara || "街道の松", f.p[0], f.p[1], 1.2, 11 * f.s); }
      // 杉並木（sugi。箱根。9.2-03。2026-12-15）：林の針葉樹の形（coneCrown）を高さ 4.2倍・横 1.9倍にした大杉（s＝1 で高さ約 26m、枝は 9m より上）。
      // 目のまわりは Blender の杉（ki_sugi）を同じ倍率で。葉の色は林の針葉樹と同じ
      const SUGI = new THREE.Matrix4().makeScale(1.9, 4.2, 1.9), sugis = feats.filter((f) => f.kind === "sugi").map((f) => place(f.p[0], E.elevLocal(...f.p) - 0.2, f.p[1], f.rot, f.s).multiply(SUGI));
      if (sugis.length) { const c = instC(coneCrown, leafM(), sugis), t = instC(new THREE.CylinderGeometry(0.15, 0.2, 2.6, 6, 1, true).translate(0, 1.3, 0), lam(0x5a4636), sugis);
        add("cone", c); root.add(t); ki([t, c], { model: "ki_sugi", mats: sugis, color: (sn) => LEAF.cone[sn] });
        for (const f of feats) if (f.kind === "sugi") { this.blockCircles.push([f.p[0], f.p[1], 0.4 * f.s]); item("杉並木", "街道の杉", f.p[0], f.p[1], 1.4, 26 * f.s); } }
      // 道ばたの笹やぶ（sasa）
      const sasas = feats.filter((f) => f.kind === "sasa").map((f) => place(f.p[0], E.elevLocal(...f.p) - 0.08, f.p[1], f.rot, f.s));
      if (sasas.length) { const c = instC(sasaGeo, Object.assign(lam(0xffffff, { side: THREE.DoubleSide }), { name: "笹" }), sasas, LOD_SASA); // 名前「笹」：Godot の写実で細い株に替える印（tools/sasa.gd。7.2-10）
        add("sasa", c);
        feats.filter((f) => f.kind === "sasa").forEach((f, i) => { if (i % 12 === 0) item("笹やぶ", "道ばたの箱根竹", f.p[0], f.p[1], 0.9, 2 * f.s); }); }
      for (const H of [E.Yoshi, E.Tori, E.Hana]) H?.build({ inst, instC, chunks, lam, add, root, LEAF, glossaryItems: this.glossaryItems }); // 沼の葦原（yoshi.js）・田や沼の鳥（tori.js）・帯笑園の花（hara.js）。10.1-04
      // 一里塚：塚（草の色）と、上の榎
      const ichi = feats.filter((f) => f.kind === "ichirizuka");
      const mm = ichi.map((f) => place(f.p[0], Math.min(...[[-4, 0], [4, 0], [0, -4], [0, 4], [0, 0]].map(([a, b]) => E.elevLocal(f.p[0] + a, f.p[1] + b))) - 0.5, f.p[1], f.rot, 1));
      { const o = instC(mound, lam(0xffffff, { side: THREE.DoubleSide }), mm); add("grass", o); ki([o], { model: "ichirizuka", mats: mm, color: (sn) => LEAF.grass[sn] }); } // 回転体は面の向きが点の順で決まるので両面に
      // 塚の上の木（f.tree：enoki＝榎〈ふつう〉・sakura＝桜・matsu＝松・sendan＝栴檀・keyaki＝槻・mayumi＝まゆみ・momi＝樅・none＝なし）。向きの乱数は塚ごとに1回（木がなくても引く）
      // 栴檀は枝を横に張る形（横 1.3倍）、槻は扇形に高く広がる大木（1.25倍・横 1.2倍）にする（形は広葉樹と同じで、大きさだけ替える）
      const em = [], sk = [], pm = [], sd = [], ky = [], my = [], mo = [], MOMI = new THREE.Matrix4().makeScale(1.5, 2.2, 1.5), wide = (mx, a, b) => mx.multiply(new THREE.Matrix4().makeScale(a, b, a));
      ichi.forEach((f, i) => { const rot = rnd() * 6, top = mm[i].elements[13], t = f.tree || "enoki"; if (t === "none") return;
        if (t === "matsu") pm.push(place(f.p[0], top + 2.4, f.p[1], rot, 0.9, 0.05, rot));
        else if (t === "sendan") sd.push(wide(place(f.p[0], top + 3.0, f.p[1], rot, 1.35), 1.3, 1));
        else if (t === "keyaki") ky.push(wide(place(f.p[0], top + 3.0, f.p[1], rot, 1.25 * 1.5), 1.2, 1));
        else if (t === "momi") mo.push(place(f.p[0], top + 2.8, f.p[1], rot, 1).multiply(MOMI)); // 樅は円錐の形の針葉樹（林の針葉樹の形を高さ 2.2倍・横 1.5倍。塚の上から高さ約 13m）
        else if (t === "mayumi") my.push(wide(place(f.p[0], top + 1.8, f.p[1], rot, 0.85), 1.25, 1)); // まゆみは高さ 3〜5m の小さな木（榎の 0.85倍を低く据え、横に 1.25倍）
        else (t === "sakura" ? sk : em).push(place(f.p[0], top + 3.0, f.p[1], rot, 1.5)); });
      // 広葉樹の Blender の木（ki_kouyou）は境内の木（shuku.js の leafTree）の大きさで作ってあるので、林・塚の木の形（leafCrown）の大きさに縮める
      const FIXL = new THREE.Matrix4().makeScale(0.6, 0.83, 0.6);
      { const t = instC(leafTrunk, lam(0x5a4a3a), [...em, ...sk, ...sd, ...ky, ...my]); root.add(t);
        for (const [list, kind] of [[em, "enoki"], [sk, "sakura"], [sd, "sendan"], [ky, "keyaki"], [my, "mayumi"]]) { if (!list.length && kind !== "enoki") continue; const c = instC(leafCrown, leafM(), list); add(kind, c);
          ki([t, c], { model: "ki_kouyou", mats: list, color: (sn) => LEAF[kind][sn], fix: FIXL }); } }
      if (mo.length) { const t = instC(new THREE.CylinderGeometry(0.15, 0.2, 2.6, 6, 1, true).translate(0, 1.3, 0), lam(0x5a4636), mo), c = instC(coneCrown, leafM(), mo); root.add(t); add("momi", c); ki([t, c], { model: "ki_sugi", mats: mo, color: (sn) => LEAF.momi[sn] }); }
      if (pm.length) { const t = instC(pineTrunk, lam(0x5a4636), pm), c = instC(pineCrown, leafM(), pm); root.add(t); add("matsu", c); ki([t, c], { model: "ki_matsu", mats: pm, color: (sn) => LEAF.matsu[sn] }); }
      for (const f of ichi) { this.blockCircles.push([f.p[0], f.p[1], 4.4]); item("一里塚", `${f.name}（江戸から${f.ri}里）`, f.p[0], f.p[1], 4.8, 10); }
      // 名のある木（ki。南湖の鶴嶺八幡宮の大イチョウ）：広葉樹の形を s 倍にし、横はさらに 1.4倍
      const kis = feats.filter((f) => f.kind === "ki");
      if (kis.length) { const km = kis.map((f) => place(f.p[0], E.elevLocal(...f.p) - 0.3, f.p[1], 0.7, f.s).multiply(new THREE.Matrix4().makeScale(1.4, 1, 1.4))); // 横に 1.4倍（幹が太く、葉が横に広い大木）
        const isM = (f) => f.tree === "matsu", ic = km.filter((_, i) => !isM(kis[i])), mt = kis.filter(isM).map((f) => place(f.p[0], E.elevLocal(...f.p) - 0.1, f.p[1], 0.7, f.s, 0.05, 1)); // tree：matsu＝名のある松（松蔭寺のすり鉢松。10.1-04）、ほかは銀杏
        if (ic.length) { const t = instC(leafTrunk, lam(0x5a4a3a), ic), c = instC(leafCrown, leafM(), ic); root.add(t); add("ichou", c); ki([t, c], { model: "ki_kouyou", mats: ic, color: (sn) => LEAF.ichou[sn], fix: FIXL }); }
        if (mt.length) { const t = instC(pineTrunk, lam(0x5a4636), mt), c = instC(pineCrown, leafM(), mt); root.add(t); add("matsu", c); ki([t, c], { model: "ki_matsu", mats: mt, color: (sn) => LEAF.matsu[sn] }); }
        // すり鉢松（suribachi）：折れた枝の切り口に、雨よけに伏せた大きなすり鉢。折れた枝の太い幹を一本、低い所から横へ出し、その先に鉢をかぶせる（形は創作）
        for (const f of kis.filter((v) => v.suribachi)) { const y = E.elevLocal(...f.p), g = new THREE.Group(), b = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 2.4, 7), lam(0x5a4636)); b.position.set(0.75, 2.5, 0); b.rotation.z = -0.62; g.add(b);
          const s = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.46, 0.36, 14), lam(0x7a3f2a)); s.position.set(1.5, 3.62, 0); s.rotation.z = -0.25; g.add(s); const r = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.07, 14), lam(0x8a4a32)); r.position.set(1.46, 3.44, 0); r.rotation.z = -0.25; g.add(r); g.position.set(f.p[0], y, f.p[1]); g.rotation.y = f.rot || 0; root.add(g); }
        for (const f of kis) { this.blockCircles.push([f.p[0], f.p[1], 0.35 * f.s]); isM(f) ? item(f.term || "松", f.name, f.p[0], f.p[1], 1.6, 10 * f.s) : item(f.term || "イチョウ", f.name, f.p[0], f.p[1], 1.6 * f.s, 5.5 * f.s); } }
      // 農家と屋敷林
      // 置く高さ：家の向きに回した四隅と辺の中ほどの地面の高さから。高い所に合わせ（0.6m までは埋める）、壁は低い所の地面まで下ろす。
      // 前は四隅を回さずに（東西・南北の向きのまま）測り、壁は 0.8m しか下ろさなかったので、斜面の家が浮いた（保土ヶ谷の遍照寺の下で 8.8m）
      const homes = feats.filter((f) => f.kind === "noka").map((f) => { const c = Math.cos(f.rot), s = Math.sin(f.rot);
        const hs = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].map(([a, b]) => { const lx = a * f.d / 2, lz = b * f.w / 2; return E.elevLocal(f.p[0] + lx * c + lz * s, f.p[1] - lx * s + lz * c); });
        const hi = Math.max(...hs), lo = Math.min(...hs), y = Math.max(hi - 0.6, lo);
        // 道の側（家の正面を向ける側）：道に近いほうが -x（家の座標）なら 1
        const side = roadDist(f.p[0] + c * 6, f.p[1] - s * 6) > roadDist(f.p[0] - c * 6, f.p[1] + s * 6) ? 1 : -1;
        return { ...f, x: f.p[0], z: f.p[1], y, base: Math.min(-0.8, lo - y - 0.3), side }; });
      root.add(buildHomes(homes, nokaBlender(homes)));
      const yard = [], yardTake = [];
      for (const h of homes) {
        this.blockRects.push([h.x, h.z, h.rot, h.d + 0.4, h.w + 0.4]); item("農家", "茅葺・寄棟", h.x, h.z, Math.max(h.w, h.d) / 2, 2.7 + (h.d + 1.8) * 0.62 + 0.4); // 高さは棟まで（buildHomes と同じ式。前は 7m で、本当の屋根より 2〜3m 低かった。7.9-05）
        // 屋敷林：道と反対がわ（家の後ろ）と両脇に数本
        const c = Math.cos(h.rot), s = Math.sin(h.rot), side = h.side;
        for (let k = 0; k < 3 + Math.floor(rnd() * 4); k++) {
          const lx = side * (h.d / 2 + 3 + rnd() * 6), lz = (rnd() - 0.5) * (h.w + 8), x = h.x + lx * c + lz * s, z = h.z - lx * s + lz * c;
          if (E.isWaterAt(x, z) || E.Sawa?.near(x, z, 1.5) || roadDist(x, z) < 5 || inBlock(x, z)) continue;
          (rnd() < 0.3 ? yardTake : yard).push(place(x, E.elevLocal(x, z), z, rnd() * 6, 1.1 + rnd() * 0.6)); this.blockCircles.push([x, z, 0.4]);
        }
      }
      // 林（森林・竹林・果樹園の升目）。5m 升目ごとに確率で1本
      const forest = [], cones = [], take = [], orchard = [];
      const S = LUD.step_m;
      const FD = D.scene?.forest_density ?? 1; // 場面の設定 forest_density：林の木の密度の倍率（森林の多い場面で重さを抑える。権太坂 0.75）
      for (let j = 0; j < LUD.rows; j++) for (let i = 0; i < LUD.cols; i++) {
        const c = lu[j * LUD.cols + i]; if (c !== 4 && c !== 11 && c !== 3) continue;
        if (rnd() > (c === 4 ? 0.34 : c === 11 ? 0.5 : 0.18) * FD) continue;
        const x = LUD.minX + (i + rnd()) * S, z = LUD.minZ + (j + rnd()) * S;
        if (E.isWaterAt(x, z) || E.Sawa?.near(x, z, 1.5) || roadDist(x, z) < (D.roads.features[0]?.properties.width_m || 5) / 2 + 3 || onBridge(x, z) || onSando(x, z) || inBlock(x, z) || ichi.some((f) => (f.p[0] - x) ** 2 + (f.p[1] - z) ** 2 < 196)) continue; // 一里塚のまわり 14m には林の木を生やさない（塚が林に埋もれて見えなくなるため。権太坂の品濃）
        const m = place(x, E.elevLocal(x, z) - 0.2, z, rnd() * 6, c === 3 ? 0.6 + rnd() * 0.2 : 1.2 + rnd() * 0.9);
        if (c === 11) take.push(m); else if (c === 3) orchard.push(m); else (rnd() < 0.3 ? cones : forest).push(m);
        this.blockCircles.push([x, z, 0.35]);
      }
      const trunkM = lam(0x5a4636);
      { const t = instC(leafTrunk, trunkM, [...forest, ...yard, ...orchard], LOD_TRUNK), cf = instC(leafCrown, leafM(), forest, LOD_LEAF), cy = instC(leafCrown, leafM(), [...yard, ...orchard], LOD_LEAF);
        root.add(t); add("ever", cf); add("enoki", cy);
        ki([t, cf], { model: "ki_kouyou", mats: forest, color: (sn) => LEAF.ever[sn], fix: FIXL }); ki([t, cy], { model: "ki_kouyou", mats: [...yard, ...orchard], color: (sn) => LEAF.enoki[sn], fix: FIXL }); }
      { const c = instC(coneCrown, leafM(), cones, LOD_CONE), t = instC(new THREE.CylinderGeometry(0.15, 0.2, 2.6, 5, 1, true).translate(0, 1.3, 0), trunkM, cones, LOD_CTRUNK);
        add("cone", c); root.add(t); ki([t, c], { model: "ki_sugi", mats: cones, color: (sn) => LEAF.cone[sn] }); }
      { const c = instC(bamboo, leafM("葉:竹"), [...take, ...yardTake], LOD_TAKE); add("take", c); ki([c], { model: "ki_take", mats: [...take, ...yardTake], color: (sn) => LEAF.take[sn] }); }
      root.name = "道中の物"; scene.add(root); this.root = root;
      this.setSeason(E.Season?.current || "haru");
      return { pines: pines.length, ichirizuka: ichi.length, homes: homes.length, trees: forest.length + cones.length + take.length + orchard.length + yard.length + yardTake.length };
    },
    // 毎コマ：塊ごとに、画面の外なら描かない。林の木の塊は、目からの距離（塊の球のふちまで）が LOD_D[0] m より先は中くらいの形、LOD_D[1] m より先は粗い形で描く。見ている所（focus）から 260m より遠い塊は影の計算から外し（層 3）、目から 650m より遠い塊は輪郭線の計算からも外す（層 2）。
    // 影を作る光は層 0 だけを見る。色の描画は層 0・2・3、輪郭線（面の向き）の描画は層 0・3（style.js）
    update(camera, focus) {
      if (!chunks.length) return; camera.layers.enable(2); camera.layers.enable(3);
      _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm);
      for (const im of chunks) { const s = im.userData.sphere, dc = s.center.distanceTo(camera.position) - s.radius;
        im.visible = dc < 2700 && _fr.intersectsSphere(s); if (!im.visible) continue;
        const L = im.userData.lod; if (L) { const g = L[dc < LOD_D[0] ? 0 : dc < LOD_D[1] ? 1 : 2]; if (!g) { im.visible = false; continue; } im.geometry = g; } // 林の木は遠いほど簡単な形に
        im.layers.set(Math.hypot(s.center.x - focus.x, s.center.z - focus.z) - s.radius < 260 ? 0 : dc < 650 ? 3 : 2); }
    },
    // 季節：葉・塚の草の色（葉のない季節は葉を小さくして隠す）
    setSeason(sn) {
      if (!active || !this.root) return;
      const c = new THREE.Color(), zero = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4();
      for (const [kind, list] of Object.entries(groups)) for (const im of list) {
        if (!im.userData.mats) { im.userData.mats = []; for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); im.userData.mats.push(m.clone()); } }
        const col = LEAF[kind][sn];
        for (let i = 0; i < im.count; i++) { im.setMatrixAt(i, col === null ? zero : im.userData.mats[i]); if (col !== null) im.setColorAt(i, c.set(col).offsetHSL(((i * 3) % 5 - 2) * 0.006, 0, ((i * 7) % 5 - 2) * 0.025)); }
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
    },
  };
  const _pm = new THREE.Matrix4(), _fr = new THREE.Frustum(), LOD_D = window.EDO_DEV?.light ? [110, 350] : [200, 550]; // スマホ・タブレットでは、近くから簡単な形に（7.5-01）
  K.semai = semai; // 狭い街道のすぐ脇の家か（正面の両端 a・b。town.js・lights.js・season.js）
  K.colorOf = colorOf; // 区分の地面の色（地図の外の山の塗り。outskirts.js）
  E.Kaido = K;
})();
