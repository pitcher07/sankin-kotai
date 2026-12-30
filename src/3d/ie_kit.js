// 家を Blender の部材（ie_kit.glb。tools/blender/ie_kit.py）で組み立てる（WBS 5.1-05。2026-12-02）。
// 町の家は間口・奥行・階数が1軒ずつ違うので、家の型（ie_*.glb）をそのまま置けない。Blender で作った 1m の部材を、家ごとの大きさに合わせて並べる。
// 並べ方（軒の高さ・主屋の奥行・勾配・軒の出・庇・下屋・窓の数）は、Blender の家の型（tools/blender/ie.py）と今の家（machiya.js）と同じ決め方。
// 作るのは近くの家（作り込み版。town.js の区画）だけ。遠くの家（簡略版）は今の図形のまま（4.7 の「近くは Blender、遠くは今の図形」と同じ）。
// 壁の箱・店の間の床と天井・品物の棚・暖簾・看板などは、今の図形（machiya.js。質感の画像つき）を使う。ここで足すのは屋根・軒・庇・建具・窓・手すり・海鼠壁・石置きの石など。
// 屋根の斜面の部材は「斜面の座標」で作ってある（x＝棟の向き、z＝軒先から棟へ、y＝斜面の外向き）：軒先の点に置き、勾配の角だけ x のまわりに回し、z を斜面の長さに伸ばす
(function () {
  const E = window.EDO3D;
  const H1 = 3.0;
  let P = null; // 部材の名前 → [{ geo, mat, m }]（Blender の部品から一度だけ取り出す。読めなければ false）
  const ready = () => { if (P === null) P = (!location.hash.includes(",noglb") && E.Models?.has("ie_kit") && E.Models.pieces("ie_kit")) || false; return !!P; };
  const _r = new THREE.Matrix4(), _s = new THREE.Matrix4();
  // 行列：位置 (x, y, z)、y のまわりの回り ry、そのあと x のまわりの回り rx、大きさ (sx, sy, sz)
  const mat = (x, y, z, ry = 0, rx = 0, sx = 1, sy = 1, sz = 1) => {
    const M = new THREE.Matrix4().makeTranslation(x, y, z);
    if (ry) M.multiply(_r.makeRotationY(ry)); if (rx) M.multiply(_r.makeRotationX(rx));
    return M.multiply(_s.makeScale(sx, sy, sz));
  };
  // 部材 name を行列 M で g に足す（形は部品のものを共用。町の組み立て town.js の collect が、材質ごとに1つの形にまとめる）
  function put(g, name, M) {
    const list = P.get(name); if (!list) return;
    for (const it of list) { const me = new THREE.Mesh(it.geo, it.mat); me.matrixAutoUpdate = false; me.matrix.multiplyMatrices(M, it.m); g.add(me); }
  }
  // x0..x1 に 1m の部材を並べる（数は長さに近い整数、1つの幅はそれで割った長さ）
  // x0..x1 に、模様のくり返しのない部材を1つ伸ばして置く（棟・軒先の帯・框など。1m ずつ並べると、区切りごとに箱の端の面が増えた。5.1-07）
  function span(g, name, x0, x1, y, z) { const L = x1 - x0; if (L > 0.02) put(g, name, mat(x0, y, z, 0, 0, L)); }
  function slices(g, name, x0, x1, y, z) { const L = x1 - x0; if (L <= 0.02) return; const n = Math.max(1, Math.round(L)), w = L / n; for (let i = 0; i < n; i++) put(g, name, mat(x0 + i * w, y, z, 0, 0, w)); }

  // ---------- 切妻の屋根（ie.py の roof() と同じ決め方） ----------
  // 棟は x の向き、z0..z1 にかけ、軒の高さ eave・勾配 pitch。kind：kawara（桟瓦）・ita・kaya。over＝[前, 奥, 横] の軒の出。
  // o.stones：石置き屋根（板葺き）、o.thick：土蔵造りの厚い棟の x の範囲 [x0, x1]
  function roof(g, F, z0, z1, eave, pitch, kind, over, o = {}) {
    const [fr, bk, sd] = over, hd = (z1 - z0) / 2, zr = z0 + hd, yr = eave + pitch * hd, th = Math.atan(pitch), k = Math.sqrt(1 + pitch * pitch);
    const T = kind === "kaya" ? 0.5 : 0.18;
    const panel = kind === "kaya" ? "yane_kaya" : kind === "ita" ? "yane_ita" : "yane_san", noki = kind === "kaya" ? "noki_kaya" : kind === "ita" ? "noki_ita" : "noki_san";
    const W = F + 2 * sd, n = kind === "kawara" ? Math.max(1, Math.round(W)) : 1, w = W / n; // 瓦の筋のある斜面だけ 1m ずつ
    for (const side of [-1, 1]) { // 表（-z）・裏（+z）の斜面。裏は y のまわりに半回りして、右の端から並べる
      const run = hd + (side < 0 ? fr : bk); if (run <= 0) continue;
      const L = run * k, ye = yr - pitch * run, ze = zr + side * run, ry = side < 0 ? 0 : Math.PI;
      for (let i = 0; i < n; i++) { const x = side < 0 ? -sd + i * w : F + sd - i * w; put(g, panel, mat(x, ye, ze, ry, -th, w, 1, L)); }
      put(g, noki, mat(side < 0 ? -sd : F + sd, ye, ze, ry, 0, W, 1, 1)); // 軒先の帯は1つ
      if (kind === "kaya") for (const x of [-sd, F + sd]) put(g, "kaya_side", mat(x, ye, ze, ry, -th, 1, 1, L)); // 茅の厚い端
      else for (const x of [-sd - 0.02, F + sd + 0.02]) put(g, "hafu", mat(x, ye, ze, ry, -th, 1, 1, L));     // 破風板
    }
    // 棟と鬼瓦
    if (kind === "kawara") { span(g, "mune_san", -sd + 0.12, F + sd - 0.12, yr, zr); put(g, "oni_san", mat(F + sd, yr, zr)); put(g, "oni_san", mat(-sd, yr, zr, Math.PI)); }
    else if (kind === "ita") span(g, "mune_ita", -sd, F + sd, yr, zr);
    else slices(g, "mune_kaya", -sd - 0.05, F + sd + 0.05, yr, zr);
    if (o.thick) span(g, "mune_dozo", o.thick[0], o.thick[1], yr, zr);
    // 妻壁（両端の三角）
    const h = yr - T - eave; if (h > 0.05) { put(g, "tsuma", mat(F, eave, zr, 0, 0, 1, h, hd)); put(g, "tsuma", mat(0, eave, zr, Math.PI, 0, 1, h, hd)); }
    // 石置き屋根：表・裏の斜面に2段ずつ、横木を渡して石を載せる（ie.py の stones_on と同じ並べ方）
    if (o.stones && kind === "ita") for (const s of [-1, 1]) for (const t of [0.3, 0.68]) {
      const z = zr + s * hd * (1 - t), y = eave + pitch * hd * t + 0.06;
      span(g, "ishi_bar", 0.1, F - 0.1, y, z);
      for (let x = 0.5 + ((t * 10) % 1) * 0.6; x < F - 0.3; x += 1.1 + ((x * 7.3) % 1) * 0.5) put(g, "ishi", mat(x, y + 0.1, z - s * 0.16));
    }
    return yr;
  }
  // 茅葺きの寄棟・入母屋（5.1-05-01）：形は machiya.js の hipShape（今の図形と同じ外形）に、部材の材質（茅・茅の濃い色）を使う。
  // 棟は茅の棟 mune_kaya、四隅に隅棟 sumi_kaya（軒の角から棟の端へ伸ばす）、入母屋の妻に煙出しのある板の妻 tsuma_kaya
  let KM = null;
  const kayaMats = () => KM || (KM = Object.fromEntries((P.get("yane_kaya") || []).map((it) => [it.name, it.mat])));
  const _b = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3();
  function hip(g, F, z0, z1, eave, pitch, o, wallTop, ts) {
    const S = E.Machiya.parts.hipShape(F, z0, z1, eave, pitch, o, wallTop, ts), geoOf = E.Machiya.parts.geoOf, M = kayaMats();
    const add = (arr, m) => { if (arr.length && m) g.add(new THREE.Mesh(geoOf(arr), m)); };
    add(S.top, M.kaya); add(S.under, M.kayaDark); add(S.rim, M.kayaDark);
    const [x0, x1, yr, zr] = S.ridge; slices(g, "mune_kaya", x0 - 0.3, x1 + 0.3, yr, zr);
    for (const [a, b] of S.hips) { // 隅棟：部品の +z を軒の角 a から棟の端 b へ、x を水平にその直角へ
      _z.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _x.set(_z.z, 0, -_z.x).normalize();
      const M4 = _b.makeBasis(_x, _y, _z).setPosition(a[0], a[1], a[2]); put(g, "sumi_kaya", M4.clone()); }
    for (const gb of S.gables) put(g, "tsuma_kaya", mat(gb.x + gb.s * 0.02, gb.y0, gb.zr, gb.s > 0 ? 0 : Math.PI, 0, 1, (gb.y1 - gb.y0) * 0.92, gb.hw * 0.92));
  }
  // 1階の正面の庇（出 1.1m。付け根は H1-0.05）と腕木。deep：旅籠の深い大庇（出 1.8m。方杖つきの腕木。5.1-05-01）
  function hisashi(g, F, kind, deep) {
    const y = H1 - 0.05, L = deep ? "_l" : ""; (kind === "kawara" ? slices : span)(g, (kind === "kawara" ? "his_san" : "his_ita") + L, 0, F, y, 0); // 板の庇は1つに伸ばす
    const n = Math.max(2, Math.round(F / 1.8)); for (let i = 0; i <= n; i++) put(g, "his_ude" + L, mat(Math.min(F - 0.06, Math.max(0.06, (F * i) / n)), y, 0));
  }
  // 窓などを間口に n 個、等しい間で並べる（まん中の x）。幅 wd の部材が狭い家にはみ出すときは x に縮める
  const centers = (F, unit, pad) => { const n = Math.max(1, Math.round((F - pad) / unit)); return Array.from({ length: n }, (_, i) => pad / 2 + ((F - pad) * (i + 0.5)) / n); };
  const fit = (F, wd) => Math.min(1, (F - 0.4) / wd);

  // ---------- 町家（machiya.js の machiya() の作り込み版から呼ぶ）。d：{ mainD, eave, S（店の間の奥行）, goods（品物の棚を今の図形で描くか）, inn2（旅籠の総二階） } ----------
  function machiya(g, s, d) {
    const F = s.F, D = s.D, { mainD, eave } = d, kaya = s.roof === "kaya", nuri = s.facade === "nurigome", rk = s.roof === "kawara" ? "kawara" : s.roof;
    // 1階
    if (s.facade === "koshi") { for (let x = 0.1; x < F - 0.15; x += 1) put(g, "koshi", mat(x, 0, 0, 0, 0, Math.min(1, F - 0.1 - x))); }
    else {
      span(g, "mise_kamachi", 0.05, F - 0.05, 0, 0); span(g, "mise_kamoi", 0.05, F - 0.05, 0, 0);
      for (const x of [0.12, F - 0.12]) put(g, "mise_hashira", mat(x, 0, 0));
      if (!d.goods) { // 品物の棚のない店の間の奥：障子と板戸（3枚に1枚が板戸）
        const nn = Math.max(2, Math.round((F - 0.4) / 0.9)), w = (F - 0.4) / nn;
        for (let i = 0; i < nn; i++) put(g, i % 3 === 1 ? "mise_to" : "mise_shoji", mat(0.2 + w * i, 0, d.S, 0, 0, w));
        span(g, "mise_nageshi", 0.05, F - 0.05, 0, d.S);
      }
    }
    // 2階
    if (eave > H1 + 0.5) {
      span(g, "dosashi", 0, F, 0, 0);
      const fl = d.fl || {};
      if (s.namako) { /* 海鼠壁の旅籠（品川の土蔵相模。2軒）は今の図形の窓のまま */ }
      else if (fl.A) { // 大旅籠（5.1-05-01）：両端に袖壁、その間に障子と手すり（大きな宿）か連子格子と腰板。軒は出し梁と持ち送りで出桁を受ける
        const x0 = 0.18, x1 = F - 0.18;
        put(g, "sodekabe", mat(0, 0, 0)); put(g, "sodekabe", mat(x1, 0, 0));
        if (fl.renjiA) { slices(g, "renji_a", x0, x1, 0, 0); span(g, "koshiita_a", x0, x1, 0, 0); }
        else {
          const n = Math.max(1, Math.round((x1 - x0) / 1.8)), w = (x1 - x0) / n;
          for (let i = 0; i < n; i++) put(g, "inn_shoji_a", mat(x0 + w * i, 0, 0, 0, 0, w / 1.8));
          span(g, "inn_rail", x0, x1, 0, 0);
          const m = Math.max(2, Math.round((x1 - x0) / 1.8)); for (let i = 0; i <= m; i++) put(g, "inn_post", mat(x0 + 0.05 + ((x1 - x0 - 0.1) * i) / m, 0, 0));
        }
        span(g, "degeta", -0.05, F + 0.05, d.eave, 0);
        const m = Math.max(2, Math.round(F / 2.7)); for (let i = 0; i <= m; i++) put(g, "dashibari", mat(0.3 + ((F - 0.6) * i) / m, d.eave, 0));
      }
      else if (fl.renjiB) slices(g, "renji_b", 0.15, F - 0.15, 0, 0); // 小旅籠の低い2階：連子格子
      else if (fl.itaUp) for (const x of centers(F, 2.7, 0.6)) put(g, "itamado", mat(x, H1 + (eave - H1) * 0.5, 0)); // 板壁の低い2階：小窓
      else if (d.inn2) { // 旅籠の総二階：障子を並べ、手すり
        const n = Math.max(1, Math.round((F - 0.3) / 1.8)), w = (F - 0.3) / n;
        for (let i = 0; i < n; i++) put(g, "inn_shoji", mat(0.15 + w * i, 0, 0, 0, 0, w / 1.8));
        span(g, "inn_rail", 0.1, F - 0.1, 0, 0);
        const m = Math.max(2, Math.round(F / 1.8)); for (let i = 0; i <= m; i++) put(g, "inn_post", mat(0.15 + ((F - 0.3) * i) / m, 0, 0));
      }
      else if (s.stories === "zushi2") for (const x of centers(F, 3.6, 0.3)) put(g, "mushiko", mat(x, 0, 0, 0, 0, fit(F, 1.8)));
      else if (nuri) for (const x of centers(F, 2.7, 0.6)) put(g, "kura_mado", mat(x, H1 + (eave - H1) * 0.55, -0.05, 0, 0, fit(F, 1.9)));
      else for (const x of centers(F, 3.0, 0.3)) put(g, "mado2", mat(x, 0, 0, 0, 0, fit(F, 2.2)));
    }
    // 屋根・下屋・庇
    const fl = d.fl || {}, pitch = nuri ? 0.5 : kaya ? 0.85 : 0.42, over = nuri ? [0.5, 0.4, 0.05] : fl.A ? [0.9, 0.4, 0.05] : [0.6, 0.4, 0.05];
    if (kaya) hip(g, F, 0, mainD, eave, pitch, 0.7, d.wallTop ?? H1, d.ts ?? 1); // 茅葺きは寄棟・入母屋（5.1-05-01）
    else roof(g, F, 0, mainD, eave, pitch, rk, over, { stones: s.stones, thick: nuri ? [-0.05, F + 0.05] : null });
    if (D - mainD > 1.5) roof(g, F, mainD, D, 2.6, 0.4, kaya ? "ita" : rk, [0, 0.3, 0.05]);
    if (eave > H1 + 0.5 || s.facade !== "koshi") {
      hisashi(g, F, kaya ? "ita" : rk, fl.deep);
      if (fl.A && s.shopName) put(g, "kanban_kake", mat(F / 2, 0, 0)); // 看板懸け（看板の板と字は machiya.js）
      if (fl.yoshizu) for (const [x, ry] of [[0.12, -Math.PI / 2], [F - 0.12, Math.PI / 2]]) put(g, "yoshizu", mat(x, 0, ry < 0 ? -1.05 : 0, ry, 0, 1.05)); // 茶屋の両わきの葭簀（壁から庇の先まで）
    }
  }
  // 裏長屋：九尺の部屋（2.7m）を並べる。板葺き・勾配 0.38
  function nagaya(g, s) {
    const F = s.F, D = s.D, n = Math.max(1, Math.round(F / 2.7)), uw = F / n;
    for (let i = 0; i < n; i++) { put(g, "nagaya_unit", mat(i * uw, 0, 0, 0, 0, uw / 2.7)); if (i > 0) put(g, "nagaya_hashira", mat(i * uw, 0, 0)); }
    roof(g, F, 0, D, 2.5, 0.38, "ita", [0.5, 0.3, 0.1]);
  }
  // 土蔵：腰の海鼠壁（4面）・戸口・窓・桟瓦の屋根（勾配 0.55）と厚い棟
  function dozo(g, s) {
    const F = s.F, D = s.D, eave = 5.4;
    const side = (L, at) => { const n = Math.max(1, Math.round(L)), w = L / n; for (let i = 0; i < n; i++) put(g, "namako", at(i * w, w)); };
    side(F - 0.1, (a, w) => mat(0.05 + a, 0, 0.04, 0, 0, w));                         // 正面
    side(F - 0.1, (a, w) => mat(F - 0.05 - a, 0, D - 0.04, Math.PI, 0, w));           // 裏
    side(D - 0.1, (a, w) => mat(0.04, 0, D - 0.05 - a, Math.PI / 2, 0, w));           // 左
    side(D - 0.1, (a, w) => mat(F - 0.04, 0, 0.05 + a, -Math.PI / 2, 0, w));          // 右
    put(g, "dozo_to", mat(F / 2, 0, 0)); put(g, "kura_mado", mat(F / 2, eave - 1.35, 0));
    roof(g, F, 0, D, eave, 0.55, "kawara", [0.4, 0.4, 0.35], { thick: [-0.35, F + 0.35] });
  }

  E.IeKit = { ready, machiya, nagaya, dozo, roof, hip };
})();
