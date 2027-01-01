// 人と動物の往来（3.2）。簡単な形の人と犬が道に沿って歩き、交差点で曲がる。
// 同じ部品（頭・胴・腕・脚など）をまとめて描く（InstancedMesh）。色は1人ずつ変える。
// 種類：町人の男（尻端折りで脚が見える）・女（裾が長い）・振り売り（天秤棒に籠）・武士（羽織・袴・二本差し）。
// 通町は熈代勝覧のように人が多く、横町ほど少ない。夜は人通りを減らす（setHour）。
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  // 人の数。場面（data/scenes/）では scene.people に合わせ、立ち話・遊び・乗り物も同じ割合に減らす
  const PEOPLE = D.scene?.people ?? 1000, K = PEOPLE / 1000, DOGS = Math.max(2, Math.round(40 * K));
  const nOf = (n) => Math.max(K < 1 ? 1 : 0, Math.round(n * K));
  const WEIGHT = { main: 16, major: 3, street: 1.2, lane: 0.4 }; // 道の格ごとの人の多さ（長さあたり）
  // 街道の場面（宿場・道中。kaido の層がある）では、街道を行く人の多く（道中は8割5分・町の中は4割）を旅の人にする（4.4-05。江戸の町・切絵図の町の場面は前のまま）
  const KAIDO = !!D.kaido?.features?.length, onKaido = (r) => r.f.properties.name === "東海道"; // 街道（宿の中は main、道中は major の格。名前で見分ける）

  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

  // ---------- 道のつながり ----------
  const key = (p) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`; // 50cm 単位で端点を同じとみなす
  const roads = D.roads.features.map((f) => {
    const c = f.geometry.coordinates.map((v) => E.toLocal(...v)), cum = [0];
    for (let i = 1; i < c.length; i++) cum.push(cum[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]));
    return { f, c, cum, L: cum.at(-1), w: f.properties.width_m, grade: f.properties.grade, main: f.properties.name === "通町筋", median: f.properties.median_m || 0, decks: null }; // decks：道にかかる橋板（decksOf。初めて使うときに調べる）
  }).filter((r) => r.L > 2);
  const ends = new Map();
  roads.forEach((r) => { for (const [end, p] of [[0, r.c[0]], [1, r.c.at(-1)]]) { const k = key(p); (ends.get(k) || ends.set(k, []).get(k)).push({ r, end }); } });
  // 道の上の距離 s の点と、進む向き。点の並びは半分ずつ絞って探す（5.1-02。前は頭から順に探していて、街道のような点の多い長い道で重かった）
  const seg = (r, s) => { const cum = r.cum; let lo = 1, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m + 1; else hi = m; } return lo; };
  const at = (r, s) => {
    s = Math.max(0, Math.min(r.L, s));
    const i = seg(r, s), a = r.c[i - 1], b = r.c[i], l = r.cum[i] - r.cum[i - 1] || 1, t = (s - r.cum[i - 1]) / l;
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l };
  };
  // 毎コマ用：同じ入れ物 AT に書いて返す（毎回新しい入れ物を作らない。値はすぐに使う）
  const AT = { x: 0, z: 0, tx: 0, tz: 1 };
  const atQ = (r, s) => {
    s = Math.max(0, Math.min(r.L, s));
    const i = seg(r, s), a = r.c[i - 1], b = r.c[i], l = r.cum[i] - r.cum[i - 1] || 1, t = (s - r.cum[i - 1]) / l;
    AT.x = a[0] + (b[0] - a[0]) * t; AT.z = a[1] + (b[1] - a[1]) * t; AT.tx = (b[0] - a[0]) / l; AT.tz = (b[1] - a[1]) / l; return AT;
  };
  // ---------- お参り（4.4-04。2026-11-29） ----------
  // 「○○の参道」の行き止まり（門の前）に着いた人は、引き返さずに境内へ入り、本堂・社殿の正面まで歩いて立ち止まって拝み（少し頭を下げる）、
  // 門へ戻ってから参道を引き返す。前は門の前で引き返していた（保土ヶ谷宿のユーザーの確認）。寺社の点は門のまん中で、+z が境内の奥（shuku.js）
  // 道すじ（寺社の座標。x は左右のずれ）：寺は門の内 1.5m → 本堂の向拝の前（hz0−3.2）、神社は鳥居の内 2.5m → 社殿の向拝の前、
  // 遊行寺は仁王門の内から、本堂の前の塀（x −22）の内側を回り込んで本堂の正面へ（yugyoji.js の塀の線）
  const SANDO_PATH = {
    tera: (p) => { const hz0 = Math.max(8, (p.d || 40) - 18); return (j) => [[j, 1.5], [j * 2, hz0 - 3.2]]; },
    jinja: (p) => { const k = p.shaden_scale || 1, sz = (p.d || 30) - 4.6 - 5.4 * k; return (j) => [[j, 2.5], [j * 1.2, sz - 2.4 * k]]; },
    yugyoji: (p) => { const hd = (p.parts || []).find((v) => v.k === "hondo"); if (!hd) return null; const fz = hd.z - (hd.d || 26) / 2;
      return (j) => [[j, 3], [-40 + j, 6], [-40 + j, fz - 3], [hd.x + j * 1.5, fz - 4.5]]; },
  };
  // 三嶋大社（mishima.js）：鳥居 → 池の間 → 総門 → 楼門 → 舞殿の右をまわって拝殿の前へ
  SANDO_PATH.taisha = (p) => { const at = (k) => (p.parts || []).find((v) => v.k === k), hd = at("haiden"), bd = at("buden"); if (!hd) return null; const zh = hd.z - (hd.d || 16) / 2 - 4, wb = bd ? (bd.w || 14) / 2 + 2 : 0;
    return (j) => [[j, 3], [j * 0.6, 60], [j * 0.6, 185], ...(bd ? [[-wb + j * 0.5, bd.z - (bd.d || 13) / 2 - 2], [-wb + j * 0.5, bd.z + (bd.d || 13) / 2 + 1]] : []), [j * 2, zh]]; };
  const SANDO = new Map(); // 道 → { end（0 か 1）, path（ずれ j → 点の並び）, face（拝む向き） }
  for (const f of D.facilities.features) {
    const p = f.properties, mk = SANDO_PATH[p.kind]; if (!mk || !p.name) continue;
    const [cx, cz] = E.toLocal(...f.geometry.coordinates), rot = -(p.bearing || 0) * Math.PI / 180, cs = Math.cos(rot), sn = Math.sin(rot), local = mk(p); if (!local) continue;
    const r = D.roads.features.find((g) => g.properties.name === p.name + "の参道"); if (!r) continue;
    const c = r.geometry.coordinates.map((v) => E.toLocal(...v)), e0 = Math.hypot(c[0][0] - cx, c[0][1] - cz), e1 = Math.hypot(c.at(-1)[0] - cx, c.at(-1)[1] - cz);
    if (Math.min(e0, e1) > 8) continue; // 参道の端が門から離れている（つながっていない）
    SANDO.set(r, { name: p.name, end: e0 < e1 ? 0 : 1, path: (j) => local(j).map(([lx, lz]) => [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs]), face: Math.atan2(sn, cs) });
  }
  const KIDO = D.facilities.features.filter((f) => f.properties.kind === "kido").map((f) => E.toLocal(...f.geometry.coordinates));
  // よける物（木戸・自身番・雛市の出店）を 20m 升目に分けておき、近くの升目だけ調べる（毎コマ全員が全部を調べると重い）
  const STALLS = D.facilities.features.filter((f) => ["jishinban", "hinaichi"].includes(f.properties.kind)).map((f) => Object.assign(E.toLocal(...f.geometry.coordinates), { hina: f.properties.kind === "hinaichi" }));
  const OBST = new Map(), ok = (x, z) => Math.floor(x / 20) * 100003 + Math.floor(z / 20);
  for (const k of KIDO) { k.kido = true; const kk = ok(k[0], k[1]); (OBST.get(kk) || OBST.set(kk, []).get(kk)).push(k); }
  for (const k of STALLS) { const kk = ok(k[0], k[1]); (OBST.get(kk) || OBST.set(kk, []).get(kk)).push(k); }
  // 道ばたの牛車（高輪の牛小屋。2026-12-23）：牛と車輪の所。そちらの側を歩く人は牛車の外へ寄る（前は長柄の間を通りぬけていた）。Godot は tools/oki.gd が同じ所を入れる
  for (const f of D.facilities.features.filter((f) => f.properties.kind === "ushigoya")) { const p = f.properties, [x, z] = E.toLocal(...f.geometry.coordinates), rot = -(p.bearing || 0) * Math.PI / 180, cs = Math.cos(rot), sn = Math.sin(rot);
    for (const [x0] of E.Facilities.blockOf.ushigoya(p).slice(5)) for (const lx of [x0 + 1.5, x0 + 4.45]) { const k = Object.assign([x + lx * cs - 1.6 * sn, z - lx * sn - 1.6 * cs], { cart: true }), kk = ok(k[0], k[1]); (OBST.get(kk) || OBST.set(kk, []).get(kk)).push(k); } }
  // 近くのよける物について、lat（横の位置）をせばめて返す（5.1-02。前は近くの物を毎回新しい配列に集めていた）
  const obstLat = (x, z, lat, nx, nz) => { if (!OBST.size) return lat; const i0 = Math.floor(x / 20), j0 = Math.floor(z / 20);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const l = OBST.get(i * 100003 + j); if (!l) continue;
      for (const k of l) { const d = Math.hypot(k[0] - x, k[1] - z);
        if (k.kido) { if (d < 6) lat = Math.max(-1.1, Math.min(1.1, lat)); }
        else if (k.cart) { const q = (k[0] - x) * nx + (k[1] - z) * nz; if (d < 7 && Math.abs((k[0] - x) * nz - (k[1] - z) * nx) < 4.2) lat = q > 0 ? Math.min(lat, Math.max(0.3, q - 1.65)) : Math.max(lat, Math.min(-0.3, q + 1.65)); } // そちらの側を歩く人だけ、牛車の外へ
        else if ((!k.hina || season === "hina") && d < 4) lat = lat > 0 ? Math.min(lat, 0.5) : Math.max(lat, -0.5); } }
    return lat; };
  let season = "haru";

  // 道を長さ×格の重みで選ぶ
  // つながった道の塊を調べ、合計300m未満の塊（地図の端で切れた短い道など）は使わない
  { const comp = new Map(); let id = 0;
    for (const r of roads) { if (comp.has(r)) continue; const st = [r], len = { v: 0 }, cid = id++; comp.set(r, cid);
      while (st.length) { const x = st.pop(); len.v += x.L; for (const pt of [x.c[0], x.c.at(-1)]) for (const o of ends.get(key(pt)) || []) if (!comp.has(o.r)) { comp.set(o.r, cid); st.push(o.r); } }
      for (const [rr, c] of comp) if (c === cid) rr.compLen = len.v; } }
  const usable = roads.filter((r) => r.compLen >= 300);
  const total = usable.reduce((s, r) => s + r.L * WEIGHT[r.grade], 0);
  // 道のまん中に水路のある道（median_m。小田原宿の用水）では、水路の両わき 0.45m より内へは寄らない
  const offMid = (r, l) => (r.median && Math.abs(l) < r.median / 2 + 0.45 ? (l < 0 ? -1 : 1) * (r.median / 2 + 0.45) : l);
  const pickRoad = () => { let x = rnd() * total; for (const r of usable) if ((x -= r.L * WEIGHT[r.grade]) <= 0) return r; return usable[0]; };

  // 歩く人・犬（エージェント）を1つ作る
  function spawn(kind) {
    const r = pickRoad(), half = Math.max(0.3, r.w / 2 - (kind === "dog" ? 0.8 : 1.1));
    const a = { kind, r, s: rnd() * r.L, dir: rnd() < 0.5 ? 1 : -1, lat: offMid(r, (rnd() * 2 - 1) * half), latNow: 0, speed: kind === "dog" ? 0.7 + rnd() * 0.8 : 0.95 + rnd() * 0.5,
      phase: rnd() * 6.28, x: 0, z: 0, y: 0, yaw: 0, idle: 0, rank: rnd(), dodge: 0 };
    a.latNow = a.lat; const p = at(r, a.s); a.x = p.x; a.z = p.z; return a;
  }
  // 道の端に着いたら、つながる道へ進む（行き止まりなら引き返す）
  function turn(a) {
    const endP = a.dir > 0 ? a.r.c.at(-1) : a.r.c[0], opts = (ends.get(key(endP)) || []).filter((o) => o.r !== a.r);
    // 参道の行き止まり（門の前）：人（乗り物・犬でない）は1割を除いて境内へお参りに入る。戻ったら参道を引き返す
    const sd = !opts.length && a.kind === "person" && !a.veh && SANDO.get(a.r.f);
    if (sd && sd.end === (a.dir > 0 ? 1 : 0) && rnd() < 0.9) { a.s = a.dir > 0 ? a.r.L : 0; a.visit = { pts: [[a.x, a.z], ...sd.path((rnd() * 2 - 1) * 0.8)], i: 1, back: false, wait: 0, face: sd.face }; return; }
    if (!opts.length) { a.dir = -a.dir; a.lat = -a.lat; return; }
    const o = (a.tabi && opts.find((v) => onKaido(v.r))) || pick(opts); a.r = o.r; a.dir = o.end === 0 ? 1 : -1; a.s = o.end === 0 ? 0 : o.r.L; // 旅の人は分かれ道で街道を選ぶ（2026-12-02：向き・位置の式が説明書きの中に入っていて、端で選び直しをくり返し震えていたのを直した）
    const half = Math.max(0.3, a.r.w / 2 - (a.kind === "dog" ? 0.8 : 1.1)); a.lat = offMid(a.r, Math.max(-half, Math.min(half, a.lat)));
  }
  // ---------- すれ違い：近くの人を探すための升目（2m 四方。毎コマ作り直す） ----------
  const CELLM = 2, grid = new Map();
  const gkey = (x, z) => Math.floor(x / CELLM) * 100003 + Math.floor(z / CELLM);
  const gridAdd = (a) => { const k = gkey(a.x, a.z); (grid.get(k) || grid.set(k, []).get(k)).push(a); };
  const near = (x, z, fn) => { const i0 = Math.floor(x / CELLM), j0 = Math.floor(z / CELLM);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const l = grid.get(i * 100003 + j); if (l) for (const o of l) fn(o); } };
  let player = null; // 歩いている足軽の位置（{x, z}）。人はこれもよける

  // お参りの道すじを歩く（a.visit。turn で始まる）：点から点へ歩き、いちばん奥で拝み、戻って参道の端に着いたら引き返す
  function visitMove(a, dt) {
    const v = a.visit;
    if (v.wait > 0) { v.wait -= dt; a.bow = v.wait > 1.2 && v.wait < 3.2; if (v.wait <= 0) a.bow = false; return 0; } // 拝む（立ち止まり、終わり近くに頭を下げる）
    const [tx, tz] = v.pts[v.i], dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz), mx = a.speed * 0.85 * dt; // 境内では少しゆっくり
    if (d > 1e-4) { const yaw = Math.atan2(dx, dz); let dy = yaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.yaw += dy * Math.min(1, dt * 6); }
    const m = Math.min(d, mx); if (d > 0) { a.x += (dx / d) * m; a.z += (dz / d) * m; }
    a.y = E.Walk.groundY(a.x, a.z);
    if (d <= mx) { // 点に着いた
      if (!v.back && v.i === v.pts.length - 1) { v.back = true; v.wait = 5 + rnd() * 7; a.yaw = v.face; v.i--; }
      else if (v.back && v.i === 0) { a.visit = null; a.bow = false; a.dir = -a.dir; a.lat = -a.lat; a.latNow = a.lat; } // 参道の端に戻った：引き返す
      else v.i += v.back ? -1 : 1;
    }
    return m;
  }
  function move(a, dt) {
    if (a.stand) return kake || a.moto ? tachiYokeru(a, dt) : 0; // 立ち止まっている人（店先・立ち話）。馬が来たら、わきへよける
    if (a.visit) return visitMove(a, dt);
    const nigeru = !!kake && kakeMae(a.x, a.z); // 走ってくる馬の前にいる（7.9-04）
    if (a.idle > 0 && !nigeru) { a.idle -= dt; return 0; }
    if (!nigeru && rnd() < dt * (a.kind === "dog" ? 0.05 : 0.004)) { a.idle = a.kind === "dog" ? 2 + rnd() * 8 : 2 + rnd() * 5; return 0; } // ときどき立ち止まる
    // 前の人をよける：進む先1.8m・横0.7m以内に人（立ち止まっている人・足軽を含む）がいたら、反対の横へよけ、近ければ足をゆるめる
    const p0 = atQ(a.r, a.s); CK.a = a; CK.fx = p0.tx * a.dir; CK.fz = p0.tz * a.dir; CK.dodge = 0; CK.slow = 1;
    near(a.x, a.z, check);
    if (player) check(player);
    const dodge = CK.dodge, slow = CK.slow;
    a.dodge += ((dodge ? Math.sign(dodge) * 0.9 : 0) - a.dodge) * Math.min(1, dt * 3);
    a.s += a.speed * slow * dt * a.dir;
    if (a.s < 0 || a.s > a.r.L) { turn(a); if (a.visit) return 0; } // 参道の先で境内へ入る（次のコマから visitMove）
    const p = atQ(a.r, a.s), px = p.x, pz = p.z, tx = p.tx * a.dir, tz = p.tz * a.dir;
    // 木戸の近く・出店の近くは、木戸の口（幅3.6m）を通るよう通りの中央へ寄る
    const half = Math.max(0.3, a.r.w / 2 - (a.kind === "dog" ? 0.8 : 1.1));
    let lat = obstLat(px, pz, Math.max(-half, Math.min(half, a.lat + a.dodge)), -tz, tx);
    lat = nigeru ? kakeLat(px, pz, a.latNow, -tz, tx, Math.max(0.3, a.r.w / 2 - 0.35)) : offMid(a.r, lat); const yv = nigeru ? 2.4 : 0.6;
    // 横へずれる速さは毎秒0.6mまで（行き止まりで引き返すときなどに、横へすっ飛ばないように）
    a.latNow += Math.max(-yv * dt, Math.min(yv * dt, (lat - a.latNow) * Math.min(1, dt * (nigeru ? 6 : 1.5))));
    // 進む向きの左を正として、横にずらした点へ（角で急に横へ飛ばないよう、少し遅れて追う）
    let tx2 = px - tz * a.latNow, tz2 = pz + tx * a.latNow;
    // 橋の区間では、橋板の帯の上を歩く（横のずれは欄干の内側まで）。橋板（bridges.js）はたもとを結ぶまっすぐな帯だが、道の線は橋の途中で曲がっていることがあり、
    // 道に沿って歩くと欄干の外の水の上を歩いていた（京橋で 2.6m、汐留の長い橋で 14m ずれる。2026-12-02 ユーザーの指摘）
    const DK = a.r.decks || decksOf(a.r); let onBr = false;
    for (let k = 0; k < DK.length; k++) { const { d, s0, s1 } = DK[k]; if (a.s < s0 - 3 || a.s > s1 + 3) continue;
      const t = Math.max(0, Math.min(d.L, (px - d.A[0]) * d.ux + (pz - d.A[1]) * d.uz)), nx = -d.uz, nz = d.ux, lim = Math.max(0, d.w / 2 - 0.6);
      const l = Math.max(-lim, Math.min(lim, a.latNow)) * (-tz * nx + tx * nz < 0 ? -1 : 1); // 進む向きの左を正とするずれを、橋の左右の向きに直す
      tx2 = d.A[0] + d.ux * t + nx * l; tz2 = d.A[1] + d.uz * t + nz * l; onBr = true; break; }
    // 水ぎわの道（京橋のたもとの河岸など。道の中心は陸だが、幅いっぱいに広がると水に入る所）：向かう先が水なら、横のずれを半分、それでも水なら道の中心にする
    if (!onBr && a.latNow && E.isWaterAt?.(tx2, tz2)) for (const f of [0.5, 0]) { const x = px - tz * a.latNow * f, z = pz + tx * a.latNow * f; if (!E.isWaterAt(x, z) || !f) { tx2 = x; tz2 = z; break; } }
    const ox = a.x, oz = a.z;
    // 目標の点へ。1コマに進めるのは歩く速さの1.5倍まで（角などで目標が飛んでも、早足にならないように）
    { const dx = tx2 - a.x, dz = tz2 - a.z, d = Math.hypot(dx, dz), mx = (nigeru ? a.speed + 2.4 : a.speed * 1.5) * dt, f = d > mx ? mx / d : 1; a.x += dx * f; a.z += dz * f; }
    const mx = a.x - ox, mz = a.z - oz, m = Math.hypot(mx, mz);
    if (m > 1e-4) { const yaw = Math.atan2(mx, mz); let d = yaw - a.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); a.yaw += d * Math.min(1, dt * 6); }
    a.y = E.Walk.groundY(a.x, a.z);
    return m;
  }
  // ---------- 走ってくる馬をよける（7.9-04。Godot の tools/hito.gd と同じ決まり） ----------
  // kake：見物で馬になっているとき（naru_uma.js）[馬の前の点 x, z, 前の向き x, z, 前へ何 m までの人がよけるか]。馬の前（左右 KAKE_W m）にいる人は、空いている側へ小走りによける
  let kake = null; const KAKE_W = 1.45;
  const kakeMae = (x, z) => { const rx = x - kake[0], rz = z - kake[1], ah = rx * kake[2] + rz * kake[3]; return ah > -2.4 && ah < kake[4] && Math.abs(rx * kake[3] - rz * kake[2]) < KAKE_W; };
  function kakeLat(x, z, lat, nx, nz, w) { // 歩いている人：道のまん中からの、よける先のずれ
    const mx = kake[3], mz = -kake[2], c = nx * mx + nz * mz; if (Math.abs(c) < 0.35) return lat; // 道を横切る馬：そのまま
    const s = (x - kake[0]) * mx + (z - kake[1]) * mz, a = (KAKE_W + 0.1 - s) / c, b = (-KAKE_W - 0.1 - s) / c, oa = Math.abs(a) <= w, ob = Math.abs(b) <= w;
    return oa && ob ? (Math.abs(a - lat) < Math.abs(b - lat) ? a : b) : oa ? a : ob ? b : s / c < 0 ? -w : w; } // 狭い道：馬の線から遠い側の端まで
  function tachiYokeru(a, dt) { // 立ち止まっている人：わきへよけて、馬が行ったら元の場所（a.moto）へ戻る
    const mae = !!kake && kakeMae(a.x, a.z); if (!mae && !a.moto) return 0; if (a.sit || a.veh || a.leader || a.kind === "dog" || a.kite || a.hane) return 0;
    let tx, tz, sp = 2.4;
    if (mae) { a.moto = a.moto || [a.x, a.z, a.yaw]; const mx = kake[3], mz = -kake[2], q = (a.x - kake[0]) * mx + (a.z - kake[1]) * mz, g = q >= 0 ? 1 : -1, d1 = g * (KAKE_W + 0.1) - q, d2 = -g * (KAKE_W + 0.1) - q;
      const d = E.Walk.blockedAt(a.x + mx * d1, a.z + mz * d1) && !E.Walk.blockedAt(a.x + mx * d2, a.z + mz * d2) ? d2 : d1; tx = a.x + mx * d; tz = a.z + mz * d; } // そちらが壁なら、反対側へ
    else { [tx, tz] = a.moto; sp = 1.1; if ((kake && Math.hypot(tx - kake[0], tz - kake[1]) < 5) || (player && Math.hypot(tx - player.x, tz - player.z) < 1.6)) return 0; } // 馬がまだそばにいる
    const dx = tx - a.x, dz = tz - a.z, L = Math.hypot(dx, dz), turnTo = (y, k) => { const d = Math.atan2(Math.sin(y - a.yaw), Math.cos(y - a.yaw)); a.yaw += d * Math.min(1, dt * k); return Math.abs(d); };
    if (L < 0.03) { if (!mae && turnTo(a.moto[2], 5) < 0.03) { [a.x, a.z, a.yaw] = a.moto; a.moto = null; } return 0; }
    const m = Math.min(L, sp * dt); turnTo(Math.atan2(dx, dz), 8); a.x += (dx / L) * m; a.z += (dz / L) * m; const gy = E.Walk.groundY(a.x, a.z); if (Math.abs(gy - a.y) < 0.6) a.y = gy; return m;
  }
  // 道にかかる橋板（E.bridgeDecks）と、その橋の道の上の区間 [s0, s1]（橋の両端に近い道の点）。道ごとに初めて使うときに調べる（橋は人より先に作られる）
  function decksOf(r) {
    r.decks = [];
    const near = (p) => { let best = { d: Infinity, s: 0 };
      for (let i = 1; i < r.c.length; i++) { const a = r.c[i - 1], b = r.c[i], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2));
        const dd = Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]); if (dd < best.d) best = { d: dd, s: r.cum[i - 1] + t * Math.sqrt(l2) }; }
      return best; };
    for (const d of E.bridgeDecks || []) { if (d.L < 8) continue; // 短い橋（小橋など）は道とほとんどずれない
      const e0 = near([d.A[0] + d.ux * 3, d.A[1] + d.uz * 3]), e1 = near([d.A[0] + d.ux * (d.L - 3), d.A[1] + d.uz * (d.L - 3)]);
      if (e0.d < 3 && e1.d < 3) r.decks.push({ d, s0: Math.min(e0.s, e1.s), s1: Math.max(e0.s, e1.s) }); }
    return r.decks;
  }
  // よけ合いの調べ（move から。毎回の関数を作らないよう、調べる人と結果を CK に置く）
  const CK = { a: null, fx: 0, fz: 1, dodge: 0, slow: 1 };
  function check(o) {
    const a = CK.a;
    if (o === a || o.sit || o.ride || o.leader === a || a.leader === o) return; // 自分と、自分の連れ、店・小屋・舟の中の人はよけない
    const rx = o.x - a.x, rz = o.z - a.z, ahead = rx * CK.fx + rz * CK.fz, side = -rx * CK.fz + rz * CK.fx;
    if (ahead > 0 && ahead < 1.8 && Math.abs(side) < 0.7) { CK.dodge += side > 0 ? -1 : 1; if (ahead < 0.8) CK.slow = Math.min(CK.slow, 0.35); }
  }
  // 見えない所（見ている場所から RANGE より先）の人を歩かせる（5.1-02）：道に沿って進め、端で曲がるだけ。
  // 人よけ・木戸や出店によける・横へのなめらかな寄り・足もとの高さ（a.y）は省く（見えないので。見える所に入ると move に戻り、そのコマで高さも決まる）
  function moveFar(a, dt) {
    if (a.stand) return 0;
    if (a.visit) return visitMove(a, dt);
    if (a.idle > 0) { a.idle -= dt; return 0; }
    if (rnd() < dt * (a.kind === "dog" ? 0.05 : 0.004)) { a.idle = a.kind === "dog" ? 2 + rnd() * 8 : 2 + rnd() * 5; return 0; }
    a.dodge = 0;
    const ds = a.speed * dt; a.s += ds * a.dir;
    if (a.s < 0 || a.s > a.r.L) { turn(a); if (a.visit) return 0; }
    const p = atQ(a.r, a.s), tx = p.tx * a.dir, tz = p.tz * a.dir, half = Math.max(0.3, a.r.w / 2 - (a.kind === "dog" ? 0.8 : 1.1));
    a.latNow = offMid(a.r, Math.max(-half, Math.min(half, a.lat)));
    a.x = p.x - tz * a.latNow; a.z = p.z + tx * a.latNow; a.yaw = Math.atan2(tx, tz);
    return ds;
  }

  // ---------- 形 ----------
  const pivotBox = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, -h / 2, 0); // 上端を回転の中心に
  const merge = (list) => THREE.BufferGeometryUtils.mergeBufferGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false);
  const GEO = {
    leg: pivotBox(0.11, 0.8, 0.12),
    body: new THREE.CylinderGeometry(0.15, 0.22, 1, 7).translate(0, 0.5, 0), // 高さ1。裾の高さから肩まで伸ばして使う
    obi: new THREE.CylinderGeometry(0.165, 0.17, 0.11, 7, 1, true),
    head: new THREE.SphereGeometry(0.105, 7, 5),
    hair: new THREE.BoxGeometry(0.06, 0.06, 0.17),                // 男の髷（女は大きくして島田髷に見立てる）
    kasa: new THREE.ConeGeometry(0.32, 0.16, 8),                 // 笠
    // 雨の日（tenki.js。2026-12-13。Godot の hito.gd と同じ形）：番傘・蛇の目傘（開いた傘と柄。原点は傘の芯の上のほう）と蓑（肩からひざまで）
    bangasa: merge([new THREE.ConeGeometry(0.56, 0.2, 14), new THREE.CylinderGeometry(0.57, 0.57, 0.012, 14).translate(0, -0.1, 0), new THREE.BoxGeometry(0.022, 0.88, 0.022).translate(0, -0.44, 0)]),
    mino: new THREE.CylinderGeometry(0.17, 0.33, 0.8, 9).translate(0, -0.4, 0),
    load: merge([new THREE.BoxGeometry(0.035, 0.035, 1.7),          // 振り売りの天秤棒と両端の籠
      new THREE.CylinderGeometry(0.2, 0.16, 0.28, 10).translate(0, -0.6, 0.75), new THREE.CylinderGeometry(0.2, 0.16, 0.28, 10).translate(0, -0.6, -0.75),
      new THREE.BoxGeometry(0.01, 0.5, 0.01).translate(0, -0.25, 0.75), new THREE.BoxGeometry(0.01, 0.5, 0.01).translate(0, -0.25, -0.75)]),
    swords: merge([new THREE.BoxGeometry(0.035, 0.035, 0.95).rotateX(-0.25).translate(0, 0, 0.1), new THREE.BoxGeometry(0.035, 0.035, 0.6).rotateX(-0.2).translate(0.03, 0.03, 0.05)]),
    dogBody: merge([new THREE.BoxGeometry(0.22, 0.22, 0.55), new THREE.BoxGeometry(0.17, 0.17, 0.2).translate(0, 0.13, 0.33), new THREE.BoxGeometry(0.08, 0.06, 0.1).translate(0, 0.1, 0.46),
      new THREE.BoxGeometry(0.04, 0.04, 0.24).rotateX(0.8).translate(0, 0.1, -0.33)]),
    dogLeg: pivotBox(0.06, 0.3, 0.06),
    cane: new THREE.BoxGeometry(0.025, 0.95, 0.025).translate(0, -0.47, 0),          // 老人の杖（手から地面へ）。旅人・巡礼の杖は縦に 1.4倍にのばして使う
    // 振分荷物（旅人。小さな行李を紐でつなぎ、肩にかけて胸と背に振り分ける）。原点は肩の上、前が +z。形・大きさは創作
    furiwake: merge([new THREE.BoxGeometry(0.2, 0.2, 0.1).translate(0, -0.2, 0.2), new THREE.BoxGeometry(0.22, 0.22, 0.12).translate(0, -0.22, -0.22), new THREE.BoxGeometry(0.04, 0.02, 0.44).translate(0, 0, 0)]),
    // 棒で担ぐ箱（飛脚の状箱・供の挟箱）：肩にのせた棒（前へ少し出し、後ろへ長い）の後ろの先に箱。原点は肩、前が +z。形・大きさは創作
    hasami: merge([new THREE.BoxGeometry(0.03, 0.03, 1.25).translate(0, 0, -0.3), new THREE.BoxGeometry(0.3, 0.32, 0.22).translate(0, -0.2, -0.85)]),
    baby: merge([new THREE.BoxGeometry(0.2, 0.26, 0.14), new THREE.SphereGeometry(0.075, 6, 4).translate(0, 0.2, 0)]), // 子守が背負う赤子
    // 猫（座った姿：胴・頭・耳・尾）
    cat: merge([new THREE.BoxGeometry(0.14, 0.2, 0.22).translate(0, 0.1, 0), new THREE.BoxGeometry(0.11, 0.1, 0.1).translate(0, 0.25, 0.08),
      new THREE.ConeGeometry(0.025, 0.05, 4).translate(-0.035, 0.32, 0.08), new THREE.ConeGeometry(0.025, 0.05, 4).translate(0.035, 0.32, 0.08),
      new THREE.BoxGeometry(0.03, 0.03, 0.2).translate(0.06, 0.02, -0.12)]),
    // 鳥（胴と、羽ばたく左右の翼。翼は付け根を回転の中心に）
    birdBody: merge([new THREE.BoxGeometry(0.12, 0.1, 0.4), new THREE.BoxGeometry(0.08, 0.08, 0.1).translate(0, 0.02, 0.22), new THREE.BoxGeometry(0.14, 0.02, 0.14).translate(0, 0, -0.24)]),
    wing: new THREE.BoxGeometry(0.5, 0.02, 0.22).translate(0.25, 0, 0),
    // 大八車（荷台・車輪2つ・梶棒・俵の荷）。前が +z
    cart: merge([new THREE.BoxGeometry(1.0, 0.1, 2.0).translate(0, 0.62, 0),
      new THREE.CylinderGeometry(0.48, 0.48, 0.07, 14).rotateZ(Math.PI / 2).translate(-0.56, 0.48, 0.1), new THREE.CylinderGeometry(0.48, 0.48, 0.07, 14).rotateZ(Math.PI / 2).translate(0.56, 0.48, 0.1),
      new THREE.BoxGeometry(0.06, 0.06, 1.4).translate(-0.4, 0.7, 1.6), new THREE.BoxGeometry(0.06, 0.06, 1.4).translate(0.4, 0.7, 1.6), new THREE.BoxGeometry(0.86, 0.06, 0.06).translate(0, 0.7, 2.25),
      new THREE.CylinderGeometry(0.22, 0.22, 0.8, 8).rotateZ(Math.PI / 2).translate(-0.2, 0.9, -0.4), new THREE.CylinderGeometry(0.22, 0.22, 0.8, 8).rotateZ(Math.PI / 2).translate(0.2, 0.9, 0.2),
      new THREE.CylinderGeometry(0.22, 0.22, 0.8, 8).rotateZ(Math.PI / 2).translate(0, 1.25, -0.1)]),
    // 駕籠（担ぎ棒の下に吊った箱。棒は前後の担ぎ手の肩の高さ）
    kago: merge([new THREE.BoxGeometry(0.06, 0.06, 3.4).translate(0, 1.38, 0), new THREE.BoxGeometry(0.7, 0.75, 0.9).translate(0, 0.75, 0),
      new THREE.BoxGeometry(0.8, 0.08, 1.0).translate(0, 1.16, 0), new THREE.BoxGeometry(0.03, 0.25, 0.03).translate(0, 1.25, 0.3), new THREE.BoxGeometry(0.03, 0.25, 0.03).translate(0, 1.25, -0.3)]),
    // 荷馬（胴・首・頭・尾・左右の荷）と脚。前が +z
    horse: merge([new THREE.BoxGeometry(0.45, 0.55, 1.4).translate(0, 1.2, 0), new THREE.BoxGeometry(0.25, 0.6, 0.3).rotateX(-0.6).translate(0, 1.55, 0.75),
      new THREE.BoxGeometry(0.2, 0.22, 0.45).translate(0, 1.78, 1.02), new THREE.BoxGeometry(0.06, 0.5, 0.06).rotateX(0.3).translate(0, 1.05, -0.75),
      new THREE.BoxGeometry(0.35, 0.4, 0.6).translate(-0.4, 1.25, 0), new THREE.BoxGeometry(0.35, 0.4, 0.6).translate(0.4, 1.25, 0)]),
    horseLeg: pivotBox(0.1, 0.95, 0.1),
    upperArm: pivotBox(0.13, 0.3, 0.14),                                               // 上腕（肩を回転の中心に）
    foreArm: pivotBox(0.115, 0.3, 0.125),                                              // 前腕（肘を回転の中心に）
    hand: new THREE.SphereGeometry(0.045, 5, 4).translate(0, -0.32, 0.01),             // 前腕の先
    neck: new THREE.CylinderGeometry(0.045, 0.055, 0.12, 6),
    haori: new THREE.CylinderGeometry(0.2, 0.26, 1, 7).translate(0, 0.5, 0),            // 羽織（胴の上に重ねる短い上着）
    apron: new THREE.BoxGeometry(0.3, 0.55, 0.02),                                      // 前掛け
    scarf: new THREE.SphereGeometry(0.122, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.5),     // 頬かむり（手ぬぐいを頭にかぶる）
    furoshiki: new THREE.BoxGeometry(0.3, 0.22, 0.28),                                  // 風呂敷包み
    musubi: new THREE.BoxGeometry(0.3, 0.17, 0.09),                                     // 女の帯結び（背中）
    kite: new THREE.BoxGeometry(0.55, 0.7, 0.02),                                       // 凧
    line: new THREE.BoxGeometry(0.01, 1, 0.01).translate(0, 0.5, 0),                    // 凧糸（長さ1。手から凧へ伸ばして使う）
    paddle: new THREE.BoxGeometry(0.12, 0.3, 0.02).translate(0, -0.42, 0.05),           // 羽子板（前腕の先）
    shuttle: new THREE.SphereGeometry(0.03, 5, 4),                                      // 羽根
    foot: new THREE.BoxGeometry(0.1, 0.04, 0.22).translate(0, -0.8, 0.03),              // 草履・下駄（脚と同じ所を回転の中心に）
    lap: new THREE.BoxGeometry(0.34, 0.2, 0.46),                                        // 正座した膝（座っている人）
    // 輦台（徒歩渡し。kachi.js）：人を乗せる台（座る板・枠）と、前後にのびる2本の担ぎ棒。原点は棒の高さ（人足の肩）。前が +z。形・大きさは創作
    rendai: merge([new THREE.BoxGeometry(0.85, 0.06, 1.1).translate(0, 0.03, 0), new THREE.BoxGeometry(0.07, 0.07, 3.2).translate(-0.48, 0, 0), new THREE.BoxGeometry(0.07, 0.07, 3.2).translate(0.48, 0, 0),
      new THREE.BoxGeometry(0.85, 0.05, 0.05).translate(0, 0.02, 0.6), new THREE.BoxGeometry(0.85, 0.05, 0.05).translate(0, 0.02, -0.6)]),
    // 髪：頭の後ろ半分を覆う。男は頭頂を剃った月代（さかやき）の後ろに髷、女は大きな髷（島田）
    hairCap: new THREE.SphereGeometry(0.115, 8, 5, Math.PI * 0.75, Math.PI * 1.5, 0, Math.PI * 0.62),
    collar: merge([new THREE.BoxGeometry(0.035, 0.32, 0.02).rotateZ(0.32).translate(-0.045, 1.12, 0.17), new THREE.BoxGeometry(0.035, 0.32, 0.02).rotateZ(-0.32).translate(0.045, 1.12, 0.17)]), // 衿の前合わせ
  };
  // 顔は描かない（8.10-01。2026-12-06 ユーザー：人の顔はないほうがいい。全員のっぺらぼうに）。前は頭の正面に眉・目・口の絵（faceTex）を貼っていた
  // 着物の柄（縞・格子）。白地に薄い線で、着物の色を掛ける
  const patternTex = (kind) => {
    const cv = document.createElement("canvas"); cv.width = 64; cv.height = 64; const c = cv.getContext("2d");
    c.fillStyle = "#fff"; c.fillRect(0, 0, 64, 64); c.fillStyle = "rgba(0,0,0,0.32)";
    if (kind === "shima") { for (let x = 0; x < 64; x += 16) { c.fillRect(x, 0, 3, 64); c.fillRect(x + 7, 0, 1.5, 64); } }   // 縞
    else { for (let i = 0; i < 64; i += 21) { c.fillRect(i, 0, 3, 64); c.fillRect(0, i, 64, 3); } }                            // 格子
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 3); return t;
  };
  const KIMONO = [0x2f4a6e, 0x3d3a36, 0x5a4a3a, 0x4f5a62, 0x6b5a3a, 0x5c6b4a, 0x7a4f3a, 0x8a7a62, 0x34404e, 0x6e6250];
  const WOMAN = [0x8a3a3a, 0x6e4a6a, 0x3f5a78, 0x7a5a3a, 0x5a6e5a, 0x9a6a4a, 0x4a4a62];
  const CHILD = [0xb8504a, 0x5a7aa0, 0xc89a4a, 0x6a8a5a, 0xa0607a, 0x4a6a8a]; // 子どもの着物（明るめ）
  const OBI = [0x2a2420, 0x6a2a24, 0x3a3020, 0xb89a5a, 0x2a3a4a];
  const SKIN = 0xd8ae88, HAIR = 0x1c1814, STRAW = 0xc2a46a;
  const DOG = [0x8a6a48, 0xe6ddcc, 0x2c2622, 0xb08550, 0x6a5a48];

  let MESHES = [], BODIES = [], people = [], dogs = [], meshes = {}, visibleFrac = 1, standers = 0, hourFrac = 1, rainMult = 1, rain = false; // hourFrac：時刻による人通りの割合、rainMult：雨の日の倍（tenki.js）
  // Blender の人の部品（7.6。2026-12-03）：近く（35m 内）の人を Blender の部品で描く（形は tools/blender/kata_hito.py）。
  //   MO：男の部品（hito_otoko.glb。町人の男・武士・振り売り・子ども・旅の人・働く男）。MW：女の部品（hito_onna.glb。胴・衿・帯・帯の結び・袖・髪・髷・下駄。頭・首・前腕・手は MO と同じ入れ物）
  //   MK：子ども（MO の後ろ髪を芥子坊主の房に。髷なし）、MKW：子守の少女（MO に女の髪と髷）。MD：持ち物・かぶり物（hito_dogu.glb。笠・刀・天秤棒・羽織・合羽・前掛け・頬かむり・杖・風呂敷・赤子・振分荷物・挟箱）
  // 部品は今の部品と同じ原点・大きさなので、置き方・動かし方は同じ（羽織・合羽・女の髷だけは、今の図形を伸ばして使っていた分を伸ばさない）。部品の中の材質ごとの形は1つにまとめる（色は人ごとに掛けるので1色）。
  // 読めなければ null（今の図形）。URL の末尾に ,nohito で使わない（見比べ・重さを測る用）
  let MO = null, MW = null, MK = null, MKW = null, MD = null;
  // 動物（7.6-04。2026-12-03）：犬・猫・烏と鳶・雀・荷馬・牛を Blender の部品（dobutsu.glb）で描く。動物は数が少ないので、遠くも近くも Blender の形。読めなければ null（今の図形）
  let MA = null;
  const HITO = !location.hash.includes(",nohito");
  function hitoGeo(list) {
    const pos = [], nor = [], uv = [], v = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const it of list) { const G = it.geo.index ? it.geo.toNonIndexed() : it.geo, A = G.attributes.position, N = G.attributes.normal, U = G.attributes.uv; nm.getNormalMatrix(it.m);
      for (let i = 0; i < A.count; i++) { v.fromBufferAttribute(A, i).applyMatrix4(it.m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); if (U) uv.push(U.getX(i), U.getY(i)); else uv.push(0, 0); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); return g;
  }
  const ROJI_R = 50; // 路地の人を動かして描く範囲（2026-12-19）
  const RANGE = window.EDO_DEV?.light ? 110 : 160; // スマホ・タブレットでは 110（7.5-01）。 見ている場所からこの距離(m)より遠い人は描かない（霞で見えない。描く数を減らして軽くする）
  const NEAR = RANGE + 30; let frame = 0, nearList = [], farGroups = [[], [], []]; const farAcc = [0, 0, 0], nearAt = { f: -1e9, x: 0, z: 0 }; // 近くの人の一覧（update）
  const M = new THREE.Matrix4(), P = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(); // 行列は鳥の翼と凧糸だけ（ほかの部品は part が直に書く）
  const Y = new THREE.Vector3(0, 1, 0), ZAX = new THREE.Vector3(0, 0, 1);
  const lam = (map) => new THREE.MeshLambertMaterial({ color: 0xffffff, map: map || null });
  const inst = (geo, n, map) => { const m = new THREE.InstancedMesh(geo, lam(map), n); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; return m; };
  // 描く人だけを前から詰めて書き込む（部品ごとの書き込み位置は mesh.ni。5.1-02 で Map から部品の入れ物の項目に）
  // 人の置き方（base）：位置 (BX, BY, BZ)・向き（y軸まわり。cos BC・sin BS）・大きさ BK。M.compose(位置, y軸まわりの回転, 大きさ) と同じ
  let BX = 0, BY = 0, BZ = 0, BC = 1, BS = 0, BK = 1;
  const base = (x, y, z, yaw = 0, k = 1) => { BX = x; BY = y; BZ = z; BC = Math.cos(yaw); BS = Math.sin(yaw); BK = k; };
  // 部品の置き方：人の置き方 × 部品の位置（x,y,z）× 回転（x軸まわり a）× 大きさ。色 col。
  // 行列を組んで掛ける代わりに、できあがりの 16 個の数を直に書く（5.1-02。前は部品ごとに Matrix4 の compose と掛け算と写しをしていた）
  const part = (mesh, col, x, y, z, a = 0, sx = 1, sy = 1, sz = 1) => {
    const i = mesh.ni++;
    const e = mesh.instanceMatrix.array, o = i * 16, ca = a ? Math.cos(a) : 1, sa = a ? Math.sin(a) : 0, c = BC * BK, s = BS * BK;
    e[o] = c * sx; e[o + 1] = 0; e[o + 2] = -s * sx; e[o + 3] = 0;
    e[o + 4] = s * sa * sy; e[o + 5] = BK * ca * sy; e[o + 6] = c * sa * sy; e[o + 7] = 0;
    e[o + 8] = s * ca * sz; e[o + 9] = -BK * sa * sz; e[o + 10] = c * ca * sz; e[o + 11] = 0;
    e[o + 12] = BX + c * x + s * z; e[o + 13] = BY + BK * y; e[o + 14] = BZ - s * x + c * z; e[o + 15] = 1;
    const q = mesh.instanceColor.array, k = i * 3; q[k] = col.r; q[k + 1] = col.g; q[k + 2] = col.b;
  };
  // 肘から先の部品：肩 (x,y,z) で a1 回し、len 下（肘）で a2 回し、さらに dy 下げた所。x軸まわりの回転だけなので、角度を足して1つの part にできる
  // 老人・拝む人の腰から上の傾き：支点 PV（腰）より上の高さ y の胴の芯の点の、高さと前への出（傾き th の cos CT・sin ST）
  let PV = 0.75, CT = 1, ST = 0;
  const upY = (y) => (y <= PV ? y : PV + (y - PV) * CT), upZ = (y) => (y <= PV ? 0 : (y - PV) * ST);
  const part2 = (mesh, col, x, y, z, a1, len, a2, dy = 0) => {
    const a = a1 + a2; part(mesh, col, x, y - len * Math.cos(a1) + dy * Math.cos(a), z - len * Math.sin(a1) + dy * Math.sin(a), a);
  };

  // 部品の色（毎コマ使う。5.1-02 で update の外へ出した）
  const SPARROWC = new THREE.Color(0x7a5a3c), RENDAIC = new THREE.Color(0x8a6a48);
  const HAORIC = new THREE.Color(0x24242c), APRONC = new THREE.Color(0x2a3a5a), KITEC = new THREE.Color(0xe0c8a0), LINEC = new THREE.Color(0x3a3430), PADDLEC = new THREE.Color(0xc89a6a);
  const COLLARC = new THREE.Color(0xe8e0d0), KIMONO_C = new THREE.Color(0xd8d0c0), ZORIC = new THREE.Color(0x8a7050), GETAC = new THREE.Color(0x5a4430);
  const GREYC = new THREE.Color(0xb8b4ac), CANEC = new THREE.Color(0x6a5238), CARTC = new THREE.Color(0x9a7a58), KAGOC = new THREE.Color(0x5a4232), HORSEC = new THREE.Color(0x6a4a30), OXC = new THREE.Color(0x2a2622);
  const SKINC = new THREE.Color(SKIN), HAIRC = new THREE.Color(HAIR), STRAWC = new THREE.Color(STRAW), LOADC = new THREE.Color(0xa88c5a), SWORDC = new THREE.Color(0x1e1c1a);
  // 雨の日（tenki.js。Godot の hito.gd と同じ色。推定）：番傘（油をひいた紙）・蛇の目傘（紺・赤・黒）・蓑
  const BANGASAC = new THREE.Color(0xb8925a), JANOMEC = [0x2c2e4a, 0x7a2a26, 0x3a3a36].map((v) => new THREE.Color(v)), MINOC = new THREE.Color(0x8c7a50);
  // 傘をさす人か（雨のとき）：手のあいている町の人の 8 割。笠・合羽の人、乗り物・舟・担ぎ手・徒歩渡し・座る人・子ども・物売りは除く。持つ手は右（提灯・杖・挟箱を右手に持つ人は左）
  const umbrella = (a, lamp) => {
    if (!rain || a.veh || a.ride || a.kg || a.kgPlayer || a.ninsoku || a.bearer || a.pusher || a.rider || a.horseRide || a.sit || a.row || a.kasa || a.kappa) return -1;
    if (a.type === "child" || a.type === "peddler" || a.kite || a.hane || a.komori || (Math.floor(a.rank * 997) * 7 + 3) % 10 >= 8) return -1;
    const k = lamp || a.old || a.tsue || a.hasami ? 1 : 0; return k === 1 && a.bundle === "hand" ? -1 : k; };
  // 蓑を着る人か（雨のとき）：笠の人（合羽の旅人は除く）・人足・担ぎ手・押す人・船頭・物売り
  const mino = (a) => !a.sit && !a.kappa && a.type !== "child" && !!(a.kasa || a.ninsoku || a.bearer || a.pusher || a.row || a.type === "peddler");

  // 路地を行き来する人を動かす（6.5-01）：筋の上を t だけ進み、端で折り返して w0〜w1 秒待つ。足軽が前 1.2m 内にいれば止まって待つ。
  // 井戸の前後 1.2m では、筋から横（s の側。0 なら右）へ 0.68m までよける。歩みの量を返す（Godot の hito.gd の _roji_move と同じ）
  function rojiMove(a, dt) {
    const q = a.roji, dx = (q.x1 - q.x0) / q.L, dz = (q.z1 - q.z0) / q.L; let step = 0;
    if (q.wait > 0) q.wait -= dt;
    else { const fx2 = dx * q.dir, fz2 = dz * q.dir;
      if (!(player && Math.hypot(player.x - a.x, player.z - a.z) < 1.2 && (player.x - a.x) * fx2 + (player.z - a.z) * fz2 > 0)) {
        const nt = Math.max(0, Math.min(q.L, q.t + q.dir * q.sp * dt)); step = Math.abs(nt - q.t); q.t = nt;
        if (nt <= 0 || nt >= q.L) { q.dir = -q.dir; q.wait = q.w0 + rnd() * (q.w1 - q.w0); } } }
    let sd = q.s; for (const wt of q.wells) { const d = Math.abs(q.t - wt); if (d < 1.2) { const side = q.s < 0 ? -0.68 : 0.68; sd += (side - sd) * Math.min(1, (1 - d / 1.2) * 2); } }
    const nx = q.x0 + dx * q.t + q.nx * sd, nz = q.z0 + dz * q.t + q.nz * sd;
    a.x = nx; a.z = nz; a.y = E.Walk.groundY(nx, nz); a.yaw = Math.atan2(dx * q.dir, dz * q.dir); return step;
  }
  E.People = {
    // 確かめ用（tools/perftest.mjs の --eval など）：お参りの参道の数・境内にいる人・拝んでいる人と、境内にいる人の場所（寺社の名ごとではなく点）
    visitStats() { const v = people.filter((a) => a.visit); return { sando: SANDO.size, visiting: v.length, praying: v.filter((a) => a.visit.wait > 0).length, at: v.slice(0, 8).map((a) => [+a.x.toFixed(1), +a.z.toFixed(1), a.visit.back ? "戻り" : "行き"]) }; },
    // 確かめ用：名前の寺社の参道の端に、歩いている人を n 人置いて、すぐお参りに入らせる（画面で拝む姿を撮るため）
    visitTest(name, n = 4) { const e = [...SANDO].find(([, v]) => v.name === name); if (!e) return 0; const [f, sd] = e, r = roads.find((x) => x.f === f); if (!r) return 0;
      const list = people.filter((a) => a.kind === "person" && !a.stand && !a.leader && !a.veh && !a.visit && !a.kg && !a.ride && !a.play && !a.kite && !a.hane && a.rank <= visibleFrac).slice(0, n);
      list.forEach((a, k) => { const p = sd.end ? r.c.at(-1) : r.c[0]; a.r = r; a.s = sd.end ? r.L : 0; a.dir = sd.end ? 1 : -1; a.x = p[0]; a.z = p[1]; a.visit = { pts: [[a.x, a.z], ...sd.path((k / Math.max(1, n - 1) - 0.5) * 1.6)], i: 1, back: false, wait: 0, face: sd.face }; });
      return list.length; },
    // 確かめ用：旅の人を種類ごとに1人ずつ、(x, z) から (dx, dz) おきに並べて立たせ、yaw の向きに向ける（画面で形を撮るため。連れは連れから外す。馬子は馬と乗る人ごと）
    lineup(x, z, dx, dz, yaw) { const want = [["旅人", (a) => a.furiwake], ["旅人", (a) => a.kappa], ["旅人", (a) => a.type === "woman"], ["巡礼"], ["飛脚"], ["bushi"], ["挟箱"], ["馬子", (a) => people.some((r) => r.leader === a && r.horseRide)]]; let i = 0, used = new Set();
      for (const [k, f] of want) { const p = people.find((a) => !used.has(a) && (a.role || a.tabi) === k && (!f || f(a))); if (!p) continue; used.add(p); p.leader = null; p.stand = true; p.visit = null; p.x = x + dx * i; p.z = z + dz * i; p.y = E.Walk.groundY(p.x, p.z); p.yaw = yaw; p.rank = 0; i += k === "馬子" ? 0 : 1; }
      return i; },
    // 確かめ用：町人の男を n 人（前掛け・頬かむり・老人・縞や格子の着物などの違う人を選んで）、(x, z) から (dx, dz) おきに並べて立たせ、yaw の向きに向ける（7.6-01。人の部品の見比べ）
    lineupMen(x, z, dx, dz, yaw, n = 6) { const tests = [(a) => !a.apron && !a.scarf && !a.old && !a.pat, (a) => a.apron, (a) => a.scarf, (a) => a.pat === 1, (a) => a.pat === 2, (a) => a.old, (a) => a.bundle === "back", (a) => true]; let i = 0; const used = new Set();
      for (const t of tests) { if (i >= n) break; const p = people.find((a) => a.type === "man" && !used.has(a) && !a.roji && !a.sit && !a.veh && !a.ride && !a.kg && !a.leader && !a.horseRide && t(a)); if (!p) continue; used.add(p);
        p.leader = null; p.stand = true; p.visit = null; p.x = x + dx * i; p.z = z + dz * i; p.y = E.Walk.groundY(p.x, p.z); p.yaw = yaw; p.rank = 0; i++; }
      return i; },
    // 確かめ用：武士（羽織あり・なし）・振り売り（笠・頬かむり）・女（若い・縞・老人・包みを下げる）・子ども・子守・町人の男（前掛け・頬かむり・老人）・旅の人（合羽・振分荷物と笠・女）・挟箱持ちを、
    // 1人ずつ (x, z) から (dx, dz) おきに並べて立たせ、yaw の向きに向ける（7.6-03。人の部品の見比べ）。from・n で並べる範囲（並べた人数を返す）
    lineupAll(x, z, dx, dz, yaw, from = 0, n = 99) { const T = [(a) => a.type === "samurai" && a.haori, (a) => a.type === "samurai" && !a.haori, (a) => a.type === "peddler" && a.kasa && !a.scarf, (a) => a.type === "peddler" && a.scarf,
        (a) => a.type === "woman" && !a.tabi && !a.old && !a.bundle && !a.pat, (a) => a.type === "woman" && !a.tabi && a.pat === 1, (a) => a.type === "woman" && !a.tabi && a.old, (a) => a.type === "woman" && !a.tabi && a.bundle === "hand",
        (a) => a.type === "child" && !a.komori, (a) => a.komori, (a) => a.type === "man" && !a.tabi && a.apron, (a) => a.type === "man" && !a.tabi && a.scarf, (a) => a.type === "man" && !a.tabi && a.old,
        (a) => a.tabi && a.kappa, (a) => a.tabi && a.furiwake && a.kasa, (a) => a.tabi && a.type === "woman", (a) => (a.role || a.tabi) === "挟箱"].slice(from, from + n); let i = 0; const used = new Set();
      for (const t of T) { const p = people.find((a) => !used.has(a) && a.kind === "person" && !a.roji && !a.sit && !a.veh && !a.ride && !a.kg && !a.horseRide && !a.play && !a.kite && !a.hane && !a.season && !a.visit && t(a)); if (!p) continue; used.add(p);
        p.leader = null; p.stand = true; p.x = x + dx * i; p.z = z + dz * i; p.y = E.Walk.groundY(p.x, p.z); p.yaw = yaw; p.rank = 0; i++; } // 連れ（武士の供の挟箱持ちなど）も連れから外して並べる
      return i; },
    // 確かめ用：動物を (x, z) のまわりに集める（7.6-04。動物の部品の見比べ）：犬2匹・猫1匹を (dx, dz) おきに並べ、その先に馬を引く人・牛を引く人を立たせ、
    // 雀の群れを手前に、烏と鳶を頭の上の低い所に回らせる。並べた数を返す
    lineupAnimals(x, z, dx, dz, yaw) { let i = 0; const put = (o) => { o.x = x + dx * i; o.z = z + dz * i; o.y = E.Walk.groundY(o.x, o.z); o.yaw = yaw; i++; };
      for (const d of dogs.slice(0, 2)) { d.stand = true; d.rank = 0; put(d); }
      if (this.cats[0]) put(this.cats[0]);
      for (const v of ["horse", "ox"]) { const p = people.find((a) => a.veh === v && !a.ride); if (!p) continue; i += 1.5; p.stand = true; p.rank = 0; put(p); i += 0.5; }
      const fl = this.flocks[0]; if (fl) { fl.cx = x + dx * 1.5 - dz * 1.5; fl.cz = z + dz * 1.5 + dx * 1.5; fl.fly = 0; }
      this.birds.slice(0, 2).forEach((b, k) => { b.cx = x + dx * 2; b.cz = z + dz * 2; b.rad = 3; b.h = 3.5 + k; b.w = 0.15; }); // 烏
      const t = this.birds.find((b) => b.tobi); if (t) { t.cx = x + dx * 3; t.cz = z + dz * 3; t.rad = 4; t.h = 6; t.w = 0.1; } // 鳶
      return i; },
    // 確かめ用：人の内訳（旅の人の種類・役目ごとの数）
    mix() { const m = {}; for (const a of people) { const k = a.role || a.tabi || a.type || a.kind; m[k] = (m[k] || 0) + 1; } return m; },
    // 確かめ用：人と犬の一覧そのもの（Godot へ書き出す道具 tools/godot/export_hito.js が読む。6.3-03）
    get agents() { return { people, dogs, RANGE, NEAR }; },
    // Godot へ書き出す道具（export_hito.js）用：お参りの道すじ（参道の道・行き止まりの端・拝む向き・道すじのずれ j＝0 と 1 の点。点は j について一次なので、2つで全部が決まる。6.6-22）
    get sando() { return [...SANDO].map(([f, v]) => ({ f, end: v.end, face: v.face, p0: v.path(0), p1: v.path(1) })); },
    build(scene) {
      const g = new THREE.Group(), C = (h) => new THREE.Color(h);
      // 人の種類・色を決める（歩く人・立ち止まる人の共通）
      const dress = (a, t = rnd()) => {
        // 割合は research/人口構成.md（男43%・女25%・子ども17%・振り売り10%・武士5%）
        a.type = t < 0.43 ? "man" : t < 0.68 ? "woman" : t < 0.85 ? "child" : t < 0.95 ? "peddler" : "samurai";
        a.hem = a.type === "woman" ? 0.04 : a.type === "samurai" ? 0.12 : a.type === "child" ? 0.3 : a.type === "man" ? 0.15 : 0.5; // 裾の高さ（町人の男はくるぶしの少し上までの着流し。2026-12-03 ユーザーの指摘で 0.5 から。振り売りは裾をからげて 0.5）
        a.sc = a.type === "child" ? 0.6 + rnd() * 0.15 : 0.97 + rnd() * 0.06; // 背丈（子どもは大人の6〜7割）
        a.kasa = a.type === "peddler" ? rnd() < 0.6 : a.type === "child" ? false : rnd() < 0.08;
        a.pat = a.type === "samurai" ? 0 : rnd() < 0.35 ? 1 : rnd() < 0.2 ? 2 : 0; // 0＝無地・1＝縞・2＝格子
        a.haori = a.type === "samurai" && rnd() < 0.7;                                     // 武士の羽織
        a.apron = a.type === "man" && rnd() < 0.3;                                          // 店の者の前掛け
        a.scarf = (a.type === "peddler" && rnd() < 0.4) || (a.type === "man" && rnd() < 0.1); // 手ぬぐいの頬かむり
        a.bundle = (a.type === "man" || a.type === "woman") ? (rnd() < 0.08 ? "hand" : a.type === "man" && rnd() < 0.06 ? "back" : null) : null; // 風呂敷包み（手に下げる／背負う）
        a.old = (a.type === "man" || a.type === "woman") && rnd() < 0.1; // 老人（腰が曲がり、杖をつき、ゆっくり歩く。髪は白い）
        a.komori = a.type === "child" && rnd() < 0.12; // 子守（赤子を背負う少女）
        if (a.komori) a.sc = Math.max(a.sc, 0.72);
        a.col = { kim: C(a.type === "woman" ? pick(WOMAN) : a.type === "child" ? pick(CHILD) : a.type === "samurai" ? pick([0x2a2a30, 0x3a3440, 0x2e3a3a]) : pick(KIMONO)), obi: C(pick(OBI)),
          leg: C(a.type === "peddler" && rnd() < 0.5 ? 0x34343e : SKIN) }; // 振り売りは股引のことも
        a.col.scarf = C(pick([0xe8e2d6, 0x3a4a6a, 0xd8cfb8])); a.col.bundle = C(pick([0x3a5a7a, 0x6a3a3a, 0x4a6a4a, 0x8a6a3a]));
        return a;
      };
      // 立ち止まる人：店先で品物を見る客（通町・大通りの見世の前）と、通りでの立ち話（2人が向き合う）
      const stander = (x, z, yaw, t) => { const a = dress({ kind: "person", stand: true, x, z, y: E.Walk.groundY(x, z), yaw, phase: 0, rank: rnd(), dodge: 0 }, t); people.push(a); return a; };
      for (const f of D.buildings.features) {
        const pr = f.properties;
        if (pr.facade !== "mise" || !["main", "major"].includes(pr.street_grade) || rnd() > (pr.street_grade === "main" ? 0.35 : 0.15)) continue;
        const q = f.geometry.coordinates[0].slice(0, 4).map((c) => E.toLocal(...c)), ix = q[3][0] - q[0][0], iz = q[3][1] - q[0][1], il = Math.hypot(ix, iz);
        const u = 0.25 + rnd() * 0.5, fx = q[0][0] + (q[1][0] - q[0][0]) * u, fz = q[0][1] + (q[1][1] - q[0][1]) * u;
        const x = fx - (ix / il) * 1.1, z = fz - (iz / il) * 1.1; // 店先から1.1m 通り側、店の方を向く
        if (E.Walk.canStand(x, z)) stander(x, z, Math.atan2(ix, iz) + (rnd() - 0.5) * 0.6, rnd() * 0.7 + 0.25);
      }
      for (let i = 0; i < nOf(60); i++) {
        let r = pickRoad(); if (!["main", "major"].includes(r.grade)) continue;
        const pt = at(r, rnd() * r.L), half = r.w / 2 - 2.5, l = (rnd() * 2 - 1) * Math.max(0, half);
        const cx = pt.x - pt.tz * l, cz = pt.z + pt.tx * l, ang = rnd() * Math.PI * 2, dx = Math.sin(ang) * 0.45, dz = Math.cos(ang) * 0.45;
        if (!E.Walk.canStand(cx + dx, cz + dz) || !E.Walk.canStand(cx - dx, cz - dz)) continue;
        stander(cx + dx, cz + dz, ang + Math.PI); stander(cx - dx, cz - dz, ang);
      }
      for (let i = 0; i < nOf(30); i++) {
        const r = pickRoad(); if (r.grade === "main") continue;
        const pt = at(r, rnd() * r.L), l = (rnd() < 0.5 ? -1 : 1) * Math.max(0, r.w / 2 - 1.6), cx = pt.x - pt.tz * l, cz = pt.z + pt.tx * l;
        // 3〜4人が輪になって回る（かごめかごめ・鬼ごっこ）。回る速さと向きは輪ごとに変える
        const nk = 3 + (rnd() < 0.4 ? 1 : 0), rad = 0.7 + rnd() * 0.5, w = (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.9);
        if (![0, 1, 2, 3].every((k) => E.Walk.canStand(cx + Math.sin(k * 1.57) * rad, cz + Math.cos(k * 1.57) * rad))) continue;
        for (let k = 0; k < nk; k++) { const k0 = stander(cx, cz, 0, 0.8); k0.play = { cx, cz, rad, w, ang: (k / nk) * Math.PI * 2 }; } // 0.8＝子ども
      }
      for (let i = 0; i < nOf(24); i++) {
        const r = pickRoad(); if (r.grade === "main") continue;
        const pt = at(r, rnd() * r.L), l = (rnd() * 2 - 1) * Math.max(0, r.w / 2 - 2), cx = pt.x - pt.tz * l, cz = pt.z + pt.tx * l;
        if (i % 2 === 0) { // 凧揚げ：子どもが空を見上げて糸を持つ。凧は風下の空に
          if (!E.Walk.canStand(cx, cz)) continue;
          const k = stander(cx, cz, rnd() * 6.28, 0.8); k.season = "shogatsu"; k.kite = { h: 14 + rnd() * 10, d: 10 + rnd() * 8, ph: rnd() * 6 };
        } else { // 羽根つき：2人が2.6m 離れて向き合い、羽根を打ち合う
          const ang = rnd() * 6.28, dx = Math.sin(ang) * 1.3, dz = Math.cos(ang) * 1.3;
          if (!E.Walk.canStand(cx + dx, cz + dz) || !E.Walk.canStand(cx - dx, cz - dz)) continue;
          const g = { t: rnd() * 2 }, k1 = stander(cx + dx, cz + dz, ang + Math.PI, rnd() < 0.5 ? 0.8 : 0.6), k2 = stander(cx - dx, cz - dz, ang, 0.8);
          for (const [k, o, side] of [[k1, k2, 0], [k2, k1, 1]]) Object.assign(k, { season: "shogatsu", hane: g, foe: o, side });
        }
      }
      // 井戸端会議：長屋の井戸の3つに1つで、女2〜3人が井戸を囲んで話す
      for (const f of D.facilities.features) {
        if (f.properties.kind !== "ido" || rnd() > 0.33) continue;
        const [cx, cz] = E.toLocal(...f.geometry.coordinates), n = 2 + (rnd() < 0.5 ? 1 : 0), a0 = rnd() * 6.28;
        for (let k = 0; k < n; k++) { const ang = a0 + (k / n) * Math.PI * 1.4, x = cx + Math.sin(ang) * 1.2, z = cz + Math.cos(ang) * 1.2;
          if (E.Walk.canStand(x, z)) stander(x, z, ang + Math.PI, 0.55); } // 0.55＝女
      }
      // 座っている人（3.10）：表通りの店の間の番頭・手代・客と、自身番の番人。舟の船頭・客（boats.js の舟に乗せる）
      const sitter = (x, y, z, yaw, t, o = {}) => { const a = dress({ kind: "person", stand: true, sit: true, x, z, y, yaw, phase: 0, rank: rnd(), dodge: 0 }, t);
        Object.assign(a, { kasa: false, bundle: null, old: false, komori: false, scarf: false }, o); people.push(a); return a; };
      const W3 = new THREE.Vector3();
      for (const f of D.buildings.features) {
        const pr = f.properties;
        if (pr.kind !== "machiya" || pr.facade === "koshi" || pr.special === "fushin" || !E.Machiya.GOODS[pr.trade] || !["main", "major"].includes(pr.street_grade)) continue;
        const P = E.Town.placeOf(f), S = E.Machiya.shopDepth(P.D); if (P.F <= 3 || S < 2.4) continue;
        const at = (lx, lz) => W3.set(lx, 0.45, lz).applyMatrix4(P.m), e = P.m.elements, out = Math.atan2(-e[8], -e[10]); // 通りの方（建物の -z）を向く
        let p = at(P.F - 0.75, S - 0.6); sitter(p.x, p.y, p.z, out, 0.2, { haori: true, apron: false, role: "番頭" });       // 帳場格子の内の番頭
        if (rnd() < 0.8) { p = at(P.F * 0.35, 1.75); sitter(p.x, p.y, p.z, out, 0.2, { apron: true, haori: false, role: "手代" }); } // 品物を見せる手代
        if (rnd() < 0.4) { p = at(P.F * 0.35 + (rnd() - 0.5) * 0.4, 0.45); sitter(p.x, p.y, p.z, out + Math.PI, rnd() < 0.55 ? 0.5 : 0.2, { apron: false }); } // 上がり框に座る客
      }
      for (const f of D.facilities.features) {
        const k = f.properties.kind; if (k !== "jishinban" && k !== "kosatsu") continue;
        const [x, z] = E.toLocal(...f.geometry.coordinates), r = -(f.properties.bearing || 0) * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
        const at = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs], front = Math.atan2(-sn, -cs); // 小屋の正面（-z）の向き
        if (k === "jishinban") { // 板敷きに座る番人（夜も詰めている）。2人目は文机の書役
          const y0 = E.elevLocal(x, z), hi = Math.max(0, ...[[-1.8, -1.35], [1.8, -1.35], [1.8, 1.35], [-1.8, 1.35]].map(([a, b]) => E.elevLocal(...at(a, b)) - y0));
          let p = at(-0.3, -0.85); sitter(p[0], y0 + hi + 0.45, p[1], front, 0.2, { rank: 0, role: "番人" });
          if (rnd() < 0.5) { p = at(1.1, -0.5); sitter(p[0], y0 + hi + 0.45, p[1], front, 0.2, { rank: 0.3, role: "番人" }); }
        } else for (let i = 0; i < 4; i++) { // 高札を読む人（板の前に立ち、板の方を向く）
          const p = at(-2.2 + i * 1.4 + (rnd() - 0.5) * 0.4, -2.3 - rnd() * 0.8);
          if (E.Walk.canStand(p[0], p[1])) stander(p[0], p[1], front + Math.PI + (rnd() - 0.5) * 0.4, rnd() * 0.7 + 0.25);
        }
      }
      for (const b of E.Boats?.list || []) { // 舟：艫（とも）に立って櫓をこぐ船頭。猪牙舟には座った客、屋根舟には客2人、渡し舟には客を数人
        const ride = (o, t) => { const a = sitter(b.x, b.y, b.z, b.yaw, t, { ride: b, rank: b.rank, ...o }); return a; };
        ride({ sit: false, row: true, rz: -b.L / 2 + 0.6, rx: 0.1, ry: 0.42, role: "船頭", scarf: rnd() < 0.5 }, 0.2);
        if (b.kind === "takase") { ride({ sit: false, row: true, rz: b.L / 2 - 1.9, rx: -0.2, ry: 0.42, role: "船頭", scarf: true }, 0.2); ride({ rz: 2.2, rx: 0.2, ry: 0.42, role: "船頭" }, 0.2); } // 高瀬舟：船頭を含む4人のうち、舳先の竿・艫・中乗り
        if (b.kind === "choki") ride({ rz: 0.3, rx: 0, ry: 0.42, face: 0 }, rnd() < 0.3 ? 0.5 : 0.96);
        if (b.kind === "yane") { ride({ rz: 0.6, rx: -0.3, ry: 0.42, face: Math.PI / 2 }, 0.5); ride({ rz: -0.3, rx: 0.3, ry: 0.42, face: -Math.PI / 2 }, 0.96); }
        if (b.kind === "watashi" || b.kind === "umabune") ride({ sit: false, row: true, rz: b.L / 2 - 1.3, rx: -0.3, ry: 0.42, role: "船頭", scarf: rnd() < 0.5 }, 0.2); // 舳先で竿をさす船頭（竿は boats.js）
        // 渡し舟：横木に腰掛けた客（旅人・町人）。右の前から2つ目の席（z 1.0・x 0.6）は、足軽が乗るときの席なのであけておく（watashi.js の SEAT）
        if (b.kind === "watashi") for (const z of [-2.2, -0.6, 1.0, 2.6]) for (const x of [-0.6, 0.6]) if (!(z === 1.0 && x === 0.6) && rnd() < 0.7) ride({ rz: z + 0.25, rx: x + (rnd() - 0.5) * 0.15, ry: 0.5, face: 0 }, [0.2, 0.2, 0.5, 0.96][Math.floor(rnd() * 4)]);
        // 馬船：馬は荷を積んだまま横向きに乗る（国交省 1201）。馬子が舟の左の縁に立って口を取り、馬はその後ろ（舟の幅の向き）に立つ。荷を見る人が1人
        if (b.kind === "umabune") { for (const z of [-2.4, 1.6]) ride({ sit: false, rz: z, rx: -1.15, ry: 0.42, face: -Math.PI / 2, veh: "horse", role: "馬子", kasa: rnd() < 0.5 }, 0.2);
          ride({ rz: -0.4, rx: 0.9, ry: 0.5, face: Math.PI / 2 }, 0.2); }
      }
      // 徒歩渡し（scene.kachi。酒匂川。kachi.js）：川越し人足が旅人を肩車（kata）・輦台（rendai）で運び、川を行き来する。空で戻る人足（empty）も。
      // 人足は裸に褌（胴と脚は肌の色、帯の所を白に）。仮橋の季節は人足は出ず、旅人が仮橋を歩いて渡る。夜は渡さない（暮六ツ〜明け六ツ）。組の数・形は創作
      const ninsoku = (o) => { const a = dress({ kind: "person", x: 0, z: 0, y: 0, yaw: 0, phase: rnd() * 6, dodge: 0, ...o }, 0.2);
        Object.assign(a, { ninsoku: true, kasa: false, bundle: null, old: false, haori: false, apron: false, pat: 0, hem: 0.78, scarf: rnd() < 0.6, role: "川越し人足", sc: 0.98 + rnd() * 0.06 });
        a.col.kim = C(SKIN); a.col.leg = C(SKIN); a.col.obi = C(0xe8e2d6); a.col.scarf = C(rnd() < 0.5 ? 0xe8e2d6 : 0x3a4a6a); people.push(a); return a; };
      this.kachiGroups = [];
      for (const K of E.Kachi?.list || []) for (let i = 0; i < K.groups; i++) {
        const type = i % 3 === 1 ? "rendai" : i % 5 === 4 ? "empty" : "kata", sp = E.Kachi.spansOf(K)[i % Math.max(1, E.Kachi.spansOf(K).length)] || [0, K.L], G = { K, type, s0: Math.max(0, sp[0] - 5), s1: Math.min(K.L, sp[1] + 5), s: 0, dir: rnd() < 0.5 ? 1 : -1, wait: 0, step: 0, rank: 0.2 + rnd() * 0.35, x: 0, y: 0, z: 0, yaw: 0, walk: 0.9 + rnd() * 0.3 };
        G.s = G.s0 + rnd() * (G.s1 - G.s0); this.kachiGroups.push(G); // 組は流れ（水の中の区間）ごとに、水ぎわの 5m 外から向こうの水ぎわの 5m 外までを行き来する
        const rider = (o) => { const a = dress({ kind: "person", kg: G, rider: true, x: 0, z: 0, y: 0, yaw: 0, phase: rnd() * 6, dodge: 0, rank: G.rank, ...o }, rnd() < 0.25 ? 0.5 : rnd() < 0.3 ? 0.96 : 0.2);
          Object.assign(a, { old: false, komori: false, kasa: rnd() < 0.5, bundle: null }); people.push(a); return a; };
        if (type === "kata") { ninsoku({ kg: G, lx: 0, lz: 0, rank: G.rank, bearer: true }); rider({ lx: 0, lz: -0.08, hip: 1.5 }); }
        if (type === "rendai") { for (const [lx, lz] of [[-0.48, 1.25], [0.48, 1.25], [-0.48, -1.25], [0.48, -1.25]]) ninsoku({ kg: G, lx, lz, rank: G.rank, bearer: true }); rider({ lx: 0, lz: 0, hip: 1.45, role: "輦台" }); }
        if (type === "empty") { ninsoku({ kg: G, lx: -0.35, lz: 0, rank: G.rank }); ninsoku({ kg: G, lx: 0.4, lz: -0.6, rank: G.rank }); }
      }
      if (E.Kachi?.list?.length) this.kachiPlayer = ninsoku({ kgPlayer: true, lx: 0, lz: 0, rank: 0, bearer: true }); // 足軽を肩車して運ぶ人足（運ばれているときだけ出す）
      for (const a of people) if (a.play) a.season = "normal"; // 輪になる遊びは正月以外
      standers = people.length;
      // 連れ（leader の横や後ろについて歩く人）。off＝横（右が正）、back＝前後（後ろが負）
      const follower = (leader, t, off, back) => { const f = dress({ kind: "person", leader, off, back, x: leader.x, z: leader.z, y: leader.y, yaw: 0, phase: rnd() * 6, rank: leader.rank, dodge: 0 }, t); people.push(f); return f; };
      // 旅の人（4.4-05。2026-11-29。街道の場面だけ）：割合・持ち物・色はどれも創作（江戸後期の東海道の往来の一般的な姿から）。
      // 旅人（男。笠・振分荷物・道中合羽・脚絆・杖）、女の旅人（男の連れ）、巡礼・伊勢参り（白い着物・笠・杖。2〜4人の組）、
      // 飛脚（尻端折りで状箱を棒で担いで走る）、旅の武士と挟箱持ちの供。札の用語は role
      const KAPPA = [0x9a5a2e, 0x2a3448, 0x5a4630, 0x7a6a50], KYAHAN = [0x2a3448, 0xe0dccf, 0x34343e], WHITE = 0xe6e2d8;
      const tabi = (a, kind) => {
        a.tabi = kind; a.old = false; a.komori = false; a.apron = false; a.haori = false; a.bundle = null; a.scarf = false;
        if (kind === "tabi") { a.role = "旅人"; a.kasa = rnd() < 0.85; a.tsue = rnd() < (a.type === "woman" ? 0.5 : 0.35); a.col.leg = C(pick(KYAHAN));
          if (a.type === "woman") { a.bundle = rnd() < 0.4 ? "back" : null; a.speed = 1.0 + rnd() * 0.15; }
          else { a.furiwake = rnd() < 0.75; a.kappa = rnd() < 0.3 ? C(pick(KAPPA)) : null; if (!a.furiwake && rnd() < 0.5) a.bundle = "back"; a.speed = 1.15 + rnd() * 0.3; } }
        if (kind === "junrei") { a.role = "巡礼"; a.kasa = true; a.tsue = true; a.pat = 0; a.col.kim = C(WHITE); a.col.obi = C(0xcfc8b8); a.col.leg = C(WHITE); a.speed = 1.0 + rnd() * 0.15; }
        if (kind === "hikyaku") { a.role = "飛脚"; a.run = true; a.hasami = true; a.kasa = false; a.scarf = true; a.col.scarf = C(0xe8e2d6); a.pat = 0; a.hem = 0.66; a.col.leg = C(SKIN);
          a.col.kim = C(pick([0x2a3448, 0x3a3a40, 0x4a3a2a])); a.speed = 2.6 + rnd() * 0.5; }
        if (kind === "tomo") { a.role = "挟箱"; a.hasami = true; a.kasa = rnd() < 0.5; a.pat = 0; a.col.kim = C(pick([0x2a2a30, 0x34404e])); a.col.leg = C(0x2a3448); }
        if (kind === "bushi") { a.kasa = rnd() < 0.7; a.speed = 1.1 + rnd() * 0.15; }
        return a;
      };
      // 町の中か（町家の 40m 升目とそのまわり）：町の外（道中）の街道では旅の人を 8割5分、町の中では 4割に
      const TOWN = new Set(); if (KAIDO) for (const f of D.buildings.features) { if (f.properties.kind !== "machiya") continue; const [x, z] = E.toLocal(...f.geometry.coordinates[0][0]); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) TOWN.add((Math.floor(x / 40) + i) * 100003 + Math.floor(z / 40) + j); }
      const inTown = (x, z) => TOWN.has(Math.floor(x / 40) * 100003 + Math.floor(z / 40));
      for (let i = 0; people.length - standers < PEOPLE; i++) {
        const a = dress(spawn("person"));
        if (KAIDO && onKaido(a.r) && rnd() < (inTown(a.x, a.z) ? 0.4 : 0.85)) { // 街道を行く人：道中はほとんど旅の人、町の中は4割
          const u = rnd(), sp = a.speed;
          if (u < 0.5) { dress(a, 0.2); a.speed = sp; people.push(tabi(a, "tabi")); }                                                     // 旅人（男ひとり）
          else if (u < 0.64) { dress(a, 0.2); people.push(tabi(a, "tabi")); a.speed = Math.min(a.speed, 1.1); tabi(follower(a, 0.55, 0.6, -0.1), "tabi").tabi = "tabi"; } // 男女の旅人
          else if (u < 0.8) { dress(a, rnd() < 0.6 ? 0.2 : 0.55); people.push(tabi(a, "junrei")); const n = 1 + Math.floor(rnd() * 3); // 巡礼・伊勢参りの組
            for (let k = 0; k < n; k++) tabi(follower(a, rnd() < 0.5 ? 0.2 : 0.55, k % 2 ? -0.55 : 0.55, -0.9 * (Math.floor(k / 2) + 1) + (k % 2 ? 0 : 0.2)), "junrei"); }
          else if (u < 0.88) { dress(a, 0.2); people.push(tabi(a, "hikyaku")); }                                                         // 飛脚
          else { dress(a, 0.97); people.push(tabi(a, "bushi")); tabi(follower(a, 0.2, 0.15, -1.6), "tomo"); }                            // 旅の武士と供
          continue;
        }
        if (a.type === "woman") a.speed *= 0.85;
        if (a.old) a.speed = 0.55 + rnd() * 0.2;
        if (a.type === "child") {
          if (rnd() < 0.6) { // 親子連れ：大人（母6割・父4割）が手を引く
            const parent = dress(a, rnd() < 0.6 ? 0.5 : 0.2); parent.speed = 0.85 + rnd() * 0.2; people.push(parent);
            follower(parent, 0.8, (rnd() < 0.5 ? 1 : -1) * 0.42, 0).hand = true;
          } else { // 子どもどうし：2〜3人が連れ立って歩く
            a.speed = 1.0 + rnd() * 0.4; people.push(a);
            follower(a, 0.8, 0.45, -0.2); if (rnd() < 0.5) follower(a, 0.8, 0.2, -0.9);
          }
          continue;
        }
        people.push(a);
        if (a.type !== "peddler" && rnd() < 0.08) { a.speed = Math.min(a.speed, 1.15); follower(a, rnd() < 0.5 ? 0.3 : 0.55, 0.6, -0.05); } // 大人の2人連れ
      }
      for (let i = 0; i < DOGS; i++) { const d = spawn("dog"); d.col = C(pick(DOG)); dogs.push(d); }
      // 乗り物：通町・大通りを行く。先頭の人が引く／担ぐ／馬を引く。駕籠と大八車は後ろにもう1人
      // 街道の場面（4.4-05）は荷馬（馬子が引く荷駄）を多く、大八車・牛を少なく。荷馬の2割には旅人が乗る（乗掛馬。荷の上に座る）
      const VEH = KAIDO ? [["cart", nOf(8)], ["kago", nOf(15)], ["horse", nOf(36)], ["ox", nOf(2)]] : [["cart", nOf(25)], ["kago", nOf(15)], ["horse", nOf(20)], ["ox", nOf(6)]];
      for (const [veh, num] of VEH) for (let i = 0, tries = 0; i < num && tries < 500; tries++) {
        const a = dress(spawn("person"), 0.2); if (!["main", "major"].includes(a.r.grade)) continue;
        a.veh = veh; a.speed = veh === "kago" ? 1.25 : veh === "ox" ? 0.6 + rnd() * 0.1 : 0.8 + rnd() * 0.2; a.kasa = rnd() < 0.3; a.old = false; people.push(a); i++;
        if (veh === "kago") { a.bearer = true; follower(a, 0.2, 0, -3.0).bearer = true; } // 前後の担ぎ手（棒の長さ3.4m）
        if (veh === "cart") follower(a, 0.2, 0, -3.6).pusher = true;                       // 後ろから押す人
        if (KAIDO && veh === "horse") { a.role = "馬子"; a.col.leg = C(0x2a3448); a.scarf = rnd() < 0.5; a.tabi = "umakata";
          if (rnd() < 0.2) { const r = tabi(follower(a, 0.2, 0, -1.9), "tabi"); r.horseRide = true; r.sit = true; r.role = "乗掛馬"; r.furiwake = false; r.tsue = false; } }
      }
      // 猫：店先・塀ぎわに座っている（昼も夜も）
      const cats = [];
      for (const f of D.buildings.features) {
        if (rnd() > 0.012) continue;
        const q = f.geometry.coordinates[0].slice(0, 4).map((c) => E.toLocal(...c)), ix = q[3][0] - q[0][0], iz = q[3][1] - q[0][1], il = Math.hypot(ix, iz);
        const u = rnd(), x = q[0][0] + (q[1][0] - q[0][0]) * u - (ix / il) * 0.35, z = q[0][1] + (q[1][1] - q[0][1]) * u - (iz / il) * 0.35;
        cats.push({ x, z, y: E.Walk.groundY(x, z), yaw: Math.atan2(-ix, -iz) + (rnd() - 0.5) * 1.5, col: C(pick([0xe6ddcc, 0x2c2622, 0xc08a50, 0x8a8278])), look: rnd() * 6 });
      }
      this.cats = cats;
      // 鳥：烏は町の上を低く輪を描いて飛び、鳶は高い所をゆっくり回る
      const birds = [];
      for (let i = 0; i < 36; i++) { const r = pickRoad(), pt = at(r, rnd() * r.L), tobi = i < 6;
        birds.push({ cx: pt.x, cz: pt.z, h: tobi ? 45 + rnd() * 30 : 12 + rnd() * 14, rad: tobi ? 40 + rnd() * 40 : 10 + rnd() * 25, w: (rnd() < 0.5 ? -1 : 1) * (tobi ? 0.08 : 0.25 + rnd() * 0.25),
          ang: rnd() * 6.28, flap: rnd() * 6, sc: tobi ? 1.6 : 1, col: C(tobi ? 0x6a5040 : 0x1c1a1c), tobi }); }
      this.birds = birds;
      const flocks = [];
      // 道ばたに置く。水の上（橋の線が橋板からずれている所のたもとなど）には置かない（2026-12-05。Godot へ移すときに見つけた：京橋のたもとで雀が川の上にいた）
      const placeFlock = (fl) => { for (let t = 0; t < 20; t++) { const r = pickRoad(), pt = at(r, rnd() * r.L), l = (rnd() < 0.5 ? -1 : 1) * Math.max(0, r.w / 2 - 0.8); fl.cx = pt.x - pt.tz * l; fl.cz = pt.z + pt.tx * l; if (!E.isWaterAt?.(fl.cx, fl.cz)) return; } };
      for (let i = 0; i < 50; i++) { const fl = { birds: [], fly: 0 }; placeFlock(fl);
        for (let k = 0, n = 5 + Math.floor(rnd() * 4); k < n; k++) fl.birds.push({ ox: (rnd() - 0.5) * 1.6, oz: (rnd() - 0.5) * 1.6, yaw: rnd() * 6.28, hop: rnd() * 3 });
        flocks.push(fl); }
      this.flocks = flocks; this.placeFlock = placeFlock;
      // 路地の人（6.5-01。2026-12-18）：裏長屋の路地（路地木戸から奥の端まで。路地木戸の roji_len_m。tools/lib/roji.mjs）に、
      // 鬼ごっこで奥の方を走って行き来する子ども（2〜3人）・木戸と部屋のあいだを行き来する住人（女・男・路地に入る振り売り）・戸口に立つ女（ときどき2人で立ち話）・
      // 向き合って遊ぶ子ども2人を置く。行き来する人は roji（路地の筋の両端・今の位置 t・向き dir・速さ sp・端で待つ秒 w0〜w1・井戸の位置 wells）。
      // 井戸（路地のまん中）の前後では、筋から横へよける。数・割合・動きは創作。ほかの人の並びを変えないよう、人をみな作ったあとに足す
      { const n0 = people.length, WELLS = D.facilities.features.filter((f) => f.properties.kind === "ido").map((f) => E.toLocal(...f.geometry.coordinates));
        for (const f of D.facilities.features) { const p = f.properties; if (p.kind !== "rojikido" || !(p.roji_len_m > 6)) continue;
          const [gx, gz] = E.toLocal(...f.geometry.coordinates), b = ((p.roji_bearing ?? p.bearing ?? 0) * Math.PI) / 180, wx = -Math.sin(b), wz = Math.cos(b), nx = Math.cos(b), nz = Math.sin(b), Lr = p.roji_len_m;
          const at = (t, sd) => [gx + wx * t + nx * sd, gz + wz * t + nz * sd];
          const wells = WELLS.filter(([x, z]) => Math.abs((x - gx) * nx + (z - gz) * nz) < 0.6).map(([x, z]) => (x - gx) * wx + (z - gz) * wz).filter((t) => t > 0 && t < Lr + 1);
          const walker = (t0, t1, sd, sp, w0, w1, type) => { const [x0, z0] = at(t0, 0), [x1, z1] = at(t1, 0), q = { x0, z0, x1, z1, nx, nz, L: t1 - t0, t: rnd() * (t1 - t0), dir: rnd() < 0.5 ? 1 : -1, s: sd, sp, w0, w1, wait: rnd() * w1, wells: wells.map((t) => t - t0) };
            const a = stander(x0, z0, 0, type); a.roji = q; return a; };
          if (rnd() < 0.4 && Lr > 10) { const t0 = Math.max(1.5, Lr * 0.35), n = 2 + (rnd() < 0.4 ? 1 : 0), sp = 1.9 + rnd() * 0.5; // 鬼ごっこ（同じ向きに走り、端で折り返す。少しずつずらす）
            const lead = walker(t0, Lr - 0.6, -0.3, sp, 0.3, 1.6, 0.8); lead.run = true;
            for (let k = 1; k < n; k++) { const c = walker(t0, Lr - 0.6, k % 2 ? 0.3 : 0, sp * (0.92 + rnd() * 0.1), 0.3, 1.6, 0.8); c.run = true; Object.assign(c.roji, { t: Math.max(0, lead.roji.t - k * 1.4 * lead.roji.dir), dir: lead.roji.dir, wait: 0 }); } }
          if (rnd() < 0.45) { const u = rnd(), t1 = Math.max(4, Lr * (0.55 + rnd() * 0.4)); // 木戸と部屋のあいだを行き来する住人（部屋の前で少し長く止まる）
            walker(0.6, Math.min(Lr - 0.5, t1), rnd() < 0.5 ? -0.25 : 0.25, u < 0.15 ? 0.9 : 0.85 + rnd() * 0.25, 3, 14, u < 0.15 ? 0.9 : u < 0.75 ? 0.55 : 0.2); }
          if (rnd() < 0.25) { const t = Lr * (0.4 + rnd() * 0.55), sd = rnd() < 0.5 ? -0.62 : 0.62, [x, z] = at(t, sd), face = Math.atan2(-nx * Math.sign(sd), -nz * Math.sign(sd)); // 戸口に立つ女（路地の方を向く）
            if (E.Walk.canStand(x, z)) { stander(x, z, face + (rnd() - 0.5) * 0.5, 0.55);
              if (rnd() < 0.4) { const [x2, z2] = at(t + 0.9, -sd); if (E.Walk.canStand(x2, z2)) stander(x2, z2, Math.atan2(x - x2, z - z2), 0.55); } } } // 向かいの戸口の女と立ち話
          if (rnd() < 0.2) { const t = Lr * (0.45 + rnd() * 0.5), [x1, z1] = at(t, -0.35), [x2, z2] = at(t, 0.35); // 向き合って遊ぶ子ども（めんこ・おはじきなど）
            if (E.Walk.canStand(x1, z1) && E.Walk.canStand(x2, z2)) { stander(x1, z1, Math.atan2(x2 - x1, z2 - z1), 0.8); stander(x2, z2, Math.atan2(x1 - x2, z1 - z2), 0.8); } }
        }
        standers += people.length - n0; this.rojiPeople = people.length - n0; }
      // 人と犬の入れ物の項目の並びをそろえる（5.1-02。2026-12-02）。作り方（歩く人・立ち止まる人・座る人・連れ・旅の人・人足…）ごとに項目の並びが違うと、
      // 毎コマ全員の項目（rank・leader・season・x・z…）を読むのがとても遅くなる（ブラウザの JavaScript は、並びの同じ入れ物の読み書きだけを速くする）。
      // 全員を同じ並びの入れ物に作り直し、人どうしの参照（連れの leader・羽根つきの相手 foe・足軽を運ぶ人足）を付け替える。RUN は動いているときに足す項目
      // 旅の人（旅人・巡礼・挟箱持ち・馬子など）と、働く男（駕籠かき・車を引く人と押す人・馬や牛を引く人・船頭）は、裾をからげた丈（0.5m。脚絆・脚が見える）。
      // 町人の男は着流し（0.15m）にした（2026-12-03）ので、ここで戻す（飛脚 0.66・川越し人足 0.78 は前から高い）
      for (const a of people) if (a.type === "man" && a.hem < 0.3 && (a.tabi || a.veh || a.bearer || a.pusher || a.row || a.role === "船頭" || a.role === "馬子")) a.hem = 0.5;
      { const RUN = ["x", "z", "y", "yaw", "phase", "rank", "s", "dir", "r", "lat", "latNow", "speed", "dodge", "idle", "acc", "skip", "step", "visit", "bow", "stand", "sit", "leader", "foe"];
        const keys = [...new Set([...RUN, ...[...people, ...dogs].flatMap((a) => Object.keys(a))])];
        const make = new Function("a", "return { " + keys.map((k) => `${k}: a.${k}`).join(", ") + " };");
        const map = new Map(); people = people.map((a) => { const b = make(a); map.set(a, b); return b; }); dogs = dogs.map((a) => make(a));
        for (const a of people) { if (a.leader) a.leader = map.get(a.leader); if (a.foe) a.foe = map.get(a.foe); }
        if (this.kachiPlayer) this.kachiPlayer = map.get(this.kachiPlayer); }
      const n = people.length;
      meshes = { upperArm: inst(GEO.upperArm, n * 2), foreArm: inst(GEO.foreArm, n * 2), neck: inst(GEO.neck, n), haori: inst(GEO.haori, n), apron: inst(GEO.apron, n),
        scarf: inst(GEO.scarf, n), lap: inst(GEO.lap, n), furoshiki: inst(GEO.furoshiki, n), musubi: inst(GEO.musubi, n), legs: inst(GEO.leg, n * 2), body: inst(GEO.body, n), bodyShima: inst(GEO.body, n, patternTex("shima")), bodyKoshi: inst(GEO.body, n, patternTex("koshi")),
        hand: inst(GEO.hand, n * 2), foot: inst(GEO.foot, n * 2), hairCap: inst(GEO.hairCap, n), collar: inst(GEO.collar, n), obi: inst(GEO.obi, n), head: inst(GEO.head, n), hair: inst(GEO.hair, n),
        kasa: inst(GEO.kasa, n), bangasa: inst(GEO.bangasa, n), mino: inst(GEO.mino, n), load: inst(GEO.load, n), furiwake: inst(GEO.furiwake, n), hasami: inst(GEO.hasami, n), swords: inst(GEO.swords, n), dogBody: inst(GEO.dogBody, DOGS), dogLegs: inst(GEO.dogLeg, DOGS * 4),
        cane: inst(GEO.cane, n), baby: inst(GEO.baby, n), cat: inst(GEO.cat, this.cats.length), birdBody: inst(GEO.birdBody, this.birds.length), wing: inst(GEO.wing, this.birds.length * 2),
        kite: inst(GEO.kite, 40), line: inst(GEO.line, 40), paddle: inst(GEO.paddle, 60), shuttle: inst(GEO.shuttle, 30), sparrow: inst(GEO.birdBody, 400),
        cart: inst(GEO.cart, 40), kago: inst(GEO.kago, 40), horse: inst(GEO.horse, 40), horseLeg: inst(GEO.horseLeg, 160), rendai: inst(GEO.rendai, Math.max(1, (this.kachiGroups || []).length)) };
      if (HITO && E.Models?.has("hito_otoko")) { const P = E.Models.pieces("hito_otoko"), G = (k) => hitoGeo(P.get("otoko_" + k) || []);
        const body = G("body");
        MO = { legs: inst(G("leg"), n * 2), foot: inst(G("foot"), n * 2), body: inst(body, n), bodyShima: inst(body, n, patternTex("shima")), bodyKoshi: inst(body, n, patternTex("koshi")),
          collar: inst(G("collar"), n), obi: inst(G("obi"), n), upperArm: inst(G("upperArm"), n * 2), foreArm: inst(G("foreArm"), n * 2), hand: inst(G("hand"), n * 2),
          neck: inst(G("neck"), n), head: inst(G("head"), n), hairCap: inst(G("hairCap"), n), hair: inst(G("hair"), n) };
        const add = (pre, o) => { for (const [k, m] of Object.entries(o)) if (m && m.isInstancedMesh && !MESHES_HITO.has(m)) { MESHES_HITO.add(m); meshes[pre + k] = m; } }; // 書き込み位置・数を、ほかの部品と一緒に毎コマ戻す
        const MESHES_HITO = new Set(); add("o_", MO); MO.bodies = [MO.body, MO.bodyShima, MO.bodyKoshi];
        if (E.Models.has("hito_onna")) { const Q = E.Models.pieces("hito_onna"), H = (k) => hitoGeo(Q.get("onna_" + k) || []), wb = H("body");
          MW = { ...MO, body: inst(wb, n), bodyShima: inst(wb, n, patternTex("shima")), bodyKoshi: inst(wb, n, patternTex("koshi")), collar: inst(H("collar"), n), obi: inst(H("obi"), n),
            musubi: inst(H("musubi"), n), upperArm: inst(H("upperArm"), n * 2), hairCap: inst(H("hairCap"), n), hair: inst(H("hair"), n), foot: inst(H("foot"), n * 2) };
          add("w_", MW); MW.bodies = [MW.body, MW.bodyShima, MW.bodyKoshi]; MW.womanHair = true; }
        if (E.Models.has("hito_dogu")) { const Q = E.Models.pieces("hito_dogu"), D = (k) => hitoGeo(Q.get("dogu_" + k) || []); MD = {};
          for (const k of ["kasa", "swords", "load", "haori", "kappa", "apron", "scarf", "cane", "furoshiki", "baby", "babyHead", "furiwake", "hasami", "kodomoCap"]) MD[k] = inst(D(k), n);
          add("d_", MD); }
        MK = { ...MO, hairCap: MD ? MD.kodomoCap : MO.hairCap, noHair: !!MD };
        // 影を落とすのは大きな部品だけ（胴・脚・腕・頭・笠・羽織など）。小さな部品は影の絵を描く回数と三角形が増えるわりに、影がほとんど見えない（7.6-03。2026-12-03）
        for (const o of [MO, MW, MD]) if (o) for (const k of ["collar", "obi", "hand", "foreArm", "neck", "hairCap", "hair", "foot", "musubi", "swords", "cane", "scarf", "babyHead", "kodomoCap", "apron"]) if (o[k]) o[k].castShadow = false;
        MKW = MW ? { ...MO, hairCap: MW.hairCap, hair: MW.hair, womanHair: true } : MO;
        if (E.Models.has("dobutsu")) { const Q = E.Models.pieces("dobutsu"), A = (k) => hitoGeo(Q.get("dobutsu_" + k) || []);
          MA = { dogBody: inst(A("dogBody"), DOGS), dogLegs: inst(A("dogLeg"), DOGS * 4), cat: inst(A("cat"), this.cats.length), birdBody: inst(A("bird"), this.birds.length),
            wing: inst(A("wing"), this.birds.length * 2), sparrow: inst(A("suzume"), 400), horse: inst(A("horse"), 40), ushi: inst(A("ushi"), 40), horseLoad: inst(A("horseLoad"), 40), horseLeg: inst(A("horseLeg"), 160) };
          add("a_", MA); } }
      MESHES = Object.values(meshes); BODIES = [meshes.body, meshes.bodyShima, meshes.bodyKoshi];
      for (const m of MESHES) { m.ni = 0; m.setColorAt(0, C(0xffffff)); g.add(m); }
      g.name = "人"; scene.add(g);
      this.update(0, 0, 0);
      return { people: people.length, standers, dogs: DOGS };
    },
    // 点 (x, y, z) にいる人・乗り物の用語（用語解説 glossary.js で使う）
    pick(x, y, z) {
      let hit = null;
      near(x, z, (o) => {
        if (hit) return;
        if (o.kind === "obj") { if (Math.hypot(o.x - x, o.z - z) < 0.9 && y < (o.leader.y || 0) + 1.6) hit = { term: { cart: "大八車", kago: "駕籠" }[o.leader.veh] || null }; return; }
        if (o.kind !== "person" || Math.hypot(o.x - x, o.z - z) > 0.3 || y < o.y || y > o.y + 1.6 * (o.sc || 1)) return;
        const t = o.role || (o.komori ? "子守" : o.type === "peddler" ? "振り売り" : o.type === "samurai" ? "二本差し" : o.veh === "cart" ? "大八車" : o.bearer ? "駕籠" : null);
        if (t) hit = { term: t };
      });
      return hit && hit.term ? hit : null;
    },
    // 足軽が (x, z) に立つと人にぶつかるか（walk.js の当たり判定で使う）
    setKake(v) { kake = v; }, // 走ってくる馬（naru_uma.js）
    hit(x, z, r) { let h = false; near(x, z, (o) => { if (!h && o.kind !== "dog" && Math.hypot(o.x - x, o.z - z) < r + 0.22) h = true; }); return h; },
    // 時刻に合わせて人通りを変える（昼は全員、朝夕は6割、夜は少し。木戸が閉まる夜四つ以降はほとんど出歩かない）
    setSeason(s) { season = s; },
    // (x, z) から r m 以内の人の数（雑踏の音の大きさに使う。升目の範囲＝まわり約6mより広いときは、升目を広げて数える）
    countNear(x, z, r) { let n = 0; const k = Math.ceil(r / CELLM); const i0 = Math.floor(x / CELLM), j0 = Math.floor(z / CELLM);
      for (let i = i0 - k; i <= i0 + k; i++) for (let j = j0 - k; j <= j0 + k; j++) { const l = grid.get(i * 100003 + j); if (l) for (const o of l) if (o.kind === "person" && Math.hypot(o.x - x, o.z - z) < r) n++; } return n; },
    get frac() { return visibleFrac; }, // 時刻による人通りの割合（boats.js で舟の数に使う）
    setHour(h) { hourFrac = h >= 7 && h <= 17 ? 1 : (h >= 5.5 && h < 7) || (h > 17 && h <= 19.5) ? 0.6 : h > 19.5 && h < 22 ? 0.15 : 0.05; visibleFrac = hourFrac * rainMult; },
    // 雨（tenki.js）：人通りを mult 倍に（小雨 0.7・大雨 0.4。子どもは割合 0.5 より下で出ないので、大雨では出ない）。町の人の多くは傘、笠の人・人足・担ぎ手・船頭・物売りは蓑。鳥は出ない
    setRain(on, mult) { rain = on; rainMult = mult; visibleFrac = hourFrac * rainMult; },
    // 毎コマ：全員を歩かせ、見ている場所 (fx, fz) の近くの人だけ描く
    update(dt, fx, fz) {
      if (!meshes.body) return;
      // 近くの人の一覧（5.1-02。2026-12-02）：見ている場所のまわり（NEAR 四方）にいる人を、20コマごとか、見ている場所が 5m 動いたときに選び直す。
      // 毎コマ回すのはこの一覧だけ（前は毎コマ全員 3,000人ほどを回していて、人の入れ物を読むだけで重かった）。
      // 一覧の外の人は、歩く人だけを3組に分けて1コマに1組ずつ進める（moveFar）。立ち止まる人・座る人・連れは、外にいる間は何もしない（連れは見える所に入ると先頭の人の所へ付く）。
      // 舟に乗る人・徒歩渡しの人は、舟・組の位置で選ぶ（いつも一覧に入れる）。NEAR は RANGE より 30m 広い：20コマ（約0.3秒）の間に 30m 歩く人はいないので、見える所に入る人は必ず一覧に入っている
      frame++;
      if (frame - nearAt.f >= 20 || Math.abs(fx - nearAt.x) > 5 || Math.abs(fz - nearAt.z) > 5) {
        nearAt.f = frame; nearAt.x = fx; nearAt.z = fz; nearList = []; farGroups = [[], [], []]; let k = 0;
        for (const a of people) { const o = a.leader || a;
          if (a.roji) { if (Math.abs(a.x - fx) < ROJI_R && Math.abs(a.z - fz) < ROJI_R) nearList.push(a); continue; } // 路地の人（6.5-01）：遠くからは家の陰なので、ROJI_R の内だけ動かして描く（外ではその場で止める。Godot の hito.gd も同じ）
          if (a.ride || a.kg || a.kgPlayer || (Math.abs(o.x - fx) < NEAR && Math.abs(o.z - fz) < NEAR)) nearList.push(a);
          else if (!a.leader && !a.stand) farGroups[k++ % 3].push(a); }
      }
      for (let g = 0; g < 3; g++) farAcc[g] += dt;
      { const g = frame % 3, d = farAcc[g]; farAcc[g] = 0;
        for (const a of farGroups[g]) { if (a.rank > visibleFrac || (a.type === "child" && visibleFrac < 0.5) || (a.season && (a.season === "shogatsu") !== (season === "shogatsu"))) continue; moveFar(a, d); } }
      // すれ違いのための升目と、足軽の位置
      grid.clear();
      const hidden = (a) => a.kgPlayer || (a.ninsoku && a.kg && E.Kachi.bridgeOn(a.kg.K)); // 徒歩渡し：足軽を運ぶ人足と、仮橋の季節の人足は当たり・用語に入れない
      // 升目に入れるのは、見ている場所のまわり（RANGE＋20m）の人と犬だけ（4.6-06。遠くの人のすれ違いは見えないので、よけ合わない。前は毎コマ全員を入れていた）
      const GR = RANGE + 20, inR = (a) => Math.abs(a.x - fx) < GR && Math.abs(a.z - fz) < GR;
      for (const a of nearList) if (a.rank <= visibleFrac && inR(a) && (!a.season || (a.season === "shogatsu") === (season === "shogatsu")) && !hidden(a)) gridAdd(a);
      for (const a of dogs) if (a.rank <= Math.max(0.3, visibleFrac) && inR(a)) gridAdd(a);
      player = E.Walk.foot ? { x: E.Walk.position[0], z: E.Walk.position[2] } : null;
      for (const a of nearList) if (a.veh && a.rank <= visibleFrac && inR(a)) { const fx3 = Math.sin(a.yaw), fz3 = Math.cos(a.yaw); for (const d of [-1.0, -2.0]) gridAdd({ kind: "obj", x: a.x + fx3 * d, z: a.z + fz3 * d, leader: a }); }
      for (const m of MESHES) m.ni = 0;
      const KS = E.Kachi;
      const KACHI_GAP = 3.5; // 徒歩渡しの組どうしの前後の間合い（輦台は前後 1.25m に担ぎ手がいる）
      for (const G of this.kachiGroups || []) { const K = G.K, br = KS.bridgeOn(K);
        if (G.wait > 0) { G.wait -= dt; G.step = 0; }
        else if (this.kachiGroups.some((O, j) => { if (O === G || O.K !== K || (O.dir !== G.dir && !(O.wait > 0))) return false; const ah = (O.s - G.s) * G.dir; return ah > 0 ? ah < KACHI_GAP : ah === 0 && j < this.kachiGroups.indexOf(G); }))
          G.step = 0; // 前（KACHI_GAP m 内）に同じ向きの組か、岸で待っている組がいたら、その後ろで待つ（追いついて重ならないように。2026-12-05）
        else { const sp = br ? G.walk : (G.type === "rendai" ? 0.45 : 0.55) * (KS.wetAt(K, G.s) ? 1 : 1.7); // 水の中はゆっくり
          G.s += G.dir * sp * dt; G.step = sp * dt;
          if (G.s <= G.s0 || G.s >= G.s1) { G.s = Math.max(G.s0, Math.min(G.s1, G.s)); G.dir *= -1; G.wait = 4 + rnd() * 14; } } // 岸で客を下ろして、向こうへ戻る
        // 右側通行（2026-12-05。向こうから来た組・運ばれる足軽と重ならないように）：道筋から進む向きの右へ LANE m。off は道筋の左右（+＝道筋の向きの右）で、岸で向きを変えて待つ間に反対側へ寄せる（毎秒 1m）
        const LANE = br ? 0.9 : KS.LANE, want = G.dir * LANE; /* 仮橋（幅 2.7m）では内側へ */ if (G.off === undefined) G.off = want; G.off += Math.max(-dt, Math.min(dt, want - G.off));
        const o = KS.at(K, G.s); const yoko = G.off + KS.deckOff(K, G.s); G.x = o.p[0] - o.t[1] * yoko; G.z = o.p[1] + o.t[0] * yoko; G.yaw = Math.atan2(o.t[0] * G.dir, o.t[1] * G.dir); G.y = KS.footY(K, G.s, !br);
        if (G.type === "rendai" && !br && G.rank <= visibleFrac && Math.abs(G.x - fx) < RANGE && Math.abs(G.z - fz) < RANGE) {
          base(G.x, G.y, G.z, G.yaw); part(meshes.rendai, RENDAIC, 0, 1.33, 0); } }
      const night = (E.Lights?.night || 0) > 0.3, carried = [];
      for (const a of nearList) {
        if (a.ride ? a.rank > Math.max(0.15, visibleFrac) : a.rank > visibleFrac || (a.type === "child" && visibleFrac < 0.5)) continue; // 舟の人は舟と同じ（夜も1艘目の渡し舟は出るので、その船頭・客も。2026-12-05。前は夜更けに船頭のいない舟が渡っていた）
        if (a.season && (a.season === "shogatsu") !== (season === "shogatsu")) continue; // 季節の遊び
        let step;
        if (a.leader) { // 連れ：leader の横・後ろの位置へ（leader の向きに合わせる）
          const L = a.leader; if (L.rank > visibleFrac) continue;
          const fx2 = Math.sin(L.yaw), fz2 = Math.cos(L.yaw), tx = L.x - fz2 * a.off + fx2 * a.back, tz = L.z + fx2 * a.off + fz2 * a.back;
          if (Math.abs(tx - fx) > RANGE || Math.abs(tz - fz) > RANGE) { a.x = tx; a.z = tz; a.yaw = L.yaw; continue; } // 見えない所の連れは位置だけ（足もとの高さは見える所に入ってから。5.1-02）
          step = Math.hypot(tx - a.x, tz - a.z); a.x = tx; a.z = tz; a.yaw = L.yaw; a.y = a.horseRide ? L.y + 1.45 : E.Walk.groundY(a.x, a.z); // 乗掛馬の旅人は馬の背の荷の上（座る形は 0.5m 下げて描く）
          if (a.horseRide) step = 0;
          if (step > 3) step = 0; // 最初の1コマ
        } else if (a.roji) { step = rojiMove(a, dt); // 路地を行き来する人（6.5-01）
        } else if (a.play) { // 輪になって回る子ども
          const q = a.play; q.ang += q.w * dt;
          const nx = q.cx + Math.sin(q.ang) * q.rad, nz = q.cz + Math.cos(q.ang) * q.rad;
          step = Math.hypot(nx - a.x, nz - a.z); a.x = nx; a.z = nz; a.y = E.Walk.groundY(nx, nz);
          a.yaw = q.ang + (q.w > 0 ? Math.PI / 2 : -Math.PI / 2); if (step > 3) step = 0;
        } else if (a.kite) { step = 0; a.kite.ph += dt; a.yaw += Math.sin(a.kite.ph * 0.3) * dt * 0.1;  // 凧を見上げて、ゆっくり向きを変える
        } else if (a.hane) { step = 0; if (a.side === 0) a.hane.t += dt; a.yaw = Math.atan2(a.foe.x - a.x, a.foe.z - a.z);
        } else if (a.kg || a.kgPlayer) { // 徒歩渡しの組（人足・運ばれる旅人）と、足軽を運ぶ人足
          const G = a.kgPlayer ? E.Kachi?.riding : a.kg; if (!G) continue;
          const br = !a.kgPlayer && E.Kachi.bridgeOn(G.K); if (a.ninsoku && br) continue; // 仮橋の季節は人足は出ない
          const fx2 = Math.sin(G.yaw), fz2 = Math.cos(G.yaw), lx = a.lx || 0, lz = a.lz || 0;
          a.x = G.x - fz2 * lx + fx2 * lz; a.z = G.z + fx2 * lx + fz2 * lz; a.yaw = G.yaw;
          a.sit = a.rider && !br; a.stand = a.sit; // 運ばれる旅人は肩・台の上に座る。仮橋の季節は自分で歩く
          a.y = a.rider ? (br ? E.Walk.groundY(a.x, a.z) : G.y + a.hip) : G.y; step = a.sit ? 0 : a.kgPlayer ? 0.012 : G.step || 0;
        } else if (a.ride) { // 舟の上の決まった所に乗る（舟の向き yaw、右手が +rx）
          const b = a.ride, sy = Math.sin(b.yaw), cy = Math.cos(b.yaw); step = 0;
          a.x = b.x + sy * a.rz + cy * a.rx; a.z = b.z + cy * a.rz - sy * a.rx; a.y = b.y + a.ry; a.yaw = b.yaw + (a.face || 0); if (a.row) a.phase += dt * 2.2;
        } else if (Math.abs(a.x - fx) > RANGE || Math.abs(a.z - fz) > RANGE) { // 見えない所の人は、3コマに1回まとめて、軽い歩かせ方で歩かせる（moveFar。5.1-02）
          a.acc = (a.acc || 0) + dt; a.skip = (a.skip || 0) + 1; if (a.skip % 3) continue; moveFar(a, a.acc); a.acc = 0; continue;
        } else step = move(a, dt);
        a.step = step;
        a.phase += (step / ((a.run ? 1.1 : 0.65) * a.sc)) * Math.PI; // 1歩ごとに半周（背丈に合わせた歩幅。走る飛脚は大股）
        if (Math.abs(a.x - fx) > RANGE || Math.abs(a.z - fz) > RANGE) continue;
        const far = Math.abs(a.x - fx) > 35 || Math.abs(a.z - fz) > 35; // 遠くの人は細かい部品（衿・首・手・足・肘から先・後ろ髪・小物）を省く
        if (a.sit && far && !a.ride && !a.kg && !a.horseRide) continue; // 店の中・小屋の中の人は、遠くからは見えないので描かない（馬の上の人は描く）
        const sw = a.row ? 0 : Math.sin(a.phase) * (step > 0 ? (a.old ? 0.25 : a.run ? 0.8 : 0.45) : 0), bob = Math.abs(Math.cos(a.phase)) * 0.025, c = a.col;
        // 乗り物（先頭の人の後ろに置く。上下に揺れないよう人とは別に置く）
        if (a.veh) {
          base(a.x, a.y, a.z, a.yaw);
          const bk = a.veh === "kago" ? -1.5 : a.veh === "cart" ? -2.6 : -1.9; // 馬・牛は引く人の後ろ
          if (a.veh === "cart") part(meshes.cart, CARTC, 0, 0, bk);
          if (a.veh === "kago") part(meshes.kago, KAGOC, 0, 0, bk);
          if (a.veh === "horse" || a.veh === "ox") { const ox = a.veh === "ox", col = ox ? OXC : HORSEC, w = ox ? 1.3 : 1, h = ox ? 0.85 : 1; // 牛は低く幅広く、色は黒
            if (MA) { part(ox ? MA.ushi : MA.horse, col, 0, 0, bk); part(MA.horseLoad, LOADC, 0, 0, bk, 0, ox ? 1.15 : 1, h, ox ? 0.95 : 1); } // Blender の牛は牛の形（今の図形は馬を低く広げて使う）。荷は別の色
            else part(meshes.horse, col, 0, 0, bk, 0, w, h, ox ? 0.95 : 1);
            [[-0.15, 0.5], [0.15, 0.5], [-0.15, -0.5], [0.15, -0.5]].forEach(([x, z], k) => part((MA || meshes).horseLeg, col, x * w, 0.95 * h, bk + z, (k === 0 || k === 3 ? sw : -sw) * 0.8, ox ? 1.3 : 1, h, ox ? 1.3 : 1)); }
        }
        base(a.x, a.y + bob - (a.sit ? 0.5 * a.sc : 0), a.z, a.yaw, a.sc); // 座る人は0.5m下げ、脚の代わりに膝を描く
        // 夜道を行く大人は提灯を右手に下げる（光は lights.js）
        const lamp = night && !a.stand && !a.leader && a.type !== "child" && !a.veh && a.type !== "peddler" && carried.length < 300;
        const umb = umbrella(a, lamp); // 傘を持つ手（-1 なし・0 右・1 左）
        if (lamp) carried.push([BX + BK * (-0.22 * BC + 0.32 * BS), BY + BK * 0.62, BZ + BK * (0.22 * BS + 0.32 * BC)]); // 右手の先（人の置き方で (-0.22, 0.62, 0.32) を動かした所）
        // 老人は腰から上を前へ傾ける（腰＝裾か0.75mの高い方を支点に、胴・衿・腕・頭を一緒に回す。首だけ曲げると不自然）。お参りで拝む人（a.bow）も同じ形で頭を下げる
        const hem = a.sit ? 0.5 : a.hem; // 座る人は胴の下端を床（0.5m下げた所）に
        // 近くの人は Blender の部品（7.6）：女は MW、子どもは MK（子守は MKW）、ほかの男（町人・武士・振り売り・旅の人・働く男）は MO。持ち物・かぶり物は Dg
        const woman = a.type === "woman", near = MO && !far;
        const Mo = !near ? meshes : woman ? (MW || meshes) : a.type === "child" ? (a.komori ? MKW : MK) : MO, BD = Mo === meshes ? BODIES : Mo.bodies;
        const Dg = near && MD ? MD : meshes, slv = a.haori ? HAORIC : c.kim; // 羽織の人は袖も羽織の色
        const th = a.old ? 0.38 : a.bow ? 0.42 : a.run ? 0.14 : 0, pv = Math.max(hem, 0.75), ct = th ? Math.cos(th) : 1, st = th ? Math.sin(th) : 0;
        PV = pv; CT = ct; ST = st; // 高さ y の胴の芯の点は (upY(y), upZ(y))＝(高さ, 前への出)
        // 胴の下端（支点より下なら後ろへ）
        part(BD[a.pat || 0], c.kim, 0, hem < pv ? pv + (hem - pv) * ct : hem, hem < pv ? (hem - pv) * st : 0, th, a.type === "samurai" ? 1.1 : 1, 1.3 - hem, 1);
        if (a.sit) part(meshes.lap, c.kim, 0, 0.6, 0.16);
        if (!far && !a.ninsoku) part(Mo.collar, a.type === "samurai" ? KIMONO_C : COLLARC, 0, pv - pv * ct, -pv * st, th); // 支点まわりに回す
        part(Mo.obi, c.obi, 0, upY(0.95), upZ(0.95), th);
        for (let k = 0; k < 2; k++) { const sx = k ? 0.07 : -0.07;
          if (!woman && !a.sit && (a.hem >= 0.3 || a.type !== "man")) part(Mo.legs, c.leg, sx, 0.8, 0, (k ? -sw : sw));
          else if (!far && !woman && !a.sit) { const r = k ? -sw : sw; part(Mo.legs, c.leg, sx, 0.8 - 0.6 * Math.cos(r), -0.6 * Math.sin(r), r, 0.8, 0.25, 0.8); } // 着流しの男：裾の下のすねだけ（前は何もなく、草履だけが裾から離れて歩いて見えた。2026-12-26）
          if (!far && !a.sit) part(Mo.foot, woman ? GETAC : ZORIC, sx, 0.8, 0, woman ? (k ? -sw : sw) * 0.4 : (k ? -sw : sw)); // 女は裾の下で小さく歩く
          const carry = a.type === "peddler" && k === 0; // 振り売りは右手で天秤棒を押さえる（前向き＝+z のとき右は -x）。上腕を前下へ、肘から先を上へ曲げて、肩の前の棒を握る（2026-12-03。前は腕をまっすぐ上へ上げて、手が棒より 0.3m 上にあった）
          const pole = a.hasami && k === 0; // 飛脚・挟箱持ちは、右手で肩の棒の前の端を握る（肘を曲げて胸の前）
          const staff = a.tsue && k === 0; // 旅人・巡礼は右手で杖をつく
          const holding = a.hand && (a.off > 0 ? k === 1 : k === 0); // 親の側の手（子が親の右にいるときは左手＝+x 側）。親とつなぐので前へ少し上げ、振らない
          // 駕籠の担ぎ手は右手で棒を押さえる。大八車は前の人が両手で梶棒を後ろ手に引き、後ろの人は両手を前に出して押す。馬を引く人は左手で手綱
          const armA = a.row ? -1.05 + Math.sin(a.phase + k * 0.3) * 0.35 : umb === k ? -0.15 : a.sit ? -0.45 : lamp && k === 0 ? -0.55 : carry ? -0.9 : holding ? -0.5 : a.bearer && k === 0 ? -2.6 : a.veh === "cart" ? 0.5 : a.pusher ? -1.0 : (a.veh === "horse" || a.veh === "ox") && k === 1 ? 0.5 : pole ? -0.9 : (a.old || staff) && k === 0 ? -0.5 : (k ? sw : -sw) * (woman ? 0.4 : 0.7);
          const sh0 = upY(1.27), sh1 = upZ(1.27);
          // 肘の曲がり：歩くときは腕を前へ振るほど曲げる。棒を押さえる・引く・押す・手をつなぐ手はほぼまっすぐ
          const straight = holding || (a.bearer && k === 0) || a.veh === "cart" || a.pusher;
          const bag = a.bundle === "hand" && k === 1; // 左手に風呂敷包みを下げる
          const elbow = a.row ? -0.45 : a.sit ? -1.0 : carry ? -1.7 : straight ? 0 : bag ? -0.1 : pole ? -1.3 : (a.old || staff) && k === 0 ? -0.6 : -(0.25 + Math.max(0, -armA) * 0.6);
          let arm1 = bag ? 0.05 : armA;
          if (a.kite && k === 0) arm1 = -1.9;                                                    // 右手を上げて凧糸を持つ
          let swing = 0; if (a.hane && k === 0) { const f = (a.hane.t % 2) / 2, hit = a.side === 0 ? f < 0.15 : f > 0.5 && f < 0.65; swing = hit ? -1.4 : -0.6; arm1 = swing; } // 羽子板を振る
          part(Mo.upperArm, slv, sx * 2.9, sh0, sh1, arm1, 1, far ? 1.9 : 1, 1);
          if (!far) { part2(Mo.foreArm, slv, sx * 2.9, sh0, sh1, arm1, 0.28, elbow); part2(Mo.hand, SKINC, sx * 2.9, sh0, sh1, arm1, 0.28, elbow); }
          if (bag) part2(Dg.furoshiki, c.bundle, sx * 2.9, sh0, sh1, arm1, 0.28, elbow, -0.45);
          if (a.hane && k === 0) part2(meshes.paddle, PADDLEC, sx * 2.9, sh0, sh1, arm1, 0.28, elbow);
        }
        const hrh = woman || Mo.womanHair ? 1.53 : 1.55, hd0 = upY(1.43), hd1 = upZ(1.43), hr0 = upY(hrh), hr1 = upZ(hrh), ht = -th * 0.6; // 頭は胴の先に。顔は少し起こして前を見る
        if (!far) part(Mo.neck, SKINC, 0, upY(1.32), upZ(1.32), th);
        const bd = Dg === MD; // Blender の羽織・合羽は伸ばさない（今の図形は円柱を伸ばして使う）
        if (a.haori) part(Dg.haori, HAORIC, 0, 0.72, 0, th, 1.0, bd ? 1 : 0.6, 1);           // 羽織は腰の下から肩まで
        else if (a.kappa) { if (bd) part(MD.kappa, a.kappa, 0, upY(0.82), upZ(0.82), th); else part(meshes.haori, a.kappa, 0, upY(0.82), upZ(0.82), th, 1.3, 0.5, 1.3); } // 道中合羽（肩から広がる短い合羽。今の図形は羽織の形を広げて使う）
        if (rain && mino(a)) part(meshes.mino, MINOC, 0, upY(1.33), upZ(1.33), th); // 蓑（肩からひざまで）
        if (a.furiwake) part(Dg.furiwake, c.bundle, 0.1, upY(1.27), upZ(1.27), th); // 振分荷物（左の肩にかけ、胸と背に振り分ける）
        if (a.hasami) part(Dg.hasami, a.role === "飛脚" ? LOADC : KAGOC, -0.17, upY(1.3), upZ(1.3), th - 0.1); // 右の肩の棒と、後ろの箱（状箱・挟箱）
        if (a.apron) part(Dg.apron, APRONC, 0, upY(0.72), upZ(0.72) + (Mo !== meshes ? 0.168 : 0.2), th); // Blender の胴は細いので、前掛けを体に寄せる
        if (woman && !far) part(Mo.musubi || meshes.musubi, c.obi, 0, upY(0.97), upZ(0.97) - 0.19, th);
        if (a.bundle === "back") part(Dg.furoshiki, c.bundle, 0, upY(1.1), upZ(1.1) - 0.24, th, 1.4, 1.5, 0.9);
        part(Mo.head, SKINC, 0, hd0, hd1, ht);
        if (!far) part(Mo.hairCap, a.old ? GREYC : HAIRC, 0, hd0 + 0.005, hd1 - 0.005, ht);
        if (a.scarf) part(Dg.scarf, c.scarf, 0, hd0 + 0.01, hd1 - 0.01, ht - 0.25); // 頬かむり（髷は隠れる）
        else if (!Mo.noHair) { const wh = Mo.womanHair, big = woman && !wh; // 今の図形の女の髷は、男の髷の箱を大きくして島田髷に見立てる。Blender の女の髷は伸ばさない
          part(Mo.hair, a.old ? GREYC : HAIRC, 0, hr0, hr1 + (woman || wh ? -0.04 : 0), ht, big ? 3 : 1, big ? 2 : 1, big ? 0.9 : 1); }
        if (a.old) part(Dg.cane, CANEC, -0.2, 1.0, 0.3, 0.2 + sw * 0.3); // 右手（-x）の杖
        else if (a.tsue) part(Dg.cane, CANEC, -0.21, 1.3, 0.24, 0.12 + sw * 0.2, 1.8, 1.4, 1.8); // 旅人・巡礼の杖（長い。右手から地面へ）
        if (a.komori) { part(Dg.baby, a.col.obi, 0, 1.05, -0.2); if (bd) part(MD.babyHead, SKINC, 0, 1.05, -0.2); } // Blender の赤子は頭を肌の色で
        if (umb >= 0) part(meshes.bangasa, woman ? JANOMEC[Math.floor(a.rank * 1000) % 3] : BANGASAC, umb === 1 ? 0.15 : -0.15, 1.98, 0, -0.29); // 傘：頭の上に開き、柄は少し前へ傾けて手もとへ。男は番傘、女は蛇の目
        if (a.kasa) part(Dg.kasa, STRAWC, 0, 1.58, 0);
        if (a.type === "peddler") part(Dg.load, LOADC, -0.17, 1.32, 0, Math.sin(a.phase * 2) * 0.03);
        if (a.type === "samurai") part(Dg.swords, SWORDC, 0.2, 0.92, 0);
        if (a.kite) { // 凧：子どもの向いている方の空に、ゆらゆら揺れる。糸は右手から凧へ
          const k = a.kite, fx4 = Math.sin(a.yaw), fz4 = Math.cos(a.yaw), kx = a.x + fx4 * k.d + Math.sin(k.ph * 0.7) * 1.2, kz = a.z + fz4 * k.d, ky = a.y + k.h + Math.sin(k.ph) * 0.8;
          base(0, 0, 0); part(meshes.kite, KITEC, kx, ky, kz, 0.3 + Math.sin(k.ph * 1.3) * 0.15);
          const hx = a.x - fz4 * 0.2 * a.sc + fx4 * 0.2, hz = a.z + fx4 * 0.2 * a.sc + fz4 * 0.2, hy = a.y + 1.6 * a.sc, dir = new THREE.Vector3(kx - hx, ky - hy, kz - hz), len = dir.length();
          const i = meshes.line.ni++;
          Q.setFromUnitVectors(Y, dir.normalize()); P.compose(V.set(hx, hy, hz), Q, S.set(1, len, 1)); meshes.line.setMatrixAt(i, P); meshes.line.setColorAt(i, LINEC);
        }
        if (a.hane && a.side === 0) { // 羽根：2人のあいだを山なりに行き来する
          const f = (a.hane.t % 2) / 2, t = f < 0.5 ? f * 2 : 2 - f * 2, o = a.foe;
          base(0, 0, 0); part(meshes.shuttle, COLLARC, a.x + (o.x - a.x) * t, a.y + 1.3 * a.sc + Math.sin(t * Math.PI) * 1.2, a.z + (o.z - a.z) * t);
        }
      }
      E.Lights?.setCarried(carried);
      for (const a of dogs) {
        if (a.rank > Math.max(0.3, visibleFrac)) continue; // 夜は3割だけ
        if (visibleFrac < 0.5 && a.idle <= 0 && rnd() < dt * 0.2) a.idle = 10 + rnd() * 30; // 夜はよく寝そべる
        const out = Math.abs(a.x - fx) > RANGE || Math.abs(a.z - fz) > RANGE, step = out ? moveFar(a, dt) : move(a, dt);
        a.phase += (step / 0.35) * Math.PI;
        if (out) continue;
        const sw = Math.sin(a.phase) * (step > 0 ? 0.5 : 0);
        base(a.x, a.y, a.z, a.yaw);
        part((MA || meshes).dogBody, a.col, 0, 0.42, 0);
        [[-0.07, 0.2], [0.07, 0.2], [-0.07, -0.2], [0.07, -0.2]].forEach(([x, z], k) => part((MA || meshes).dogLegs, a.col, x, 0.32, z, (k === 0 || k === 3 ? sw : -sw)));
      }
      for (const c of this.cats) { // 猫はときどき体の向きを変える
        if (Math.abs(c.x - fx) > RANGE || Math.abs(c.z - fz) > RANGE) continue;
        c.look += dt * 0.3; base(c.x, c.y, c.z, c.yaw + Math.sin(c.look) * 0.3); part((MA || meshes).cat, c.col, 0, 0, 0);
      }
      if (visibleFrac >= 0.5 && !rain) for (const b of this.birds) { // 鳥は昼だけ飛ぶ（雨の日は飛ばない）
        b.ang += b.w * dt; b.flap += dt * (b.tobi ? 1.5 : 9);
        const x = b.cx + Math.sin(b.ang) * b.rad, z = b.cz + Math.cos(b.ang) * b.rad;
        if (Math.abs(x - fx) > RANGE * 1.5 || Math.abs(z - fz) > RANGE * 1.5) continue;
        M.compose(V.set(x, E.elevLocal(x, z) + b.h + Math.sin(b.ang * 3) * 1.5, z), Q.setFromAxisAngle(Y, b.ang + (b.w > 0 ? Math.PI / 2 : -Math.PI / 2)), S.set(b.sc, b.sc, b.sc)); base(M.elements[12], M.elements[13], M.elements[14], b.ang + (b.w > 0 ? Math.PI / 2 : -Math.PI / 2), b.sc); // 翼は M を使う
        part((MA || meshes).birdBody, b.col, 0, 0, 0);
        const fl = b.tobi ? Math.sin(b.flap) * 0.1 : Math.sin(b.flap) * 0.6;
        // 翼：左右で向きを反転し、z 軸まわりに回して羽ばたく
        const WG = (MA || meshes).wing;
        for (const sd of [1, -1]) { const i = WG.ni++;
          P.compose(V.set(0, 0.02, 0), Q.setFromAxisAngle(ZAX, sd * fl), S.set(sd, 1, 1)); WG.setMatrixAt(i, P.premultiply(M)); WG.setColorAt(i, b.col); }
      }
      if (visibleFrac >= 0.5 && !rain) for (const fl of this.flocks) {
        if (fl.fly > 0) { fl.fly -= dt; if (fl.fly <= 0) this.placeFlock(fl); }
        else if (player && Math.hypot(player.x - fl.cx, player.z - fl.cz) < 3.5) fl.fly = 2.5; // 足軽が近づくと飛び立つ
        if (Math.abs(fl.cx - fx) > RANGE || Math.abs(fl.cz - fz) > RANGE) continue;
        const gy = E.elevLocal(fl.cx, fl.cz);
        for (const b of fl.birds) {
          b.hop += dt * (1 + rnd());
          const up = fl.fly > 0 ? (2.5 - fl.fly) * 4 : Math.max(0, Math.sin(b.hop * 5)) * 0.04; // はねる／飛び立つ
          if (fl.fly <= 0 && rnd() < dt * 0.8) { b.yaw += (rnd() - 0.5) * 2; b.ox += Math.sin(b.yaw) * 0.08; b.oz += Math.cos(b.yaw) * 0.08; }
          base(fl.cx + b.ox + (fl.fly > 0 ? Math.sin(b.yaw) * (2.5 - fl.fly) * 3 : 0), gy + 0.04 + up, fl.cz + b.oz, b.yaw, 0.32);
          part((MA || meshes).sparrow, SPARROWC, 0, 0, 0, fl.fly > 0 ? 0 : -0.3 + Math.max(0, Math.sin(b.hop * 3)) * 0.4); // ついばむ
        }
      }
      for (const m of MESHES) { m.count = m.ni; m.visible = m.count > 0; m.instanceMatrix.updateRange.count = m.count * 16; m.instanceMatrix.needsUpdate = true; m.instanceColor.updateRange.count = m.count * 3; m.instanceColor.needsUpdate = true; } // 0個の部品は描かない。書き込んだ分だけ送る（前は毎コマ全部を送っていた）。4.6-06
    },
  };
})();
