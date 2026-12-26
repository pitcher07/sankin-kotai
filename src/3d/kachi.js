// 徒歩渡し（4.4-07-03 酒匂川で足した）。データは場面の scene.kachi（tools/build_scene.mjs が scene.json の kachi から作る）：
//   { name, path（渡る道筋。経度緯度の並び）, decks（仮橋の板。a・b＝両端、w＝幅）, seasons（仮橋を架ける季節）, groups（行き来する組の数）, source }
// ・仮橋：冬（冬川）は水の少ない流れに板の仮橋を架けて歩いて渡る。架ける季節（seasons）だけ見せ、その上を歩ける（walk.js の足場・当たり）
// ・夏（夏川）は橋がなく、川越し人足が旅人を肩車や輦台で運ぶ。人足と輦台は people.js（kachiGroups）。ここは道筋と高さを渡す
// ・足軽（歩くモード）は自分で川に入れない。川原で「渡してもらう」を押すと、人足の肩の上の目線で向こう岸まで運ばれる（riding）
// 形・数・仮橋の季節は創作・推定（設計は design/dochu/sakawa.md）
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const SRC = D?.scene?.kachi || [];
  const lam = (color) => new THREE.MeshLambertMaterial({ color });
  const WY = () => E.WATER_LEVEL - 0.6; // 3D の水面の高さ
  let season = "haru", grp = null, box = null, shown = null, riding = null;

  // 道筋（ローカル座標）と、道筋の点ごとの「水の中か」「いちばん近い岸までの道筋の上の距離」
  let list = []; // 組み立て（build）のときに作る（水面の高さ E.WATER_LEVEL・地面の高さが決まってから）
  const make = () => SRC.map((k) => {
    const P = k.path.map((c) => E.toLocal(...c)), cum = [0];
    for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const decks = k.decks.map((d) => { const A = E.toLocal(...d.a), B = E.toLocal(...d.b), L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const yA = E.elevLocal(...A), yB = E.elevLocal(...B), top = WY() + 0.75; // 板の上面は水面から 0.75m（低い仮橋）。岸の端は地面の高さ
      return { A, ux: (B[0] - A[0]) / L, uz: (B[1] - A[1]) / L, L, w: d.w, T: 0, yAt: (t) => Math.max(yA + (yB - yA) * t, top) }; });
    return { name: k.name, banks: k.banks, P, cum, L: cum.at(-1), decks, seasons: k.seasons || [], groups: k.groups || 8, wet: null, shore: null };
  });
  // 水の中か・岸までの距離（道筋に沿って 1m ごと）。E.isWaterAt は ground.js が作るので、使うときに初めて計算する
  const prep = (K) => { if (K.wet) return; const n = Math.ceil(K.L) + 1; K.wet = new Uint8Array(n); K.shore = new Float32Array(n);
    for (let i = 0; i < n; i++) { const p = at(K, i).p; K.wet[i] = E.isWaterAt(p[0], p[1]) ? 1 : 0; }
    let d = 1e9; for (let i = 0; i < n; i++) { d = K.wet[i] ? d + 1 : 0; K.shore[i] = d; }
    d = 1e9; for (let i = n - 1; i >= 0; i--) { d = K.wet[i] ? d + 1 : 0; K.shore[i] = Math.min(K.shore[i], d); }
    // 流れ（水の中の区間 [a, b]。道筋の上の m）
    K.spans = []; for (let i = 0; i < n; i++) if (K.wet[i] && (i === 0 || !K.wet[i - 1])) { let j = i; while (j + 1 < n && K.wet[j + 1]) j++; K.spans.push([i, j]); } };
  // 道筋の上の距離 s の点と向き
  function at(K, s) { s = Math.max(0, Math.min(K.L, s)); let i = 1; while (i < K.cum.length - 1 && K.cum[i] < s) i++;
    const a = K.P[i - 1], b = K.P[i], l = K.cum[i] - K.cum[i - 1] || 1, t = (s - K.cum[i - 1]) / l;
    return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; }
  // 点 (x, z) に近い道筋の上の距離と、道筋からの離れ
  function nearest(K, x, z) { let best = { s: 0, d: 1e9 };
    for (let i = 1; i < K.P.length; i++) { const a = K.P[i - 1], b = K.P[i], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
      const d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); if (d < best.d) best = { s: K.cum[i - 1] + (K.cum[i] - K.cum[i - 1]) * t, d }; }
    return best; }
  const bridgeOn = (K) => K.seasons.includes(season);
  const deckOf = (x, z) => { for (const K of list) { if (!bridgeOn(K)) continue; for (const d of K.decks) { const dx = x - d.A[0], dz = z - d.A[1], t = (dx * d.ux + dz * d.uz) / d.L, s = -dx * d.uz + dz * d.ux;
    if (t >= 0 && t <= 1 && Math.abs(s) <= d.w / 2) return d.yAt(t) + 0.04; } } return null; };

  // 道筋の上の距離 s の所から、仮橋の板のまん中までの横のずれ（m。＋は道筋の向きの右）。橋の上でなければ 0。道筋は少し曲がり、橋はまっすぐなので、中ほどで 2m ほどずれる（2026-12-22。Godot の fune.gd と同じ）
  const deckOff = (K, s) => { if (!bridgeOn(K)) return 0; const o = at(K, s);
    for (const d of K.decks) { const dx = o.p[0] - d.A[0], dz = o.p[1] - d.A[1], t = (dx * d.ux + dz * d.uz) / d.L, sd = -dx * d.uz + dz * d.ux;
      if (t >= 0 && t <= 1 && Math.abs(sd) < 5) return -sd * (o.t[1] * d.uz + o.t[0] * d.ux); } return 0; };

  // 人足の足もとの高さ（道筋の上の距離 s）：仮橋の季節は板の上か地面、それ以外で水の中は、岸から離れるほど深く（股〜腰の深さまで。川底の形は持たないので、深さは推定）
  function footY(K, s, wading) { prep(K); const o = at(K, s), p = o.p;
    if (!wading) { const k = deckOff(K, s), y = deckOf(p[0] - o.t[1] * k, p[1] + o.t[0] * k); return y ?? E.elevLocal(...p); }
    const i = Math.max(0, Math.min(K.wet.length - 1, Math.round(s)));
    return K.wet[i] ? WY() - Math.min(0.85, 0.2 + K.shore[i] * 0.06) : E.elevLocal(...p); }

  // ---------- 仮橋（板の橋。杭の上に板を渡し、手すりはない） ----------
  // 近くは Blender の仮橋（mizu の karibashi_ita を 1m ずつ板の傾きに沿わせ、杭 hashira_karibashi_L/R を今と同じ 2.4m ごと）に差しかえる（4.7-08。仮橋ごと。town.js の staticMerger）
  function buildKaribashi(scene) {
    grp = new THREE.Group(); grp.name = "仮橋"; const merger = E.Town.staticMerger(undefined, grp);
    const wood = lam(0x8f7454), dark = lam(0x5a4632), plank = E.Tex?.tex?.("T005");
    const deckMat = plank ? new THREE.MeshLambertMaterial({ map: plank, color: 0xd9c8aa }) : wood;
    for (const K of list) for (const d of K.decks) {
      const g = new THREE.Group(), N = Math.max(4, Math.round(d.L / 2)), yaw = Math.atan2(d.ux, d.uz), posts = [];
      for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N, y0 = d.yAt(t0), y1 = d.yAt(t1), seg = d.L / N;
        const m = new THREE.Mesh(new THREE.BoxGeometry(d.w, 0.08, Math.hypot(seg, y1 - y0) + 0.02), deckMat);
        m.position.set(d.A[0] + d.ux * d.L * (t0 + t1) / 2, (y0 + y1) / 2 - 0.04, d.A[1] + d.uz * d.L * (t0 + t1) / 2);
        m.rotation.order = "YXZ"; m.rotation.y = yaw; m.rotation.x = -Math.atan2(y1 - y0, seg); m.receiveShadow = true; m.castShadow = true; g.add(m); }
      // 杭と横木：2.4m ごと。川底（水面の 1m 下）から板の下まで
      for (let s = 1.2; s < d.L - 1; s += 2.4) { const t = s / d.L, y = d.yAt(t), cx = d.A[0] + d.ux * s, cz = d.A[1] + d.uz * s, bot = Math.min(E.elevLocal(cx, cz), WY() - 1);
        if (y - bot < 0.3) continue; posts.push([cx, y, cz, bot]);
        for (const sd of [-1, 1]) { const px = cx - d.uz * sd * (d.w / 2 - 0.1), pz = cz + d.ux * sd * (d.w / 2 - 0.1), h = y - 0.08 - bot + 0.25;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, h, 6), dark); post.position.set(px, bot + h / 2 - 0.05, pz); g.add(post); }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(d.w + 0.3, 0.1, 0.12), dark); beam.position.set(cx, y - 0.2, cz); beam.rotation.y = yaw; g.add(beam); }
      // 近くの形：板は 1m ずつ（その区切りの両端の高さで傾ける）。杭は板の下（上の端 y−0.17）から川底まで
      const near = () => { const M = new THREE.Group(), [n, l] = E.Models.split(d.L, 1), sx = d.w / 1.2;
        for (let i = 0; i < n; i++) { const t0 = (l * i) / d.L, t1 = (l * (i + 1)) / d.L, y0 = d.yAt(t0), y1 = d.yAt(t1);
          M.add(E.Models.place("mizu", { only: ["karibashi_ita"], x: d.A[0] + d.ux * l * i, y: y0, z: d.A[1] + d.uz * l * i, ry: yaw, rx: -Math.atan2(y1 - y0, l), sx, sz: Math.hypot(l, y1 - y0) + 0.02 })); }
        for (const [cx, y, cz, bot] of posts) M.add(E.Models.place("mizu", { only: ["hashira_karibashi_*"], x: cx, y, z: cz, ry: yaw, sx, pivot: [0, 0, 0.5], ground: () => bot }));
        return M; };
      merger.add(new THREE.Group().add(E.Models.swap(g, ["mizu"], near, 80)));
      const c = [d.A[0] + d.ux * d.L / 2, d.A[1] + d.uz * d.L / 2];
      E.Kaido?.glossaryItems.push({ it: { type: "fac", x: c[0], z: c[1], r: d.L / 2, top: 1.2, y: d.yAt(0.5), info: { term: "仮橋", sub: K.name }, when: () => bridgeOn(K) }, xs: [c[0] - d.L / 2, c[0] + d.L / 2], zs: [c[1] - d.L / 2, c[1] + d.L / 2] });
    }
    grp.add(merger.finish("仮橋の板と杭"));
    scene.add(grp);
  }

  // ---------- 案内の箱と、運ばれて渡る ----------
  // 流れ（道筋の上の水の中の区間 a〜b。prep で作る K.spans）ごとに渡す。水ぎわの 15m 内（道筋から 8m 内）にいるときだけ案内を出し、
  // その流れの向こうの水ぎわの 4m 先まで運ぶ。向きは、どちらの水ぎわにいるかで決まる（a の側なら +、b の側なら −）。中洲の上は自分で歩く
  const NEAR = 15, LAT = 8, OUT = 4;
  const LANE = 1.4, PLAYER_LANE = 2.8; // 右側通行：人足の組は道筋から進む向きの右へ 1.4m、足軽を運ぶ人足はその外の 2.8m（people.js も使う）
  function show(o) {
    if (!box) return;
    const key = o ? o.kind + (o.K?.name || "") + (o.to ?? "") : null; if (key === shown) return; shown = key;
    if (!o) { box.hidden = true; return; }
    box.querySelector(".where").textContent = o.K.name;
    box.querySelector(".msg").textContent = o.kind === "ask"
      ? `橋も舟もない川です。川越し人足の肩車で、この流れの向こう（${o.to}）まで渡してもらえます。自分で川へ入ることはできません。`
      : `川越し人足の肩車で渡っています（${o.to}へ）。見回すことはできます。`;
    box.querySelector(".go").hidden = o.kind !== "ask";
    box.querySelector(".go").textContent = "渡してもらう" + (window.EDO_DEV?.key("（Enter）") ?? "（Enter）");
    box.querySelector(".back").hidden = o.kind !== "ride";
    box.hidden = false;
  }
  let ask = null;
  const hide = () => { shown = null; if (box) box.hidden = true; }; // 案内の箱を隠す（show(null) は前と同じなら何もしないので、運ぶのをやめたときはこちら）
  // 流れの向こうの名：いちばん端の流れを渡ると岸の村（banks）、そうでなければ中洲
  const farName = (K, i, dir) => { const last = dir > 0 ? i === K.spans.length - 1 : i === 0; if (!last) return "中洲";
    if (K.banks) return K.banks[dir > 0 ? 1 : 0]; const p = at(K, dir > 0 ? K.L : 0).p; return E.Walk.townAt(p[0], p[1]) || "向こう岸"; };
  // 点 (x, z) で渡してもらえるか：{ K, i（流れの番号）, dir, s（今の道筋の上の距離） }
  function askAt(x, z) {
    let best = null;
    for (const K of list) { if (bridgeOn(K)) continue; prep(K); const n = nearest(K, x, z); if (n.d > LAT) continue;
      K.spans.forEach(([a, b], i) => {
        if (n.s > a - NEAR && n.s <= a + 1) { const d = a - n.s; if (!best || d < best.d) best = { K, i, dir: 1, s: Math.min(n.s, a - 1), d }; }
        if (n.s >= b - 1 && n.s < b + NEAR) { const d = n.s - b; if (!best || d < best.d) best = { K, i, dir: -1, s: Math.max(n.s, b + 1), d }; } }); }
    return best;
  }
  function start(o = ask) {
    if (!o || riding) return; const K = o.K, [a, b] = K.spans[o.i];
    riding = { K, s: o.s, s0: o.s, s1: o.dir > 0 ? Math.min(K.L, b + OUT) : Math.max(0, a - OUT), dir: o.dir, to: farName(K, o.i, o.dir), x: 0, z: 0, y: 0, yaw: 0, eye: 0, t: 0 };
    step(0); show({ kind: "ride", K, to: riding.to });
  }
  // 下ろす：道筋の s の所から、向き dir の先 3〜12m（立てなければ少し手前）に立たせる
  function putDown(K, s, dir) { const end = at(K, s), v = [end.t[0] * dir, end.t[1] * dir];
    for (const d of [0, 2, 4, 7, 10, -2]) { const p = [end.p[0] + v[0] * d, end.p[1] + v[1] * d]; if (E.Walk.canStand(...p)) { E.Walk.enter(p, v); return; } } }
  function finish() { const r = riding; riding = null; putDown(r.K, r.s1, r.dir); hide(); }
  // やめて元の岸へ戻る：乗った所に下ろし、川の方を向く
  function back() { const r = riding; if (!r) return; riding = null; putDown(r.K, r.s0, r.dir); hide(); }
  function step(dt) { const r = riding, K = r.K, sp = E.Kachi.wetAt(K, r.s) ? 0.55 : 0.95; // 水の中はゆっくり
    r.s += r.dir * sp * Math.min(dt, 0.1); r.t += dt;
    if ((r.s - r.s1) * r.dir >= 0) { r.s = r.s1; finish(); return; }
    // 右側通行の外側（人足の組より外の、進む向きの右へ PLAYER_LANE m。向こうから来た組・同じ向きの組と重ならないように。2026-12-05）
    const o = at(K, r.s), off = r.dir * PLAYER_LANE; r.x = o.p[0] - o.t[1] * off; r.z = o.p[1] + o.t[0] * off; r.y = footY(K, r.s, true); r.yaw = Math.atan2(o.t[0] * r.dir, o.t[1] * r.dir);
    r.eye = r.y + 2.2 + Math.abs(Math.sin(r.t * 3.3)) * 0.05; } // 人足の肩（1.35m）に座った目の高さ

  E.Kachi = {
    get list() { return list; }, at, footY, deckOff, nearest, LANE,
    get _grp() { return grp; }, // 仮橋の組（Godot へ書き出すとき。6.6-06）
    spansOf: (K) => { prep(K); return K.spans; }, // 流れ（水の中の区間）。people.js の組の行き来の範囲
    wetAt: (K, s) => { prep(K); return K.wet[Math.max(0, Math.min(K.wet.length - 1, Math.round(s)))] === 1; },
    get riding() { return riding; },
    get season() { return season; },
    bridgeOn,
    onDeck: (x, z) => deckOf(x, z) !== null,
    deckY: deckOf,
    setSeason(sn) { const before = E.Walk?.active ? E.Walk.position : null, wasOn = before && deckOf(before[0], before[2]) !== null;
      season = sn; if (grp) grp.visible = list.some((K) => bridgeOn(K)); if (riding && bridgeOn(riding.K)) finish();
      // 仮橋の上にいるときに仮橋のない季節へ変えたら、近いほうの岸（仮橋の端の 2m 外）へ下ろす
      if (wasOn && deckOf(before[0], before[2]) === null) for (const K of list) for (const d of K.decks) { const dx = before[0] - d.A[0], dz = before[2] - d.A[1], t = (dx * d.ux + dz * d.uz) / d.L; if (t < -0.05 || t > 1.05 || Math.abs(-dx * d.uz + dz * d.ux) > d.w) continue;
        const e = t < 0.5 ? -2 : d.L + 2, p = [d.A[0] + d.ux * e, d.A[1] + d.uz * e]; E.Walk.enter(p, t < 0.5 ? [-d.ux, -d.uz] : [d.ux, d.uz]); return; } },
    build(scene, el) {
      list = make(); if (!list.length) return null;
      box = el; buildKaribashi(scene); this.setSeason(E.Season?.current || season);
      if (!box.querySelector(".back")) { const b = document.createElement("button"); b.className = "back"; b.textContent = "やめて元の岸へ戻る"; b.hidden = true; box.append(b); }
      box.querySelector(".go").addEventListener("click", () => start());
      box.querySelector(".back").addEventListener("click", back);
      window.addEventListener("keydown", (e) => { if (e.key === "Enter" && ask && !riding && E.Walk.active) { e.preventDefault(); e.stopImmediatePropagation(); start(); } }, true);
      return { decks: list.reduce((n, K) => n + K.decks.length, 0) };
    },
    // 毎コマ（Walk.update より前）：水ぎわにいれば「渡してもらう」を出す。運ばれているときは、人足の位置と目の高さを進める
    update(dt) {
      if (!list.length) return;
      if (riding) {
        if (!E.Walk.active) { riding = null; hide(); return; } // 視点を変えたら（歩くのをやめたら）運ぶのもやめる
        step(dt); return;
      }
      ask = null;
      // 確認用：#walkat= の所が季節の仮橋の上のとき、季節が決まってから歩き始めをやり直す（main.js では季節より先に歩き始めるため）
      if (!this._walkRetry) { this._walkRetry = true; const wm = location.hash.match(/walkat=([-\d._]+)/); if (wm && !E.Walk.active) { const v = wm[1].split("_").map(Number); E.Walk.enter([v[0], v[1]], [v[2], v[3]]); } }
      // 確認用：URL の末尾の ,ride=0.5 で、歩き始めたら道筋のその割合の所（いちばん近い流れの中）で運ばれている状態にする（画面なしで目線を撮るため）
      const rm = !this._rideDone && location.hash.match(/,ride=([\d.]+)/);
      if (rm && E.Walk.active) { this._rideDone = true; const K = list[0]; prep(K); const s = K.L * +rm[1];
        let i = 0; K.spans.forEach(([a, b], k) => { if (Math.abs((a + b) / 2 - s) < Math.abs((K.spans[i][0] + K.spans[i][1]) / 2 - s)) i = k; });
        start({ K, i, dir: 1, s: K.spans[i][0] - 1 }); riding.s = Math.max(riding.s, Math.min(s, K.spans[i][1])); return; }
      if (E.Walk.active) { const [x, , z] = E.Walk.position; ask = askAt(x, z); }
      show(ask ? { kind: "ask", K: ask.K, to: farName(ask.K, ask.i, ask.dir) } : null);
    },
  };
  E.buildKachi = (scene) => E.Kachi.build(scene, document.getElementById("kachi"));
})();
