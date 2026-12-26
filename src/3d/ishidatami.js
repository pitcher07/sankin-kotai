// 石畳の道（箱根の山道。9.2-02。2026-12-15）。データは roads の層の街道のうち paving "ishidatami" の線（tools/build_scene.mjs が scene.json の road.ishidatami から作る）。
// 道の幅（paving_width_m）の帯を、地面の三角形の上の高さ（E.groundMeshY）＋3cm に、1m ごと・横 5点で敷く（地面の凹凸にそって曲がる）。
// 地面は道床（road.bed）で道の横がならしてあるので、帯はほぼ平らに乗る。石の模様は、その場で描く画像（大小の自然石を土のすき間で敷きつめた形。2m 四方でくり返す）。
// 石の大きさ・並べ方・色は創作（今残る箱根旧街道の石畳の写真のおよその見た目）。歩く高さは敷石の上（E.pavedY。2026-12-21 までは地面のままで、坂では敷石が 10cm 以上高く、足が石に埋まっていた）
// 9.4-05（2026-12-17）：石の色を灰色の明るさの揺れにした（前は赤・緑・青を別々に揺らし、ピンク・緑・青のまだらに見えた）。帯の点の高さを、その点のまわり 0.5m の地面のいちばん高い所にした（前は点の真下だけで、点と点のあいだで地面の三角形の折れ目が帯の上に出て、地肌が透けた）。
// 帯の両わきに、石の側面（縁）を地面の下まで下ろした（帯が坂の低い側で地面から離れる所のすき間をふさぎ、石の厚みに見せる）
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const LINES = (D.roads?.features || []).filter((f) => f.properties.paving === "ishidatami");
  const TILE = 2; // 模様の1枚が何 m 四方か

  // 石の模様（2m 四方。くり返しても継ぎ目が出ないよう、端にかかる石は反対の端にも描く）
  function stoneCanvas() {
    const N = 512, cv = document.createElement("canvas"); cv.width = cv.height = N; const g = cv.getContext("2d");
    let sd = 7331; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    g.fillStyle = "#5c5442"; g.fillRect(0, 0, N, N); // すき間の土
    for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${70 + r() * 30},${72 + r() * 30},${44 + r() * 20},0.5)`; g.fillRect(r() * N, r() * N, 3 + r() * 6, 3 + r() * 6); } // 土と苔のむら
    const M = 6, cell = N / M; // 1 升 約 0.33m。升ごとに石1つ（大きさ・形を揺らす）、ところどころ大きな石
    const stones = [];
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const big = r() < 0.18;
      stones.push({ x: (i + 0.5 + (r() - 0.5) * 0.5) * cell, y: (j + 0.5 + (r() - 0.5) * 0.5) * cell, rad: cell * (big ? 0.62 : 0.42 + r() * 0.1), rot: r() * 6.28, sh: 0.75 + r() * 0.35,
        c: (() => { const v = 108 + r() * 42, t = (r() - 0.5) * 12; return [v + t + 3, v + 1, v - t - 5]; })(), pts: Array.from({ length: 9 }, () => 0.78 + r() * 0.3) }); }
    stones.sort((a, b) => a.rad - b.rad); // 小さい石から（大きな石が上にかぶる）
    for (const s of stones) for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      const cx = s.x + ox, cy = s.y + oy; if (cx < -cell || cy < -cell || cx > N + cell || cy > N + cell) continue;
      const path = () => { g.beginPath(); s.pts.forEach((k, q) => { const a = s.rot + (q / s.pts.length) * 6.283, x = cx + Math.cos(a) * s.rad * k, y = cy + Math.sin(a) * s.rad * k * s.sh; q ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); };
      path(); g.fillStyle = `rgb(${s.c[0] * 0.62},${s.c[1] * 0.62},${s.c[2] * 0.6})`; g.fill(); // 石のふち（影）
      g.save(); g.translate(-s.rad * 0.06, -s.rad * 0.08); path(); g.fillStyle = `rgb(${s.c[0] | 0},${s.c[1] | 0},${s.c[2] | 0})`; g.fill(); g.restore(); // 石の面（少し左上にずらし、右下にふちが見える）
      g.save(); path(); g.clip(); // 面のむら（すり減った所・苔。明るい所・暗い所は灰色で。前は色ごとに明暗を選んで色がついた）
      for (let k = 0; k < 6; k++) { g.fillStyle = r() < 0.3 ? "rgba(90,104,60,0.18)" : r() < 0.5 ? "rgba(255,250,240,0.07)" : "rgba(40,40,36,0.07)"; g.beginPath(); g.arc(cx + (r() - 0.5) * s.rad, cy + (r() - 0.5) * s.rad, s.rad * (0.2 + r() * 0.4), 0, 6.283); g.fill(); }
      g.restore(); }
    return cv;
  }

  // 敷石の上の高さ（石畳の帯の外は null）。walk.js の footY が、人と足軽の足もとの高さに使う
  const STRIPS = [], CELL = new Map(), CS = 4;
  E.pavedY = (x, z, ext = 0) => { let y = null; // ext：帯の外 ext m までは端の高さ（1m おきの表に写すとき。export_hito.js）
    for (const [s, i] of CELL.get(Math.floor(x / CS) + "," + Math.floor(z / CS)) || []) { const { P, N, hw, Y } = STRIPS[s], a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], q = dx * dx + dz * dz; if (q < 1e-6) continue;
      const t = ((x - a[0]) * dx + (z - a[1]) * dz) / q; if (t < -0.02 || t > 1.02) continue;
      const nx = N[i][0] + (N[i + 1][0] - N[i][0]) * t, nz = N[i][1] + (N[i + 1][1] - N[i][1]) * t, k0 = ((x - a[0] - dx * t) * nx + (z - a[1] - dz * t) * nz) / hw; if (Math.abs(k0) > 1 + ext / hw) continue; const k = Math.max(-1, Math.min(1, k0));
      const v = (k + 1) * 2, c = Math.min(3, Math.floor(v)), w = v - c, at = (j) => Y[j * 5 + c] * (1 - w) + Y[j * 5 + c + 1] * w, h = at(i) * (1 - t) + at(i + 1) * t; if (y === null || h > y) y = h; }
    return y; };

  E.buildIshidatami = function (scene) {
    if (!LINES.length) return null;
    const gy = (x, z) => (E.groundMeshY || E.elevLocal)(x, z);
    const R = 0.5, RING = [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R], [R * 0.7, R * 0.7], [-R * 0.7, R * 0.7], [R * 0.7, -R * 0.7], [-R * 0.7, -R * 0.7]];
    const gyTop = (x, z) => Math.max(...RING.map(([a, b]) => gy(x + a, z + b))); // まわり R m の地面のいちばん高い所（帯の下から地面が出ないように）
    const tex = new THREE.CanvasTexture(stoneCanvas()); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8; tex.encoding = THREE.sRGBEncoding;
    const mat = new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const grp = new THREE.Group(); grp.name = "石畳";
    const ACROSS = [-1, -0.5, 0, 0.5, 1], LIFT = 0.04, CH = 60, ENRI = 0.25; let total = 0; // ENRI：縁を地面の下へ下ろす深さ
    const sideMat = new THREE.MeshLambertMaterial({ map: tex, color: 0x8a8478, side: THREE.DoubleSide }); // 縁（石の側面。模様を暗くして使う）
    for (const f of LINES) {
      const C = f.geometry.coordinates.map((c) => E.toLocal(...c)), hw = (f.properties.paving_width_m || f.properties.width_m || 3.6) / 2;
      // 1m ごとの点（道の線をたどる）と、その所の横の向き（前後 2m の向きの平均）
      const P = [], S = []; let acc = 0;
      for (let i = 0; i < C.length - 1; i++) { const a = C[i], b = C[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue;
        for (let t = 0; t < L; t += 1) { P.push([a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L]); S.push(acc + t); } acc += L; }
      P.push(C.at(-1)); S.push(acc); total += acc;
      const N = P.map((p, i) => { const a = P[Math.max(0, i - 2)], b = P[Math.min(P.length - 1, i + 2)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; });
      const Y = P.flatMap((p, i) => ACROSS.map((k) => gyTop(p[0] + N[i][0] * hw * k, p[1] + N[i][1] * hw * k) + LIFT)), si0 = STRIPS.push({ P, N, hw, Y }) - 1; // 敷石の上の高さ（E.pavedY）
      for (let i = 0; i < P.length - 1; i++) { const x0 = Math.min(P[i][0], P[i + 1][0]) - hw - 1, x1 = Math.max(P[i][0], P[i + 1][0]) + hw + 1, z0 = Math.min(P[i][1], P[i + 1][1]) - hw - 1, z1 = Math.max(P[i][1], P[i + 1][1]) + hw + 1;
        for (let a = Math.floor(x0 / CS); a <= Math.floor(x1 / CS); a++) for (let b = Math.floor(z0 / CS); b <= Math.floor(z1 / CS); b++) { const c = a + "," + b; if (!CELL.has(c)) CELL.set(c, []); CELL.get(c).push([si0, i]); } }
      for (let i0 = 0; i0 < P.length - 1; i0 += CH) { // CH m ごとに1つの形（画面の外の所は描かない）
        const i1 = Math.min(P.length - 1, i0 + CH), pos = [], uv = [], idx = [];
        const top = []; // 両わきの点の高さ（縁に使う）
        for (let i = i0; i <= i1; i++) for (const k of ACROSS) { const x = P[i][0] + N[i][0] * hw * k, z = P[i][1] + N[i][1] * hw * k, y = Y[i * 5 + ACROSS.indexOf(k)]; pos.push(x, y, z); uv.push((hw * (k + 1)) / TILE, S[i] / TILE); if (Math.abs(k) === 1) top.push([x, y, z, k]); }
        const n = ACROSS.length;
        for (let i = 0; i < i1 - i0; i++) for (let k = 0; k < n - 1; k++) { const a = i * n + k, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
        // 面の向きをそろえる（上向きに）：法線が下を向いたら三角形の順を逆に
        if (g.attributes.normal.array[1] < 0) { const I = g.index.array; for (let q = 0; q < I.length; q += 3) { const t = I[q + 1]; I[q + 1] = I[q + 2]; I[q + 2] = t; } g.computeVertexNormals(); }
        g.computeBoundingSphere();
        const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = "石畳"; grp.add(m);
        // 縁：両わきの点から、その真下の地面の ENRI 下まで、縦の帯（外を向く）
        for (const sd of [-1, 1]) { const E2 = top.filter((t) => t[3] === sd), sp = [], su = [], si = [];
          E2.forEach(([x, y, z], q) => { sp.push(x, y, z, x, gy(x, z) - ENRI, z); const v = (S[i0 + q] || 0) / TILE; su.push(v, 0, v, (y - gy(x, z) + ENRI) / TILE); });
          for (let q = 0; q < E2.length - 1; q++) { const a = q * 2, b = a + 1, c = a + 2, d = a + 3; if (sd > 0) si.push(a, b, c, c, b, d); else si.push(a, c, b, c, d, b); }
          const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute("uv", new THREE.Float32BufferAttribute(su, 2)); sg.setIndex(si); sg.computeVertexNormals(); sg.computeBoundingSphere();
          const sm = new THREE.Mesh(sg, sideMat); sm.name = "石畳の縁"; grp.add(sm); }
      }
      // 排水（paving_drain。9.3-03）：わきの溝（両側に ditch_m の幅の、石を並べた低い帯）と、坂の所に道を斜めに横切る水抜き（細長い石の列と、その下手の水の筋）。
      // 水抜きは every_m ごと、前後 3m の勾配が min_grade より急な所だけ。斜めの角度 angle_deg（道に直角から）。谷の側の端が坂の下手に来るように斜めにする。
      // 見た目だけ（歩く高さは変えない。石の出っぱりは 6cm）
      const dr = f.properties.paving_drain;
      if (dr) {
        const dw = dr.ditch_m || 0, geoD = [], geoB = [], geoW = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler();
        const put = (list, sx, sy, sz, x, y, z, ry) => { const G = new THREE.BoxGeometry(sx, sy, sz); m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(eu.set(0, ry, 0)), new THREE.Vector3(1, 1, 1)); G.applyMatrix4(m4); list.push(G.toNonIndexed()); };
        if (dw > 0) for (const sd of [-1, 1]) for (let i0 = 0; i0 < P.length - 1; i0 += CH) { // わきの溝：石畳の帯の外に、幅 dw の帯
          const i1 = Math.min(P.length - 1, i0 + CH), pos = [], uv = [], idx = [];
          for (let i = i0; i <= i1; i++) for (const k of [0, 1]) { const o = sd * (hw + dw * k), x = P[i][0] + N[i][0] * o, z = P[i][1] + N[i][1] * o; pos.push(x, gyTop(x, z) + LIFT - 0.01, z); uv.push((dw * k * 2) / TILE, (S[i] * 2) / TILE); } // 溝の石は道の石の半分の大きさに見せる
          for (let i = 0; i < i1 - i0; i++) { const a = i * 2, b = a + 1, c = a + 2, d = c + 1; idx.push(a, c, b, b, c, d); }
          const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
          if (g.attributes.normal.array[1] < 0) { const I = g.index.array; for (let k = 0; k < I.length; k += 3) { const t = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = t; } g.computeVertexNormals(); }
          geoD.push(g.toNonIndexed()); }
        const at = (i, k, ds) => { const j = Math.max(0, Math.min(P.length - 1, i + Math.round(ds))); return [P[j][0] + N[j][0] * hw * k, P[j][1] + N[j][1] * hw * k]; };
        const tn = Math.tan(((dr.angle_deg ?? 35) * Math.PI) / 180), EV = dr.every_m || 20, MG = dr.min_grade ?? 0.06;
        for (let i = Math.round(EV / 2); i < P.length - 4; i += EV) {
          const ya = gy(...P[Math.max(0, i - 3)]), yb = gy(...P[Math.min(P.length - 1, i + 3)]), grade = (yb - ya) / 6; if (Math.abs(grade) < MG) continue;
          const sideY = (k) => gy(P[i][0] + N[i][0] * (hw + 4) * k, P[i][1] + N[i][1] * (hw + 4) * k), valley = sideY(1) < sideY(-1) ? 1 : -1; // 谷の側
          const down = grade < 0 ? 1 : -1, off = hw * 2 * tn; // 坂の下手の向き（S の増える方が下りなら +）
          const A = at(i, -valley, 0), B = at(i, valley, down * off); // 山の側の端 A から、谷の側の下手の端 B へ
          const L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, ry = Math.atan2(-uz, ux), n = Math.max(3, Math.round(L / 0.42));
          for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = A[0] + (B[0] - A[0]) * t, z = A[1] + (B[1] - A[1]) * t, y = gy(x, z) + LIFT;
            put(geoB, 0.4, 0.18, 0.28, x, y + 0.02, z, ry + (k % 2 ? 0.08 : -0.06));          // 縁の石（細長く、少し不ぞろいに）
            const w2 = 0.26, dx = -uz * w2 * down, dz = ux * w2 * down; // 下手の側の水の筋（石の列に沿って流れる所）
            put(geoW, 0.44, 0.03, 0.22, x + dx, gy(x + dx, z + dz) + LIFT + 0.006, z + dz, ry); }
        }
        const merge = (list, col, name, map) => { if (!list.length) return; const m = new THREE.Mesh(THREE.BufferGeometryUtils.mergeBufferGeometries(list, false), new THREE.MeshLambertMaterial({ color: col, map: map || null, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.name = name; m.receiveShadow = true; grp.add(m); };
        merge(geoD, 0x7a7266, "石畳のわきの溝", tex); merge(geoB, 0x5a554b, "石畳の水抜き"); merge(geoW, 0x2a241c, "石畳の水抜き"); // 単色は浮世絵の見た目で明るく出るので暗めに。溝は石の模様を暗くして使う
      }
      // 用語の札（glossary.js）：道の上に 10m おき
      const items = E.Kaido?.glossaryItems; if (items) for (let i = 0; i < P.length; i += 10) { const [x, z] = P[i]; items.push({ it: { type: "fac", x, z, r: hw, top: 0.3, y: gy(x, z), info: { term: "石畳" } }, xs: [x - hw, x + hw], zs: [z - hw, z + hw] }); }
    }
    E.Style?.adopt(grp); scene.add(grp); E.freeze?.(grp);
    return { length_m: Math.round(total) };
  };
})();
