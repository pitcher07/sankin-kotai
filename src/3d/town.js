// データ（buildings / facilities / marks / fences）から町を組み立て、材質ごとに1つの形にまとめて描く。
// 町は塊（CHUNK m 四方）に分ける（4.6-06）。塊ごとに別の形にするので、画面の外の塊は描かれない（前は町全体が1つの形で、見えない所も毎回描いていた）。
// 塊には、全部の建物の簡略版と、施設・塀を入れる。塊は見始める所のまわりだけ先に作り、残りは見ている場所に近い順に、毎コマ少しずつ作る（4.6-03。読み込みを速く）。
// 作り込み版は区画（CELL m 四方）ごとに、見ている場所に近づいた区画だけ作る。通りに面した建物の区画は遠くから（LOAD_MAIN m）、裏の区画は近くで（LOAD m）。
// 作り込み版にした区画の簡略版は、シェーダーで隠す（区画ごとの印）。前は通りに面した建物を、読み込みのときに全部作り込み版で作っていた
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const NEAR = 90; // 通町・本町通り（街道）からこの距離(m)以内の建物は、通りに面した建物として遠くから作り込む
  // 区画の大きさ(m)。見ている場所から区画までが LOAD m 以内で作り込み版にし、UNLOAD m を超えたら簡略版に戻す（通りに面した区画は CELL_MAIN・LOAD_MAIN・UNLOAD_MAIN）
  const CELL_KIT = 60, LOAD_KIT = window.EDO_DEV?.light ? 36 : 50, UNLOAD_KIT = window.EDO_DEV?.light ? 66 : 90; // Blender の家の区画（通り沿いの家。5.1-07）：大きさと、作る・戻す距離（120m 四方では描く回数は減ったが三角形が増え、速さは同じだった）
  const CELL = 60, LOAD = 70, UNLOAD = 120, CELL_MAIN = 240, LOAD_MAIN = window.EDO_DEV?.light ? 140 : 200, UNLOAD_MAIN = window.EDO_DEV?.light ? 220 : 300; // スマホ・タブレットでは近くだけ（7.5-01）。 // 通りに面した区画は大きめ（描く回数を増やさないため）
  const CHUNK = 300; // 塊の大きさ(m)
  const PRIME = window.EDO_DEV?.light ? 60 : 220, PRIME_CELL = window.EDO_DEV?.light ? 45 : 100; // 見始める所から、この距離(m)内の塊・区画は最初に作る
  const BUDGET = 8, BUDGET_CHUNK = 25; // 1コマに使う時間(ms)：区画の作り込み・塊（一度に作ると画面が止まるため）
  const LITE = location.hash.includes(",lite"); // 確認用（画面のないブラウザ）。読み込みのときに全部作る

  // 主要な通りの中心線（ローカル座標）と、そこからの距離
  const MAIN = D.roads.features.filter((f) => f.properties.grade === "main").map((f) => f.geometry.coordinates.map((c) => E.toLocal(...c)));
  const distToMain = (x, z) => {
    let best = Infinity;
    for (const line of MAIN) for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1], dx = b[0] - a[0], dz = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z));
    }
    return best;
  };

  // ---------- 汚れ・劣化（3.8）----------
  // 建物ごとの古さ（aged）に応じて全体をくすませ、壁に雨だれのすじ、足もと（baseY から0.6m）に泥はねをつける
  const addWeather = (sh) => {
    sh.vertexShader = "attribute float aged; attribute float baseY; varying float vAged; varying float vH; varying vec3 vWP;\n" +
      sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvAged = aged; vec4 wpW = modelMatrix * vec4(transformed, 1.0); vWP = wpW.xyz; vH = wpW.y - baseY;");
    sh.fragmentShader = "varying float vAged; varying float vH; varying vec3 vWP;\n" + sh.fragmentShader.replace("#include <map_fragment>",
      "#include <map_fragment>\n" +
      "float wcol = fract(sin(floor((vWP.x + vWP.z) * 7.0) * 91.7) * 43758.5);\n" +                          // 雨だれ：細い縦のすじ
      "float wstreak = smoothstep(0.78, 1.0, wcol) * smoothstep(0.3, 2.5, vH) * 0.13 * vAged;\n" +
      "float wsplash = (1.0 - smoothstep(0.0, 0.6, vH)) * (0.1 + 0.25 * vAged);\n" +                          // 泥はね
      "diffuseColor.rgb *= 1.0 - 0.17 * vAged - wstreak;\n" +
      "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.34, 0.25), wsplash);");
  };
  const weatherized = new WeakSet();
  function weatherize(mat) {
    if (weatherized.has(mat)) return; weatherized.add(mat);
    const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey.bind(mat);
    mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); addWeather(sh); };
    mat.customProgramCacheKey = () => pk() + "|weather";
  }
  // 建物の古さ（id から決まる 0〜1。新築から古いものまで）
  const ageOf = (id) => { let h = 2166136261; for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; };

  // 材質ごとに形を集める（buckets：材質 → 形の一覧）
  const tmp = new THREE.Matrix4();
  // 色だけの材質（模様の画像なし・不透明）は、色を頂点に持たせて、面の向き（片面・両面）ごとの共通の材質1つにまとめる（4.6-06）。
  // 町を塊・区画に分けると、塊ごとに材質の数だけ描く回数が増えるため（区画1つで色だけの材質が 10〜20）
  const vcMats = new Map();
  const plainColor = (m) => m.isMeshLambertMaterial && !m.map && !m.transparent && !m.vertexColors && m.opacity === 1 && !m.alphaTest && m.emissive.getHex() === 0 &&
    m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile; // シェーダーに手を加えた材質は除く
  const vcMat = (side) => vcMats.get(side) || vcMats.set(side, new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side })).get(side);
  // cellId を渡すと、頂点に区画番号を持たせる（簡略版を区画ごとに隠すのに使う）。
  // w＝{ aged: 古さ 0〜1, baseY: 足もとの高さ }。汚れ・劣化（下の addWeather）に使う
  // ---------- 手描きの模様（看板・暖簾・品物の棚など。canvas の画像）を1枚の大きな画像（アトラス）にまとめる（4.6-06） ----------
  // 看板は店ごとに違う画像なので、区画ごとに画像の数だけ描く回数が増えていた（江戸の町の通りの区画で、描く物の7割が手描きの模様）。
  // 模様の画像を PAGE px 四方のページに詰めて並べ、形の UV をページの中の位置に直す。ページ・透けるか・片面か両面かが同じものは1つの材質にまとまる。
  // まとめるのは、UV が 0〜1 に収まり（繰り返して貼らない）、色が白・模様の位置の直し（repeat・offset）のない材質だけ。
  // ページへは GPU の上で直接写し（copyTextureToTexture）、縮小画像は区画を作り終えたときに1回だけ作り直す（flushAtlas）。
  // 遠くで隣の画像がにじまないよう、画像のまわりに PAD px の縁（画像の端の色を延ばしたもの）をとる
  const PAGE = 2048, PAD = 4;
  const atlasPages = [], atlasSlots = new Map(), atlasMats = new Map(); let atlasDirty = null;
  // ページは作ったときに GPU に置く。前は空の画素（16MB）を手もとから送っていて、GPU が混んでいると歩いている途中で 3〜5 秒止まった（7.9-07）。
  // 今は GPU の中で場所だけを取る（縮小画像の段もいっしょに）。GPU の版が古い（WebGL1）ときだけ、前のやり方
  const newPage = () => { const R = E.renderer, gl = R.getContext(), W2 = R.capabilities.isWebGL2;
    const t = new THREE.DataTexture(W2 ? null : new Uint8Array(PAGE * PAGE * 4), PAGE, PAGE); t.flipY = true; t.encoding = THREE.sRGBEncoding; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    if (W2) { const pr = R.properties.get(t), tx = gl.createTexture(); R.state.bindTexture(gl.TEXTURE_2D, tx);
      gl.texStorage2D(gl.TEXTURE_2D, Math.log2(PAGE) + 1, gl.SRGB8_ALPHA8, PAGE, PAGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); R.state.unbindTexture();
      pr.__webglTexture = tx; pr.__webglInit = true; } // three.js には「もう置いてある画像」と見せる（version は 0 のまま。送り直さない）
    else { t.needsUpdate = true; R.initTexture(t); t.image.data = null; }
    const p = { tex: t, x: 0, y: 0, rowH: 0 }; atlasPages.push(p); return p; };
  const _pos = new THREE.Vector2(), padCv = document.createElement("canvas"), padCtx = padCv.getContext("2d", { willReadFrequently: true }), padTex = { image: null }; let atlasMs = 0;
  function atlasSlot(map) {
    let sl = atlasSlots.get(map); if (sl !== undefined) return sl;
    const im = map.image, w = im.width + PAD * 2, h = im.height + PAD * 2; sl = null;
    if (w <= PAGE && h <= PAGE && E.renderer) {
      let p = atlasPages.at(-1) || newPage();
      if (p.x + w > PAGE) { p.x = 0; p.y += p.rowH; p.rowH = 0; }
      if (p.y + h > PAGE) { p = newPage(); }
      const x = p.x, y = p.y; p.x += w; p.rowH = Math.max(p.rowH, h);
      // 縁つきの画像を小さな canvas に描いて（端の1列・1行を PAD に引き伸ばす）、ページへ1回で写す（ページの行は下から数える。flipY なので画像の下端が y の側）
      const t0 = performance.now(), W0 = im.width, H0 = im.height;
      padCv.width = w; padCv.height = h; const c = padCtx; // 大きさを決め直すと中身も消える
      c.drawImage(im, PAD, PAD);
      c.drawImage(im, 0, 0, 1, H0, 0, PAD, PAD, H0); c.drawImage(im, W0 - 1, 0, 1, H0, PAD + W0, PAD, PAD, H0); // 左右の縁
      c.drawImage(padCv, 0, PAD, w, 1, 0, 0, w, PAD); c.drawImage(padCv, 0, PAD + H0 - 1, w, 1, 0, PAD + H0, w, PAD); // 上下の縁（角も）
      padTex.image = padCv;
      p.tex.generateMipmaps = false; E.renderer.copyTextureToTexture(_pos.set(x, y), padTex, p.tex); p.tex.generateMipmaps = true;
      atlasMs += performance.now() - t0;
      atlasDirty = atlasDirty || new Set(); atlasDirty.add(p);
      sl = { page: p, u0: (x + PAD) / PAGE, v0: (y + PAD) / PAGE, su: im.width / PAGE, sv: im.height / PAGE };
    }
    atlasSlots.set(map, sl); return sl;
  }
  // 写し終えたページの縮小画像を作り直す（区画・塊を作り終えたときに呼ぶ）
  function flushAtlas() { if (!atlasDirty) return; const R = E.renderer, gl = R.getContext(), t0 = performance.now();
    for (const p of atlasDirty) { R.state.bindTexture(gl.TEXTURE_2D, R.properties.get(p.tex).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); } R.state.unbindTexture(); atlasDirty = null; atlasMs += performance.now() - t0; }
  const atlasMat = (page, m) => { const k = atlasPages.indexOf(page) + "|" + m.transparent + "|" + m.alphaTest + "|" + m.side;
    return atlasMats.get(k) || atlasMats.set(k, new THREE.MeshLambertMaterial({ map: page.tex, transparent: m.transparent, alphaTest: m.alphaTest, side: m.side })).get(k); };
  const atlasable = (m) => m.isMeshLambertMaterial && m.map?.isCanvasTexture && m.color.getHex() === 0xffffff && !m.vertexColors && m.opacity === 1 && m.emissive.getHex() === 0 &&
    m.map.repeat.x === 1 && m.map.repeat.y === 1 && m.map.offset.x === 0 && m.map.offset.y === 0 && m.map.rotation === 0 && m.map.flipY &&
    m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
  const uvIn01 = (U) => { if (!U) return false; const a = U.array; for (let i = 0; i < a.length; i++) if (a[i] < -0.001 || a[i] > 1.001) return false; return true; };

  // 形は、材質ごとの入れ物（頂点の並び）に直接書き足す（4.6-03。前は形ごとに複製・三角形への展開・まとめ直しで3回写していて、町の組み立ての時間の多くを占めた）
  const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
  // Godot へ書き出すときの記録（E.Town.exportNear。6.6-02）：形を入れ物に足さず、形と材質の組ごとに、置き方（行列）・持ち主の区画・隠す印を記録する
  let REC = null;
  function record(o, placeMatrix, cellId, w) {
    const mat = Array.isArray(o.material) ? o.material[0] : o.material, k = o.geometry.uuid + "|" + mat.uuid;
    let e = REC.keys.get(k); if (!e) REC.keys.set(k, (e = { geo: o.geometry, mat, m: [], o: [], h: [], w: [] }));
    tmp.multiplyMatrices(placeMatrix, o.matrixWorld); for (let i = 0; i < 16; i++) e.m.push(tmp.elements[i]);
    e.o.push(REC.owner); e.h.push(cellId ?? KEEP); e.w.push(w.aged, w.baseY); // 古さ・足もとの高さ（汚れ・雨だれ。Godot の 6.6-25）
  }
  const MOTO = /,godot\b/.test(location.hash); // Godot への書き出しでは、まとめた形を前のままの持ち方（小さな数にしない・点を使い回さない）で作る（7.9-07）
  let KEEP_LEAF = false; // Godot へ書き出している間（exportNear）だけ true
  const UCHI = { aged: 0.12, baseY: -900 }; // 家の中（畳・奥の襖・店の間の床と棚。userData.uchi）：雨だれ・泥はね・苔が付かない（6.5-27）。足もとの高さ −900 が「家の中」の印（Godot は、この印の面に冬の雪を積もらせない）
  function collect(buckets, group, placeMatrix, cellId, w0 = { aged: 0.3, baseY: -1000 }) {
    group.updateMatrixWorld(true);
    group.traverse((o) => {
      if (!o.isMesh) return;
      const w = o.userData.uchi ? UCHI : w0; // 家の中の面
      if (REC) { record(o, placeMatrix, cellId, w); return; }
      const src = o.geometry, P = src.attributes.position, N = src.attributes.normal, U = src.attributes.uv, I = src.index;
      tmp.multiplyMatrices(placeMatrix, o.matrixWorld); _nm.getNormalMatrix(tmp);
      let mat = o.material, col = null, sl = null;
      if (plainColor(mat) && !(KEEP_LEAF && /^葉|^leaf/.test(mat.name || ""))) { col = mat.color; mat = vcMat(mat.side); } // 書き出しでは葉の材質をまとめない（Godot が名前で葉の描き方にする。6.5-03）
      else if (atlasable(mat) && uvIn01(U) && (sl = atlasSlot(mat.map))) mat = atlasMat(sl.page, mat);
      weatherize(mat);
      let b = buckets.get(mat); if (!b) buckets.set(mat, (b = { p: [], n: [], u: [], c: col ? [] : null, cell: cellId !== undefined ? [] : null, a: [], y: [], i: [] }));
      if (cellId !== undefined && !b.cell) b.cell = new Array(b.p.length / 3).fill(KEEP); // 印のない形のあとに印のある形が来たとき（前の形は隠さない印に）
      // 点の使い回し（7.9-07）：もとの形が「点の並び＋三角形の番号」なら、点は1回だけ書いて番号で指す（箱1つで 36 点 → 24 点）。Godot への書き出しでは前のとおり三角形ごとに書く
      const mawasu = !MOTO && I && N && P.count <= I.count, cnt = I && !mawasu ? I.count : P.count, base = b.p.length / 3;
      if (mawasu) for (let t = 0; t < I.count; t++) b.i.push(base + I.getX(t)); else for (let t = 0; t < cnt; t++) b.i.push(base + t);
      for (let t = 0; t < cnt; t++) {
        const k = I && !mawasu ? I.getX(t) : t;
        _v.fromBufferAttribute(P, k).applyMatrix4(tmp); b.p.push(_v.x, _v.y, _v.z);
        if (N) { _n.fromBufferAttribute(N, k).applyMatrix3(_nm).normalize(); b.n.push(_n.x, _n.y, _n.z); }
        else if (t % 3 === 2) { // 面の向きのない形：三角形ごとの向き（前の computeVertexNormals と同じ）
          const q = b.p.length - 9; _v.set(b.p[q + 6], b.p[q + 7], b.p[q + 8]); _a.set(b.p[q], b.p[q + 1], b.p[q + 2]); _b.set(b.p[q + 3], b.p[q + 4], b.p[q + 5]);
          _n.subVectors(_v, _b).cross(_a.sub(_b)).normalize(); for (let r = 0; r < 3; r++) b.n.push(_n.x, _n.y, _n.z); }
        if (sl) b.u.push(sl.u0 + U.getX(k) * sl.su, sl.v0 + U.getY(k) * sl.sv); else if (U) b.u.push(U.getX(k), U.getY(k)); else b.u.push(0, 0);
        if (b.c) b.c.push(col.r, col.g, col.b);
        if (b.cell) b.cell.push(cellId ?? KEEP);
        b.a.push(w.aged); b.y.push(w.baseY);
      }
    });
  }

  // 建物の四角形（正面の2点→奥の2点）から、置く位置と向きを決める
  const UP = new THREE.Vector3(0, 1, 0);
  function placeMatrixOf(f) {
    const q = f.geometry.coordinates[0].slice(0, 4).map((c) => E.toLocal(...c));
    let o = q[0], other = q[1], back = q[3];
    let u = new THREE.Vector3(other[0] - o[0], 0, other[1] - o[1]);
    const F = u.length(); u.normalize();
    let inn = new THREE.Vector3(back[0] - o[0], 0, back[1] - o[1]);
    const Dd = inn.length(); inn.normalize();
    // 右手系（x × y ＝ z）になるよう、必要なら間口の向きを反転する（文字が鏡文字にならないように）
    if (new THREE.Vector3().crossVectors(u, UP).dot(inn) < 0) { o = q[1]; u.negate(); }
    const mx = (o[0] + q[2][0]) / 2, mz = (o[1] + q[2][1]) / 2; // だいたいの中心
    // 置く高さ：正面の高い方の角に合わせる（奥が高い場合は、奥が0.6m以上埋まらないところまで上げる）。
    // 地面が建物の下で低くなる所（坂・河岸）は、石の基礎で埋めて浮かないようにする
    const h = q.map((c) => E.elevLocal(c[0], c[1]));
    const y = Math.max(h[0], h[1], Math.max(...h) - 0.6), low = Math.min(...h);
    const m = new THREE.Matrix4().makeBasis(u, UP, inn).setPosition(o[0], y, o[1]);
    // 建物の座標（間口方向 lx・奥行方向 lz）の地面の高さ（床からの差）。店先の看板・足場を地面まで伸ばすのに使う
    const ground = (lx, lz) => E.elevLocal(o[0] + u.x * lx + inn.x * lz, o[1] + u.z * lx + inn.z * lz) - y;
    const semai = !!E.Kaido?.semai?.(q[0], q[1]); // 狭い街道のすぐ脇の家は、店先の縁台・葭簀・立て看板を壁ぎわへ（kaido.js。2026-12-29）
    return { m, F, D: Dd, center: [mx, mz], footing: y - low > 0.05 ? y - low + 0.3 : 0, ground, semai };
  }

  // 集めた形を材質ごとに1つにまとめ、group に入れる。頂点数を返す
  function mergeInto(buckets, group) {
    let verts = 0;
    for (const [mat, b] of buckets) {
      const merged = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(new Float32Array(a), n), nv = b.p.length / 3;
      merged.setAttribute("position", F(b.p, 3)); merged.setAttribute("uv", F(b.u, 2)); merged.setAttribute("baseY", F(b.y, 1)); if (b.cell) merged.setAttribute("cellId", F(b.cell, 1));
      if (MOTO) { merged.setAttribute("normal", F(b.n, 3)); if (b.c) merged.setAttribute("color", F(b.c, 3)); merged.setAttribute("aged", F(b.a, 1)); }
      else { // 面の向き・古さ・色は小さな数（1 バイト）で持つ：1 点 56 バイト → 36 バイト（7.9-07）。向き 3 つと古さで 4 バイト、色 3 つと空きで 4 バイト
        const na = new Int8Array(nv * 4), IB = (arr) => new THREE.InterleavedBuffer(arr, 4), IA = (ib, n, off) => new THREE.InterleavedBufferAttribute(ib, n, off, true), r1 = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127);
        for (let k = 0; k < nv; k++) { na[k * 4] = r1(b.n[k * 3]); na[k * 4 + 1] = r1(b.n[k * 3 + 1]); na[k * 4 + 2] = r1(b.n[k * 3 + 2]); na[k * 4 + 3] = r1(b.a[k]); }
        const nb = IB(na); merged.setAttribute("normal", IA(nb, 3, 0)); merged.setAttribute("aged", IA(nb, 1, 3));
        if (b.c) { const ca = new Uint8Array(nv * 4); for (let k = 0; k < nv; k++) for (let q = 0; q < 3; q++) ca[k * 4 + q] = Math.round(Math.max(0, Math.min(1, b.c[k * 3 + q])) * 255); merged.setAttribute("color", IA(IB(ca), 3, 0)); }
        if (b.i.length > nv) merged.setIndex(new THREE.BufferAttribute(nv < 65536 ? new Uint16Array(b.i) : new Uint32Array(b.i), 1));
      }
      verts += nv;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      group.add(mesh);
    }
    buckets.clear();
    return verts;
  }

  let FOOTING = null, KIT = false; // KIT：Blender の家の部材があるか（buildTown で決める）
  const wOf = (f, P) => ({ aged: ageOf(f.properties.id) * (f.properties.kind === "nagaya" ? 1 : 0.85), baseY: P.m.elements[13] }); // 長屋は古びたものが多め
  // 建物1棟を形にする（lod："high" 作り込み／"low" 簡略）
  function buildingGroup(f, P, lod) {
    const sp = E.Machiya.specFrom(f.properties, P.F, P.D, lod);
    if (f.properties.genkan_ll) { const [x, z] = E.toLocal(...f.properties.genkan_ll); sp.genkanX = new THREE.Vector3(x, 0, z).applyMatrix4(new THREE.Matrix4().copy(P.m).invert()).x; } // 武家屋敷の玄関の位置（家の正面の左の端から。5.1-05-03）
    const g = E.Machiya.build({ ...sp, ground: P.ground, semai: P.semai });
    if (P.footing) g.add(E.Machiya.parts.box(P.F - 0.1, P.footing, P.D - 0.1, FOOTING, P.F / 2, -P.footing / 2 + 0.02, P.D / 2)); // 石の基礎
    return g;
  }

  // 塊（CHUNK m 四方）："i,j" → { min:[x,z], max:[x,z], tasks:[(バケツ) => void], group:Group|null }。
  // 区画（CELL m 四方。作り込み版の単位）："m i,j"（通り沿い）／"b i,j"（裏） → { idx, main, min, max, items:[{f,P}], high:Group|null }
  const chunks = new Map(), cells = new Map(), pending = new Set();
  let town = null, hina = null;
  // 区画ごとの「隠す」印（1区画1画素、赤＞0.5で隠す）。簡略版の材質の頂点シェーダーで読む。
  // 印の画像は 4096×4 画素：1行め（0〜4094）が建物の区画、4095 が隠さない印（KEEP）、2〜4行め（4096〜）が Blender の部品の切りかえの区画（4.7-08。下の「近くと遠く」）
  const MAXC = 4096, ROWS = 4, KEEP = MAXC - 1, SWAP0 = MAXC, hideData = new Uint8Array(MAXC * ROWS * 4), hideTex = new THREE.DataTexture(hideData, MAXC, ROWS, THREE.RGBAFormat);
  const setHidden = (c, on) => { hideData[c.idx * 4] = on ? 255 : 0; hideTex.needsUpdate = true; };
  const addHide = (sh) => {
    sh.uniforms.tHide = { value: hideTex };
    sh.vertexShader = "attribute float cellId; uniform sampler2D tHide;\n" + sh.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\nif (texture2D(tHide, vec2((mod(cellId, " + MAXC + ".0) + 0.5) / " + MAXC + ".0, (floor(cellId / " + MAXC + ".0) + 0.5) / " + ROWS + ".0)).r > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);");
  };
  // 簡略版用の材質（元の材質の複製に、区画を隠す処理を足したもの）
  const lowMats = new Map();
  const lowMat = (m) => {
    // 元の材質のシェーダーの追加分（汚れ・劣化など。collect で全部の材質に足してある）はそのまま使い、隠す処理を足す（施設の材質も通るので、ほかの追加分も消さないように。4.7-04）
    if (!lowMats.has(m)) { const c = m.clone(), prev = m.onBeforeCompile, pk = m.customProgramCacheKey.bind(m); c.onBeforeCompile = (sh, r) => { prev.call(c, sh, r); addHide(sh); }; c.customProgramCacheKey = () => pk() + "|low-hide"; lowMats.set(m, c); }
    return lowMats.get(m);
  };
  const lowNormal = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide }); // 輪郭線用の面の向きの描画（style.js）でも隠す
  lowNormal.onBeforeCompile = addHide; lowNormal.customProgramCacheKey = () => "low-hide-normal";
  // 影を描くときも隠す（前は隠した簡略版も影だけ落としていた。4.7-03 で Blender の門の遠くの形を隠すときに、模型の見た目で影が二重になるので足した）。
  // 模様を切り抜く材質（alphaTest）は、切り抜きの形の影のままにするため除く
  const lowDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  lowDepth.onBeforeCompile = addHide; lowDepth.customProgramCacheKey = () => "low-hide-depth";
  // 印（cellId）で隠せる材質にする（色・面の向き・影の描画のどれでも隠れる）
  const hideable = (o) => { if (!o.isMesh || !o.geometry.attributes.cellId) return; if (!o.material.alphaTest && !o.material.transparent) o.customDepthMaterial = lowDepth; o.material = lowMat(o.material); o.userData.normalMat = lowNormal; };
  const grow = (o, x, z, r) => { o.min[0] = Math.min(o.min[0], x - r); o.min[1] = Math.min(o.min[1], z - r); o.max[0] = Math.max(o.max[0], x + r); o.max[1] = Math.max(o.max[1], z + r); };
  const distToCell = (c, x, z) => Math.hypot(Math.max(c.min[0] - x, 0, x - c.max[0]), Math.max(c.min[1] - z, 0, z - c.max[1]));

  // 施設（点）。bearing は通りの方位（北から時計回り、度）
  // 小屋の足もとの広さ（半幅 x・手前 z・奥 z）。地面が下がる所は石の基礎で埋める
  const FOOT = { kosatsu: [3.2, -1.3, 1.3], jishinban: [1.8, -1.35, 1.35], hinaichi: [1.5, -1.0, 1.0], shrine: [0.9, -2.1, 0.9], ido: [0.5, -0.5, 0.5], kawaya: [1.0, -0.6, 0.6], hakidame: [0.55, -0.4, 0.4] };
  // 小橋（kobashi）の範囲：まん中・向き・半分の幅と長さ
  let kob = null; const kobashis = () => (kob = kob || (D.facilities?.features || []).filter((f) => f.properties.kind === "kobashi").map((f) => { const p = f.properties, [x, z] = E.toLocal(...f.geometry.coordinates), r = -(p.bearing || 0) * Math.PI / 180;
    return { x, z, cs: Math.cos(r), sn: Math.sin(r), w: (p.span_m || 6) / 2 + 0.3, l: (p.length_m || 4.5) / 2 + 0.3 }; }));
  // Godot へ書き出すとき（URL の末尾に ,godot。tools/godot/export_scene.mjs）：町に置いてある牛・馬（印 userData.oki。牛小屋の牛・関所の厩の馬）は形を入れず、置き方だけを E.Oki に記録する。
  // Godot が、道を歩く牛・馬と同じ骨入りの形で描く（参勤交代シミュレーション/tools/oki.gd。6.5-24。2026-12-23）
  const GODOT = /,godot\b/.test(location.hash), okiKeys = new Set(); E.Oki = [];
  function takeOki(g, M) {
    if (!GODOT) return; const L = []; g.updateMatrixWorld(true); g.traverse((o) => { if (o.userData.oki) L.push(o); });
    for (const o of L) { const k = o.userData.oki, m = M.clone().multiply(o.matrixWorld), a = new THREE.Vector3().setFromMatrixPosition(m), d = new THREE.Vector3(0, 0, k.front).transformDirection(m), r3 = (v) => +v.toFixed(3);
      const t = k.tie ? new THREE.Vector3(...k.tie).applyMatrix4(M.clone().multiply(o.parent.matrixWorld)) : null, key = a.toArray().map((v) => v.toFixed(1)).join(); o.parent.remove(o);
      if (!okiKeys.has(key)) { okiKeys.add(key); E.Oki.push({ ox: k.ox, ne: k.ne, kubiki: !!k.kubiki, x: r3(a.x), y: r3(a.y), z: r3(a.z), yaw: r3(Math.atan2(d.x, d.z)), tie: t ? t.toArray().map(r3) : null }); } }
  }
  function placeFacility(b, kind, p, c, bearingDeg) {
    const [x, z] = E.toLocal(...c), rot = -(bearingDeg || 0) * Math.PI / 180, cs = Math.cos(rot), sn = Math.sin(rot);
    let y = E.elevLocal(x, z);
    // 沢の小橋（sawa.js。2026-12-01）：道の坂に沿って傾け、橋の下の地面・岸より上に持ち上げる（slope・deck_m）。石橋は水平のまま、その高さに置く
    if (kind === "kobashi") { const bs = E.Sawa?.bridgeSet(x, z); if (bs) { if (bs.y !== undefined) y = bs.y; else p = { ...p, ...bs }; } }
    // 部品の座標（lx, lz）の地面の高さ（置く高さ y からの差）。木戸の柱・格子は、これで1本ずつ地面まで伸ばす
    const ground = (lx, lz) => E.elevLocal(x + lx * cs + lz * sn, z - lx * sn + lz * cs) - y;
    ground.onDeck = (lx, lz) => { const px = x + lx * cs + lz * sn, pz = z - lx * sn + lz * cs; return (E.bridgeDecks || []).some((d) => { const dx = px - d.A[0], dz = pz - d.A[1], t = dx * d.ux + dz * d.uz, s = -dx * d.uz + dz * d.ux; return t > -0.3 && t < d.L + 0.3 && Math.abs(s) < d.w / 2; }) || kobashis().some((k) => { const dx = px - k.x, dz = pz - k.z, a = dx * k.cs - dz * k.sn, b = dx * k.sn + dz * k.cs; return Math.abs(a) < k.w && Math.abs(b) < k.l; }); }; // 橋（小橋の部品も）の上か（参道の石を置かない）
    if (E.groundMeshY) ground.mesh = (lx, lz) => E.groundMeshY(x + lx * cs + lz * sn, z - lx * sn + lz * cs) - y; // 画面に描く地面の高さ（石段。shuku.js の stairProfile）
    let footing = 0;
    if (FOOT[kind]) {
      const [hx, z0, z1] = FOOT[kind], hs = [[-hx, z0], [hx, z0], [hx, z1], [-hx, z1]].map(([a, bb]) => ground(a, bb));
      const hi = Math.max(0, ...hs), lo = Math.min(0, ...hs);
      y += hi; footing = hi - lo > 0.05 ? hi - lo + 0.3 : 0;
    }
    const g = E.Facilities.build(kind, p, ground); if (!g) return;
    if (footing) { const [hx, z0, z1] = FOOT[kind]; g.add(E.Machiya.parts.box(hx * 2, footing, z1 - z0, FOOTING, 0, -footing / 2 + 0.02, (z0 + z1) / 2)); }
    takeOki(g, new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z));
    const M = new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z), w = { aged: 0.45, baseY: kind === "dobuita" ? y - 0.45 : y }, hk = kind === "hinaichi"; // どぶ板（6.5-01）は地面に寝ているので、足もとの泥はね・苔（壁の下 0.6m）がまるごとかからないよう、0.45m 上にあるとして数える
    // Blender の部品に差しかえる所（userData.near。寺の山門・本堂など。3d/models.js の swap）は、図形の形を遠く用として別に取り出す（下の「近くと遠く」）
    takeSwaps(g, M, hk ? b.hina : b.fixed, w, b.chunk, hk ? hina : null);
    collect(hk ? b.hina : b.fixed, g, M, KEEP, w);
  }

  // ---------- 近くと遠く（Blender の部品。4.7-03・4.7-08） ----------
  // 近くは Blender で作った形（3d/models.js）、遠くは今の図形を組み合わせた形（2026-11-22 決定）。
  // 部品の図形の組に、近くの形を作る関数（userData.near）と距離（userData.swapD）の印がある（施設の部品 shuku.js などが E.Models.swap でつける）。
  // 遠くの形は、元のとおり施設の入れ物（b.fixed）に、切りかえの区画の印（4096〜）をつけて入れ、近くの形を出している間はシェーダーで隠す。
  // 施設の入れ物も、簡略版の建物と同じ「印で隠せる材質」にした（ほかの施設・塀は、隠さない印 KEEP）。前は遠くの形を簡略版の建物の入れ物に入れていて、
  // そこになかった材質（瓦など）の分だけ、寺のある塊ごとに描く物が増えた（高輪で 31。4.7-04 で測った）
  // 切りかえは区画ごとにまとめる（4.7-08）：部品を、距離（d）ごとに d/2 m 四方の区画に振り分け、目（カメラ）から区画の箱までが d m より近いと
  // 区画の全部の部品を近くの形にし（区画の部品を材質ごとに1つの形にまとめるので、区画1つで描く回数は材質の数だけ。色だけの材質は1つにまとまる）、d+20 m より離れたら戻す。
  // 前（4.7-03）は部品1つずつ距離を見て、1つずつ別の形にしていた（井戸・路地木戸のように数千ある小物では描く回数が増えすぎる）。
  // 区画は町の塊（CHUNK）の中で分ける（塊を作るときに区画の部品がそろう）。近くの形は初めて近づいたときに作り（1コマに1区画まで）、捨てずに残す。
  // 確認用の ,lite のとき（毎コマの切りかえを呼ばない）は、見始める所（撮る視点）から d m 内の区画を近くの形にする（E.Town.prime）。
  // ,noglb を付けると全部を今の図形の形にする（見比べ・重さの比べ用）
  const NOGLB = location.hash.includes(",noglb");
  const swapCells = new Map(), swapList = [];
  const _sv = new THREE.Vector3(), _sm = new THREE.Matrix4();
  // 組 g（置く行列 M）の中の、差しかえの印のある組を取り出して切りかえに入れる。bucket：遠くの形を入れる入れ物、ck：区画をまとめる塊の名前、parent：近くの形を入れる組（ふつうは町）
  function takeSwaps(g, M, bucket, w, ck, parent) {
    if (!E.Models || NOGLB) return;
    const parts = []; g.updateMatrixWorld(true); g.traverse((o) => { if (o.userData.near) parts.push(o); });
    // 入れ子（差しかえる組の中に、別の差しかえる組。寺の中の庭の木など）は、内側から先に取り出す（外側の遠くの形に内側の形が入らないように。5.1-05）
    for (const o of parts.reverse()) { const pm = M.clone().multiply(o.parent.matrixWorld); o.parent.remove(o); o.updateMatrixWorld(true); addSwap(bucket, o, pm, w, ck, parent); }
  }
  // 遠くの形 far（置く行列 pm）を切りかえの区画に入れる。区画の印で隠せるように、遠くの形を bucket に入れる
  function addSwap(bucket, far, pm, w, ck = "", parent = null) {
    const d = far.userData.swapD || 120, m = pm.clone().multiply(far.matrix);
    // 区画の場所：遠くの形の箱のまん中。箱（高さも）を区画の箱に足す
    const box = new THREE.Box3().setFromObject(far); if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(1, 1, 1));
    box.applyMatrix4(pm); const c = box.getCenter(_sv), cs = d / 2, key = ck + "|" + d + "|" + (parent ? "h" : "") + Math.floor(c.x / cs) + "," + Math.floor(c.z / cs);
    let cell = swapCells.get(key);
    if (!cell) { const idx = SWAP0 + swapList.length; if (idx >= MAXC * ROWS) { collect(bucket, far, pm, KEEP, w); return; } // 印が足りないとき（ふつうはない）は、今の図形のまま
      swapCells.set(key, cell = { idx, d, box: new THREE.Box3(), items: [], group: null, near: false, ready: false, parent }); swapList.push(cell); }
    cell.box.union(box);
    collect(bucket, far, pm, cell.idx, w);
    cell.items.push({ m, make: far.userData.near, w, name: far.userData.model });
    return cell;
  }
  // 塊・まとめた形を作り終えたら、その中の区画を切りかえに使えるようにする
  const readySwaps = () => { for (const c of swapList) c.ready = true; };
  let swapMs = 0;
  // 区画の近くの形を作る。swapJob＝{ c, bk, i }：区画 c の部品を i 番めから作って bk に集める。budget ms を使ったら止め、次のコマで続ける
  // （1区画で 20〜60ms かかり、1コマで作ると歩いているときに目立って止まるため。作り終えるまでは遠くの形のまま）
  let swapJob = null, swapMax = ["", 0];
  function stepSwapJob(budget) {
    const t0 = performance.now();
    // 近くの形を作る関数は、置いた組のほか、小分けの仕事（関数）の並びを返してもよい（長い橋・塀など。1つずつ別のコマで作れるように）。j.q：待っている仕事
    while (swapJob && performance.now() - t0 < budget) {
      const j = swapJob, c = j.c; j.q = j.q || [];
      if (!j.q.length && j.i < c.items.length) { const it = c.items[j.i++]; j.q.push({ f: it.make, it }); }
      if (j.q.length) { const { f, it } = j.q.shift(), t1 = performance.now(); let part = null; try { part = f(); } catch (e) { console.warn("部品を置けない", it.name, e); }
        if (Array.isArray(part)) j.q.unshift(...part.map((g) => ({ f: g, it }))); else if (part) collect(j.bk, part, it.m, undefined, it.w);
        const dt = performance.now() - t1; if (dt > swapMax[1]) swapMax = [it.name, dt]; continue; } // 1つの仕事にかかった時間の最大（確認用）
      c.group = new THREE.Group(); c.group.name = "部品の区画 " + c.idx; mergeInto(j.bk, c.group); E.Style?.adopt(c.group);
      (c.parent || town || E.scene).add(E.freeze(c.group)); c.group.visible = false; swapJob = null;
    }
    swapMs += performance.now() - t0;
  }
  let kae = 0; // 町の形が替わった回数（作り込み・Blender の部品・塊）。とまっている鳶が、足もとの屋根の高さを測り直すのに見る（naru_tobi.js）
  function setNear(c, on) { kae++; c.group.visible = on; c.near = on; setHidden(c, on); }
  // 目の位置 cam に合わせて切りかえる。budget：1コマに近くの形を作るのに使う時間（ms）。Infinity なら、近い区画を全部その場で作る（確認用の ,lite）
  function updateSwaps(cam, budget = 6) {
    if (!cam) return; let want = null, wd = Infinity;
    for (const c of swapList) { if (!c.ready) continue; const dist = c.box.distanceToPoint(cam);
      if (!c.near && dist < c.d) {
        if (c.group) setNear(c, true);
        else if (budget === Infinity) { swapJob = { c, bk: new Map(), i: 0 }; stepSwapJob(Infinity); setNear(c, true); }
        else if (dist < wd && swapJob?.c !== c) { want = c; wd = dist; } }
      else if (c.near && dist > c.d + 20) setNear(c, false); }
    if (!swapJob && want) swapJob = { c: want, bk: new Map(), i: 0 }; // いちばん近い、まだ作っていない区画から
    if (swapJob) stepSwapJob(budget);
  }
  // 町の組み立てとは別に作る物（橋・用水・護岸など）の遠くの形も、印で隠せるようにまとめる（4.7-08）。
  // add(組, 行列)：組（中に差しかえの印のある組を含む）を入れる。finish(名前)：材質ごとに1つの形にまとめて返す（印で隠せる材質。影を落とす）
  let nMerger = 0;
  // parent：近くの形を入れる組（季節で出し入れする仮橋・海苔など。なければ町）
  function staticMerger(w = { aged: 0, baseY: -1000 }, parent = null) {
    const b = new Map(), ck = "s" + nMerger++;
    return { add(g, M = new THREE.Matrix4()) { takeSwaps(g, M, b, w, ck, parent); collect(b, g, M, KEEP, w); },
      finish(name, scene) { flushAtlas(); const g = new THREE.Group(); g.name = name; mergeInto(b, g); g.children.forEach(hideable); E.Style?.adopt(g); readySwaps(); if (scene) scene.add(E.freeze(g)); return g; } };
  }
  // 板塀（建物の置けない間口をふさぐ。高さ1.8m、板＋柱＋笠木）。地面の傾きに合わせて区間ごとに下端を下げる
  // 練塀（kind "neribei"。武家屋敷・寺の塀。切絵図の町の場面 4.6-02）：高さ2.4m、白い漆喰の壁に石の腰、上に瓦の笠
  // 近くは Blender の塀（hei の dodai_itabei・dodai_neribei を 1m ずつ。区切りごとに地面の高いほうに据え、下を地面まで伸ばす）に差しかえる（4.7-08）。塀の線ごとに切りかえる
  let FENCE_MATS = null;
  function fenceNear(c, name) { return () => E.Models.chunks(c.slice(0, -1).map((p, i) => () => E.Models.along(new THREE.Group(), "hei", p, c[i + 1], (a, b) => Math.max(E.elevLocal(...a), E.elevLocal(...b)), { only: [name], ground: (x, z) => E.elevLocal(x, z) })), 2); }
  function buildFence(b, f) {
    if (!FENCE_MATS) { const plank = E.Tex.tex("T005"), L = E.Machiya.parts.lambert;
      FENCE_MATS = { HEI: new THREE.MeshLambertMaterial(plank ? { map: plank, color: 0xd0c4b4 } : { color: E.Machiya.parts.PALETTE.wood }), POST: L(E.Machiya.parts.PALETTE.woodDark), NERI: L(0xe9e3d6), NERI_BASE: L(0x8d877c), NERI_CAP: L(0x4a4f56) }; }
    const { HEI, POST, NERI, NERI_BASE, NERI_CAP } = FENCE_MATS, H = 1.8, NH = 2.4;
    const c = f.geometry.coordinates.map((v) => E.toLocal(...v)), g = new THREE.Group();
    // 冠木門（kind "kabuki"。城下の武家屋敷の門。2026-11-27 小田原宿）：線の両端に柱、上に冠木（横木）と小さな板屋根。線の間は通れる（walk.js）
    if (f.properties.kind === "kabuki") {
      const a = c[0], bb = c.at(-1), L = Math.hypot(bb[0] - a[0], bb[1] - a[1]), rot = -Math.atan2(bb[1] - a[1], bb[0] - a[0]), y0 = Math.min(E.elevLocal(...a), E.elevLocal(...bb)) - 0.05, HT = 2.7;
      const add = (w, h, d, mat, x, y, z, r = rot) => { const m = E.Machiya.parts.box(w, h, d, mat, 0, 0, 0); m.position.set(x, y, z); m.rotation.y = r; g.add(m); };
      for (const p of [a, bb]) add(0.24, HT + 0.05, 0.24, POST, p[0], y0 + HT / 2, p[1]);                                              // 柱
      add(L + 0.9, 0.22, 0.26, POST, (a[0] + bb[0]) / 2, y0 + HT - 0.35, (a[1] + bb[1]) / 2);                                          // 冠木
      add(L + 1.3, 0.08, 1.1, NERI_CAP, (a[0] + bb[0]) / 2, y0 + HT + 0.12, (a[1] + bb[1]) / 2);                                      // 板屋根
      const w = { aged: 0.7, baseY: y0 }; collect(b.fixed, g, new THREE.Matrix4(), KEEP, w);
      return;
    }
    if (f.properties.kind === "neribei") {
      for (let i = 0; i < c.length - 1; i++) {
        const a = c[i], bb = c[i + 1], L = Math.hypot(bb[0] - a[0], bb[1] - a[1]); if (L < 0.05) continue;
        const ya = E.elevLocal(...a), yb = E.elevLocal(...bb), y0 = Math.min(ya, yb) - 0.1, top = Math.max(ya, yb) + NH, rot = -Math.atan2(bb[1] - a[1], bb[0] - a[0]);
        const add = (w, h, d, mat, y) => { const m = E.Machiya.parts.box(w, h, d, mat, 0, 0, 0); m.position.set((a[0] + bb[0]) / 2, y, (a[1] + bb[1]) / 2); m.rotation.y = rot; g.add(m); };
        add(L + 0.02, top - y0, 0.45, NERI, (top + y0) / 2);                      // 壁
        add(L + 0.03, Math.max(ya, yb) + 0.55 - y0, 0.5, NERI_BASE, (Math.max(ya, yb) + 0.55 + y0) / 2); // 石の腰
        add(L + 0.06, 0.16, 0.95, NERI_CAP, top + 0.08); add(L + 0.06, 0.14, 0.4, NERI_CAP, top + 0.23); // 瓦の笠と棟
      }
      const w = { aged: 0.6, baseY: Math.min(...c.map((v) => E.elevLocal(...v))) }, o = new THREE.Group().add(E.Models.swap(g, ["hei"], fenceNear(c, "dodai_neribei"), 80));
      takeSwaps(o, new THREE.Matrix4(), b.fixed, w, b.chunk, null); collect(b.fixed, o, new THREE.Matrix4(), KEEP, w);
      return;
    }
    for (let i = 0; i < c.length - 1; i++) {
      const a = c[i], bb = c[i + 1], L = Math.hypot(bb[0] - a[0], bb[1] - a[1]); if (L < 0.05) continue;
      const ya = E.elevLocal(...a), yb = E.elevLocal(...bb), y0 = Math.min(ya, yb) - 0.05, top = Math.max(ya, yb) + H, rot = -Math.atan2(bb[1] - a[1], bb[0] - a[0]);
      const add = (w, h, d, mat, x, y, z) => { const m = E.Machiya.parts.box(w, h, d, mat, 0, 0, 0); m.position.set(x, y, z); m.rotation.y = rot; g.add(m); };
      add(L, top - y0, 0.05, HEI, (a[0] + bb[0]) / 2, (top + y0) / 2, (a[1] + bb[1]) / 2);      // 板
      add(L + 0.02, 0.06, 0.12, POST, (a[0] + bb[0]) / 2, top + 0.03, (a[1] + bb[1]) / 2);       // 笠木
      add(0.1, top - y0 + 0.05, 0.1, POST, a[0], (top + y0) / 2, a[1]);                         // 柱
    }
    const e = c.at(-1), ye = E.elevLocal(...e); { const m = E.Machiya.parts.box(0.1, H + 0.1, 0.1, POST, 0, 0, 0); m.position.set(e[0], ye + (H + 0.1) / 2 - 0.05, e[1]); g.add(m); }
    // 板塀の近くの形：1m の区切り（始めの端に柱）を並べる。線の終わりの柱は、最後の区切りを終わりの点から逆向きに重ねて置いて出す
    const near = () => { const N = fenceNear(c, "dodai_itabei")(), a = c.at(-1), bb = c.at(-2), L = Math.hypot(a[0] - bb[0], a[1] - bb[1]);
      if (L > 0.05) { const [, l] = E.Models.split(L, 1); N.push(() => E.Models.place("hei", { only: ["dodai_itabei"], x: a[0], z: a[1], y: Math.max(E.elevLocal(...a), E.elevLocal(a[0] + ((bb[0] - a[0]) * l) / L, a[1] + ((bb[1] - a[1]) * l) / L)), ry: Math.atan2(-(bb[1] - a[1]), bb[0] - a[0]), sx: l, ground: (x, z) => E.elevLocal(x, z) })); }
      return N; };
    const w = { aged: 0.7, baseY: Math.min(...c.map((v) => E.elevLocal(...v))) }, o = new THREE.Group().add(E.Models.swap(g, ["hei"], near, 80));
    takeSwaps(o, new THREE.Matrix4(), b.fixed, w, b.chunk, null); collect(b.fixed, o, new THREE.Matrix4(), KEEP, w);
  }

  // 町の組み立ての準備：建物・施設・塀を、塊（CHUNK m 四方）と区画（CELL m 四方）に振り分けるだけで、形はまだ作らない（4.6-03）。
  // 形は E.Town.prime（見始める所のまわり）と E.Town.update（毎コマ、近い塊から少しずつ）で作る。
  // 確認用の ,lite のとき（画面のないブラウザで撮る・歩かせる。update を呼ばない）は、ここで全部の塊と、通り沿いの区画の作り込み版を作る（前と同じ見え方）
  E.buildTown = function (scene) {
    let near = 0, far = 0, nf = 0;
    // 石の基礎（石垣の質感。素材画像がなければ石の色だけ）
    const stone = E.Tex.tex("T009");
    FOOTING = new THREE.MeshLambertMaterial(stone ? { map: stone, color: 0xe8e4dc } : { color: E.Machiya.parts.PALETTE.stone });
    town = new THREE.Group(); town.name = "町"; scene.add(town);
    hina = new THREE.Group(); town.add(hina); E.Town.hina = hina; // 雛市の出店（季節もの。season.js で出し入れ）
    E.freeze(town); // 動かない（geo.js）。あとから入れる塊・区画も、入れるときに止める
    hina.visible = false;
    const chunkAt = (x, z) => { const key = Math.floor(x / CHUNK) + "," + Math.floor(z / CHUNK);
      let ch = chunks.get(key); if (!ch) { chunks.set(key, ch = { key, min: [Infinity, Infinity], max: [-Infinity, -Infinity], tasks: [], group: null }); pending.add(ch); } return ch; };
    // 家の3段（5.1-07。2026-12-02）：通り沿いの家は、通り沿いの区画（CELL_MAIN）では前の作り込み版（lod "mid"。今の図形）にし、
    // 別に Blender の家の区画（"k"。CELL m 四方。LOAD m 内）を持つ。Blender の家の区画を作ると、その家の前の作り込み版を区画の印で隠す。
    // 前（5.1-05）は通り沿いの家を 200m 先まで Blender の部材で作っていて、三角形が 1.5〜2.5倍・毎秒の枚数が京橋の通りで半分になった。
    // 100m より先では格子・瓦の筋はほとんど見分けられない。裏の区画（CELL・LOAD 70m）は前から近くだけなので、Blender の家のまま
    KIT = !!E.IeKit?.ready();
    for (const f of D.buildings.features) {
      const P = placeMatrixOf(f);
      if (P.F < 1 || P.D < 1) continue;
      // 通りに面した建物（裏長屋は通りから見えにくいので除く）は、作り込み版を遠くから（LOAD_MAIN m）作る
      const main = distToMain(...P.center) < NEAR && f.properties.kind !== "nagaya";
      if (main) near++; else far++;
      const cs = main ? CELL_MAIN : CELL, key = (main ? "m" : "b") + Math.floor(P.center[0] / cs) + "," + Math.floor(P.center[1] / cs);
      let c = cells.get(key); if (!c) cells.set(key, c = { idx: cells.size, main, min: [Infinity, Infinity], max: [-Infinity, -Infinity], items: [], high: null });
      const it = { f, P, k: -1 }; c.items.push(it); grow(c, ...P.center, 8);
      if (main && KIT) { const kk = "k" + Math.floor(P.center[0] / CELL_KIT) + "," + Math.floor(P.center[1] / CELL_KIT); // CELL_KIT は CELL_MAIN を割り切るので、Blender の家の区画は1つの通り沿いの区画に収まる
        let kc = cells.get(kk); if (!kc) cells.set(kk, kc = { idx: cells.size, main: false, kit: true, parent: c, min: [Infinity, Infinity], max: [-Infinity, -Infinity], items: [], high: null });
        kc.items.push({ f, P, k: -1 }); grow(kc, ...P.center, 8); it.k = kc.idx; }
      const ch = chunkAt(...P.center); grow(ch, ...P.center, 12);
      ch.tasks.push((b) => collect(b.low, buildingGroup(f, P, "low"), P.m, c.idx, wOf(f, P)));
    }
    if (cells.size > MAXC) console.warn("区画が多すぎる", cells.size);
    const addFacility = (kind, p, c, bearing) => { const [x, z] = E.toLocal(...c), ch = chunkAt(x, z); grow(ch, x, z, 12); ch.tasks.push((b) => placeFacility(b, kind, p, c, bearing)); nf++; };
    for (const f of D.facilities.features) addFacility(f.properties.kind, f.properties, f.geometry.coordinates, f.properties.bearing);
    for (const f of D.marks.features) addFacility("shrine", {}, f.geometry.coordinates, 0);
    for (const f of D.fences?.features || []) { const c = f.geometry.coordinates.map((v) => E.toLocal(...v)), ch = chunkAt(...c[0]); c.forEach((p) => grow(ch, ...p, 3)); ch.tasks.push((b) => buildFence(b, f)); }
    if (LITE) { for (const ch of [...pending]) buildChunkNow(ch); for (const c of cells.values()) if (c.main) buildCellNow(c); }
    return { town, near, far, facilities: nf, chunks: chunks.size, cells: cells.size };
  };

  // ---------- 塊と区画の形づくり ----------
  const buckets = (chunk = "") => ({ fixed: new Map(), low: new Map(), hina: new Map(), chunk }); // chunk：塊の名前（Blender の部品の切りかえの区画を、塊の中で分けるため）
  // 塊の形をまとめて、町に入れる（作り込み版の施設・塀と、簡略版の建物。雛市の出店は hina の組へ）
  function finishChunk(ch, b) {
    flushAtlas();
    const g = new THREE.Group(); g.name = "塊 " + ch.key;
    mergeInto(b.fixed, g); g.children.forEach(hideable); // 施設・塀も印で隠せる材質に（Blender の部品の遠くの形を隠すため）
    const low = new THREE.Group(); mergeInto(b.low, low);
    low.children.forEach(hideable);
    g.add(low);
    const hg = new THREE.Group(); mergeInto(b.hina, hg); hg.children.forEach(hideable); // 雛市の出店も Blender の部品に差しかえる（4.7-08）
    E.Style?.adopt(g); E.Style?.adopt(hg); // 今の見た目（浮世絵など）の材質にそろえる
    town.add(E.freeze(g)); hina.add(E.freeze(hg)); ch.group = g; ch.tasks = null; pending.delete(ch); kae++; readySwaps();
  }
  let chunkMs = 0; // 塊を作るのに使った時間の合計（ms。重さを測る道具が読む）
  function buildChunkNow(ch) { const t0 = performance.now(), b = buckets(ch.key); for (const t of ch.tasks) t(b); finishChunk(ch, b); chunkMs += performance.now() - t0; }
  // 通り沿いの区画の作り込み版は、Blender の家の区画の印をつけて、印で隠せる材質にする（KIT のとき）
  function finishCell(c, bk) { flushAtlas(); c.high = new THREE.Group(); mergeInto(bk, c.high); if (c.main && KIT) c.high.children.forEach(hideable); E.Style?.adopt(c.high); town.add(E.freeze(c.high)); kae++; setHidden(c, true); }
  // 区画の家1軒を作り込み版にして集める（通り沿いの区画は前の作り込み版 "mid" に Blender の家の区画の印、ほかは "high"＝Blender の部材の家）
  const buildItem = (bk, c, it) => collect(bk, buildingGroup(it.f, it.P, c.main && KIT ? "mid" : "high"), it.P.m, c.main && KIT ? it.k : undefined, wOf(it.f, it.P));
  function buildCellNow(c) { const bk = new Map(); for (const it of c.items) buildItem(bk, c, it); finishCell(c, bk); }
  function unloadCell(c) {
    town.remove(c.high); c.high.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); c.high = null; kae++; setHidden(c, false);
  }
  // 時間を区切って少しずつ作る（job：{ ch, b, i } 塊／{ c, bk, i } 区画）。時間に加えて数でも区切る（時計が進まない環境でも止まらないように）
  let job = null;
  function step() {
    const t0 = performance.now();
    if (job.ch) { const { ch } = job; try {
      for (let n = 0; job.i < ch.tasks.length && n < 400 && performance.now() - t0 < BUDGET_CHUNK; n++) ch.tasks[job.i++](job.b);
      if (job.i >= ch.tasks.length) { finishChunk(ch, job.b); job = null; }
      } finally { chunkMs += performance.now() - t0; } return;
    }
    const { c } = job;
    for (let n = 0; job.i < c.items.length && n < 40 && performance.now() - t0 < BUDGET; n++) buildItem(job.bk, c, c.items[job.i++]);
    if (job.i >= c.items.length) { finishCell(c, job.bk); job = null; }
  }
  const loadR = (c) => (c.main ? LOAD_MAIN : c.kit ? LOAD_KIT : LOAD), unloadR = (c) => (c.main ? UNLOAD_MAIN : c.kit ? UNLOAD_KIT : UNLOAD);

  E.Town = {
    // 見始める所 (x, z) のまわりを、すぐに作る（最初の画面で町が欠けないように。main.js が最初の視点を決めたあとに1回呼ぶ）
    prime(x, z) {
      if (E.Models && !NOGLB) this.warmMs = E.Models.warm(); // Blender の部品を先に読み取っておく（4.7-08）
      if (LITE) { updateSwaps(E.camera?.position, Infinity); // 確認用：撮る視点から近い区画の Blender の部品を、ここで全部作る
        for (const c of cells.values()) if (c.kit && !c.high && c.parent.high && distToCell(c, x, z) < LOAD_KIT) buildCellNow(c); // 撮る視点から近い Blender の家の区画も
        return; }
      if (!town) return;
      for (const ch of [...pending]) if (distToCell(ch, x, z) < PRIME) buildChunkNow(ch);
      for (const c of cells.values()) if (!c.high && (!c.parent || c.parent.high) && distToCell(c, x, z) < Math.min(loadR(c), PRIME_CELL)) buildCellNow(c);
    },
    // 見ている場所 (x, z) に合わせて、塊を作る・区画を切り替える。毎コマ呼ぶ。
    // 近い塊（PRIME m 内）→ 近い区画の作り込み版 → 残りの塊（近い順）の順に、1つずつ少しずつ作る
    update(x, z) {
      if (!town || this.hold) return; // hold：Godot へ書き出している間（exportNear）は作る・戻すをしない
      { const t0 = performance.now(); updateSwaps(E.camera?.position); this.swapTick = (this.swapTick || 0) + performance.now() - t0; } // Blender の部品の近くと遠く（目から区画までの距離で。区画は数百なので毎コマ全部を見る）。swapTick：かかった時間の合計（確認用）
      if (job) { if (job.c && distToCell(job.c, x, z) > unloadR(job.c)) job = null; else return step(); }
      let next = null, nd = Infinity;
      for (const c of cells.values()) {
        const d = distToCell(c, x, z);
        if (c.high && d > unloadR(c)) unloadCell(c);
        else if (!c.high && d < loadR(c) && d < nd && (!c.parent || c.parent.high)) { next = c; nd = d; } // Blender の家の区画は、通り沿いの区画（前の作り込み版）ができてから
      }
      let nch = null, cd = Infinity;
      for (const ch of pending) { const d = distToCell(ch, x, z); if (d < cd) { cd = d; nch = ch; } }
      if (nch && (cd < PRIME || !next)) job = { ch: nch, b: buckets(nch.key), i: 0 };
      else if (next) job = { c: next, bk: new Map(), i: 0 };
      if (job) step();
    },
    // Godot へ書き出す（tools/godot/export_page.js。6.6-02）：町じゅうの作り込み（区画の作り込み版・Blender の家・Blender の部品の近くの形）を組み立てて返す。
    // 同じ形と材質の組が MIN 回以上使われていて、隠す印のない物は「並べる物」（形1つと、持ち主の区画ごとの置き方）、それ以外は持ち主の区画ごとに材質ごとに1つの形にまとめる。
    // 返すもの：owners（区画の一覧：id・種類 m 通り沿い／k Blender の家／b 裏／s 部品、近づく・離れる距離、範囲）、groups（区画ごとの組。名前「近<id>」）、inst（並べる物）。
    // 書き出したあとの画面は元に戻さない（書き出し専用）
    exportNear(MIN = 8) {
      this.hold = true; const t0 = performance.now();
      for (const ch of [...pending]) buildChunkNow(ch);
      for (const c of cells.values()) if (c.high) c.high.visible = false; // 画面の作り込み版（見ている所のまわり）は書き出さない（下で全部を作り直す）
      for (const c of swapList) if (c.group) c.group.visible = false;
      REC = { keys: new Map(), owner: -1 }; const owners = [];
      try {
        for (const c of cells.values()) { REC.owner = c.idx; for (const it of c.items) buildItem(null, c, it);
          owners.push({ id: c.idx, k: c.main ? "m" : c.kit ? "k" : "b", a: [c.min[0], c.min[1], c.max[0], c.max[1]], load: loadR(c), unload: unloadR(c), parent: c.parent ? c.parent.idx : -1 }); }
        // 近くの形を入れる組（parent）が隠れている区画（季節の仮橋など）は書き出さない（2026-12-05。春の酒匂川に冬の仮橋が出ていた）
        const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
        for (const c of swapList) { if (c.parent && !shown(c.parent)) continue; REC.owner = c.idx; const q = c.items.map((it) => ({ f: it.make, it }));
          while (q.length) { const { f, it } = q.shift(); let part = null; try { part = f(); } catch (e) { console.warn("部品を置けない", it.name, e); }
            if (Array.isArray(part)) q.unshift(...part.map((g) => ({ f: g, it }))); else if (part) collect(null, part, it.m, undefined, it.w); }
          const b = c.box; let sz = null; for (let q = c.parent; q && !sz; q = q.parent) sz = q.userData?.seasons || null; // 季節で出す組（仮橋など。6.6-06）の区画は、出す季節を書く
          owners.push({ id: c.idx, k: "s", b: [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], load: c.d, unload: c.d + 20, ...(sz ? { seasons: sz } : {}) }); }
      } catch (e) { REC = null; throw e; }
      const keys = [...REC.keys.values()]; REC = null;
      // 分ける：並べる物と、区画ごとにまとめる物
      const merged = new Map(), inst = [], ident = new THREE.Matrix4(); let nInst = 0, nMerged = 0; KEEP_LEAF = true;
      for (const e of keys) {
        const n = e.o.length; if (n >= MIN && e.h.every((h) => h === KEEP)) { inst.push(e); nInst += n; continue; }
        for (let i = 0; i < n; i++) { let bk = merged.get(e.o[i]); if (!bk) merged.set(e.o[i], (bk = new Map()));
          const me = new THREE.Mesh(e.geo, e.mat); me.matrixAutoUpdate = false; me.matrix.fromArray(e.m, i * 16); collect(bk, me, ident, e.h[i], { aged: e.w[i * 2], baseY: e.w[i * 2 + 1] }); nMerged++; }
      }
      KEEP_LEAF = false; flushAtlas();
      const groups = []; for (const [id, bk] of merged) { const g = new THREE.Group(); g.name = "近" + id; mergeInto(bk, g); groups.push(g); }
      // 並べる物：持ち主の区画の順に並べ、区画ごとの範囲 [区画, 始め, 数] をつける
      for (const e of inst) { const ord = [...e.o.keys()].sort((a, b) => e.o[a] - e.o[b]); const m = new Float32Array(ord.length * 16), w = new Float32Array(ord.length * 2), ranges = [];
        ord.forEach((i, k) => { m.set(e.m.slice(i * 16, i * 16 + 16), k * 16); w[k * 2] = e.w[i * 2]; w[k * 2 + 1] = e.w[i * 2 + 1]; const ow = e.o[i], last = ranges[ranges.length - 1]; if (last && last[0] === ow) last[2]++; else ranges.push([ow, k, 1]); });
        e.m = m; e.w = w; e.ranges = ranges; delete e.o; delete e.h; }
      return { owners, groups, inst, stats: { owners: owners.length, keys: keys.length, instKeys: inst.length, instances: nInst, mergedPieces: nMerged, groups: groups.length, ms: Math.round(performance.now() - t0) } };
    },
    placeOf: placeMatrixOf, // 建物の置き方（people.js で店の中の人を置くのに使う）
    // Blender の部品（確認用）：区画の数・近くの区画・作った区画・部品の数・近くの部品の数・作るのに使った ms・部品の名前ごとの数（近く／全部）
    get models() { const by = {}; let items = 0, near = 0; for (const c of swapList) for (const it of c.items) { const v = (by[it.name] = by[it.name] || [0, 0]); v[1]++; items++; if (c.near) { v[0]++; near++; } }
      return { maxItem: [swapMax[0], Math.round(swapMax[1])], cells: swapList.length, nearCells: swapList.filter((c) => c.near).length, made: swapList.filter((c) => c.group).length, items, near, ms: Math.round(swapMs), off: NOGLB, by }; },
    // 部品の場所の一覧（確認用。名前・x・y・z。近くの形を出しているか）
    get modelsAt() { const out = []; for (const c of swapList) for (const it of c.items) { const p = new THREE.Vector3().setFromMatrixPosition(it.m); out.push([it.name, +p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1), c.near ? 1 : 0]); } return out; },
    staticMerger, // 町の外の物（橋・用水など）の遠くの形をまとめる（bridges.js など）
    get loaded() { let n = 0; for (const c of cells.values()) if (c.high) n++; return n; },
    get kae() { return kae; },
    get progress() { return { done: chunks.size - pending.size, all: chunks.size, ms: Math.round(chunkMs), atlasMs: Math.round(atlasMs), pages: atlasPages.length }; }, // 塊の読み込みの進み具合（main.js の数字の欄）
  };
})();
