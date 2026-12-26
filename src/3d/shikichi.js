// 切絵図の町の、大名屋敷・武家屋敷・寺の敷地の中身（WBS 6.5-04）。置く所は tools/lib/shikichi.mjs（切絵図から読み取った敷地 data/edo/shikichi.json）が決める。
// 種類（facilities の kind）：
//   yashikimon（屋敷の門。rank：kami＝上屋敷〈両番所〉・naka＝中屋敷・下屋敷〈片番所〉・hata＝旗本など・tera＝小さな寺や学寮の門）
//   omotenagaya（表長屋。w＝長さ）・okugoten（御殿。w×d）・niwa（庭：池・築山・石燈籠・松。w×d）・niwaki（木。t：[x, z, 種類, 大きさ] の並び）
//   tsujiban（辻番所）・bochi（墓地。w×d）・hikifune（浜に引き上げた小舟）・amihoshi（網を干す竿）
// 座標：原点は正面のまん中。-z が正面（道の方）、+z が奥、x が左右。近くは Blender の部品（上屋敷 yashiki.js と同じもの）、遠くはここの図形
// 形はどれも創作（通説：大名屋敷は道に面して2階建ての長屋をめぐらせ、格で門の形・番所の数がちがう）。根拠の分けは design/edo/kiriezu-minami.md「敷地ごとの屋敷と寺」
(function () {
  const E = window.EDO3D, FA = E.Facilities;
  const { box, frontPlane, gableRoof, lambert, roofMat, texMat, wallOf, PALETTE } = E.Machiya.parts;
  const { pine, leafTree, leafMat, stoneMat, wall, SW, P, gateS, gateBlocks } = FA.shukuParts;
  const { nagaya } = FA.yashikiParts;
  const DEP = 5.4, WOOD = () => lambert(PALETTE.woodDark), CAP = () => lambert(0x3f454c), KAWARA = () => roofMat("kawara");
  // くり返しても同じになる乱数（seed：置くときに決めた 0〜1 の数）
  const rnd = (seed) => { let h = Math.floor((seed || 0.37) * 1e6) + 11; return () => ((h = (h * 16807) % 2147483647) / 2147483647); };
  // 四角の範囲の地面の、いちばん低い所と高い所
  const span = (ground, x0, x1, z0, z1) => { const v = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [(x0 + x1) / 2, (z0 + z1) / 2]].map(([x, z]) => ground(x, z)); return [Math.min(...v), Math.max(...v)]; };

  // ---------- 表長屋 ----------
  function omotenagaya(p, ground = () => 0) {
    const g = new THREE.Group(), hw = p.w / 2, [lo, hi] = span(ground, -hw, hw, 0, DEP);
    nagaya(g, ground, -hw, hw, 0, false, [1, 1]);
    if (hi - lo > 0.15) g.add(box(p.w, hi - lo + 0.3, DEP - 0.3, stoneMat(), 0, (Math.max(hi, 0) + lo - 0.3) / 2, DEP / 2)); // 坂の下の側は石の基礎で埋める
    return g;
  }
  FA.kinds.omotenagaya = omotenagaya;
  FA.blockOf.omotenagaya = (p) => [[-p.w / 2, p.w / 2, 0, DEP]];
  FA.gloss.omotenagaya = (p) => { const n = Math.max(1, Math.round(p.w / 8)); return Array.from({ length: n }, (_, i) => ["表長屋", 7, 3.8, 2.7, null, -p.w / 2 + (p.w * (i + 0.5)) / n]); };

  // ---------- 門 ----------
  // 上屋敷の表門（yashiki.js）の部品を、格に合わせた大きさで使う。扉はふだん閉まっている（大名屋敷の表門は、ふだんは閉めて脇のくぐりを使った）
  const RANK = { kami: { s: 1, sy: 1, ban: [-1, 1] }, naka: { s: 0.84, sy: 0.92, ban: [1] }, hata: { s: 0, sy: 0.82, ban: [] } };
  const gateK = (p) => { const r = RANK[p.rank] || RANK.naka; return { ...r, s: r.s || p.w / 9.4 }; };
  function yashikimon(p, ground = () => 0) {
    const g = new THREE.Group(), hw = p.w / 2;
    if (p.rank === "tera") { gateS(g, ground, 0, 1.45, "honjin_mon"); for (const s of [-1, 1]) wall(g, ground, s < 0 ? -hw : 1.7, 0.15, s < 0 ? -1.7 : hw, 0.15); return g; }
    const { s, sy, ban } = gateK(p), MX = 4.7 * s, F = new THREE.Group(), W = WOOD();
    for (const d of [-1, 1]) { F.add(box(0.5 * s, 4.1 * sy, 0.45, W, d * 2.06 * s, 2.05 * sy, 0.2)); F.add(box(MX - 2.3 * s, 4.1 * sy, 5.5 * s, wallOf("plaster"), (d * (MX + 2.3 * s)) / 2, 2.05 * sy, 2.95 * s)); }
    F.add(box(MX * 2, 2 * sy, 5.7 * s, wallOf("plaster"), 0, 5.1 * sy, 2.85 * s)); F.add(box(MX * 2, 0.5, 0.45, W, 0, 4.35 * sy, 0.1));
    for (const x of [-3, 0, 3]) F.add(box(1.7 * s, 0.8 * sy, 0.1, lambert(0x2b2723), x * s, 5.3 * sy, -0.03));
    const r = gableRoof(MX * 2 + 0.9, 0, 5.7 * s, 6.1 * sy, 8.5 * sy, KAWARA(), { front: 0.95, back: 0.95, side: 0 }); r.position.x = -MX - 0.45; F.add(r); F.add(box(MX * 2 + 0.6, 0.5, 0.6, CAP(), 0, 8.7 * sy, 2.85 * s));
    g.add(SW(F, ["yashiki_mon"], () => P("yashiki_mon", { sx: s, sy, sz: s, ground }), p.rank === "hata" ? 80 : 110));
    // 閉じた扉（2枚。黒い板に横の帯金）
    for (const d of [-1, 1]) { g.add(box(1.78 * s, 3.7 * sy, 0.1, lambert(0x3d3027), d * 0.91 * s, 1.95 * sy, 1.05)); for (const y of [0.7, 1.95, 3.2]) g.add(box(1.7 * s, 0.14, 0.04, lambert(0x23242a), d * 0.91 * s, y * sy, 0.98)); }
    for (const d of ban) { const x = d * 6.9 * s, B = new THREE.Group(); B.add(box(3.4 * s, 2.75 * sy, 1.4, W, x, 1.4 * sy, -0.6)); B.add(box(4 * s, 0.16, 2.2, KAWARA(), x, 3.2 * sy, -0.85));
      g.add(SW(B, ["yashiki_bansho"], () => P("yashiki_bansho", { x, sx: s, sy, ground }), 80)); }
    if (hw - MX > 0.8) { nagaya(g, ground, -hw, -MX, 0, false, [0, 0]); nagaya(g, ground, MX, hw, 0, false, [0, 0]); }
    return g;
  }
  FA.kinds.yashikimon = yashikimon;
  FA.blockOf.yashikimon = (p) => { const hw = p.w / 2; if (p.rank === "tera") return [...gateBlocks(0, 1.45), [-hw, -1.6, 0, 0.3], [1.6, hw, 0, 0.3]];
    const { s, ban } = gateK(p); return [[-hw, hw, 0.9, DEP], [-hw, -2 * s, 0, DEP], [2 * s, hw, 0, DEP], ...ban.map((d) => [d * 6.9 * s - 1.8 * s, d * 6.9 * s + 1.8 * s, -1.4, 0.1])]; };
  FA.gloss.yashikimon = (p) => { if (p.rank === "tera") return [[p.term || "塔頭", 4.4, 1.9, 1, p.name]]; const { s, ban } = gateK(p);
    return [[p.term || "武家屋敷", 8, 2.4 * s, 2.7, p.name], ["長屋門", 8, 1.6, 2.7, null, -3.7 * s], ["長屋門", 8, 1.6, 2.7, null, 3.7 * s], ...ban.map((d) => ["番所", 3.4, 1.7, -0.6, null, d * 6.9 * s])]; };

  // ---------- 御殿 ----------
  // 正面に唐破風の玄関、奥へ棟を何列か重ね、渡り廊下でつなぐ。もとの棟の部品は 26×13m
  const goten = (p) => { const { w, d } = p, r = rnd(p.seed), z0 = Math.min(5, d * 0.26), D0 = d - z0, n = Math.max(1, Math.round(D0 / 17)), gap = n > 1 ? 4.5 : 0, dd = (D0 - gap * (n - 1)) / n, M = [];
    for (let i = 0; i < n; i++) { const ww = w * (i === 0 ? 0.8 + r() * 0.12 : 0.62 + r() * 0.36), side = i % 2 ? -1 : 1; const x = ((w - ww) / 2) * side * (0.5 + r() * 0.5), n2 = Math.max(1, Math.round(ww / 34)); for (let j = 0; j < n2; j++) M.push({ x: x - ww / 2 + (ww * (j + 0.5)) / n2, z: z0 + i * (dd + gap), w: ww / n2, d: dd, i, j }); } // 長い棟は、部品が伸びすぎないように分けて並べる
    return { M, gx: Math.max(-w / 2 + 3.4, Math.min(w / 2 - 3.4, M[0].x - M[0].w * 0.24)), z0 }; };
  function okugoten(p, ground = () => 0) {
    const g = new THREE.Group(), { M, gx, z0 } = goten(p), W = WOOD(), y0 = ground(gx, z0 - 2);
    M.forEach((m) => { const [lo, hi] = span(ground, m.x - m.w / 2, m.x + m.w / 2, m.z, m.z + m.d), y = Math.max(hi, -0.2), F = new THREE.Group(), zc = m.z + m.d / 2, sx = m.w / 26, sz = m.d / 13, ky = Math.min(1, 0.62 + m.d / 34), EV = 4.2 * ky, RG = EV + m.d * 0.4;
      F.add(box(m.w, EV - 0.6, m.d, lambert(0xe9e1cc), m.x, y + EV / 2 + 0.2, zc)); F.add(box(m.w + 2.2, 0.55 + y - lo + 0.2, m.d + 1.4, W, m.x, (y + 0.55 + lo - 0.2) / 2, zc - 0.4));
      const r = gableRoof(m.w, m.z, m.z + m.d, EV, RG, KAWARA(), { front: 1.8, back: 1.8, side: 1.6 }); r.position.set(m.x - m.w / 2, y, 0); F.add(r); F.add(box(m.w + 1, 0.55, 0.6, CAP(), m.x, y + RG + 0.15, zc));
      g.add(SW(F, ["yashiki_goten"], () => P("yashiki_goten", { x: m.x, z: m.z, y, sx, sz, sy: ky, ground }), 60));
      if (m.i && !m.j) { const q = M.find((v) => v.i === m.i - 1), x = Math.max(m.x - m.w / 2 + 3, Math.min(m.x + m.w / 2 - 3, q.x + (m.i % 2 ? 0.2 : -0.2) * q.w)), L = m.z - (q.z + q.d) + 1; // 渡り廊下
        g.add(box(2.6, 2.6, L, lambert(0xd9cfb8), x, y + 1.9, m.z - L / 2 + 0.5)); const t = gableRoof(L + 1, -1.3, 1.3, 3.2, 4.3, KAWARA(), { front: 0.6, back: 0.6, side: 0 }, true); t.rotation.y = Math.PI / 2; t.position.set(x, y, m.z + 1); g.add(t); } });
    // 玄関
    const k = Math.min(1, z0 / 5), F = new THREE.Group(); for (const s of [-1, 1]) F.add(box(0.36, 3.3 * k, 0.36, W, gx + s * 3 * k, y0 + 1.65 * k, z0 - 4.6 * k)); F.add(box(5.6 * k, 0.55, 3.7 * k, lambert(PALETTE.floor), gx, y0 + 0.27, z0 - 1.8 * k)); F.add(box(3.2 * k, 2.2 * k, 0.1, lambert(0x2f2c29), gx, y0 + 1.65 * k, z0 - 0.06));
    { const r = gableRoof(6.5 * k, -4.1 * k, 4.1 * k, 3.75 * k, 5.3 * k, KAWARA(), { front: 0, back: 0, side: 0 }); r.rotation.y = Math.PI / 2; r.position.set(gx, y0, z0 + 0.9); F.add(r); }
    g.add(SW(F, ["yashiki_genkan"], () => P("yashiki_genkan", { x: gx, z: z0, y: y0, s: k, ground }), 60));
    return g;
  }
  FA.kinds.okugoten = okugoten;
  FA.blockOf.okugoten = (p) => { const { M, gx, z0 } = goten(p); return [...M.map((m) => [m.x - m.w / 2 - 0.8, m.x + m.w / 2 + 0.8, m.z - 1, m.z + m.d + 0.4]), [gx - 3, gx + 3, z0 - 4, z0]]; };
  FA.gloss.okugoten = (p) => goten(p).M.map((m) => ["御殿", 8, Math.min(m.w, m.d) / 2, m.z + m.d / 2, p.name, m.x]);

  // ---------- 庭 ----------
  // 池（浅い水面を地面のすぐ上に張り、縁に石を並べる）・築山・石燈籠・松
  const pondOf = (p) => { const r = rnd(p.seed), a = p.w * 0.36, b = p.d * 0.3, cz = p.d * 0.46, cx = (r() - 0.5) * p.w * 0.12, n = 18, ph = r() * 6, P0 = [];
    for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2, k = 0.78 + 0.16 * Math.sin(2 * t + ph) + 0.1 * Math.sin(3 * t + ph * 1.7); P0.push([cx + Math.cos(t) * a * k, cz + Math.sin(t) * b * k]); }
    return { P0, cx, cz, a, b, r }; };
  const rockGeo = new THREE.IcosahedronGeometry(1, 0);
  function niwa(p, ground = () => 0) {
    const g = new THREE.Group(), { P0, cx, cz, a, b, r } = pondOf(p), y = Math.max(...P0.map(([x, z]) => ground(x, z)), ground(cx, cz)) + 0.07, st = stoneMat();
    const water = lambert(0x5c7a80), v = [cx, y, cz], id = []; P0.forEach(([x, z]) => v.push(x, y, z)); P0.forEach((_, i) => id.push(0, 1 + ((i + 1) % P0.length), 1 + i));
    { const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((v.length / 3) * 2).fill(0), 2)); geo.setIndex(id); geo.computeVertexNormals(); g.add(new THREE.Mesh(geo, water)); }
    const rock = (x, z, s, h = 0.7) => { const m = new THREE.Mesh(rockGeo, st); m.scale.set(s * (0.8 + r() * 0.5), s * h, s * (0.8 + r() * 0.5)); m.rotation.y = r() * 6; m.position.set(x, ground(x, z) + s * h * 0.35, z); g.add(m); };
    P0.forEach(([x, z], i) => { const q = P0[(i + 1) % P0.length]; const n = Math.max(2, Math.round(Math.hypot(q[0] - x, q[1] - z) / 1.5)); for (let k = 0, t = 0; k < n; t = ++k / n) rock(x + (q[0] - x) * t, z + (q[1] - z) * t, 0.45 + r() * 0.4); });
    // 築山：池の奥に、草の盛り土。まわりに松
    const hx = cx + a * 0.35, hz = Math.min(p.d - 3.2, cz + b + 2.2), hr = Math.min(4.5, p.w * 0.16), hill = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), leafMat(0x6f8450));
    hill.scale.set(hr, hr * 0.42, Math.min(hr * 0.75, 3)); hill.position.set(hx, ground(hx, hz) - 0.1, hz); g.add(hill);
    for (let i = 0; i < 4; i++) rock(hx + (r() - 0.5) * hr * 1.6, hz - hr * 0.5 - r() * 0.8, 0.5 + r() * 0.5, 1.1);
    for (const [x, z, s] of pinesOf(p)) pine(g, x, ground(x, z), z, s);
    const [tx, tz] = toroAt(p), T = FA.kinds.toro({}, (x, z) => ground(tx + x, tz + z) - ground(tx, tz)); T.position.set(tx, ground(tx, tz), tz); g.add(T);
    return g;
  }
  const pinesOf = (p) => { const { cx, cz, a, b } = pondOf(p), r = rnd(p.seed * 0.7 + 0.1), out = []; for (const [fx, fz] of [[-0.86, -0.5], [0.9, 0.1], [-0.5, 0.95], [0.75, 0.9], [-0.95, 0.4], [0.5, -0.95]]) { const x = cx + a * fx * 1.18, z = cz + b * fz * 1.35; if (Math.abs(x) < p.w / 2 - 1.2 && z > 1.2 && z < p.d - 1.2) out.push([+x.toFixed(2), +z.toFixed(2), +(0.8 + r() * 0.45).toFixed(2)]); } return out; };
  const toroAt = (p) => { const { cx, cz, a, b } = pondOf(p); return [Math.max(-p.w / 2 + 1, cx - a * 0.5), Math.max(1, cz - b - 1.4)]; };
  FA.kinds.niwa = niwa;
  FA.blockOf.niwa = (p) => { const { cx, cz, a, b } = pondOf(p); return [[cx - a * 0.8, cx + a * 0.8, cz - b * 0.8, cz + b * 0.8], ...pinesOf(p).map(([x, z]) => [x - 0.3, x + 0.3, z - 0.3, z + 0.3])]; };
  FA.gloss.niwa = (p) => { const { cx, cz, a, b } = pondOf(p); return ["泉水", 1.5, Math.min(a, b) * 0.9, cz, p.name, cx]; };

  // ---------- 木 ----------
  function niwaki(p, ground = () => 0) {
    const g = new THREE.Group();
    for (const [x, z, k, s] of p.t) { const y = ground(x, z); if (k === "p") pine(g, x, y, z, s * 1.15); else if (k === "l") leafTree(g, x, y, z, s);
      else for (const [dx, dz, q] of [[0, 0, 1], [0.7, 0.3, 0.7], [-0.6, 0.4, 0.65]]) { const m = new THREE.Mesh(rockGeo, leafMat(0x5f7a42)); m.scale.set(0.95 * s * q, 0.7 * s * q, 0.95 * s * q); m.rotation.y = x + dx * 9; m.position.set(x + dx * s, ground(x + dx * s, z + dz * s) + 0.35 * s * q, z + dz * s); g.add(m); } }
    return g;
  }
  FA.kinds.niwaki = niwaki;
  FA.blockOf.niwaki = (p) => p.t.map(([x, z, k, s]) => { const r = k === "s" ? 0.8 * s : 0.3; return [x - r, x + r, z - r, z + r]; });

  // ---------- 辻番所 ----------
  // 武家屋敷の角の小さな番所。前の部屋をあけ、障子に「辻番」と書く。わきに棒を立てかける
  function tsujiban(p, ground = () => 0) {
    const g = new THREE.Group(), F = new THREE.Group(), W = 3.6, D = 2.5, H = 2.5, plank = lambert(PALETTE.wood), dark = WOOD(), lo = Math.min(0, ...[[-1.8, 0], [1.8, 0], [1.8, D], [-1.8, D]].map(([x, z]) => ground(x, z)));
    if (lo < -0.03) g.add(box(W, 0.3 - lo, D, stoneMat(), 0, (0.06 + lo - 0.24) / 2, D / 2));
    F.add(box(W, H, D - 0.9, plank, 0, H / 2, 0.9 + (D - 0.9) / 2)); F.add(box(W - 0.1, 0.42, 0.9, lambert(PALETTE.floor), 0, 0.21, 0.45));
    for (const s of [-1, 1]) F.add(box(0.08, H, 0.9, plank, s * (W / 2 - 0.04), H / 2, 0.45)); F.add(box(W, 0.1, 0.1, dark, 0, 2.2, 0)); F.add(frontPlane(W - 0.2, H - 0.6, lambert(0x4a3a2c), 0, 0.45 + (H - 0.6) / 2, 0.88));
    { const r = gableRoof(W, 0, D, H, H + 0.8, KAWARA(), { front: 0.6, back: 0.3, side: 0.2 }); r.position.x = -W / 2; F.add(r); }
    g.add(SW(F, ["jishinban"], () => P("jishinban", { drop: ["hinomi"], z: D / 2 + 0.1, sz: 0.93, ground: undefined }), 80));
    g.add(frontPlane(0.9, 1.7, FA.shojiTex("辻番"), 0.85, 0.45 + 0.85, 0.02));
    for (const [x, t] of [[-1.66, 0.05], [-1.5, 0.08]]) { const b = box(0.05, 2.1, 0.05, lambert(0x8a6a48), x, 1.05, -0.12); b.rotation.x = t; g.add(b); } // 六尺棒
    return g;
  }
  FA.kinds.tsujiban = tsujiban;
  FA.blockOf.tsujiban = () => [[-1.85, 1.85, -0.2, 2.5]];
  FA.gloss.tsujiban = () => ["辻番", 3.2, 1.9, 1.2];

  // ---------- 墓地 ----------
  const graves = (p) => { const r = rnd(p.seed), out = []; for (let z = 1.2; z < p.d - 0.5; z += 2.1) for (let x = -p.w / 2 + 0.9; x < p.w / 2 - 0.5; x += 1.5) if (Math.abs(x) > 0.8 && r() < 0.72) out.push([x + (r() - 0.5) * 0.3, z + (r() - 0.5) * 0.3, 0.75 + r() * 0.5, r()]); return out; };
  function bochi(p, ground = () => 0) {
    const g = new THREE.Group(), st = [0x8f8a80, 0x7d7a72, 0x9a958a].map((c) => lambert(c)), ita = lambert(0xb9a888);
    for (const [x, z, s, k] of graves(p)) { const y = ground(x, z), m = st[Math.floor(k * 3)]; g.add(box(0.62 * s, 0.24 + 0.1, 0.62 * s, m, x, y + 0.07, z)); g.add(box(0.32 * s, 0.85 * s, 0.3 * s, m, x, y + 0.24 + 0.42 * s, z));
      if (k > 0.8) for (const d of [-0.1, 0.12]) g.add(box(0.09, 1.7, 0.02, ita, x + d, y + 0.8, z + 0.42 * s)); } // 卒塔婆
    return g;
  }
  FA.kinds.bochi = bochi;
  FA.blockOf.bochi = (p) => graves(p).map(([x, z, s]) => [x - 0.32 * s, x + 0.32 * s, z - 0.32 * s, z + 0.32 * s]);
  FA.gloss.bochi = (p) => ["墓地", 1.4, Math.min(p.w, p.d) / 2, p.d / 2];

  // ---------- 浜 ----------
  // 引き上げた小舟：舟底（箱を重ねた遠くの形）。近くは猪牙舟の部品を、丸太の台に載せる
  function hikifune(p, ground = () => 0) {
    const g = new THREE.Group(), L = 7.5, F = new THREE.Group(), w = lambert(0x8a6f4f), y = Math.max(ground(0, 1.5), ground(0, 6)) + 0.16;
    F.add(box(1.1, 0.1, 5.2, w, 0, y + 0.1, L / 2)); for (const s of [-1, 1]) { const b = box(0.06, 0.5, 5.6, w, s * 0.56, y + 0.36, L / 2); b.rotation.z = -s * 0.2; F.add(b); } F.add(box(0.5, 0.5, 1.1, w, 0, y + 0.5, 0.75)); F.add(box(0.9, 0.45, 0.12, w, 0, y + 0.4, L - 0.9));
    g.add(SW(F, ["fune_choki"], () => P("fune_choki", { only: ["fune_choki"], y: y + 0.22, z: L / 2 }), 70));
    for (const z of [1.8, 5.6]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.9, 6), lambert(0x6a5238)); m.rotation.z = Math.PI / 2; m.position.set(0, ground(0, z) + 0.09, z); g.add(m); }
    return g;
  }
  FA.kinds.hikifune = hikifune;
  FA.blockOf.hikifune = () => [[-0.75, 0.75, 0.2, 7.3]];
  // 網干し：柱を4本立てて竿を渡し、網をかける
  const amiMat = () => texMat("ami", 64, 64, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = "#4a3d2e"; c.lineWidth = 3; for (let k = -h; k < w + h; k += 16) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + h, h); c.stroke(); c.beginPath(); c.moveTo(k + h, 0); c.lineTo(k, h); c.stroke(); } }, { transparent: true, side: THREE.DoubleSide, repeat: true });
  function amihoshi(p, ground = () => 0) {
    const g = new THREE.Group(), L = p.w || 9, H = 2.3, wood = lambert(0x7a6246), y = ground(0, 0);
    for (let i = 0; i < 4; i++) { const x = -L / 2 + (L * i) / 3, b = ground(x, 0) - 0.2; g.add(box(0.1, H + y - b, 0.1, wood, x, (H + y + b) / 2, 0)); } g.add(box(L + 0.5, 0.08, 0.08, wood, 0, y + H - 0.05, 0));
    for (let i = 0; i < 3; i++) { const geo = new THREE.PlaneGeometry(L / 3 - 0.15, 1.7, 3, 1), uv = geo.attributes.uv, v = geo.attributes.position; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 6, uv.getY(k) * 4); for (let k = 0; k < 4; k++) v.setY(k + 4, -0.85 + (k % 2) * 0.28); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, amiMat()); m.position.set(-L / 2 + (L * (i + 0.5)) / 3, y + H - 0.92, 0.06); g.add(m); }
    return g;
  }
  FA.kinds.amihoshi = amihoshi;
  FA.blockOf.amihoshi = (p) => [[-(p.w || 9) / 2 - 0.1, (p.w || 9) / 2 + 0.1, -0.12, 0.12]];
  FA.gloss.amihoshi = () => ["網干し", 2.3, 2.5];
})();
