// 渡し舟に乗って川を渡る（4.4-01。川崎宿の六郷の渡し・馬入の渡し）。
// 渡し場（施設 watashiba。tools/build_scene.mjs の rivers[].ferry が両岸に置く）の板の桟橋は歩ける（walk.js が piers を使う）。
// 渡し場（桟橋の上と、その岸の手前 15m）にいると、渡し舟（boats.js の initFerries。両岸で 30 秒止まって客を乗せ、向こう岸へ渡る、をくり返す）が着いていれば
// 「渡し舟に乗る（Enter）」を出す。乗ると、舟の横木に腰掛けた目の高さで、舟と一緒に向こう岸へ渡り、着いたら向こうの桟橋の先に下りる。
// 乗ると舟は 5 秒ほどで出る。舟が出るまでは「降りる」で桟橋に戻れる。見回すことはできる。視点を変える（歩くのをやめる）と、乗るのもやめる。
// 舟が来ていないときは、次の舟が着くまでのおよその秒と「次の舟に乗る」を出し、押すと舟が着いたときに乗る。馬船（umabune）は馬を渡す舟なので、足軽は乗らない
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const ENTER = () => window.EDO_DEV?.key("（Enter）") ?? "（Enter）"; // 指の画面では、キーの名を出さない（7.5-01）
  const SEAT = { rz: 1.25, rx: 0.6, eye: 1.3 }; // 足軽の席（右の前から2つ目の横木。people.js があけておく）と、腰掛けた目の高さ（舟の水面の高さから）
  // 案内を出す所：桟橋の上と、桟橋の岸の端から陸へ BACK m まで（桟橋の筋から横へ SIDE m 内）。前は桟橋の先 4m 内だけで、渡し場に来ても案内が出なかった（2026-11-20 ユーザーの指摘）
  const BACK = 15, SIDE = 10;
  let piers = null, box = null, shown = null, ask = null, riding = null, pending = null; // pending：「次の舟に乗る」を押して待っている桟橋

  // 桟橋：渡し場の施設の向き（bearing。-z が川）から、岸の端 root・川の先 tip・向き u（川へ）・幅 w・板の上面の高さ y
  function makePiers() {
    piers = [];
    for (const f of D.facilities.features) { const p = f.properties; if (p.kind !== "watashiba") continue;
      const [cx, cz] = E.toLocal(...f.geometry.coordinates), rot = -(p.bearing || 0) * Math.PI / 180, cs = Math.cos(rot), sn = Math.sin(rot);
      const W = (lx, lz) => [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs], L = p.pier_m || 10; // 部品の座標 → 3D の座標（town.js の置き方と同じ）
      const y = E.elevLocal(cx, cz) + Math.max(0.12, (p.water_y ?? -1.1) + 0.75) + 0.05; // shuku.js の watashiba の板の上面
      const root = W(0, 2.5), tip = W(0, -L), l = Math.hypot(tip[0] - root[0], tip[1] - root[1]);
      piers.push({ name: p.name, ferry: p.ferry, cx, cz, rot, L, w: 2.4, y, root, tip, u: [(tip[0] - root[0]) / l, (tip[1] - root[1]) / l], len: l, bank: null, F: null });
    }
    return piers;
  }
  // どの渡し（boats.js の ferries）の、どちらの岸（0＝a・1＝b）の桟橋か：桟橋の先に近い舟着きのほう。舟は walk.js が桟橋を読んだあとに出るので、init で結ぶ
  function link() { for (const P of pierList()) { let best = Infinity;
    for (const F of E.Boats?.ferries || []) for (const [k, q] of [[0, F.A], [1, F.B]]) { const d = Math.hypot(q[0] - P.tip[0], q[1] - P.tip[1]); if (d < best && d < 40) { best = d; P.F = F; P.bank = k; } } } }
  const pierList = () => piers || makePiers();
  // 点 (x, z) の桟橋（板の上）と、桟橋の上の位置 t（0＝岸の端・1＝川の先）
  function pierAt(x, z) {
    for (const P of pierList()) { const dx = x - P.root[0], dz = z - P.root[1], t = (dx * P.u[0] + dz * P.u[1]) / P.len, s = -dx * P.u[1] + dz * P.u[0];
      if (t >= 0 && t <= 1 && Math.abs(s) <= P.w / 2) return { P, t }; }
    return null;
  }
  // 舟の上の席の位置（people.js の ride と同じ置き方。舟の向き yaw、右手が +rx）
  const seatOf = (b) => { const sy = Math.sin(b.yaw), cy = Math.cos(b.yaw); return [b.x + sy * SEAT.rz + cy * SEAT.rx, b.z + cy * SEAT.rz - sy * SEAT.rx]; };
  const runs = (b) => b.g.visible; // 夜は1艘目の渡し舟だけ出ている（boats.js）

  // ---------- 案内の箱 ----------
  function show(o) {
    if (!box) return;
    const key = o ? o.kind + (o.P?.name || "") + (pending ? "p" : "") + (o.kind === "wait" ? Math.ceil(o.eta / 5) + (o.uma ? "u" : "") : o.kind === "aboard" ? Math.ceil(riding.b.dockLeft) : "") : null; if (key === shown) return; shown = key;
    if (!o) { box.hidden = true; return; }
    const far = (P) => { const Q = pierList().find((v) => v.F === P.F && v.bank !== P.bank); return Q ? Q.name : "向こう岸"; };
    box.querySelector(".where").textContent = o.P.name;
    box.querySelector(".msg").textContent = o.kind === "board" ? `渡し舟が着いています。乗ると、向こう岸（${far(o.P)}）まで渡ります。`
      : o.kind === "wait" ? (o.uma ? "着いているのは馬を渡す馬船です。" : "渡し舟は向こう岸か、川の上です。") + `次の渡し舟が着くまで、あと${Math.max(5, Math.ceil(o.eta / 5) * 5)}秒ほど。` + (pending ? "舟が着いたら乗ります。" : "")
      : o.kind === "aboard" ? `渡し舟に乗りました。舟が出るまで、あと${Math.max(1, Math.ceil(riding.b.dockLeft))}秒ほど。見回すことはできます。`
      : `渡し舟で${far(riding.P)}へ渡っています。見回すことはできます。`;
    box.querySelector(".go").hidden = !(o.kind === "board" || (o.kind === "wait" && !pending));
    box.querySelector(".go").textContent = o.kind === "board" ? ("渡し舟に乗る" + ENTER()) : ("次の舟に乗る" + ENTER());
    box.querySelector(".back").hidden = o.kind !== "aboard";
    box.hidden = false;
  }
  const hide = () => { shown = null; if (box) box.hidden = true; };

  // ---------- 乗る・渡る・下りる ----------
  function board(o = ask) {
    if (!o || riding) return;
    if (o.kind === "wait") { pending = o.P; shown = null; show(o); return; } // 舟が来ていない：着いたら乗る
    if (o.kind !== "board") return; pending = null;
    // 乗ったら、舟は 5 秒ほどで出る（着いたばかりの舟だと 30 秒待つことになり、進まないように見えたため。2026-11-20 ユーザーの指摘）。その渡しの舟を全部同じだけ進めて、舟どうしの間合いは崩さない
    if (o.b.dockLeft > 5) { const d = o.b.dockLeft - 5; for (const v of o.P.F.boats) v.t += d; E.Boats.update(0); o.b.dyaw = 0; } // 飛ばした分の向きの変わりは、見る向きに足さない（足軽は桟橋から川の方を向いている）
    riding = { b: o.b, P: o.P, from: o.P.bank, x: 0, z: 0, eye: 0, dyaw: 0, sailed: false };
    follow(); show({ kind: "aboard", P: o.P });
  }
  function follow() { const r = riding, b = r.b, [x, z] = seatOf(b); r.x = x; r.z = z; r.eye = b.y + SEAT.eye + Math.sin(b.t * 1.3) * 0.02; r.dyaw += b.dyaw || 0; }
  // 桟橋の先から岸へ 1.5m の所に、岸の方を向いて下ろす（立てなければ少しずつ岸へ）
  function putOn(P) { const v = [-P.u[0], -P.u[1]];
    for (const d of [1.5, 3, 4.5, 6, 8]) { const p = [P.tip[0] + v[0] * d, P.tip[1] + v[1] * d]; if (E.Walk.canStand(...p)) { E.Walk.enter(p, v); return; } } }
  function getOff() { const r = riding; if (!r) return; riding = null; putOn(r.P); hide(); }        // 舟が出る前に降りる：乗った桟橋へ
  function arrive() { const r = riding, Q = pierList().find((v) => v.F === r.P.F && v.bank !== r.from); riding = null; hide(); if (Q) putOn(Q); }

  // 渡し場にいるか：桟橋の筋（岸の端から陸へ BACK m 〜 川の先）から横へ SIDE m 内。いちばん近い桟橋
  function landingAt(x, z) {
    let best = null;
    for (const P of pierList()) { if (!P.F) continue; const dx = x - P.root[0], dz = z - P.root[1], a = dx * P.u[0] + dz * P.u[1], s = Math.abs(-dx * P.u[1] + dz * P.u[0]);
      if (a < -BACK || a > P.len + 1 || s > SIDE) continue; const d = s + Math.max(0, -a) * 0.3; if (!best || d < best.d) best = { P, d }; }
    return best;
  }
  // 渡し場にいるときの案内：着いている渡し舟（出るまで 3 秒より長い）があれば乗れる。なければ次に着く舟までの秒（「次の舟に乗る」で、着いたら乗る）
  function askAt(x, z) {
    const h = landingAt(x, z); if (!h) return null;
    const boats = h.P.F.boats.filter((b) => b.kind === "watashi" && runs(b));
    const here = boats.filter((b) => b.dock === h.P.bank && b.dockLeft > 3).sort((a, b) => b.dockLeft - a.dockLeft)[0];
    if (here) return { kind: "board", P: h.P, b: here };
    const eta = Math.min(...boats.map((b) => E.Boats.etaTo(b, h.P.bank)));
    const uma = h.P.F.boats.some((b) => b.kind === "umabune" && runs(b) && b.dock === h.P.bank);
    return Number.isFinite(eta) ? { kind: "wait", P: h.P, eta, uma } : null;
  }

  // 乗っている間の1コマ：舟の上の席へ。舟が出たら「渡っている」、向こう岸に着いたら下りる
  function rideStep() {
    if (!E.Walk.active) { riding = null; hide(); return; } // 視点を変えたら（歩くのをやめたら）乗るのもやめる
    const b = riding.b; follow();
    if (b.dock === null) riding.sailed = true;
    if (riding.sailed && b.dock !== null) { arrive(); return; } // 向こう岸に着いた（向きを変え始める前に下りる）
    show({ kind: riding.sailed ? "sail" : "aboard", P: riding.P });
  }

  E.Watashi = {
    get riding() { return riding; },
    // 歩ける桟橋（walk.js）：[{ root, u, len, w, y, cx, cz, rot, L }]
    get piers() { return pierList(); },
    deckY(x, z) { const h = pierAt(x, z); return h ? h.P.y : null; },
    onPier: (x, z) => pierAt(x, z) !== null,
    init(el) {
      if (!pierList().length || !el) return 0;
      box = el; link();
      if (!box.querySelector(".back")) { const b = document.createElement("button"); b.className = "back"; b.textContent = "降りる（舟が出る前）"; b.hidden = true; box.append(b); }
      box.querySelector(".go").addEventListener("click", () => board());
      box.querySelector(".back").addEventListener("click", getOff);
      window.addEventListener("keydown", (e) => { if (e.key === "Enter" && (ask?.kind === "board" || (ask?.kind === "wait" && !pending)) && !riding && E.Walk.active) { e.preventDefault(); e.stopImmediatePropagation(); board(); } }, true);
      return pierList().length;
    },
    // 毎コマ（Walk.update より前）
    update() {
      if (!box) return;
      if (riding) {
        // 確認用：URL の末尾の ,sim=100 で、乗っている間は1コマごとに舟を 0.1 秒きざみで 100 回進める（画面なしの確認はコマが少ないので、乗ってから下りるまでを本物の手順で早回しする）
        const sim = +(location.hash.match(/,sim=(\d+)/)?.[1] || 0);
        for (let i = 0; i < sim && riding; i++) { E.Boats.update(0.1); rideStep(); }
        if (riding) rideStep();
        return;
      }
      ask = null;
      // 確認用：URL の末尾の ,ferry=0.5 で、歩き始めたら最初の渡しの1艘目の渡し舟に乗り、渡る道のその割合の所にいる状態にする（画面なしで舟の上の目線を撮るため）
      const fm = !this._ferryDone && location.hash.match(/,ferry=([\d.]+)/);
      if (fm && E.Walk.active) { this._ferryDone = true; const F = E.Boats.ferries[0], b = F?.boats.find((v) => v.kind === "watashi"); if (b) {
        const Fe = b.ferry, T = 2 * (Fe.wait + Fe.cross), want = Fe.wait + Fe.cross * Math.min(0.99, +fm[1]); // 往き（a→b）のその割合の時刻
        const dt = ((want - Fe.offset - b.t) % T + T) % T; for (const o of F.boats) o.t += dt; E.Boats.update(0); // その渡しの舟を全部同じだけ進める（舟どうしの間合いを崩さない）
        const P = pierList().find((v) => v.F === F && v.bank === 0);
        b.dyaw = 0; riding = { b, P, from: 0, x: 0, z: 0, eye: 0, dyaw: 0, sailed: true }; follow(); show({ kind: "sail", P }); return; } }
      if (E.Walk.active) { const [x, , z] = E.Walk.position; ask = askAt(x, z); }
      if (pending && ask?.P !== pending) pending = null; // 渡し場を離れたら、待つのをやめる
      if (pending && ask?.kind === "board") { pending = null; board(); return; } // 待っていた舟が着いた
      // 確認用：URL の末尾の ,board で、桟橋の先で舟が着いていれば乗る（「渡し舟に乗る」を押したのと同じ）
      if (ask?.kind === "board" && location.hash.includes(",board") && !this._boardDone) { this._boardDone = true; board(); return; }
      show(ask);
    },
  };
})();
