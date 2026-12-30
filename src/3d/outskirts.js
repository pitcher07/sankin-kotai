// 地図の外（地形データの範囲外）。何もないと端で地面が切れて見えるので、
// 外側に地面を続け、その上に遠景の町並み（簡単な箱と屋根）を並べる。地図の端を横切る川は、外へまっすぐ延ばす。
// 地図の外へは歩いて出られない（walk.js の当たり判定で止まる）。隣の切絵図を足したら（3.5）、この町並みは置き換える。
// 切絵図の町の場面（4.6-02）は、地形の範囲の内の「作った帯の外」にも、この家を並べる（scene.fill）。
// 道中の場面（scene.outskirts＝"country"）では町並みを置かず、地面を野の色にする。川・海の岸に石垣も立てない。
(function () {
  const E = window.EDO3D, SC = window.EDO_DATA?.scene;
  const COUNTRY = SC?.outskirts === "country", NATURAL = SC?.banks === "natural", OUTER_T = !!SC?.outer_terrain; // OUTER_T：地図の外の地形がある（箱根の山の場面。geo.js）
  const B = E.bounds;
  E.OUTER = 1500; // 地図の外に続ける幅(m)（遠くは霞で消える）
  const GAP = 14, DEPTH = 320; // 地図の端から町並みまでのすき間(m)と、町並みを置く奥行(m)
  const STEP = 5;              // 外の地面の頂点の間隔(m)

  E.buildOutskirts = function (scene) {
    const OUT = E.OUTER, BED = E.WATER_LEVEL - 1.8;
    // 地図の4辺（a→b、外向き out）
    const sides = [
      { a: [B.minX, B.minZ], b: [B.maxX, B.minZ], out: [0, -1] },
      { a: [B.maxX, B.minZ], b: [B.maxX, B.maxZ], out: [1, 0] },
      { a: [B.maxX, B.maxZ], b: [B.minX, B.maxZ], out: [0, 1] },
      { a: [B.minX, B.maxZ], b: [B.minX, B.minZ], out: [-1, 0] },
    ];
    // 辺ごとに、川が横切る区間（辺に沿った距離 s0〜s1）を調べる
    for (const sd of sides) {
      const L = Math.hypot(sd.b[0] - sd.a[0], sd.b[1] - sd.a[1]), u = [(sd.b[0] - sd.a[0]) / L, (sd.b[1] - sd.a[1]) / L];
      Object.assign(sd, { L, u, rivers: [] });
      let start = null;
      for (let s = 0; s <= L; s += 1) {
        const x = sd.a[0] + u[0] * s - sd.out[0] * 3, z = sd.a[1] + u[1] * s - sd.out[1] * 3; // 端から3m内側で調べる
        const wet = !OUTER_T && E.isWaterAt(x, z); // 地図の外の地形がある場面では、水（湖）を外へまっすぐ延ばさない（湖の向こう岸の山を消してしまう）。外の地面が湖面より低い所に水面が見える
        if (wet && start === null) start = s;
        if ((!wet || s + 1 > L) && start !== null) { sd.rivers.push([start, s]); start = null; }
      }
    }
    const P = (sd, s, o) => [sd.a[0] + sd.u[0] * s + sd.out[0] * o, sd.a[1] + sd.u[1] * s + sd.out[1] * o]; // 辺に沿って s、外へ o の点
    const g = new THREE.Group();

    // ---------- 外の地面：辺ごとに、川の区間を除いた帯（端は地図の地形の高さにつなぐ） ----------
    // 地面も家も、CH m 四方の塊ごとに別の形にする（4.6-06）。画面の外の塊は描かない（前は全部で1つの形で、いつも全部を描いていた）
    const CH = 600, chunkKey = (x, z) => Math.floor(x / CH) + "," + Math.floor(z / CH);
    const gBuckets = new Map(); // 塊 → { verts, uvs }
    // step：辺に沿った頂点の間隔、no：外へ向かう段の数（外ほど粗く）
    const quadGrid = (sd, s0, s1, o0, o1, step = STEP, rows = null) => {
      const ns = Math.max(1, Math.ceil((s1 - s0) / step)), no = rows || Math.max(1, Math.ceil((o1 - o0) / STEP));
      const pt = (i, k) => { const s = s0 + (s1 - s0) * i / ns, o = o0 + (o1 - o0) * Math.min(1, (k / no) ** 2); // 外ほど粗く
        const [x, z] = P(sd, s, o); return [x, E.elevLocal(x, z) - 0.02, z]; };
      for (let i = 0; i < ns; i++) for (let k = 0; k < no; k++) {
        const q = [pt(i, k), pt(i + 1, k), pt(i + 1, k + 1), pt(i, k + 1)], key = chunkKey((q[0][0] + q[2][0]) / 2, (q[0][2] + q[2][2]) / 2);
        const bk = gBuckets.get(key) || gBuckets.set(key, { verts: [], uvs: [] }).get(key);
        for (const t of [0, 1, 2, 0, 2, 3]) { bk.verts.push(...q[t]); bk.uvs.push(q[t][0], q[t][2]); }
      }
    };
    for (const sd of sides) {
      let s = -OUT; // 角の外側も覆うよう、辺の前後に OUT ずつ延ばす（隣の辺の帯と重なるのは構わない）
      // 水が辺の端（角）までかかるとき（海など）は、角の外まで地面を切る（角の外に陸が出ないように）
      const cuts = [...sd.rivers.map(([a, b]) => [a < 2 ? -OUT : a - 1, b > sd.L - 2 ? sd.L + OUT : b + 1]), [sd.L + OUT, sd.L + OUT]];
      // 地図の端から 80m までは細かく（地形の端の高さにつなぐ）、その先は粗く（遠くは霞で見えにくい。前は全部を 5m 間隔で作っていて、場面によっては三角形が 250万を超えた）
      // 地図の外の地形がある山の場面（OUTER_T）は、遠くも 20m 間隔・48段にする（40m・24段では山の面が角ばった段々に見えた。9.2）
      for (const [a, b] of cuts) { if (a > s) { quadGrid(sd, s, a, -1, 80, STEP, 12); quadGrid(sd, s, a, 75, OUT, OUTER_T ? 20 : 40, OUTER_T ? 48 : 24); } s = b; }
    }
    const soil = OUTER_T ? null : E.Tex.tex("T008");
    // 山の場面（OUTER_T。箱根）：外の山は、地図の中と同じ「草山と林のまだら」に塗る（頂点の色。季節で草の色が変わる）。
    // 土の模様（T008）は使わない（茶色の段々に見えた）。まだらは地図の中（build_scene の landuse_nodata）と同じ考え：回した格子のなめらかな乱数を3つ重ね、林 45%
    const gmat = OUTER_T ? new THREE.MeshLambertMaterial({ vertexColors: true })
      : new THREE.MeshLambertMaterial(soil ? { map: soil, color: COUNTRY ? 0xb4b884 : 0xe6d8b6 } : { color: COUNTRY ? 0x9aa070 : 0xd9cba6 });
    const hsh = (i, j) => { const t = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return t - Math.floor(t); }, sm = (t) => t * t * (3 - 2 * t);
    const vn = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = sm(x - i), v = sm(z - j); return (hsh(i, j) * (1 - u) + hsh(i + 1, j) * u) * (1 - v) + (hsh(i, j + 1) * (1 - u) + hsh(i + 1, j + 1) * u) * v; };
    const rot = (a, b, t) => [a * Math.cos(t) - b * Math.sin(t), a * Math.sin(t) + b * Math.cos(t)];
    const forestAt = (x, z) => { const ax = x / 90, az = z / 90, [w1, w2] = rot(ax, az, 1.24), qx = ax + (vn(w1 * 0.7 + 5, w2 * 0.7) - 0.5) * 1.1, qz = az + (vn(w1 * 0.7, w2 * 0.7 + 11) - 0.5) * 1.1;
      const [a1, b1] = rot(qx, qz, 0.65), [a2, b2] = rot(qx * 2.3, qz * 2.3, 1.9), [a3, b3] = rot(qx * 5.1, qz * 5.1, 2.7);
      const v = vn(a1 + 300, b1 + 300) * 0.6 + vn(a2 + 517, b2 + 503) * 0.28 + vn(a3 + 711, b3 + 733) * 0.12; return sm(Math.min(1, Math.max(0, (v - 0.47) / 0.08))); }; // 0.5 付近で林（上の 45% ほど）
    const otGeoms = [];
    for (const { verts, uvs } of gBuckets.values()) {
      const gg = new THREE.BufferGeometry();
      gg.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
      gg.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      if (OUTER_T) { // 法線は地形の高さから求める（三角形ごとの法線だと面が角ばって見える）。林の割合を頂点ごとに持ち、季節で色を塗る
        const n = verts.length / 3, nor = new Float32Array(n * 3), fr = new Float32Array(n), d = 10;
        for (let k = 0; k < n; k++) { const x = verts[k * 3], z = verts[k * 3 + 2];
          const nx = E.elevLocal(x - d, z) - E.elevLocal(x + d, z), nz = E.elevLocal(x, z - d) - E.elevLocal(x, z + d), l = Math.hypot(nx, 2 * d, nz);
          nor.set([nx / l, 2 * d / l, nz / l], k * 3); fr[k] = forestAt(x, z); }
        gg.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); gg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); gg.userData.forest = fr; otGeoms.push(gg);
      } else gg.computeVertexNormals();
      const ground = new THREE.Mesh(gg, gmat); ground.receiveShadow = true; g.add(ground);
    }

    // ---------- 外へ延ばした川：両岸の石垣と川底 ----------
    const bv = [], buv = [];
    for (const sd of sides) for (const [a, b] of sd.rivers) for (const s of [a - 1, b + 1]) {
      const p0 = P(sd, s, -1), p1 = P(sd, s, OUT), t0 = E.elevLocal(...p0) + 0.15, t1 = E.elevLocal(...p1) + 0.15;
      const q = [[p0[0], BED, p0[1]], [p1[0], BED, p1[1]], [p1[0], t1, p1[1]], [p0[0], t0, p0[1]]];
      for (const t of [0, 1, 2, 0, 2, 3]) { bv.push(...q[t]); buv.push(t === 1 || t === 2 ? OUT : 0, q[t][1]); }
    }
    if (bv.length && !NATURAL) {
      const bg = new THREE.BufferGeometry();
      bg.setAttribute("position", new THREE.Float32BufferAttribute(bv, 3));
      bg.setAttribute("uv", new THREE.Float32BufferAttribute(buv, 2));
      bg.computeVertexNormals();
      const stone = E.Tex.tex("T009");
      g.add(new THREE.Mesh(bg, new THREE.MeshLambertMaterial(stone ? { map: stone, side: THREE.DoubleSide } : { color: 0x8d877d, side: THREE.DoubleSide })));
    }
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(B.maxX - B.minX + 2 * OUT, B.maxZ - B.minZ + 2 * OUT), new THREE.MeshLambertMaterial({ color: 0x5d5644 }));
    bed.rotation.x = -Math.PI / 2; bed.position.set((B.minX + B.maxX) / 2, BED - 0.05, (B.minZ + B.maxZ) / 2); g.add(bed);

    // ---------- 遠景の町並み：本体の箱と切妻屋根を、まとめて描く（InstancedMesh） ----------
    let seed = 20250101; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const homes = []; // { x, z, rot, w, d, h }
    if (!COUNTRY) for (const sd of sides) {
      const rot = Math.atan2(-sd.u[1], sd.u[0]); // 間口を辺に沿わせる
      for (let o = GAP; o < DEPTH; o += 9 + rnd() * 7) {        // 奥へ：家の奥行＋路地
        for (let s = -o; s < sd.L + o; s += 0) {               // 辺に沿って（外ほど角も回り込む）
          const w = 4 + rnd() * 6;
          const inRiver = sd.rivers.some(([a, b]) => s + w > a - 6 && s < b + 6);
          const inMap = s < 0 || s > sd.L ? Math.min(Math.abs(s), Math.abs(s - sd.L)) < o - 2 : false; // 角の内側（隣の辺の帯）と重ならないように
          if (!inRiver && !inMap && rnd() > 0.06) {
            const [x, z] = P(sd, s + w / 2, o + 4);
            homes.push({ x, z, y: E.elevLocal(x, z), rot, w: w - 0.3, d: 6 + rnd() * 4, h: rnd() < 0.4 ? 4.9 + rnd() * 1.2 : 3.2 + rnd() * 0.4, plaster: rnd() < 0.35, ita: rnd() < 0.2 });
          }
          s += w;
        }
      }
    }
    // 切絵図の町の場面（scene.fill。tools/build_kiriezu_scene.mjs）：地形の範囲の内でも、作った帯の外の陸に同じ家を並べる（4.6-02）
    for (const f of SC?.fill || []) homes.push({ x: f[0], z: f[1], y: E.elevLocal(f[0], f[1]), rot: f[2], w: f[3], d: f[4], h: f[5], plaster: !!(f[6] & 1), ita: !!(f[6] & 2) });
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); { const ix = [...box.index.array]; ix.splice(12, 12); box.setIndex(ix); box.clearGroups(); } // 上（屋根の下にかくれる）と底は作らない。家は数万軒あるので（7.9-07）
    // 切妻屋根（棟は x 方向。幅1・奥行1・高さ1の三角柱に、軒の出の分を加えて置く）
    const roof = new THREE.BufferGeometry();
    roof.setAttribute("position", new THREE.Float32BufferAttribute([
      -0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 0, -0.5, 0.5, 1, 0, -0.5, 1, 0,   // 手前の屋根面
      0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 1, 0, 0.5, 0, 0.5, -0.5, 1, 0, 0.5, 1, 0,      // 奥の屋根面
      -0.5, 0, -0.5, -0.5, 1, 0, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 1, 0,  // 妻
    ], 3));
    roof.computeVertexNormals();
    const lam = (c) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide });
    // 本体（板壁 0x6b5440／漆喰 0xd8cfbd）と屋根（瓦 0x5c6066／板 0x7d6a52）。色は家ごとに持たせ（instanceColor）、塊ごとに本体と屋根の2回で描く（4.6-06。前は色ごとに4回）
    const C = (h) => new THREE.Color(h), WALL = [C(0x6b5440), C(0xd8cfbd)], ROOF = [C(0x5c6066), C(0x7d6a52)];
    const groups = [
      { geo: box, mat: new THREE.MeshLambertMaterial({ color: 0xffffff }), col: (h) => WALL[+h.plaster], tf: (h, m) => m.compose(new THREE.Vector3(h.x, h.y, h.z), q(h), new THREE.Vector3(h.w, h.h, h.d)) },
      { geo: roof, mat: lam(0xffffff), col: (h) => ROOF[+h.ita], tf: (h, m) => m.compose(new THREE.Vector3(h.x, h.y + h.h, h.z), q(h), new THREE.Vector3(h.w + 0.4, 0.42 * h.d / 2, h.d + 1.0)) },
    ];
    const qq = new THREE.Quaternion(), YAX = new THREE.Vector3(0, 1, 0), q = (h) => qq.setFromAxisAngle(YAX, h.rot);
    const m = new THREE.Matrix4();
    // 家は塊ごとに、まとめて描く形（InstancedMesh）を分ける。three.js（r147）は、まとめて描く形が画面に入るかを元の形（1m の箱）の位置で調べるので、
    // 塊ごとに、その塊の家を全部囲む球を持たせた形（中身は元の形と共用）にする。前は画面の外かを調べず（原点が画面の外だと家が消えることもあった）全部を描いていた
    const byChunk = new Map(); for (const h of homes) { const k = chunkKey(h.x, h.z); (byChunk.get(k) || byChunk.set(k, []).get(k)).push(h); }
    for (const list0 of byChunk.values()) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const h of list0) { x0 = Math.min(x0, h.x); x1 = Math.max(x1, h.x); z0 = Math.min(z0, h.z); z1 = Math.max(z1, h.z); y0 = Math.min(y0, h.y); y1 = Math.max(y1, h.y + 12); }
      const sphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 12);
      for (const gr of groups) {
        const list = list0;
        const geo = new THREE.BufferGeometry(); geo.index = gr.geo.index; geo.attributes = gr.geo.attributes; geo.boundingSphere = sphere; // 中身は共用、囲む球だけ塊のもの
        const im = new THREE.InstancedMesh(geo, gr.mat, list.length);
        list.forEach((h, i) => { im.setMatrixAt(i, gr.tf(h, m)); im.setColorAt(i, gr.col(h)); });
        im.castShadow = im.receiveShadow = true;
        g.add(im);
      }
    }
    if (OUTER_T) { const cg = new THREE.Color(), cf = new THREE.Color(), c = new THREE.Color();
      E.Outskirts = {
        tint: (sn) => [5, 4].flatMap((k) => new THREE.Color(E.Kaido?.colorOf?.(k, sn) || (k === 5 ? "#a6b26c" : "#56603e")).convertSRGBToLinear().toArray()), // 季節の草・林の色（Godot への書き出しで使う）
        setSeason(sn) { cg.set(E.Kaido?.colorOf?.(5, sn) || "#a6b26c"); cf.set(E.Kaido?.colorOf?.(4, sn) || "#56603e"); cg.convertSRGBToLinear(); cf.convertSRGBToLinear(); // 地図の中の地面は画像（sRGB）で塗るので、頂点の色も同じ明るさに直す（2026-12-29 まで直さず、外の丘だけ白っぽかった）
        for (const gg of otGeoms) { const a = gg.attributes.color, fr = gg.userData.forest; for (let k = 0; k < fr.length; k++) { c.copy(cg).lerp(cf, fr[k]); a.setXYZ(k, c.r, c.g, c.b); } a.needsUpdate = true; } } };
      E.Outskirts.setSeason(E.Season?.current || "haru"); }
    g.name = "地図の外"; scene.add(E.freeze(g));
    return { homes: homes.length, rivers: sides.reduce((n, s) => n + s.rivers.length, 0) };
  };
})();
