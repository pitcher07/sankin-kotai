// 町家・土蔵を部品から組み立てる。
// 建物ごとの座標：x＝間口方向（0〜F）、z＝奥行方向（0＝通りに面した正面 → D＝奥）、y＝上。正面は -z 側を向く。
// 寸法はメートル。データの値（buildings.geojson の properties）から spec を作って E.Machiya.build(spec) を呼ぶ。
(function () {
  const E = (window.EDO3D = window.EDO3D || {});

  // ---------- 色と模様（使い回すため、キーごとに1つだけ作る） ----------
  const PALETTE = {
    wood: 0x8f6f4c, woodDark: 0x5a4330, plaster: 0xebe3d0, black: 0x2f2c29, kawara: 0x646d78, ita: 0x8a6c4c,
    interior: 0x2a2420, floor: 0x9c8466, stone: 0x8d877d, scaffold: 0xb8996a,
    nokiura: 0x6e5842, gable: 0xd6ccb5, // 軒裏の木部、妻壁（空と紛れない少し落ち着いた漆喰色）
  };
  const ROOF_T = 0.18; // 屋根の厚み（m）
  const NOREN_COLOR = { 藍: "#25406a", 茶: "#6b4a2b", 柿: "#b0623a", 白: "#e9e3d3" };
  const cache = new Map();
  const once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
  const lambert = (color, opts = {}) => once(`m:${color}:${JSON.stringify(opts)}`, () => new THREE.MeshLambertMaterial({ color, ...opts }));
  const canvasTex = (key, w, h, draw, repeat) => once(`t:${key}`, () => {
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h; draw(cv.getContext("2d", { willReadFrequently: true }), w, h); // willReadFrequently：GPU を使わずに描く。使うと、町を描いている GPU の順番待ちに巻きこまれて、歩いている途中で長く止まることがある（京橋で 3.6 秒。7.9-07）
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    return t;
  });
  const texMat = (key, w, h, draw, opts = {}) => once(`tm:${key}`, () => {
    const map = canvasTex(key, w, h, draw, opts.repeat);
    if (opts.meters) map.repeat.set(...opts.meters); // UVがメートルの形に貼るとき、1枚が何mか
    return new THREE.MeshLambertMaterial({ map, transparent: !!opts.transparent, side: opts.side ?? THREE.FrontSide, alphaTest: opts.transparent ? 0.3 : 0 });
  });

  // ---------- 質感素材（画像。なければ色・手描きの模様で代用） ----------
  const T = E.Tex;
  // 実寸で貼る材質（形のUVはメートル）
  const surface = (id, fallback, opts = {}) => T.has(id)
    ? once(`s:${id}:${JSON.stringify(opts)}`, () => new THREE.MeshLambertMaterial({ map: T.tex(id), ...opts }))
    : lambert(opts.color ?? fallback, opts);
  const WALL = { plaster: ["T003", PALETTE.plaster], black: ["T004", PALETTE.black], wood: ["T005", PALETTE.wood] };
  const wallOf = (kind, opts) => surface(WALL[kind][0], WALL[kind][1], opts);
  // 手描きの模様の下地に、壁の素材画像を敷く（scale：画像1枚を何pxに描くか）
  const fillBg = (c, w, h, id, color, sx, sy = sx) => {
    c.fillStyle = color; c.fillRect(0, 0, w, h);
    const im = T.image(id); if (!im) return;
    const pat = c.createPattern(im, "repeat"); pat.setTransform(new DOMMatrix().scale(sx / im.width, sy / im.height));
    c.fillStyle = pat; c.fillRect(0, 0, w, h);
  };

  // 瓦・板葺き
  // 茅葺（宿場・村の家。4.2）：枯れた茅の色に、軒へ向かう細いすじ
  const kayaMat = () => texMat("kaya", 64, 64, (c, w, h) => { c.fillStyle = "#9a8a62"; c.fillRect(0, 0, w, h);
    let k = 7; const r = () => ((k = (k * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 90; i++) { c.strokeStyle = r() < 0.5 ? "rgba(110,96,66,0.55)" : "rgba(176,160,118,0.5)"; c.lineWidth = 1 + r(); const x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 3, y + 6 + r() * 12); c.stroke(); } }, { repeat: true, side: THREE.DoubleSide, meters: [1 / 1.6, 1 / 1.6] });
  const roofMat = (kind) => kind === "kaya" ? kayaMat() : kind === "ita"
    ? (T.has("T002") ? surface("T002", PALETTE.ita, { side: THREE.DoubleSide })
      : texMat("ita", 64, 64, (c, w, h) => { c.fillStyle = "#8a6c4c"; c.fillRect(0, 0, w, h); c.strokeStyle = "#6e5338"; c.lineWidth = 3; for (let y = 8; y < h; y += 16) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } }, { repeat: true, side: THREE.DoubleSide, meters: [1 / 1.2, 1 / 0.9] }))
    : (T.has("T001") ? surface("T001", PALETTE.kawara, { side: THREE.DoubleSide })
      : texMat("kawara", 64, 64, (c, w, h) => { c.fillStyle = "#646d78"; c.fillRect(0, 0, w, h); c.strokeStyle = "#4a515a"; c.lineWidth = 4; for (let y = 6; y < h; y += 16) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } c.strokeStyle = "#7a838d"; c.lineWidth = 1.5; for (let x = 4; x < w; x += 16) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } }, { repeat: true, side: THREE.DoubleSide, meters: [1 / 1.2, 1 / 0.9] }));
  // 格子（1階）。画像があれば実寸で貼る
  const koshiMat = () => T.has("T006") ? surface("T006", PALETTE.woodDark)
    : texMat("koshi", 128, 128, (c, w, h) => { c.fillStyle = "#3a2c20"; c.fillRect(0, 0, w, h); c.fillStyle = "#8f6f4c"; for (let x = 0; x < w; x += 8) c.fillRect(x, 0, 5, h); c.fillRect(0, 0, w, 6); c.fillRect(0, h - 6, w, 6); }, { repeat: true, meters: [1 / 2.0, 1 / 2.7] });
  // 虫籠窓（厨子二階の塗り壁に縦の細い窓）
  const mushikoMat = (black) => texMat(`mushiko:${black}`, 256, 64, (c, w, h) => { const wc = black ? "#2f2c29" : "#ebe3d0"; fillBg(c, w, h, black ? "T004" : "T003", wc, 213, 128);
    for (const cx of [w * 0.25, w * 0.75]) { c.fillStyle = "#2a2420"; c.fillRect(cx - 34, 18, 68, 30); c.fillStyle = black ? "#3a3632" : "#e2d8c2"; for (let x = cx - 30; x < cx + 32; x += 9) c.fillRect(x, 18, 5, 30); } }, { repeat: true });
  // 2階の格子窓
  const mado2Mat = () => texMat("mado2", 256, 96, (c, w, h) => { fillBg(c, w, h, "T005", "#8f6f4c", 256, 192); c.fillStyle = "#2a2420"; c.fillRect(16, 22, w - 32, 54); c.fillStyle = "#a88560"; for (let x = 18; x < w - 16; x += 10) c.fillRect(x, 22, 4, 54); }, { repeat: true });
  // 旅籠の2階：通りに面して障子を並べる（幅1.8m分を1枚に描き、間口に合わせて繰り返す）
  const shoji2Mat = () => texMat("shoji2", 128, 128, (c, w, h) => { fillBg(c, w, h, "T005", "#8f6f4c", 128, 128);
    c.fillStyle = "#efe7d4"; c.fillRect(6, 26, w - 12, 78); c.strokeStyle = "#6a5644"; c.lineWidth = 2;
    for (let x = 6; x <= w - 6; x += (w - 12) / 4) { c.beginPath(); c.moveTo(x, 26); c.lineTo(x, 104); c.stroke(); }
    for (let y = 26; y <= 104; y += 19.5) { c.beginPath(); c.moveTo(6, y); c.lineTo(w - 6, y); c.stroke(); }
    c.lineWidth = 4; c.strokeRect(6, 26, w - 12, 78); c.beginPath(); c.moveTo(w / 2, 26); c.lineTo(w / 2, 104); c.stroke(); }, { repeat: true });
  // 連子格子（宿場の旅籠の2階。5.1-05-01）：奥の障子の白に、細い縦の連子（1m に 8本。幅1mを1枚に描く）
  const renjiMat = () => texMat("renji", 64, 64, (c, w, h) => { c.fillStyle = "#d9cfb8"; c.fillRect(0, 0, w, h); c.fillStyle = "#5a4330";
    for (let i = 0; i < 8; i++) c.fillRect(i * 8 + 2, 0, 4, h); c.fillRect(0, 0, w, 4); c.fillRect(0, h - 4, w, 4); }, { repeat: true });
  // 板壁の低い2階の小窓（宿場の板葺きの厨子二階。5.1-05-01）：木の枠に縦の格子、奥は暗い
  const itaMadoMat = () => texMat("itamado", 64, 40, (c, w, h) => { c.fillStyle = "#5a4330"; c.fillRect(0, 0, w, h); c.fillStyle = "#231d18"; c.fillRect(5, 5, w - 10, h - 10);
    c.fillStyle = "#6a5038"; for (let i = 0; i < 6; i++) c.fillRect(5 + ((w - 10) * (i + 0.5)) / 6 - 1.5, 5, 3, h - 10); });
  // 横の看板（旅籠の看板懸け。5.1-05-01）：字は右から左へ1字ずつ
  const yokoSignMat = (text) => texMat(`yoko:${text}`, 256, 80, (c, w, h) => { c.fillStyle = "#2b2620"; c.fillRect(0, 0, w, h); c.strokeStyle = "#6a5644"; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
    const chars = [...(text || "")].slice(0, 5), fs = Math.min(56, (w - 24) / Math.max(1, chars.length)); c.fillStyle = "#e9d9a8"; c.font = `${fs}px "Yuji Syuku", "Yu Mincho", "Hiragino Mincho ProN", serif`; c.textAlign = "center"; c.textBaseline = "middle";
    chars.forEach((ch, i) => c.fillText(ch, w / 2 + (((chars.length - 1) / 2 - i) * (w - 24)) / Math.max(chars.length, 3), h / 2 + 2)); });
  // 掛行灯（旅籠・茶屋の軒先の、屋号を書いた箱形の行灯）の紙の面
  const andonMat = (text) => texMat("andon:" + text, 64, 128, (c, w, h) => { c.fillStyle = "#f1e6cc"; c.fillRect(0, 0, w, h); c.strokeStyle = "#3a2c20"; c.lineWidth = 5; c.strokeRect(2, 2, w - 4, h - 4);
    const chars = [...(text || "")].slice(0, 4), fs = Math.min(40, (h - 16) / Math.max(1, chars.length)); c.fillStyle = "#1f1a16"; c.font = fs + 'px "Yuji Syuku", "Yu Mincho", "Hiragino Mincho ProN", serif'; c.textAlign = "center"; c.textBaseline = "middle";
    chars.forEach((ch, i) => c.fillText(ch, w / 2, 8 + fs * (i + 0.5) + (h - 16 - fs * chars.length) / 2)); });
  // 土蔵の窓（観音扉）
  const kuraMadoMat = (black) => texMat(`kuramado:${black}`, 128, 128, (c, w, h) => { fillBg(c, w, h, black ? "T004" : "T003", black ? "#2f2c29" : "#ebe3d0", 140); c.fillStyle = "#1e1b19"; c.fillRect(38, 38, 52, 52); c.fillStyle = black ? "#3d3935" : "#d8cfba"; c.fillRect(24, 34, 14, 60); c.fillRect(90, 34, 14, 60); }, { repeat: true });
  // 海鼠壁。画像があれば実寸で貼る
  const namakoMat = () => T.has("T010") ? surface("T010", 0x4a4d52)
    : texMat("namako", 128, 128, (c, w, h) => { c.fillStyle = "#4a4d52"; c.fillRect(0, 0, w, h); c.strokeStyle = "#e4dccb"; c.lineWidth = 6; c.save(); c.translate(w / 2, h / 2); c.rotate(Math.PI / 4); for (let i = -128; i < 128; i += 32) { c.beginPath(); c.moveTo(i, -128); c.lineTo(i, 128); c.stroke(); c.beginPath(); c.moveTo(-128, i); c.lineTo(128, i); c.stroke(); } c.restore(); }, { repeat: true, meters: [1 / 1.2, 1 / 1.2] });

  // 暖簾（色と紋）。紋は「丸に七」→丸の中に「七」、「井桁に三」→井桁と「三」など、簡易に描く
  function drawMon(c, cx, cy, r, mon, fg) {
    c.strokeStyle = fg; c.fillStyle = fg; c.lineWidth = r * 0.14;
    let ch = "";
    if (!mon) return;
    if (mon.includes("に")) ch = mon.split("に").pop(); else if (mon === "丸紋") ch = "○"; else if (mon === "屋号の字") ch = "◇"; else ch = mon.slice(-1);
    const ring = /^丸/.test(mon) || mon === "丸紋";
    if (ring) { c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke(); }
    if (/^井桁/.test(mon) || mon === "井桁") { for (const d of [-0.35, 0.35]) { c.fillRect(cx + d * r - r * 0.07, cy - r, r * 0.14, r * 2); c.fillRect(cx - r, cy + d * r - r * 0.07, r * 2, r * 0.14); } if (mon === "井桁") return; }
    if (/^山形/.test(mon) || mon === "山形") { c.beginPath(); c.moveTo(cx - r, cy - r * 0.1); c.lineTo(cx, cy - r * 0.8); c.lineTo(cx + r, cy - r * 0.1); c.stroke(); if (mon === "山形") return; }
    if (/^バツ/.test(mon)) { c.beginPath(); c.moveTo(cx - r * 0.8, cy - r * 0.8); c.lineTo(cx + r * 0.8, cy + r * 0.8); c.moveTo(cx + r * 0.8, cy - r * 0.8); c.lineTo(cx - r * 0.8, cy + r * 0.8); c.stroke(); }
    if (mon === "菱") { c.beginPath(); c.moveTo(cx, cy - r); c.lineTo(cx + r, cy); c.lineTo(cx, cy + r); c.lineTo(cx - r, cy); c.closePath(); c.stroke(); return; }
    if (mon === "一文字") ch = "一";
    if (ch === "○") return;
    c.font = `bold ${Math.round(r * 1.25)}px "Yu Mincho", "Hiragino Mincho ProN", serif`; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(ch, cx, cy + r * 0.05);
  }
  const norenMat = (color, mon) => texMat(`noren:${color}:${mon}`, 256, 128, (c, w, h) => {
    const bg = NOREN_COLOR[color] || NOREN_COLOR["藍"], fg = color === "白" ? "#25406a" : "#efe8d8";
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    const im = T.image("T007");
    if (im) { // 藍の布地の画像の濃淡（織り目・染めむら）を、暖簾の色に移す
      fillBg(c, w, h, "T007", bg, 180);
      const d = c.getImageData(0, 0, w, h), a = T.avg("T007"), al = 0.299 * a[0] + 0.587 * a[1] + 0.114 * a[2];
      const col = new THREE.Color(bg), rgb = [col.r * 255, col.g * 255, col.b * 255];
      for (let i = 0; i < d.data.length; i += 4) {
        const k = (0.299 * d.data[i] + 0.587 * d.data[i + 1] + 0.114 * d.data[i + 2]) / al;
        for (let ch = 0; ch < 3; ch++) d.data[i + ch] = Math.min(255, rgb[ch] * k);
      }
      c.putImageData(d, 0, 0);
    }
    c.fillStyle = "rgba(0,0,0,0.25)"; for (let x = w / 3; x < w; x += w / 3) c.fillRect(x - 1, 20, 3, h); // 布の切れ目
    drawMon(c, w / 2, h * 0.42, h * 0.26, mon, fg);
  }, { side: THREE.DoubleSide });
  // 看板（縦書き）
  const signMat = (text, bg = "#e9e1cf", fg = "#1f1a16") => texMat(`sign:${text}:${bg}`, 64, 256, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = "#3a2c20"; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
    const chars = [...(text || "")].slice(0, 6), fs = Math.min(46, (h - 24) / Math.max(1, chars.length));
    c.fillStyle = fg; c.font = `${fs}px "Yuji Syuku", "Yu Mincho", "Hiragino Mincho ProN", serif`; c.textAlign = "center"; c.textBaseline = "middle"; // 毛筆書体
    chars.forEach((ch, i) => c.fillText(ch, w / 2, 14 + fs * (i + 0.5)));
  });

  // ---------- 店の中（3.10） ----------
  const GODOT = /,godot\b/.test(location.hash); // Godot へ書き出すとき（tools/godot/export_scene.mjs）
  // 業種 → 売り物の見せ方。棚の模様（奥の壁）と、床に置く品物を変える
  const GOODS = { 呉服: "cloth", 太物: "cloth", 古着: "cloth", 仕立屋: "cloth", 足袋: "cloth",
    薬種: "drawer", 煙草: "drawer", 小間物: "drawer", 扇: "drawer", 蝋燭: "drawer", 両替: "drawer",
    "酒・醤油": "barrel", 油: "barrel", 茶: "jar", 米: "bale", 乾物: "bale", 鰹節: "bale",
    瀬戸物: "ware", 塗物: "ware", 打刃物: "ware", 傘: "ware", 荒物: "ware", 古道具: "ware", 桶屋: "ware", 菓子: "ware", 紙: "ware", 書物: "ware", 帳面: "ware", 雛人形: "ware",
    蕎麦: "food", 煮売り: "food", 茶屋: "food", 草鞋: "ware", 魚: "ware", 鍛冶: "ware", 麦藁細工: "straw", 和中散: "drawer", 寄木細工: "ware" };
  const STRAW = ["#b8403a", "#3a5a9a", "#d8b040", "#4a8a4a", "#7a4a8a", "#d8c070"]; // 麦わら細工：五色に染めた麦わらと、染めない麦わらの色
  const CLOTH = ["#2b4466", "#6b4a2b", "#8a3a34", "#4a5a4a", "#5a5a66", "#a08050", "#3a3a40", "#7a5a6a"];
  // 奥の壁の模様（幅2.7m・高さ2.4m分を1枚に描き、間口に合わせて横に繰り返す）
  const goodsMat = (cat) => texMat(`goods:${cat}`, 256, 224, (c, w, h) => {
    c.fillStyle = "#3a2e24"; c.fillRect(0, 0, w, h);
    let k = 0; const rnd = () => ((k = (k * 9301 + 49297) % 233280) / 233280);
    const shelves = (n) => { c.fillStyle = "#6a5038"; for (let i = 1; i <= n; i++) c.fillRect(0, (h * i) / (n + 1) - 3, w, 6); c.fillRect(0, 0, 6, h); c.fillRect(w - 6, 0, 6, h); };
    if (cat === "cloth") { // 反物を棚に積む
      shelves(3); for (let r = 0; r < 4; r++) for (let x = 8; x < w - 14; x += 14) { c.fillStyle = CLOTH[Math.floor(rnd() * CLOTH.length)]; const y1 = (h * (r + 1)) / 4 - 4, hh = 14 + rnd() * 22; c.fillRect(x, y1 - hh, 12, hh); }
    } else if (cat === "drawer") { // 百味箪笥：小さな引き出しがずらりと並ぶ
      c.fillStyle = "#5a4028"; c.fillRect(6, 6, w - 12, h - 12);
      for (let y = 10; y < h - 16; y += 21) for (let x = 10; x < w - 20; x += 30) { c.fillStyle = "#7a5a3a"; c.fillRect(x, y, 27, 18); c.fillStyle = "#c8b080"; c.fillRect(x + 11, y + 7, 5, 4); }
    } else if (cat === "barrel" || cat === "jar") { // 樽・茶壺を棚に並べる
      shelves(2); for (let r = 0; r < 3; r++) for (let x = 14; x < w - 20; x += 34) { const y1 = (h * (r + 1)) / 3 - 4;
        c.fillStyle = cat === "jar" ? (rnd() < 0.5 ? "#6a5a48" : "#7a6a4e") : "#8a6a44"; if (cat === "jar") { c.beginPath(); c.ellipse(x + 13, y1 - 18, 13, 18, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = "#c8b890"; c.fillRect(x + 7, y1 - 40, 12, 6); }
        else { c.fillRect(x, y1 - 40, 28, 40); c.fillStyle = "#3a2a1a"; c.fillRect(x, y1 - 32, 28, 3); c.fillRect(x, y1 - 10, 28, 3); c.fillStyle = "#e6dcc4"; c.fillRect(x + 8, y1 - 26, 12, 12); } }
    } else if (cat === "bale") { // 俵・箱を積む
      for (let r = 0; r < 4; r++) for (let x = 4 + (r % 2) * 20; x < w - 30; x += 40) { c.fillStyle = r % 2 ? "#b89a62" : "#a88a58"; c.beginPath(); c.ellipse(x + 18, h - 22 - r * 34, 19, 16, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = "#7a6038"; c.lineWidth = 2; c.stroke(); }
    } else if (cat === "ware") { // 瀬戸物・塗物・小物を棚に並べる
      shelves(3); for (let r = 0; r < 4; r++) for (let x = 10; x < w - 16; x += 18 + rnd() * 10) { const y1 = (h * (r + 1)) / 4 - 4, t = rnd();
        c.fillStyle = t < 0.3 ? "#d8d4c8" : t < 0.5 ? "#2a3a5a" : t < 0.7 ? "#6a2a22" : "#8a7050"; if (t < 0.5) { c.beginPath(); c.ellipse(x + 7, y1 - 7, 8, 7, 0, 0, Math.PI * 2); c.fill(); } else c.fillRect(x, y1 - 12 - t * 10, 14, 12 + t * 10); }
    } else if (cat === "straw") { // 麦わら細工：五色の小箱を棚に並べ、上の段に編んだ細工（玩具）を下げる
      shelves(3); for (let r = 1; r < 4; r++) for (let x = 8; x < w - 16; x += 16 + rnd() * 8) { const y1 = (h * (r + 1)) / 4 - 4, hh = 8 + rnd() * 10;
        c.fillStyle = STRAW[Math.floor(rnd() * STRAW.length)]; c.fillRect(x, y1 - hh, 13, hh); c.fillStyle = STRAW[Math.floor(rnd() * 5)]; c.fillRect(x + 2, y1 - hh + 2, 9, 2); }
      for (let x = 14; x < w - 10; x += 22) { c.fillStyle = "#d8c070"; c.fillRect(x + 4, 0, 1, 14 + (x % 3) * 4); c.fillStyle = STRAW[(x / 22 | 0) % STRAW.length];
        c.beginPath(); c.ellipse(x + 4, 22 + (x % 3) * 4, 7, 8, 0, 0, Math.PI * 2); c.fill(); }
    } else if (cat === "food") { // 板壁に品書きの紙を下げる
      c.fillStyle = "#4a3a2c"; c.fillRect(0, 0, w, h); for (let x = 12; x < w - 20; x += 26) { c.fillStyle = "#e6dcc4"; c.fillRect(x, 24, 18, 60); c.fillStyle = "#2a2420"; for (let y = 32; y < 78; y += 11) c.fillRect(x + 7, y, 4, 7); }
      c.fillStyle = "#5a4636"; c.fillRect(0, h * 0.55, w, h * 0.45); c.fillStyle = "#6a5a4a"; for (let x = 20; x < w; x += 64) c.fillRect(x, h * 0.6, 44, 30); // 棚の器
    } else { // 住まい・職人：奥の襖
      c.fillStyle = "#c8bca0"; c.fillRect(0, 0, w, h); c.fillStyle = "#3a2e24"; for (let x = 0; x < w; x += w / 4) c.fillRect(x, 0, 5, h); c.fillRect(0, 0, w, 6); c.fillRect(0, h - 8, w, 8);
      c.fillStyle = "#2a2420"; for (let x = w / 8; x < w; x += w / 4) c.fillRect(x - 3, h * 0.5, 6, 10);
    }
  }, { repeat: true });

  // ---------- 形の部品 ----------
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(E.meterUV(new THREE.BoxGeometry(w, h, d)), mat); m.position.set(x, y, z); return m; };
  // 正面向きの板（UVはメートル。素材画像を実寸で貼る用）
  const frontPlaneM = (w, h, mat, x, y, z) => { const m = frontPlane(w, h, mat, x, y, z); const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h); return m; };
  // 正面向き（-z を向く）の板
  const frontPlane = (w, h, mat, x, y, z, repeatX = 1) => {
    const geo = new THREE.PlaneGeometry(w, h);
    if (repeatX !== 1) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * repeatX); } // 模様を横に繰り返す
    const m = new THREE.Mesh(geo, mat); m.rotation.y = Math.PI; m.position.set(x, y, z); return m;
  };
  // 切妻屋根（棟は間口方向）。z0〜z1 にかけ、eave で軒、ridge で棟
  // lite＝遠くの簡略版用。斜面2枚と妻だけにして、頂点を減らす
  function gableRoof(F, z0, z1, eave, ridge, mat, over = { front: 0.6, back: 0.4, side: 0.05 }, lite = false) {
    const zc = (z0 + z1) / 2, slope = (ridge - eave) / (zc - z0);
    const zf = z0 - over.front, yf = eave - slope * over.front, zb = z1 + over.back, yb = eave - slope * over.back;
    const xl = -over.side, xr = F + over.side;
    const v = [
      xl, yf, zf, xr, yf, zf, xr, ridge, zc, xl, yf, zf, xr, ridge, zc, xl, ridge, zc, // 表側の斜面
      xl, ridge, zc, xr, ridge, zc, xr, yb, zb, xl, ridge, zc, xr, yb, zb, xl, yb, zb, // 裏側の斜面
    ];
    const sf = Math.hypot(zc - zf, ridge - yf), sb = Math.hypot(zb - zc, ridge - yb);
    const uv = [xl, 0, xr, 0, xr, sf, xl, 0, xr, sf, xl, sf, xl, 0, xr, 0, xr, sb, xl, 0, xr, sb, xl, sb]; // UVはメートル
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(g, mat));
    if (lite) {
      const tri = new THREE.BufferGeometry();
      tri.setAttribute("position", new THREE.Float32BufferAttribute([0, eave, z0, 0, ridge, zc, 0, eave, z1, F, eave, z0, F, eave, z1, F, ridge, zc], 3));
      tri.setAttribute("uv", new THREE.Float32BufferAttribute([z0, eave, zc, ridge, z1, eave, z0, eave, z1, eave, zc, ridge], 2));
      tri.computeVertexNormals(); grp.add(new THREE.Mesh(tri, wallOf("plaster", { side: THREE.DoubleSide, color: 0xe6ddcc })));
      return grp;
    }
    // 屋根の厚み：裏面（軒裏）と縁（鼻隠し・螺羽）。見上げたときに薄い板に見えないように
    const T = ROOF_T, yfT = yf - T, ybT = yb - T, rT = ridge - T;
    const under = [
      xl, yfT, zf, xr, rT, zc, xr, yfT, zf, xl, yfT, zf, xl, rT, zc, xr, rT, zc,
      xl, rT, zc, xr, ybT, zb, xr, rT, zc, xl, rT, zc, xl, ybT, zb, xr, ybT, zb,
    ];
    const ug = new THREE.BufferGeometry(); ug.setAttribute("position", new THREE.Float32BufferAttribute(under, 3)); ug.computeVertexNormals();
    grp.add(new THREE.Mesh(ug, lambert(PALETTE.nokiura, { side: THREE.DoubleSide })));
    const rim = [
      xl, yf, zf, xr, yfT, zf, xr, yf, zf, xl, yf, zf, xl, yfT, zf, xr, yfT, zf, // 表の軒先
      xl, yb, zb, xr, yb, zb, xr, ybT, zb, xl, yb, zb, xr, ybT, zb, xl, ybT, zb, // 裏の軒先
    ];
    for (const x of [xl, xr]) rim.push(x, yf, zf, x, ridge, zc, x, rT, zc, x, yf, zf, x, rT, zc, x, yfT, zf, x, ridge, zc, x, yb, zb, x, ybT, zb, x, ridge, zc, x, ybT, zb, x, rT, zc); // 両端の螺羽
    const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.Float32BufferAttribute(rim, 3)); rg.computeVertexNormals();
    grp.add(new THREE.Mesh(rg, lambert(PALETTE.woodDark, { side: THREE.DoubleSide })));
    // 妻（両端の三角の壁）。空の色と紛れないよう、少し落ち着いた漆喰色
    const tri = new THREE.BufferGeometry();
    tri.setAttribute("position", new THREE.Float32BufferAttribute([0, eave, z0, 0, ridge - T, zc, 0, eave, z1, F, eave, z0, F, eave, z1, F, ridge - T, zc], 3));
    tri.setAttribute("uv", new THREE.Float32BufferAttribute([z0, eave, zc, ridge - T, z1, eave, z0, eave, z1, eave, zc, ridge - T], 2));
    tri.computeVertexNormals();
    grp.add(new THREE.Mesh(tri, wallOf("plaster", { side: THREE.DoubleSide, color: 0xe6ddcc })));
    // 棟
    grp.add(box(F + over.side * 2, 0.32, 0.38, lambert(mat === roofMat("ita") ? PALETTE.woodDark : mat === roofMat("kaya") ? 0x7a6a48 : 0x3f454c), F / 2, ridge + 0.1, zc));
    return grp;
  }
  // 茅葺きの寄棟・入母屋の屋根の形（棟は x の向き。5.1-05-01。広重の保土ヶ谷・藤沢・大磯、ベアトの写真：茅葺きは寄棟・入母屋）。
  // 主屋 z0..z1 の軒の高さ eave（壁の線で）・勾配 pitch・軒の出 o（前後と横）。四方の軒は同じ高さ。
  // 横の軒の出は、妻の側の壁の上（wallTop）が屋根の上に出ないだけとる（隣の家と軒が重なりすぎないように、それより出さない）。
  // ts：入母屋の妻の下の端（隅の斜面の上の端）が、軒から棟までのどこか（割合）。1 で寄棟。T：茅の厚み（鉛直）。
  // 返すもの：上の面・軒裏・軒の縁と妻の裏打ちの三角形の点の並び（UV つき）、棟の範囲、隅棟の線、入母屋の妻の三角。今の図形（下の hipRoof）と Blender の部材（ie_kit.js）が使う
  function hipShape(F, z0, z1, eave, pitch, o, wallTop, ts = 1, T = 0.5) {
    const hd = (z1 - z0) / 2, zr = z0 + hd, yr = eave + pitch * hd, ye = eave - pitch * o;
    const sd = Math.max(0.35, (wallTop + 0.05 - ye) / pitch - 0.05), ex0 = -sd, ex1 = F + sd, ez0 = z0 - o, ez1 = z1 + o, W = ex1 - ex0;
    const inset = Math.min(hd + o, (W - 1.2) / 2); // 棟は 1.2m より短くしない（間口の狭い家は、妻の側の斜面を急にする）
    const xg0 = ex0 + inset * ts, xg1 = ex1 - inset * ts, ys = ye + (yr - ye) * ts, zf = ez0 + (zr - ez0) * ts, zb = ez1 - (ez1 - zr) * ts;
    const A = [ex0, ye, ez0], B = [ex1, ye, ez0], C = [ex1, ye, ez1], D = [ex0, ye, ez1];
    const Fl = [xg0, ys, zf], Fr = [xg1, ys, zf], Bl = [xg0, ys, zb], Br = [xg1, ys, zb], R0 = [xg0, yr, zr], R1 = [xg1, yr, zr];
    const top = [], under = [], rim = [];
    // 面（凸な多角形）を、外向き out に合わせた向きの三角形にして out の並びに足す（UV はメートル。茅の筋が斜面に沿うように）
    const poly = (arr, pts, out, dy = 0) => {
      const p = pts.map((v) => [v[0], v[1] + dy, v[2]]), a = p[0], b = p[1], c = p[2];
      const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
      if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) p.reverse();
      for (let i = 1; i < p.length - 1; i++) for (const v of [p[0], p[i], p[i + 1]]) arr.push(v, Math.abs(out[0]) > Math.abs(out[2]) ? [v[2], v[1] * 1.6] : [v[0], v[1] * 1.6]);
    };
    const faces = [[[A, B, Fr, Fl], [0, 0.6, -1]], [[C, D, Bl, Br], [0, 0.6, 1]], [[D, A, Fl, Bl], [-1, 0.6, 0]], [[B, C, Br, Fr], [1, 0.6, 0]]];
    if (ts < 0.999) faces.push([[Fl, Fr, R1, R0], [0, 0.6, -1]], [[Br, Bl, R0, R1], [0, 0.6, 1]]);
    for (const [pts, out] of faces) { poly(top, pts, out); poly(under, pts, [-out[0], -1, -out[2]], -T); }
    for (const [a, b, out] of [[A, B, [0, 0, -1]], [B, C, [1, 0, 0]], [C, D, [0, 0, 1]], [D, A, [-1, 0, 0]]]) poly(rim, [a, b, [b[0], b[1] - T - 0.03, b[2]], [a[0], a[1] - T - 0.03, a[2]]], out); // 軒の縁（茅の厚みの切り口）
    const gables = ts < 0.999 ? [[xg0, -1], [xg1, 1]].map(([x, s]) => { // 入母屋の妻：茅の厚みの切り口を裏打ちし（下の五角形）、その前に妻の板（呼ぶ側）
      poly(rim, [[x, ys - T, zf], [x, ys - T, zb], [x, ys, zb], [x, yr, zr], [x, ys, zf]], [s, 0, 0]); return { x, s, y0: ys, y1: yr, zr, hw: (zb - zf) / 2 }; }) : [];
    return { top, under, rim, ridge: [xg0, xg1, yr, zr], hips: [[A, Fl], [B, Fr], [C, Br], [D, Bl]], gables, sd, ye };
  }
  // 点の並び（[点, UV] の組）→ 形
  const geoOf = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(arr.flatMap((v, i) => (i % 2 ? [] : v)), 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(arr.flatMap((v, i) => (i % 2 ? v : [])), 2)); g.computeVertexNormals(); return g; };
  // 茅葺きの寄棟・入母屋（今の図形）。lite＝遠くの簡略版（上の面と妻だけ）
  function hipRoof(F, z0, z1, eave, pitch, o, wallTop, ts, lite = false) {
    const S = hipShape(F, z0, z1, eave, pitch, o, wallTop, ts), grp = new THREE.Group(), dark = lambert(0x7a6a48, { side: THREE.DoubleSide });
    grp.add(new THREE.Mesh(geoOf(S.top), roofMat("kaya")));
    if (!lite) grp.add(new THREE.Mesh(geoOf(S.under), lambert(PALETTE.nokiura)));
    if (!lite || S.gables.length) grp.add(new THREE.Mesh(geoOf(S.rim), dark));
    if (lite) return grp;
    const [x0, x1, yr, zr] = S.ridge; grp.add(box(x1 - x0 + 0.3, 0.4, 0.8, lambert(0x7a6a48), (x0 + x1) / 2, yr + 0.1, zr)); // 棟（茅の厚い棟）
    for (const gb of S.gables) { const t = new THREE.BufferGeometry(); // 妻の板
      t.setAttribute("position", new THREE.Float32BufferAttribute([gb.x + gb.s * 0.02, gb.y0, gb.zr - gb.hw * 0.9, gb.x + gb.s * 0.02, gb.y0, gb.zr + gb.hw * 0.9, gb.x + gb.s * 0.02, gb.y0 + (gb.y1 - gb.y0) * 0.9, gb.zr], 3)); t.computeVertexNormals();
      grp.add(new THREE.Mesh(t, lambert(PALETTE.woodDark, { side: THREE.DoubleSide }))); }
    return grp;
  }
  // 片流れの庇（正面に張り出す）。sl：勾配（旅籠の深い大庇は 0.35。5.1-05-01）
  function hisashi(F, y, out, mat, sl = 0.45) {
    const g = new THREE.BufferGeometry(), drop = out * sl;
    g.setAttribute("position", new THREE.Float32BufferAttribute([0, y, 0.05, F, y, 0.05, F, y - drop, -out, 0, y, 0.05, F, y - drop, -out, 0, y - drop, -out], 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, F, 0, F, out, 0, 0, F, out, 0, out], 2));
    g.computeVertexNormals();
    const grp = new THREE.Group(); grp.add(new THREE.Mesh(g, mat));
    // 庇の裏面（軒裏）
    const T = ROOF_T * 0.7, ug = new THREE.BufferGeometry();
    ug.setAttribute("position", new THREE.Float32BufferAttribute([0, y - T, 0.05, F, y - drop - T, -out, F, y - T, 0.05, 0, y - T, 0.05, 0, y - drop - T, -out, F, y - drop - T, -out], 3));
    ug.computeVertexNormals();
    grp.add(new THREE.Mesh(ug, lambert(PALETTE.nokiura, { side: THREE.DoubleSide })));
    grp.add(box(F, 0.12 + T, 0.12, lambert(PALETTE.woodDark), F / 2, y - drop - (0.12 + T) / 2, -out + 0.06)); // 軒先の桁（鼻隠し）
    return grp;
  }

  // 窓などを間口に n 個、等しい間で並べる（まん中の x）
  const winCenters = (F, unit, pad) => { const n = Math.max(1, Math.round((F - pad) / unit)); return Array.from({ length: n }, (_, i) => pad / 2 + ((F - pad) * (i + 0.5)) / n); };
  // ---------- 武家屋敷の主屋（城下の中級の藩士の屋敷。5.1-05-03。design/shuku_ie.md「城下の武家屋敷の主屋」） ----------
  // 平屋。門のまっすぐ奥に、切妻を正面に向けた式台の玄関（s.genkanX：正面の左の端から玄関のまん中まで。town.js がデータの genkan_ll から出す）。玄関の片側（広いほう）は座敷で、
  // 前に縁側（濡れ縁）と障子、もう片側は台所で、板壁に内玄関（腰高障子の戸）と格子の窓。壁は白壁に腰板。屋根は茅葺きの寄棟か桟瓦の切妻（データの roof）。
  // 玄関の屋根は瓦（茅葺きの家も。本陣の玄関の部品と同じ）。近く（Blender の家の区画）は、屋根を部材（ie_kit の hip・roof）、玄関を本陣の玄関の部品（honjin_genkan）を小さくして使う
  // 形は他藩の武家屋敷（茅葺きの主屋と式台の玄関、玄関・座敷・台所の三つに分かれた主屋）からの推定
  const BUKE = { EV: 3.6, FL: 0.5, GS: 0.75, GSY: 0.9 }; // 軒の高さ・床の高さ・玄関の部品の大きさ（横と奥行・高さ。本陣の玄関に対して）
  function buke(s) {
    const g = new THREE.Group(), F = s.F, D = s.D, { EV, FL, GS, GSY } = BUKE, kaya = s.roof === "kaya", wood = lambert(PALETTE.woodDark);
    const K = E.IeKit?.ready() && s.lod !== "mid";
    const gx = Math.max(1.9, Math.min(F - 1.9, s.genkanX ?? F / 2)), gh = 2.1 * GS; // 玄関のまん中と、半分の幅（式台）
    const right = F - (gx + gh) >= gx - gh; // 座敷を広いほう（右なら玄関の右）に
    const zs = right ? [gx + gh + 0.3, F - 0.25] : [0.25, gx - gh - 0.3], ks = right ? [0.25, gx - gh - 0.3] : [gx + gh + 0.3, F - 0.25];
    // 本体：白壁、正面は腰板
    g.add(box(F - 0.1, EV, D - 0.1, wallOf("plaster"), F / 2, EV / 2, D / 2));
    g.add(frontPlane(F - 0.2, FL + 0.5, wallOf("wood"), F / 2, (FL + 0.5) / 2, 0.04));
    // 座敷：縁側（濡れ縁）と障子、縁の柱、端に戸袋
    const zw = zs[1] - zs[0], zc = (zs[0] + zs[1]) / 2, postH = kaya ? 2.35 : 3.0;
    if (zw > 1.5) {
      g.add(box(zw + 0.2, FL, 0.95, lambert(PALETTE.floor), zc, FL / 2, -0.47));
      g.add(frontPlane(zw - 0.2, 1.8, shoji2Mat(), zc, FL + 0.95, 0.02, Math.max(1, Math.round((zw - 0.2) / 1.8))));
      g.add(box(zw, 0.14, 0.12, wood, zc, FL + 1.92, 0.06)); // 鴨居
      const n = Math.max(1, Math.round(zw / 2.7)); for (let i = 0; i <= n; i++) g.add(box(0.14, postH, 0.14, wood, zs[0] + (zw * i) / n, postH / 2, -0.88));
      g.add(box(0.85, 1.95, 0.3, wood, right ? zs[1] - 0.45 : zs[0] + 0.45, FL + 0.98, -0.12)); // 戸袋（雨戸をしまう箱）
    }
    // 台所：板壁に内玄関の戸（腰高障子）と格子の窓
    const kw = ks[1] - ks[0];
    if (kw > 1.2) {
      g.add(frontPlane(kw, EV - 0.6, wallOf("wood"), (ks[0] + ks[1]) / 2, (EV - 0.6) / 2, 0.025));
      const dx = right ? ks[0] + 0.7 : ks[1] - 0.7;
      g.add(frontPlane(0.9, 1.8, shojiMat(), dx, 0.92, 0.01));
      if (kw > 2.8) g.add(frontPlane(1.2, 0.75, koshiMat(), right ? ks[1] - 1.0 : ks[0] + 1.0, 1.65, 0.01));
    }
    // 屋根：茅葺きは寄棟（四方の軒の出 1m）、瓦は切妻
    const pitch = kaya ? 0.75 : 0.45;
    if (K) { if (kaya) E.IeKit.hip(g, F, 0, D, EV, pitch, 1.0, EV, 1); else E.IeKit.roof(g, F, 0, D, EV, pitch, "kawara", [1.1, 0.6, 0.6]); }
    else if (kaya) g.add(hipRoof(F, 0, D, EV, pitch, 1.0, EV, 1));
    else g.add(gableRoof(F, 0, D, EV, EV + pitch * D / 2, roofMat("kawara"), { front: 1.1, back: 0.6, side: 0.6 }));
    // 玄関（式台）：本陣の玄関（shuku.js）を小さくした形。近くは部品 honjin_genkan
    if (K && E.Models?.has("honjin_genkan")) { g.add(E.Models.place("honjin_genkan", { x: gx, z: 0, sx: GS, sz: GS, sy: GSY, only: ["honjin_genkan"] })); return g; }
    const pz = -3.5 * GS, GE = 3.0 * GSY, GR = 4.05 * GSY;
    g.add(box(4.2 * GS, 0.4 * GSY, 3.4 * GS, lambert(PALETTE.floor), gx, 0.2 * GSY, (pz - 0.1 * GS) / 2));
    g.add(box(3.0 * GS, 0.2 * GSY, 0.9 * GS, lambert(PALETTE.floor), gx, 0.1 * GSY, pz - 0.4 * GS)); // 式台・踏み段
    for (const sd of [-1, 1]) g.add(box(0.18, GE, 0.18, wood, gx + sd * 2.0 * GS, GE / 2, -3.45 * GS));
    g.add(box(4.5 * GS, 0.2, 0.18, wood, gx, GE - 0.15, -3.45 * GS));
    g.add(frontPlane(3.6 * GS, 1.8 * GSY, shoji2Mat(), gx, 0.4 * GSY + 0.9 * GSY, 0.015, 2));
    { const r = gableRoof(5.0 * GS, -2.5 * GS, 2.5 * GS, GE, GR, roofMat("kawara"), { front: 0.5 * GS, back: 0.5 * GS, side: 0.5 * GS }); r.rotation.y = Math.PI / 2; r.position.set(gx, 0, 0.85 * GS); g.add(r); }
    return g;
  }

  // ---------- 町家 ----------
  const H1 = 3.0; // 1階の高さ
  const HEIGHT = { "1": 3.3, zushi2: 4.9, "2": 6.0 }; // 軒の高さ
  const uchi = (m) => { m.userData.uchi = true; return m; }; // 家の中の面の印（雨だれ・泥はね・苔を付けない。town.js の collect）
  function machiya(s) {
    const g = new THREE.Group(), F = s.F, D = s.D;
    const mainD = Math.min(D, Math.max(6, Math.min(9, D * 0.6))); // 主屋の奥行（それより奥は低い下屋）
    const eave = HEIGHT[s.stories] || HEIGHT["1"], black = s.wall === "black";
    const ts = s.roofForm === "irimoya" ? 0.6 : 1; // 茅葺きは寄棟（入母屋は妻の下の端を棟までの 6割の所に）
    if (s.lod === "low") { // 遠くの建物：本体と屋根だけ（屋根は簡略版）
      g.add(box(F - 0.1, eave, D, wallOf(s.facade === "nurigome" ? (black ? "black" : "plaster") : "wood"), F / 2, eave / 2, D / 2));
      if (s.roof === "kaya") g.add(hipRoof(F, 0, D, eave, 0.85 * Math.min(1, 9 / D), 0.6, eave, ts, true));
      else g.add(gableRoof(F, 0, D, eave, eave + 0.42 * Math.min(D, 9) / 2, roofMat(s.roof), undefined, true));
      return g;
    }
    if (s.buke) return buke(s); // 城下の武家屋敷の主屋（5.1-05-03）
    // 宿場の家の型（5.1-05-01。design/shuku_ie.md。s.kata はデータの型 A〜E。宿場の家だけにある）
    const fl = {
      A: s.kata === "A" && s.stories === "2" && !s.namako,             // 大旅籠：袖壁・出し梁・深い大庇・看板懸け。2階は障子と手すりか連子格子（s.nikai）
      renjiB: s.kata === "B" && s.stories === "zushi2",                // 小旅籠：低い2階に連子格子
      deep: (s.kata === "A" || s.kata === "B") && s.trade === "旅籠",  // 深い大庇（出 1.8・勾配 0.35）
      chaya: s.kata === "C" && s.trade === "茶屋",                     // 茶屋：店先の両わきに葭簀
    };
    fl.yoshizu = fl.chaya && !s.semai; // 狭い道（s.semai。town.js）では葭簀を立てず、縁台・立て看板・行灯を壁ぎわへ寄せる（行列の通り道をあける）
    const maeZ = (z) => (s.semai ? Math.max(z, -0.34) : z);
    fl.renjiA = fl.A && s.nikai === "renji";
    fl.itaUp = !!s.kata && s.stories === "zushi2" && s.roof !== "kawara" && !fl.renjiB; // 板葺きの低い2階は板壁に小窓（虫籠窓は瓦葺きの家だけ）
    const HIS = fl.deep ? { out: 1.8, sl: 0.35 } : { out: 1.1, sl: 0.45 }, WIN_A = [H1 + 0.55, 4.95];
    // Blender の部材（5.1-05。3d/ie_kit.js）があれば、屋根・庇・格子・窓・手すり・店先の柱と鴨居・店の間の奥の建具は部材で作る（下の K の所は今の図形を作らない）
    const K = E.IeKit?.ready() && s.lod !== "mid"; // "mid"：前の作り込み版（通り沿いの家の、Blender の家の区画より遠い所。town.js。5.1-07）
    const wallMat = wallOf(s.facade === "nurigome" ? (black ? "black" : "plaster") : "wood");
    const upperMat = fl.itaUp ? wallOf("wood") : wallOf(black ? "black" : "plaster");
    const SETBACK = s.facade === "koshi" ? 0.1 : 0.9; // 店先を開ける場合は1階の壁を奥に下げる

    // 1階：店先を開ける町家は、通りに面して板敷きの「店の間」（奥行 S）をとり、その奥を壁にする
    const S = s.facade === "koshi" ? SETBACK : E.Machiya.shopDepth(D);
    g.add(box(F - 0.1, H1, mainD - S, wallMat, F / 2, H1 / 2, S + (mainD - S) / 2));
    if (s.facade !== "koshi") {
      const cat = s.fushin ? "" : GOODS[s.trade] || "", rich = s.grade === "main" || s.grade === "major";
      if (!K || cat) g.add(uchi(frontPlane(F - 0.3, H1 - 0.6, goodsMat(cat), F / 2, 0.45 + (H1 - 0.6) / 2, S - 0.01, Math.max(1, Math.round((F - 0.3) / 2.7))))); // 奥の壁の棚（品物のない店は、部材の障子と板戸）
      g.add(uchi(box(F - 0.1, 0.45, S - 0.03, lambert(PALETTE.floor), F / 2, 0.225, S / 2 + 0.015))); g.add(box(F - 0.1, 0.45, 0.03, lambert(PALETTE.floor), F / 2, 0.225, 0.015));                       // 店の間の床
      for (const x of [0.09, F - 0.09]) g.add(box(0.08, H1, S, wallMat, x, H1 / 2, S / 2));            // 両脇の壁
      g.add(box(F - 0.1, 0.05, S, lambert(PALETTE.nokiura), F / 2, H1 - 0.03, S / 2));                // 天井
      if (!K) for (const x of [0.12, F - 0.12]) g.add(box(0.2, H1, 0.2, lambert(PALETTE.woodDark), x, H1 / 2, 0.1)); // 両端の柱
      if (rich && cat && F > 3 && !GODOT) { // 表通りの店：（Godot へ書き出すときは入れない。Godot が店の品物を並べる。tools/shina.gd。6.5-28）右の奥に帳場格子と帳場机（番頭が座る。people.js）、床に品物
        const bx = F - 0.75, bz = S - 1.05;
        g.add(box(1.1, 0.55, 0.04, koshiMat(), bx, 0.45 + 0.275, bz));                                  // 帳場格子（正面）
        g.add(box(0.04, 0.55, 0.7, koshiMat(), bx - 0.55, 0.45 + 0.275, bz + 0.35));                     // 帳場格子（脇）
        g.add(box(0.7, 0.28, 0.35, lambert(0x4a3424), bx, 0.45 + 0.14, bz + 0.3));                       // 帳場机
        g.add(box(0.22, 0.03, 0.3, lambert(0xe6dcc4), bx - 0.1, 0.45 + 0.295, bz + 0.3));                // 帳面
        const items = [], wood = lambert(0x8a6a44);
        if (cat === "cloth") for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) items.push(box(0.34, 0.1, 0.24, lambert(new THREE.Color(CLOTH[(i * 3 + k) % CLOTH.length]).getHex()), 0.8 + i * 0.5, 0.5 + k * 0.1, 1.2));
        if (cat === "barrel") for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 10), wood); t.position.set(0.6 + i * 0.5, 0.7, S - 0.45); items.push(t); }
        if (cat === "bale") for (let i = 0; i < 2; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.75, 10).rotateZ(Math.PI / 2), lambert(0xb89a62)); t.position.set(0.9 + i * 0.85, 0.69, S - 0.45); items.push(t); }
        if (cat === "ware" || cat === "jar" || cat === "drawer" || cat === "food" || cat === "straw") { // 低い台に品物を並べる
          items.push(box(1.4, 0.2, 0.5, lambert(0x5a4030), 1.2, 0.55, 0.9));
          if (cat === "straw") for (let i = 0; i < 6; i++) items.push(box(0.14, 0.08 + (i % 3) * 0.03, 0.14, lambert(new THREE.Color(STRAW[i]).getHex()), 0.62 + i * 0.22, 0.69 + (i % 3) * 0.015, 0.85 + (i % 2) * 0.12)); // 五色の小箱
          else for (let i = 0; i < 4; i++) items.push(box(0.16, 0.12, 0.16, lambert([0xd8d4c8, 0x2a3a5a, 0x6a2a22, 0x8a7050][i]), 0.7 + i * 0.33, 0.71, 0.9));
        }
        for (const it of items) if (it.position.x < F - 1.5) g.add(it); // 帳場にかからない所だけ
      }
    } else {
      g.add(frontPlaneM(F - 0.2, H1 - 0.3, koshiMat(), F / 2, (H1 - 0.3) / 2 + 0.15, SETBACK - 0.01)); // 格子（Blender の部材があれば、その親の桟と框の後ろの細かい桟になる）（壁から1cm。離すと隙間と輪郭線が浮いて見える）
    }
    // 2階
    if (eave > H1 + 0.5) {
      const h2 = eave - H1;
      g.add(box(F - 0.1, h2, mainD, upperMat, F / 2, H1 + h2 / 2, mainD / 2));
      const inn2 = (s.trade === "旅籠" || fl.chaya) && s.stories === "2"; // 旅籠（と立場の二階の茶屋）の総二階：障子を並べ、手すりを付ける
      const winMat = inn2 ? shoji2Mat() : s.stories === "zushi2" || s.facade === "nurigome" ? (s.facade === "nurigome" ? kuraMadoMat(black) : mushikoMat(black)) : mado2Mat();
      const unit = inn2 ? 1.8 : s.facade === "nurigome" ? 2.7 : s.stories === "zushi2" ? 3.6 : 3.0; // 窓の模様1枚あたりの幅（m）
      if (inn2 && !fl.renjiA && !K) { // 2階の手すり（欄干）：庇の上に、笠木・貫・束
        const rw = lambert(PALETTE.woodDark), y0 = H1 + 0.25;
        g.add(box(F - 0.2, 0.07, 0.07, rw, F / 2, y0 + 0.75, -0.32)); g.add(box(F - 0.2, 0.05, 0.05, rw, F / 2, y0 + 0.4, -0.32));
        for (let x = 0.15; x <= F - 0.1; x += (F - 0.3) / Math.max(2, Math.round(F / 1.8))) g.add(box(0.07, 0.8, 0.07, rw, x, y0 + 0.4, -0.32));
      }
      if (s.namako) { // 海鼠壁の家（土蔵相模）：2階の正面も海鼠壁にし、窓は上寄りに小さく
        g.add(frontPlaneM(F - 0.1, h2, namakoMat(), F / 2, H1 + h2 / 2, -0.005));
        g.add(frontPlane(F - 0.6, h2 * 0.42, winMat, F / 2, H1 + h2 * 0.62, -0.01, Math.max(1, Math.round((F - 0.6) / unit))));
      } else if (K) { /* Blender の部材（ie_kit.js） */ }
      else if (fl.A) { // 大旅籠（今の図形）：両端の袖壁の間に、障子か連子格子（下に腰板）。上は出し梁と出桁
        const w = F - 0.36, y0 = fl.renjiA ? WIN_A[0] : H1 + 0.35;
        g.add(frontPlane(w, WIN_A[1] - y0, fl.renjiA ? renjiMat() : shoji2Mat(), F / 2, (y0 + WIN_A[1]) / 2, -0.01, Math.max(1, Math.round(w / (fl.renjiA ? 1 : 1.8)))));
        if (fl.renjiA) g.add(box(w, WIN_A[0] - H1, 0.04, lambert(PALETTE.woodDark), F / 2, (H1 + WIN_A[0]) / 2, -0.02));
        const wd = lambert(PALETTE.woodDark), yd = eave - 0.42 * 0.85 - ROOF_T * 1.085;
        for (const x of [0.09, F - 0.09]) g.add(box(0.18, 2.9, 0.9, upperMat, x, 4.1, -0.45)); // 袖壁（大庇の上から軒裏の下まで）
        g.add(box(F, 0.19, 0.16, wd, F / 2, yd - 0.095, -0.85)); // 出桁
        const m = Math.max(2, Math.round(F / 2.7)); for (let i = 0; i <= m; i++) g.add(box(0.12, 0.18, 0.95, wd, 0.3 + ((F - 0.6) * i) / m, yd - 0.28, -0.47)); // 出し梁
      }
      else if (fl.renjiB) g.add(frontPlane(F - 0.3, 4.9 - 0.4 - (H1 + 0.45), renjiMat(), F / 2, (H1 + 0.45 + 4.5) / 2, -0.01, Math.max(1, Math.round(F - 0.3))));
      else if (fl.itaUp) for (const x of winCenters(F, 2.7, 0.6)) g.add(frontPlane(0.98, 0.64, itaMadoMat(), x, H1 + (eave - H1) * 0.5, -0.01));
      else g.add(frontPlane(F - 0.3, h2 * 0.8, winMat, F / 2, H1 + h2 * 0.5, -0.01, Math.max(1, Math.round((F - 0.3) / unit))));
    }
    // 海鼠壁（s.namako。品川宿の土蔵相模：外壁を土蔵造りの海鼠壁にした旅籠）：主屋の両わきの壁一面（2階の正面は上の窓のところで貼る）
    if (s.namako) {
      const nm = namakoMat(), side = (x, rot) => { const geo = new THREE.PlaneGeometry(mainD - 0.1, eave), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (mainD - 0.1), uv.getY(i) * eave);
        const m = new THREE.Mesh(geo, nm); m.rotation.y = rot; m.position.set(x, eave / 2, mainD / 2); g.add(m); };
      side(0.04, -Math.PI / 2); side(F - 0.04, Math.PI / 2);
    }
    // 屋根
    const kaya = s.roof === "kaya", pitch = s.facade === "nurigome" ? 0.5 : kaya ? 0.85 : 0.42; // 茅葺は急勾配
    const wallTop = eave > H1 + 0.5 ? eave : H1; // 妻の側の壁の上（茅葺きの寄棟の横の軒の出を決める）
    if (!K && kaya) g.add(hipRoof(F, 0, mainD, eave, pitch, 0.7, wallTop, ts)); // 茅葺きは寄棟・入母屋（5.1-05-01）
    else if (!K) g.add(gableRoof(F, 0, mainD, eave, eave + pitch * mainD / 2, roofMat(s.roof), s.facade === "nurigome" ? { front: 0.5, back: 0.4, side: 0.05 } : fl.A ? { front: 0.9, back: 0.4, side: 0.05 } : undefined));
    if (!K && s.stones && s.roof === "ita") { // 石置き屋根：板葺きの板が風で飛ばないよう、横木を渡して石を載せる（宿場・漁村に多い）
      const zc = mainD / 2, rise = pitch * zc, st = lambert(PALETTE.stone), bar = lambert(PALETTE.woodDark);
      for (const sd of [-1, 1]) for (const t of [0.3, 0.68]) { // 表・裏の斜面に2段ずつ
        const z = zc + sd * zc * (1 - t), y = eave + rise * t + 0.06;
        g.add(box(F - 0.2, 0.06, 0.08, bar, F / 2, y, z));
        for (let x = 0.5 + ((t * 10) % 1) * 0.6; x < F - 0.3; x += 1.1 + ((x * 7.3) % 1) * 0.5) g.add(box(0.26, 0.15, 0.24, st, x, y + 0.1, z - sd * 0.16));
      }
    }
    if (!K && s.facade === "nurigome") g.add(box(F + 0.1, 0.55, 0.6, lambert(0x3f454c), F / 2, eave + pitch * mainD / 2 + 0.25, mainD / 2)); // 土蔵造りの厚い棟
    // 奥の下屋
    if (D - mainD > 1.5) {
      g.add(box(F - 0.1, 2.6, D - mainD, wallOf("wood"), F / 2, 1.3, mainD + (D - mainD) / 2));
      if (!K) g.add(gableRoof(F, mainD, D, 2.6, 2.6 + 0.4 * (D - mainD) / 2, roofMat(kaya ? "ita" : s.roof), { front: 0, back: 0.3, side: 0.05 })); // 茅葺の家も下屋は板葺き
    }
    // 庇（1階の正面）
    const hasHisashi = eave > H1 + 0.5 || s.facade !== "koshi";
    if (hasHisashi && !K) g.add(hisashi(F, H1 - 0.05, HIS.out, roofMat(kaya ? "ita" : s.roof), HIS.sl));
    // 庇の裏の高さ（壁からの張り出し z の位置。z は負）。hisashi() と同じ寸法から求める
    const underHisashi = (z) => H1 - 0.05 - ROOF_T * 0.7 - HIS.sl * -z;
    // 看板懸け（大旅籠。大熊喜邦：庇の上に看板懸け）：大庇の上に柱と横木を立て、屋号の横の看板を掛ける（字は右から）
    if (fl.A && s.shopName && hasHisashi) {
      if (!K) { const wd = lambert(PALETTE.woodDark), yr = H1 - 0.05 - HIS.sl * 1.0 - 0.05;
        for (const x of [F / 2 - 1, F / 2 + 1]) g.add(box(0.08, 3.95 - yr, 0.08, wd, x, (3.95 + yr) / 2, -1.0)); g.add(box(2.24, 0.09, 0.1, wd, F / 2, 3.905, -1.0)); }
      g.add(box(1.9, 0.62, 0.05, lambert(PALETTE.woodDark), F / 2, 3.48, -1.0));
      g.add(frontPlane(1.84, 0.56, yokoSignMat(s.shopName), F / 2, 3.48, -1.03));
    }
    // 茶屋の葭簀：店先の両わきに、壁から庇の先まで立てる（Blender の部材は ie_kit.js）
    if (fl.yoshizu && hasHisashi && !K) { const ym = lambert(0xb69d6a, { side: THREE.DoubleSide });
      for (const x of [0.12, F - 0.12]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 2.1), ym); p.rotation.y = Math.PI / 2; p.position.set(x, 1.05, -0.55); g.add(p); } }
    if (s.facade === "mise" && !K) g.add(box(F - 0.1, 0.25, 0.15, lambert(PALETTE.woodDark), F / 2, H1 - 0.125, 0.1)); // 店先の鴨居（両端の柱をつなぐ）
    // 暖簾：庇の下に渡した竿から掛ける
    if (s.noren && !s.fushin && s.facade !== "koshi") { // 約1間ごとに1枚、少し隙間をあけて掛ける
      const n = Math.max(1, Math.round((F - 0.4) / 1.8)), pw = (F - 0.4) / n, top = underHisashi(-0.3) - 0.04;
      g.add(box(F - 0.2, 0.05, 0.05, lambert(PALETTE.woodDark), F / 2, top + 0.02, -0.3)); // 暖簾竿
      for (let i = 0; i < n; i++) g.add(frontPlane(pw - 0.12, 1.0, norenMat(s.noren.color, s.noren.mon), 0.2 + pw * (i + 0.5), top - 0.5, -0.3));
    }
    // 吊り看板：通りを行く人から読めるよう、正面と直角に板を下げる（両面に文字）。庇（なければ屋根の軒）から2本の吊り棒で下げる
    const hangSign = (text, x) => {
      const zc = hasHisashi ? -0.75 : -0.35, sup = hasHisashi ? underHisashi(zc) : eave - ROOF_T - 0.1, h = 0.9, top = sup - 0.15;
      const wood = lambert(PALETTE.woodDark);
      g.add(box(0.05, h + 0.04, 0.44, wood, x, top - h / 2, zc));
      for (const sd of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.38, h - 0.06), signMat(text)); p.rotation.y = sd * Math.PI / 2; p.position.set(x + sd * 0.03, top - h / 2, zc); g.add(p);
        g.add(box(0.02, sup - top + 0.05, 0.02, wood, x, (sup + top) / 2, zc + sd * 0.15));
      }
    };
    // 看板
    for (const [i, sg] of (s.signs || []).entries()) {
      const text = sg.text || s.signText || s.trade || "";
      if (sg.type === "tate" || sg.type === "oki" || sg.type === "fuda") { // 店先に立てる看板
        const hgt = sg.type === "oki" ? 0.9 : 1.7, x = 0.6 + i * 0.7;
        g.add(frontPlane(0.42, hgt, signMat(text), x, 0.25 + hgt / 2, maeZ(-1.45) - 0.05));
        g.add(box(0.46, hgt, 0.08, lambert(PALETTE.woodDark), x, 0.25 + hgt / 2, maeZ(-1.45)));
        const b = Math.min(0, s.ground ? s.ground(x, maeZ(-1.45)) : 0); // 店先の地面が床より低ければ台を地面まで伸ばす
        g.add(box(0.5, 0.25 - b, 0.3, lambert(PALETTE.woodDark), x, (0.25 + b) / 2, maeZ(-1.45)));
      } else if (sg.type === "andon") { // 掛行灯：軒先の柱から腕木を出して掛ける、屋号を書いた箱形の行灯（旅籠・茶屋）
        // 茶屋は両わきに葭簀（幅 1.05m・高さ 2.1m）を立てるので、同じ所に掛けると行灯に葭簀が刺さる → 葭簀の先、庇の端の桁の下から腕木を出し、行灯の背に付ける（2026-12-24）
        const cy = fl.yoshizu && hasHisashi, x = 0.12, zc = cy ? -1.38 : -0.55, y = cy ? 2.17 : 2.05, wood = lambert(PALETTE.woodDark);
        g.add(cy ? box(0.06, 0.06, 0.8, wood, x, y, -0.82) : box(0.06, 0.06, 0.6, wood, x, y + 0.42, zc + 0.25)); // 腕木
        g.add(box(0.34, 0.66, 0.34, lambert(0xf1e6cc), x, y, zc));                                         // 箱（紙張り）
        g.add(box(0.4, 0.05, 0.4, wood, x, y + 0.35, zc)); g.add(box(0.4, 0.05, 0.4, wood, x, y - 0.35, zc)); // 上下の枠
        for (const [ry, dx, dz] of [[Math.PI, 0, -0.175], [-Math.PI / 2, -0.175, 0], [Math.PI / 2, 0.175, 0]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.6), andonMat(text)); p.rotation.y = ry; p.position.set(x + dx * 1.01, y, zc + dz * 1.01); g.add(p); }
      } else if (sg.type === "tsuri" || eave <= H1 + 0.5) { // 吊り看板（平屋は2階の壁がないので、掛け看板も吊り看板にする）
        hangSign(text, F - 0.6);
      } else { // 2階正面の掛け看板（kake / kanban）：厚み5cmの板を壁に打ち付け、表に文字
        const y = H1 + (eave - H1) * 0.5, h = Math.min(1.6, (eave - H1) * 0.9);
        g.add(box(0.6, h + 0.05, 0.05, lambert(PALETTE.woodDark), F / 2, y, -0.025));
        g.add(frontPlane(0.55, h, signMat(text, "#2b2620", "#e9d9a8"), F / 2, y, -0.055));
      }
    }
    // 茶屋：店先に床几（緋毛氈をかけた腰掛け）を並べる
    if (s.trade === "茶屋") {
      const wood = lambert(PALETTE.wood), red = lambert(0xa8352c), sz = maeZ(-1.3);
      for (let x = 1.2; x < F - 0.9; x += 2.4) { const b = Math.min(0, s.ground ? s.ground(x, sz) : 0);
        g.add(box(1.5, 0.05, 0.55, wood, x, 0.42, sz)); g.add(box(1.3, 0.02, 0.5, red, x, 0.455, sz));
        for (const dx of [-0.65, 0.65]) g.add(box(0.06, 0.42 - b, 0.5, wood, x + dx, (0.42 + b) / 2, sz)); }
    }
    // 問屋場：店の間に帳付の机と荷（俵・菰包み）、店先に馬つなぎの横木
    if (s.trade === "問屋場") {
      const wood = lambert(PALETTE.woodDark), bale = lambert(0xb89a62), komo = lambert(0x9a8a5e);
      if (!GODOT) { g.add(box(0.9, 0.3, 0.4, lambert(0x4a3424), F * 0.5, 0.6, 1.4)); g.add(box(0.3, 0.03, 0.22, lambert(0xe6dcc4), F * 0.5, 0.765, 1.4)); // 帳付の机と帳面
      for (const [x, y] of [[1.0, 0.69], [1.5, 0.69], [1.25, 1.11]]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.75, 10).rotateX(Math.PI / 2), bale); t.position.set(x, y, 0.9); g.add(t); } // 俵（小口を通りに向けて積む）
      for (let i = 0; i < 2; i++) g.add(box(0.7, 0.5, 0.5, komo, F - 1.2 - i * 0.85, 0.7, 0.8)); }         // 菰包みの荷
      const hx = F - 2.2, b = Math.min(0, s.ground ? s.ground(hx, -1.9) : 0);                              // 馬つなぎ：2本の杭に横木
      for (const dx of [-1.1, 1.1]) g.add(box(0.12, 1.1 - b, 0.12, wood, hx + dx, (1.1 + b) / 2, -1.9));
      g.add(box(2.5, 0.1, 0.1, wood, hx, 1.0, -1.9));
    }
    // 普請中：足場
    if (s.fushin) {
      const sm = lambert(PALETTE.scaffold);
      for (let x = 0; x <= F + 0.01; x += F / Math.max(2, Math.round(F / 2))) { const b = Math.min(0, s.ground ? s.ground(x, -1.6) : 0); g.add(box(0.1, eave + 1.5 - b, 0.1, sm, x, (eave + 1.5 + b) / 2, -1.6)); }
      for (const y of [1.8, 3.6, 5.4]) if (y < eave + 1.2) g.add(box(F, 0.08, 0.08, sm, F / 2, y, -1.6));
      g.add(box(F, 0.06, 1.4, sm, F / 2, 3.6, -0.9));
    }
    if (K) E.IeKit.machiya(g, s, { mainD, eave, S, goods: s.facade !== "koshi" && !s.fushin && !!GOODS[s.trade], inn2: (s.trade === "旅籠" || fl.chaya) && s.stories === "2", fl, ts, wallTop });
    return g;
  }

  // ---------- 土蔵 ----------
  // 裏長屋：九尺二間（間口2.7m・奥行3.6m）の部屋が横に並ぶ平屋。板葺き。路地に面して部屋ごとに腰高障子の戸と小窓
  const shojiMat = () => texMat("koshidaka", 64, 128, (c, w, h) => {
    c.fillStyle = "#5a4636"; c.fillRect(0, 0, w, h);                       // 枠
    c.fillStyle = "#ece4d2"; c.fillRect(5, 5, w - 10, h * 0.62);              // 障子紙
    c.strokeStyle = "#6a5644"; c.lineWidth = 2;
    for (let x = 5 + (w - 10) / 3; x < w - 6; x += (w - 10) / 3) { c.beginPath(); c.moveTo(x, 5); c.lineTo(x, 5 + h * 0.62); c.stroke(); }
    for (let y = 5 + (h * 0.62) / 4; y < h * 0.62; y += (h * 0.62) / 4) { c.beginPath(); c.moveTo(5, y); c.lineTo(w - 5, y); c.stroke(); }
    c.fillStyle = "#7a6048"; c.fillRect(5, h * 0.68, w - 10, h * 0.28);     // 腰板
  });
  function nagaya(s) {
    const g = new THREE.Group(), F = s.F, D = s.D, eave = 2.5;
    g.add(box(F - 0.1, eave, D - 0.1, wallOf("wood"), F / 2, eave / 2, D / 2));
    if (s.lod !== "low" && s.lod !== "mid" && E.IeKit?.ready()) { E.IeKit.nagaya(g, s); return g; } // Blender の部材（5.1-05）
    g.add(gableRoof(F, 0, D, eave, eave + 0.38 * D / 2, roofMat("ita"), { front: 0.5, back: 0.3, side: 0.1 }, s.lod === "low"));
    if (s.lod === "low") return g;
    const n = Math.max(1, Math.round(F / 2.7)), uw = F / n, sh = shojiMat();
    for (let i = 0; i < n; i++) {
      const x0 = i * uw;
      g.add(frontPlane(0.9, 1.75, sh, x0 + 0.65, 0.95, 0.04));                                    // 入口の腰高障子
      g.add(frontPlane(0.6, 0.45, lambert(0x3a3028), x0 + uw - 0.6, 1.55, 0.04));                // 台所の小窓
      if (i > 0) g.add(box(0.08, eave, 0.06, lambert(PALETTE.woodDark), x0, eave / 2, 0.03));      // 部屋の境の柱
    }
    return g;
  }

  function dozo(s) {
    const g = new THREE.Group(), F = s.F, D = s.D, eave = 5.4, black = s.wall === "black";
    const wall = wallOf(black ? "black" : "plaster");
    g.add(box(F - 0.1, eave, D - 0.1, wall, F / 2, eave / 2, D / 2));
    if (s.lod !== "low" && s.lod !== "mid" && E.IeKit?.ready()) { g.add(box(F, 0.4, D + 0.04, wall, F / 2, eave - 0.4, D / 2)); E.IeKit.dozo(g, s); return g; } // Blender の部材（5.1-05）。鉢巻（軒下の厚い塗り）は今の図形の箱
    if (s.lod === "low") { g.add(gableRoof(F, 0, D, eave, eave + 0.55 * D / 2, roofMat("kawara"), { front: 0.4, back: 0.4, side: 0.35 }, true)); return g; }
    // 腰の海鼠壁（4面）
    const nm = namakoMat();
    const planeM = (w, h) => { const geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h); return geo; };
    g.add(frontPlaneM(F - 0.1, 1.2, nm, F / 2, 0.6, 0.04)); // 本体の正面は z=0.05。貼り板は壁から1cm
    const back = new THREE.Mesh(planeM(F - 0.1, 1.2), nm); back.position.set(F / 2, 0.6, D - 0.04); g.add(back);
    for (const x of [0.04, F - 0.14]) { const side = new THREE.Mesh(planeM(D - 0.1, 1.2), nm); side.rotation.y = x < 1 ? -Math.PI / 2 : Math.PI / 2; side.position.set(x - (x < 1 ? 0.01 : -0.11), 0.6, D / 2); g.add(side); }
    // 窓と戸
    g.add(frontPlane(1.0, 1.0, kuraMadoMat(black), F / 2, eave - 1.3, 0.04));
    g.add(frontPlane(1.1, 1.9, lambert(PALETTE.black), F / 2, 0.95 + 0.2, 0.03)); // 戸は海鼠壁より手前
    g.add(gableRoof(F, 0, D, eave, eave + 0.55 * D / 2, roofMat("kawara"), { front: 0.4, back: 0.4, side: 0.35 }));
    g.add(box(F + 0.7, 0.5, 0.55, lambert(0x3f454c), F / 2, eave + 0.55 * D / 2 + 0.2, D / 2));
    return g;
  }

  E.Machiya = {
    build(s) { return s.kind === "dozo" ? dozo(s) : s.kind === "nagaya" ? nagaya(s) : machiya(s); },
    // buildings.geojson の properties から spec を作る（F・D はメートル）
    specFrom(p, F, D, lod) {
      return { kind: p.kind, F, D, lod, stories: p.stories, roof: p.roof, facade: p.facade, wall: p.wall, noren: p.noren,
        signs: p.signs, namako: !!p.namako, kata: p.kata, nikai: p.nikai, roofForm: p.roof_form, fushin: p.special === "fushin", trade: p.trade, shopName: p.shop_name, grade: p.street_grade, stones: !!p.roof_stones, buke: !!p.buke };
    },
    // 店の間の奥行（m）。建物の奥行 D から（people.js で店の者を座らせるのにも使う）
    shopDepth(D) { const mainD = Math.min(D, Math.max(6, Math.min(9, D * 0.6))); return Math.max(0.9, Math.min(3.6, mainD - 1.5, mainD - 0.5)); },
    KEN: 1.818,
    GOODS, // 業種 → 売り物の見せ方（店の者を座らせる店を決めるのに people.js でも使う）
    // 他の部品（木戸・自身番など）からも使う
    parts: { box, frontPlane, frontPlaneM, gableRoof, hipShape, geoOf, hisashi, lambert, roofMat, texMat, wallOf, signMat, norenMat, koshiMat, PALETTE },
  };
})();
