// 沢・小川の水路（4.4-09）。データは streams の層（tools/build_scene.mjs が scene.json の shuku.streams と、坂を下る川〈rivers[].slope〉の上流から作る）。
// 線ごとに、点ごとの水面の高さ（y。下流へ下がるようにならしてある）・幅（width_m）・岸の作り（bank：ishi＝石積み／tsuchi＝土手）・端に壁を立てるか（cap）を持つ。
// 地面は削らず、水路の上の地面を描かない（ground.js。用水と同じ「くり抜き」）。そこに、岸（石積みの壁か、土の斜面）・岸の縁（地面のくり抜きのぎざぎざを隠す）・川床・水面を描く。
// 歩くときは水路に入れず、小橋の上だけ渡れる（walk.js）。小橋の橋板の上を歩く高さ（E.bridgeDecks）もここで足す。
// 水面の高さは今の地形からの推定、岸の作り・深さは創作（設計は design/sawa.md）
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const LINES = (D.streams?.features || []).map((f) => { const p = f.properties;
    return { name: p.name, P: f.geometry.coordinates.map((c) => E.toLocal(...c)), w: p.width_m || 2.5, depth: p.depth_m || 0.75, bank: p.bank || "tsuchi", y: p.y || [], cap: p.cap || [true, true] }; }).filter((l) => l.P.length > 1);
  const LIP = 0.45; // 岸の縁の帯（中心線から 幅の半分 〜 幅の半分＋LIP）。地面を描かない帯（ground.js。幅＋0.3m）より外まで覆う
  // 線分の表（近くを調べる。10m 升目）
  const SEG = new Map(), key = (i, j) => i * 100003 + j;
  for (const l of LINES) for (let i = 1; i < l.P.length; i++) { const a = l.P[i - 1], b = l.P[i], hw = l.w / 2;
    for (let gi = Math.floor((Math.min(a[0], b[0]) - hw - 2) / 10); gi <= Math.floor((Math.max(a[0], b[0]) + hw + 2) / 10); gi++)
      for (let gj = Math.floor((Math.min(a[1], b[1]) - hw - 2) / 10); gj <= Math.floor((Math.max(a[1], b[1]) + hw + 2) / 10); gj++) { const k = key(gi, gj); (SEG.get(k) || SEG.set(k, []).get(k)).push({ a, b, hw, l }); } }
  const segD = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]); };
  // (x, z) が水路の中（中心線から 幅の半分＋pad 内）か。skip の線は除く
  const inside = (x, z, pad = 0, skip = null) => { for (const g of SEG.get(key(Math.floor(x / 10), Math.floor(z / 10))) || []) if (g.l !== skip && segD([x, z], g.a, g.b) < g.hw + pad) return true; return false; };
  // 合流・分かれ（2026-12-01）：同じ沢の続きの線（岸の作りで分けた線。端と端が会う）はほかの水路と数えない。重なる所の水面は、長い沢（線の点の数の合計が多いほう）だけ描く
  const CONT = new Map(LINES.map((l) => [l, new Set(LINES.filter((m) => m !== l && m.name === l.name && [l.P[0], l.P.at(-1)].some((p) => [m.P[0], m.P.at(-1)].some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.5))))]));
  const RANK = new Map(); for (const l of LINES) RANK.set(l.name, (RANK.get(l.name) || 0) + l.P.length);
  const insideOther = (x, z, pad, l, higher = false) => { for (const g of SEG.get(key(Math.floor(x / 10), Math.floor(z / 10))) || []) { if (g.l === l || CONT.get(l).has(g.l)) continue; if (higher && !(RANK.get(g.l.name) > RANK.get(l.name))) continue; if (segD([x, z], g.a, g.b) < g.hw + pad) return true; } return false; };
  // 小橋（沢・小川の。城の堀・池の橋は castle.js）：その上は通れる [中心x, 中心z, 回し, x0, x1, z0, z1]（walk.js の rect）
  const KOB = LINES.length ? (D.facilities?.features || []).filter((f) => f.properties.kind === "kobashi" && !f.properties.castle && !f.properties.pond) : [];
  // 小橋の置き方（2026-12-01。ユーザーの指摘：橋が石垣より下にある）。前は橋のまん中の地面の高さに水平に置いていたので、川筋で地面がくぼむ所・坂の途中（大磯宿の鴫立沢は 9%）で、
  // 岸の天端（岸の縁の地面の高いほう＋5cm）より橋板が低くなった（水平のまま高くすると、坂の下手のたもとに 0.3m の段ができた）。
  // 橋は両端の地面を結ぶ線に沿って傾け（shuku.js の kobashi の slope。城の常盤木橋と同じ）、橋のかかる範囲（長さ×道の中ほどの幅の半分。水路と岸の縁の中は除く）の地面〈描いた三角形〉がその線より高い分＋5cm だけ持ち上げる（deck_m）。
  // 橋の下の岸の天端は橋より上にしない（下の TOP）。石橋（小土呂橋）は水平のまま、同じ範囲の地面のいちばん高い所＋5cm に置く
  const KB = KOB.map((f) => { const p = f.properties, [x, z] = E.toLocal(...f.geometry.coordinates), b = ((p.bearing || 0) * Math.PI) / 180; return { x, z, ux: Math.sin(b), uz: -Math.cos(b), L: p.length_m || 4.5, W: p.span_m || 6, stone: !!p.stone, r: null }; });
  const kbR = (k) => { if (k.r) return k.r; const g = E.groundMeshY || E.elevLocal, ga = E.elevLocal(k.x - k.ux * k.L / 2, k.z - k.uz * k.L / 2), gb = E.elevLocal(k.x + k.ux * k.L / 2, k.z + k.uz * k.L / 2);
    const line = (a) => (k.stone ? 0 : ga + (gb - ga) * (a / k.L + 0.5)); let m = -1e9;
    for (let a = -k.L / 2; a <= k.L / 2 + 1e-6; a += 0.5) for (let c = -k.W / 4; c <= k.W / 4 + 1e-6; c += Math.max(0.5, k.W / 8)) { const px = k.x + k.ux * a - k.uz * c, pz = k.z + k.uz * a + k.ux * c; if (!inside(px, pz, LIP + 0.2)) m = Math.max(m, g(px, pz) - line(a)); } // 水路と岸の縁の中の地面は描かないので数えない
    return (k.r = { ga, gb, lift: Math.max(0, (m > -1e8 ? m : 0) + 0.05), line }); };
  const kbUnder = (k, x, z) => { const r = kbR(k), a = (x - k.x) * k.ux + (z - k.z) * k.uz; return r.line(Math.max(-k.L / 2, Math.min(k.L / 2, a))) + r.lift; }; // その所の橋板の下の面の高さ
  const kbAt = (x, z, pad = 0) => KB.find((k) => { const dx = x - k.x, dz = z - k.z, a = dx * k.ux + dz * k.uz, c = -dx * k.uz + dz * k.ux; return Math.abs(a) <= k.L / 2 + pad && Math.abs(c) <= k.W / 2 + pad; });
  const kbOf = (x, z) => KB.find((k) => Math.hypot(k.x - x, k.z - z) < 0.05);
  E.Sawa = { lines: LINES, near: (x, z, pad = 0) => inside(x, z, pad), bridgeSet: (x, z) => { const k = kbOf(x, z); if (!k) return null; const r = kbR(k); return k.stone ? { y: r.lift } : { slope: true, deck_m: +r.lift.toFixed(3) }; }, /* town.js が小橋を置くときに使う */ walkStrips: LINES.map((l) => ({ P: l.P, w: l.w + 0.4 })),
    bridges: KOB.map((f) => { const p = f.properties, [x, z] = E.toLocal(...f.geometry.coordinates), hw = (p.span_m || 6) / 2 - 0.25, hl = (p.length_m || 4.5) / 2 + 0.1; return [x, z, -(p.bearing || 0) * Math.PI / 180, -hw, hw, -hl, hl]; }).concat((D.bridges?.features || []).filter((f) => f.properties.sawa).map((f) => { // 広い川の木橋（bridges.js。三島宿の新町橋。7.2-05）
      const [a, b] = f.geometry.coordinates.map((c) => E.toLocal(...c)), L = Math.hypot(b[0] - a[0], b[1] - a[1]), hw = Math.max(3, f.properties.width_m * 0.8) / 2 - 0.25; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]), -hw, hw, -L / 2 - 2.6, L / 2 + 2.6]; })) };

  E.buildSawa = function (scene) {
    if (!LINES.length) return null;
    const B = E.bounds, O = E.OUTER || 0, BW = B.maxX - B.minX, BH = B.maxZ - B.minZ;
    const gy = (p) => (E.groundMeshY || E.elevLocal)(p[0], p[1]); // 地面の三角形の上の高さ（ground.js）
    // 小橋の橋板の上を歩く高さ（walk.js）：橋板の上面は置いた点の地面から 0.11m（shuku.js の kobashi）。たもとの 1.2m はなだらかに上げる
    KOB.forEach((f, ki) => { const p = f.properties; // 石橋（小土呂橋）の上面は置いた高さ＋0.125m（shuku.js の ishibashi）
      const [x, z] = E.toLocal(...f.geometry.coordinates), b = ((p.bearing || 0) * Math.PI) / 180, ux = Math.sin(b), uz = -Math.cos(b), L = (p.length_m || 4.5) + 0.2, k = KB[ki], r = kbR(k), L0 = k.L;
      const A = [x - ux * L / 2, z - uz * L / 2], g0 = E.elevLocal(...A), g1 = E.elevLocal(x + ux * L / 2, z + uz * L / 2), R = Math.min(0.25, 1.2 / L);
      const top = (t) => (k.stone ? r.lift + 0.125 : r.line(Math.max(-L0 / 2, Math.min(L0 / 2, t * L - L / 2))) + r.lift + 0.11); // 橋板の上面（傾けた線に沿う）
      E.bridgeDecks.push({ A, ux, uz, L, w: (p.span_m || 6) - 0.3, T: 0, name: p.name || undefined, yAt: (t) => (t < R ? g0 + (top(R) - g0) * (t / R) : t > 1 - R ? g1 + (top(1 - R) - g1) * ((1 - t) / R) : top(t)) }); });

    const grp = new THREE.Group(); grp.name = "沢・小川";
    const V = { water: [], wuv: [], bed: [], stone: [], suv: [], earth: [], euv: [], ecol: [] };
    const GRASS = new THREE.Color(0x7c8650), MUD = new THREE.Color(0x5b5139), LIPC = new THREE.Color(0x8e9160);
    const wuv = (x, z) => [(x - (B.minX - O)) / (BW + 2 * O), ((B.maxZ + O) - z) / (BH + 2 * O)]; // 海・川の水面（ground.js）と同じ波の写し方
    // 4点の面（a b c d の順に回る）を2枚の三角形で
    const quad = (arr, uvArr, Q, UV, colArr, C) => { for (const k of [0, 1, 2, 0, 2, 3]) { arr.push(...Q[k]); if (uvArr) uvArr.push(...UV[k]); if (colArr) colArr.push(C[k].r, C[k].g, C[k].b); } };
    let total = 0;
    for (const l of LINES) {
      const P = l.P, n = P.length, hw = l.w / 2, WD = 0.25 + 0.04 * l.w; // WD：水の深さ（水面から川床まで）
      // 点ごとの左右の向き（前後の向きの平均。急な曲がりで内がわが折り返さないよう、ずらす長さは最大 1.6 倍まで）
      const segN = (i) => { const a = P[i], b = P[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]; };
      const N = P.map((p, i) => { const s0 = segN(Math.max(0, i - 1)), s1 = segN(Math.min(n - 2, i)), m = [s0[0] + s1[0], s0[1] + s1[1]], ml = Math.hypot(...m) || 1, k = Math.min(1.6, 1 / Math.max(0.62, (m[0] * s1[0] + m[1] * s1[1]) / ml)); // 曲がり角では岸の線が前後の辺から同じ幅になるよう、ずらす長さを延ばす（最大 1.6 倍）
        return [(m[0] / ml) * k, (m[1] / ml) * k]; });
      const at = (i, o) => [P[i][0] + N[i][0] * o, P[i][1] + N[i][1] * o];
      // 岸の上の高さ（左 s＝-1・右 s＝1）：岸の縁の帯の地面の高いほう＋5cm
      // 岸の天端。小橋の下（とそのまわり 0.3m）は、橋を置いた高さより上にしない（橋板の下に隠す）
      const TOP = P.map((_, i) => [-1, 1].map((s) => { const v = Math.max(gy(at(i, s * hw)), gy(at(i, s * (hw + 0.2))), gy(at(i, s * (hw + LIP)))) + 0.05, q = at(i, s * hw), k = kbAt(q[0], q[1], 0.3); return k ? Math.min(v, kbUnder(k, q[0], q[1]) - 0.02) : v; }));
      // 水面：データの高さ（なければ岸の低いほうから深さ分下）を、岸の低いほうより 0.25m 以上下に
      const WY = P.map((_, i) => { const lo = Math.min(...TOP[i]) - 0.05, y = Number.isFinite(l.y[i]) ? l.y[i] : lo - l.depth; return Math.min(y, lo - 0.25); });
      const BED = WY.map((y) => y - WD);
      // 岸の面の下の端の中心からのずれ：石積みはほぼ垂直（少し内へ傾ける）、土手は斜面（高さの 0.7 倍、幅の半分の 4割まで）
      const foot = (i, s) => l.bank === "ishi" ? hw - 0.12 : hw - Math.min(hw * 0.4, (TOP[i][s < 0 ? 0 : 1] - BED[i]) * 0.7);
      const offAt = (i, s, y) => { const t = TOP[i][s < 0 ? 0 : 1], b = BED[i], f = foot(i, s); return f + (hw - f) * Math.max(0, Math.min(1, (y - b) / Math.max(0.05, t - b))); }; // 高さ y での岸の面の中心からのずれ
      let run = 0;
      const wet = (p) => !!E.isWaterAt?.(p[0], p[1]), PLANE = E.WATER_LEVEL - 0.6;
      for (let i = 0; i < n - 1; i++) {
        const j = i + 1, L = Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]), u0 = run, u1 = run + L; run = u1; total += L;
        for (const s of [-1, 1]) { const si = s < 0 ? 0 : 1;
          // ほかの水路の中にかかる岸（合流・分かれの口）は、相手の水路の縁で切って、外の分だけ描く（前は区切りのまん中で決めていたので、相手の水路の中へ斜めに突き出す所があった。2026-12-01）
          const mid = at(i, s * hw), mid2 = at(j, s * hw), out = (p) => !insideOther(p[0], p[1], -0.05, l), oa = out(mid), ob = out(mid2);
          if (!oa && !ob) continue;
          if (wet(mid) && wet(mid2)) continue; // 川・海の水域の中（河口）の岸は描かない（川の岸は地面が作る）
          let f0 = 0, f1 = 1; if (oa !== ob) { let lo = 0, hi = 1; for (let it = 0; it < 12; it++) { const m = (lo + hi) / 2, pm = [mid[0] + (mid2[0] - mid[0]) * m, mid[1] + (mid2[1] - mid[1]) * m]; if (out(pm) === oa) lo = m; else hi = m; } if (oa) f1 = (lo + hi) / 2; else f0 = (lo + hi) / 2; }
          const AF = (oi, oj, f) => { const p = at(i, oi), q = at(j, oj); return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]; }, VF = (vi, vj, f) => vi + (vj - vi) * f;
          const a = AF(s * hw, s * hw, f0), b = AF(s * hw, s * hw, f1), a2 = AF(s * (hw + LIP), s * (hw + LIP), f0), b2 = AF(s * (hw + LIP), s * (hw + LIP), f1), fa = AF(s * foot(i, s), s * foot(j, s), f0), fb = AF(s * foot(i, s), s * foot(j, s), f1);
          const ta = VF(TOP[i][si], TOP[j][si], f0), tb = VF(TOP[i][si], TOP[j][si], f1), Ba = VF(BED[i], BED[j], f0), Bb = VF(BED[i], BED[j], f1), ua = VF(u0, u1, f0), ub = VF(u0, u1, f1);
          const ga = Math.min(gy(a2), ta - 0.05) - 0.3, gb = Math.min(gy(b2), tb - 0.05) - 0.3; // 縁の外がわの面の下の端（地面の下）
          if (l.bank === "ishi") {
            quad(V.stone, V.suv, [[fa[0], Ba, fa[1]], [fb[0], Bb, fb[1]], [b[0], tb, b[1]], [a[0], ta, a[1]]], [[ua, Ba], [ub, Bb], [ub, tb], [ua, ta]]); // 石積みの面
            quad(V.stone, V.suv, [[a[0], ta, a[1]], [b[0], tb, b[1]], [b2[0], tb, b2[1]], [a2[0], ta, a2[1]]], [[ua, 0], [ub, 0], [ub, LIP], [ua, LIP]]); // 縁石
            quad(V.stone, V.suv, [[a2[0], ta, a2[1]], [b2[0], tb, b2[1]], [b2[0], gb, b2[1]], [a2[0], ga, a2[1]]], [[ua, ta], [ub, tb], [ub, gb], [ua, ga]]); // 縁石の外がわ（地面の下まで）
          } else {
            // 土手：縁の帯（草）→ 斜面（上は草、下は濡れた土）→ 川床へ。斜面は2段に分け、上の段の色を草に
            const ya = (ta + VF(WY[i], WY[j], f0)) / 2, yb = (tb + VF(WY[i], WY[j], f1)) / 2, ma = AF(s * offAt(i, s, (TOP[i][si] + WY[i]) / 2), s * offAt(j, s, (TOP[j][si] + WY[j]) / 2), f0), mb = AF(s * offAt(i, s, (TOP[i][si] + WY[i]) / 2), s * offAt(j, s, (TOP[j][si] + WY[j]) / 2), f1);
            const C = (c) => [c, c, c, c];
            quad(V.earth, V.euv, [[a2[0], ta - 0.03, a2[1]], [b2[0], tb - 0.03, b2[1]], [b[0], tb, b[1]], [a[0], ta, a[1]]], [[ua, 0], [ub, 0], [ub, LIP], [ua, LIP]], V.ecol, C(LIPC));
            quad(V.earth, V.euv, [[a[0], ta, a[1]], [b[0], tb, b[1]], [mb[0], yb, mb[1]], [ma[0], ya, ma[1]]], [[ua, ta], [ub, tb], [ub, yb], [ua, ya]], V.ecol, [GRASS, GRASS, MUD, MUD].map((c, k) => (k < 2 ? c : GRASS.clone().lerp(MUD, 0.6))));
            quad(V.earth, V.euv, [[ma[0], ya, ma[1]], [mb[0], yb, mb[1]], [fb[0], Bb, fb[1]], [fa[0], Ba, fa[1]]], [[ua, ya], [ub, yb], [ub, Bb], [ua, Ba]], V.ecol, C(MUD));
            quad(V.earth, V.euv, [[a2[0], ta - 0.03, a2[1]], [b2[0], tb - 0.03, b2[1]], [b2[0], gb, b2[1]], [a2[0], ga, a2[1]]], [[ua, ta], [ub, tb], [ub, gb], [ua, ga]], V.ecol, C(LIPC)); // 縁の外がわ（地面の下まで）
          }
        }
        // 水面（岸の面まで 3cm 重ねる）と川床
        const wl = [i, j].map((k) => at(k, -(offAt(k, -1, WY[k]) + 0.03))), wr = [i, j].map((k) => at(k, offAt(k, 1, WY[k]) + 0.03));
        const Wq = [[wl[0][0], WY[i], wl[0][1]], [wr[0][0], WY[i], wr[0][1]], [wr[1][0], WY[j], wr[1][1]], [wl[1][0], WY[j], wl[1][1]]];
        const hiA = insideOther(P[i][0], P[i][1], 0, l, true), hiB = insideOther(P[j][0], P[j][1], 0, l, true); // 長い沢の水路の中（合流・分かれの口）
        if (hiA && hiB) continue;
        if (hiA || hiB) for (const q of Wq) q[1] -= 0.03;
        if (WY[i] > PLANE + 0.1 || WY[j] > PLANE + 0.1) quad(V.water, V.wuv, Wq, Wq.map(([x, , z]) => wuv(x, z))); // 場面の水面（海・川）と同じ高さの所は描かない（くり抜いた所に場面の水面が見える。重ねると継ぎ目がちらつく）
        const bl = [i, j].map((k) => at(k, -foot(k, -1) - 0.02)), br = [i, j].map((k) => at(k, foot(k, 1) + 0.02));
        quad(V.bed, null, [[bl[0][0], BED[i], bl[0][1]], [br[0][0], BED[i], br[0][1]], [br[1][0], BED[j], br[1][1]], [bl[1][0], BED[j], bl[1][1]]]);
      }
      // 端の壁（河口・合流・場面の端でない端）：水路を横切る壁と、その上の縁。土手なら土、石積みなら石
      for (const [e, i, k] of [[0, 0, 1], [1, n - 1, n - 2]]) { if (!l.cap[e]) continue;
        const d = [P[i][0] - P[k][0], P[i][1] - P[k][1]], dl = Math.hypot(...d) || 1, out = [d[0] / dl, d[1] / dl], tl = TOP[i][0], tr = TOP[i][1];
        const pl = at(i, -hw), pr = at(i, hw), fl = at(i, -foot(i, -1)), fr = at(i, foot(i, 1)), ol = [pl[0] + out[0] * LIP, pl[1] + out[1] * LIP], or = [pr[0] + out[0] * LIP, pr[1] + out[1] * LIP];
        const face = [[pl[0], tl, pl[1]], [pr[0], tr, pr[1]], [fr[0], BED[i], fr[1]], [fl[0], BED[i], fl[1]]], top = [[ol[0], tl, ol[1]], [or[0], tr, or[1]], [pr[0], tr, pr[1]], [pl[0], tl, pl[1]]];
        if (l.bank === "ishi") { quad(V.stone, V.suv, face, [[0, tl], [l.w, tr], [l.w, BED[i]], [0, BED[i]]]); quad(V.stone, V.suv, top, [[0, LIP], [l.w, LIP], [l.w, 0], [0, 0]]); }
        else { quad(V.earth, V.euv, face, [[0, tl], [l.w, tr], [l.w, BED[i]], [0, BED[i]]], V.ecol, [GRASS, GRASS, MUD, MUD]); quad(V.earth, V.euv, top, [[0, LIP], [l.w, LIP], [l.w, 0], [0, 0]], V.ecol, [LIPC, LIPC, LIPC, LIPC]); }
      }
    }
    const mesh = (v, mat, name, uv, col) => { if (!v.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
      if (uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); if (col) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.name = name; m.receiveShadow = true; grp.add(m); return m; };
    const st = E.Tex.tex("T009"), soil = E.Tex.tex("T008");
    mesh(V.stone, new THREE.MeshLambertMaterial({ map: st || null, color: st ? 0xd8d2c6 : 0x8a847a, side: THREE.DoubleSide }), "沢の石積み", V.suv);
    mesh(V.earth, new THREE.MeshLambertMaterial({ map: soil || null, vertexColors: true, side: THREE.DoubleSide }), "沢の土手", V.euv, V.ecol);
    mesh(V.bed, new THREE.MeshLambertMaterial({ color: 0x4a4434, side: THREE.DoubleSide }), "沢の川床");
    const wm = new THREE.MeshLambertMaterial(E.waterTexture ? { map: E.waterTexture, transparent: true, opacity: 0.92, side: THREE.DoubleSide } : { color: 0x4f7f9f, transparent: true, opacity: 0.88, side: THREE.DoubleSide }); E.Tenki?.waterMat(wm); // 雨の濁り（tenki.js）
    const water = mesh(V.water, wm, "沢の水面", V.wuv);
    // 冬の雪は上を向いた面を白くする（style.js）。水面に雪が積もらないよう、面の向きの描画では横向きとして描く（ground.js の水面と同じ）
    if (water) { const wn = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide }); wn.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(1.0, 0.0, 0.0);"); }; wn.customProgramCacheKey = () => "water-normal"; water.userData.normalMat = wn; }
    scene.add(grp); E.freeze(grp);
    // 用語の札（glossary.js）：水路の線の上に 30m おき
    const items = E.Kaido?.glossaryItems; if (items) for (const l of LINES) for (let i = 0; i < l.P.length; i += 10) { const [x, z] = l.P[i]; items.push({ it: { type: "fac", x, z, r: l.w / 2 + 0.3, top: 0.3, y: gy([x, z]) - 0.8, info: { term: "小川", name: l.name } }, xs: [x - 1, x + 1], zs: [z - 1, z + 1] }); }
    return { lines: LINES.length, length: Math.round(total) };
  };
})();
