// 木戸・自身番・雛市の出店・稲荷の部品。
// 座標：x＝通りを横切る向き、z＝通りに沿う向き、y＝上。原点は置く点。
(function () {
  const E = window.EDO3D;
  const { box, frontPlane, gableRoof, lambert, roofMat, texMat, PALETTE } = E.Machiya.parts;
  const BRUSH = '"Yuji Syuku", "Yu Mincho", "Hiragino Mincho ProN", serif'; // 毛筆書体（view3d.html で先に読み込む）
  // 縦書きの文字を、右の列から左へ並べる（cols：列ごとの文字列）
  const tategaki = (c, cols, x0, y0, fs, gap) => { c.textAlign = "center"; c.textBaseline = "middle"; c.font = `${fs}px ${BRUSH}`;
    cols.forEach((col, i) => [...col].forEach((ch, k) => c.fillText(ch, x0 - i * gap, y0 + fs * (k + 0.5)))); };
  // 腰高障子（label があれば紙に墨で大きく書く。自身番の障子には「自身番」と書いた）
  const shojiTex = (label) => texMat(`jb-shoji:${label}`, 64, 128, (c, w, h) => {
    c.fillStyle = "#5a4636"; c.fillRect(0, 0, w, h); c.fillStyle = "#ece4d2"; c.fillRect(5, 5, w - 10, h * 0.62);
    c.strokeStyle = "#6a5644"; c.lineWidth = 2;
    for (let x = 5 + (w - 10) / 3; x < w - 6; x += (w - 10) / 3) { c.beginPath(); c.moveTo(x, 5); c.lineTo(x, 5 + h * 0.62); c.stroke(); }
    for (let y = 5 + (h * 0.62) / 4; y < h * 0.62; y += (h * 0.62) / 4) { c.beginPath(); c.moveTo(5, y); c.lineTo(w - 5, y); c.stroke(); }
    c.fillStyle = "#7a6048"; c.fillRect(5, h * 0.68, w - 10, h * 0.28);
    if (label) { c.fillStyle = "#1f1a16"; tategaki(c, [label], w / 2, 9, Math.min(22, (h * 0.6) / label.length), 0); }
  });
  // 提灯（白地に墨の文字。円筒に巻くので、表と裏の2か所に書く）
  const chochinTex = (label) => texMat(`chochin:${label}`, 128, 64, (c, w, h) => {
    c.fillStyle = "#f1e6cc"; c.fillRect(0, 0, w, h); c.strokeStyle = "rgba(120,90,60,0.35)"; c.lineWidth = 1; for (let y = 4; y < h; y += 5) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.fillStyle = "#1f1a16"; for (const x of [w / 4, (w * 3) / 4]) tategaki(c, [label], x, 4, (h - 8) / label.length, 0);
  }, { side: THREE.DoubleSide });
  // 高札（白木の板に墨で、お触れの文を縦書き）。文は江戸の高札の文句を短くしたもの
  const KOSATSU = [
    ["定", "一 忠孝をはげまし", "夫婦兄弟諸親類に", "むつまじく", "召仕の者に至るまで", "憐愍を加ふべし"],
    ["定", "一 きりしたん宗門は", "累年御制禁たり", "不審成もの有之ば", "申出べし", "御ほうび下さるべし"],
    ["定", "一 毒薬并にせ薬", "売買の事", "かたく禁制す"],
    ["定", "一 火を付る者を", "知らば早々", "申出べし"],
    ["定", "一 駄賃人足の賃銭", "定の通たるべし", "奉行"],
  ];
  const kosatsuTex = (i) => texMat(`kosatsu:${i}`, 192, 160, (c, w, h) => {
    c.fillStyle = "#e6dcc4"; c.fillRect(0, 0, w, h); c.strokeStyle = "rgba(130,105,75,0.25)"; for (let y = 6; y < h; y += 9) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + 2); c.stroke(); } // 木目
    c.fillStyle = "#1f1a16"; tategaki(c, KOSATSU[i], w - 16, 6, 14, 28);
  });
  // 札・提灯・高札に書く字（view3d.html の書体の読み込みに加える）
  E.FACILITY_CHARS = "自身番辻" + KOSATSU.flat().join("");
  const LATTICE = 0x3a2c20, STRAW = 0xc9b27a, HINA_RED = 0xb8322a, SHRINE_RED = 0xb5432e;
  // Blender の部品（4.7-08）：図形の組 F（遠くから見る形）に、近くで差しかえる Blender の部品の置き方をつけ、外の組に入れて返す（3d/models.js の E.Models.swap。切りかえは town.js）
  const P = (n, o) => E.Models.place(n, o), wrap = (F, names, near, d) => { const g = new THREE.Group(); g.add(E.Models.swap(F, names, near, d)); return g; };
  const grp = (...a) => { const g = new THREE.Group(); a.forEach((o) => g.add(o)); return g; };

  // 木戸：通りをまたぐ門。中央をあけ、両脇は格子の柵
  // ground(x, z)：その位置の地面の高さ（置いた点からの差）。坂の途中でも柱・格子が浮かないように1本ずつ地面まで伸ばす
  function kido(p, ground = () => 0) {
    const g = new THREE.Group(), span = p.span_m || 9, H = 3.3, open = 3.6; // g は遠くの形（下で Blender の木戸の置き方をつける）
    const wood = lambert(PALETTE.woodDark);
    for (const x of [-span / 2, -open / 2, open / 2, span / 2]) { const b = ground(x, 0) - 0.1; g.add(box(0.3, H - b, 0.3, wood, x, (H + b) / 2, 0)); }
    g.add(box(span + 0.6, 0.3, 0.35, wood, 0, H, 0)); // 冠木
    g.add(box(open + 0.8, 0.2, 0.9, roofMat("kawara"), 0, H + 0.3, 0)); // 小さな屋根
    // 両脇の柵：向こうが透けて見える縦格子（熈代勝覧の木戸にならう）
    const side = (span - open) / 2, lat = lambert(LATTICE);
    for (const s of [-1, 1]) {
      const x0 = s * open / 2, x1 = s * span / 2;
      g.add(box(Math.abs(x1 - x0), 0.1, 0.1, lat, (x0 + x1) / 2, 2.5, 0)); // 上の貫
      // 下の貫は地面の傾きに沿わせる
      const g0 = ground(x0, 0), g1 = ground(x1, 0), lo = box(Math.hypot(x1 - x0, g1 - g0), 0.1, 0.1, lat, (x0 + x1) / 2, (g0 + g1) / 2 + 0.3, 0);
      lo.rotation.z = Math.atan2(g1 - g0, x1 - x0); g.add(lo);
      for (let d = 0.35; d < side - 0.2; d += 0.35) { const x = x0 + s * d, b = Math.min(ground(x, 0) + 0.2, 2.4); g.add(box(0.07, 2.6 - b, 0.07, lat, x, (2.6 + b) / 2, 0)); } // 縦の格子
    }
    // 近くは Blender の木戸（kido）：まん中の門と柱（kido_mon・hashira_L/R）、端の柱（kido_hashira_soto）、冠木（kido_kabuki を 1m ずつ門から端の柱の外まで）、
    // 格子（kido_koshi を 1.05m ずつ。区切りのまん中の地面の高さに置く）
    const pieces = (a, b, step, f) => { const [n, l] = E.Models.split(b - a, step); for (let i = 0; i < n; i++) f(a + l * i, l); };
    return wrap(g, ["kido"], () => { const N = grp(P("kido", { only: ["kido_mon", "hashira_L", "hashira_R"], ground }));
      for (const s of [-1, 1]) { N.add(P("kido", { only: ["kido_hashira_soto"], x: (s * span) / 2, ground }));
        const k0 = s < 0 ? -(span / 2 + 0.3) : 2.1, k1 = s < 0 ? -2.1 : span / 2 + 0.3; pieces(k0, k1, 1, (x, l) => N.add(P("kido", { only: ["kido_kabuki"], x, sx: l + 0.01 })));
        const c0 = s < 0 ? -span / 2 : open / 2, c1 = s < 0 ? -open / 2 : span / 2; pieces(c0, c1, 1.05, (x, l) => N.add(P("kido", { only: ["kido_koshi"], x, y: ground(x + l / 2, 0), sx: l / 1.05 }))); }
      return N; });
  }

  // 自身番：通りの角の小屋。町の者が交代で詰め、町内の見張りや、迷子・怪しい者の取り調べをした。火の見梯子つきのものもある。
  // 正面（-z）の手前に板敷きの部屋（番人が座る）をとり、腰高障子を開けておく。軒先に「自身番」の提灯、脇に捕物の三つ道具と腰掛け
  function jishinban(p) {
    const g = new THREE.Group(), F = new THREE.Group(), W = 3.6, D = 2.7, H = 2.6, R = 1.2, z0 = -D / 2, z1 = z0 + R; // R＝手前の部屋の奥行
    const wall = lambert(PALETTE.wood), dark = lambert(PALETTE.woodDark);
    F.add(box(W, H, D - R, wall, 0, H / 2, (z1 + D / 2) / 2));                                    // 奥（板壁の小屋）
    F.add(box(W - 0.1, 0.45, R, lambert(PALETTE.floor), 0, 0.225, z0 + R / 2));                   // 板敷き
    for (const s of [-1, 1]) F.add(box(0.08, H, R, wall, s * (W / 2 - 0.04), H / 2, z0 + R / 2)); // 両脇の壁
    F.add(box(W, 0.06, R, dark, 0, H - 0.03, z0 + R / 2));                                        // 天井
    F.add(frontPlane(W - 0.2, H - 0.6, lambert(0x4a3a2c), 0, 0.45 + (H - 0.6) / 2, z1 - 0.01));   // 部屋の奥の板壁
    F.add(box(0.5, 0.3, 0.3, lambert(0x6a4a30), 1.1, 0.6, z1 - 0.25));                            // 文机
    F.add(box(0.3, 0.25, 0.3, lambert(0x8a6a48), -1.3, 0.575, z1 - 0.3));                         // 火鉢
    F.add(box(W, 0.12, 0.1, dark, 0, 2.26, z0 - 0.02));                                           // 鴨居
    // 腰高障子：左に1枚、右に2枚を重ねて寄せ、まん中をあける。手前の1枚に「自身番」
    F.add(frontPlane(0.9, 1.75, shojiTex(""), -1.3, 0.45 + 0.875, z0 - 0.03));
    g.add(frontPlane(0.9, 1.75, shojiTex(p.term || "自身番"), 0.85, 0.45 + 0.875, z0 - 0.06)); // 「自身番」の障子は近くの形にも重ねる
    F.add(frontPlane(0.9, 1.75, shojiTex(""), 1.3, 0.45 + 0.875, z0 - 0.03));
    // 提灯（軒先から下げる。光は lights.js）
    const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 10, 1, true), chochinTex(p.term || "自身番")); lp.position.set(-0.75, 2.0, z0 - 0.3); g.add(lp); // 提灯は近くの形にも重ねる（字の絵を使うので Blender の自身番には入れていない）
    for (const y of [2.27, 1.73]) g.add(box(0.42, 0.04, 0.42, lambert(PALETTE.black), -0.75, y, z0 - 0.3));
    g.add(box(0.02, 0.4, 0.02, dark, -0.75, 2.48, z0 - 0.3));
    // 捕物の三つ道具（突棒・刺股・袖搦）を、2本の柱に渡した台に立てかける
    const iron = lambert(0x2a2a2c), rx = -W / 2 - 0.25, rz = z0 + 0.35;
    for (const z of [rz - 0.28, rz + 0.28]) F.add(box(0.08, 1.4, 0.08, dark, rx, 0.7, z));
    F.add(box(0.06, 0.06, 0.66, dark, rx, 1.35, rz));
    [[-0.18, "tsuku"], [0, "sasu"], [0.18, "sode"]].forEach(([dz, k]) => {
      const pole = new THREE.Group(); pole.position.set(rx, 0, rz + dz); pole.rotation.z = 0.07;
      pole.add(box(0.04, 2.6, 0.04, lambert(0x7a5a3a), 0, 1.3, 0));
      if (k === "tsuku") { pole.add(box(0.06, 0.08, 0.5, iron, 0, 2.62, 0)); for (let i = -2; i <= 2; i++) pole.add(box(0.02, 0.1, 0.02, iron, 0, 2.7, i * 0.1)); } // 突棒：T字の頭に釘
      if (k === "sasu") { pole.add(box(0.05, 0.05, 0.45, iron, 0, 2.6, 0)); for (const s of [-1, 1]) pole.add(box(0.03, 0.3, 0.03, iron, 0, 2.75, s * 0.21)); } // 刺股：U字
      if (k === "sode") { pole.add(box(0.05, 0.6, 0.05, iron, 0, 2.85, 0)); for (let y = 2.6; y < 3.1; y += 0.12) pole.add(box(0.03, 0.03, 0.24, iron, 0, y, 0)); } // 袖搦：とげの並ぶ頭
      F.add(pole);
    });
    F.add(box(1.2, 0.06, 0.35, lambert(PALETTE.wood), 0.9, 0.42, z0 - 0.55));                      // 腰掛け（床几）
    for (const x of [0.4, 1.4]) F.add(box(0.06, 0.4, 0.3, dark, x, 0.2, z0 - 0.55));
    const roof = gableRoof(W, -D / 2, D / 2, H, H + 0.8, roofMat("kawara"), { front: 0.6, back: 0.4, side: 0.2 });
    roof.position.x = -W / 2; F.add(roof);
    if (p.hinomi) { // 火の見梯子と半鐘
      const wood = lambert(PALETTE.woodDark), top = H + 6;
      for (const x of [-0.35, 0.35]) F.add(box(0.12, top - H, 0.12, wood, x, (H + top) / 2, 0));
      for (let y = H + 0.4; y < top; y += 0.45) F.add(box(0.7, 0.06, 0.06, wood, 0, y, 0));
      F.add(box(0.25, 0.35, 0.25, lambert(0x6b5a3a), 0, top - 0.3, 0.3));
    }
    // 近くは Blender の自身番（jishinban。火の見梯子 hinomi のない所は外す）
    g.add(E.Models.swap(F, ["jishinban"], () => P("jishinban", { drop: p.hinomi ? [] : ["hinomi"] })));
    return g;
  }

  // 雛市の出店：藁屋根の仮設の店。赤い段に雛人形を並べる
  function hinaichi() {
    const g = new THREE.Group(), W = 3.0, D = 2.0;
    const wood = lambert(PALETTE.wood);
    for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) g.add(box(0.1, 2.3, 0.1, wood, x, 1.15, z));
    const roof = gableRoof(W, -D / 2, D / 2, 2.3, 2.9, lambert(STRAW, { side: THREE.DoubleSide }), { front: 0.4, back: 0.3, side: 0.2 });
    roof.position.x = -W / 2; g.add(roof);
    for (let i = 0; i < 3; i++) { // 赤い段（緋毛氈をかけた雛壇。奥の段ほど高く、どの段も地面から立ち上げる）
      const h = 0.3 * (i + 1);
      g.add(box(W - 0.2, h, 0.45, lambert(HINA_RED), 0, h / 2, 0.6 - i * 0.45));
      for (let k = 0; k < 5; k++) g.add(box(0.18, 0.28, 0.18, lambert([0xf0ead8, 0x2f4a7a, 0xc9a227][(k + i) % 3]), -W / 2 + 0.5 + k * 0.5, 0.44 + i * 0.3, 0.6 - i * 0.45));
    }
    return wrap(g, ["hinaichi"], () => P("hinaichi")); // 近くは Blender の出店（hinaichi）
  }

  // 稲荷：石の台に小さな社、手前に朱の鳥居
  function shrine() {
    const g = new THREE.Group();
    g.add(box(1.8, 0.4, 1.8, lambert(PALETTE.stone), 0, 0.2, 0));
    g.add(box(1.0, 1.1, 1.0, lambert(PALETTE.wood), 0, 0.95, 0));
    const roof = gableRoof(1.0, -0.5, 0.5, 1.5, 1.9, roofMat("ita"), { front: 0.3, back: 0.3, side: 0.2 }); roof.position.x = -0.5; g.add(roof);
    const red = lambert(SHRINE_RED);
    for (const x of [-0.7, 0.7]) g.add(box(0.14, 2.2, 0.14, red, x, 1.1, -2.0));
    g.add(box(2.0, 0.16, 0.2, red, 0, 2.2, -2.0)); g.add(box(1.6, 0.1, 0.14, red, 0, 1.85, -2.0));
    return wrap(g, ["hokora"], () => P("hokora"), 80); // 近くは Blender の祠（hokora）
  }

  // 井戸：石の井筒に、小さな屋根と釣瓶（つるべ）
  function ido() {
    const g = new THREE.Group(), stone = lambert(PALETTE.stone), wood = lambert(PALETTE.woodDark);
    g.add(box(1.0, 0.7, 1.0, stone, 0, 0.35, 0)); g.add(box(0.8, 0.05, 0.8, lambert(0x1e2228), 0, 0.71, 0));   // 井筒と水面
    for (const x of [-0.5, 0.5]) g.add(box(0.08, 2.0, 0.08, wood, x, 1.0, 0));
    g.add(box(1.3, 0.06, 0.08, wood, 0, 1.95, 0));
    const roof = gableRoof(1.4, -0.5, 0.5, 2.0, 2.3, roofMat("ita"), { front: 0.2, back: 0.2, side: 0.1 }); roof.position.x = -0.7; g.add(roof);
    // 釣瓶：梁の滑車から綱を下ろし、桶は井筒のふちに置く
    g.add(box(0.14, 0.14, 0.1, wood, 0.15, 1.85, 0));                          // 滑車
    g.add(box(0.015, 1.05, 0.015, lambert(0x8a7a5a), 0.15, 1.3, 0));           // 綱
    g.add(box(0.22, 0.24, 0.22, lambert(0x6a5238), 0.15, 0.82, 0.3));          // 桶（ふちの上）
    g.add(box(0.015, 0.1, 0.25, lambert(0x8a7a5a), 0.15, 0.85, 0.15));         // 桶へ渡る綱
    return wrap(g, ["ido"], () => P("ido"), 50); // 近くは Blender の井戸（ido）。小さいので 50m
  }
  // 路地木戸：裏長屋への路地の入口。2本の柱に冠木と小さな屋根、住人の名を書いた札を並べる
  function rojikido(p, ground = () => 0) {
    const g = new THREE.Group(), w = (p.span_m || 1.8) / 2 + 0.1, H = 2.2, wood = lambert(PALETTE.woodDark);
    for (const x of [-w, w]) { const b = ground(x, 0) - 0.1; g.add(box(0.14, H - b, 0.14, wood, x, (H + b) / 2, 0)); }
    g.add(box(w * 2 + 0.3, 0.16, 0.18, wood, 0, H, 0));                                       // 冠木
    g.add(box(w * 2 + 0.6, 0.12, 0.6, roofMat("ita"), 0, H + 0.16, 0));                        // 小さな屋根
    for (let i = 0; i < 4; i++) g.add(box(0.12, 0.3, 0.02, lambert(0xe6dcc6), -0.27 + i * 0.18, H - 0.3, -0.1)); // 住人の名札
    return wrap(g, ["rojikido"], () => P("rojikido", { sx: w / 1.0, ground }), 50); // 近くは Blender の路地木戸（rojikido。路地の幅 1.8m で作った。違う幅は伸ばす）
  }
  // 高札場：石垣の台の上に、屋根をかけた掲示の枠を立て、お触れを書いた高札を上下2段に掲げる。台の上の手前と両脇は柵で囲む
  // p.fuda（場面のデータ。札の文を縦書きの行の並びで）があれば、5枚の札の代わりに、その文を書いた大きな札を1枚掲げる（渡し場の川高札。4.4-01）
  function kosatsu(p = {}) {
    const g = new THREE.Group(), F = new THREE.Group(), W = 6.0, D = 2.4, B = 0.9, wood = lambert(PALETTE.woodDark), shiraki = lambert(0xc8b490);
    F.add(box(W + 0.4, B, D + 0.2, lambert(PALETTE.stone), 0, B / 2, 0));                              // 石垣の台
    for (const x of [-W / 2 + 0.3, W / 2 - 0.3]) F.add(box(0.22, 4.3, 0.22, wood, x, B + 2.15, 0.1));  // 太い柱
    F.add(box(W - 0.3, 0.18, 0.2, wood, 0, B + 3.95, 0.1));                                           // 上の桁
    if (!p.fuda) F.add(box(W - 0.3, 0.14, 0.16, wood, 0, B + 2.3, 0.1));                               // 段の間の貫
    const roof = gableRoof(W + 0.4, -0.5, 0.7, B + 4.05, B + 4.6, roofMat("kawara"), { front: 0.5, back: 0.4, side: 0.15 }); roof.position.x = -(W + 0.4) / 2; F.add(roof);
    // 高札：上の段に3枚、下の段に2枚。板の上に小さな笠（雨よけ）
    if (p.fuda) { const cols = p.fuda, key = cols.join("|"), gap = Math.min(28, 300 / cols.length);
      const tex = texMat(`kosatsu:fuda:${key}`, 320, 256, (c, w, h) => { c.fillStyle = "#e6dcc4"; c.fillRect(0, 0, w, h); c.strokeStyle = "rgba(130,105,75,0.25)"; for (let y = 6; y < h; y += 9) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + 2); c.stroke(); }
        c.fillStyle = "#1f1a16"; tategaki(c, cols, w - 6 - gap / 2, 8, 15, gap); });
      g.add(box(2.7, 2.15, 0.06, shiraki, 0, B + 2.55, 0.05)); g.add(frontPlane(2.6, 2.05, tex, 0, B + 2.55, 0.015)); g.add(box(2.85, 0.05, 0.25, wood, 0, B + 3.68, 0.0));
    }
    for (const [x, y, i] of p.fuda ? [] : [[-1.9, 3.15, 0], [0, 3.15, 1], [1.9, 3.15, 2], [-1.0, 1.6, 3], [1.0, 1.6, 4]]) {
      g.add(box(1.62, 1.22, 0.06, shiraki, x, B + y, 0.05)); g.add(frontPlane(1.55, 1.15, kosatsuTex(i), x, B + y, 0.015));
      g.add(box(1.75, 0.05, 0.22, wood, x, B + y + 0.66, 0.0));
    }
    // 柵：台の上の手前と両脇に、低い縦格子
    const fence = lambert(0x8a7a5a);
    for (const [x0, z0, x1, z1] of [[-W / 2, -D / 2 + 0.1, W / 2, -D / 2 + 0.1], [-W / 2, -D / 2 + 0.1, -W / 2, D / 2 - 0.1], [W / 2, -D / 2 + 0.1, W / 2, D / 2 - 0.1]]) {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 0.25);
      for (let k = 0; k <= n; k++) { const t = k / n; F.add(box(0.04, 1.0, 0.04, fence, x0 + (x1 - x0) * t, B + 0.5, z0 + (z1 - z0) * t)); }
      for (const y of [0.35, 0.9]) F.add(box(x0 === x1 ? 0.05 : L, 0.05, x0 === x1 ? L : 0.05, fence, (x0 + x1) / 2, B + y, (z0 + z1) / 2));
    }
    // 近くは Blender の高札場（kosatsu。札が1枚の所は段の間の貫 kosatsu_nuki を外す）。札と札の笠は今の図形を重ねる
    g.add(E.Models.swap(F, ["kosatsu"], () => P("kosatsu", { drop: p.fuda ? ["kosatsu_nuki"] : [] })));
    return g;
  }
  // ---------- 裏長屋の路地の細部（6.5-01。2026-12-18。データは tools/lib/roji.mjs。設計は design/edo/roji.md） ----------
  // どれも -z が正面（どぶ板・厠・掃溜は路地の木戸の方、物干しは路地の方）。形・大きさ・色は創作
  const hash = (x, z, k = 0) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); }; // 置いた所から決まる 0〜1（同じ所はいつも同じ形）
  const dobuTex = () => texMat("dobuita", 64, 256, (c, w, h) => { // どぶ板：幅 0.5m・長さ 1.8m を 1 枚の絵に（板 6 枚。板ごとに色を少し変え、すき間は暗く）
    for (let i = 0; i < 6; i++) { const y0 = (i * h) / 6, v = [0x7d684e, 0x86705a, 0x6f5c45, 0x7a6650, 0x8a7458, 0x735f48][i];
      c.fillStyle = "#" + v.toString(16).padStart(6, "0"); c.fillRect(0, y0, w, h / 6);
      c.strokeStyle = "rgba(60,45,30,0.35)"; c.lineWidth = 1; for (let k = 0; k < 3; k++) { const yy = y0 + 6 + k * 11; c.beginPath(); c.moveTo(0, yy); c.lineTo(w, yy + (k % 2 ? 2 : -1)); c.stroke(); } // 木目
      c.fillStyle = "#2a2219"; c.fillRect(0, y0, w, 2); }
  });
  // どぶ板：路地のまん中のどぶにかぶせた板。長さ len_m を 1.8m ごとに区切り、地面の高さに沿わせる（上の面だけ。板の厚み 3cm は地面から浮かせて見せる）
  function dobuita(p, ground = () => 0) {
    const L = p.len_m || 4, W = 0.25, n = Math.max(1, Math.ceil(L / 1.8)), idx = [];
    const P2 = [], U2 = []; // 区切りごとに絵（uv）を 0 から始めるため、区切りの点は前と後ろで別に持つ
    for (let i = 0; i < n; i++) { const z0 = -L / 2 + i * 1.8, z1 = Math.min(L / 2, z0 + 1.8), v1 = (z1 - z0) / 1.8, b = P2.length / 3;
      for (const [z, v] of [[z0, 0], [z1, v1]]) for (const x of [-W, W]) { P2.push(x, ground(x, z) + 0.035, z); U2.push(x < 0 ? 0 : 1, v); }
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(P2, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(U2, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const g = new THREE.Group(); g.add(new THREE.Mesh(geo, dobuTex())); return g;
  }
  // 惣後架（長屋の共同の厠）：板囲いの小屋。床を一段上げ、前は下半分だけの戸（上はあいていて、中は暗い）。片流れの板屋根。stalls＝戸の数（1 か 2）
  function kawaya(p) {
    const n = p.stalls === 1 ? 1 : 2, W = n === 1 ? 1.0 : 1.9, D = 1.2, HF = 2.0, HB = 1.75, wood = lambert(PALETTE.wood), dark = lambert(PALETTE.woodDark), g = new THREE.Group();
    g.add(box(W, 0.3, D, dark, 0, 0.15, 0));                                                   // 床（下は便槽。一段上げる）
    g.add(box(W - 0.06, 1.7, 0.04, lambert(PALETTE.interior), 0, 1.15, -D / 2 + 0.25));         // 中の暗がり（前のあいた所から見える）
    g.add(box(W, HB - 0.3, 0.04, wood, 0, (HB + 0.3) / 2, D / 2 - 0.02));                        // 裏の板壁
    for (const s of [-1, 1]) { const h = (HF + HB) / 2; g.add(box(0.04, h - 0.3, D, wood, s * (W / 2 - 0.02), (h + 0.3) / 2, 0)); } // 横の板壁
    for (let i = 0; i <= n; i++) g.add(box(0.08, HF - 0.3, 0.08, dark, -W / 2 + (i * W) / n, (HF + 0.3) / 2, -D / 2 + 0.04)); // 前の柱
    g.add(box(W, 0.08, 0.08, dark, 0, HF - 0.04, -D / 2 + 0.04));                               // 前の鴨居
    for (let i = 0; i < n; i++) g.add(box(W / n - 0.12, 0.9, 0.03, wood, -W / 2 + ((i + 0.5) * W) / n, 0.3 + 0.45, -D / 2 + 0.02)); // 戸：下半分だけ（高さ 0.9m）
    const roof = box(W + 0.35, 0.05, D + 0.45, roofMat("ita"), 0, (HF + HB) / 2 + 0.06, -0.05); roof.rotation.x = Math.atan2(HF - HB, D); g.add(roof); // 片流れの板屋根（前が高い）
    return g;
  }
  // 掃溜（長屋の共同のごみ溜め）：板で囲った箱。中に灰色のごみ、ふたの板を1枚立てかける
  function hakidame(p) {
    const W = 1.1, D = 0.8, H = 0.6, wood = lambert(0x6a5640), g = new THREE.Group();
    for (const s of [-1, 1]) { g.add(box(W, H, 0.05, wood, 0, H / 2, s * (D / 2 - 0.025))); g.add(box(0.05, H, D - 0.1, wood, s * (W / 2 - 0.025), H / 2, 0)); }
    g.add(box(W - 0.1, 0.05, D - 0.1, lambert(0x5d574c), 0, H - 0.12, 0));                    // 中のごみ（灰・塵・野菜くず）
    for (let i = 0; i < 2; i++) g.add(box(0.16, 0.05, 0.12, lambert([0x4f5a3a, 0x8a7a62][i]), -0.2 + i * 0.35, H - 0.08, (hash(i, 2) - 0.5) * 0.4)); // 野菜くず・紙くず
    const lid = box(W, 0.04, 0.5, wood, 0, H * 0.5, D / 2 + 0.12); lid.rotation.x = -1.2; g.add(lid);
    return g;
  }
  // 物干し：長屋の戸口の軒下。壁から腕木を2本出して竿（長さ len_m）を渡し、着物・手拭い・おしめを干す。干す物と色は置いた所から決める
  const CLOTH = [0x2f4a7a, 0x3a5a8a, 0x6a4a3a, 0x8a6a4a, 0x4a5a4a, 0x5a3a4a, 0x7a3a2a];
  function monohoshi(p) {
    const L = p.len_m || 1.5, Y = 2.05, Z = -0.42, wood = lambert(PALETTE.woodDark), g = new THREE.Group(), hx = (p.seed || 0) * 1000, hz = 0;
    for (const s of [-1, 1]) g.add(box(0.05, 0.06, 0.48, wood, s * (L / 2 - 0.1), Y, Z / 2 - 0.02)); // 腕木
    g.add(box(L, 0.035, 0.035, lambert(0xb49c6a), 0, Y + 0.05, Z));                             // 竹の竿
    // 布は両面の薄い板（三角形 2つ。前は箱で 12。町じゅうで 2千か所あるので、見ている所の三角形が 2割ふえた）
    const r = hash(hx, hz), cm = (col) => lambert(col, { side: THREE.DoubleSide }), cloth = (w, h, x, col, dz = 0) => g.add(frontPlane(w, h, cm(col), x, Y + 0.03 - h / 2, Z + dz));
    if (r < 0.45) { const col = CLOTH[Math.floor(hash(hx, hz, 1) * CLOTH.length)], w = Math.min(1.25, L - 0.2); cloth(w, 0.42, 0, col); // 着物：袖に竿を通し、両袖を広げる（上の 0.42m）
      g.add(frontPlane(0.62, 0.85, cm(col), 0, Y + 0.03 - 0.42 - 0.425, Z)); g.add(frontPlane(0.03, 0.8, cm(0x2a2420), 0.06, Y + 0.03 - 0.42 - 0.4, Z - 0.006)); } // 身ごろ（裾まで）と、前の合わせの線
    else { let x = -L / 2 + 0.2; for (let i = 0; x < L / 2 - 0.25 && i < 5; i++) { const k = hash(hx, hz, i + 2), w = k < 0.5 ? 0.32 : 0.45, h = k < 0.5 ? 0.75 : 0.42;
      cloth(w, h, x + w / 2, k < 0.5 ? (k < 0.25 ? 0xe8e2d6 : 0x3a5a8a) : 0xece6da); x += w + 0.12; } } // 手拭い（白・藍）とおしめ（白）
    return g;
  }
  // 歩けない所（walk.js）と用語の札（glossary.js）
  const FA0 = { blockOf: { kawaya: (p) => { const W = p.stalls === 1 ? 1.0 : 1.9; return [[-W / 2 - 0.05, W / 2 + 0.05, -0.65, 0.65]]; }, hakidame: () => [[-0.6, 0.6, -0.45, 0.45]] },
    gloss: { kawaya: () => ["惣後架", 2.2, 1.0], hakidame: () => ["掃溜", 1.0, 0.6], dobuita: (p) => ["どぶ板", 0.4, Math.min(1.5, (p.len_m || 2) / 2)], monohoshi: () => ["物干し", 2.3, 0.8, -0.4] } };

  // kinds：種類 → 形を作る関数。ほかのファイル（宿場の部品 shuku.js）から足せる。
  // blockOf：歩けない所（種類 → 置いた向きの長方形 [x0, x1, z0, z1] の一覧。walk.js）。gloss：用語の説明（種類 → [用語, 高さ, 半径, 中心の奥へのずれ]。glossary.js）
  E.Facilities = { kinds: { kido, jishinban, hinaichi, shrine, ido, rojikido, kosatsu, dobuita, kawaya, hakidame, monohoshi }, blockOf: { ...FA0.blockOf }, gloss: { ...FA0.gloss }, tategaki, BRUSH, shojiTex,
    build(kind, p, ground) { return this.kinds[kind]?.(p, ground) ?? null; } };
})();
