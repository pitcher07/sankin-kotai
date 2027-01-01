// 宿場の部品（4.2・4.3）：本陣・見附・寺・神社・庵・小橋。施設（facilities の層）として置く。facilities.js の E.Facilities に種類を足す。
// （旅籠・茶屋・問屋場は建物（buildings の層）として machiya.js が作る。高札場は facilities.js の kosatsu）
// 座標：原点は置く点。-z が正面（通りの方）、+z が奥、x が左右、y が上。置くときは town.js が bearing（正面の向き）に合わせて回す。
// ground(x, z)：その位置の地面の高さ（置いた点からの差）。柱・塀は1つずつ地面まで伸ばす。
(function () {
  const E = window.EDO3D, D = window.EDO_DATA, FA = E.Facilities;
  const { box, frontPlane, gableRoof, lambert, roofMat, texMat, wallOf, PALETTE } = E.Machiya.parts;
  const stoneMat = () => { const t = E.Tex.tex("T009"); return t ? (stoneMat.m = stoneMat.m || new THREE.MeshLambertMaterial({ map: t, color: 0xe8e4dc })) : lambert(PALETTE.stone); };
  // 札に書く字（view3d.html の書体の読み込みに加える）
  E.FACILITY_CHARS = (E.FACILITY_CHARS || "") + (D?.facilities?.features || []).map((f) => (f.properties.sekifuda || "") + (f.properties.text || "") + (f.properties.fuda || []).join("")).join("");

  // 縦長の木の札（白木に墨で縦書き）。関札・傍示杭に使う
  const fudaMat = (text) => texMat("fuda:" + text, 64, 256, (c, w, h) => {
    c.fillStyle = "#dccfae"; c.fillRect(0, 0, w, h); c.strokeStyle = "rgba(130,105,75,0.3)"; for (let x = 5; x < w; x += 7) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 2, h); c.stroke(); } // 木目
    const n = [...text].length; c.fillStyle = "#1f1a16"; FA.tategaki(c, [text], w / 2, 8, Math.min(44, (h - 16) / n), 0);
  });
  // 山門の額（扁額）：黒い板に金の字で寺の山号を縦に書く（p.gaku。早雲寺「金湯山」。9.3-07）。字の形・色は創作
  const gakuMat = (text) => texMat("gaku:" + text, 64, 160, (c, w, h) => {
    c.fillStyle = "#231d19"; c.fillRect(0, 0, w, h); c.strokeStyle = "#6b5233"; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
    const n = [...text].length; c.fillStyle = "#d8b663"; FA.tategaki(c, [text], w / 2, 14, Math.min(42, (h - 28) / n), 0);
  });
  // 座敷の障子（幅1.8m分を1枚に描き、横に繰り返す）
  const shojiBand = () => texMat("honjin-shoji", 128, 128, (c, w, h) => {
    c.fillStyle = "#efe7d4"; c.fillRect(0, 0, w, h); c.strokeStyle = "#6a5644"; c.lineWidth = 2;
    for (let x = 0; x <= w; x += w / 6) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let y = 0; y <= h; y += h / 5) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.lineWidth = 6; c.strokeRect(0, 0, w, h); c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke();
  }, { repeat: true });

  // ---------- Blender の部品（4.7-08） ----------
  // 図形の組（遠くから見る形）に、近くで差しかえる Blender の部品の置き方をつける（3d/models.js の E.Models.swap。切りかえは town.js）。
  // SW(組, 部品の名前, 近くの形を作る関数, 距離)。近くの形を作る関数は、組の座標で部品を置いた組を返す（P＝E.Models.place）
  const SW = (far, names, near, d) => E.Models.swap(far, names, near, d), P = (n, o) => E.Models.place(n, o);
  const grp = (...a) => { const g = new THREE.Group(); a.forEach((o) => g.add(o)); return g; };
  // 線 (x0, z0)→(x1, z1) に、長さの向きが x の 0..1m の区切りの部品を並べる（塀・矢来など）。y(ax, az, bx, bz)：区切りを置く高さ。o：place に渡すほか
  function rowOf(out, name, x0, z0, x1, z1, y, o = {}, step = 1) { for (const f of rowFns(name, x0, z0, x1, z1, y, o, step)) out.add(f()); return out; }
  // rowOf と同じ並べ方の、区切り1つずつを置く関数の並び（長い塀を小分けの仕事にするため。E.Models.chunks）
  function rowFns(name, x0, z0, x1, z1, y, o = {}, step = 1) {
    const L = Math.hypot(x1 - x0, z1 - z0), out = []; if (L < 0.05) return out; const [n, l] = E.Models.split(L, step), ry = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i < n; i++) { const ax = x0 + ((x1 - x0) * i) / n, az = z0 + ((z1 - z0) * i) / n, bx = x0 + ((x1 - x0) * (i + 1)) / n, bz = z0 + ((z1 - z0) * (i + 1)) / n;
      out.push(() => P(name, { ...o, x: ax, z: az, y: y(ax, az, bx, bz), ry, sx: (l + (o.over ?? 0.02)) / step })); }
    return out;
  }

  // ---------- 共通の部品 ----------
  // 塀：下は板張り、上は白壁、瓦の笠。4m ごとに区切り、地面の傾きに合わせる
  // 近くは Blender の塀（komono の hei_ue・dodai_hei）を 1m ごとに並べる（区切りごとに高さを地面の高いほうに合わせ、下の板張りは地面まで伸ばす）
  // inset > 0（境内・屋敷のまわりの塀。線の右手が外）：塀のすぐ内がわ（inset m）の地面より低い所に塀がかかるとき（高台の縁）は、塀を内がわの高さに水平に据え、下を石垣で受ける（4.2-04）
  function wallBase(ground, ax, az, bx, bz, inset) {
    const ga = ground(ax, az), gb = ground(bx, bz), hi = Math.max(ga, gb); if (!inset) return { hi, base: hi, lo: Math.min(ga, gb), stone: false };
    const L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L, nz = (bx - ax) / L, at = (k) => [0, 0.5, 1].map((s) => ground(ax + (bx - ax) * s + nx * k, az + (bz - az) * s + nz * k)); // (nx, nz)＝内がわの向き
    const inn = Math.max(...at(inset)), out = at(-0.6), lo = Math.min(ga, gb, ...out), base = inn - hi > 0.2 && inn - hi < 4 ? inn : hi;
    return { hi, base, lo, stone: base - lo > 0.38 };
  }
  function wall(g, ground, x0, z0, x1, z1, inset = 0, ends = [0, 0]) { // ends：石垣を両端で角まで伸ばす（1）か
    const wood = lambert(PALETTE.woodDark), plaster = wallOf("plaster"), cap = lambert(0x4a5058), W = new THREE.Group();
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 4)), alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), segs = [], ux = (x1 - x0) / L, uz = (z1 - z0) / L;
    // 石垣は、塀が水平に続く所（となりと 0.15m 内、はじめから 0.45m 内の高さの、2区切り以上）だけ、その続きの端から端まで同じ高さで築く。坂に沿って下る所は、板張りを地面まで伸ばす
    const bs = Array.from({ length: n }, (_, i) => wallBase(ground, x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n, z0 + ((z1 - z0) * (i + 1)) / n, inset));
    if (inset) for (let i = 0, j; i < n; i = j) { j = i + 1; while (j < n && Math.abs(bs[j].base - bs[j - 1].base) < 0.15 && Math.abs(bs[j].base - bs[i].base) < 0.45) j++;
      const run = bs.slice(i, j), st = j - i > 1 && run.some((v) => v.stone), top = Math.max(...run.map((v) => v.base)); for (const v of run) { v.stone = st; v.base = st ? top : v.hi; } }
    for (let i = 0; i < n; i++) {
      const ax = x0 + ((x1 - x0) * i) / n, az = z0 + ((z1 - z0) * i) / n, bx = x0 + ((x1 - x0) * (i + 1)) / n, bz = z0 + ((z1 - z0) * (i + 1)) / n;
      const B = bs[i], lo = (B.stone ? B.base : B.lo) - 0.15, top = B.base + 2.1, l = L / n + 0.02, cx = (ax + bx) / 2, cz = (az + bz) / 2;
      const add = (t, h, y, mat) => W.add(alongX ? box(l, h, t, mat, cx, y, cz) : box(t, h, l, mat, cx, y, cz));
      const e0 = i === 0 && ends[0] ? 0.37 : 0, e1 = i === n - 1 && ends[1] ? 0.37 : 0; // 石垣の両端（角）
      if (B.stone) { const ll = l + e0 + e1, k = (e1 - e0) / 2, h = B.base - B.lo + 0.3; W.add(box(alongX ? ll : 0.74, h, alongX ? 0.74 : ll, stoneMat(), cx + ux * k, (B.base + B.lo - 0.3) / 2, cz + uz * k)); }
      segs.push([ax, az, bx, bz, B, e0, e1]);
      add(0.24, top - 1.2 - lo, (top - 1.2 + lo) / 2, wood); add(0.22, 1.2, top - 0.6, plaster); add(0.6, 0.12, top + 0.06, cap); add(0.2, 0.1, top + 0.17, cap);
    }
    // 近くの石垣は komono の dodai_mae_ishigaki（1m）。線の右手（外）を向け、塀の面より 0.36m 外へ出す
    const near = ([a, b, c, e, B, e0, e1]) => !B.stone ? rowFns("komono", a, b, c, e, (p, q, r, s) => Math.max(ground(p, q), ground(r, s)), { only: ["hei_ue", "dodai_hei"], ground })
      : [...rowFns("komono", a, b, c, e, () => B.base, { only: ["hei_ue", "dodai_hei"], ground: (x, z) => Math.max(ground(x, z), B.base - 0.1) }),
        ...rowFns("komono", a + uz * 0.36 - ux * e0, b - ux * 0.36 - uz * e0, c + uz * 0.36 + ux * e1, e - ux * 0.36 + uz * e1, () => B.base, { only: ["dodai_mae_ishigaki"], mats: { stone: stoneMat() }, ground: (x, z) => Math.min(ground(x, z), B.lo) })];
    g.add(SW(W, ["komono"], () => E.Models.chunks(segs.flatMap(near)), 80));
  }
  // 敷地を囲む塀（正面は門の所をあける）。hw＝敷地の幅の半分、GW＝門の柱の間の半分
  function enclosure(g, ground, w, d, gx, GW) {
    const hw = w / 2 - 0.15;
    // 線の右手が外になる向き（前は -x → +x、+x のわきは手前 → 奥、裏は +x → -x、-x のわきは奥 → 手前）
    wall(g, ground, -hw, 0.15, gx - GW - 0.2, 0.15, 2.2, [1, 0]); wall(g, ground, gx + GW + 0.2, 0.15, hw, 0.15, 2.2, [0, 1]); wall(g, ground, hw, 0.15, hw, d - 0.15, 2.2, [1, 1]); wall(g, ground, hw, d - 0.15, -hw, d - 0.15, 2.2, [1, 1]); wall(g, ground, -hw, d - 0.15, -hw, 0.15, 2.2, [1, 1]);
  }
  // 門：太い柱2本に冠木、後ろに控柱、瓦の屋根。扉は内へ開けてある
  function gate(g, ground, gx, GW) {
    const wood = lambert(PALETTE.woodDark);
    for (const s of [-1, 1]) {
      const x = gx + s * GW, b = ground(x, 0.15) - 0.1, b2 = ground(x, 1.75) - 0.1;
      g.add(box(0.34, 3.4 - b, 0.34, wood, x, (3.4 + b) / 2, 0.15)); g.add(box(0.22, 2.9 - b2, 0.22, wood, x, (2.9 + b2) / 2, 1.75)); // 柱・控柱
      g.add(box(0.1, 0.14, 1.6, wood, x, 2.75, 0.95));                                                                              // 柱と控柱をつなぐ貫
      g.add(box(0.07, 2.85, 1.75, lambert(0x4a3828), x - s * 0.22, 1.5, 1.1));                                                      // 開けた扉
    }
    g.add(box(GW * 2 + 1.0, 0.34, 0.36, wood, gx, 3.4, 0.15));
    const r = gableRoof(GW * 2 + 1.8, -0.95, 2.05, 3.62, 4.4, roofMat("kawara"), { front: 0.5, back: 0.4, side: 0.1 }); r.position.x = gx - GW - 0.9; g.add(r);
  }
  // 門を、近くでは Blender の門（name：寺の山門 sanmon・本陣の表門 honjin_mon。今の門と同じ置き方・大きさ）に差しかえる形で置く
  function gateS(g, ground, gx, GW, name) { const G = new THREE.Group(); gate(G, ground, gx, GW); g.add(SW(G, [name], () => P(name, { x: gx, ground }))); }
  const gateBlocks = (gx, GW) => [[gx - GW - 0.2, gx - GW + 0.2, 0, 2.0], [gx + GW - 0.2, gx + GW + 0.2, 0, 2.0]];
  const wallBlocks = (w, d, gx, GW) => { const hw = w / 2; return [[-hw, gx - GW - 0.1, 0, 0.3], [gx + GW + 0.1, hw, 0, 0.3], [-hw, -hw + 0.3, 0, d], [hw - 0.3, hw, 0, d], [-hw, hw, d - 0.3, d]]; };
  // 庭の松（幹を少し傾け、平たい葉の塊を3つ）と、広葉樹（幹と丸い葉の塊）
  // 近くは Blender の木（庭の松 ki_niwamatsu・広葉樹 ki_kouyou。5.1-05）に差しかえる（80m）
  // 葉の材質：名前「葉」は Godot の写実で葉の描き方を当てる印（6.5-03）。色ごとに1つ
  const LEAF_MATS = new Map(), LEAF_MAT = (c) => LEAF_MATS.get(c) || LEAF_MATS.set(c, Object.assign(new THREE.MeshLambertMaterial({ color: c }), { name: "葉" })).get(c);
  function pine(g0, tx, ty, tz, s = 1) {
    const g = new THREE.Group(); g0.add(SW(g, ["ki_niwamatsu"], () => P("ki_niwamatsu", { x: tx, y: ty, z: tz, s }), 80));
    const bark = lambert(0x5a4636), leaf = LEAF_MAT(0x3f5f38);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.22 * s, 3.6 * s, 6), bark); t.position.set(tx, ty + 1.8 * s, tz); t.rotation.z = 0.12; g.add(t);
    for (const [dx, dy, dz, r] of [[-0.5, 3.9, 0, 1.5], [0.9, 3.2, 0.4, 1.1], [-0.2, 3.0, -0.9, 1.0]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 4), leaf); m.scale.set(r * s, r * 0.38 * s, r * s); m.position.set(tx + dx * s, ty + dy * s, tz + dz * s); g.add(m); }
  }
  function leafTree(g0, tx, ty, tz, s = 1) {
    const g = new THREE.Group(); g0.add(SW(g, ["ki_kouyou"], () => P("ki_kouyou", { x: tx, y: ty, z: tz, s }), 80));
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.26 * s, 4 * s, 5), lambert(0x5a4a3a)); t.position.set(tx, ty + 2 * s, tz); g.add(t);
    for (const [dx, dy, dz, r] of [[0, 5.0, 0, 2.3], [1.2, 4.2, 0.5, 1.6], [-1.0, 4.0, -0.6, 1.5]]) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), LEAF_MAT(0x4a6a3a)); m.scale.set(r * s, r * 0.85 * s, r * s); m.position.set(tx + dx * s, ty + dy * s, tz + dz * s); g.add(m); }
  }
  // 寄棟の屋根（棟は x の向き）。軒の四角形（x0〜x1・z0〜z1 を over だけ広げる）から、棟（高さ ridge）へ4面で葺く
  function hipRoof(x0, x1, z0, z1, eave, ridge, mat, over = 1.0, capColor = 0x3f454c) {
    const ex0 = x0 - over, ex1 = x1 + over, ez0 = z0 - over, ez1 = z1 + over, zc = (z0 + z1) / 2, inset = Math.min((ex1 - ex0) / 2 - 0.3, (ez1 - ez0) / 2 * 0.85), rx0 = ex0 + inset, rx1 = ex1 - inset;
    const A = [ex0, eave, ez0], B = [ex1, eave, ez0], C = [ex1, eave, ez1], Dd = [ex0, eave, ez1], R0 = [rx0, ridge, zc], R1 = [rx1, ridge, zc];
    const v = [], uv = [], tri = (a, b, c) => { for (const p of [a, b, c]) { v.push(...p); uv.push(p[0] + p[2] * 0.3, p[1] * 1.6 + Math.abs(p[2] - zc)); } };
    tri(A, B, R1); tri(A, R1, R0); tri(C, Dd, R0); tri(C, R0, R1); tri(B, C, R1); tri(Dd, A, R0);
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
    const grp = new THREE.Group(); grp.add(new THREE.Mesh(geo, mat));
    grp.add(box(ex1 - ex0, 0.14, ez1 - ez0, lambert(PALETTE.nokiura), (ex0 + ex1) / 2, eave - 0.07, zc)); // 軒裏（厚みの代わりの板）
    grp.add(box(rx1 - rx0 + 0.5, 0.35, 0.4, lambert(capColor), (rx0 + rx1) / 2, ridge + 0.1, zc));         // 棟
    return grp;
  }

  // ---------- 本陣（武家屋敷も同じ部品。脇本陣（term: 脇本陣）は waki.js） ----------
  // 大名・公家・幕府の役人が泊まる・休む宿。宿場の有力者の屋敷で、ふつうの家には許されない「門」と「玄関（式台）」を構える。
  // 通りに面して塀と表門、門を入ると玄関、その奥に座敷の並ぶ主屋、いちばん奥に殿様の「上段の間」のある棟、裏に土蔵。
  // p.w＝間口(m)、p.d＝奥行(m)、p.sekifuda＝関札の文（泊まる大名の名を書いて門前に立てる札。例「大久保加賀守宿」）
  // p.hiroba_m＝門から主屋の前までの前庭（広場）の奥行（既定 12.5。品川宿の本陣は「広場型」の広場の大きな例。大熊喜邦 250頁）
  const dims = (p) => { const w = p.w || 24, d = p.d || 40, hz0 = p.hiroba_m || 12.5; return { w, d, gx: -w * 0.22, hx0: -w / 2 + 2.5, hx1: w / 2 - 2.5, hz0, hz1: hz0 + 14, bz1: Math.min(d - 4, hz0 + 21.5) }; };
  function honjin(p, ground = () => 0) {
    const g = new THREE.Group(), { w, d, gx, hx0, hx1, hz0, hz1, bz1 } = dims(p);
    const wood = lambert(PALETTE.woodDark), plaster = wallOf("plaster"), kawara = roofMat("kawara"), GW = 1.9, hw = w / 2 - 0.15;
    enclosure(g, ground, w, d, gx, GW); gateS(g, ground, gx, GW, "honjin_mon");
    // 関札：門の脇の高い柱に、泊まる大名の名を書いた札（近くは Blender の柱と板。字の札は今の図形を重ねる）
    if (p.sekifuda) { const x = gx + GW + 1.5, b = ground(x, -0.45) - 0.1;
      g.add(SW(grp(box(0.16, 4.2 - b, 0.16, lambert(PALETTE.wood), x, (4.2 + b) / 2, -0.45), box(0.5, 1.9, 0.06, lambert(0xc8b490), x, 3.15, -0.56), box(0.62, 0.06, 0.2, lambert(PALETTE.woodDark), x, 4.13, -0.56)),
        ["komono"], () => grp(P("komono", { only: ["hashira_sekifuda"], x, z: -0.45, ground }), P("komono", { only: ["sekifuda_ita"], x, ground })), 80));
      g.add(frontPlane(0.44, 1.84, fudaMat(p.sekifuda), x, 3.15, -0.595)); }
    // 主屋まわり（玄関・主屋・奥の棟）は1つの高さに据え、地面が低い所は石の基礎で埋める
    const hs = [[hx0, hz0], [hx1, hz0], [hx1, bz1], [hx0, bz1], [gx, hz0 - 3.8]].map(([x, z]) => ground(x, z));
    const hy = Math.min(2.5, Math.max(0, ...hs)), lowest = Math.min(0, ...hs), H = new THREE.Group(); H.position.y = hy; g.add(H);
    const W = hx1 - hx0, cx = (hx0 + hx1) / 2, Dm = hz1 - hz0, EAVE = 3.5;
    if (hy - lowest > 0.05) H.add(box(W + 0.4, hy - lowest + 0.3, bz1 - hz0 + 0.4, stoneMat(), cx, -(hy - lowest + 0.3) / 2 + 0.02, (hz0 + bz1) / 2));
    // 主屋：白壁に腰板、通りがわは縁側の障子。主屋と奥の棟（下）は OM の組に入れ、近くは Blender の主屋（honjin_omoya。5.1-05）に差しかえる
    const OM = new THREE.Group();
    OM.add(box(W - 0.1, EAVE, Dm - 0.1, plaster, cx, EAVE / 2, (hz0 + hz1) / 2));
    OM.add(frontPlane(W - 0.2, 0.75, wallOf("wood"), cx, 0.375, hz0 + 0.03)); OM.add(box(W - 0.1, 0.5, 1.0, lambert(PALETTE.floor), cx, 0.25, hz0 - 0.45)); // 腰板・濡れ縁
    OM.add(frontPlane(W - 1.2, 1.8, shojiBand(), cx, 0.75 + 0.9, hz0 + 0.025, Math.max(1, Math.round((W - 1.2) / 1.8))));
    OM.add(box(W - 0.1, 0.16, 0.14, wood, cx, 2.63, hz0 + 0.02));
    { const r = gableRoof(W, hz0, hz1, EAVE, EAVE + 0.48 * Dm / 2, kawara, { front: 1.3, back: 0.8, side: 0.7 }); r.position.x = hx0; OM.add(r); }
    OM.add(box(W + 1.6, 0.5, 0.6, lambert(0x3f454c), cx, EAVE + 0.48 * Dm / 2 + 0.2, (hz0 + hz1) / 2)); // 厚い棟
    // 縁側の柱（軒を支える）。地面が主屋より低い所は、床より下の分（束）を、近くの形でも出るよう OM の外に置く
    for (let x = hx0 + 0.2; x <= hx1 - 0.1; x += (W - 0.4) / Math.round(W / 3.6)) { const gl = Math.min(0, ground(x, hz0 - 0.9) - hy); OM.add(box(0.16, 2.9, 0.16, wood, x, 1.45, hz0 - 0.9)); if (gl < -0.05) H.add(box(0.16, -gl + 0.05, 0.16, wood, x, gl / 2 + 0.025, hz0 - 0.9)); }
    // 玄関（式台）：主屋の前に突き出た、切妻を正面に向けた入口。低い板敷き（式台）から上がる
    // 近くは Blender の玄関（honjin_genkan。原点は x=gx+4.5・z=hz0・主屋の床の高さ）
    const pz0 = hz0 - 3.6, GK = new THREE.Group(), gH = (x, z) => ground(x, z) - hy;
    GK.add(box(4.2, 0.4, 3.4, lambert(PALETTE.floor), gx + 4.5, 0.2, hz0 - 1.8)); GK.add(box(3.0, 0.2, 0.9, lambert(PALETTE.floor), gx + 4.5, 0.1, pz0 - 0.3)); // 式台
    for (const s of [-1, 1]) GK.add(box(0.2, 3.0, 0.2, wood, gx + 4.5 + s * 2.0, 1.5, pz0 + 0.15));
    GK.add(box(4.4, 0.22, 0.2, wood, gx + 4.5, 2.9, pz0 + 0.15));
    GK.add(frontPlane(3.6, 1.8, shojiBand(), gx + 4.5, 0.4 + 0.9, hz0 + 0.02, 2));
    { const r = gableRoof(3.9, -2.5, 2.5, 3.0, 4.05, kawara, { front: 0.5, back: 0.5, side: 0.55 }); r.rotation.y = Math.PI / 2; r.position.set(gx + 4.5, 0, hz0 + 0.3); GK.add(r); } // 妻（三角の壁）が正面を向く
    H.add(SW(GK, ["honjin_genkan"], () => P("honjin_genkan", { x: gx + 4.5, z: hz0, ground: gH })));
    // 中ノ口（p.nakanokuchi）：玄関の脇の、家の者・役人が出入りする小さな玄関（品川宿の本陣。武家屋敷の形を取り入れた。大熊喜邦 250頁）。形は創作
    if (p.nakanokuchi) { const nx = gx + 9.2;
      H.add(box(2.4, 0.3, 1.6, lambert(PALETTE.floor), nx, 0.15, hz0 - 0.8));
      for (const s of [-1, 1]) H.add(box(0.16, 2.5, 0.16, wood, nx + s * 1.15, 1.25, hz0 - 1.7));
      H.add(box(2.5, 0.18, 0.16, wood, nx, 2.45, hz0 - 1.7));
      H.add(frontPlane(2.1, 1.8, shojiBand(), nx, 0.3 + 0.9, hz0 + 0.035, 1));
      const r = gableRoof(2.2, -1.45, 1.45, 2.6, 3.25, kawara, { front: 0.3, back: 0.3, side: 0.35 }); r.rotation.y = Math.PI / 2; r.position.set(nx, 0, hz0 + 0.3); H.add(r); }
    // 奥の棟（上段の間）：主屋の後ろの右半分
    const bx0 = cx - 1, bw = hx1 - bx0, Db = bz1 - hz1;
    OM.add(box(bw - 0.1, 3.2, Db, plaster, bx0 + bw / 2, 1.6, hz1 + Db / 2));
    { const r = gableRoof(bw, hz1, bz1, 3.2, 3.2 + 0.48 * Db / 2, kawara, { front: 0, back: 0.7, side: 0.6 }); r.position.x = bx0; OM.add(r); }
    H.add(SW(OM, ["honjin_omoya"], () => P("honjin_omoya", { x: cx, z: hz0, sx: W / 19, sz: (bz1 - hz0) / 21.5, ground: gH }), 120));
    // 土蔵（裏の左の隅）
    { const k = E.Machiya.build({ kind: "dozo", F: 5.5, D: 7, lod: "high" }), kx = -w / 2 + 1.8, kz = d - 9.5; k.position.set(kx, Math.max(ground(kx, kz), ground(kx + 5.5, kz + 7)), kz); g.add(k); }
    // 前庭の松（門を入って左）。庭（p.niwa）のあるときは門の近くへ
    { const tx = p.niwa ? NIWA.pine[0] : Math.min(hw - 3.5, gx + 13), tz = p.niwa ? NIWA.pine[1] : 6.2; pine(g, tx, ground(tx, tz), tz); }
    if (p.niwa) niwa(g, ground, w);
    for (const [x, z, s] of yashikiPines(p)) pine(g, x, ground(x, z), z, s); // 武家屋敷に足す松（6.5-03）
    return g;
  }
  // 武家屋敷（切絵図の町の屋敷。term「武家屋敷」）に足す松（6.5-03。創作）：前庭の右の隅と、主屋の裏の庭（土蔵と奥の棟の間）。塀の上に枝が見える高さ
  const yashikiPines = (p) => { if (p.term !== "武家屋敷") return []; const { w, d, hz1, bz1 } = dims(p), cx = (-w / 2 + 2.5 + w / 2 - 2.5) / 2, out = [[w / 2 - 3, 3.4, 1.25]];
    const bx = (-w / 2 + 7.3 + cx - 1) / 2; if (cx - 1 - (-w / 2 + 7.3) >= 4.5 && d - 2.5 - (hz1 + 1.5) >= 3) out.push([bx, Math.min(d - 3, (hz1 + 1.5 + d - 2.5) / 2), 1.35]); return out; };
  // 庭（p.niwa：茶屋本陣の滝と池の庭。畑宿の茗荷屋。9.3-07）：前庭の右（門を入って右手、座敷の縁側から見える所）に、池と、右の塀ぎわの石組みから落ちる滝。
  // 茗荷屋の庭が「山の水を滝から池に落とす庭」だったこと（今の旧茗荷屋庭園の案内）による。場所・大きさ・石の並び・石灯籠は創作。池の水面は、まわりの地面の高いほう＋5cm（下は土の台で埋める）
  const NIWA = { c: [6.4, 6.6], r: [2.9, 3.4], pine: [3.6, 2.4] };
  function niwa(g, ground, w) {
    const [cx, cz] = NIWA.c, [rx, rz] = NIWA.r, rim = [], N = 22, stone = lambert(0x7d786f), dark = lambert(0x5f5a52);
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; rim.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]); }
    const yw = Math.max(...rim.map(([x, z]) => ground(x, z))) + 0.05, lo = Math.min(...rim.map(([x, z]) => ground(x, z))) - 0.1;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, yw - 0.02 - lo, 24), lambert(0x5a4c38)); base.scale.set(rx, 1, rz); base.position.set(cx, (yw - 0.02 + lo) / 2, cz); g.add(base); // 池の下の土の台
    const water = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x4d6f78 })); water.scale.set(rx - 0.1, 1, rz - 0.1); water.position.set(cx, yw, cz); g.add(water);
    rim.forEach(([x, z], i) => { const s = 0.26 + ((i * 37) % 7) * 0.035, m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), i % 3 ? stone : dark); m.scale.set(1.2, 0.6, 1); m.rotation.y = i * 1.3; m.position.set(x, yw + 0.04, z); g.add(m); }); // 池の縁の石
    // 滝：右の塀ぎわに石を積み、上から池へ水を落とす（高さ 1.9m ほど）
    const fx = w / 2 - 1.1, fz = cz, gy = ground(fx, fz);
    for (const [dx, dy, dz, s] of [[0.2, 0.45, -0.6, 0.75], [0.1, 0.5, 0.65, 0.7], [0.3, 1.15, -0.2, 0.65], [0.35, 1.25, 0.45, 0.55], [0.45, 1.75, 0.05, 0.5], [-0.25, 0.3, -1.2, 0.5], [-0.3, 0.28, 1.25, 0.48]]) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), dx > 0.25 ? dark : stone); m.scale.set(1, 0.85, 1.1); m.rotation.set(dz, dx * 3, 0); m.position.set(fx + dx, Math.max(gy, yw) + dy, fz + dz); g.add(m); }
    const top = Math.max(gy, yw) + 1.95, fall = new THREE.Mesh(new THREE.BoxGeometry(0.05, top - yw, 0.42), new THREE.MeshLambertMaterial({ color: 0xdfe8e6 })); fall.position.set(fx - 0.45, (top + yw) / 2, fz); g.add(fall); // 落ちる水
    const foam = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 4), new THREE.MeshLambertMaterial({ color: 0xe8efed })); foam.scale.set(1, 0.12, 1.2); foam.position.set(fx - 0.7, yw + 0.02, fz); g.add(foam); // しぶき
    // 石灯籠（池の手前の左）
    { const x = cx - rx - 0.6, z = cz + rz * 0.5, b = ground(x, z), gl = lambert(0x8a857b);
      for (const [sx, sy, y] of [[0.5, 0.15, 0.08], [0.18, 0.7, 0.5], [0.4, 0.12, 0.9], [0.32, 0.34, 1.13], [0.62, 0.12, 1.36], [0.12, 0.14, 1.49]]) g.add(box(sx, sy, sx, gl, x, b + y, z)); }
  }
  FA.kinds.honjin = honjin;
  FA.blockOf.honjin = (p) => { const { w, d, gx, hx0, hx1, hz0, hz1, bz1 } = dims(p), hw = w / 2, cx = (hx0 + hx1) / 2;
    return [...wallBlocks(w, d, gx, 1.9), ...gateBlocks(gx, 1.9),
      [hx0, hx1, hz0 - 0.95, hz1], [gx + 2.4, gx + 6.6, hz0 - 3.5, hz0], [cx - 1, hx1, hz1, bz1], [-hw + 1.8, -hw + 7.3, d - 9.5, d - 2.5], // 主屋・玄関・奥の棟・土蔵
      ...(p.niwa ? [[NIWA.pine[0] - 0.3, NIWA.pine[0] + 0.3, NIWA.pine[1] - 0.3, NIWA.pine[1] + 0.3], [NIWA.c[0] - NIWA.r[0] + 0.2, w / 2 - 0.3, NIWA.c[1] - NIWA.r[1] + 0.3, NIWA.c[1] + NIWA.r[1] - 0.3], [NIWA.c[0] - NIWA.r[0] - 0.9, NIWA.c[0] - NIWA.r[0] - 0.3, NIWA.c[1] + NIWA.r[1] * 0.5 - 0.3, NIWA.c[1] + NIWA.r[1] * 0.5 + 0.3]] : /* 松・池と滝・石灯籠 */ [[Math.min(hw - 3.5, gx + 13) - 0.3, Math.min(hw - 3.5, gx + 13) + 0.3, 5.9, 6.5]]), ...(p.sekifuda ? [[gx + 3.2, gx + 3.6, -0.6, -0.3]] : []),
      ...(p.nakanokuchi ? [[gx + 7.95, gx + 10.45, hz0 - 1.8, hz0]] : []), ...yashikiPines(p).map(([x, z]) => [x - 0.3, x + 0.3, z - 0.3, z + 0.3])]; };
  FA.gloss.honjin = (p) => [p.term || "本陣", 8, (p.w || 24) / 2 + 1, 13, p.name];

  // ---------- 見附 ----------
  // 宿場の出入口。道の両側に石垣で固めた土居（どい）を築き、上に竹の柵（矢来）を結う。ここから内が宿場。
  // 道のまん中に置き、x が道を横切る向き。p.span_m＝道幅、p.text＝傍示杭（ぼうじぐい）の文（例「是より西 大磯宿」）
  function mitsuke(p, ground = () => 0) {
    const g = new THREE.Group(), half = (p.span_m || 6) / 2 + 0.2, L = p.doi_len_m || 3.6, stone = stoneMat(), take = lambert(0x9a9a5a); // p.doi_len_m＝土居の長さ（道から外へ。既定 3.6＝2間。品川宿の江戸方は6間）
    // 近くは Blender の土居（mitsuke_doi。片側の形。両側に同じものを置く。高さはその土居の足もとの地面の高いほう）
    for (const s of [-1, 1]) {
      const xc = s * (half + L / 2), b = Math.min(ground(s * half, 0), ground(s * (half + L), 0)) - 0.2, top = Math.max(ground(s * half, 0), ground(s * (half + L), 0)) + 1.6, F = new THREE.Group();
      F.add(box(L, top - 0.6 - b, 1.9, stone, xc, (top - 0.6 + b) / 2, 0)); F.add(box(L - 0.3, 0.6, 1.5, stone, xc, top - 0.3, 0)); // 石垣（下の段・上の段）
      F.add(box(L - 0.5, 0.12, 1.2, lambert(0x8a9a5a), xc, top + 0.05, 0));                                                      // 上の芝
      for (let x = -L / 2 + 0.35; x <= L / 2 - 0.3; x += 0.3) F.add(box(0.05, 1.3, 0.05, take, xc + x, top + 0.7, 0));              // 矢来：竹を並べて
      for (const y of [0.4, 1.0]) F.add(box(L - 0.5, 0.05, 0.07, take, xc, top + y, 0));                                           // 横に結ぶ
      g.add(L === 3.6 ? SW(F, ["mitsuke_doi"], () => P("mitsuke_doi", { x: xc, y: top - 1.6, ground })) : F); // Blender の土居は 2間の形だけ
    }
    if (p.text) { // 傍示杭：宿場の境を示す木の杭（近くは Blender の杭 boji。字の札は今の図形を重ねる）
      const x = -(half + 0.9), z = -1.9, b = ground(x, z) - 0.1, m = fudaMat(p.text);
      g.add(SW(grp(box(0.26, 3.3 - b, 0.26, lambert(0xc8b490), x, (3.3 + b) / 2, z), box(0.34, 0.08, 0.34, lambert(PALETTE.woodDark), x, 3.32, z)), ["boji"], () => P("boji", { x, z, ground }), 80));
      g.add(frontPlane(0.24, 2.4, m, x, 2.0, z - 0.135)); { const q = frontPlane(0.24, 2.4, m, x, 2.0, z + 0.135); q.rotation.y = 0; g.add(q); }
    }
    return g;
  }
  FA.kinds.mitsuke = mitsuke;
  FA.blockOf.mitsuke = (p) => { const half = (p.span_m || 6) / 2 + 0.2, L = p.doi_len_m || 3.6; return [[-half - L, -half, -0.95, 0.95], [half, half + L, -0.95, 0.95], ...(p.text ? [[-half - 1.05, -half - 0.75, -2.05, -1.75]] : [])]; };
  FA.gloss.mitsuke = (p) => ["見附", 3.5, (p.span_m || 6) / 2 + 4, 0, p.name];

  // ---------- 高台の境内の石垣と石段 ----------
  // 参道（境内の正面 z=0 から道の端 z=-p.setback_m まで）の地面の高さを測り、歩く面（石段）の高さを決める。
  // 境内の高さから道の方へ下り、勾配 0.66（約33度）より急には下らない。地面より下には潜らない（地面がゆるい所は、地面そのものが参道）。
  // 地面より高くなる所は石を積んで段にし、両わきに石垣を立てる。前は道の端までの高さの差だけで段を置いたので、参道の途中が上り坂だと段が地面に埋まった
  // RISE：1段の高さの下限。勾配いっぱい（0.66）の所では1段 約16cm・踏み面 25cm になる
  // （前は 0.2 で、刻み 0.25m の2つ分＝1段 33cm・踏み面 50cm の大きな段になっていた。歩くと膝より高い段が目の前に迫って見えた）
  const STEP = 0.25, SLOPE = 0.66, RISE = 0.15;
  // gz(x, z)：地面の高さ。参道の幅（まん中と両端 ±1.4m）の高いほうを g、低いほうを lo にとる（斜面を横切る参道で、段の片側が地面に埋もれないように）。
  // gz.mesh(x, z)：あれば、画面に描く地面（粗い三角形。E.groundMeshY）の高さ。計算上の地面（E.elevLocal）より所々高く、前はそこで石段が土に埋まって切れ、下の段が離れて見えた（4.2-03）
  // 返す s[i] は z = -i*STEP の歩く面の高さ
  function stairProfile(gz, L, top) {
    const n = Math.ceil(L / STEP), g = [], lo = [], c = [], sv = [];
    for (let i = 0; i <= n; i++) { const h = [-1.4, 0, 1.4].map((x) => gz(x, -i * STEP)), m = gz.mesh ? Math.max(...[-1.5, -0.75, 0, 0.75, 1.5].map((x) => gz.mesh(x, -i * STEP))) : -Infinity; g.push(Math.max(...h, m)); lo.push(Math.min(...h)); c.push(h[1]); sv.push(i ? Math.max(g[i], sv[i - 1] - SLOPE * STEP) : Math.max(top, g[0])); }
    return { n, g, lo, c, s: sv, rise: Math.max(top, ...[-1.4, 0, 1.4].map((x) => gz(x, 0))) - Math.max(...[-1.4, 0, 1.4].map((x) => gz(x, -n * STEP))) }; // rise：境内と道の端の高さの差（計算上の地面で。石段を付けるかの判定）
  }
  // 段の割り付け：上（境内）から RISE 以上下るごとに1段。{ i0, i：刻みの範囲（z = -i0*STEP 〜 -i*STEP）, y：踏み面の高さ, put：石を置くか }
  // 石は、地面より高い所か、急な所（勾配 0.12 より急）だけに置く。terrace()（描く）と E.stairDecks（歩く高さ）が同じ割り付けを使う
  function stairSteps(pr) {
    // 踏み面の高さ＝その範囲のいちばん高い所（道の方へ下る途中でゆるく盛り上がる所があると、前は石が土に埋まって切れて見えた。品川神社。4.2-03）
    const out = []; let y0 = pr.s[0], yc = y0, i0 = 0;
    for (let i = 1; i <= pr.n; i++) {
      if (pr.s[i] > yc - RISE && pr.s[i] < y0 + RISE && i < pr.n) { yc = Math.max(yc, pr.s[i]); continue; }
      const above = yc - Math.max(...pr.g.slice(i0, i + 1)), steep = Math.abs(pr.s[i0] - pr.s[i]) / ((i - i0) * STEP) > 0.12;
      // 参道のまん中の地面が段の面より 0.1m 以上低い所（参道が窪みを通る所）にも石を置く。置かないと、歩く足もと（まん中の地面）が下がり、次の段との間に大きな段ができた（高輪の東禅寺で 0.51m。2026-11-21 確かめの歩き walktest で見つけた）
      const dip = yc - Math.min(...pr.c.slice(i0, i + 1)) > 0.1;
      out.push({ i0, i, y: yc, put: above > 0.03 || steep || dip });
      y0 = yc = pr.s[i]; i0 = i;
    }
    // 上下を石にはさまれた、石を置かない段にも置く（とびとびにならないように）
    const last = out.reduce((a, v, k) => (v.put ? k : a), -1); for (let k = 0; k < last; k++) out[k].put = true;
    return out;
  }
  const sideWallAt = (pr, i) => Math.max(pr.s[i], pr.s[i + 1]) - Math.min(pr.lo[i], pr.lo[i + 1]) >= 0.4;
  // 境内の正面の石垣の区間（sd＝左右）：石段のわきから、前の地面が境内より 0.6m 以上低い所のいちばん外まで
  function frontWallSegs(ground, top, w, sd) {
    const segs = []; for (let x = 2.1; x < w / 2 - 0.01; x += 2) { const x1 = Math.min(w / 2, x + 2); segs.push([x, x1, Math.min(ground(sd * x, -1.5), ground(sd * x1, -1.5), ground(sd * x, -0.6), ground(sd * x1, -0.6))]); }
    let last = -1; segs.forEach((v, i) => { if (v[2] < top - 0.6) last = i; }); return segs.slice(0, last + 1);
  }
  // 近くは Blender の石段（komono の dodai_ishidan。段の踏み面の長さに伸ばす）（長い踏み面は dodai_ishidatami）・正面の石垣（dodai_mae_ishigaki。1m ずつ）。
  // どれも上の端を今の図形と同じ高さに置き、下を地面まで伸ばす
  // わきの石垣の材質（傾いた形は面の向きが左右で変わるので両面）
  const stone2 = () => { const m = stoneMat(); if (!m.map) return lambert(PALETTE.stone, { side: THREE.DoubleSide }); return (stone2.m = stone2.m || Object.assign(m.clone(), { side: THREE.DoubleSide })); };
  function terrace(g, p, ground, w) {
    const L = p.setback_m || 0; if (L < 4) return;
    const top = ground(0, 3), pr = stairProfile(ground, L, top), st = stoneMat(), kiri = lambert(0x524f49), SW_ = 3.0, T = new THREE.Group(), near = [];
    if (pr.rise < 1.0) return; // 境内が道の端より 1m 以上高いときだけ（低い・同じくらいの境内に石段を置くと、参道の小さな起伏に段がばらばらに付く）
    // 段：上から、RISE 以上ずつ下る（stairSteps）。地面より高い所か、急な所だけ石を置く
    // 参道が橋を渡る所（保土ヶ谷の大蓮寺の小橋など）には置かない：段を、橋にかからない範囲に分ける
    const parts = []; for (const v of stairSteps(pr)) { if (!v.put) continue; let a = null;
      for (let k = v.i0; k <= v.i; k++) { const ok = k < v.i && !ground.onDeck?.(0, -(k + 0.5) * STEP); if (ok && a === null) a = k; if (!ok && a !== null) { parts.push({ i0: a, i: k, y: v.y }); a = null; } } }
    for (const { i0, i, y } of parts) {
      const za = -i0 * STEP, zb = -i * STEP, gmin = Math.min(...pr.lo.slice(i0, i + 1));
      // 上の面は踏み面の高さより 1.5cm 上げる（段のいちばん奥で、地面が同じ高さでちらついて見えたため）
      const Y = y + 0.015, gm = (x, z) => Math.min(ground(x, z), gmin), dp = za - zb;
      T.add(box(SW_, Y - gmin + 0.3, dp + 0.02, kiri, 0, (Y + gmin - 0.3) / 2, (za + zb) / 2));
      // 踏み面が 0.7m より長い所は、縁の石（0.35m）と石畳（1m ほどずつ）にする（前は長い1枚の板に見えた）
      if (dp <= 0.7) { near.push(() => P("komono", { only: ["dodai_ishidan"], y: Y, z: (za + zb) / 2, sz: (dp + 0.02) / 0.25, ground: gm })); continue; }
      near.push(() => P("komono", { only: ["dodai_ishidan"], y: Y, z: zb + 0.175, sz: 0.37 / 0.25, ground: gm }));
      const z0 = zb + 0.36, nn = Math.max(1, Math.round(za - z0)), ll = (za - z0) / nn;
      for (let k = 0; k < nn; k++) near.push(() => P("komono", { only: ["dodai_ishidatami"], y: Y, z: z0 + ll * k, sz: ll + 0.005, ground: gm })); }
    // 両わきの石垣：歩く面が地面より 0.4m 以上高い所（sideWallAt。当たりも同じ所だけ）。上の端は石段の勾配に沿って傾け、切石（天端石）をのせる。
    // 近くも遠くも同じ形（前は 1m ごとの箱で、上の端が段々になり、柱が並んでいるように見えた。4.2-03）
    { const V = { st: [], cap: [] }, UV = [], X0 = 1.52, X1 = 2.08, CAP = 0.12, top = (i) => pr.s[i] + 0.5;
      const add = (k, a, b, c, e) => { V[k].push(...a, ...b, ...c, ...a, ...c, ...e); if (k === "st") for (const p of [a, b, c, a, c, e]) UV.push(p[2] + p[0], p[1]); };
      for (let i = 0; i < pr.n; i++) { if (!sideWallAt(pr, i)) continue;
        const za = -i * STEP, zb = za - STEP, ya = top(i), yb = top(i + 1), first = i === 0 || !sideWallAt(pr, i - 1), last = i === pr.n - 1 || !sideWallAt(pr, i + 1);
        for (const sd of [-1, 1]) { const p = (x, y, z) => [sd * x, y, z], a0 = X0 - 0.05, a1 = X1 + 0.06;
          const lo = Math.min(ground(sd * 1.8, za), ground(sd * 1.8, zb), ground(sd * 2.2, (za + zb) / 2), pr.lo[i], pr.lo[i + 1]) - 0.3;
          for (const x of [X0, X1]) add("st", p(x, lo, za), p(x, ya - CAP, za), p(x, yb - CAP, zb), p(x, lo, zb));
          add("cap", p(a0, ya, za), p(a1, ya, za), p(a1, yb, zb), p(a0, yb, zb));
          for (const x of [a0, a1]) add("cap", p(x, ya - CAP, za), p(x, ya, za), p(x, yb, zb), p(x, yb - CAP, zb));
          for (const [on, y, z] of [[first, ya, za], [last, yb, zb]]) if (on) { add("st", p(X0, lo, z), p(X0, y - CAP, z), p(X1, y - CAP, z), p(X1, lo, z)); add("cap", p(a0, y - CAP, z), p(a0, y, z), p(a1, y, z), p(a1, y - CAP, z)); } } }
      const mesh = (k, m) => { if (!V[k].length) return; const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute(V[k], 3)); q.setAttribute("uv", new THREE.Float32BufferAttribute(k === "st" ? UV : V[k].filter((_, n) => n % 3 !== 1), 2)); q.computeVertexNormals(); g.add(new THREE.Mesh(q, m)); };
      if (!g.list) { mesh("st", stone2()); mesh("cap", lambert(0x524f49, { side: THREE.DoubleSide })); } } // g.list：点検の道具（check_walk.mjs）は箱だけを数える
    // 境内の正面の石垣：前の地面が境内より 0.6m 以上低い所だけ
    // （石段のわきから、前の地面が低い所のいちばん外まで切れ目なく築く。とびとびだと石の塊が浮いて見えるため）
    for (const sd of [-1, 1]) for (const [x, x1, lo0] of frontWallSegs(ground, top, w, sd)) { const lo = Math.min(lo0, top) - 0.3; T.add(box(x1 - x + 0.02, top + 0.4 - lo, 0.9, st, sd * (x + x1) / 2, (top + 0.4 + lo) / 2, -0.1));
      const a = sd < 0 ? -x1 : x, b = sd < 0 ? -x : x1; near.push(() => rowOf(new THREE.Group(), "komono", a, -0.55, b, -0.55, () => top + 0.4, { only: ["dodai_mae_ishigaki"], mats: { stone: stoneMat() }, ground: (xx, zz) => Math.min(ground(xx, zz), lo + 0.15) })); }
    if (T.children.length) g.add(SW(T, ["komono"], () => grp(...near.map((f) => f())), 80));
  }
  FA.terrace = terrace;
  // 石段の足場（walk.js が足もとの高さに使う。形は橋板と同じ：始点 A・向き u・長さ L・幅 w・高さ yAt(t)）。部品と同じ高さの決め方
  // 読み込みのときに1回と、地面を作ったあと（E.groundMeshY ができてから。main.js）にもう1回作る
  E.stairDecks = [];
  E.buildStairDecks = () => { E.stairDecks.length = 0;
  for (const f of D?.facilities?.features || []) { const p = f.properties, L = p.setback_m || 0; if (L < 4 || !["tera", "jinja", "honjin", "iori", "yugyoji"].includes(p.kind)) continue;
    const [cx, cz] = E.toLocal(...f.geometry.coordinates), rot = -(p.bearing || 0) * Math.PI / 180, cs = Math.cos(rot), sn = Math.sin(rot), at = (lx, lz) => [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs];
    const gz = (x, z) => E.elevLocal(...at(x, z)); if (E.groundMeshY) gz.mesh = (x, z) => E.groundMeshY(...at(x, z)); const pr = stairProfile(gz, L, gz(0, 3)); if (pr.rise < 1.0) continue; // terrace() と同じ：境内が道の端より 1m 以上高いときだけ
    // 当たり：石垣を積んだ所だけ（両わきは z の区間ごと、正面は x の区間ごと）。p に覚えておき、terraceBlocks で使う
    const gr = (x, z) => E.elevLocal(...at(x, z)) - E.elevLocal(cx, cz), top = E.elevLocal(...at(0, 3)) - E.elevLocal(cx, cz), blk = [];
    for (let i = 0; i < pr.n; i++) if (sideWallAt(pr, i)) { const z0 = -(i + 1) * STEP, z1 = -i * STEP, last = blk.at(-1); if (last && last[4] === "side" && Math.abs(last[2] - z1) < 0.01) last[2] = z0; else blk.push([0, 0, z0, z1, "side"]); }
    const rects = blk.flatMap(([, , z0, z1]) => [[-2.1, -1.5, z0, z1], [1.5, 2.1, z0, z1]]);
    for (const sd of [-1, 1]) for (const [x, x1] of frontWallSegs(gr, top, p.w || 20, sd)) rects.push(sd < 0 ? [-x1, -x, -0.55, 0.35] : [x, x1, -0.55, 0.35]);
    p._terraceBlocks = rects;
    // 足場の高さ＝その所の段の踏み面（描いた石の上面）。石を置かない所は null（地面を歩く）。
    // 前は割り付けの線（s）をなめらかにつないだ高さで、踏み面より最大 1段分（33cm）低く、足が段に埋まっていた。
    // また「歩く面が地面（3点の高いほう）より高い所があるときだけ」足場を作っていたので、参道が斜面を横切る石段（保土ヶ谷の大蓮寺など）では
    // 足場がなく、まん中の地面（段より最大 0.3m 低い）を歩いていた。石を置く段が1つでもあれば足場を作る
    const steps = stairSteps(pr); if (!steps.some((v) => v.put)) continue;
    const tread = new Array(pr.n).fill(null); for (const v of steps) if (v.put) for (let k = v.i0; k < v.i; k++) tread[k] = v.y;
    // 足場の長さは段の割り付けの長さ（pr.n 刻み）。奥行 L が刻み 0.25m の倍数でないとき（門の位置 gate_ll で決めた寺）、いちばん下の段が L より最大 0.25m 道へはみ出し、
    // そこが足場の外で足が段に埋まった（箱根の本迹寺で 0.27m。9.3-02 の check_walk で見つけた）
    const LL = pr.n * STEP, A = at(0, -LL), B = at(0, 0);
    E.stairDecks.push({ A, ux: (B[0] - A[0]) / LL, uz: (B[1] - A[1]) / LL, L: LL, w: 2.8, T: 0, yAt: (t) => tread[Math.max(0, Math.min(pr.n - 1, Math.floor((1 - t) * LL / STEP)))] }); } };
  E.buildStairDecks();
  // 石段の両わきの当たり（参道の両わき）
  const terraceBlocks = (p) => p._terraceBlocks || [];

  // ---------- 寺 ----------
  // 塀と山門、奥に本堂（寄棟の大屋根、正面に向拝）、左手前に鐘楼。p.w・p.d＝境内の間口・奥行(m)
  // 本堂：幅14m・奥行11m。正面（向拝の前）は門から 8m 以上奥に置く（境内が浅いと向拝が門をふさぎ、入れなかった。神奈川の三宝寺。境内は 26m 以上にする＝check_scene の「浅い寺」）
  // 鐘楼（bx, bz）・庭の松（pine）・広葉樹（tree）の位置。本堂の正面が門に近い狭い境内（hz0 < 10.9。奥行 29m 未満）では、
  // 決まった位置だと本堂の軒（正面は hz0−1.7、裏は hz0+11+1.7、左右 ±8.7）に木と鐘楼が重なる（神奈川の三宝寺）。
  // 狭い境内では、松は門の右手前、広葉樹は本堂の裏へ寄せ、鐘楼は置かない（門と本堂の間 約4m に、鐘楼〈屋根 約4.2m 四方〉の入る広さがない。bz = null）。
  // 奥行 29m 以上の寺は前のまま
  const teraDims = (p) => { const w = p.w || 30, d = p.d || 40, hz0 = Math.max(8, d - 18), hd = 11, tight = hz0 < 10.9;
    return { w, d, hz0, hw: 7, hd, bx: -w / 2 + 5.5, bz: tight ? null : 8.5,
      pine: tight ? [w / 2 - 2.5, Math.max(2.6, hz0 - 4.0)] : [w / 2 - 5, 7], tree: tight ? [w / 2 - 4, Math.min(d - 1.8, hz0 + hd + 4.7)] : [w / 2 - 4, d - 6],
      // 足す松（6.5-03。創作）：門を入って左の塀ぎわと、本堂の裏の左（本堂の軒から 3m 以上あくときだけ）。[x, z, 大きさ]
      more: [[-w / 2 + 2.6, 4.2, 1.0], ...(d - 3.0 >= hz0 + hd + 3.2 ? [[-w / 2 + 4, d - 3.0, 1.1]] : [])] }; };
  function tera(p, ground = () => 0) {
    const g = new THREE.Group(), { w, d, hz0, hw, hd, bx, bz, pine: pp, tree: tp } = teraDims(p), wood = lambert(PALETTE.woodDark), GW = 1.7;
    enclosure(g, ground, w, d, 0, GW);
    // 山門：この図形の門は遠くから見る形。近くでは town.js が Blender で作った山門（sanmon.glb。3d/models.js）に差しかえる（4.7-03）
    gateS(g, ground, 0, GW, "sanmon");
    if (p.gaku) { g.add(box(0.74, 1.12, 0.07, lambert(0x3b2f26), 0, 2.98, -0.1)); g.add(frontPlane(0.6, 0.98, gakuMat(p.gaku), 0, 2.98, -0.14)); } // 山門の額（冠木の下の前に掛ける。近くの Blender の山門でも見えるよう、差しかえの外に置く）
    // 本堂（H の組）：近くは Blender の本堂（tera_hondo。原点は x=0・z=hz0・据える高さ hy）。距離は大きな建物なので 200m
    const hs = [[-hw, hz0], [hw, hz0], [hw, hz0 + hd], [-hw, hz0 + hd]].map(([x, z]) => ground(x, z)), hy = Math.min(2.5, Math.max(0, ...hs)), lowest = Math.min(0, ...hs);
    const H = new THREE.Group(); H.position.y = hy; g.add(SW(H, ["tera_hondo"], () => P("tera_hondo", { z: hz0, ground: (x, z) => ground(x, z) - hy }), 200));
    H.add(box(hw * 2 + 2.4, hy - lowest + 0.9, hd + 2.4, stoneMat(), 0, (0.9 - (hy - lowest)) / 2, hz0 + hd / 2));           // 基壇（石の台）
    H.add(box(hw * 2 - 0.1, 3.6, hd - 0.1, wallOf("wood"), 0, 0.9 + 1.8, hz0 + hd / 2));                                     // 本堂の壁（板）
    H.add(frontPlane(hw * 2 - 3, 2.0, shojiBand(), 0, 0.9 + 1.5, hz0 + 0.02, Math.round((hw * 2 - 3) / 1.8)));               // 正面の障子
    H.add(box(hw * 2 + 1.6, 0.14, hd + 1.6, lambert(PALETTE.floor), 0, 0.9 + 0.07, hz0 + hd / 2));                           // 縁（回り縁）
    H.add(hipRoof(-hw, hw, hz0, hz0 + hd, 0.9 + 3.6, 0.9 + 3.6 + 4.6, roofMat("kawara"), 1.7));
    // 向拝の柱：地面（礎石）から立てる。前は縁の高さ（0.9m）から立てていて、柱は縁の外にあるので、根元が地面から約 0.9m 浮いていた（全部の寺）
    for (const s of [-1, 1]) { const gl = ground(s * 1.9, hz0 - 2.6) - hy, top = 0.9 + 3.3;
      H.add(box(0.24, top - gl + 0.05, 0.24, wood, s * 1.9, (top + gl - 0.05) / 2, hz0 - 2.6));                              // 向拝の柱
      H.add(box(0.42, 0.2, 0.42, stoneMat(), s * 1.9, gl + 0.06, hz0 - 2.6)); }                                                // 礎石
    { const r = gableRoof(4.6, hz0 - 3.0, hz0 + 0.2, 0.9 + 3.3, 0.9 + 3.9, roofMat("kawara"), { front: 0.5, back: 0, side: 0.3 }); r.position.x = -2.3; H.add(r); } // 向拝の屋根
    // 石段：4段で基壇（z = hz0−1.2）の前に付け、各段は地面まで積む（前は基壇との間に 0.4m のすきまがあり、地面が下がると段が浮いた）
    for (let i = 0; i < 4; i++) { const zc = hz0 - 1.4 - (3 - i) * 0.4, top = 0.22 * (i + 1), bot = Math.min(top - 0.22, ground(0, zc) - hy - 0.05);
      H.add(box(3.4, top - bot, 0.4, stoneMat(), 0, (top + bot) / 2, zc)); }
    // 鐘楼：4本柱に寄棟の屋根、鐘（狭い境内では置かない）
    if (bz !== null) { const by = ground(bx, bz), B = new THREE.Group(); B.position.set(bx, by, bz); g.add(SW(B, ["tera_shoro"], () => P("tera_shoro", { ground: (x, z) => ground(bx + x, bz + z) - by })));
      B.add(box(3.4, 0.5, 3.4, stoneMat(), 0, 0.25, 0)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(box(0.22, 3.2, 0.22, wood, sx * 1.2, 0.5 + 1.6, sz * 1.2));
      B.add(hipRoof(-1.3, 1.3, -1.3, 1.3, 3.7, 4.9, roofMat("kawara"), 0.8));
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.0, 10), lambert(0x4a5a4e)); bell.position.set(0, 2.5, 0); B.add(bell); B.add(box(0.06, 0.6, 0.06, wood, 0, 3.3, 0)); }
    pine(g, pp[0], ground(pp[0], pp[1]), pp[1], 1.2); leafTree(g, tp[0], ground(tp[0], tp[1]), tp[1], 1.1);
    for (const [x, z, s] of teraDims(p).more) pine(g, x, ground(x, z), z, s); // 足す松（6.5-03）
    terrace(g, p, ground, w);
    return g;
  }
  FA.kinds.tera = tera;
  FA.blockOf.tera = (p) => { const { w, d, hz0, hw, hd, bx, bz, pine: pp, tree: tp } = teraDims(p);
    return [...terraceBlocks(p), ...wallBlocks(w, d, 0, 1.7), ...gateBlocks(0, 1.7), [-hw - 1.2, hw + 1.2, hz0 - 1.2, hz0 + hd + 1.2], [-1.7, 1.7, hz0 - 3.0, hz0 - 1.2], ...(bz === null ? [] : [[bx - 1.7, bx + 1.7, bz - 1.7, bz + 1.7]]), [pp[0] - 0.3, pp[0] + 0.3, pp[1] - 0.3, pp[1] + 0.3], [tp[0] - 0.3, tp[0] + 0.3, tp[1] - 0.3, tp[1] + 0.3], ...teraDims(p).more.map(([x, z]) => [x - 0.3, x + 0.3, z - 0.3, z + 0.3])]; };
  FA.gloss.tera = (p) => [p.term || "寺", 10, (p.w || 30) / 2, (p.d || 40) / 2, p.name];

  // ---------- 神社 ----------
  // 通りに面して鳥居、参道の奥に社殿（正面の屋根を長く葺きおろす）、まわりに鎮守の木。p.w・p.d＝境内の間口・奥行(m)
  // mori_m のある境内（社の森。南湖の鶴嶺八幡宮）は、両脇に2列ずつ木を足す（まん中の参道の幅 12m はあける）
  const jinjaTrees = (w, d, p) => { const t = [[-w / 2 + 2.5, d - 3], [w / 2 - 2.5, d - 4], [-w / 2 + 2, d * 0.5], [w / 2 - 2, d * 0.45], [0, d - 1.5]];
    if (p?.mori_m) for (let z = 8; z < d - 6; z += 7) for (const s of [-1, 1]) { t.push([s * (w / 2 - 3), z]); if (w / 2 - 10 >= 4.5) t.push([s * (w / 2 - 10), z + 3.5]); } // 内側の列は、参道をふさぐ狭い境内（間口 29m 未満）には植えない（2026-12-31）
    return t; };
  function jinja(p, ground = () => 0) {
    const g = new THREE.Group(), w = p.w || 14, d = p.d || 30, shiraki = lambert(0xb8a888), wood = lambert(PALETTE.woodDark);
    // 鳥居：柱2本、笠木（上の横木。両端を少し出す）、貫。近くは Blender の鳥居（torii）
    { const TR = new THREE.Group();
      for (const s of [-1, 1]) { const b = ground(s * 2.0, 1.2) - 0.1; TR.add(box(0.32, 4.0 - b, 0.32, shiraki, s * 2.0, (4.0 + b) / 2, 1.2)); }
      TR.add(box(5.4, 0.3, 0.42, shiraki, 0, 4.1, 1.2)); TR.add(box(5.0, 0.14, 0.34, shiraki, 0, 3.88, 1.2)); TR.add(box(4.5, 0.2, 0.22, shiraki, 0, 3.2, 1.2));
      g.add(SW(TR, ["torii"], () => P("torii", { z: 1.2, ground }))); }
    // 社殿
    // shaden_scale：社殿の大きさの倍率（郷の総鎮守など大きな社。南湖の鶴嶺八幡宮）。社殿の裏は、倍率によらず境内の奥から 4.6m
    // 近くは Blender の社殿（jinja_shaden。S の組と同じ原点・倍率）
    const k = p.shaden_scale || 1, sz = d - 4.6 - 5.4 * k, sy = Math.max(0, ground(-2.5 * k, sz), ground(2.5 * k, sz), ground(0, sz + 5 * k)), S = new THREE.Group(); S.position.set(0, sy, sz); S.scale.setScalar(k);
    g.add(SW(S, ["jinja_shaden"], () => P("jinja_shaden", { ground: (x, z) => (ground(k * x, sz + k * z) - sy) / k }), k > 1.5 ? 200 : 120));
    S.add(box(5.6, sy + 0.9, 5.6, stoneMat(), 0, (0.6 - sy - 0.3) / 2, 2.6)); S.add(box(4.6, 2.6, 4.2, wallOf("wood"), 0, 0.6 + 1.3, 2.7));
    S.add(frontPlane(1.6, 1.9, lambert(0x3a2e24), 0, 0.6 + 1.0, 0.58));                                                                  // 扉
    for (let i = 0; i < 3; i++) { const zc = -0.9 + i * 0.35, top = 0.2 * (i + 1), bot = Math.min(top - 0.2, ground(0, sz + zc) - sy - 0.05); S.add(box(2.4, top - bot, 0.35, stoneMat(), 0, (top + bot) / 2, zc)); } // 石段（地面まで積む）
    { const r = gableRoof(4.6, 0.6, 4.8, 3.2, 4.5, roofMat("ita"), { front: 2.0, back: 0.5, side: 0.5 }); r.position.x = -2.3; S.add(r); } // 前の屋根を長く
    // 向拝の柱：地面（礎石）から立てる。前は高さ 0.6m から立てていて、柱は基壇の外にあるので根元が浮いていた（全部の神社）
    // 柱の上端は、その位置（z = −1.0）の屋根の裏まで。前の屋根は軒 3.2m（z = 0.6）から前へ 2.0m 葺きおろすので、z = −1.0 では約 2.2m。
    // 前は上端が 2.9m で、屋根を約 0.7m 突き抜けていた（全部の神社）
    const slopeF = (4.5 - 3.2) / ((4.8 - 0.6) / 2), roofAt = 3.2 - slopeF * (0.6 - -1.0);
    for (const s of [-1, 1]) { const gl = ground(s * 1.5, sz - 1.0) - sy, top = roofAt - 0.06;
      S.add(box(0.18, top - gl + 0.05, 0.18, wood, s * 1.5, (top + gl - 0.05) / 2, -1.0)); S.add(box(0.34, 0.18, 0.34, stoneMat(), s * 1.5, gl + 0.05, -1.0)); } // 向拝の柱・礎石
    jinjaTrees(w, d, p).forEach(([x, z], i) => leafTree(g, x, ground(x, z), z, 1.2 + (i % 3) * 0.25));
    terrace(g, p, ground, w);
    return g;
  }
  FA.kinds.jinja = jinja;
  // 鳥居だけ（道の分かれ目に立つ遙拝の鳥居など）。道の端に置き、道に沿う向きにくぐる形（x が道に直角の向きなので、柱を z に並べる）
  // p.aka：朱塗りの鳥居（箱根権現の大鳥居。9.3-01。2026-12-15）。近くの Blender の鳥居も朱の材質に差しかえる（形は同じ）
  function torii(p, ground = () => 0) {
    const g = new THREE.Group(), F = new THREE.Group(), shiraki = lambert(p.aka ? 0xb5452e : 0xb8a888), z0 = 2.4;
    for (const s of [-1, 1]) { const b = ground(s * 2.0, z0) - 0.1; F.add(box(0.32, 4.0 - b, 0.32, shiraki, s * 2.0, (4.0 + b) / 2, z0)); }
    F.add(box(5.4, 0.3, 0.42, shiraki, 0, 4.1, z0)); F.add(box(5.0, 0.14, 0.34, shiraki, 0, 3.88, z0)); F.add(box(4.5, 0.2, 0.22, shiraki, 0, 3.2, z0));
    { const x = 3.0, b = ground(x, 1.2); F.add(box(0.5, 0.2, 0.5, stoneMat(), x, b + 0.1, 1.2)); F.add(box(0.3, 1.5, 0.3, lambert(0x8d877d), x, b + 0.95, 1.2)); } // 道標（石の柱）
    // 近くは Blender の鳥居（torii）と道標（komono の kiso_dohyo）
    g.add(SW(F, ["torii", "komono"], () => { const T = P("torii", { z: z0, ground }); if (p.aka) T.traverse((m) => { if (m.isMesh) m.material = shiraki; }); return grp(T, P("komono", { only: ["kiso_dohyo"], x: 3.0, z: 1.2, ground })); }));
    return g;
  }
  FA.kinds.torii = torii;
  FA.blockOf.torii = () => [[-2.2, -1.8, 2.2, 2.6], [1.8, 2.2, 2.2, 2.6], [2.8, 3.2, 1.0, 1.4]];
  FA.gloss.torii = (p) => ["鳥居", 4.5, 3.2, 2.4, p.name];

  // ---------- 道標（分かれ道の口の石の柱。戸塚宿の「左りかまくら道」。4.3-05、2026-11-29） ----------
  // 道の端に、石の台にのせた角柱（0.3m 角・高さ約 1.6m）。p.text＝刻んだ文（道の側 -z の面に縦書き）。形・大きさは創作
  function dohyo(p, ground = () => 0) {
    const g = new THREE.Group(), b = Math.min(ground(-0.25, -0.25), ground(0.25, 0.25), ground(0, 0)) - 0.1, y0 = ground(0, 0);
    g.add(SW(grp(box(0.5, y0 + 0.2 - b, 0.5, stoneMat(), 0, (y0 + 0.2 + b) / 2, 0), box(0.3, 1.5, 0.3, lambert(0x8d877d), 0, y0 + 0.95, 0)),
      ["komono"], () => P("komono", { only: ["kiso_dohyo"], y: y0, ground }), 60));
    if (p.text) g.add(frontPlane(0.26, 1.3, stoneTextMat(p.text), 0, y0 + 0.95, -0.155));
    return g;
  }
  FA.kinds.dohyo = dohyo;
  FA.blockOf.dohyo = () => [[-0.3, 0.3, -0.3, 0.3]];
  FA.gloss.dohyo = (p) => [p.term || "道標", 1.8, 0.5, 0, p.name]; // term：石の柱を道標でなく碑として使うとき（品川の鯨塚）
  E.FACILITY_CHARS = (E.FACILITY_CHARS || "") + "左りかまくら道鯨塚"; // 札の字（部品見本のフォント読み込み）
  FA.blockOf.jinja = (p) => { const w = p.w || 14, d = p.d || 30, k = p.shaden_scale || 1, sz = d - 4.6 - 5.4 * k;
    return [...terraceBlocks(p), [-2.2, -1.8, 1.0, 1.4], [1.8, 2.2, 1.0, 1.4], [-2.8 * k, 2.8 * k, sz - 0.2 * k, sz + 5.4 * k], ...jinjaTrees(w, d, p).map(([x, z]) => [x - 0.35, x + 0.35, z - 0.35, z + 0.35])]; };
  FA.gloss.jinja = (p) => [p.term || "神社", 8, (p.w || 14) / 2, (p.d || 30) / 2, p.name];

  // ---------- 庵（鴫立庵など） ----------
  // 低い竹垣と小さな木戸、茅葺・寄棟の小さな庵、石の標（しるべ）。p.text＝標石の文
  function iori(p, ground = () => 0) {
    const g = new THREE.Group(), F = new THREE.Group(), w = p.w || 16, d = p.d || 18, take = lambert(0x9a9a5a), wood = lambert(PALETTE.woodDark), hw = w / 2;
    const lines = [[-hw, 0.2, -1.0, 0.2], [1.0, 0.2, hw, 0.2], [-hw, 0.2, -hw, d], [hw, 0.2, hw, d]];
    const fence = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 0.35);
      for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; F.add(box(0.04, 1.1, 0.04, take, x, ground(x, z) + 0.45, z)); }
      const y = (ground(x0, z0) + ground(x1, z1)) / 2; for (const h of [0.35, 0.85]) F.add(Math.abs(x1 - x0) > Math.abs(z1 - z0) ? box(L, 0.04, 0.05, take, (x0 + x1) / 2, y + h, z0) : box(0.05, 0.04, L, take, x0, y + h, (z0 + z1) / 2)); };
    lines.forEach((l) => fence(...l));
    for (const s of [-1, 1]) F.add(box(0.14, 2.1, 0.14, wood, s * 0.9, 1.05, 0.2));                                    // 木戸の柱
    F.add(hipRoof(-0.9, 0.9, -0.2, 0.6, 2.1, 2.7, roofMat("kaya"), 0.35, 0x7a6a48));                                   // 木戸の小さな茅屋根
    const hz = d - 9, hy = Math.max(0, ground(-2.7, hz), ground(2.7, hz), ground(0, hz + 4.5)), H = new THREE.Group(); H.position.set(0, hy, hz); F.add(H);
    H.add(box(5.4, 2.4 + hy + 0.3, 4.5, wallOf("wood"), 0, (2.4 - hy - 0.3) / 2, 2.25)); H.add(frontPlane(2.6, 1.6, shojiBand(), -0.8, 1.2, -0.02, 1)); // 庵の壁・障子
    H.add(box(5.6, 0.12, 0.9, lambert(PALETTE.floor), 0, 0.4, -0.45));                                                // 濡れ縁
    H.add(hipRoof(-2.7, 2.7, 0, 4.5, 2.4, 5.0, roofMat("kaya"), 0.9, 0x7a6a48));
    { const x = 2.2, z = 2.6, b = ground(x, z); F.add(box(0.5, 0.25, 0.5, stoneMat(), x, b + 0.12, z)); F.add(box(0.32, 1.3, 0.32, lambert(0x8d877d), x, b + 0.9, z)); } // 標石
    // 近くは Blender の庵（iori の iori_an・iori_kido）・竹垣（hei の dodai_takegaki を 1m ずつ）・標石（komono の kiso_hyoseki）
    g.add(SW(F, ["iori", "hei", "komono"], () => { const N = grp(P("iori", { only: ["iori_an"], y: hy, z: hz, ground }), P("iori", { only: ["iori_kido"], ground }), P("komono", { only: ["kiso_hyoseki"], x: 2.2, z: 2.6, ground }));
      for (const [x0, z0, x1, z1] of lines) rowOf(N, "hei", x0, z0, x1, z1, (ax, az, bx, bz) => Math.max(ground(ax, az), ground(bx, bz)) - 0.1, { only: ["dodai_takegaki"], ground }); return N; }));
    pine(g, -hw + 3, ground(-hw + 3, 5), 5, 1.1); leafTree(g, hw - 3, ground(hw - 3, d - 3), d - 3, 1.0);
    return g;
  }
  FA.kinds.iori = iori;
  FA.blockOf.iori = (p) => { const w = p.w || 16, d = p.d || 18, hw = w / 2, hz = d - 9;
    return [[-hw, -1.0, 0.1, 0.3], [1.0, hw, 0.1, 0.3], [-hw - 0.1, -hw + 0.1, 0.2, d], [hw - 0.1, hw + 0.1, 0.2, d], [-2.8, 2.8, hz - 0.9, hz + 4.6], [2.0, 2.4, 2.4, 2.8], [-hw + 2.7, -hw + 3.3, 4.7, 5.3], [hw - 3.3, hw - 2.7, d - 3.3, d - 2.7]]; };
  FA.gloss.iori = (p) => [p.term || "庵", 5, (p.w || 16) / 2, (p.d || 18) / 2, p.name];

  // ---------- 地蔵堂（境木の立場。4.4-07-01） ----------
  // 道に面した小さな境内に、石の基壇の上の小さなお堂（3.6m 四方、板葺きの宝形に近い屋根、正面は格子戸を開けて石の地蔵が見える）。
  // 前に石の標と石塔を2つ、奥に大きな木と松。p.w・p.d＝境内の間口・奥行。形・大きさは創作
  const jizoDims = (p) => { const w = p.w || 12, d = p.d || 14; return { w, d, hz: Math.max(4.5, d * 0.55) }; };
  function jizo(p, ground = () => 0) {
    const G0 = new THREE.Group(), g = new THREE.Group(), { w, d, hz } = jizoDims(p), wood = lambert(PALETTE.wood), dark = lambert(PALETTE.woodDark), stone = stoneMat(), S = 1.8;
    const cs = [[-S, -S], [S, -S], [S, S], [-S, S]].map(([x, z]) => ground(x, hz + z)), hy = Math.max(...cs) + 0.45, lo = Math.min(...cs) - 0.15, steps = [];
    g.add(box(2 * S + 0.6, hy - lo, 2 * S + 0.6, stone, 0, (hy + lo) / 2, hz));                         // 石の基壇
    { const z0 = hz - S - 0.3, gs = ground(0, z0 - 0.6), n = Math.max(1, Math.round((hy - gs) / 0.18)); // 正面の石段（基壇の高さを 18cm ほどの段に）
      for (let i = 0; i < n; i++) { const top = gs + ((hy - gs) * (i + 1)) / n, zc = z0 - 0.16 - (n - 1 - i) * 0.3; g.add(box(1.6, top - gs, 0.32, stone, 0, gs + (top - gs) / 2, zc)); steps.push([top, zc]); } }
    const H = new THREE.Group(); H.position.set(0, hy, hz); g.add(H);
    // 近くは Blender の地蔵堂（jizo の jizo_do・dodai_kidan を H の位置に、dodai_dan を段の数だけ、石塔 kiso_sekito1〜3）。木は今の図形
    G0.add(SW(g, ["jizo"], () => grp(P("jizo", { only: ["jizo_do", "dodai_kidan"], y: hy, z: hz, ground }), P("jizo", { only: ["kiso_sekito*"], ground }),
      ...steps.map(([top, zc]) => P("jizo", { only: ["dodai_dan"], y: top, z: zc, ground })))));
    for (const [x, z] of [[-S, -S], [S, -S], [S, S], [-S, S]]) H.add(box(0.16, 2.3, 0.16, dark, x * 0.95, 1.15, z * 0.95)); // 柱
    H.add(box(2 * S, 2.3, 0.1, wallOf("wood"), 0, 1.15, S * 0.95)); for (const s of [-1, 1]) H.add(box(0.1, 2.3, 2 * S, wallOf("wood"), s * S * 0.95, 1.15, 0)); // 奥と両わきの板壁
    for (let x = -S + 0.3; x < S - 0.2; x += 0.22) if (Math.abs(x) > 0.55) H.add(box(0.04, 1.9, 0.04, dark, x, 1.15, -S * 0.95)); // 正面の格子（まん中は開けて地蔵が見える）
    for (const y of [0.2, 2.1]) H.add(box(2 * S, 0.08, 0.08, dark, 0, y, -S * 0.95));
    H.add(box(2 * S - 0.2, 0.08, 2 * S - 0.2, lambert(PALETTE.floor), 0, 0.04, 0));                     // 床
    // 石の地蔵：台座・衣（下ほど広い）・頭、赤い前掛け
    H.add(box(0.7, 0.35, 0.6, stone, 0, 0.26, 0.6)); { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.95, 8), lambert(0x9a958c)); b.position.set(0, 0.9, 0.6); H.add(b); }
    { const h = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), lambert(0x9a958c)); h.position.set(0, 1.5, 0.6); H.add(h); }
    { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.27, 0.32, 8, 1, true, Math.PI * 0.6, Math.PI * 0.8), lambert(0xb03a2e)); r.material.side = THREE.DoubleSide; r.position.set(0, 1.18, 0.6); H.add(r); } // 前掛けは正面（-z。道の方）の側
    H.add(hipRoof(-S, S, -S, S, 2.3, 3.7, roofMat("ita"), 0.7, PALETTE.woodDark));
    // 前の石の標（しるべ）と石塔2つ（庚申塔など。創作）
    for (const [x, z, hgt] of [[-2.6, 1.0, 1.4], [2.4, 1.2, 1.0], [3.1, 1.3, 0.85]]) { const b = ground(x, z); g.add(box(0.5, 0.2, 0.4, stone, x, b + 0.1, z)); g.add(box(0.34, hgt, 0.22, lambert(0x8d877d), x, b + 0.2 + hgt / 2, z)); }
    leafTree(G0, -w / 2 + 2.2, ground(-w / 2 + 2.2, d - 2.5), d - 2.5, 1.35); pine(G0, w / 2 - 2, ground(w / 2 - 2, d - 3), d - 3, 1.15); // 木は差しかえない
    return G0;
  }
  FA.kinds.jizo = jizo;
  FA.blockOf.jizo = (p) => { const { w, d, hz } = jizoDims(p);
    return [[-2.1, 2.1, hz - 2.1, hz + 2.1], [-2.9, -2.3, 0.75, 1.25], [2.15, 3.4, 0.95, 1.55], [-w / 2 + 1.8, -w / 2 + 2.6, d - 2.9, d - 2.1], [w / 2 - 2.4, w / 2 - 1.6, d - 3.4, d - 2.6]]; };
  FA.gloss.jizo = (p) => ["地蔵堂", 4.5, 3, jizoDims(p).hz, p.name];

  // ---------- 露座の大きな銅の地蔵（品川寺の江戸六地蔵。4.3-09） ----------
  // 道ばたの石の台（2段の基壇と、名を刻んだ角の台座、蓮の座）の上に、銅の地蔵の坐像（座った高さ 約2.7m）。頭に笠、右手に錫杖。
  // 前に低い石の柵と花立て。p.w・p.d＝敷地（既定 7・7）。p.kasa＝笠をかぶせる（既定 true）。形・寸法は創作（史料は高さ 約2.75m の坐像）
  function rokujizo(p, ground = () => 0) {
    const g = new THREE.Group(), w = p.w || 7, d = p.d || 7, cz = d / 2 + 0.3, stone = stoneMat(), dark = lambert(0x8d877d);
    const bronze = lambert(0x3f4a44), cs = [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]].map(([x, z]) => ground(x, cz + z)), b0 = Math.min(...cs) - 0.15, y0 = Math.max(...cs);
    g.add(box(3.4, y0 - b0 + 0.35, 3.4, stone, 0, (y0 + b0 + 0.35) / 2, cz));         // 下の基壇
    g.add(box(2.6, 0.4, 2.6, stone, 0, y0 + 0.55, cz));                                  // 上の基壇
    g.add(box(1.7, 1.3, 1.7, dark, 0, y0 + 0.75 + 0.65, cz));                            // 名を刻んだ台座
    g.add(box(2.0, 0.18, 2.0, stone, 0, y0 + 2.14, cz));                                 // 台座の笠石
    const top = y0 + 2.23;
    { const lot = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.8, 0.45, 12), bronze); lot.position.set(0, top + 0.22, cz); g.add(lot); } // 蓮の座
    const B = top + 0.45; // 坐像（膝・胴・頭）
    { const knee = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.55, 12), bronze); knee.scale.set(1, 1, 0.75); knee.position.set(0, B + 0.27, cz - 0.05); g.add(knee); }
    { const body = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.78, 1.25, 12), bronze); body.position.set(0, B + 1.1, cz + 0.1); g.add(body); }
    { const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), bronze); head.position.set(0, B + 2.0, cz + 0.05); g.add(head); }
    { const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.2, 8), bronze); halo.position.set(0, B + 1.7, cz + 0.08); g.add(halo); } // 首
    if (p.kasa !== false) { const k = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.32, 14), bronze); k.position.set(0, B + 2.38, cz + 0.05); g.add(k); } // 笠
    { const st = box(0.06, 2.3, 0.06, bronze, 0.75, B + 1.05, cz - 0.35); st.rotation.z = -0.08; g.add(st); }   // 錫杖
    { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 6, 12), bronze); ring.position.set(0.84, B + 2.2, cz - 0.35); g.add(ring); }
    // 前の低い石の柵と花立て
    for (const x of [-1.9, -0.95, 0.95, 1.9]) { const b = ground(x, 0.6); g.add(box(0.2, 0.7, 0.2, stone, x, b + 0.35, 0.6)); }
    for (const s of [-1, 1]) { const b = ground(s * 1.42, 0.6); g.add(box(0.75, 0.12, 0.12, stone, s * 1.42, b + 0.55, 0.6)); }
    for (const s of [-1, 1]) { const b = ground(s * 0.7, cz - 1.9); g.add(box(0.3, 0.6, 0.3, stone, s * 0.7, b + 0.3, cz - 1.9)); }
    return g;
  }
  FA.kinds.rokujizo = rokujizo;

  // ---------- 石仏・石塔の群れ（箱根の賽の河原・芦川の石仏群。9.3-01。2026-12-15） ----------
  // 道ばたの敷地（p.w・p.d）に、立った石の地蔵（赤い前掛けのものもある）・五輪塔・宝篋印塔に似た石塔・角の供養塔を p.n 基（既定 24）、
  // 道に向けて何列かに並べる。p.dou（0〜）：奥に小さな地蔵堂（板葺き・格子）を何軒か。形・数・並びは創作（解説：賽の河原は石仏・石塔 54基と地蔵堂、芦川は巡礼塔など 12基）
  function sekibutsu(p, ground = () => 0) {
    const g = new THREE.Group(), w = p.w || 10, d = p.d || 6, n = p.n || 24, dou = p.dou || 0;
    let a = 0; for (const ch of String(p.name || "石仏")) a = (a * 31 + ch.charCodeAt(0)) >>> 0; // くじは名から（毎回同じ並び）
    const r = () => { a = (a + 0x6d2b79f5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    const geo = { s: [], d: [], red: [], roof: [] }, m4 = new THREE.Matrix4();
    const put = (k, G, x, y, z, ry = 0) => { G.applyMatrix4(m4.makeRotationY(ry).setPosition(x, y, z)); geo[k].push(G.index ? G.toNonIndexed() : G); };
    const B = (k, sx, sy, sz, x, y, z, ry) => put(k, new THREE.BoxGeometry(sx, sy, sz), x, y + sy / 2, z, ry);
    const C = (k, r0, r1, h, x, y, z, seg = 8) => put(k, new THREE.CylinderGeometry(r0, r1, h, seg), x, y + h / 2, z);
    const Sp = (k, rad, x, y, z) => put(k, new THREE.SphereGeometry(rad, 8, 6), x, y, z);
    const rows = Math.max(1, Math.round((d - (dou ? 4.5 : 0.8)) / 1.4)), per = Math.ceil(n / rows);
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / per), col = i % per, x = -w / 2 + 0.8 + ((w - 1.6) * (col + 0.5)) / per + (r() - 0.5) * 0.35, z = 0.9 + row * 1.4 + (r() - 0.5) * 0.3, y = ground(x, z) - 0.05, ry = (r() - 0.5) * 0.4, t = r();
      if (t < 0.42) { // 立った地蔵：台石・衣・頭、半分に赤い前掛け
        const h = 0.55 + r() * 0.4; B("s", 0.42, 0.18, 0.36, x, y, z, ry); C("s", 0.12, 0.17, h, x, y + 0.18, z); Sp("s", 0.11, x, y + 0.18 + h + 0.08, z);
        if (r() < 0.5) put("red", new THREE.CylinderGeometry(0.15, 0.18, 0.2, 8, 1, true, Math.PI * 0.6, Math.PI * 0.8), x, y + 0.18 + h * 0.72, z);
      } else if (t < 0.64) { // 五輪塔：方・円・三角・半月・宝珠
        const s = 0.8 + r() * 0.5; B("s", 0.5 * s, 0.32 * s, 0.5 * s, x, y, z, ry); Sp("s", 0.21 * s, x, y + 0.48 * s, z); put("s", new THREE.ConeGeometry(0.33 * s, 0.26 * s, 4), x, y + 0.82 * s, z, Math.PI / 4 + ry);
        put("s", new THREE.SphereGeometry(0.18 * s, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), x, y + 0.95 * s, z); Sp("s", 0.09 * s, x, y + 1.18 * s, z);
      } else if (t < 0.82) { // 宝篋印塔に似た石塔：基・塔身・段の笠・相輪
        const s = 0.9 + r() * 0.7; B("s", 0.62 * s, 0.22 * s, 0.62 * s, x, y, z, ry); B("d", 0.36 * s, 0.4 * s, 0.36 * s, x, y + 0.22 * s, z, ry); B("s", 0.56 * s, 0.1 * s, 0.56 * s, x, y + 0.62 * s, z, ry); B("s", 0.44 * s, 0.1 * s, 0.44 * s, x, y + 0.72 * s, z, ry);
        C("s", 0.05 * s, 0.07 * s, 0.5 * s, x, y + 0.82 * s, z, 6); Sp("s", 0.07 * s, x, y + 1.36 * s, z);
      } else { const h = 0.8 + r() * 0.9; B("s", 0.48, 0.16, 0.34, x, y, z, ry); B("d", 0.3, h, 0.2, x, y + 0.16, z, ry); put("d", new THREE.ConeGeometry(0.24, 0.12, 4), x, y + 0.16 + h + 0.06, z, Math.PI / 4 + ry); } // 角の供養塔・巡礼塔（頭を山形に）
    }
    for (let k = 0; k < dou; k++) { // 奥の小さな地蔵堂（2.4m 四方）
      const x = -w / 2 + (w * (k + 0.5)) / dou, z = d - 1.8, y = Math.max(ground(x - 1.1, z - 1.1), ground(x + 1.1, z + 1.1), ground(x, z)) + 0.25;
      B("s", 2.6, y - ground(x, z) + 0.3, 2.6, x, ground(x, z) - 0.3, z); for (const [px, pz] of [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]]) B("d", 0.12, 1.9, 0.12, x + px, y, z + pz);
      B("d", 2.3, 1.9, 0.08, x, y, z + 1.12); for (const s of [-1, 1]) B("d", 0.08, 1.9, 2.3, x + s * 1.12, y, z); for (let gx = -1.0; gx <= 1.0; gx += 0.2) if (Math.abs(gx) > 0.4) B("d", 0.04, 1.6, 0.04, x + gx, y + 0.15, z - 1.12);
      C("s", 0.13, 0.18, 0.7, x, y, z + 0.4); Sp("s", 0.12, x, y + 0.82, z + 0.4); put("roof", new THREE.ConeGeometry(1.9, 0.9, 4), x, y + 2.35, z, Math.PI / 4);
    }
    const mats = { s: stoneMat(), d: lambert(0x8d877d), red: lambert(0xb03a2e), roof: lambert(0x6a5644) };
    for (const [k, list] of Object.entries(geo)) if (list.length) { const m = new THREE.Mesh(THREE.BufferGeometryUtils.mergeBufferGeometries(list, false), mats[k]); g.add(m); }
    return g;
  }
  FA.kinds.sekibutsu = sekibutsu;
  FA.blockOf.sekibutsu = (p) => { const w = p.w || 10, d = p.d || 6; return [[-w / 2 + 0.3, w / 2 - 0.3, 0.5, d - 0.3]]; };
  FA.gloss.sekibutsu = (p) => [p.term || "石仏・石塔", 2.5, (p.w || 10) / 2, (p.d || 6) / 2, p.name];
  FA.blockOf.rokujizo = (p) => { const d = p.d || 7, cz = d / 2 + 0.3; return [[-1.7, 1.7, cz - 1.7, cz + 1.7], [-2.0, -0.85, 0.5, 0.7], [0.85, 2.0, 0.5, 0.7]]; };
  FA.gloss.rokujizo = (p) => [p.term || "江戸六地蔵", 6.5, 2.5, (p.d || 7) / 2 + 0.3, p.name];

  // ---------- 傍示杭（国境など。境木の立場。4.4-07-01） ----------
  // 道の端に立てる角柱の木の杭（高さ 3.3m）に、白木の札で文（p.text。例「従是東 武蔵国」）。p.tree があれば杭の奥に大きな松（境の木）。形は見附の傍示杭と同じ（創作）
  function boji(p, ground = () => 0) {
    const g = new THREE.Group(), b = ground(0, 0) - 0.1, sb = ground(0, 0);
    // 杭・笠・根もとの石。近くは Blender の傍示杭（boji）。字の札は今の図形を重ねる
    g.add(SW(grp(box(0.26, 3.3 - b, 0.26, lambert(0xc8b490), 0, (3.3 + b) / 2, 0), box(0.34, 0.08, 0.34, lambert(PALETTE.woodDark), 0, 3.32, 0), box(0.6, 0.18, 0.6, stoneMat(), 0, sb + 0.04, 0)),
      ["boji"], () => P("boji", { ground }), 80));
    if (p.text) { const m = fudaMat(p.text); g.add(frontPlane(0.24, 2.4, m, 0, 2.0, -0.135)); { const q = frontPlane(0.24, 2.4, m, 0, 2.0, 0.135); q.rotation.y = 0; g.add(q); } }
    if (p.tree) pine(g, 0.6, ground(0.6, 3.2), 3.2, 1.9);
    return g;
  }
  FA.kinds.boji = boji;
  FA.blockOf.boji = (p) => [[-0.3, 0.3, -0.3, 0.3], ...(p.tree ? [[0.1, 1.1, 2.7, 3.7]] : [])];
  FA.gloss.boji = (p) => ["傍示杭", 3.3, 0.6, 0, p.name];

  // ---------- 名物の石（大磯宿の虎御石。4.3-02、2026-11-28） ----------
  // 道の端に、石の台にのせた丸い石（長さ 2尺1寸・幅 1尺ほど）、まわりに低い木の囲い（玉垣）、手前の左に名を書いた札。-z が道の側。囲い・台・札の形は創作
  function ishi(p, ground = () => 0) {
    const g = new THREE.Group(), dark = lambert(PALETTE.woodDark), stone = stoneMat(), cs = [[-0.9, -0.7], [0.9, -0.7], [0.9, 0.7], [-0.9, 0.7]].map(([x, z]) => ground(x, z));
    const hi = Math.max(...cs), lo = Math.min(...cs) - 0.1, top = hi + 0.45;
    g.add(box(1.5, top - lo, 1.1, stone, 0, (top + lo) / 2, 0));                                       // 石の台
    { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), lambert(0x77736b)); m.scale.set(0.34, 0.24, 0.17); m.position.set(0, top + 0.2, 0); m.rotation.y = 0.15; g.add(m); } // 丸い石（長さ約 0.64m・幅約 0.3m）
    // 低い木の囲い（玉垣）：四隅と辺の柱、上と下の貫。正面のまん中はあけない（石は外から見るもの）
    const fx = 1.15, fz = 0.95, fh = 0.75;
    for (const [x, z] of [[-fx, -fz], [0, -fz], [fx, -fz], [-fx, 0], [fx, 0], [-fx, fz], [0, fz], [fx, fz]]) { const b = ground(x, z) - 0.05; g.add(box(0.1, Math.max(hi, ground(x, z)) + fh - b, 0.1, dark, x, (Math.max(hi, ground(x, z)) + fh + b) / 2, z)); }
    for (const y of [0.25, fh - 0.06]) { g.add(box(2 * fx, 0.06, 0.05, dark, 0, hi + y, -fz)); g.add(box(2 * fx, 0.06, 0.05, dark, 0, hi + y, fz)); for (const s of [-1, 1]) g.add(box(0.05, 0.06, 2 * fz, dark, s * fx, hi + y, 0)); }
    // 札（手前の左。白木の柱に名の札）
    if (p.term || p.name) { const x = -fx - 0.45, b = ground(x, -fz) - 0.1; g.add(box(0.12, 1.9 - b, 0.12, lambert(0xc8b490), x, (1.9 + b) / 2, -fz)); g.add(box(0.3, 0.06, 0.3, dark, x, 1.92, -fz));
      g.add(frontPlane(0.22, 0.95, fudaMat(p.term || p.name), x, 1.35, -fz - 0.065)); }
    return g;
  }
  FA.kinds.ishi = ishi;
  E.FACILITY_CHARS = (E.FACILITY_CHARS || "") + "虎御石"; // 札の字（部品見本のフォント読み込み）
  FA.blockOf.ishi = () => [[-1.2, 1.2, -1.0, 1.0], [-1.7, -1.5, -1.05, -0.85]];
  FA.gloss.ishi = (p) => [p.term || "石", 1.6, 1.4, 0, p.name];

  // ---------- 道ばたの大きな岩（箱根の天ケ石。9.3-03、2026-12-17） ----------
  // 角のある大きな岩（安山岩）を、下を地面に埋めて置く。形は名前から決まるゆがみ（毎回同じ）。大きさ・形は創作
  function iwa(p, ground = () => 0) {
    const g = new THREE.Group(), r = p.r || 2, geo = new THREE.IcosahedronGeometry(1, 1), pos = geo.attributes.position;
    let h = 0; for (const ch of p.name || "iwa") h = (h * 31 + ch.charCodeAt(0)) % 1000; const ph = h / 159;
    const bump = (x, y, z) => 1 + 0.16 * Math.sin(3.1 * x + ph) * Math.cos(2.3 * z + ph * 0.7) + 0.1 * Math.sin(4.2 * y + 1.9 * x + ph * 1.3); // 同じ点はいつも同じ値（面が割れない）
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = bump(x, y, z); pos.setXYZ(i, x * r * 1.05 * k, y * r * 0.72 * k, z * r * 0.85 * k); }
    geo.computeVertexNormals();
    const lo = Math.min(...[[-r, -r], [r, -r], [r, r], [-r, r], [0, 0]].map(([x, z]) => ground(x * 0.8, z * 0.8)));
    const m = new THREE.Mesh(geo, lambert(0x6e6a61, { flatShading: true })); m.position.set(0, lo + r * 0.32, 0); m.rotation.y = ph; m.castShadow = true; m.receiveShadow = true; g.add(m);
    return g;
  }
  FA.kinds.iwa = iwa;
  FA.blockOf.iwa = (p) => { const r = (p.r || 2) * 0.85; return [[-r, r, -r * 0.8, r * 0.8]]; };
  FA.gloss.iwa = () => null; // 用語の札は出さない（名前は地名の札「天ケ石坂」で出る）

  // ---------- 句碑・石燈籠（川崎宿の京口。4.3-08、2026-11-29） ----------
  // 句碑：低い石の台に、自然石の平たい碑（幅 約0.9m・高さ 約1.3m）。p.text＝刻んだ句（道の側 -z の面に縦書き）。形・大きさは創作
  function kuhi(p, ground = () => 0) {
    const g = new THREE.Group(), cs = [[-0.7, -0.4], [0.7, -0.4], [0.7, 0.4], [-0.7, 0.4]].map(([x, z]) => ground(x, z)), lo = Math.min(...cs) - 0.1, top = Math.max(...cs) + 0.25;
    g.add(box(1.4, top - lo, 0.8, stoneMat(), 0, (top + lo) / 2, 0));                                                 // 台石
    { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 1.35, 7), lambert(0x86827a)); m.scale.set(0.95, 1, 0.24); m.position.set(0, top + 0.66, 0); m.rotation.y = 0.05; g.add(m); } // 自然石の碑（7角の柱をつぶした形）
    { const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), lambert(0x86827a)); m.scale.set(0.95, 0.28, 0.24); m.position.set(0, top + 1.33, 0); g.add(m); } // 丸い頭
    if (p.text) g.add(frontPlane(0.36, 1.05, stoneTextMat(p.text), 0, top + 0.7, -0.14));
    return g;
  }
  FA.kinds.kuhi = kuhi;
  FA.blockOf.kuhi = () => [[-0.75, 0.75, -0.45, 0.45]];
  FA.gloss.kuhi = (p) => [p.term || "句碑", 1.9, 0.6, 0, p.name];
  // 石燈籠：台石・竿（丸い柱）・中台・火袋（四方に火口）・六角の笠・宝珠。高さ 約2.2m。形・大きさは創作
  function toro(p, ground = () => 0) {
    const g = new THREE.Group(), st = lambert(0x8d877d), cs = [[-0.4, -0.4], [0.4, 0.4], [0.4, -0.4], [-0.4, 0.4]].map(([x, z]) => ground(x, z)), lo = Math.min(...cs) - 0.1, y0 = Math.max(...cs) + 0.15;
    g.add(box(0.8, y0 - lo, 0.8, stoneMat(), 0, (y0 + lo) / 2, 0));                                                   // 基礎
    { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.2, 6), st); m.position.set(0, y0 + 0.1, 0); g.add(m); } // 台
    { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.85, 10), st); m.position.set(0, y0 + 0.62, 0); g.add(m); } // 竿
    { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.18, 6), st); m.position.set(0, y0 + 1.13, 0); g.add(m); } // 中台
    g.add(box(0.38, 0.36, 0.38, st, 0, y0 + 1.4, 0));                                                                  // 火袋
    for (const [x, z, w, d] of [[0, -0.192, 0.18, 0.01], [0, 0.192, 0.18, 0.01], [-0.192, 0, 0.01, 0.18], [0.192, 0, 0.01, 0.18]]) g.add(box(w, 0.2, d, lambert(0x2e2a26), x, y0 + 1.42, z)); // 火口
    { const m = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.3, 6), st); m.position.set(0, y0 + 1.73, 0); g.add(m); }  // 笠
    { const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), st); m.position.set(0, y0 + 1.93, 0); g.add(m); } // 宝珠
    return g;
  }
  FA.kinds.toro = toro;
  FA.blockOf.toro = () => [[-0.45, 0.45, -0.45, 0.45]];
  FA.gloss.toro = (p) => ["石燈籠", 2.2, 0.6, 0, p.name];
  E.FACILITY_CHARS = (E.FACILITY_CHARS || "") + "麦の穂をたよりにつかむ別れかな"; // 刻んだ字（部品見本のフォント読み込み）

  // ---------- 刑場（鈴ヶ森。4.4-07-02） ----------
  // 道に面した細長い敷地を竹矢来（たけやらい）で囲い（正面のまん中に口）、奥に題目塔（石の台2段と、文を刻んだ石の塔。p.text）、手前に台の石2つ。
  // 刑の場面は描かない。p.w・p.d＝敷地の間口・奥行。形・大きさは創作（題目塔は元禄のころに建ったといわれる）
  const stoneTextMat = (text) => texMat("stone:" + text, 64, 320, (c, w, h) => {
    c.fillStyle = "#8f8a80"; c.fillRect(0, 0, w, h); c.fillStyle = "rgba(60,55,50,0.15)"; for (let i = 0; i < 40; i++) c.fillRect(Math.random() * w, Math.random() * h, 3, 3);
    const n = [...text].length; c.fillStyle = "#2e2a26"; FA.tategaki(c, [text], w / 2, 10, Math.min(46, (h - 20) / n), 0);
  });
  function keijo(p, ground = () => 0) {
    const g = new THREE.Group(), F = new THREE.Group(), w = p.w || 40, d = p.d || 16, hw = w / 2, take = lambert(0x9a9a5a), dark = lambert(PALETTE.woodDark), stone = stoneMat();
    // 竹矢来：1.8m の高さに、斜めに組んだ竹（ここでは縦の竹と横の竹2本で表す）
    const lines = [[-hw, 0.3, -2, 0.3], [2, 0.3, hw, 0.3], [-hw, 0.3, -hw, d], [hw, 0.3, hw, d], [-hw, d, hw, d]], posts = [];
    const yarai = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / 0.45));
      for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; F.add(box(0.05, 1.9, 0.05, take, x, ground(x, z) + 0.85, z)); }
      for (const h of [0.5, 1.2, 1.75]) { const ya = ground(x0, z0), yb = ground(x1, z1); F.add(Math.abs(x1 - x0) > Math.abs(z1 - z0) ? box(L, 0.05, 0.06, take, (x0 + x1) / 2, (ya + yb) / 2 + h, z0) : box(0.06, 0.05, L, take, x0, (ya + yb) / 2 + h, (z0 + z1) / 2)); }
      for (let i = 0; i <= Math.round(L / 3.6); i++) { const t = i / Math.max(1, Math.round(L / 3.6)), x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; F.add(box(0.12, 2.0, 0.12, dark, x, ground(x, z) + 0.9, z)); posts.push([x, z]); } }; // 柱
    lines.forEach((l) => yarai(...l));
    // 題目塔：奥のまん中。台2段（2.2m・1.6m 四方）と塔（0.55m 角・高さ 3.2m）
    const tz = d - 4;
    { const b = Math.min(ground(-1.1, tz - 1.1), ground(1.1, tz + 1.1)) - 0.1;
      F.add(box(2.2, 0.5 + (ground(0, tz) - b), 2.2, stone, 0, (b + ground(0, tz) + 0.5) / 2, tz)); const y1 = ground(0, tz) + 0.5;
      F.add(box(1.6, 0.4, 1.6, stone, 0, y1 + 0.2, tz)); const y2 = y1 + 0.4;
      F.add(box(0.55, 3.2, 0.55, lambert(0x8f8a80), 0, y2 + 1.6, tz));
      if (p.text) { const m = stoneTextMat(p.text); g.add(frontPlane(0.5, 3.0, m, 0, y2 + 1.6, tz - 0.29)); }
      F.add(box(0.75, 0.12, 0.75, stone, 0, y2 + 3.26, tz)); }
    // 台の石：手前の左右（1.2m 四方・高さ 0.4m）
    for (const sx of [-7, 7]) { const z = d * 0.45, b = ground(sx, z); F.add(box(1.2, 0.45, 1.2, stone, sx, b + 0.12, z)); F.add(box(0.28, 0.3, 0.28, lambert(0x6f6a62), sx, b + 0.5, z)); }
    // 近くは Blender の竹矢来（hei の dodai_takeyarai を 1m ずつ・hashira_yarai）・題目塔（keijo の daimokuto・dodai_daimoku）・台の石（kiso_dai）。塔の文は今の図形を重ねる
    g.add(SW(F, ["keijo", "hei"], () => { const N = grp(P("keijo", { only: ["daimokuto", "dodai_daimoku"], y: ground(0, tz), z: tz, ground }), ...[-7, 7].map((sx) => P("keijo", { only: ["kiso_dai"], x: sx, z: d * 0.45, ground })),
      ...posts.map(([x, z]) => P("hei", { only: ["hashira_yarai"], x, y: ground(x, z) - 0.1, z, ground })));
      for (const [x0, z0, x1, z1] of lines) rowOf(N, "hei", x0, z0, x1, z1, (ax, az, bx, bz) => Math.max(ground(ax, az), ground(bx, bz)) - 0.1, { only: ["dodai_takeyarai"], ground }); return N; }));
    pine(g, -hw + 4, ground(-hw + 4, d - 3), d - 3, 1.2); pine(g, hw - 5, ground(hw - 5, d - 2.5), d - 2.5, 1.0);
    return g;
  }
  FA.kinds.keijo = keijo;
  FA.blockOf.keijo = (p) => { const w = p.w || 40, d = p.d || 16, hw = w / 2;
    return [[-hw, -2, 0.15, 0.45], [2, hw, 0.15, 0.45], [-hw - 0.1, -hw + 0.1, 0.3, d], [hw - 0.1, hw + 0.1, 0.3, d], [-hw, hw, d - 0.1, d + 0.1], [-1.2, 1.2, d - 5.2, d - 2.8], [-7.7, -6.3, d * 0.45 - 0.7, d * 0.45 + 0.7], [6.3, 7.7, d * 0.45 - 0.7, d * 0.45 + 0.7]]; };
  FA.gloss.keijo = (p) => ["刑場", 4.5, (p.w || 40) / 2, (p.d || 16) / 2, p.name];

  // ---------- 小橋 ----------
  // 沢・小川を渡る短い板橋。道のまん中に置き、x が道を横切る向き。橋板と、両側の低い欄干。p.span_m＝道幅、p.length_m＝橋の長さ
  function kobashi(p, ground = () => 0) {
    if (p.arch_m) return taikobashi(p);
    if (p.stone) return ishibashi(p);
    const g = new THREE.Group(), F = new THREE.Group(), half = (p.span_m || 6) / 2, L = p.length_m || 4.5, wood = lambert(PALETTE.wood), dark = lambert(PALETTE.woodDark), y = p.deck_m || 0; // deck_m：橋板を地面より上げる（城の堀の欄干橋。岸の土手の草が橋板にかからないように）
    if (p.do) { // 土橋（9.3-07。三枚橋）：桁の上に板を渡し、土を盛って固めた橋。欄干はなく、両わきに土留めの板、縁に草。上面は板橋と同じ高さ（0.11＋deck_m。歩く足場 sawa.js と合わせる）。形は創作
      F.add(box(half * 2 - 0.2, 0.16, L, lambert(0x8f7b58), 0, y + 0.03, 0)); F.add(box(half * 2 - 0.1, 0.12, L, dark, 0, y - 0.11, 0)); // 盛った土・敷板
      for (const s of [-1, 1]) { F.add(box(0.1, 0.4, L, dark, s * (half - 0.05), y - 0.03, 0)); F.add(box(0.5, 0.07, L, lambert(0x6f7a46), s * (half - 0.35), y + 0.115, 0)); } // 土留め・縁の草
      for (const x of [-half * 0.6, 0, half * 0.6]) F.add(box(0.28, 0.3, L, dark, x, y - 0.32, 0)); // 桁
      g.add(F);
    } else {
    F.add(box(half * 2, 0.1 + y, L, wood, 0, (0.11 + y) / 2 + 0.005, 0));
    for (let z = -L / 2 + 0.25; z < L / 2; z += 0.5) F.add(box(half * 2, 0.02, 0.03, dark, 0, 0.12 + y, z)); // 橋板の継ぎ目
    for (const s of [-1, 1]) { for (const z of [-L / 2, 0, L / 2]) F.add(box(0.14, 0.95 + y, 0.14, dark, s * (half - 0.1), (0.94 + y) / 2, z)); F.add(box(0.1, 0.1, L + 0.3, dark, s * (half - 0.1), 0.85 + y, 0)); F.add(box(0.07, 0.07, L, dark, s * (half - 0.1), 0.45 + y, 0)); }
    // 近くは Blender の橋板（kobashi_ita。幅 1m・長さ 1m を、橋の幅に伸ばして長さの向きに並べる）と欄干（kobashi_rankan。柱つきの 1m の区切り）
    const [n, l] = E.Models.split(L, 1), top = 0.11 + y;
    g.add(SW(F, ["kobashi"], () => { const N = new THREE.Group();
      for (let i = 0; i < n; i++) N.add(P("kobashi", { only: ["kobashi_ita"], y: top, z: -L / 2 + l * (i + 0.5), sx: half * 2, sz: l + 0.01 }));
      for (const s of [-1, 1]) { for (let i = 0; i < n; i++) N.add(P("kobashi", { only: ["kobashi_rankan"], x: s * (half - 0.1), y: top, z: -L / 2 + l * i, sz: l }));
        N.add(P("kobashi", { only: ["kobashi_rankan"], x: s * (half - 0.1), y: top, z: L / 2, ry: Math.PI, sz: l })); } // 向こうの端の柱（区切りを裏返して置く）
      return N; }));
    }
    // pier_m：橋脚（置いた点の地面から下へ pier_m m。城の堀をわたる長い欄干橋。2026-11-27 小田原宿）。4〜5m おきに、下の桁と2本の柱
    // 傾けた橋（slope）の橋脚は、橋といっしょに傾けず、下で縦に立てる（2026-11-28。傾けると低い側の足が水の上で止まって見えた）
    if (p.pier_m && !p.slope) { const k = Math.max(1, Math.round(L / 4.5) - 1); for (let i = 1; i <= k; i++) { const z = -L / 2 + (L * i) / (k + 1);
      g.add(box(half * 2 - 0.2, 0.25, 0.25, dark, 0, y - 0.15, z)); for (const s of [-1, 1]) g.add(box(0.25, p.pier_m + y, 0.25, dark, s * (half - 0.4), (y - p.pier_m) / 2 - 0.1, z)); } }
    // slope：両端の地面に合わせて橋を傾ける（岸の高さのちがう城の堀の橋。常盤木橋。2026-11-28。歩く足場は castle.js が同じ傾きにする）
    if (p.slope) { const ga = ground(0, -L / 2), gb = ground(0, L / 2), W = new THREE.Group(); W.add(g); const th = Math.asin(Math.max(-0.5, Math.min(0.5, (ga - gb) / L))); g.rotation.x = th; g.position.y = (ga + gb) / 2;
      // 橋脚：その所の橋板の下（橋板の下の面の高さ）から、置いた点の地面の pier_m 下まで、縦に（桁は傾けた橋板に合わせる）
      if (p.pier_m) { const k = Math.max(1, Math.round(L / 4.5) - 1); for (let i = 1; i <= k; i++) { const z = -L / 2 + (L * i) / (k + 1), zz = z * Math.cos(th), yb = (ga + gb) / 2 - z * Math.sin(th) + y - 0.05, bot = -p.pier_m;
        const beam = box(half * 2 - 0.2, 0.25, 0.25, dark, 0, yb - 0.12, zz); beam.rotation.x = th; W.add(beam); for (const s of [-1, 1]) W.add(box(0.25, yb - bot, 0.25, dark, s * (half - 0.4), (yb + bot) / 2, zz)); } }
      return W; }
    return g;
  }
  // 太鼓橋（arch_m：まん中の反りの高さ。池の橋。2026-11-20 南湖の鶴嶺八幡宮）：橋板を弓なりに 12 に分けて並べ、欄干も反りに沿わせる。
  // 反りの形は E.Facilities.archY（歩く足場 castle.js と同じ式）。橋の両端は地面（置いた点の高さ）から 0.11m
  function taikobashi(p) {
    const g = new THREE.Group(), F = new THREE.Group(), half = (p.span_m || 3) / 2, L = p.length_m || 8, wood = lambert(PALETTE.wood), dark = lambert(PALETTE.woodDark), N = 12, Y = (t) => FA.archY(p, t), segs = [];
    for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N, z0 = -L / 2 + L * t0, z1 = -L / 2 + L * t1, y0 = Y(t0), y1 = Y(t1), len = Math.hypot(z1 - z0, y1 - y0), a = Math.atan2(y1 - y0, z1 - z0);
      const dk = box(half * 2, 0.12, len + 0.02, wood, 0, (y0 + y1) / 2 + 0.05, (z0 + z1) / 2); dk.rotation.x = -a; F.add(dk); segs.push({ z0, y0: y0 + 0.11, len, a });
      for (const s of [-1, 1]) { const rl = box(0.1, 0.1, len + 0.02, dark, s * (half - 0.08), (y0 + y1) / 2 + 0.9, (z0 + z1) / 2); rl.rotation.x = -a; F.add(rl);
        const r2 = box(0.07, 0.07, len + 0.02, dark, s * (half - 0.08), (y0 + y1) / 2 + 0.5, (z0 + z1) / 2); r2.rotation.x = -a; F.add(r2); } }
    for (let i = 0; i <= N; i += 2) { const t = i / N, z = -L / 2 + L * t, y = Y(t); for (const s of [-1, 1]) F.add(box(0.13, 1.0, 0.13, dark, s * (half - 0.08), y + 0.5, z)); } // 欄干の柱（親柱）
    // 近くは Blender の橋板（kobashi_ita）と欄干（kobashi_rankan）を、12 の区切りごとに反りに沿って傾けて置く。下の桁と橋脚は今の図形
    g.add(SW(F, ["kobashi"], () => { const M = new THREE.Group();
      for (const { z0, y0, len, a } of segs) { M.add(P("kobashi", { only: ["kobashi_ita"], y: y0, z: z0, rx: -a, sx: half * 2, sz: len + 0.02, pivot: [0, 0, -0.5] }));
        for (const s of [-1, 1]) M.add(P("kobashi", { only: ["kobashi_rankan"], x: s * (half - 0.08), y: y0, z: z0, rx: -a, sz: len })); }
      for (const s of [-1, 1]) { const e = segs.at(-1); M.add(P("kobashi", { only: ["kobashi_rankan"], x: s * (half - 0.08), y: Y(1) + 0.11, z: L / 2, ry: Math.PI, rx: e.a, sz: e.len })); }
      return M; }));
    for (const z of [-L * 0.3, L * 0.3]) { const y = Y(0.5 + z / L); g.add(box(half * 2 - 0.2, 0.25, 0.25, dark, 0, y - 0.25, z)); for (const s of [-1, 1]) g.add(box(0.25, y + 1.6, 0.25, dark, s * (half - 0.4), (y - 1.6) / 2 - 0.1, z)); } // 下の桁と橋脚（水の中へ）
    return g;
  }
  // 石橋（stone: true。川崎宿の小土呂橋。2026-11-29）：石の橋板（厚さ 0.3m）と、両側の低い石の欄干（高さ 0.6m）。四隅の親柱（高さ 1.1m）に擬宝珠。形・大きさは創作
  function ishibashi(p) {
    const g = new THREE.Group(), half = (p.span_m || 6) / 2, L = p.length_m || 4.5, st = stoneMat(), st2 = lambert(0x8d877d), y = 0.12;
    g.add(box(half * 2, 0.32, L + 0.4, st, 0, y - 0.16 + 0.005, 0));                                                    // 橋板（両端は地面に少し埋める）
    for (const s of [-1, 1]) { g.add(box(0.22, 0.5, L, st2, s * (half - 0.11), y + 0.25, 0)); g.add(box(0.28, 0.08, L, st2, s * (half - 0.11), y + 0.54, 0)); // 欄干（石の板と笠石）
      for (const z of [-L / 2 - 0.1, L / 2 + 0.1]) { g.add(box(0.3, 1.0, 0.3, st2, s * (half - 0.11), y + 0.5, z));                                  // 親柱
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), lambert(0x6e6a62)); m.scale.set(1, 1.25, 1); m.position.set(s * (half - 0.11), y + 1.12, z); g.add(m); // 擬宝珠
        g.add(box(0.2, 0.06, 0.2, st2, s * (half - 0.11), y + 1.02, z)); } }
    return g;
  }
  FA.archY = (p, t) => 0.11 +(p.deck_m || 0) + (p.arch_m || 0) * Math.sin(Math.PI * Math.max(0, Math.min(1, t))) ** 0.8; // 太鼓橋の反り（t＝0〜1。端は 0.11m）
  FA.kinds.kobashi = kobashi;
  FA.blockOf.kobashi = (p) => { const half = (p.span_m || 6) / 2, L = (p.length_m || 4.5) / 2 + 0.15; return [[-half, -half + 0.2, -L, L], [half - 0.2, half, -L, L]]; };
  FA.gloss.kobashi = (p) => [p.term || "橋", 1.5 + (p.arch_m || 0), (p.span_m || 6) / 2, 0, p.name];

  // ---------- 渡し場（川崎宿の六郷の渡し） ----------
  // 橋のない川の水ぎわ（道が水に入る所）に置く。-z が川（向こう岸）の方。tools/build_scene.mjs の rivers[].ferry が両岸に置く。
  // 板の桟橋（長さ p.pier_m、幅 2.4m）を杭の上に川へ突き出し、先の両わきに舟をつなぐ杭を立てる。
  // p.hut（"左"／"右"。部品の向きでの左右）があれば、岸に渡し守の小屋（川会所。板葺き、川に向いた側を開けた小屋）と腰掛けを置く。
  // p.water_y＝水面の高さ（置いた点の地面からの差）。形・大きさは創作
  const PIER_W = 2.4;
  const hutPos = (p) => { const sx = p.hut === "左" ? -1 : 1; return [sx * ((p.span_m || 7.2) / 2 + 4.2), 5.5]; };
  function watashiba(p, ground = () => 0) {
    const g = new THREE.Group(), F = new THREE.Group(), wood = lambert(PALETTE.wood), dark = lambert(PALETTE.woodDark), L = p.pier_m || 10, wy = p.water_y ?? -1.1;
    const deckY = Math.max(0.12, wy + 0.75), z0 = 2.5; // 桟橋は岸の上 2.5m から川へ。板の上面は水面から 0.75m 以上
    F.add(box(PIER_W, 0.1, L + z0, wood, 0, deckY, (z0 - L) / 2));
    for (let z = z0 - 0.3; z > -L; z -= 0.6) F.add(box(PIER_W, 0.02, 0.03, dark, 0, deckY + 0.06, z)); // 板の継ぎ目
    for (const z of [z0 - 0.15, ...Array.from({ length: Math.floor(L / 2) + 1 }, (_, i) => -2 * i)]) { // 杭と桁：川底（地面）から板の下まで。岸の端にも1組（岸が下がっている所で板が浮いて見えないように）
      for (const s of [-1, 1]) { const x = s * (PIER_W / 2 - 0.1), b = Math.min(ground(x, z), deckY) - 0.3; F.add(box(0.16, deckY - b, 0.16, dark, x, (deckY + b) / 2 - 0.05, z)); }
      F.add(box(PIER_W + 0.3, 0.12, 0.16, dark, 0, deckY - 0.1, z));
    }
    const ties = []; for (const s of [-1, 1]) for (const z of [-L + 0.6, -L + 4]) { const x = s * (PIER_W / 2 + 2.9), b = Math.min(ground(x, z), wy) - 0.3; // 舟をつなぐ杭（水面から 1.3m 出る）
      F.add(box(0.18, wy + 1.3 - b, 0.18, dark, x, (wy + 1.3 + b) / 2, z)); ties.push([x, z]); }
    let hut = null;
    if (p.hut) { // 渡し守の小屋（川会所）。間口 4.5m・奥行 3m、川の方（-z）を開けて、前に腰掛け
      const [hx, hz] = hutPos(p), H = new THREE.Group(), cs = [[-2.25, -1.5], [2.25, -1.5], [2.25, 1.5], [-2.25, 1.5]].map(([a, b]) => ground(hx + a, hz + b));
      const hy = Math.max(...cs), lo = Math.min(...cs), base = hy - lo + 0.15; H.position.set(hx, hy, hz); F.add(H); hut = { hx, hy, hz };
      if (base > 0.2) g.add(box(4.6, base, 3.1, stoneMat(), hx, hy - base / 2 + 0.05, hz)); // 地面の傾きの分の石の基礎（近くの形にも使う）
      const wall = wallOf("wood");
      H.add(box(4.5, 2.3, 0.12, wall, 0, 1.15, 1.44)); for (const s of [-1, 1]) H.add(box(0.12, 2.3, 3.0, wall, s * 2.19, 1.15, 0)); // 奥と両わきの板壁
      for (const s of [-1, 1]) H.add(box(0.14, 2.3, 0.14, dark, s * 2.19, 1.15, -1.45)); // 前の柱
      H.add(box(4.3, 0.1, 2.8, lambert(PALETTE.floor), 0, 0.45, 0.05));                    // 板の間
      H.add(hipRoof(-2.25, 2.25, -1.5, 1.5, 2.3, 3.2, roofMat("ita"), 0.6, PALETTE.woodDark));
      { const bz = hz - 2.6, gl = [-1, 1].map((s) => ground(hx + s * 1.05, bz)), sy = Math.max(...gl) + 0.42; // 腰掛け：腰掛けの所の地面に置き、脚は低いほうの地面まで伸ばす（前は小屋の床の高さに置き、川へ下がる岸の上で浮いた。2026-11-20 馬入）
        F.add(box(2.4, 0.08, 0.5, wood, hx, sy, bz)); [-1, 1].forEach((s, i) => F.add(box(0.08, sy - gl[i] + 0.05, 0.4, dark, hx + s * 1.05, (sy + gl[i] - 0.05) / 2, bz))); }
    }
    // 近くは Blender の桟橋（watashiba の sanbashi_ita を 2m の区切りで岸から川へ並べ、区切りごとに杭 hashira_kui_L/R）・舟をつなぐ杭（hashira_tsunagi）・小屋（watashi_goya）と腰掛け（kiso_koshikake）
    const [ns, ls] = E.Models.split(L + z0, 2), gp = (x, z) => Math.min(ground(x, z), deckY) - 0.2; // 杭は川底（地面。板より下）まで
    g.add(SW(F, ["watashiba"], () => { const N = new THREE.Group();
      for (let i = 0; i < ns; i++) N.add(P("watashiba", { only: ["sanbashi_ita", "hashira_kui_*"], y: deckY + 0.05, z: z0 - ls * i, sz: ls / 2, ground: gp }));
      N.add(P("watashiba", { only: ["hashira_kui_*"], y: deckY + 0.05, z: -L, ground: gp })); // 川の先の端の杭
      for (const [x, z] of ties) N.add(P("watashiba", { only: ["hashira_tsunagi"], x, y: wy, z, ground: (a, b) => Math.min(ground(a, b), wy) - 0.2 }));
      if (hut) N.add(P("watashiba", { only: ["watashi_goya", "kiso_koshikake"], x: hut.hx, y: hut.hy, z: hut.hz, ground }));
      return N; }));
    return g;
  }
  FA.kinds.watashiba = watashiba;
  FA.blockOf.watashiba = (p) => { if (!p.hut) return []; const [hx, hz] = hutPos(p); return [[hx - 2.4, hx + 2.4, hz - 1.6, hz + 1.6], [hx - 1.25, hx + 1.25, hz - 2.9, hz - 2.3]]; };
  FA.gloss.watashiba = (p) => [p.term || "渡し場",2.5, Math.max(6, (p.pier_m || 10) / 2 + 2), -(p.pier_m || 10) / 2 + 2, p.name];
  // ---------- 川会所（徒歩渡し。4.4-07-03 酒匂川） ----------
  // 川越しの役所。川札を売り、川越し人足を差配した。道の脇（-z が道）に置く。間口 6m・奥行 3.6m の板葺きの小屋で、道の側を開けて板の間、
  // 柱に「川会所」の札、わきに使わない輦台を立てかけ、前に腰掛け。形・大きさは創作（川会所の形の資料は見つからなかった）
  function kawakaisho(p, ground = () => 0) {
    const g = new THREE.Group(), F = new THREE.Group(), wood = lambert(PALETTE.wood), dark = lambert(PALETTE.woodDark), z0 = 0.8, z1 = 4.4;
    const cs = [[-3, z0], [3, z0], [3, z1], [-3, z1]].map(([a, b]) => ground(a, b)), hy = Math.max(...cs), lo = Math.min(...cs), base = hy - lo + 0.15;
    const H = new THREE.Group(); H.position.set(0, hy, (z0 + z1) / 2); F.add(H); const hd = (z1 - z0) / 2;
    if (base > 0.2) g.add(box(6.1, base, z1 - z0 + 0.1, stoneMat(), 0, hy - base / 2 + 0.05, (z0 + z1) / 2)); // 地面の傾きの分の石の基礎（近くの形にも使う）
    const wl = wallOf("wood");
    H.add(box(6, 2.4, 0.12, wl, 0, 1.2, hd - 0.06)); for (const s of [-1, 1]) H.add(box(0.12, 2.4, z1 - z0, wl, s * 2.94, 1.2, 0)); // 奥と両わきの板壁
    for (const x of [-2.94, 0, 2.94]) H.add(box(0.15, 2.4, 0.15, dark, x, 1.2, -hd + 0.08)); // 前の柱
    H.add(box(5.8, 0.1, z1 - z0 - 0.2, lambert(PALETTE.floor), 0, 0.45, 0.05)); // 板の間
    H.add(hipRoof(-3, 3, -hd, hd, 2.4, 3.3, roofMat("ita"), 0.7, PALETTE.woodDark));
    H.add(box(0.4, 1.22, 0.04, dark, 0, 1.55, -hd - 0.01)); g.add(frontPlane(0.34, 1.15, fudaMat("川会所"), 0, hy + 1.55, z0 - 0.045)); // 柱の札（字の札は近くの形にも重ねる。Blender の札掛けの板の前）
    // 立てかけた輦台（台と2本の担ぎ棒）：棒の下を地面（x=4.25）に、上を小屋の横の壁（x=3.08、高さ 2.3）に立てかける。
    // 前は棒が 3.2m と長く、上の端が軒を突き抜けていた（2026-11-22 ユーザーの指摘。Blender の川会所と同じ形に直した。4.7-08）
    { const gy0 = ground(3.55, 2.6), dx = 3.08 - 4.25, dy = 2.3, len = Math.hypot(dx, dy), ang = Math.atan2(-dx, dy), mx = (4.25 + 3.08) / 2, my = gy0 + dy / 2;
      for (const s of [-1, 1]) { const b = box(0.07, len, 0.07, dark, mx, my, 2.6 + s * 0.48); b.rotation.z = ang; F.add(b); }
      const t = box(0.06, 0.85, 1.0, wood, mx + 0.02 + 0.03 * Math.cos(ang), my + 0.03, 2.6); t.rotation.z = ang; F.add(t); }
    const by = ground(0, -0.2); F.add(box(2.6, 0.08, 0.5, wood, -1.2, by + 0.42, -0.2)); for (const s of [-1, 1]) F.add(box(0.08, 0.42, 0.4, dark, -1.2 + s * 1.15, by + 0.21, -0.2)); // 腰掛け
    // 近くは Blender の川会所（kawakaisho。小屋は床の下の地面の高いほうに据え、輦台 kiso_rendai・腰掛け kiso_koshikake は地面へ）
    g.add(SW(F, ["kawakaisho"], () => P("kawakaisho", { y: hy, ground })));
    return g;
  }
  FA.kinds.kawakaisho = kawakaisho;
  FA.blockOf.kawakaisho = () => [[-3.1, 3.1, 0.7, 4.5], [-2.55, 0.15, -0.5, 0.1], [3.2, 4.0, 1.0, 4.2]];
  FA.gloss.kawakaisho = (p) => ["川会所", 3.4, 3.4, 2.6, p.name];
  E.FACILITY_CHARS += "川会所";
  // ---------- 大木戸（高輪。4.6-01） ----------
  // 江戸の入口。道の両側に石垣を積んだ台（上は土と芝）。道のまん中に置き、x が道を横切る向き、z が道に沿う向き（-z が江戸の側）。
  // p.span_m＝道幅（石垣の間）、p.wall_len_m＝道に沿う長さ、p.wall_w_m＝道から外への幅、p.wall_h_m＝高さ。
  // 寸法は今に残る海側の石垣（東京都教育委員会の説明板）。扉・柵は作らない（江戸後期には木戸の設備は廃止）。石垣の反り・上の形は推定
  function okido(p, ground = () => 0) {
    const g = new THREE.Group(), half = (p.span_m || 10.8) / 2, L = p.wall_len_m || 7.3, Wd = p.wall_w_m || 5.4, Hh = p.wall_h_m || 3.6, st = stoneMat();
    for (const s of [-1, 1]) {
      const x0 = s * half, x1 = s * (half + Wd), xc = (x0 + x1) / 2, cs = [[x0, -L / 2], [x1, -L / 2], [x1, L / 2], [x0, L / 2]].map(([x, z]) => ground(x, z));
      const lo = Math.min(...cs) - 0.4, top = Math.max(...cs) + Hh, F = new THREE.Group();
      // 下から3段に分けて少しずつ細くし、石垣の勾配（法）を表す
      for (const [k, f0, f1] of [[0, 0, 0.45], [0.25, 0.45, 0.8], [0.5, 0.8, 1]]) { const y0 = lo + (top - lo) * f0, y1 = lo + (top - lo) * f1;
        F.add(box(Wd - k * 0.5, y1 - y0 + 0.02, L - k * 0.5, st, xc, (y0 + y1) / 2, 0)); }
      F.add(box(Wd - 0.9, 0.14, L - 0.9, lambert(0x7d8a52), xc, top + 0.07, 0)); // 上の土と芝
      F.add(box(Wd - 0.6, 0.12, L - 0.6, lambert(0x8a7a5e), xc, top - 0.02, 0));
      // 近くは Blender の石垣の台（okido。5.4×7.3×3.6 で作った形を、この大木戸の幅・長さ・高さに合わせる。石垣は地面の低いほうまで伸ばす）
      g.add(SW(F, ["okido"], () => P("okido", { x: xc, y: top - Hh, sx: Wd / 5.4, sy: Hh / 3.6, sz: L / 7.3, ground: (x, z) => Math.min(ground(x, z), lo + 0.15) })));
    }
    return g;
  }
  FA.kinds.okido = okido;
  FA.blockOf.okido = (p) => { const half = (p.span_m || 10.8) / 2, L = (p.wall_len_m || 7.3) / 2, Wd = p.wall_w_m || 5.4; return [[-half - Wd, -half, -L, L], [half, half + Wd, -L, L]]; };
  FA.gloss.okido = (p) => ["大木戸", (p.wall_h_m || 3.6), (p.span_m || 10.8) / 2 + (p.wall_w_m || 5.4) / 2, 0, p.name];

  // ---------- 葭簀張りの水茶屋（高輪の海ぎわ。4.6-01） ----------
  // 道の端に置き、-z が道、+z が海（石垣の護岸の上）。間口 p.w・奥行 p.d（3間。『港区史』の町方書上）。
  // 柱（道の側 2.45m・海の側 2.15m）に葭簀の片流れの屋根、両わきの葭簀（片側だけの店も）。道の側に床几（緋毛氈）とへっつい・茶釜、
  // 海の側の半分は一段高い板の床で、縁に手すりを回す（客が座って海を眺める。『江戸名所図会』「高輪海辺」の海ぎわの茶屋）。形・大きさは推定
  const yoshizu = () => texMat("yoshizu", 64, 64, (c, w, h) => {
    c.fillStyle = "#b69d6a"; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) { c.fillStyle = (x / 2) % 3 ? "rgba(120,98,60,0.45)" : "rgba(220,200,150,0.35)"; c.fillRect(x, 0, 1, h); } // 葦の茎
    c.fillStyle = "rgba(80,62,38,0.8)"; for (const y of [10, 42]) c.fillRect(0, y, w, 2); // 編み糸
  }, { repeat: true, meters: [1 / 0.6, 1 / 0.6], side: THREE.DoubleSide });
  const kjDims = (p) => { const w = p.w || 5, d = p.d || 5.4, fz0 = Math.max(1.8, d * 0.45); return { w, d, hw: w / 2, fz0, xs: w > 4.8 ? [-w / 2 + 0.1, 0, w / 2 - 0.1] : [-w / 2 + 0.1, w / 2 - 0.1] }; };
  function kakejaya(p, ground = () => 0) {
    const g = new THREE.Group(), F = new THREE.Group(), { w, d, hw, fz0, xs } = kjDims(p), pole = lambert(0x6e5a3c), yz = yoshizu(), dark = lambert(PALETTE.woodDark);
    let sd = (p.seed || 1) * 9301 + 49297; const r = () => ((sd = (sd * 9301 + 49297) % 233280) / 233280);
    const FY = 2.6, BY = 2.25, roofY = (z) => FY + (BY - FY) * (z / d), gy = (x, z) => ground(x, z);
    // 柱（地面まで）と、前・後ろの桁
    for (const x of xs) for (const z of [0.15, d - 0.15]) { const b = gy(x, z) - 0.1, top = roofY(z); F.add(box(0.1, top - b, 0.1, pole, x, (top + b) / 2, z)); }
    for (const z of [0.15, d - 0.15]) F.add(box(w, 0.08, 0.08, pole, 0, roofY(z) - 0.02, z));
    // 屋根：葭簀を片流れに（道の側を高く）。前後に 0.3m 出す
    { const len = Math.hypot(d + 0.6, BY - FY), m = box(w + 0.4, 0.04, len, yz, 0, (FY + BY) / 2 + 0.05, d / 2); m.rotation.x = Math.atan2(FY - BY, d); F.add(m); }
    // 両わきの葭簀：奥（海の側の床）の所だけ（片側だけの店もある）。道の側は開けて、店の中と床几が見える
    let noR = false; for (const s of [-1, 1]) { if (s > 0 && r() < 0.35) { noR = true; continue; } const x = s * (hw - 0.05), b = Math.min(gy(x, fz0), gy(x, d - 0.2)), top = roofY(fz0) - 0.1;
      F.add(box(0.03, top - b, d - fz0 - 0.1, yz, x, (top + b) / 2, (fz0 + d - 0.1) / 2)); }
    // 海の側の板の床（地面から 0.45m）と、縁の手すり。床の下は束で支える
    const cs = [[-hw, fz0], [hw, fz0], [hw, d], [-hw, d]].map(([x, z]) => gy(x, z)), fy = Math.max(...cs) + 0.45; { const fl = lambert(PALETTE.floor);
      F.add(box(w - 0.15, 0.08, d - fz0 - 0.1, fl, 0, fy - 0.04, (fz0 + d - 0.1) / 2));
      for (const x of [-hw + 0.3, 0, hw - 0.3]) for (const z of [fz0 + 0.2, d - 0.3]) { const bb = gy(x, z) - 0.05; F.add(box(0.1, fy - bb, 0.1, dark, x, (fy + bb) / 2, z)); }
      F.add(box(w - 0.15, fy - Math.min(...cs) + 0.05, 0.05, dark, 0, (fy + Math.min(...cs) - 0.05) / 2, fz0)); // 床の前の板（蹴込み）
      for (let x = -hw + 0.2; x <= hw - 0.15; x += (w - 0.4) / Math.max(1, Math.round((w - 0.4) / 1.2))) F.add(box(0.07, 0.7, 0.07, dark, x, fy + 0.35, d - 0.12)); // 手すりの柱
      for (const y of [0.35, 0.7]) F.add(box(w - 0.3, 0.06, 0.06, dark, 0, fy + y, d - 0.12));
      // 床の上の緋毛氈（座る所）と、たばこ盆
      F.add(box(w * 0.55, 0.02, (d - fz0) * 0.5, lambert(0xa8342c), -w * 0.1, fy + 0.01, (fz0 + d) / 2)); F.add(box(0.3, 0.18, 0.22, dark, w * 0.25, fy + 0.09, (fz0 + d) / 2)); }
    // 巻き上げた葭簀（海の側の軒）
    { const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, w - 0.3, 6), yz); roll.rotation.z = Math.PI / 2; roll.position.set(0, BY - 0.25, d - 0.18); F.add(roll); }
    // 床几（緋毛氈をかけた腰掛け）：道の側に1脚
    // （緋毛氈でない木の床几は、Blender の床几〈緋毛氈〉に替えず、今の図形のまま）
    const bx = w > 4.8 ? hw / 2 - 0.3 : 0.3, bz = 0.9, isFelt = r() < 0.7;
    { const felt = lambert(0xa8342c), wood = lambert(PALETTE.wood), y = gy(bx, bz), S = isFelt ? F : g;
      S.add(box(1.8, 0.06, 0.6, isFelt ? felt : wood, bx, y + 0.45, bz)); for (const lx of [-0.75, 0.75]) S.add(box(0.07, 0.42, 0.5, dark, bx + lx, y + 0.21, bz)); }
    // へっつい（土のかまど）と茶釜：道の側の左の隅
    { const kx = -hw + 0.6, kz = 1.0, y = gy(kx, kz); F.add(box(0.8, 0.6, 0.6, lambert(0x8a6a50), kx, y + 0.3, kz));
      const kama = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.26, 10), lambert(0x2a2622)); kama.position.set(kx, y + 0.73, kz); F.add(kama); }
    // 近くは Blender の掛茶屋（kakejaya。間口 5・奥行 5.4 で作った形を、この店の間口・奥行に伸ばす。間口 4.8m 以下はまん中の柱を外し、片側だけの葭簀の店は右の葭簀を外す。
    // 床・束・蹴込みは床の四隅の地面の高いほうへ上げる。床几・へっついは伸ばさずに今と同じ所へ）
    g.add(SW(F, ["kakejaya"], () => grp(
      P("kakejaya", { drop: ["kiso_shogi", "kiso_kamado", ...(xs.length < 3 ? ["hashira_mae_C", "hashira_ura_C"] : []), ...(noR ? ["dodai_yoshizu_R"] : [])], sx: w / 5, sz: d / 5.4, ground,
        lift: (n) => (n === "yuka" || n === "dodai_kekomi" || n.startsWith("tsuka_") ? fy - 0.45 : 0) }),
      P("kakejaya", { only: ["kiso_kamado"], x: -hw + 0.6, z: 1.0, pivot: [-1.9, 0, 1.0], ground }),
      ...(isFelt ? [P("kakejaya", { only: ["kiso_shogi"], x: bx, z: bz, pivot: [0.95, 0, 0.9], ground })] : []))));
    return g;
  }
  FA.kinds.kakejaya = kakejaya;
  // 当たり：柱・床（海の側の半分）・かまど
  FA.blockOf.kakejaya = (p) => { const { d, hw, fz0, xs } = kjDims(p);
    return [...xs.map((x) => [x - 0.1, x + 0.1, 0.05, 0.25]), [-hw, hw, fz0, d], [-hw + 0.2, -hw + 1.0, 0.7, 1.3]]; };
  FA.gloss.kakejaya = (p) => ["水茶屋", 2.4, (p.w || 5) / 2, (p.d || 5.4) / 2, p.name];

  // ---------- 牛小屋（高輪の車町＝牛町。4.6-08） ----------
  // 『江戸名所図会』「高輪牛町」の挿絵から：道に面して板塀と門、塀の前の道ばたに大きな車輪の荷車（牛車）と牛（立つ牛・寝そべる牛）、
  // 塀の奥に牛をつないだ長い小屋（板葺き、前は柱だけ）と庭（干し草）。-z が道。p.w・p.d＝敷地の間口・奥行、p.oxen＝小屋の牛の数、p.carts＝道ばたの牛車の数。形・大きさは推定
  const OX_COL = [0x2a2420, 0x3a2c22, 0x4a3628];
  // 牛：(x, z) に置き、rot の向き（0＝-z を向く）。lying＝寝そべる。opt.tie＝つなぎ綱を結ぶ所（部品 g の中の x・高さ・z）、opt.kubiki＝軛（くびき）で牛車につなぐ
  // 印 userData.oki：Godot へ書き出すときは、この形を入れずに置き方だけを渡し、Godot が骨入りの牛を描く（town.js の takeOki・Godot の tools/oki.gd。6.5-24。2026-12-23）
  // ブラウザでは、道を歩く牛と同じ Blender の部品（dobutsu）で描く。読めないとき・寝そべる脚は図形
  let OXG = null;
  const oxGeo = () => { if (OXG !== null) return OXG; const P = !location.hash.includes(",noglb") && E.Models?.has("dobutsu") && E.Models.pieces("dobutsu"), U = P && P.get("dobutsu_ushi"), A = P && P.get("dobutsu_horseLeg");
    if (!U?.length || !A?.length) return (OXG = false);
    const one = (L) => THREE.BufferGeometryUtils.mergeBufferGeometries(L.map((it) => { const G = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone(); G.applyMatrix4(it.m); for (const k of Object.keys(G.attributes)) if (k !== "position" && k !== "normal") G.deleteAttribute(k); return G; }), false);
    return (OXG = { body: one(U), leg: one(A) }); };
  function ox(g, ground, x, z, rot, col, lying = false, opt = {}) {
    const O = new THREE.Group(), m = lambert(col), y0 = ground(x, z), G = oxGeo(); O.position.set(x, y0, z); O.rotation.y = rot; g.add(O);
    O.userData.oki = { ox: true, ne: lying, kubiki: !!opt.kubiki, tie: opt.tie || null, front: -1 };
    if (opt.kubiki) { O.add(box(1.16, 0.07, 0.07, lambert(PALETTE.wood), 0, 1.3, -0.44)); for (const s of [-1, 1]) O.add(box(0.03, 0.64, 0.03, lambert(0xb8a57a), s * 0.5, 0.98, -0.46)); } // 軛と、長柄の先へ下ろした縄
    if (G) { const B = new THREE.Mesh(G.body, m); B.rotation.y = Math.PI; B.position.y = lying ? -0.52 : 0; O.add(B);
      for (const [lx, lz] of [[-0.195, -0.5], [0.195, -0.5], [-0.195, 0.5], [0.195, 0.5]]) { if (lying) { O.add(box(0.13, 0.12, 0.42, m, lx * 1.35, 0.07, lz * 0.75)); continue; }
        const L = new THREE.Mesh(G.leg, m); L.scale.set(1.3, 0.85, 1.3); L.position.set(lx, 0.81, lz); L.rotation.y = Math.PI; O.add(L); }
      return; }
    const by = lying ? 0.45 : 1.05;
    O.add(box(0.8, lying ? 0.7 : 0.85, 1.9, m, 0, by, 0.1));                                     // 胴
    O.add(box(0.42, 0.45, 0.6, m, 0, by + 0.05, -1.05)); O.add(box(0.36, 0.34, 0.25, lambert(0x3a3430), 0, by - 0.08, -1.42)); // 首と頭・鼻
    for (const s of [-1, 1]) { const h = box(0.06, 0.06, 0.28, lambert(0xd8ccb0), s * 0.2, by + 0.3, -1.3); h.rotation.x = 0.6; h.rotation.z = s * 0.5; O.add(h); } // 角
    if (!lying) for (const [lx, lz] of [[-0.28, -0.6], [0.28, -0.6], [-0.28, 0.75], [0.28, 0.75]]) O.add(box(0.16, 0.7, 0.16, m, lx, 0.35, lz)); // 脚
    O.add(box(0.05, 0.7, 0.05, m, 0, by - 0.1, 1.08));                                            // 尾
  }
  // 牛車（荷を運ぶ二輪の車）：(x, z) に置き、rot の向き（0＝-z が前）。車輪は径 1.5m、荷台 1.2m×2.8m、前に長柄2本
  function cart(g, ground, x, z, rot) {
    const C = new THREE.Group(), wood = lambert(PALETTE.wood), dark = lambert(PALETTE.woodDark), y0 = ground(x, z); C.position.set(x, y0, z); C.rotation.y = rot; g.add(C);
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.12, 14), dark); w.rotation.z = Math.PI / 2; w.position.set(s * 0.78, 0.75, 0.4); C.add(w);
      for (let k = 0; k < 4; k++) { const sp = box(0.14, 1.4, 0.06, wood, s * 0.86, 0.75, 0.4); sp.rotation.x = (k * Math.PI) / 4; C.add(sp); } } // 車輪と輻（や）
    C.add(box(1.7, 0.08, 0.08, dark, 0, 0.75, 0.4));                                             // 車軸
    C.add(box(1.2, 0.1, 2.8, wood, 0, 0.92, 0.4)); for (const s of [-1, 1]) C.add(box(0.1, 0.1, 2.2, dark, s * 0.5, 0.75, -1.9)); // 荷台と長柄
    C.add(box(1.0, 0.35, 0.9, lambert(0xb8a57a), 0, 1.15, 0.9));                                 // 荷（俵・こも包み）
  }
  const ushigoyaDims = (p) => ({ w: p.w || 12, d: p.d || 14 });
  const cartSlots = (p) => { const hw = (p.w || 12) / 2, out = []; for (let i = 0; i < (p.carts ?? 1); i++) { const cx = -hw + 2.2 + i * 7; if (cx + 4.4 > hw + 0.5) break; out.push(cx); } return out; };
  function ushigoya(p, ground = () => 0) {
    const g = new THREE.Group(), F = new THREE.Group(), { w, d } = ushigoyaDims(p), hw = w / 2, wood = lambert(PALETTE.wood), dark = lambert(PALETTE.woodDark), plank = wallOf("wood");
    // 板塀（道の側。まん中に門の口 2.6m）と両わき
    const fence = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 3));
      for (let i = 0; i < n; i++) { const ax = x0 + ((x1 - x0) * i) / n, az = z0 + ((z1 - z0) * i) / n, bx = x0 + ((x1 - x0) * (i + 1)) / n, bz = z0 + ((z1 - z0) * (i + 1)) / n, lo = Math.min(ground(ax, az), ground(bx, bz)) - 0.1, top = Math.max(ground(ax, az), ground(bx, bz)) + 1.8;
        F.add(Math.abs(x1 - x0) > Math.abs(z1 - z0) ? box(L / n + 0.02, top - lo, 0.06, plank, (ax + bx) / 2, (top + lo) / 2, az) : box(0.06, top - lo, L / n + 0.02, plank, ax, (top + lo) / 2, (az + bz) / 2));
        F.add(box(0.12, top - lo + 0.1, 0.12, dark, ax, (top + lo) / 2, az)); } };
    const lines = [[-hw, 0.2, -1.3, 0.2], [1.3, 0.2, hw, 0.2], [-hw, 0.2, -hw, d], [hw, 0.2, hw, d]]; lines.forEach((l) => fence(...l));
    for (const s of [-1, 1]) { const b = ground(s * 1.3, 0.2) - 0.1; g.add(box(0.22, 2.4 - b, 0.22, dark, s * 1.3, (2.4 + b) / 2, 0.2)); } // 門柱
    g.add(box(3.0, 0.18, 0.22, dark, 0, 2.35, 0.2));
    // 奥の長い小屋：前は柱だけ、後ろと両わきは板壁、板葺きの片流れ
    const z0 = d - 5.2, z1 = d - 0.3, ys = [z0, z1].map((z) => Math.max(ground(-hw + 0.5, z), ground(hw - 0.5, z))), fy = Math.max(...ys), lo = Math.min(...[z0, z1].flatMap((z) => [ground(-hw + 0.5, z), ground(hw - 0.5, z)]));
    for (let x = -hw + 0.6; x <= hw - 0.5; x += (w - 1.1) / Math.max(1, Math.round((w - 1.1) / 2.4))) F.add(box(0.16, fy + 2.6 - (ground(x, z0) - 0.1), 0.16, dark, x, (fy + 2.6 + ground(x, z0) - 0.1) / 2, z0));
    F.add(box(w - 1.0, fy + 2.2 - lo, 0.1, plank, 0, (fy + 2.2 + lo) / 2, z1)); for (const s of [-1, 1]) F.add(box(0.1, fy + 2.2 - lo, z1 - z0, plank, s * (hw - 0.5), (fy + 2.2 + lo) / 2, (z0 + z1) / 2));
    { const len = Math.hypot(z1 - z0 + 1.2, 0.5), r = box(w - 0.4, 0.08, len, roofMat("ita"), 0, fy + 2.45, (z0 + z1) / 2); r.rotation.x = Math.atan2(0.5, z1 - z0); F.add(r); }
    F.add(box(w - 1.2, 0.08, z1 - z0 - 0.2, lambert(0x8a7a52), 0, fy + 0.04, (z0 + z1) / 2)); // 敷き藁
    let sd = Math.round((p.w || 12) * 97 + (p.d || 14) * 13); const r = () => ((sd = (sd * 9301 + 49297) % 233280) / 233280);
    const xt = [0, 1, 2, 3, 4, 5].map((k) => -hw + (0.6 + (11 * k) / 5) * (w / 12)); // 小屋の前の柱（近くの形 ushigoya_goya の並び）。牛はいちばん近い柱につなぐ
    const n = p.oxen ?? 3; for (let i = 0; i < n; i++) { const x = -hw + 1.6 + (i + 0.5) * ((w - 3.2) / n), t = xt.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)); ox(g, () => fy + 0.08, x, (z0 + z1) / 2, 0, OX_COL[i % 3], r() < 0.25, { tie: [t, fy + 0.95, z0 + 0.1] }); }
    // 庭：干し草の山と、立つ牛
    for (const [hx, hz] of [[hw - 2.0, z0 - 1.6], [hw - 3.4, z0 - 1.2]]) { const y = ground(hx, hz); F.add(box(1.1, 0.8, 1.0, lambert(0xb9a46a), hx, y + 0.4, hz)); }
    { const oz = Math.min(z0 - 2.2, 4.2), kx = -hw + 0.75, ky = ground(kx, oz + 0.35); g.add(box(0.1, 1.15, 0.1, dark, kx, ky + 0.375, oz + 0.35)); // つなぐ杭
      ox(g, ground, -hw + 2.6, oz, Math.PI / 2, OX_COL[1], false, { tie: [kx, ky + 0.8, oz + 0.35] }); }
    // 塀の前の道ばた：牛車と、そばの牛（立つ・寝そべる）
    // 1組＝牛車（荷台が -x の側）と、2本の長柄の間に入れて軛（くびき）でつないだ牛（+x の側）。1組 7m。敷地の幅に入る組だけ
    // 牛は、長柄の先（牛車の中の z -3.1）が肩の少し前（牛のまん中から 0.55m）に来る所に立つ（2026-12-23。前は 0.7m 前で、長柄の先が腹にささっていた）
    cartSlots(p).forEach((cx, i) => { const th = -Math.PI / 2 + 0.05, at = (lx, lz) => [cx + lx * Math.cos(th) + lz * Math.sin(th), -1.6 - lx * Math.sin(th) + lz * Math.cos(th)], [ax, az] = at(0, -2.55), [bx, bz] = at(-0.5, -3.06), y = ground(cx, -1.6);
      cart(F, ground, cx, -1.6, th); ox(g, () => y, ax, az, th, OX_COL[(i + 2) % 3], false, { kubiki: true, tie: [bx, y + 0.7, bz] }); });
    // 近くは Blender の板塀（hei の dodai_itabei を 1m ずつ）・小屋（ushigoya の ushigoya_goya。間口 12・奥行 14 の敷地で作った形を、間口に伸ばし奥へずらす。
    // 地面の低いほうに据える）・干し草（kiso_hoshikusa1・2）・牛車（gyusha）。門柱は今の図形
    g.add(SW(F, ["ushigoya", "gyusha", "hei"], () => { const N = grp(P("ushigoya", { only: ["ushigoya_goya"], y: lo, z: d - 14, sx: w / 12, ground }),
      P("ushigoya", { only: ["kiso_hoshikusa*"], x: hw - 6, z: d - 14, ground }), ...cartSlots(p).map((cx) => P("gyusha", { x: cx, y: ground(cx, -1.6), z: -1.6, ry: -Math.PI / 2 + 0.05 })));
      for (const [x0, z0_, x1, z1_] of lines) rowOf(N, "hei", x0, z0_, x1, z1_, (ax, az, bx, bz) => Math.max(ground(ax, az), ground(bx, bz)), { only: ["dodai_itabei"], ground });
      return N; }));
    return g;
  }
  // ---------- 八棟造り（kind "yatsumune"。小田原宿の外郎家。2026-11-27 WBS 4.3-01-02） ----------
  // 『東海道名所図会』・明治後期の写真の外郎家：瓦葺きの二階屋の大屋根に、正面へ向いた破風（千鳥破風）を3つ、奥へのびる棟を2つ重ねた、棟の多い屋根。
  // 形・寸法は推定（写真の見た目を、本体・大屋根・破風の組み合わせで表した）。正面に「透頂香」の看板
  function yatsumune(p, ground = () => 0) {
    const g = new THREE.Group(), w = p.w || 16.4, d = p.d || 20, hw = w / 2, kawara = roofMat("kawara"), plaster = wallOf("plaster"), wood = wallOf("wood"), dark = lambert(PALETTE.woodDark);
    const z0 = 1.0, z1 = d - 2.5, by = Math.max(ground(-hw, z0), ground(hw, z0), ground(0, z0)), lo = Math.min(ground(-hw, z0), ground(hw, z0), ground(-hw, z1), ground(hw, z1)) - 0.2;
    const B = new THREE.Group(); B.position.y = by; g.add(B);
    if (by - lo > 0.05) g.add(box(w - 0.3, by - lo, z1 - z0, stoneMat(), 0, (by + lo) / 2, (z0 + z1) / 2)); // 基礎（坂の下がわ）
    B.add(box(w - 0.4, 3.0, z1 - z0 - 1.6, wood, 0, 1.5, (z0 + z1) / 2 + 0.8));       // 一階（店の間の奥の壁。正面の 1.6m は土間と店先で、柱だけ）
    B.add(box(w - 0.6, 0.12, 1.6, lambert(0x9a8a72), 0, 0.06, z0 + 0.8));                // 店先の土間
    B.add(box(w - 1.2, 0.5, 1.0, wood, 0, 0.55, z0 + 2.2)); B.add(box(w - 1.2, 0.06, 1.1, lambert(0xd8c9a2), 0, 0.82, z0 + 2.2)); // 上がり框と畳の間の縁
    B.add(box(w - 0.4, 3.0, z1 - z0 - 0.6, plaster, 0, 4.5, (z0 + z1) / 2 + 0.3));   // 二階（漆喰）
    for (const xc of [-hw * 0.6, 0, hw * 0.6]) { B.add(box(3.2, 1.0, 0.08, lambert(0x2a2622), xc, 4.4, z0 + 0.57)); for (let k = -6; k <= 6; k++) B.add(box(0.08, 1.0, 0.1, plaster, xc + k * 0.25, 4.4, z0 + 0.54)); } // 二階の虫籠窓
    { const e = box(w + 0.4, 0.1, 1.5, kawara, 0, 3.25, z0 - 0.55); e.rotation.x = -0.32; B.add(e); } // 一階の庇
    for (let x = -hw + 1.2; x < hw - 0.8; x += 2.2) B.add(box(0.18, 3.0, 0.18, dark, x, 1.5, z0 - 0.05)); // 店先の柱
    const zc = (z0 + z1) / 2, eave = 6.1, ridge = eave + (zc - z0) * 0.62;
    const main = gableRoof(w + 0.6, z0, z1, eave, ridge, kawara, { front: 1.0, back: 0.8, side: 0.4 }, true); main.position.x = -hw - 0.3; B.add(main);
    B.add(box(w * 0.5, 1.0, 2.2, plaster, 0, ridge + 0.3, zc)); { const k = gableRoof(w * 0.5 + 0.6, zc - 1.6, zc + 1.6, ridge + 0.8, ridge + 1.9, kawara, { front: 0.3, back: 0.3, side: 0.3 }, true); k.position.x = -w * 0.25 - 0.3; B.add(k); } // 棟の上の越屋根
    // 棟を直角にのせる：ridge が奥（+z）へのびる切妻を x＝xc に置く（gableRoof は棟が x の向きなので、回して使う）
    const cross = (xc, za, zb, cw, ce, cr) => { const G = gableRoof(zb - za, -cw / 2, cw / 2, ce, cr, kawara, { front: 0.4, back: 0.4, side: 0.3 }, true); G.rotation.y = -Math.PI / 2; G.position.set(xc, 0, za); B.add(G);
      B.add(box(cw - 0.2, ce - 5.9, 0.3, plaster, xc, (ce + 5.9) / 2, za + 0.1)); B.add(box(cw + 0.3, 0.16, 0.2, dark, xc, ce - 0.05, za - 0.15)); }; // 破風の下の壁と、破風の下の横木
    for (const xc of [-hw * 0.6, 0, hw * 0.6]) cross(xc, z0 + 0.1, zc, 3.8, eave + 0.5, eave + 2.1);   // 正面の千鳥破風 3つ
    for (const xc of [-hw * 0.45, hw * 0.45]) cross(xc, zc, z1 + 1.8, 5.2, eave + 0.2, ridge - 0.2);  // 奥へのびる棟 2つ
    B.add(box(0.7, 2.2, 0.1, fudaMat("透頂香"), -hw + 1.6, 1.7, z0 - 0.25)); // 看板
    B.add(box(w - 3, 0.9, 0.04, lambert(0x2f3e58), 0.8, 2.45, z0 - 0.12)); // 暖簾
    return g;
  }
  FA.kinds.yatsumune = yatsumune;
  FA.blockOf.yatsumune = (p) => { const w = p.w || 16.4, d = p.d || 20; return [[-w / 2, w / 2, 0.9, d - 0.7]]; };
  FA.gloss.yatsumune = (p) => ["八棟造り", 11, (p.w || 16.4) / 2, (p.d || 20) / 2, p.name];
  FA.kinds.ushigoya = ushigoya;
  FA.blockOf.ushigoya = (p) => { const { w, d } = ushigoyaDims(p), hw = w / 2, out = [[-hw, -1.3, 0.1, 0.3], [1.3, hw, 0.1, 0.3], [-hw - 0.1, -hw + 0.1, 0.2, d], [hw - 0.1, hw + 0.1, 0.2, d], [-hw + 0.5, hw - 0.5, d - 5.3, d]];
    for (const cx of cartSlots(p)) out.push([cx - 1.9, cx + 4.4, -2.4, -0.9]); return out; };
  FA.gloss.ushigoya = (p) => ["牛小屋", 2.6, (p.w || 12) / 2, (p.d || 14) / 2, p.name];

  // ほかの部品のファイル（城の castle.js・脇本陣の waki.js）でも使う形
  FA.shukuParts = { hipRoof, pine, leafTree, leafMat: LEAF_MAT, stoneMat, wall, SW, P, grp, rowFns, shojiBand, fudaMat, gateS, gateBlocks, terraceBlocks };
})();
