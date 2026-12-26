// 遊行寺（時宗総本山 清浄光寺。藤沢宿。WBS 4.3-04-01、2026-11-28）。facilities の kind: "yugyoji"。
// 根拠（設計書 design/shuku/fujisawa-shuku.md「遊行寺」）：江戸後期（1800〜1840年）の境内の並び。
//   街道（広小路）から北へ参道を入り、惣門（黒門。屋根つきの門）→ いろは坂（48段の石段。慶長8年の寄進）→ 坂の上に仁王門 → 東へ本堂。
//   本堂のわきに鐘楼・放生池、惣門の内に大銀杏、本堂の西〜北に庫裡・書院、北東の高みに長生院（小栗判官・照手姫の墓所）。
//   中雀門（安政6年〈1859〉）はまだない。江戸の本堂・門の大きさ・形は資料が見つからず、形はどれも創作（位置は今の伽藍＝OpenStreetMap）。
// 座標：原点は仁王門のまん中（境内の正面）、-z が街道の方、+x が道から見て左。p.parts（shuku_town.mjs が今の地図の点から直したもの）：
//   [{ k: "somon"｜"hondo"｜"shoro"｜"ike"｜"icho"｜"kuri"｜"shoin"｜"do", x, z, w?, d?, name? }]
(function () {
  const E = window.EDO3D, FA = E.Facilities;
  const { box, frontPlane, gableRoof, lambert, roofMat, wallOf, PALETTE } = E.Machiya.parts;
  const { hipRoof, pine, leafTree, stoneMat, wall, SW, P, shojiBand, gateS, gateBlocks, terraceBlocks } = FA.shukuParts;
  const wood = () => lambert(PALETTE.woodDark);

  // 建物の据える高さ：足もとの四隅とまん中の高いほう。低い所は石の基壇で埋める（地形をならさない広い境内なので）
  function seat(ground, x, z, w, d) { const hs = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([a, b]) => ground(x + (a * w) / 2, z + (b * d) / 2)); return { hy: Math.max(...hs), lo: Math.min(...hs) }; }
  // 大きなお堂（本堂）：石の基壇、板壁、正面の障子、回り縁、寄棟の大屋根（二重の軒に見せる裳階の屋根）、正面に向拝と石段
  function hall(g, ground, v, o) {
    const { x, z } = v, w = v.w || o.w, d = v.d || o.d, { hy, lo } = seat(ground, x, z, w + 4, d + 4), H = new THREE.Group(); H.position.set(x, hy, z); g.add(H);
    const BASE = o.base, WALL = o.wall, z0 = -d / 2;
    H.add(box(w + 4, BASE + (hy - lo) + 0.3, d + 4, stoneMat(), 0, (BASE - (hy - lo) - 0.3) / 2, 0));                 // 基壇
    H.add(box(w + 2.4, 0.16, d + 2.4, lambert(PALETTE.floor), 0, BASE + 0.08, 0));                                    // 回り縁
    H.add(box(w - 0.1, WALL, d - 0.1, wallOf("wood"), 0, BASE + WALL / 2, 0));                                         // 壁（板）
    H.add(frontPlane(w - 3, WALL * 0.62, shojiBand(), 0, BASE + WALL * 0.36, z0 - 0.02, Math.round((w - 3) / 1.8)));     // 正面の障子
    if (o.mokoshi) H.add(hipRoof(-w / 2, w / 2, z0, -z0, BASE + WALL * 0.62, BASE + WALL * 0.62 + 1.2, roofMat("kawara"), 2.0)); // 裳階（下の軒）
    H.add(hipRoof(-w / 2 + 1, w / 2 - 1, z0 + 1, -z0 - 1, BASE + WALL, BASE + WALL + o.roof, roofMat("kawara"), 2.4));    // 大屋根
    if (o.kohai) { const kw = o.kohai, kz = z0 - 3.2;
      for (const s of [-1, 1]) { const gl = ground(x + s * (kw / 2 - 0.3), z + kz) - hy, top = BASE + WALL * 0.75; H.add(box(0.36, top - gl, 0.36, wood(), s * (kw / 2 - 0.3), (top + gl) / 2, kz)); }
      { const r = gableRoof(kw + 0.6, kz - 0.6, z0 + 0.4, BASE + WALL * 0.72, BASE + WALL * 0.72 + 1.4, roofMat("kawara"), { front: 0.6, back: 0, side: 0.4 }); r.position.x = -(kw + 0.6) / 2; H.add(r); } // 向拝の屋根
      const n = Math.max(3, Math.round(BASE / 0.2)); for (let i = 0; i < n; i++) { const zc = z0 - 2.2 - (n - 1 - i) * 0.3, top = (BASE * (i + 1)) / n, bot = Math.min(top - BASE / n, ground(x, z + zc) - hy - 0.05); H.add(box(kw - 1.4, top - bot, 0.3, stoneMat(), 0, (top + bot) / 2, zc)); } } // 正面の石段
    return H;
  }
  // 鐘楼（寺の部品と同じ形を少し大きく）
  function shoro(g, ground, v) { const { x, z } = v, by = seat(ground, x, z, 4.4, 4.4).hy, B = new THREE.Group(); B.position.set(x, by, z);
    g.add(SW(B, ["tera_shoro"], () => P("tera_shoro", { ground: (a, b) => ground(x + a, z + b) - by })));
    B.add(box(4.2, 0.7, 4.2, stoneMat(), 0, 0.2, 0)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(box(0.26, 3.6, 0.26, wood(), sx * 1.5, 0.55 + 1.8, sz * 1.5));
    B.add(hipRoof(-1.6, 1.6, -1.6, 1.6, 4.15, 5.6, roofMat("kawara"), 0.9));
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 1.2, 10), lambert(0x4a5a4e)); bell.position.set(0, 2.8, 0); B.add(bell); }
  // 放生池：石で囲った池。斜面にあるので、水面は足もとのいちばん高い所に合わせ、低い側は石の縁を地面まで積む
  // （前は低い所に合わせた水面が地面の下に隠れ、石の縁が2辺だけ見えた）
  function ike(g, ground, v) { const { x, z } = v, w = v.w || 24, d = v.d || 16, { hy, lo } = seat(ground, x, z, w, d), W = new THREE.Group(), top = hy + 0.1;
    const water = new THREE.Mesh(new THREE.BoxGeometry(w - 1.2, top - lo + 0.2, d - 1.2), lambert(0x5d7f88)); water.position.set(x, (top + lo - 0.2) / 2, z); W.add(water);
    for (const [a, b, ww, dd] of [[0, -d / 2, w, 0.6], [0, d / 2, w, 0.6], [-w / 2, 0, 0.6, d], [w / 2, 0, 0.6, d]]) W.add(box(ww, top + 0.35 - (lo - 0.3), dd, stoneMat(), x + a, (top + 0.35 + lo - 0.3) / 2, z + b));
    g.add(W); }
  // 大銀杏（大きな広葉樹。幹を太く）
  function icho(g, ground, v) { const { x, z } = v; leafTree(g, x, ground(x, z), z, 2.6); }
  // 庫裡・書院（平屋の長い棟。白壁に腰板、寄棟の瓦屋根）・お堂（小さな宝形）
  function bldg(g, ground, v, kind) {
    const { x, z } = v, w = v.w || 20, d = v.d || 12, { hy, lo } = seat(ground, x, z, w, d), H = new THREE.Group(); H.position.set(x, hy, z); g.add(H);
    H.add(box(w + 0.8, 0.6 + (hy - lo), d + 0.8, stoneMat(), 0, (0.6 - (hy - lo)) / 2 - 0.05, 0));
    const WALL = kind === "do" ? 2.8 : 3.4; H.add(box(w - 0.1, WALL, d - 0.1, kind === "do" ? wallOf("wood") : wallOf("plaster"), 0, 0.6 + WALL / 2, 0));
    H.add(frontPlane(w - 0.2, 0.8, wallOf("wood"), 0, 0.6 + 0.4, -d / 2 - 0.02));
    if (kind !== "do") H.add(frontPlane(w - 2, 1.6, shojiBand(), 0, 0.6 + 1.5, -d / 2 - 0.03, Math.max(1, Math.round((w - 2) / 1.8))));
    H.add(hipRoof(-w / 2, w / 2, -d / 2, d / 2, 0.6 + WALL, 0.6 + WALL + Math.min(w, d) * (kind === "do" ? 0.45 : 0.38), roofMat("kawara"), 1.2)); }
  // 惣門（黒門）：屋根つきの門（寺の山門の形）。境内の塀から離れて単独で立つので、わきの塀はつけない（2026-11-29 ユーザーの指摘）
  function somon(g, ground, v) { const G = new THREE.Group(); G.position.set(v.x, 0, v.z); const gr = (a, b) => ground(v.x + a, v.z + b);
    gateS(G, gr, 0, 2.0, "sanmon"); g.add(G); }

  // 塀の線（[x0, z0, x1, z1]）：正面の西は仁王門から境内の西の端まで。正面の東は、鐘楼・本堂が門より南にあるので、門の東 22m で南へ折れ、本堂の前（南 FZ）を東の端まで
  const WALLS = (p) => { const W = (p.w || 170) / 2 - 1, D = p.d || 82, hd = (p.parts || []).find((v) => v.k === "hondo"), FZ = hd ? Math.min(-2, hd.z - (hd.d || 26) / 2 - 15) : 0, EX = -22;
    return [[2.8, 0.15, W, 0.15], [EX, 0.15, -2.8, 0.15], [EX, FZ, EX, 0.15], [-W, FZ, EX, FZ], [-W, D, -W, FZ], [W, 0.15, W, D]]; };
  function yugyoji(p, ground = () => 0) {
    const g = new THREE.Group(), parts = p.parts || [];
    // 仁王門（いろは坂の上。境内の正面）と、両わきの塀
    gateS(g, ground, 0, 2.4, "sanmon");
    // 境内を囲う塀（2026-11-28 ユーザーと決めた。形・線は創作）：正面（南）と東・西。北（裏の山）は林のまま。線の右手が外
    for (const [x0, z0, x1, z1] of WALLS(p)) wall(g, ground, x0, z0, x1, z1, 2.2, [0, 0]);
    for (const v of parts) {
      if (v.k === "somon") somon(g, ground, v);
      else if (v.k === "hondo") hall(g, ground, v, { w: 30, d: 26, base: 1.6, wall: 6.2, roof: 9.5, mokoshi: true, kohai: 7.2 });
      else if (v.k === "shoro") shoro(g, ground, v);
      else if (v.k === "ike") ike(g, ground, v);
      else if (v.k === "icho") icho(g, ground, v);
      else if (v.k === "kuri" || v.k === "shoin" || v.k === "do") bldg(g, ground, v, v.k);
    }
    // 境内の松（本堂の前の左右）
    const hd = parts.find((v) => v.k === "hondo"); if (hd) for (const s of [-1, 1]) { const tx = hd.x + s * 20, tz = hd.z - 20; pine(g, tx, ground(tx, tz), tz, 1.4); }
    // 境内の木立：境内（w×d）と惣門の外の参道のまわり（幅 70m）に、16m おきに 6割ほど。建物・池・参道・塀の所はよける（決まった並び）
    { const W = (p.w || 170) / 2, D = p.d || 82, fm = Math.min(p.block_front_m || 0, Math.max(0, (p.setback_m || 0) - 28)), FW = (p.block_front_w || W * 2) / 2;
      const foot = parts.map((v) => { const ww = v.k === "hondo" ? (v.w || 30) + 14 : v.k === "somon" ? 10 : v.k === "icho" ? 6 : v.k === "shoro" ? 8 : (v.w || 20) + 6, dd = v.k === "hondo" ? (v.d || 26) + 16 : v.k === "somon" ? 6 : v.k === "icho" ? 6 : v.k === "shoro" ? 8 : (v.d || 12) + 6; return [v.x - ww / 2, v.x + ww / 2, v.z - dd / 2, v.z + dd / 2]; });
      const segD = (x, z, [x0, z0, x1, z1]) => { const dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x0 + dx * t - x, z0 + dz * t - z); };
      const WL = WALLS(p), hit = (x, z) => foot.some(([a, b, c, e]) => x > a && x < b && z > c && z < e) || Math.abs(x) < 7 || (z > -3 && z < 6 && Math.abs(x) < 24) || WL.some((w) => segD(x, z, w) < 4);
      let k = 0; const rnd = () => { k = (k * 9301 + 49297) % 233280; return k / 233280; };
      for (let z = -fm + 8; z < D - 4; z += 16) for (let x = -W + 6; x < W - 4; x += 16) { const r = rnd(), jx = x + (rnd() - 0.5) * 8, jz = z + (rnd() - 0.5) * 8;
        if (r > 0.6 || (jz < 0 && Math.abs(jx) > FW - 3) || hit(jx, jz)) continue;
        if (rnd() < 0.35) pine(g, jx, ground(jx, jz), jz, 1.2 + rnd() * 0.4); else leafTree(g, jx, ground(jx, jz), jz, 1.1 + rnd() * 0.5); } }
    FA.terrace(g, p, ground, 8); // 参道の石段（いろは坂。街道から仁王門まで、上りの所だけ）
    return g;
  }
  FA.kinds.yugyoji = yugyoji;
  FA.blockOf.yugyoji = (p) => { const out = [...terraceBlocks(p), ...gateBlocks(0, 2.4), ...WALLS(p).map(([x0, z0, x1, z1]) => [Math.min(x0, x1) - 0.15, Math.max(x0, x1) + 0.15, Math.min(z0, z1) - 0.15, Math.max(z0, z1) + 0.15])];
    for (const v of p.parts || []) { const r = (w, d) => out.push([v.x - w / 2, v.x + w / 2, v.z - d / 2, v.z + d / 2]);
      if (v.k === "somon") { out.push(...gateBlocks(v.x, 2.0).map(([a, b, c, e]) => [a, b, c + v.z, e + v.z])); }
      else if (v.k === "hondo") { r((v.w || 30) + 4, (v.d || 26) + 4); out.push([v.x - 3.6, v.x + 3.6, v.z - (v.d || 26) / 2 - 3.6, v.z - (v.d || 26) / 2 - 2.0]); }
      else if (v.k === "shoro") r(4.2, 4.2);
      else if (v.k === "ike") r(v.w || 24, v.d || 16);
      else if (v.k === "icho") r(1.4, 1.4);
      else if (v.k === "kuri" || v.k === "shoin" || v.k === "do") r((v.w || 20) + 0.8, (v.d || 12) + 0.8); }
    return out; };
  // 用語の札：建物ごとに（[用語, 高さ, 半径, 奥へのずれ, 名前, 横へのずれ]）
  const GL = { somon: ["惣門", 6, 4], hondo: ["本堂", 18, 16], shoro: ["鐘楼", 6, 3], ike: ["放生池", 2, 10], kuri: ["庫裡", 8, 10], shoin: ["書院", 8, 8], do: ["寺", 6, 5] };
  FA.gloss.yugyoji = (p) => [["仁王門", 6, 5, 0, (p.name || "遊行寺") + "（清浄光寺）の仁王門", 0],
    ...(p.parts || []).filter((v) => GL[v.k]).map((v) => { const [t, h, r] = GL[v.k]; return [t, h, r, v.z, v.k === "do" ? v.name : (p.name || "遊行寺") + "（清浄光寺）の" + (v.name || t), v.x]; })];
})();
