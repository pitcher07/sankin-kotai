// 一人称で歩く（足軽の目線）。建物・堀にはぶつかり、橋の上は反りに沿って歩く。
// 鳶になって飛ぶ・馬になって走る（7.9-04）も、ここから naru.js を呼ぶ（kind が "tobi"・"uma"。見回す・キー・指の受けとりと、通れない所の判定は同じもの）
// 操作：クリックで視点をつかむ（マウスで見回す）／W・A・S・D か矢印で歩く／Shiftで走る／Escで視点を離す。スマホ・タブレットの指の操作は touch.js（setStick・look）
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const B = E.bounds, W = B.maxX - B.minX, H = B.maxZ - B.minZ;

  const EYE = 1.45;       // 目の高さ(m)。江戸後期の成人男性の身長 約155〜158cm から
  const SPEED = 1.4;      // ふつうの歩き(m/秒)＝時速約5km
  const RUN = 5.0;        // 走る（時速約18km。飛脚や早駆けの速さ）
  const RADIUS = 0.27;    // 体の半径（壁に近づける距離）。細い路地を通れるよう小さめ
  const STEP = 0.65;      // 1歩の長さ（頭の上下の周期）
  const RES = D.scene?.walkRes || 2; // 当たり判定の細かさ（1mあたりの画素数）。広い場面は粗く

  // ---------- 通れない所の地図（堀・川・建物・施設）----------
  let mask = null, mw = 0, mh = 0;
  const HINA = []; // 雛市の出店 [中心x, 中心z, 回転]
  // スマホ・タブレットでは、横に長い帯（400 万画素ほど）に分けて描いて、升目に写す（7.5-01。広い場面は 2000 万画素を越え、iPhone は 1 枚 1678 万画素までの板しか作れない）。
  // 描き方の違い（計算機で塗るか、絵を描く部品で塗るか）で、縁にごくわずかにかかった点の数え方が変わり、路地が狭くなる。帯のときは、かかりが LEAST より小さい点は数えない（PC の地図とほぼ同じになる値）
  const BAND = !!window.EDO_DEV?.light, LEAST = 24;
  function buildMask() {
    mw = Math.ceil(W * RES); mh = Math.ceil(H * RES); mask = new Uint8Array(mw * mh);
    const cv = document.createElement("canvas"), band = BAND ? Math.max(64, Math.min(mh, Math.floor(4e6 / mw))) : mh; cv.width = mw; cv.height = band;
    const ctx = cv.getContext("2d", BAND ? { willReadFrequently: true } : undefined);
    for (let y0 = 0; y0 < mh; y0 += band) { const h = Math.min(band, mh - y0);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "source-over"; ctx.clearRect(0, 0, mw, band); ctx.setTransform(1, 0, 0, 1, 0, -y0);
      paintMask(ctx, y0 === 0);
      const data = ctx.getImageData(0, 0, mw, h).data; for (let i = 0, o = y0 * mw; i < mw * h; i++) mask[o + i] = data[i * 4] > 128 && (!BAND || data[i * 4 + 3] > LEAST) ? 1 : 0; }
    cv.width = cv.height = 0;
  }
  function paintMask(ctx, first) {
    const px = (x, z) => [(x - B.minX) * RES, (z - B.minZ) * RES];
    const poly = (coords) => { ctx.beginPath(); for (const ring of coords) ring.forEach((c, i) => { const [x, y] = px(...E.toLocal(...c)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.fill("evenodd"); };
    const eachPoly = (fc, fn) => { for (const f of fc.features) { const g = f.geometry; (g.type === "Polygon" ? [g.coordinates] : g.coordinates).forEach((c) => fn(c, f)); } };
    // 置いた向きの長方形（中心 cx,cz・置く向き rot・通りを横切る向き x0〜x1・通りに沿う向き z0〜z1）
    const rect = (cx, cz, rot, x0, x1, z0, z1) => {
      const c = Math.cos(rot), s = Math.sin(rot), P = (x, z) => px(cx + x * c + z * s, cz - x * s + z * c);
      ctx.beginPath(); [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].forEach(([x, z], i) => { const [u, v] = P(x, z); i ? ctx.lineTo(u, v) : ctx.moveTo(u, v); }); ctx.fill();
    };
    ctx.fillStyle = "#fff";
    eachPoly(D.water_full, poly);
    // 橋板の上は通れる
    ctx.fillStyle = "#000";
    for (const d of E.bridgeDecks) {
      const nx = -d.uz * d.w / 2, nz = d.ux * d.w / 2, ex = d.ux * d.L, ez = d.uz * d.L, a = d.A;
      ctx.beginPath(); [[a[0] + nx, a[1] + nz], [a[0] + ex + nx, a[1] + ez + nz], [a[0] + ex - nx, a[1] + ez - nz], [a[0] - nx, a[1] - nz]]
        .forEach(([x, z], i) => { const [u, v] = px(x, z); i ? ctx.lineTo(u, v) : ctx.moveTo(u, v); }); ctx.fill();
    }
    // 渡し場の桟橋（板の上）は通れる（watashi.js。両わきの 0.1m は板の縁なのであけない）
    for (const P of E.Watashi?.piers || []) rect(P.cx, P.cz, P.rot, -P.w / 2 + 0.1, P.w / 2 - 0.1, -P.L, 2.5);
    ctx.fillStyle = "#fff";
    eachPoly(D.buildings, poly);
    // 城下の武家屋敷の主屋の玄関（正面から 3.3m 張り出す式台。machiya.js の buke。5.1-05-03）
    for (const f of D.buildings.features) { const p = f.properties; if (!p.buke || !p.genkan_ll || !p.front_edge) continue;
      const o = E.toLocal(...p.front_edge[0]), e = E.toLocal(...p.front_edge[1]), L = Math.hypot(e[0] - o[0], e[1] - o[1]) || 1, u = [(e[0] - o[0]) / L, (e[1] - o[1]) / L];
      const r = f.geometry.coordinates[0].map((c) => E.toLocal(...c)), cx = r.reduce((v, c) => v + c[0], 0) / r.length - o[0], cz = r.reduce((v, c) => v + c[1], 0) / r.length - o[1];
      let n = [-u[1], u[0]]; if (n[0] * cx + n[1] * cz < 0) n = [-n[0], -n[1]]; // n：家の奥の向き
      const gk = E.toLocal(...p.genkan_ll), gx = (gk[0] - o[0]) * u[0] + (gk[1] - o[1]) * u[1], Q = (x, z) => px(o[0] + u[0] * x + n[0] * z, o[1] + u[1] * x + n[1] * z), g0 = gx - 1.65, g1 = gx + 1.65;
      ctx.beginPath(); [[g0, 0.1], [g1, 0.1], [g1, -3.3], [g0, -3.3]].forEach(([x, z], i) => { const [U, V] = Q(x, z); i ? ctx.lineTo(U, V) : ctx.moveTo(U, V); }); ctx.fill(); }
    // 施設（facilities.js の部品の大きさに合わせる。bearing は通りの方位で、置くときは -bearing 回す）
    for (const f of D.facilities.features) {
      const p = f.properties, [cx, cz] = E.toLocal(...f.geometry.coordinates), rot = -(p.bearing || 0) * Math.PI / 180;
      if (p.kind === "kido") { const sp = (p.span_m || 9) / 2, op = 1.8; rect(cx, cz, rot, -sp - 0.15, -op + 0.15, -0.15, 0.15); rect(cx, cz, rot, op - 0.15, sp + 0.15, -0.15, 0.15); }
      else if (p.kind === "jishinban") { rect(cx, cz, rot, -2.15, 1.8, -1.35, 1.35); rect(cx, cz, rot, 0.3, 1.5, -2.1, -1.35); } // 小屋・三つ道具の台・腰掛け
      else if (p.kind === "kosatsu") rect(cx, cz, rot, -3.2, 3.2, -1.3, 1.3);
      else if (p.kind === "ido") rect(cx, cz, rot, -0.55, 0.55, -0.55, 0.55);
      else if (p.kind === "rojikido") { const w = (p.span_m || 1.8) / 2 + 0.1; rect(cx, cz, rot, -w - 0.1, -w + 0.1, -0.1, 0.1); rect(cx, cz, rot, w - 0.1, w + 0.1, -0.1, 0.1); } // 柱だけ
      else if (E.Facilities.blockOf[p.kind]) for (const r of E.Facilities.blockOf[p.kind](p)) rect(cx, cz, rot, ...r); // 宿場の部品（shuku.js）：本陣の塀・建物、見附の石垣
      else if (p.kind === "hinaichi") { if (first) HINA.push([cx, cz, rot]); } // 季節もの：当たり判定は下の blocked で、出ているときだけ
    }
    for (const f of D.marks.features) { const [cx, cz] = E.toLocal(...f.geometry.coordinates); rect(cx, cz, 0, -0.9, 0.9, -0.9, 0.9); }
    // 城の堀（多角形）・土塁と用水（線の帯）。用水の渡り板の上は通れる（castle.js・yosui.js）
    for (const P of E.Castle?.walkPolys || []) { ctx.beginPath(); P.forEach(([x, z], i) => { const [u, v] = px(x, z); i ? ctx.lineTo(u, v) : ctx.moveTo(u, v); }); ctx.fill(); }
    for (const st of [...(E.Castle?.walkStrips || []), ...(E.Yosui?.walkStrips || []), ...(E.Sawa?.walkStrips || [])]) { ctx.strokeStyle = "#fff"; ctx.lineWidth = st.w * RES; ctx.lineCap = "butt"; ctx.lineJoin = "round"; ctx.beginPath(); st.P.forEach(([x, z], i) => { const [u, v] = px(x, z); i ? ctx.lineTo(u, v) : ctx.moveTo(u, v); }); ctx.stroke(); }
    ctx.fillStyle = "#000"; for (const r of [...(E.Castle?.bridges || []), ...(E.Sawa?.bridges || [])]) rect(...r); /* 城の堀・池の橋と、沢・小川の小橋（sawa.js） */ for (const p of E.Yosui?.planks || []) rect(p.x, p.z, Math.atan2(p.ux, p.uz), -p.w / 2, p.w / 2, -p.len / 2, p.len / 2); ctx.fillStyle = "#fff";
    // 道中の物（kaido.js）：農家は長方形 [中心x, 中心z, 向き, 幅, 奥行]、木の幹・一里塚は円 [x, z, 半径]
    for (const [cx, cz, rot, w, d] of E.Kaido?.blockRects || []) rect(cx, cz, rot, -w / 2, w / 2, -d / 2, d / 2);
    for (const [cx, cz, r] of E.Kaido?.blockCircles || []) { const [u, v] = px(cx, cz); ctx.beginPath(); ctx.arc(u, v, Math.max(0.5, r * RES), 0, Math.PI * 2); ctx.fill(); }
    // 板塀
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 0.16 * RES; ctx.lineCap = "round"; // 板塀の厚み（実際は数cm。広すぎると塀ぎわを歩けない）
    for (const f of D.fences?.features || []) { if (f.properties.kind === "kabuki") { for (const v of [f.geometry.coordinates[0], f.geometry.coordinates.at(-1)]) { const [x, y] = px(...E.toLocal(...v)); ctx.fillStyle = "#fff"; ctx.fillRect(x - 0.15 * RES, y - 0.15 * RES, 0.3 * RES, 0.3 * RES); } continue; } /* 冠木門：柱だけ当たる。間は通れる（2026-11-27） */ ctx.lineWidth = (f.properties.kind === "neribei" ? 0.55 : 0.16) * RES; ctx.beginPath(); f.geometry.coordinates.forEach((v, i) => { const [x, y] = px(...E.toLocal(...v)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); } // 練塀（武家屋敷・寺）は厚さ約0.5m
  }
  const blockedAt = (x, z) => {
    const i = Math.floor((x - B.minX) * RES), j = Math.floor((z - B.minZ) * RES);
    if (i < 0 || j < 0 || i >= mw || j >= mh) return true;
    return mask[j * mw + i] === 1 && !(E.Kachi && E.Kachi.onDeck(x, z)); // 季節の仮橋（徒歩渡し。kachi.js）の上は通れる
  };
  // 体の周り8方向と中心のどこかが通れない所にかかっていたら、そこには立てない
  // 借りた町並み（scene.borrow。隣の宿の見附の先）には入れない：見附の 1.5m 手前で行き止まり。見附に近づくと隣の宿へ進む案内が出る（travel.js）
  let STOPS = null; const stops = () => STOPS || (STOPS = (D.scene?.borrow || []).map((b) => ({ g: E.toLocal(...b.gate_ll), u: b.dir, r: b.length_m + 200 })));
  // 橋の欄干（4.4-10。2026-12-01）：橋板の両わきの縁（幅の半分 −0.15m 〜 ＋0.1m）の帯は通れない。橋板には両端からだけ乗れる。
  // 前は橋板の四角の中ならどこでも橋板の高さに乗るので、岸の上で橋板が地面より高い所（藤沢宿の大鋸橋で約3m）へ、橋のわきから一気に上がれた。
  // 通れない所の地図（1m に 1〜2画素）には細い欄干が描けないので、位置から計算する。どの橋も両わきに欄干がある（bridges.js・shuku.js の kobashi・太鼓橋・石橋）
  const railHit = (x, z) => { for (const d of E.bridgeDecks) { const dx = x - d.A[0], dz = z - d.A[1], t = (dx * d.ux + dz * d.uz) / d.L; if (t < 0 || t > 1) continue;
    const s = Math.abs(-dx * d.uz + dz * d.ux); if (s > d.w / 2 - 0.15 && s < d.w / 2 + 0.1) return true; } return false; };
  let rad = RADIUS, nohito = false; // 当たりの半径（馬は太い）・人に当たらずに動く
  const blocked = (x, z) => {
    if (blockedAt(x, z)) return true;
    for (const s of stops()) { const dx = x - s.g[0], dz = z - s.g[1]; if (dx * s.u[0] + dz * s.u[1] > -1.5 && Math.hypot(dx, dz) < s.r) return true; }
    if (active && !TEST.noPeople && !nohito && E.People && E.People.hit(x, z, rad)) return true; // 通りの人にもぶつかる（確かめの歩き walktest.js では、人は数えない）
    if (E.Season?.current === "hina") for (const [cx, cz, rot] of HINA) { // 雛市の出店（3m×2m）
      const dx = x - cx, dz = z - cz, c = Math.cos(rot), s = Math.sin(rot), lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < 1.5 + rad && Math.abs(lz) < 1.0 + rad) return true;
    }
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; if (blockedAt(x + Math.cos(a) * rad, z + Math.sin(a) * rad)) return true; }
    for (let k = 0; k <= 8; k++) { const a = (k * Math.PI) / 4, r = k === 8 ? 0 : rad; if (railHit(x + Math.cos(a) * r, z + Math.sin(a) * r)) return true; } // 橋の欄干
    return false;
  };

  // 画面に描いている地面（約2.5m の三角形。ground.js の E.groundMeshY）の上の高さ。標高の升目（E.elevLocal）は坂の曲がり目で最大 30cm ほど食い違い、
  // 人の足が地面に埋まったり浮いたりしていた（2026-12-21。神奈川宿の台町の坂）。水の上と、石垣の陰で川底へ落ちこむ所（描いた地面が 0.15〜0.4m 以上低い）は標高の升目へ移す
  const footY = E.footY = (x, z) => { const g = E.elevLocal(x, z); const B = E.bounds;
    if (!E.groundMeshY || x < B.minX || x > B.maxX || z < B.minZ || z > B.maxZ || E.isWaterAt?.(x, z)) return g; // 地図の外には三角形がない
    const m = E.groundMeshY(x, z), k = Math.max(0, Math.min(1, (g - m - 0.15) / 0.25)); const h = m + (g - m) * k, p = E.pavedY ? E.pavedY(x, z) : null; return p === null ? h : Math.max(h, p); }; // 石畳の上は敷石の上（ishidatami.js）

  // 足もとの高さ：橋の上なら橋板、石段の上なら踏み面、それ以外は地面
  function groundY(x, z) {
    let y = null;
    for (const d of E.bridgeDecks) { // 橋板
      const dx = x - d.A[0], dz = z - d.A[1], t = (dx * d.ux + dz * d.uz) / d.L, s = -dx * d.uz + dz * d.ux;
      if (t >= 0 && t <= 1 && Math.abs(s) <= d.w / 2) { const h = d.yAt(t) + d.T; if (y === null || h > y) y = h; }
    }
    if (y !== null) return y;
    const ky = E.Kachi ? E.Kachi.deckY(x, z) : null; if (ky !== null) return ky; // 季節の仮橋（kachi.js）
    const wy = E.Watashi ? E.Watashi.deckY(x, z) : null; if (wy !== null) return E.isWaterAt?.(x, z) ? wy : Math.max(wy, footY(x, z)); // 渡し場の桟橋（watashi.js）。陸の上で板が岸の土に埋もれる所（岸の端から 2〜3m）は地面（水の上は板。川崎宿の八幡塚がわの桟橋の先は、水なのに地面の高さが板より高い）。前は板の高さだけで、陸から乗るとき足もとが一気に 0.7m 下がった（神奈川宿の舟着き場。2026-12-04）
    for (const d of E.stairDecks || []) { // 高台の境内の石段（shuku.js）。石を置いていない所（yAt が null）は地面。踏み面が地面に埋もれる所は地面
      const dx = x - d.A[0], dz = z - d.A[1], t = (dx * d.ux + dz * d.uz) / d.L, s = -dx * d.uz + dz * d.ux;
      if (t >= 0 && t <= 1 && Math.abs(s) <= d.w / 2) { const h = d.yAt(t); if (h !== null && (y === null || h > y)) y = h; }
    }
    const g = footY(x, z);
    return y === null ? g : Math.max(y, g);
  }

  const onBridge = (x, z) => E.Watashi?.onPier(x, z) || E.bridgeDecks.some((d) => { const dx = x - d.A[0], dz = z - d.A[1], t = (dx * d.ux + dz * d.uz) / d.L, s = -dx * d.uz + dz * d.ux; return t >= 0 && t <= 1 && Math.abs(s) <= d.w / 2; });

  // 近くの町名（CODH江戸マップの「町村字」）
  const TOWNS = D.places.features.filter((f) => f.properties.cls === "町村字").map((f) => ({ name: f.properties.name, p: E.toLocal(...f.geometry.coordinates) }));
  const townNear = (x, z) => { let best = null, bd = 120; for (const t of TOWNS) { const d = Math.hypot(t.p[0] - x, t.p[1] - z); if (d < bd) { bd = d; best = t.name; } } return best; };

  // ---------- 操作 ----------
  let camera, dom, controls, hud, active = false, locked = false;
  let yaw = 0, pitch = 0, pos = [0, 0], y = 0, bob = 0, amp = 0, lastTown = "";
  const keys = new Set(); let stick = null; // stick：指のスティックの倒し具合 { f：前後, s：左右, run }（touch.js）
  const TEST = { noPeople: false }; // 確かめの歩き（src/3d/walktest.js。4.6-05）
  const KEYMAP = { KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", ArrowLeft: "l", KeyD: "r", ArrowRight: "r", KeyE: "u", KeyQ: "d" }; // u・d：鳶のときの上へ・下へ
  let kind = "hito", joge = 0, kata = 0, lastLook = -1e9; // kind：hito 人・uma 馬・tobi 鳶。joge：指の「上へ」「下へ」。kata：目の左右の傾き

  function onKey(e) {
    if (!active) return;
    if (e.code in KEYMAP) { (e.type === "keydown" ? keys.add : keys.delete).call(keys, KEYMAP[e.code]); e.preventDefault(); }
    if (e.key === "Shift") (e.type === "keydown" ? keys.add : keys.delete).call(keys, "run");
  }
  let drag = null;
  function onMouseMove(e) {
    if (!active) return;
    let mx = 0, my = 0;
    if (locked) { mx = e.movementX; my = e.movementY; }
    else if (drag) { mx = e.clientX - drag[0]; my = e.clientY - drag[1]; drag = [e.clientX, e.clientY]; }
    else return;
    if (mx || my) lastLook = performance.now();
    yaw -= mx * 0.0022; pitch = Math.max(-1.2, Math.min(1.2, pitch - my * 0.0022));
  }

  // 縦に長い画面（スマホ）では、横に見える幅が狭くなりすぎないように、縦の視野を広げる（7.5-01。PC の横長の画面では前と同じ）
  const fovOf = (base, side) => { const a = camera.aspect || 1; return Math.max(base, Math.min(84, (2 * Math.atan(Math.tan((side * Math.PI) / 360) / a) * 180) / Math.PI)); };
  // 押しているキー・指のスティックを、前後 f・左右 s・上下 u（どれも -1〜1）・速く run に
  function input() { let f = (keys.has("f") ? 1 : 0) - (keys.has("b") ? 1 : 0), s = (keys.has("r") ? 1 : 0) - (keys.has("l") ? 1 : 0), run = keys.has("run"); const u = Math.max(-1, Math.min(1, (keys.has("u") ? 1 : 0) - (keys.has("d") ? 1 : 0) + joge));
    if (!f && !s && stick) { f = stick.f; s = stick.s; run = stick.run; } return { f, s, u, run }; }
  // (dx, dz) だけ進む。ぶつかったら、壁に沿って滑らせる
  function go(dx, dz) {
    const nx = pos[0] + dx, nz = pos[1] + dz;
    if (!blocked(nx, nz)) pos = [nx, nz];
    else if (!blocked(nx, pos[1])) pos = [nx, pos[1]];
    else if (!blocked(pos[0], nz)) pos = [pos[0], nz];
    else { // 角に引っかかったら、進む向きを少しずつ左右に振って抜けられる向きを探す
      for (const r of [0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) { const c = Math.cos(r), sn = Math.sin(r), rx = dx * c - dz * sn, rz = dx * sn + dz * c;
        if (!blocked(pos[0] + rx, pos[1] + rz)) { pos = [pos[0] + rx, pos[1] + rz]; break; } }
    }
  }
  // 鳶・馬（naru_tobi.js・naru_uma.js）に渡す持ち物
  const KIT = {
    get camera() { return camera; }, input, get yaw() { return yaw; }, set yaw(v) { yaw = v; }, get pitch() { return pitch; }, set pitch(v) { pitch = v; }, get kata() { return kata; }, set kata(v) { kata = v; },
    get pos() { return pos; }, set pos(v) { pos = v; }, get y() { return y; }, set y(v) { y = v; },
    miteiru: () => !!lookFinger || performance.now() - lastLook < 1200, // 自分で見回しているか
    // 太さ r で進む。はじめから壁や人に近すぎるとき（馬になったとたんなど）は、抜け出せるように、人の幅で・人には当たらずに動く
    move(dx, dz, r) { rad = r; if (blocked(...pos)) { rad = RADIUS; nohito = true; } go(dx, dz); rad = RADIUS; nohito = false; },
    fov(base, side) { const v = fovOf(base, side); if (Math.abs(v - camera.fov) > 0.05) { camera.fov = v; camera.updateProjectionMatrix(); } },
    near(v) { v = v || (active ? 0.1 : 0.3); if (camera.near !== v) { camera.near = v; camera.updateProjectionMatrix(); } },
  };
  let lookFinger = false;

  E.Walk = {
    get kind() { return kind; },
    get foot() { return active && kind !== "tobi"; }, // 地面にいるか（歩く・馬）。町の出口・渡し場・川越しの案内と、人よけに使う
    kit: KIT, onBridge: (x, z) => onBridge(x, z),
    setUp(u) { joge = active ? u : 0; }, setLooking(v) { lookFinger = v; },
    // 歩いている人が馬になる・馬が人に戻る（その場で）
    kawaru(k) { if (!active || kind === "tobi" || k === "tobi") return false; kind = k; pitch = 0; kata = 0; this.fitView(); E.Naru?.hajime(k); this.updateHud(true); return true; },
    // 鳶になる。eye：目の場所 [x, y, z]・yw・pt：向き・lift：地面から飛び立つ
    tobu(eye, yw, pt, lift) {
      if (document.activeElement?.blur) document.activeElement.blur();
      active = true; kind = "tobi"; controls.enabled = false; keys.clear(); stick = null; joge = 0; kata = 0; yaw = yw; pitch = Math.max(-1.2, Math.min(1.2, pt)); pos = [eye[0], eye[2]]; y = eye[1];
      camera.position.set(...eye); camera.rotation.order = "YXZ"; camera.rotation.set(pitch, yaw, 0); this.fitView(); E.Naru.hajime("tobi", { eye: camera.position, lift }); lastTown = ""; this.updateHud(true);
    },
    // 画面の大きさが変わったとき（main.js の resize）
    fitView() { if (!camera) return; camera.fov = active ? fovOf(62, 48) : fovOf(50, 38); camera.updateProjectionMatrix(); },
    setStick(f, s, run) { stick = active && (f || s) ? { f, s, run } : null; },
    look(dx, dy) { if (!active) return; lastLook = performance.now(); yaw -= dx; pitch = Math.max(-1.2, Math.min(1.2, pitch - dy)); },
    get active() { return active; },
    get position() { return [pos[0], y, pos[1]]; },
    blockedAt: (x, z) => blockedAt(x, z), // 通れない所の地図を引く（確かめ用。2026-12-01）
    get _mask() { return { mask, mw, mh, RES, minX: B.minX, minZ: B.minZ, RADIUS, EYE, SPEED, RUN, STEP }; }, // 通れない所の地図そのもの（Godot へ書き出す道具 tools/godot/export_walk.js が読む。6.3-04）
    init(cam, el, orbit, hudEl) {
      camera = cam; dom = el; controls = orbit; hud = hudEl;
      buildMask();
      window.addEventListener("keydown", onKey); window.addEventListener("keyup", onKey);
      window.addEventListener("blur", () => keys.clear());
      document.addEventListener("mousemove", onMouseMove);
      dom.addEventListener("mousedown", (e) => {
        if (!active || E.Touch?.on) return; // 指で触ったあとに来る、マウスのふりの知らせは使わない
        if (dom.requestPointerLock) dom.requestPointerLock(); // 使えない環境ではドラッグで見回す
        drag = [e.clientX, e.clientY];
      });
      window.addEventListener("mouseup", () => { drag = null; });
      document.addEventListener("pointerlockchange", () => { locked = document.pointerLockElement === dom; this.updateHud(true); });
    },
    // 立つ場所 p=[x,z] と向き dir=[dx,dz]（省略時は今のカメラの向き）
    // k：hito 人・uma 馬。なければ、今が馬なら馬のまま
    enter(p, dir, k = kind === "uma" ? "uma" : "hito") {
      if (blocked(p[0], p[1])) return false;
      const mae = active ? kind : ""; active = true; kind = k; joge = 0; kata = 0; if (k !== mae && k !== "hito") E.Naru?.hajime(k); controls.enabled = false; keys.clear(); stick = null;
      pos = [p[0], p[1]]; y = groundY(...pos);
      const fwd = dir || (() => { const v = new THREE.Vector3(); camera.getWorldDirection(v); return [v.x, v.z]; })();
      yaw = Math.atan2(-fwd[0], -fwd[1]); pitch = 0;
      camera.near = 0.1; this.fitView();
      camera.rotation.order = "YXZ";
      lastTown = ""; this.updateHud(true);
      return true;
    },
    exit() {
      if (!active) return;
      active = false; kind = "hito"; joge = 0; kata = 0; keys.clear(); stick = null;
      if (document.pointerLockElement === dom) document.exitPointerLock();
      camera.near = 0.3; this.fitView();
      // 見ていた方向の20m先を、回転の中心にして戻す
      const v = new THREE.Vector3(); camera.getWorldDirection(v);
      controls.target.copy(camera.position).addScaledVector(v, 20); controls.enabled = true; controls.update();
      hud.hidden = true;
    },
    canStand: (x, z) => !blocked(x, z),
    // 確かめの歩き（walktest.js）から：押しているキー（"f"・"run" など）と向き（yaw）を決める。noPeople で人に当たらない
    _test: { set(k, yw) { keys.clear(); for (const v of k) keys.add(v); yaw = yw; }, opt: TEST, get yaw() { return yaw; } },
    townAt: (x, z) => townNear(x, z),
    groundY,
    updateHud(force) {
      const town = townNear(...pos) || "";
      if (!force && town === lastTown) return;
      lastTown = town; hud.hidden = false;
      hud.querySelector(".town").textContent = town ? town + " 付近" : "";
      hud.querySelector(".hint").textContent = E.Touch?.on ? E.Touch.hint() : locked
        ? { hito: "W・A・S・D／矢印：歩く　Shift：走る　G：鳶になる　U：馬になる　Esc：視点を離す", tobi: "W・A・S・D：飛ぶ　E・Q：上へ・下へ　Shift：速く　Space：とまる　C：見る所　G：歩く　U：馬になる　Esc：視点を離す",
            uma: "W：走る　Shift：駆ける　A・D：曲がる　S：後ろへ　C：見る所　U：歩く　G：鳶になる　Esc：視点を離す" }[kind]
        : "画面をクリックすると、マウスで見回せます";
    },
    update(dt) {
      if (!active) return;
      dt = Math.min(dt, 0.1);
      // 徒歩渡しで人足に運ばれているとき（kachi.js）：位置と目の高さは人足の肩の上。歩けないが、見回せる
      // 渡し舟に乗っているとき（watashi.js）：舟の横木に腰掛けた目の高さ。舟が向きを変えた分だけ、見ている向きも回す
      const fr = E.Watashi?.riding; if (fr) { keys.clear(); yaw += fr.dyaw; fr.dyaw = 0; pos = [fr.x, fr.z]; y = fr.eye - EYE; camera.position.set(fr.x, fr.eye, fr.z); camera.rotation.set(pitch, yaw, 0); this.updateHud(false); return; }
      const rd = E.Kachi?.riding; if (rd) { keys.clear(); pos = [rd.x, rd.z]; y = rd.eye - EYE; camera.position.set(rd.x, rd.eye, rd.z); camera.rotation.set(pitch, yaw, 0); this.updateHud(false); return; }
      if (kind !== "hito") { E.Naru.ugoku(kind, Math.max(dt, 1e-4)); /* 開いた最初のコマは 0 秒のことがある（0 で割らない） */ this.updateHud(false); return; }
      const { f, s, run } = input(), k = f || s ? Math.min(1, Math.hypot(f, s)) : 1; // 指のスティック：倒し具合で足どりが変わる
      let moved = 0;
      if (f || s) {
        const sp = (run ? RUN : SPEED) * k * dt / Math.hypot(f, s);
        const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
        const dx = (-sinY * f + cosY * s) * sp, dz = (-cosY * f - sinY * s) * sp;
        go(dx, dz); moved = Math.hypot(dx, dz);
      }
      // 足もとの高さはなめらかに追う（橋のたもとの段差で視点が跳ねないように）。
      // ただし足もとより 0.12m を超えて低くはしない（急な石段を走って上ると、追いつかずに目の高さが 0.3m ほど沈み、段が目の前に迫って見えたため）
      const gy = groundY(...pos);
      y += (gy - y) * Math.min(1, dt * 10);
      y = Math.max(y, gy - 0.12);
      // 歩くと頭がわずかに上下する（1歩で1回）
      const before = Math.floor(bob / Math.PI);
      bob += (moved / (run ? STEP * 1.8 : STEP)) * Math.PI; // 走ると歩幅が広がる
      if (Math.floor(bob / Math.PI) !== before) E.Audio?.footstep(onBridge(...pos)); // 1歩ごとに足音（橋の上は板の音）
      amp += ((moved ? (run ? 1.8 : 1) : 0) - amp) * Math.min(1, dt * 6); // 止まったら上下はすっと収まる
      const by = -Math.abs(Math.sin(bob)) * 0.03 * amp;
      camera.position.set(pos[0], y + EYE + by, pos[1]);
      camera.rotation.set(pitch, yaw, 0);
      this.updateHud(false);
    },
  };
})();
