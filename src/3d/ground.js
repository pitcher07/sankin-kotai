// 地面（地形メッシュ＋道・区画・堀を描いた画像）と水面を作る。
// 道中の場面（data/scenes/）では、田畑・林などの塗り分けを kaido.js が描き足し（季節で塗り直す）、川岸は石垣でなく自然の岸にする（scene.banks＝"natural"）。
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const B = E.bounds, W = B.maxX - B.minX, H = B.maxZ - B.minZ;
  const NATURAL = D.scene?.banks === "natural";

  // 地面に貼る画像。1画素 ≒ 0.3m
  // スマホ・タブレットでは、絵の板（canvas）を小さくする（7.5-01）：iPhone は 1 枚 1678 万画素・全部で 384MB までしか作れず、越えると真っ白の板になる
  const LIGHT = !!window.EDO_DEV?.light, TEX = LIGHT ? 3072 : 4096, ppm = TEX / Math.max(W, H);
  const WRES = LIGHT ? Math.min(2, Math.sqrt(10e6 / (W * H))) : 2; // 水域のマスクの細かさ（1m あたりの画素）
  const COLORS = {
    ground: "#d9cba6", // 区画の外（道の余白など）
    block: "#cdbd96",  // 区画（町家の敷地）
    road: { main: "#e2d3ae", major: "#e0d0aa", street: "#ddcca5", lane: "#d8c69e" }, // 踏み固めた土
    roadEdge: "#b9a679",
    water: "#5d5644", // 川底（泥）。水色にすると、岸のきわの地面に水色の筋が出る
  };
  // 道中の場面：道の両がわに草の帯（並木敷）を描き、道を野の色から見分けやすくする
  if (NATURAL) Object.assign(COLORS, { road: { main: "#dccaa0", major: "#dccaa0", street: "#d8c69e", lane: "#d8c69e" }, roadEdge: "#8f9a62" });
  const EDGE_W = NATURAL ? 4.0 : 0.6; // 縁取りの幅（道幅に足す m）
  const toPx = ([lng, lat]) => { const [x, z] = E.toLocal(lng, lat); return [(x - B.minX) * ppm, (z - B.minZ) * ppm]; };
  const polyPath = (ctx, coords) => { for (const ring of coords) { ring.forEach((c, i) => { const [px, py] = toPx(c); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath(); } };
  const eachPoly = (fc, fn) => { for (const f of fc.features) { const g = f.geometry; (g.type === "Polygon" ? [g.coordinates] : g.coordinates).forEach((c) => fn(c, f)); } };

  function groundCanvas(season, cv) {
    if (!cv) { cv = document.createElement("canvas"); cv.width = Math.round(W * ppm); cv.height = Math.round(H * ppm); } // 地形の範囲と同じ縦横比
    const ctx = cv.getContext("2d");
    ctx.fillStyle = COLORS.ground; ctx.fillRect(0, 0, cv.width, cv.height);
    E.Kaido?.paintGround(ctx, ppm, season); // 道中の場面：田・畑・林・村などの塗り分け
    // 道（縁取り → 本体の順に描いて、路肩の線を出す）
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const pass of ["edge", "body"]) for (const f of D.roads.features) {
      const w = f.properties.width_m * ppm;
      ctx.strokeStyle = pass === "edge" ? COLORS.roadEdge : COLORS.road[f.properties.grade];
      ctx.lineWidth = pass === "edge" ? w + EDGE_W * ppm : w;
      ctx.beginPath(); f.geometry.coordinates.forEach((c, i) => { const [px, py] = toPx(c); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.stroke();
    }
    // 区画
    ctx.strokeStyle = "#a8976d"; ctx.lineWidth = 0.4 * ppm;
    const LU_COL = { akichi: "#93a06a", hama: "#d9cba2" }; // 切絵図の明地・土手（草）と浜（砂）。6.5-04
    // 遊行寺（yugyoji）の広い境内は塗らない（地形・土地利用の色のまま。境内の木は yugyoji.js が植える）
    eachPoly(D.blocks && { ...D.blocks, features: D.blocks.features.filter((f) => f.properties.landuse !== "yugyoji") }, (c, f) => { ctx.fillStyle = LU_COL[f.properties.landuse] || COLORS.block; ctx.beginPath(); polyPath(ctx, c); ctx.fill("evenodd"); ctx.stroke(); });
    if (!NATURAL) E.Gake?.paint(ctx, ppm); // 急な斜面（崖）は草の色（切絵図の町の場面など。gake.js）
    // 堀・川
    ctx.fillStyle = COLORS.water;
    eachPoly(D.water_full, (c) => { ctx.beginPath(); polyPath(ctx, c); ctx.fill("evenodd"); });
    return cv;
  }

  // 水域のマスク（白＝水）。res は1mあたりの画素数
  // cut＝true（城の堀・用水のある場面）：水域は赤（R）だけで塗り、堀・用水の所を青（B）で塗る。緑（G）＝その所の水面の高さ×10（用水は 0）。
  // 地面の描画で、青の所のうち水面より上の地面を描かない（堀・水路の中をのぞけるように。縁の石垣・土手と水面は castle.js・yosui.js）
  const CUTS = !!(D.castle || D.yosui || D.ponds || D.gogan || D.streams?.features?.length); // streams：沢・小川の水路（sawa.js。4.4-09） // ponds：池（南湖の鶴嶺八幡宮）。堀と同じに水面より上の地面を描かない。gogan：石垣の護岸（高輪）の外の海
  // 石垣の護岸（gogan の層。高輪。4.6-01）：線のまわり r m の内か（1m の升目に線を太く塗って引く）。護岸のそばは自然の岸にしない（地面を水面へ下げない）
  const wallMaskOf = (R) => { if (!D.gogan) return null;
    const cv = document.createElement("canvas"); cv.width = Math.ceil(W); cv.height = Math.ceil(H); const ctx = cv.getContext("2d");
    ctx.strokeStyle = "#fff"; ctx.lineWidth = R * 2; ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const f of D.gogan.features) { ctx.beginPath(); f.geometry.coordinates.forEach((c, i) => { const [x, z] = E.toLocal(...c); i ? ctx.lineTo(x - B.minX, z - B.minZ) : ctx.moveTo(x - B.minX, z - B.minZ); }); ctx.stroke(); }
    const cw = cv.width, ch = cv.height, px = E.canvasBits(cv, 127);
    return (x, z) => { const i = Math.floor(x - B.minX), j = Math.floor(z - B.minZ); return i >= 0 && j >= 0 && i < cw && j < ch && px[j * cw + i] === 1; }; };
  // nearWall：線から 12m 内（自然の岸の寄せをしない）。atWall：6m 内（水の頂点も陸の高さのまま。その外の斜面は、線から 10m の地面を描かない帯の中で水面へ下りる）
  const wm12 = wallMaskOf(12), wm6 = wallMaskOf(6), nearWall = (x, z) => !!wm12?.(x, z), atWall = (x, z) => !!wm6?.(x, z);
  function waterCanvas(res, cut = false) {
    const cv = document.createElement("canvas"); cv.width = Math.ceil(W * res); cv.height = Math.ceil(H * res);
    const ctx = cv.getContext("2d"); ctx.fillStyle = "#000"; ctx.fillRect(0, 0, cv.width, cv.height); ctx.fillStyle = cut ? "#f00" : "#fff";
    const path = (ring) => ring.forEach((p, i) => { const [x, z] = E.toLocal(...p); const px = (x - B.minX) * res, py = (z - B.minZ) * res; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    eachPoly(D.water_full, (c) => { ctx.beginPath(); c.forEach(path); ctx.fill("evenodd"); });
    if (cut) {
      ctx.globalCompositeOperation = "lighter";
      for (const f of [...(D.castle?.features || []), ...(D.ponds?.features || [])]) if (f.properties.kind === "moat") { ctx.fillStyle = `rgb(0,${Math.max(0, Math.min(255, Math.round(f.properties.level * 10)))},255)`; ctx.beginPath(); f.geometry.coordinates.forEach(path); ctx.fill("evenodd");
        // 石垣の堀は、縁から陸がわ 0.55m の地面も描かない（天端の石 0.9m の下）。近くの石垣は上ほど陸へ引っこむので、地面の端や、地面の組の合わせ目のすそが石垣の前に出て、緑のすじに見えた（2026-12-30 沼津城）
        if (f.properties.bank === "ishigaki") { ctx.globalCompositeOperation = "lighten"; ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.1 * res; ctx.lineJoin = "round"; for (const r of f.geometry.coordinates) { ctx.beginPath(); path(r); ctx.closePath(); ctx.stroke(); } ctx.globalCompositeOperation = "lighter"; } }
      if (D.gogan) { const tc = document.createElement("canvas"); tc.width = cv.width; tc.height = cv.height; const tx = tc.getContext("2d");
        tx.fillStyle = "#fff"; eachPoly(D.water_full, (c) => { tx.beginPath(); c.forEach((ring) => ring.forEach((p, i) => { const [x, z] = E.toLocal(...p); i ? tx.lineTo((x - B.minX) * res, (z - B.minZ) * res) : tx.moveTo((x - B.minX) * res, (z - B.minZ) * res); })); tx.fill("evenodd"); });
        tx.globalCompositeOperation = "source-in"; tx.strokeStyle = `rgb(0,${Math.max(0, Math.round((E.WATER_LEVEL - 0.6) * 10))},255)`; tx.lineWidth = 10 * 2 * res; tx.lineCap = "round"; tx.lineJoin = "round";
        for (const f of D.gogan.features) { tx.beginPath(); f.geometry.coordinates.forEach((c, i) => { const [x, z] = E.toLocal(...c); i ? tx.lineTo((x - B.minX) * res, (z - B.minZ) * res) : tx.moveTo((x - B.minX) * res, (z - B.minZ) * res); }); tx.stroke(); }
        ctx.drawImage(tc, 0, 0); tc.width = tc.height = 0; }
      // 沢・小川の水路（sawa.js。4.4-09）：幅＋0.3m の帯（広げた分は岸の縁が覆う）。河口で水域の中へのばした所もくり抜く（水域の端の地面が水路の中に出っぱらないように。そこは水路の川床と場面の水面が見える）
      if (D.streams?.features?.length) { const tc = document.createElement("canvas"); tc.width = cv.width; tc.height = cv.height; const tx = tc.getContext("2d");
        tx.strokeStyle = "rgb(0,0,255)"; tx.lineCap = "butt"; tx.lineJoin = "round";
        for (const f of D.streams.features) { tx.lineWidth = (f.properties.width_m + 0.3) * res; tx.beginPath(); f.geometry.coordinates.forEach((p, i) => { const [x, z] = E.toLocal(...p); i ? tx.lineTo((x - B.minX) * res, (z - B.minZ) * res) : tx.moveTo((x - B.minX) * res, (z - B.minZ) * res); }); tx.stroke(); }
        ctx.drawImage(tc, 0, 0); tc.width = tc.height = 0; }
      for (const f of D.yosui?.features || []) if (f.properties.kind === "yosui") { ctx.strokeStyle = "rgb(0,0,255)"; ctx.lineWidth = (f.properties.width_m + 0.5) * res; /* 水路の幅より 0.25m ずつ広く（マスクの画素の粗さで地面が水路にかぶらないように。広げた分は縁石が覆う） */ ctx.lineCap = "butt"; ctx.lineJoin = "round"; ctx.beginPath(); path(f.geometry.coordinates); ctx.stroke(); }
      ctx.globalCompositeOperation = "source-over";
    }
    return cv;
  }
  // 水面の判定（地形の高さ・石垣を決めるのに使う）
  function waterMask(res) {
    const cv = waterCanvas(res), cw = cv.width, ch = cv.height, data = E.canvasBits(cv, 128);
    return (x, z) => { const px = Math.floor((x - B.minX) * res), py = Math.floor((z - B.minZ) * res);
      return px >= 0 && py >= 0 && px < cw && py < ch && data[py * cw + px] === 1; };
  }

  // 地図の外に湖がある場面（scene.outer_terrain.lake_dm。箱根の芦ノ湖。9.2-04。2026-12-15）：水面を、地図の中（四角）と、地図の外の湖の升（outer_terrain の値が lake_dm）だけに張る。
  // 地図の外の地面には湖より低い谷もあるので、地図の外まで1枚の水面を張ると谷が水につかる。升は地図の四角の外の部分だけ（重ねると水の色が濃くなる）。
  // 模様の位置（uv）は、1枚の水面（地図＋外 OUTER）のときと同じ
  const OT = D.scene?.outer_terrain, OT_LAKE = OT?.lake_dm != null;
  function lakeWaterGeometry() {
    const pos = [], uv = [], X0 = B.minX - E.OUTER, Z0 = B.minZ - E.OUTER, TW = W + 2 * E.OUTER, TH = H + 2 * E.OUTER;
    const rect = (x0, z0, x1, z1) => { if (x1 - x0 < 0.01 || z1 - z0 < 0.01) return; for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) { pos.push(x, 0, z); uv.push((x - X0) / TW, 1 - (z - Z0) / TH); } };
    rect(B.minX, B.minZ, B.maxX, B.maxZ);
    const Z2 = 2 ** OT.zoom * 256, lng = (px) => (px / Z2) * 360 - 180, lat = (py) => (180 / Math.PI) * Math.atan(Math.sinh(Math.PI - (2 * Math.PI * py) / Z2));
    const ox = ((OT.west + 180) / 360) * Z2, oy = (() => { const r = (OT.north * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * Z2; })();
    for (let r = 0; r < OT.rows; r++) for (let c = 0; c < OT.cols; c++) { if (OT.values[r * OT.cols + c] !== OT.lake_dm) continue;
      const [x0, z0] = E.toLocal(lng(ox + c), lat(oy + r)), [x1, z1] = E.toLocal(lng(ox + c + 1), lat(oy + r + 1));
      if (x1 <= B.minX || x0 >= B.maxX || z1 <= B.minZ || z0 >= B.maxZ) { rect(x0, z0, x1, z1); continue; }
      // 地図の四角にかかる升：四角の外の部分（上・下・左・右）だけ
      rect(x0, z0, x1, Math.min(z1, B.minZ)); rect(x0, Math.max(z0, B.maxZ), x1, z1);
      const za = Math.max(z0, B.minZ), zb = Math.min(z1, B.maxZ); rect(x0, za, Math.min(x1, B.minX), zb); rect(Math.max(x0, B.maxX), za, x1, zb); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
  }

  E.buildGround = function (scene) {
    // 地形メッシュ（2.5m間隔）。水の中は川底まで下げる。
    // ただし岸のすぐ外側（陸に隣り合う水の頂点）は陸の高さのままにし、岸の線で地面が川へ傾かないようにする。
    // その頂点から川底へ下がる斜面のうち、水域の上に出る部分は描かない（下のシェーダーで捨てる）。岸は石垣の壁で見せる
    const STEP = D.scene?.meshStep || 2.5, nx = Math.round(W / STEP), nz = Math.round(H / STEP);
    const geo = new THREE.PlaneGeometry(W, H, nx, nz);
    geo.rotateX(-Math.PI / 2);
    geo.translate(B.minX + W / 2, 0, B.minZ + H / 2);
    const isWater = waterMask(1);
    E.isWaterAt = isWater; // 地図の外の町並み（outskirts.js）で、川が地図の端を横切る所を調べるのに使う
    const BED = E.WATER_LEVEL - 1.8; // 川底
    const pos = geo.attributes.position;
    const nearLand = (x, z) => { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (!isWater(x + dx * STEP, z + dz * STEP)) return true; return false; };
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      // 岸に隣り合う水の頂点は、陸の高さより0.4m下げる（岸のきわで地面が石垣の天端の上に細くのぞかないように）
      // 自然の岸（場面）では、岸に隣り合う水の頂点を水面の少し下にし、岸がなだらかに水へ入るようにする
      // 切絵図の町の場面（4.6-02）も水面の少し下に：幅5m ほどの細い堀は水の頂点がみな岸のとなりになり、陸より0.4m 下げるだけでは水が見えない（空堀に見えた）
      pos.setY(i, isWater(x, z) ? (atWall(x, z) ? Math.max(BED, E.elevLocal(x, z)) : nearLand(x, z) ? (NATURAL || D.scene?.kiriezu ? E.WATER_LEVEL - 1.0 : E.elevLocal(x, z) - 0.4) : BED) : E.elevLocal(x, z));
    }
    // 自然の岸（場面）：岸のそばの頂点の高さを、岸の線からの距離で決める（2026-11-20。WBS 4.5-01-02）。
    // 前は水の中の頂点を水面の下、陸の頂点を岸の高さにしていたので、地面が水面と交わる線が頂点の並び（4m おき）の階段になった。
    // 岸の線からの距離 d（陸 +・水 −。水域のマスク 1m で、R m 内を探す）に比例した高さ（水面 ＋ K·d）にすると、頂点の間で水面と交わる所が本当の岸の線に沿う。
    // 陸の頂点は元の高さより上げない。ずらした頂点は SHORE に印をつけ、あとで E.elevLocal をその所だけ描いた地面に合わせる（木・人・歩く足もとが浮かないように）
    const SHORE = new Uint8Array(pos.count);
    if (NATURAL) { const WP = E.WATER_LEVEL - 0.6, K = 0.35, R = Math.ceil(STEP * 1.5);
      const distTo = (x, z, w) => { let best = R + 1; for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const d = Math.hypot(dx, dz); if (d < best && isWater(x + dx, z + dz) !== w) best = d; } return best > R ? null : Math.max(0, best - 0.5); };
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), w = isWater(x, z);
        let near = false; for (let dz = -1; dz <= 1 && !near; dz++) for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && isWater(x + dx * STEP, z + dz * STEP) !== w) { near = true; break; }
        if (!near || nearWall(x, z)) continue; const d = distTo(x, z, w); if (d === null) continue;
        pos.setY(i, w ? Math.max(BED, WP - 0.05 - K * d) : Math.min(E.elevLocal(x, z), WP + 0.05 + K * d)); SHORE[i] = 1; } }
    geo.computeVertexNormals();
    // 地面の形（三角形）の上の高さ。E.elevLocal（標高の升目の補間）とは、頂点の間で数cm〜数十cm違う。
    // 地面に接して置く細い物（用水の縁石・堀の縁。yosui.js・castle.js）は、これに合わせないと地面に埋もれたり浮いたりする。
    // 頂点 (ix, iz) は (minX + ix·sw, minZ + iz·sh)。升目は対角線 (ix, iz+1)–(ix+1, iz) で2つの三角形に分かれる（PlaneGeometry の並び）
    { const sw = W / nx, sh = H / nz, hv = (i, j) => pos.getY(j * (nx + 1) + i);
      E.groundMeshY = (x, z) => { const fx = (x - B.minX) / sw, fz = (z - B.minZ) / sh, i = Math.max(0, Math.min(nx - 1, Math.floor(fx))), j = Math.max(0, Math.min(nz - 1, Math.floor(fz))), u = fx - i, v = fz - j;
        return u + v <= 1 ? hv(i, j) + (hv(i + 1, j) - hv(i, j)) * u + (hv(i, j + 1) - hv(i, j)) * v : hv(i + 1, j + 1) + (hv(i, j + 1) - hv(i + 1, j + 1)) * (1 - u) + (hv(i + 1, j) - hv(i + 1, j + 1)) * (1 - v); }; }
    // 岸のそばでずらした頂点のある升目では、地面の高さ（E.elevLocal）を描いた地面の高さ以下にする（上の SHORE）
    if (SHORE.some((v) => v)) { const sw = W / nx, sh = H / nz, base = E.elevLocal, cell = (x, z) => { const i = Math.floor((x - B.minX) / sw), j = Math.floor((z - B.minZ) / sh); if (i < 0 || j < 0 || i >= nx || j >= nz) return false; const k = j * (nx + 1) + i; return SHORE[k] || SHORE[k + 1] || SHORE[k + nx + 1] || SHORE[k + nx + 2]; };
      E.elevLocal = (x, z) => { const g = base(x, z); return cell(x, z) ? Math.min(g, E.groundMeshY(x, z)) : g; }; E.shoreAt = cell; }
    const gcv = groundCanvas(E.Season?.current || "haru"), tex = new THREE.CanvasTexture(gcv);
    // 季節が変わったら地面の画像を塗り直す（道中の場面の田畑の色）。season.js から呼ぶ
    E.Ground = { repaint(season) { if (!E.Kaido?.active) return; groundCanvas(season, gcv); tex.needsUpdate = true; }, get _canvas() { return gcv; } }; // _canvas：Godot へ季節ごとの地面の画像を書き出すとき（6.6-06）
    tex.anisotropy = 8; tex.encoding = THREE.sRGBEncoding;
    const gmat = new THREE.MeshLambertMaterial({ map: tex });
    // 水域の上（水面より上）に出た斜面を描かないためのマスク（1mあたり2画素）。
    // 通常の描画と、輪郭線用の面の向きの描画（style.js）の両方で使う。
    // 境目のぼやけた所も捨てる（しきい値0.02。陸側に少しはみ出すが、石垣の天端 0.9m の下に隠れる）。遠くでぼやけないよう縮小画像は作らない
    const wmask = new THREE.CanvasTexture(waterCanvas(WRES, CUTS)); wmask.generateMipmaps = false; wmask.minFilter = THREE.LinearFilter;
    const cut = { tWater: { value: wmask }, bMin: { value: new THREE.Vector2(B.minX, B.minZ) },
      bSize: { value: new THREE.Vector2(W, H) }, cutY: { value: NATURAL ? 1e5 : E.WATER_LEVEL - 0.6 } }; // 自然の岸では捨てない（岸の斜面をそのまま見せる）
    const addCut = (sh) => {
      Object.assign(sh.uniforms, cut);
      sh.vertexShader = "varying vec3 vWorld;\n" + sh.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = "uniform sampler2D tWater; uniform vec2 bMin, bSize; uniform float cutY; varying vec3 vWorld;\n" +
        sh.fragmentShader.replace("void main() {",
          "void main() {\nvec2 wuv = (vWorld.xz - bMin) / bSize; vec4 cw = texture2D(tWater, vec2(wuv.x, 1.0 - wuv.y)); if (vWorld.y > cutY && cw.r > 0.02) discard;" +
          (CUTS ? " if (cw.b > 0.5 && vWorld.y > cw.g * 25.5 - 0.05) discard;" : "")); // 堀・用水の所（CUTS のときだけ）は、水面より上の地面を描かない
    };
    // 土の質感（T008）を、町割りの色の上に実寸で掛け合わせる（明るさは画像の平均色でならす）
    const soil = E.Tex.tex("T008");
    const a = E.Tex.avg("T008"), avg = new THREE.Color().setRGB(a[0] / 255, a[1] / 255, a[2] / 255).convertSRGBToLinear();
    // 天気（tenki.js。2026-12-13）：雨の日は地面をぬらし、水たまりを出す（値は E.Tenki.U を全部の地面で共有）
    const TK = E.Tenki;
    gmat.onBeforeCompile = (sh) => {
      addCut(sh);
      if (soil) {
        Object.assign(sh.uniforms, { tDetail: { value: soil }, detailTile: { value: E.Tex.tile("T008") }, detailAvg: { value: avg } });
        sh.fragmentShader = "uniform sampler2D tDetail; uniform float detailTile; uniform vec3 detailAvg;\n" +
          sh.fragmentShader.replace("#include <map_fragment>",
            "#include <map_fragment>\ndiffuseColor.rgb *= clamp(texture2D(tDetail, vWorld.xz / detailTile).rgb / detailAvg, 0.0, 1.8);");
      }
      if (TK) { Object.assign(sh.uniforms, TK.U); sh.fragmentShader = TK.groundHead + sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n" + TK.groundChunk); }
    };
    gmat.customProgramCacheKey = () => (CUTS ? "ground-cut" : "ground");
    const nmat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    nmat.onBeforeCompile = addCut; nmat.customProgramCacheKey = () => (CUTS ? "ground-normal-cut" : "ground-normal");
    // 地面は塊（TILE 升 ＝ 約240m 四方）に分けて描く（4.6-06）。画面の外の塊は描かない（三角形を数える前に塊ごとに外す）。
    // 見る人から FAR m より遠い塊は、頂点を COARSE おきに間引いた粗い形（三角形 1/9）にする。粗い形の頂点は細かい形の頂点と同じ所・同じ高さ。
    // 細かい塊と粗い塊の境で縁の高さが食い違ってすき間が見えないよう、どの塊にも縁から下へ SKIRT m の垂れ（スカート）をつける
    const TILE = 96, COARSE = 3, FAR = 350, SKIRT = 4;
    const PA = pos.array, NA = geo.attributes.normal.array, UA = geo.attributes.uv.array;
    const ground = new THREE.Group(); ground.name = "地面";
    const tileGeo = (i0, i1, j0, j1, step) => {
      const xs = [], zs = []; for (let i = i0; i < i1; i += step) xs.push(i); xs.push(i1); for (let j = j0; j < j1; j += step) zs.push(j); zs.push(j1);
      const P = [], N = [], U = [], I = [], W = xs.length;
      const vert = (k, dy = 0) => { P.push(PA[k * 3], PA[k * 3 + 1] + dy, PA[k * 3 + 2]); N.push(NA[k * 3], NA[k * 3 + 1], NA[k * 3 + 2]); U.push(UA[k * 2], UA[k * 2 + 1]); return P.length / 3 - 1; };
      for (const j of zs) for (const i of xs) vert(j * (nx + 1) + i);
      // 三角形の分け方は PlaneGeometry と同じ（対角線 (i, j+1)–(i+1, j)。E.groundMeshY と合う）
      for (let b = 0; b < zs.length - 1; b++) for (let a = 0; a < W - 1; a++) { const va = b * W + a, vb = va + W, vc = vb + 1, vd = va + 1; I.push(va, vb, vd, vb, vc, vd); }
      // 垂れ：4辺の頂点の列ごとに、真下へ SKIRT 下げた頂点と結ぶ（表裏どちらから見ても描くよう、両向きの三角形）
      const edges = [xs.map((i) => j0 * (nx + 1) + i), xs.map((i) => j1 * (nx + 1) + i), zs.map((j) => j * (nx + 1) + i0), zs.map((j) => j * (nx + 1) + i1)];
      for (const e of edges) { const top = e.map((k) => vert(k)), bot = e.map((k) => vert(k, -SKIRT));
        for (let t = 0; t < e.length - 1; t++) { const a = top[t], b = top[t + 1], c = bot[t + 1], d = bot[t]; I.push(a, b, c, a, c, d, a, c, b, a, d, c); } }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
      g.setIndex(I); g.computeBoundingSphere(); return g;
    };
    const tiles = [];
    for (let j0 = 0; j0 < nz; j0 += TILE) for (let i0 = 0; i0 < nx; i0 += TILE) {
      const i1 = Math.min(nx, i0 + TILE), j1 = Math.min(nz, j0 + TILE);
      const mk = (step) => { const m = new THREE.Mesh(tileGeo(i0, i1, j0, j1, step), gmat); m.receiveShadow = true; m.userData.normalMat = nmat; ground.add(m); return m; }; // 輪郭線用の描画でも同じ所を捨てる
      const fine = mk(1), coarse = mk(COARSE), bb = fine.geometry.boundingSphere;
      tiles.push({ fine, coarse, min: [B.minX + i0 * (W / nx), B.minZ + j0 * (H / nz)], max: [B.minX + i1 * (W / nx), B.minZ + j1 * (H / nz)], y: bb.center.y });
    }
    // 見る人（カメラ）からの距離で、塊ごとに細かい形と粗い形を切り替える。毎コマ呼ぶ（main.js）
    E.GroundTiles = { tiles, update(cam) { for (const t of tiles) { const dx = Math.max(t.min[0] - cam.x, 0, cam.x - t.max[0]), dz = Math.max(t.min[1] - cam.z, 0, cam.z - t.max[1]);
      const near = Math.hypot(dx, dz, cam.y - t.y) < FAR; t.fine.visible = near; t.coarse.visible = !near; } } };
    scene.add(ground);

    // 水面
    // 水面：波の素材（T011）を実寸で繰り返し、ゆっくり流す（main.js で offset を動かす）
    const waveImg = E.Tex.image("T011");
    let wave = null;
    if (waveImg) { wave = new THREE.Texture(waveImg); wave.needsUpdate = true; wave.wrapS = wave.wrapT = THREE.RepeatWrapping; wave.encoding = THREE.sRGBEncoding; wave.anisotropy = 8; wave.repeat.set(W / E.Tex.tile("T011"), H / E.Tex.tile("T011")); }
    E.waterTexture = wave;
    // 地図の外へ延ばした川（outskirts.js）にも続くよう、地図より広くとる（外側は地面の下に隠れる）
    if (wave) wave.repeat.set((W + 2 * E.OUTER) / E.Tex.tile("T011"), (H + 2 * E.OUTER) / E.Tex.tile("T011"));
    const wmat = new THREE.MeshLambertMaterial(wave ? { map: wave, transparent: true, opacity: 0.92 } : { color: 0x4f7f9f, transparent: true, opacity: 0.88 }); E.Tenki?.waterMat(wmat); // 大雨のあとの川の濁り（tenki.js）
    const water = new THREE.Mesh(OT_LAKE ? lakeWaterGeometry() : new THREE.PlaneGeometry(W + 2 * E.OUTER, H + 2 * E.OUTER), wmat);
    if (OT_LAKE) water.position.y = E.WATER_LEVEL - 0.6; else { water.rotation.x = -Math.PI / 2; water.position.set(B.minX + W / 2, E.WATER_LEVEL - 0.6, B.minZ + H / 2); }
    // 冬の雪は「上を向いた面」を白くする（style.js）。水面に雪が積もらないよう、輪郭線用の面の向きの描画では水面を横向きとして描く
    const wn = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    wn.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(1.0, 0.0, 0.0);"); };
    wn.customProgramCacheKey = () => "water-normal"; water.userData.normalMat = wn; E.waterNormal = wn; // 堀・沼（castle.js）・用水（yosui.js）の水面も使う
    scene.add(water); E.freeze(ground); E.freeze(water); // 動かない物（geo.js。水面の波は模様だけ動かす）

    // 石垣：水域の縁に沿って、川底から岸の高さまでの壁を立てる（地形メッシュのギザギザを隠す）。
    // 板1枚だと横から見て厚みがないので、天端（上面の笠石）と陸側の面もつけて厚み TH の塊にする。
    // 角で天端が途切れて中が見えないよう、陸側の点は隣り合う2辺の向きの間（留め）にとり、隣の辺と点を共有する
    const verts = [], cols = [], uvs = [];
    const stoneTex = E.Tex.tex("T009");
    const STONE = stoneTex ? [[1, 1, 1], [0.93, 0.93, 0.93], [0.97, 0.96, 0.95]] : [[0.56, 0.53, 0.48], [0.5, 0.47, 0.42], [0.6, 0.57, 0.51]];
    let run = 0; // 縁に沿った長さ（石の模様を途切れさせない）
    const TH = 0.9; // 石垣の厚み（天端の幅）
    const onEdge = (p) => Math.min(Math.abs(p[0] - B.minX), Math.abs(p[0] - B.maxX), Math.abs(p[1] - B.minZ), Math.abs(p[1] - B.maxZ)) < 4;
    if (!NATURAL) eachPoly(D.water_full, (c) => {
      c.forEach((ringLL, ri) => {
        // 点の並び（閉じた輪の最後の重複点と、ほぼ同じ位置の点は除く）
        const P = [];
        for (const v of ringLL.slice(0, -1)) { const p = E.toLocal(...v); if (!P.length || Math.hypot(p[0] - P[P.length - 1][0], p[1] - P[P.length - 1][1]) > 0.05) P.push(p); }
        if (P.length > 2 && Math.hypot(P[0][0] - P.at(-1)[0], P[0][1] - P.at(-1)[1]) < 0.05) P.pop();
        const n = P.length; if (n < 3) return;
        // 陸側の向き：輪の向き（面積の符号）から決める。外周は外側、穴は内側が陸
        let A = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; A += a[0] * b[1] - b[0] * a[1]; }
        const s = (A > 0 ? -1 : 1) * (ri === 0 ? 1 : -1);
        const N = P.map((a, i) => { const b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [s * -(b[1] - a[1]) / L, s * (b[0] - a[0]) / L]; }); // 辺 i の陸側の法線
        // 点ごとの陸側の点（留め）と天端の高さ
        const IN = P.map((p, i) => {
          const n0 = N[(i + n - 1) % n], n1 = N[i]; let m = [n0[0] + n1[0], n0[1] + n1[1]]; const ml = Math.hypot(...m) || 1; m = [m[0] / ml, m[1] / ml];
          const k = Math.min(TH * 3, TH / Math.max(0.3, m[0] * n1[0] + m[1] * n1[1]));
          return [p[0] + m[0] * k, p[1] + m[1] * k];
        });
        const TOP = P.map((p, i) => { const m = [IN[i][0] - p[0], IN[i][1] - p[1]], L = Math.hypot(...m) || 1; return E.elevLocal(p[0] + m[0] / L * 1.2, p[1] + m[1] / L * 1.2) + 0.15; }); // 地面より15cm高い縁石にする（地面が天端の上に細くのぞかないように）
        const y0 = BED;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n, a = P[i], b = P[j], a2 = IN[i], b2 = IN[j], ta = TOP[i], tb = TOP[j];
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u0 = run, u1 = run + L; run = u1;
          if (onEdge(a) && onEdge(b) && (Math.abs(a[0] - b[0]) < 1 || Math.abs(a[1] - b[1]) < 1)) continue; // 地図の端で水域を切った辺（川を横切る）には石垣を立てない
          const col = STONE[i % 3];
          // 4点の面を2枚の三角形で（p＝[x,y,z]、uv＝[u,v]）
          const quad = (Q, UV) => { for (const k of [0, 1, 2, 0, 2, 3]) { verts.push(...Q[k]); uvs.push(...UV[k]); cols.push(...col); } };
          quad([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], tb, b[1]], [a[0], ta, a[1]]], [[u0, y0], [u1, y0], [u1, tb], [u0, ta]]); // 水側の面
          quad([[a[0], ta, a[1]], [b[0], tb, b[1]], [b2[0], tb, b2[1]], [a2[0], ta, a2[1]]], [[u0, 0], [u1, 0], [u1, TH], [u0, TH]]); // 天端
          quad([[a2[0], ta, a2[1]], [b2[0], tb, b2[1]], [b2[0], y0, b2[1]], [a2[0], y0, a2[1]]], [[u0, ta], [u1, tb], [u1, y0], [u0, y0]]); // 陸側の面
        }
      });
    });
    const wg = new THREE.BufferGeometry();
    wg.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    wg.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    wg.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    wg.computeVertexNormals();
    const banks = new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: stoneTex }));
    banks.castShadow = true; banks.receiveShadow = true;
    scene.add(banks); E.freeze(banks);
    return { ground, water, banks };
  };
})();
