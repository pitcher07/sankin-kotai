// 橋（反りのある木橋）。両岸の地面の高さを結び、中央を持ち上げる。
// 近くは Blender の橋（hashi の橋板・欄干を 1m ずつ反りに沿って傾けて並べ、両端に親柱と擬宝珠、今と同じ所に橋脚の杭と貫）に差しかえる（4.7-08。橋ごと。town.js の staticMerger）
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const WOOD = 0x8a6a48, WOOD_DARK = 0x5e4630;

  function bridge(f) {
    const c = f.geometry.coordinates, a = E.toLocal(...c[0]), b = E.toLocal(...c[c.length - 1]);
    const dx = b[0] - a[0], dz = b[1] - a[1], len0 = Math.hypot(dx, dz), ux = dx / len0, uz = dz / len0;
    const EXT = 3; // 岸に少しかける
    const A = [a[0] - ux * EXT, a[1] - uz * EXT], L = len0 + EXT * 2;
    const w = Math.max(3, f.properties.width_m * 0.8);
    const yA = E.elevLocal(...A), yB = E.elevLocal(A[0] + ux * L, A[1] + uz * L);
    const rise = Math.min(2.5, L * 0.06); // 反りの高さ
    const bedY = f.properties.bed_y ?? E.WATER_LEVEL - 1.8; // 橋脚の足もと。bed_y：内陸の川（場所ごとの高さの水面。sawa.js）の川床（三島宿の新町橋。7.2-05）
    const g = new THREE.Group();
    const N = Math.max(6, Math.round(L / 2));
    // 橋板の中心の高さ。両端で橋板の上面が地面と同じ高さになるよう、板の半分の厚み(0.175m)だけ下げる（たもとに段差を作らない）
    const yAt = (t) => yA + (yB - yA) * t + rise * Math.sin(Math.PI * t) - 0.175;
    const { matD } = mats();
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N, y0 = yAt(t0), y1 = yAt(t1), seg = L / N;
      // 区間の中心と傾き（欄干・橋脚の位置決め用。橋板そのものは下で1枚の形として作る）
      const deck = new THREE.Object3D();
      deck.position.set(A[0] + ux * L * (t0 + t1) / 2, (y0 + y1) / 2, A[1] + uz * L * (t0 + t1) / 2);
      deck.rotation.order = "YZX";
      deck.rotation.y = -Math.atan2(uz, ux);
      deck.rotation.z = Math.atan2(y1 - y0, seg);
      // 欄干（両側）
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(seg, y1 - y0) + 0.05, 0.12, 0.12), matD);
        rail.position.copy(deck.position); rail.position.y += 0.9;
        rail.position.x += -uz * s * (w / 2 - 0.1); rail.position.z += ux * s * (w / 2 - 0.1);
        rail.rotation.copy(deck.rotation); g.add(rail);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.14), matD);
        post.position.set(deck.position.x - uz * s * (w / 2 - 0.1), deck.position.y + 0.45, deck.position.z + ux * s * (w / 2 - 0.1));
        g.add(post);
      }
      // 橋脚（水の上の部分だけ、数か所）
      if (i % 3 === 1 && t0 > 0.15 && t1 < 0.85) for (const s of [-1, 1]) {
        const h = deck.position.y - bedY;
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, h, 6), matD);
        pier.position.set(deck.position.x - uz * s * (w / 2 - 0.5), deck.position.y - h / 2, deck.position.z + ux * s * (w / 2 - 0.5));
        g.add(pier);
      }
    }
    // 橋板：反りに沿ったなめらかな1枚の形（上面・両側面・下面）。継ぎ目の段差をなくす
    const M = N * 3, T = 0.175, px = -uz * w / 2, pz = ux * w / 2, v = [], uv = [];
    const P = (t, side, dy) => [A[0] + ux * L * t + px * side, yAt(t) + dy, A[1] + uz * L * t + pz * side];
    // UVはメートル（u＝橋の長さ方向、v＝幅または厚み方向）。板壁の素材の縦の板目が、橋を横切る敷板になる
    const quad = (a, b, c, d, ua, ub, uc, ud) => { v.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud); };
    for (let i = 0; i < M; i++) {
      const t0 = i / M, t1 = (i + 1) / M, s0 = t0 * L, s1 = t1 * L, hw = w / 2;
      quad(P(t0, -1, T), P(t0, 1, T), P(t1, 1, T), P(t1, -1, T), [s0, -hw], [s0, hw], [s1, hw], [s1, -hw]);     // 上面
      quad(P(t0, -1, -T), P(t1, -1, -T), P(t1, 1, -T), P(t0, 1, -T), [s0, -hw], [s1, -hw], [s1, hw], [s0, hw]); // 下面
      quad(P(t0, 1, T), P(t0, 1, -T), P(t1, 1, -T), P(t1, 1, T), [s0, T], [s0, -T], [s1, -T], [s1, T]);         // 側面
      quad(P(t0, -1, -T), P(t0, -1, T), P(t1, -1, T), P(t1, -1, -T), [s0, -T], [s0, T], [s1, T], [s1, -T]);     // 側面
    }
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    dg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); dg.computeVertexNormals();
    const deckMesh = new THREE.Mesh(dg, mats().deck);
    deckMesh.castShadow = true; deckMesh.receiveShadow = true; g.add(deckMesh);

    // 近くの形
    const piers = []; for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N; if (i % 3 === 1 && t0 > 0.15 && t1 < 0.85) piers.push((t0 + t1) / 2); }
    // 近くの形は、置く物ごとの関数の並びを 8 個ずつの仕事にして返す（長い橋で1コマが止まらないように）
    const near = () => { const M = [], P = E.Models.place, ry = Math.atan2(ux, uz), [n, l] = E.Models.split(L, 1), top = (t) => yAt(t) + 0.175, at = (t, s, o) => [A[0] + ux * L * t - uz * s * o, A[1] + uz * L * t + ux * s * o];
      for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, y0 = top(t0), y1 = top(t1), rx = -Math.atan2(y1 - y0, l), sz = Math.hypot(l, y1 - y0) + 0.02, p = at(t0, 0, 0);
        M.push(() => { const g = new THREE.Group(); g.add(P("hashi", { only: ["hashi_ita"], x: p[0], y: y0, z: p[1], ry, rx, sx: w, sz }));
          for (const s of [-1, 1]) { const q = at(t0, s, w / 2 - 0.1); g.add(P("hashi", { only: ["hashi_rankan"], x: q[0], y: y0, z: q[1], ry, rx, sz })); } return g; }); }
      for (const t of [0, 1]) for (const s of [-1, 1]) { const q = at(t, s, w / 2 - 0.1); M.push(() => P("hashi", { only: ["hashi_oyabashira"], x: q[0], y: top(t), z: q[1], ry })); }
      for (const t of piers) { const y = top(t) - 0.5, c = at(t, 0, 0), bed = () => bedY;
        M.push(() => P("hashi", { only: ["hashi_kyaku_nuki"], x: c[0], y, z: c[1], ry, sx: (w / 2 - 0.5) / 1.0 }));
        for (const s of [-1, 1]) { const q = at(t, s, w / 2 - 0.5), nm = s < 0 ? "hashira_kyaku_L" : "hashira_kyaku_R"; M.push(() => P("hashi", { only: [nm], x: q[0], y, z: q[1], ry, pivot: [s < 0 ? -1.0 : 1.0, 0, 0], ground: bed })); } }
      return E.Models.chunks(M, 8); };
    E.Models.swap(g, ["hashi"], near, 120);
    const mid = [A[0] + ux * L / 2, A[1] + uz * L / 2];
    Object.assign(g.userData, { kind: "bridge", name: f.properties.name, mid, top: yAt(0.5) + 0.175 });
    if (f.properties.name) E.bridgeInfo[f.properties.name] = { kind: "bridge", name: f.properties.name, mid, top: yAt(0.5) + 0.175 };
    E.bridgeDecks.push({ A, ux, uz, L, w, yAt, T }); // 歩くときの足場（walk.js）
    return g;
  }

  // 材質は全部の橋で共通にする（下で材質ごとに1つの形にまとめるため）
  let MATS = null;
  const mats = () => MATS || (MATS = { matD: new THREE.MeshLambertMaterial({ color: WOOD_DARK }),
    deck: (() => { const plank = E.Tex.tex("T005"); return new THREE.MeshLambertMaterial(plank ? { map: plank, color: 0xe2d4bc, side: THREE.DoubleSide } : { color: WOOD, side: THREE.DoubleSide }); })() });

  E.bridgeInfo = {}; // 名前 → { mid:[x,z], top:橋板の中央の高さ }
  E.bridgeDecks = []; // 橋板の帯（始点 A・向き u・長さ L・幅 w・高さの関数 yAt(t)・板の半分の厚み T）
  E.buildBridges = function (scene) {
    // 橋の部品（欄干・柱・橋脚・橋板）は、材質ごとに全部の橋をまとめて1つの形にする（4.6-06）。
    // 前は部品を1つずつ描いていて、橋の多い場面（京橋）では描く回数が1000回を超えていた
    // 4.7-08 から、遠くの形は町と同じまとめ方（town.js の staticMerger。近くの形を出している橋は印で隠す）
    const merger = E.Town.staticMerger();
    for (const f of D.bridges.features) merger.add(new THREE.Group().add(bridge(f)));
    return merger.finish("橋", scene);
  };
})();
