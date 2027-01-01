// 3D表示の全体の制御（シーン・カメラ・光・視点の切り替え）。
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const SC = D.scene; // 宿場・道中の場面のとき（data/scenes/）。江戸の町のときは undefined
  const view = document.getElementById("view");

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  // ふちのならし（antialias）は、町を描く絵の板だけに付ける（style.js）。画面の板にも付けると、写すだけの所で 2 重に手間がかかる（7.9-07）
  // 画面の細かさ：高解像度の画面では2倍まで。URLの末尾に ,lq で1倍（軽くしたいとき）
  renderer.setPixelRatio(E.Karuku.first()); // スマホ・タブレットは 1.5、PC は画面の細かさから始めて、速さを見て加減する（karuku.js）
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true;
  renderer.info.autoReset = false; // 1コマの描画（影・面の向き・色の3回）をまとめて数える（下の loop で毎コマ reset）
  view.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const SKY = 0xf1e6cf; // 和紙のような淡い空
  scene.background = new THREE.Color(SKY);
  scene.fog = SC ? new THREE.Fog(SKY, 700, 2600) : new THREE.Fog(SKY, 400, 1400); // 場面は野山を遠くまで見せる

  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 3000);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  // 回す速さと、手を離したあとの惰性（2026-11-22 ユーザーの指摘「感度がよすぎてビュンビュン動く」）：
  // 回す速さは 1 → 0.45、惰性の減り方は 0.05 → 0.12（大きいほど早く止まる）、近づく・離れる速さは 1 → 0.8
  controls.rotateSpeed = 0.45; controls.dampingFactor = 0.12; controls.zoomSpeed = 0.8;
  // 倒せる角度：見る点の水平より少し上まで（前は 89°。横近くまで倒すと地平線より下を見上げる形になった）。目の高さは下の loop で地面・水面より上に保つ
  controls.maxPolarAngle = Math.PI * 0.47;

  // 光：空からの柔らかい光＋日差し（色・強さ・向きは時刻で変える。下の setTime）
  const hemi = new THREE.HemisphereLight(0xfff6e5, 0x6f6248, 0.55);
  scene.add(hemi);
  // 影は見ている場所（controls.target）の周り約150m四方だけに作り、視点に合わせて動かす
  const sun = new THREE.DirectionalLight(0xfff1d6, 0.6);
  const SUN_DIR = new THREE.Vector3(-300, 400, 200).normalize().multiplyScalar(400); // 日の向き（setTime で変える）
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 10, far: 1000 });
  scene.add(sun, sun.target);
  // 今見ている所（影・近くの家の作り込み・人を描くまわりの中心）。歩く・馬は足もと、見物は回転の中心、鳶は目の先の地面（高いほど先。90m まで）、とまりに降りるときは降りる先
  const FOCUS = new THREE.Vector3(), focus = () => { if (!E.Walk.active) return controls.target; if (E.Walk.kind !== "tobi") return camera.position; if (E.NaruTobi.saki) return E.NaruTobi.saki;
    const p = camera.position, h = Math.max(0, p.y - E.elevLocal(p.x, p.z)), d = Math.max(3, Math.min(90, h * 1.3)); camera.getWorldDirection(FOCUS); const l = Math.hypot(FOCUS.x, FOCUS.z) || 1, x = p.x + (FOCUS.x / l) * d, z = p.z + (FOCUS.z / l) * d; return FOCUS.set(x, E.elevLocal(x, z), z); };
  const followSun = () => { const c = focus(); sun.target.position.copy(c); sun.position.copy(c).add(SUN_DIR); };

  E.scene = scene; E.renderer = renderer; E.camera = camera; E.controls = controls; // 確認用（開発者ツール・重さを測る道具 tools/perftest.mjs から触れるように）
  // 組み立ての段階ごとの時間（秒。読み込みの始めから）。重さを測る道具（tools/perftest.mjs）が読む
  E.loadLog = [["始め", +(performance.now() / 1000).toFixed(2)]]; const mark = (k) => E.loadLog.push([k, +(performance.now() / 1000).toFixed(2)]);
  scene.matrixAutoUpdate = false; // 場面そのものは動かない（動かない物の位置の計算を止めるため。geo.js の E.freeze）
  E.buildGround(scene); E.buildStairDecks?.(); E.buildSawa?.(scene); mark("地面"); // 沢・小川の水路（sawa.js。4.4-09）：地面のくり抜きの所に岸・川床・水面を描き、小橋の足場を足す // 石段の足場は、描いた地面の高さも見て作り直す
  E.buildOutskirts(scene); mark("地図の外"); // 地図の外の地面と遠景の町並み
  E.buildBackdrop?.(scene); // 遠くの山（場面は scene.horizon、江戸の町は horizon）
  E.buildBridges(scene); mark("遠くの山・橋");
  const tk = performance.now(), ki = E.Kaido.build(scene); E.Gake.build(scene); // 道中の物（松並木・一里塚・農家・林）。歩ける所の判定（Walk.init）より前に
  mark("道中の物"); const t0 = performance.now(), info = E.buildTown(scene); mark("町");
  E.buildCastle?.(scene); E.buildYosui?.(scene); E.buildIshidatami?.(scene); E.buildNori?.(scene); E.buildGogan?.(scene); E.buildKachi?.(scene); mark("城・用水など"); // 城（堀・土塁・木）と道のまん中の用水（小田原宿）・石畳（箱根。ishidatami.js）。歩ける所の判定（Walk.init）より前に
  document.getElementById("stats").textContent =
    `建物 ${info.near + info.far}棟（通り沿い ${info.near}・裏 ${info.far}。近づくと作り込み／${info.chunks}塊・${info.cells}区画）、施設 ${info.facilities}／準備 ${((performance.now() - t0) / 1000).toFixed(1)}秒`;

  if (ki) document.getElementById("stats").textContent = `道 ${(SC.road_m / 1000).toFixed(2)}km／` + (SC.shuku ? `${SC.shuku.name}：家 ${info.near + info.far}軒（旅籠 ${SC.shuku.hatago}・茶屋 ${SC.shuku.chaya}・店 ${SC.shuku.shop}）・本陣 ${SC.shuku.honjin}・施設 ${info.facilities}／` : "") + `松 ${ki.pines}本・一里塚 ${ki.ichirizuka}基・農家 ${ki.homes}軒・林の木 ${ki.trees}本／組み立て ${((performance.now() - tk) / 1000).toFixed(1)}秒`;

  // ---------- 視点 ----------
  const NB = E.bridgeInfo["日本橋"], IM = E.bridgeInfo["今川橋"];
  const echigo = D.buildings.features.find((f) => f.properties.shop_name === "越後屋");
  const EYE = 1.55; // 目の高さ（m）
  // p から q の方向を、目の高さのまま dist(m) 先に見る
  const look = (p, py, q, dist = 40) => { const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz);
    return { pos: [p[0], py, p[1]], target: [p[0] + (dx / L) * dist, py, p[1] + (dz / L) * dist] }; };
  // 通町の中心線上で、点 m に最も近い点
  const TORI = D.roads.features.filter((f) => f.properties.name === "通町筋").map((f) => f.geometry.coordinates.map((c) => E.toLocal(...c)));
  const nearestOnTori = (m) => {
    let best = null, bd = Infinity;
    for (const line of TORI) for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1], dx = b[0] - a[0], dz = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((m[0] - a[0]) * dx + (m[1] - a[1]) * dz) / (dx * dx + dz * dz)));
      const p = [a[0] + dx * t, a[1] + dz * t], d = Math.hypot(p[0] - m[0], p[1] - m[1]);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  };
  // 場面の視点：データの from（立つ所）から to（見る所）を見る。h があれば地面からその高さの空から見下ろす
  const sceneViews = () => Object.fromEntries((SC?.views || []).map((v) => [v.key, () => {
    const p = E.toLocal(...v.from), q = E.toLocal(...v.to);
    if (v.h) return { pos: [p[0], E.elevLocal(...p) + v.h, p[1]], target: [q[0], E.elevLocal(...q), q[1]] };
    return look(p, E.Walk.groundY(...p) + EYE, q);
  }]));
  const VIEWS = SC ? sceneViews() : {
    overview: () => ({ pos: [260, 380, 420], target: [-60, 0, -280] }),
    kashi: () => ({ pos: [NB.mid[0] + 40, NB.top + 6, NB.mid[1] + 25], target: [NB.mid[0] - 30, 0, NB.mid[1] - 10] }), // 日本橋川の河岸
    nihonbashi: () => look(NB.mid, NB.top + EYE, IM.mid), // 日本橋の上から通町（今川橋の方向）を見る
    echigo: () => { // 越後屋の前の通町（中心線上）から、北（今川橋の方向）を見る
      const e = echigo.properties.front_edge, m = E.toLocal((e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2);
      // 交差点の木戸に重ならないよう、日本橋側へ10m下がった所に立つ
      const c = nearestOnTori(m), dx = NB.mid[0] - c[0], dz = NB.mid[1] - c[1], L = Math.hypot(dx, dz);
      const p = nearestOnTori([c[0] + (dx / L) * 10, c[1] + (dz / L) * 10]); return look(p, E.elevLocal(...p) + EYE, IM.mid);
    },
    imagawa: () => look(IM.mid, IM.top + EYE, NB.mid), // 今川橋の上から日本橋の方向を見る
  };
  let ovPos = null; // 「俯瞰」を開いたときの目の位置（指の「歩く」で、まだ動かしていないかを見る）
  const markOn = (name) => document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("on", b.dataset.view === name));
  function setView(name) {
    if (name === "walk") return naru.hito(); if (name === "tobi" || name === "uma") return naru[name]();
    E.Walk.exit();
    const v = VIEWS[name]();
    camera.position.set(...v.pos); controls.target.set(...v.target); controls.update(); ovPos = name === "overview" ? camera.position.clone() : null;
    document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("on", b.dataset.view === name));
  }
  document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => { setView(b.dataset.view); b.blur(); }));
  // ---------- 歩く（足軽の目線）----------
  if (SC?.kawagishi?.length || SC?.hayase?.length) E.Kawagishi.build(scene, SC.kawagishi || [], SC.hayase || []); // 川岸の蛇籠・杭・牛、つないだ高瀬舟、早瀬の白波（kawagishi.js。10.1-06）
  E.Walk.init(camera, renderer.domElement, controls, document.getElementById("walkhud")); mark("歩ける所");
  E.Travel.init(document.getElementById("travel")); // 町の出口で前後の町へ移る案内（4.5-02）
  if (!SC || SC.boats) E.Boats.init(scene); // 川の往来（舟。船頭・客は People.build で乗せる）
  if (SC?.ferries?.length) { E.Boats.initFerries(scene, SC.ferries); E.Watashi?.init(document.getElementById("watashi")); } // 渡し舟（橋のない川。六郷の渡し・馬入の渡し）と、舟に乗って渡る案内（watashi.js）
  if (SC?.hama?.length) E.Boats.initBeached(scene, SC.hama); // 浜に上げた舟・網干し（小田原宿の千度小路の浜。2026-11-27）
  if (SC?.takase?.length) E.Boats.initTakase(scene, SC.takase); // 川を下る高瀬舟（富士川。10.1-06）
  mark("舟"); const pi = E.People.build(scene); mark("人"); // 人と犬の往来（立ち止まる人の置き場所を、歩ける所の判定で確かめるので Walk.init のあと）
  E.Season.init(scene); // 季節もの（門松・簾・木・雪）
  { const li = E.Lights.init(); scene.add(li.bodies); } // 夜の灯り（光は style.js で足し描き）
  E.Tenki?.init(scene); // 天気（降る雨。tenki.js。2026-12-13）
  document.getElementById("stats").textContent += `／人 ${pi.people}人（うち立ち止まる・座る人 ${pi.standers}）・犬 ${pi.dogs}匹・舟 ${E.Boats.list.length}艘`;
  // 今の視点が地面近くならその場から、高い所からなら越後屋の前から歩き始める
  // 地面に近い視点（30m より低い）なら、その場か近くの立てる所（60m 内）から、見ている向きのまま歩き始める。
  // 前は 4m より低いときだけその場からで、それより高い視点（馬入の渡し場の 4m の視点）では場面の始めの視点まで飛んでいた（2026-11-20 ユーザーの指摘）
  function walkNear(p, dir) {
    for (let r = 0; r <= 60; r += 2) { const n = r ? Math.max(8, Math.round(r * 1.5)) : 1;
      for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; if (E.Walk.enter([p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r], dir)) return true; } }
    return false;
  }
  // 指で選んだ所（画面が小さく、ねらいが 50m ほどずれる）は、近くの道の上に立ち、道の向きのうち今見ている向きに近いほうを見る（7.5-01）
  function walkRoad(p) {
    let best = null, bd = 60;
    for (const f of D.roads.features) { const c = f.geometry.coordinates; for (let i = 0; i < c.length - 1; i++) {
      const a = E.toLocal(...c[i]), b = E.toLocal(...c[i + 1]), dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 0.5) continue;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (L * L))), q = [a[0] + dx * t, a[1] + dz * t], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < bd) { bd = d; best = { q, u: [dx / L, dz / L] }; } } }
    if (!best) return walkNear(p);
    const v = new THREE.Vector3(); camera.getWorldDirection(v); const u = v.x * best.u[0] + v.z * best.u[1] < 0 ? [-best.u[0], -best.u[1]] : best.u;
    for (let r = 0; r <= 24; r += 1) for (const s of r ? [1, -1] : [1]) if (E.Walk.enter([best.q[0] + u[0] * r * s, best.q[1] + u[1] * r * s], u)) return true;
    return walkNear(best.q) || walkNear(p);
  }
  function startWalk(k) {
    const p = [camera.position.x, camera.position.z];
    const low = camera.position.y - E.Walk.groundY(...p) < 30;
    if (!(low && walkNear(p))) {
      const v = VIEWS[SC ? SC.start : "echigo"]();
      walkNear([v.pos[0], v.pos[2]], [v.target[0] - v.pos[0], v.target[2] - v.pos[2]]); // 始めの点が立てない所（店先の台の上など）なら、近くの立てる所から（前は何も起きなかった。2026-12-30 浮島ヶ原で見つけた）
    }
    if (k === "uma") E.Walk.kawaru("uma"); markOn(k === "uma" ? "uma" : "walk");
  }
  // ---------- 鳶になって飛ぶ・馬になって走る（naru.js。7.9-04） ----------
  // 見物で開いたままの「俯瞰」を、まだ動かしていないか（動かしていなければ、場面の始めの所から）
  const mada = () => ovPos && camera.position.distanceTo(ovPos) < 1;
  // 地面のもの k（hito・uma）になる：歩いている・馬ならその場で、鳶なら真下の近くの道へ降りて、見物なら「歩く」と同じ所から
  function chijo(k) {
    if (E.Walk.foot) { if (E.Walk.kind !== k) E.Walk.kawaru(k); markOn(k === "uma" ? "uma" : "walk"); return; }
    if (E.Walk.active) { const p = E.NaruTobi.tori, q = [p.x, p.z]; E.Glossary.hide(); if (!walkRoad(q)) return startWalk(k); if (k === "uma") E.Walk.kawaru("uma"); markOn(k === "uma" ? "uma" : "walk"); return; }
    if (E.Touch.on) { E.Glossary.hide(); const t = controls.target; if (camera.position.distanceTo(t) < 160 && !mada() && walkRoad([t.x, t.z])) { if (k === "uma") E.Walk.kawaru("uma"); markOn(k === "uma" ? "uma" : "walk"); return; } } // 近くまで寄って見ているとき（見る点から 160m 内）は、見ている所のそばから
    startWalk(k);
  }
  const naru = { hito: () => chijo("hito"), uma: () => chijo("uma"),
    // 鳶になる：地面にいれば、そこから飛び立つ。見物なら、低い目（地面から 60m まで）はその場から、高い目は見ている所の手前の空（高さ 45m）から
    tobi() {
      E.Glossary.hide(); const p = camera.position, dir = camera.getWorldDirection(new THREE.Vector3());
      if (E.Walk.active) { if (E.Walk.kind !== "tobi") E.Walk.tobu([p.x, E.Walk.position[1] + 1.45, p.z], Math.atan2(-dir.x, -dir.z), 0.12, true); }
      else if (mada()) { const v = VIEWS[SC ? SC.start : "echigo"](), dx = v.target[0] - v.pos[0], dz = v.target[2] - v.pos[2], l = Math.hypot(dx, dz) || 1; E.Explore.tobuTo(v.pos[0], v.pos[2], { x: dx / l, z: dz / l }); }
      else if (p.y - E.elevLocal(p.x, p.z) < 60) E.Walk.tobu([p.x, p.y, p.z], Math.atan2(-dir.x, -dir.z), Math.asin(Math.max(-1, Math.min(1, dir.y))));
      else E.Explore.tobuTo(controls.target.x, controls.target.z);
      markOn("tobi");
    } };
  E.Naru.init(E.Walk.kit, naru);

  // 見て回る（地図で飛ぶ・俯瞰を W・A・S・D で動かす。explore.js。4.6-02）
  E.Explore.init(camera, controls, (p) => { if (!(E.Touch.on ? walkRoad(p) : walkNear(p))) return false; document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("on", b.dataset.view === "walk")); return true; });

  // 確認用：URLの末尾に ,tri を付けると、場面の部品ごとの三角形の数（1回の描画あたり）を左の欄に出す（重さの内訳）
  if (location.hash.includes(",tri")) setTimeout(() => {
    const triOf = (o) => { let n = 0; o.traverse((m) => { if (!m.isMesh || !m.geometry) return; const g = m.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3; n += t * (m.isInstancedMesh ? m.count : 1); }); return n; };
    const NAME = (o, i) => o.name || (o.isMesh ? "mesh" : o.isGroup ? "group" : o.type) + i;
    const rows = scene.children.map((o, i) => [NAME(o, i), triOf(o), (() => { let c = 0; o.traverse((m) => { if (m.isMesh) c++; }); return c; })()]).filter((r) => r[1] > 2e4).sort((a, b) => b[1] - a[1]);
    document.getElementById("stats").dataset.base = statsBase() + "／内訳：" + rows.map(([n, t, c]) => `${n} ${(t / 1e6).toFixed(2)}百万(${c})`).join("・");
    const tb = D.facilities.features.filter((f) => f.properties._terraceBlocks?.length).map((f) => `${f.properties.name} ${f.properties._terraceBlocks.map((r) => r.map((v) => v.toFixed(1)).join(",")).join(" ／ ")}`);
    if (tb.length) document.getElementById("stats").dataset.base += "／石垣の当たり：" + tb.join("；");
  }, 3000);
  // URLの #視点,見た目（例 #echigo,ukiyoe ／ #walk で歩き始める）
  const [hv, hs] = location.hash.slice(1).split(",");
  // #walk で開いたときは、場面の始めの視点（江戸の町は越後屋の前）から歩き始める（読み込み直後のカメラは原点の地面の近くにあり、
  // startWalk が「今の場所から歩く」と判定して、場面の原点から歩き始めていた。2026-11-19 に直した）
  if (hv === "walk" || hv === "uma") { const v = VIEWS[SC ? SC.start : "echigo"](); camera.position.set(...v.pos); controls.target.set(...v.target); controls.update(); }
  if (hv === "tobi") setView("overview");
  setView(hv in VIEWS || ["walk", "tobi", "uma"].includes(hv) ? hv : "overview"); // #tobi・#uma で、鳶・馬から始める
  // 確認用：#cam=x_y_z_tx_ty_tz で任意の視点
  // 確認用：#walkat=x_z_向きx_向きz でその場所から歩き始める
  // 前後の町から移ってきたとき：#enter=kamigata（上方の出口から入る）／edo
  if (hv.startsWith("enter=")) { let uma = false; try { uma = sessionStorage.getItem("edo3d.uma") === "1"; sessionStorage.removeItem("edo3d.uma"); } catch { /* 覚えられない環境 */ } if (!E.Travel.enter(hv.slice(6))) startWalk(); if (uma) E.Walk.kawaru("uma"); markOn(uma ? "uma" : "walk"); } // 馬で前の町を出たら、馬のまま入る（travel.js）
  if (hv.startsWith("walkat=")) { const v = hv.slice(7).split("_").map(Number); E.Walk.enter([v[0], v[1]], [v[2], v[3]]); }
  if (hv.startsWith("cam=")) { const v = hv.slice(4).split("_").map(Number); camera.position.set(v[0], v[1], v[2]); controls.target.set(v[3], v[4], v[5]); controls.update(); }
  // 確認用：#視点,walkfrom で、その視点を開いたあと「歩く」を押したのと同じにする（どこから歩き始めるかを撮るため）
  if (location.hash.includes(",walkfrom")) startWalk();
  // 確認用：#walktest=点;点;…（src/3d/walktest.js。道具 tools/walktest.mjs）。決めた道筋を歩かせ、結果を文字でページに書く
  if (hv.startsWith("walktest=")) setTimeout(() => E.WalkTest.run(hv.slice(9)), 0);

  // ---------- 見た目（模型／輪郭／浮世絵） ----------
  mark("季節・灯り");
  { const f = focus(); E.Town.prime(f.x, f.z); mark("町（見始める所のまわり）"); } // 町の塊：見始める所のまわりだけ先に作る。残りは毎コマ少しずつ（town.js。4.6-03）
  E.Style.init(renderer, scene, camera);
  function setStyle(m) {
    E.Style.setMode(m);
    document.querySelectorAll("[data-style]").forEach((b) => b.classList.toggle("on", b.dataset.style === m));
  }
  document.querySelectorAll("[data-style]").forEach((b) => b.addEventListener("click", () => setStyle(b.dataset.style)));
  setStyle(hs in E.Style.MODES ? hs : "ukiyoe"); // 既定は浮世絵

  // ---------- 時刻（朝・昼・夕・夜） ----------
  const timeInput = document.getElementById("time"), timeLabel = document.getElementById("timeLabel");
  function setTime(h) {
    const k = E.TimeOfDay.at(h); E.Tenki?.mod(k); // 天気（くもり・雨・霧）を光・空・霞に掛ける（tenki.js）
    E.People.setHour(h);
    E.Lights.setNight(Math.max(0, Math.min(1, (0.45 - (k.skyI0 ?? k.skyI)) / 0.2))); // 空からの光が弱いほど灯りを強く（天気を掛ける前の光で。雨の夜も灯りは同じ）
    sun.color.copy(k.sun); sun.intensity = k.sunI; SUN_DIR.copy(k.dir).multiplyScalar(400);
    hemi.color.copy(k.sky); hemi.groundColor.copy(k.gnd); hemi.intensity = k.skyI;
    scene.background.copy(k.low).lerp(k.top, 0.25); scene.fog.color.copy(k.haze); // 模型・輪郭の見た目の空と霞
    E.Style.setSky({ skyTop: k.top, skyLow: k.low, haze: k.haze, tint: k.tint, skyStart: k.start });
    E.Tenki?.apply(k, { scene, sun, styleMode: E.Style.mode }); // 霞の遠さ・影・地面のぬれ・降る雨・人・山の霞
    timeInput.value = h; timeLabel.textContent = E.TimeOfDay.label(h);
    { const kk = E.TimeOfDay.koku(h); E.Audio.koku(kk.name, kk.n); } // 刻が変わったら時の鐘
    document.querySelectorAll("[data-time]").forEach((b) => b.classList.toggle("on", +b.dataset.time === +h));
  }
  timeInput.addEventListener("input", () => setTime(+timeInput.value));
  document.querySelectorAll("[data-time]").forEach((b) => b.addEventListener("click", () => setTime(+b.dataset.time)));
  // URLの末尾の ,t=17.5 で時刻を指定できる（確認用）
  const tm = location.hash.match(/,t=([\d.]+)/);
  setTime(tm ? +tm[1] : 10);

  // ---------- 季節 ----------
  function setSeason(sn) { E.Season.set(sn); E.Tenki?.onSeason(sn); showTenki(); setTime(+timeInput.value); /* 日の長さが変わるので時刻の光も直す */ document.querySelectorAll("[data-season]").forEach((b) => b.classList.toggle("on", b.dataset.season === sn)); }
  // ---------- 天気（tenki.js。2026-12-13）：季節に合う天気だけ出す（冬は雨のかわりに雪） ----------
  function showTenki() { if (!E.Tenki) return; const ch = E.Tenki.choices(E.Season.current);
    document.querySelectorAll("[data-tenki]").forEach((b) => { b.hidden = !ch.includes(b.dataset.tenki); b.classList.toggle("on", b.dataset.tenki === E.Tenki.kind); }); }
  function setTenki(t) { E.Tenki.set(t); showTenki(); setTime(+timeInput.value); }
  document.querySelectorAll("[data-tenki]").forEach((b) => b.addEventListener("click", () => setTenki(b.dataset.tenki)));
  document.querySelectorAll("[data-season]").forEach((b) => b.addEventListener("click", () => setSeason(b.dataset.season)));
  const sm = location.hash.match(/,s=(\w+)/); // URLの末尾の ,s=shogatsu などで季節を指定（確認用）
  setSeason(sm && E.Season.NAMES[sm[1]] ? sm[1] : "haru");
  { const wm = location.hash.match(/,w=(\w+)/); if (wm && E.Tenki?.ORDER.includes(wm[1])) setTenki(wm[1]); } // URLの末尾の ,w=ame などで天気を指定（確認用）

  // ---------- 用語解説（見ている物の説明） ----------
  E.Glossary.init(document.getElementById("glossary"), document.getElementById("lexicon"));
  document.getElementById("lexiconBtn").addEventListener("click", () => E.Glossary.openList());
  const glBtn = document.getElementById("glossaryBtn");
  glBtn.addEventListener("click", () => { E.Glossary.enabled = !E.Glossary.enabled; glBtn.textContent = E.Glossary.enabled ? "用語：入" : "用語：切"; glBtn.classList.toggle("on", E.Glossary.enabled); });
  const mouse = new THREE.Vector2(9, 9), ray = new THREE.Raycaster(); // 見物のときはマウスの先を調べる
  const setMouse = (e) => { const r = renderer.domElement.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  renderer.domElement.addEventListener("pointermove", (e) => { if (e.pointerType === "touch") mouse.set(9, 9); else setMouse(e); });
  renderer.domElement.addEventListener("pointerleave", () => mouse.set(9, 9));
  // ---------- 指の操作（touch.js。7.5-01） ----------
  E.Touch.init(renderer.domElement, {
    tapAt(x, y) { setMouse({ clientX: x, clientY: y }); ray.setFromCamera(mouse, camera); mouse.set(9, 9); E.Glossary.tap(ray.ray.origin, ray.ray.direction); },
    // 歩き始める所は、上の chijo（近くまで寄って見ているときは見ている所のそば、離れて見ているとき・「俯瞰」を開いたままのときは場面の始めの所）
    walk() { naru.hito(); },
    leave() { const p = camera.position, d = focus(); E.Glossary.hide(); if (E.Walk.kind === "tobi" && p.y - d.y > 20) { const t = d.clone(); E.Walk.exit(); controls.target.copy(t); controls.update(); markOn(""); } else E.Explore.flyTo(p.x, p.z); }, // 高く飛んでいた鳶なら、その目のまま見物に
  });

  // ---------- 地図（右上）と音 ----------
  E.Minimap.init(document.getElementById("minimap")); mark("見た目・時刻・用語・地図");
  const soundBtn = document.getElementById("sound");
  soundBtn.addEventListener("click", () => { soundBtn.textContent = E.Audio.toggle() ? "音：入" : "音：切"; soundBtn.classList.toggle("on", E.Audio.on); });
  // 水までのおよその距離（8方向に 4・8・16・30m を調べる）
  const waterDist = (x, z) => { for (const d of [4, 8, 16, 30]) for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; if (E.isWaterAt(x + Math.cos(a) * d, z + Math.sin(a) * d)) return d; } return 60; };
  let audioTick = 0;

  // ---------- 描画 ----------
  function resize() {
    const w = view.clientWidth, h = view.clientHeight;
    renderer.setSize(w, h); camera.aspect = w / h; E.Walk.fitView(); E.Style.resize();
  }
  window.addEventListener("resize", resize); resize(); E.Karuku.init(renderer);
  const LITE = location.hash.includes(",lite");
  // 重さの目安：1秒あたりの描画回数を、左上の数字の欄の最後に出す
  const statsEl = document.getElementById("stats"), statsBase = () => statsEl.dataset.base || (statsEl.dataset.base = statsEl.textContent);
  let fpsN = 0, fpsT = performance.now();
  const prof = { 人: 0, 町: 0, 描画: 0 }; const tick = (k, t0) => { prof[k] += performance.now() - t0; };
  E.Style.jumbi(); mark("描き方の下ごしらえ");
  const clock = new THREE.Clock();
  (function loop() {
    const dt = clock.getDelta(); renderer.info.reset(); E.Karuku.tick(dt, E.Town.progress.done < E.Town.progress.all);
    E.Kachi?.update(dt); // 徒歩渡し：川原の案内と、人足に運ばれる位置（Walk.update より前）
    E.Watashi?.update(); // 渡し舟：桟橋の先の案内と、乗っている舟の上の位置（Walk.update より前。舟の位置は前のコマの Boats.update のもの）
    if (E.Walk.active) E.Walk.update(dt); else { E.Explore.update(dt); controls.update();
      // 俯瞰の目は、その所の地面・水面より 2m 上より下へは行かない（見る点は地面にあるので、倒して回すと坂・丘・水面の下にもぐっていた。2026-11-22 ユーザーの指摘）
      const minY = Math.max((E.groundMeshY || E.elevLocal)(camera.position.x, camera.position.z), (E.WATER_LEVEL ?? -1e9) - 0.6) + 2.0;
      if (camera.position.y < minY) camera.position.y = minY; }
    E.Naru.owari(dt); E.Travel.update(E.Walk.foot, camera.position.x, camera.position.z);
    const F = focus(); followSun();
    // 見ている場所の近くの区画を作り込み版にする（歩いているときは足もと、見物のときは回転の中心）
    // （確認用：URLの末尾に ,lite を付けると切り替えを止める。画面のない確認用ブラウザが重くなりすぎるため）
    { const t0 = performance.now(); if (!LITE) E.Town.update(F.x, F.z); tick("町", t0); }
    { const f = F; { const t0 = performance.now(); E.Boats.update(dt); E.People.update(dt, f.x, f.z); tick("人", t0); } E.Season.update(dt, f);
      const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
      E.Touch.update(E.Walk.active); E.Panel?.update(E.Walk.active); // 左上の札（歩くあいだはたたむ。panel.js）
      const at = E.Walk.active ? camera.position : f; E.Minimap.update(at.x, at.z, Math.atan2(dir.x, -dir.z), E.Walk.townAt(at.x, at.z));
      if (E.Walk.active) E.Glossary.update(camera.position, dir, E.Walk.kind !== "tobi" || (E.Touch.on ? 45 : 0)); // 鳶：PC は見物と同じ 400m 先まで。指の画面は札が大きいので、近くの物だけ
      else if (mouse.x < 2) { ray.setFromCamera(mouse, camera); E.Glossary.update(ray.ray.origin, ray.ray.direction, false); }
      if (E.Audio.on && (audioTick -= dt) < 0) { audioTick = 0.25; // 音の様子は1秒に4回だけ調べる
        E.Audio.update(0.25, { people: E.People.countNear(f.x, f.z, 25), water: waterDist(f.x, f.z), night: E.Lights.night, season: E.Season.current, day: E.Lights.night < 0.3, ame: E.Tenki ? E.Tenki.amounts().ame : 0, yaw: Math.atan2(dir.x, -dir.z) }); } } // 人と犬を歩かせる（見ている場所の近くだけ描く）
    E.Kawagishi?.update(clock.getElapsedTime(), camera);
    if (E.waterTexture) E.waterTexture.offset.x = clock.getElapsedTime() * 0.004; // 水面の波をゆっくり流す
    E.Gake.update(camera);
    E.Tenki?.update(dt, camera.position); // 降る雨を見ている所へ
    E.Kaido.update(camera, F); // 林の塊の見える・見えない（場面のときだけ）
    E.Ki?.update(camera); // 目のまわりの木を Blender の木に（ki.js。5.1-05）
    E.GroundTiles?.update(camera.position); E.InstancedChunks.update(camera); // 地面の塊の細かい形・粗い形（ground.js）と、遠い草・鉢・提灯などの塊を隠す（geo.js）。4.6-06
    E.Backdrop?.update(camera, scene.fog.color, hemi.intensity); // 遠くの山を見る人の位置へ。霞の色・明るさを時刻に合わせる
    { const t0 = performance.now(); E.Style.render(); tick("描画", t0); } requestAnimationFrame(loop);
    if (!E.loadLog.done) { E.loadLog.done = true; mark("最初の1枚"); if (!location.hash.includes(",keepload")) document.getElementById("loading")?.remove(); } // 読み込みの札（view3d.html。8.10-02）を消す（確かめ用：URL の末尾に ,keepload で残す）
    fpsN++; if (performance.now() - fpsT > 1000) {
      const per = (k) => (prof[k] / fpsN).toFixed(1);
      const ri = renderer.info.render; // 描画の回数と三角形の数（影・面の向き・色の3回の合計。重さの目安）
      const tp = E.Town.progress; statsEl.textContent = `${statsBase()}${tp.done < tp.all ? `／町を読み込み中 ${tp.done}/${tp.all}` : ""}／毎秒 ${Math.round((fpsN * 1000) / (performance.now() - fpsT))} 枚（1枚あたり 人${per("人")}・町${per("町")}・描画${per("描画")} ミリ秒／描画 ${ri.calls}回・三角形 ${(ri.triangles / 1e6).toFixed(2)}百万）`;
      fpsN = 0; fpsT = performance.now(); for (const k in prof) prof[k] = 0; }
  })();
})();
