// 季節の切り替え（3.3）。正月・雛市のころ・春・夏・秋・冬。季節で変えるのは見た目だけ。
// ・雛市の出店（雛市のころの十軒店）、正月の門松（通町・大通りの店先）、夏の簾（店先）
// ・河岸の柳と桜、稲荷の木（葉の色が季節で変わる。桜は春に花、秋に紅葉、冬は葉が落ちる）
// ・冬の雪（地面と屋根に積もる＝style.js、降る雪＝ここ）
// ・日の長さ（timeofday.js）、子どもの遊び（people.js）
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const NAMES = { shogatsu: "正月", hina: "雛市のころ", haru: "春", natsu: "夏", aki: "秋", fuyu: "冬" };
  const merge = (l) => THREE.BufferGeometryUtils.mergeBufferGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)), false);
  // far：{ CH, maxDist }（塊の大きさと、描く遠さ。geo.js）
  const instanced = (geo, color, mats, opts = {}, far = {}) => {
    const im = new E.InstancedChunks(geo, new THREE.MeshLambertMaterial({ color, ...opts }), mats, far); // 塊ごとに分けて、画面の外の塊（と遠い塊）は描かない（geo.js。4.6-06）
    im.castShadow = true; im.receiveShadow = true; return im;
  };
  let seedV = 99; const rnd = () => ((seedV = (seedV * 16807) % 2147483647) / 2147483647);
  let kadomatsu = null, sudare = null, trees = null, snowfall = null, asagao = null;

  // 店先（通町・大通りの見世）の位置：[正面の点(x,z), 地面の高さ, 内向きの向き(ix,iz)、間口(m)]
  function shopFronts() {
    const out = [];
    for (const f of D.buildings.features) {
      const p = f.properties; if (p.facade !== "mise" || !["main", "major"].includes(p.street_grade)) continue;
      const q = f.geometry.coordinates[0].slice(0, 4).map((c) => E.toLocal(...c)), ix = q[3][0] - q[0][0], iz = q[3][1] - q[0][1], il = Math.hypot(ix, iz);
      out.push({ q, inn: [ix / il, iz / il], F: Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), en: p.trade === "茶屋" && !!E.Kaido?.semai?.(q[0], q[1]) }); // en：狭い街道の茶屋（縁台が壁ぎわにあるので、鉢を置かない）
    }
    return out;
  }

  // 門松：竹3本と松を、藁で巻いた台に立てる。店先の両端に1対
  function buildKadomatsu(fronts) {
    const bamboo = merge([[0, 0.85, 0], [-0.07, 0.7, 0.05], [0.07, 0.6, 0.05]].map(([x, h, z]) => new THREE.CylinderGeometry(0.035, 0.035, h, 6).translate(x, 0.25 + h / 2, z))
      .concat([new THREE.ConeGeometry(0.22, 0.45, 6).translate(0, 0.7, -0.08), new THREE.ConeGeometry(0.18, 0.35, 6).translate(0.05, 0.55, 0.1)]));
    const base = new THREE.CylinderGeometry(0.17, 0.19, 0.4, 8).translate(0, 0.2, 0);
    const mats = [];
    for (const { q, inn } of fronts) for (const u of [0.08, 0.92]) {
      const x = q[0][0] + (q[1][0] - q[0][0]) * u - inn[0] * 0.5, z = q[0][1] + (q[1][1] - q[0][1]) * u - inn[1] * 0.5;
      mats.push(new THREE.Matrix4().makeTranslation(x, E.elevLocal(x, z), z));
    }
    const g = new THREE.Group(); g.add(instanced(bamboo, 0x5f8a48, mats, {}, { maxDist: 300 }), instanced(base, 0xc2a46a, mats, {}, { maxDist: 300 })); return g;
  }

  // 夏の簾：店先の庇の先に、間口いっぱいの簾を下げる（半分の店）
  function buildSudare(fronts) {
    const geo = new THREE.BoxGeometry(1, 0.9, 0.02), mats = [], m = new THREE.Matrix4(), qt = new THREE.Quaternion(), Yax = new THREE.Vector3(0, 1, 0);
    fronts.forEach(({ q, inn, F }, i) => {
      if (i % 2) return;
      const mx = (q[0][0] + q[1][0]) / 2 - inn[0] * 1.05, mz = (q[0][1] + q[1][1]) / 2 - inn[1] * 1.05;
      const y = E.elevLocal((q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2) + 2.05; // 庇の先の下
      qt.setFromAxisAngle(Yax, Math.atan2(inn[0], inn[1]));
      mats.push(m.clone().compose(new THREE.Vector3(mx, y, mz), qt, new THREE.Vector3(F - 0.3, 1, 1)));
    });
    // 簾の細い横すじ（白地に線を描いた画像を、簾の色に掛ける）
    const cv = document.createElement("canvas"); cv.width = 16; cv.height = 64; const c = cv.getContext("2d");
    c.fillStyle = "#fff"; c.fillRect(0, 0, 16, 64); c.fillStyle = "rgba(0,0,0,0.25)"; for (let y = 0; y < 64; y += 4) c.fillRect(0, y, 16, 1.5);
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 6);
    const g = new THREE.Group(); g.add(instanced(geo, 0xc4a870, mats, { map: tex, transparent: true, opacity: 0.85 }, { maxDist: 300 })); return g;
  }

  // 木：河岸に柳（7割）と桜（3割）を約22m おきに。稲荷の裏にも1本ずつ
  const TREE = {
    yanagi: { haru: 0xa6c46a, natsu: 0x5f8a48, aki: 0x9aa05a, hina: 0xb8cc84, shogatsu: null, fuyu: null },       // 柳：芽吹き→緑→黄ばみ、冬は葉なし
    sakura: { haru: 0xf2cdd6, natsu: 0x4f7a3f, aki: 0xc4683a, hina: null, shogatsu: null, fuyu: null },           // 桜：花→葉→紅葉、冬は葉なし
    matsu: { haru: 0x3f5f38, natsu: 0x3f5f38, aki: 0x3f5f38, hina: 0x3f5f38, shogatsu: 0x3f5f38, fuyu: 0x4a6448 }, // 松：いつも緑
  };
  // 橋の上・たもと（橋板の帯を4m広げた範囲）には木を植えない
  const nearBridge = (x, z) => (E.bridgeDecks || []).some((d) => { const dx = x - d.A[0], dz = z - d.A[1], t = dx * d.ux + dz * d.uz, sd = -dx * d.uz + dz * d.ux; return t > -4 && t < d.L + 4 && Math.abs(sd) < d.w / 2 + 4; });
  function buildTrees() {
    const spots = []; // { x, z, kind, s }
    // 海・湖（箱根の芦ノ湖。9.2-04）の岸には柳・桜を並べない
    for (const f of D.water_full.features) if (f.properties?.kind !== "sea" && f.properties?.kind !== "lake" && !f.properties?.bare) for (const ring of f.geometry.type === "Polygon" ? f.geometry.coordinates : f.geometry.coordinates.flat()) {
      const pts = ring.map((v) => E.toLocal(...v)); let acc = rnd() * 22;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (; acc < L; acc += 18 + rnd() * 10) {
          const t = acc / L, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t;
          for (const sd of [1, -1]) { const x = px + nx * sd * 2.6, z = pz + nz * sd * 2.6; // 陸側（水でない方）に立てる
            if (!E.isWaterAt(x, z) && E.Walk.canStand(x, z) && !nearBridge(x, z) && Math.min(x - E.bounds.minX, E.bounds.maxX - x, z - E.bounds.minZ, E.bounds.maxZ - z) > 5) { spots.push({ x, z, kind: rnd() < 0.7 ? "yanagi" : "sakura", s: 0.85 + rnd() * 0.35 }); break; } }
        }
        acc -= L;
      }
    }
    for (const f of D.marks.features) { const [x, z] = E.toLocal(...f.geometry.coordinates); spots.push({ x: x + 0.3, z: z + 2.2, kind: rnd() < 0.5 ? "matsu" : "sakura", s: 0.9 }); }
    // 形：幹（共通）、柳（しだれる葉＝下向きの円錐）、桜（丸い葉の塊3つ）、松（平たい葉の段）
    const trunk = new THREE.CylinderGeometry(0.12, 0.2, 4, 6).translate(0, 2, 0);
    const crown = {
      // 柳：幹の上の小さな枝ぶりから、細い枝の房が何本も垂れ下がる（しだれ柳）
      // 柳：幹の上に低く広がる枝ぶり（平たい半球）から、細長い枝の帯が何十本も地面近くまで垂れる（しだれ柳）
      // 2026-12-06 作り直し：前は平たい半球の縁の同じ高さから帯が真下に垂れ、傘・くらげのように見えた（前の形は old/2026-12-06_柳の形/）。
      // 近くの木（ki_yanagi。tools/blender/kata_ki.py）と同じ輪郭：丸い樹冠（高さ 5〜6.7m）の、内ほど高い所から帯が出て、外ほど長く地面近くまで垂れる（伏せたお椀の形）
      yanagi: merge([new THREE.SphereGeometry(1.0, 8, 5).scale(1.6, 0.85, 1.6).translate(0.15, 5.6, 0),
        ...Array.from({ length: 40 }, (_, i) => { const a = i * 2.399, f = Math.sqrt((i + 0.5) / 40), r = (0.35 + 0.85 * f) * 2.3; // 黄金角で散らす。f は 0（まん中）〜1（外）
          const top = 5.2 + (1 - f * f) * 1.2 - ((i * 3) % 7) / 7 * 0.35, h = top - (0.5 + (1 - f) * 2.4 + ((i * 5) % 9) / 9 * 0.9);
          return new THREE.PlaneGeometry(0.2, h).translate(0, -h / 2, 0).rotateZ(Math.sin(i) * 0.06).rotateY(a + Math.PI / 2).translate(0.15 + Math.sin(a) * r, top, Math.cos(a) * r); })]),
      sakura: merge([new THREE.SphereGeometry(1.6, 8, 6).translate(0, 4.4, 0), new THREE.SphereGeometry(1.3, 8, 6).translate(1.2, 3.9, 0.3), new THREE.SphereGeometry(1.2, 8, 6).translate(-1.1, 4.0, -0.4)]),
      matsu: merge([new THREE.CylinderGeometry(1.4, 1.6, 0.5, 8).translate(0.4, 3.6, 0), new THREE.CylinderGeometry(1.0, 1.2, 0.45, 8).translate(-0.3, 4.4, 0.2), new THREE.CylinderGeometry(0.6, 0.8, 0.4, 8).translate(0.1, 5.0, 0)]),
    };
    const M = (t) => new THREE.Matrix4().compose(new THREE.Vector3(t.x, E.elevLocal(t.x, t.z), t.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28), new THREE.Vector3(t.s, t.s, t.s));
    const g = new THREE.Group(), byKind = {};
    const mats = spots.map(M);
    g.add(instanced(trunk, 0x5a4636, mats, {}, { CH: 500, maxDist: 1200 }));
    for (const kind of Object.keys(crown)) {
      const list = spots.map((t, i) => [t, mats[i]]).filter(([t]) => t.kind === kind);
      const im = instanced(crown[kind], 0xffffff, list.map(([, m]) => m), { side: THREE.DoubleSide, name: "葉" }, { CH: 500, maxDist: 1200 }); // 名前「葉」：Godot の写実の葉の印（6.5-03）
      list.forEach((_, i) => im.setColorAt(i, new THREE.Color(0xffffff))); byKind[kind] = { im, mats: list.map(([, m]) => m) };
      g.add(im);
    }
    g.userData = { byKind, count: spots.length, spots };
    // 目のまわりの木は Blender の木（ki.js。5.1-05）。柳は ki_yanagi、桜は広葉樹 ki_kouyou（花の色は季節の色）、松は庭の松 ki_niwamatsu（今の松の高さに少し伸ばす）
    const MODEL = { yanagi: ["ki_yanagi", null], sakura: ["ki_kouyou", new THREE.Matrix4().makeScale(0.95, 0.92, 0.95)], matsu: ["ki_niwamatsu", new THREE.Matrix4().makeScale(1, 1.12, 1)] };
    let any = false;
    for (const [kind, { mats: km }] of Object.entries(byKind)) { const [model, fix] = MODEL[kind]; if (E.Ki?.add({ model, mats: km, color: (sn) => TREE[kind][sn], fix })) any = true; }
    if (any) E.Ki.hide([g]);
    return g;
  }
  // 葉の色を季節に合わせる（葉のない季節は、その木の葉を小さくして隠す）
  function colorTrees(sn) {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0), c = new THREE.Color();
    for (const [kind, { im, mats }] of Object.entries(trees.userData.byKind)) {
      const col = TREE[kind][sn];
      mats.forEach((m, i) => { im.setMatrixAt(i, col === null ? zero : m); if (col !== null) im.setColorAt(i, c.set(col).offsetHSL(0, 0, (i % 5 - 2) * 0.02)); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }

  // 路地の草むらの株（6.5-03 の Godot の草の株 kusa.gd と同じ作り。2026-12-19 に細い円すい 4 本から替えた）：
  // 細い葉 12 枚を根もとから外へ傾けて反らせる（1 枚 2 区切り）。面の向きを根もとは横・先は上にして、根もとが暗く先が明るく見えるようにする（色を足さないので Godot へもそのまま渡る）
  function clumpGeo() {
    let s = 4242; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const P = [], N = [];
    for (let k = 0; k < 12; k++) {
      const a = r() * Math.PI * 2, r0 = Math.sqrt(r()) * 0.15, hgt = 0.2 + r() * 0.24, lean = 0.25 + r() * 0.45, wd = 0.016 + r() * 0.012;
      const dx = Math.cos(a), dz = Math.sin(a), sa = (r() - 0.5) * 1.2, sx = -dz * Math.cos(sa) - dx * Math.sin(sa), sz = dx * Math.cos(sa) - dz * Math.sin(sa);
      const pts = [0, 0.55, 1].map((t) => ({ x: dx * (r0 + lean * hgt * t * t), y: hgt * t * (1 - 0.18 * t * t), z: dz * (r0 + lean * hgt * t * t), w: wd * (1 - t * 0.95), t }));
      const nrm = (t) => { const u = 0.15 + 0.85 * t, h = 1 - u, l = Math.hypot(dx * h, u, dz * h); return [dx * h / l, u / l, dz * h / l]; };
      for (let m = 0; m < 2; m++) { const p0 = pts[m], p1 = pts[m + 1];
        const q = [[p0.x - sx * p0.w, p0.y, p0.z - sz * p0.w, p0.t], [p0.x + sx * p0.w, p0.y, p0.z + sz * p0.w, p0.t], [p1.x + sx * p1.w, p1.y, p1.z + sz * p1.w, p1.t], [p1.x - sx * p1.w, p1.y, p1.z - sz * p1.w, p1.t]];
        for (const e of [0, 1, 2, 0, 2, 3]) { P.push(q[e][0], q[e][1], q[e][2]); N.push(...nrm(q[e][3])); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); return g;
  }

  // 鉢植え：店先の両脇に（4軒に1軒）。路地の草：板塀と長屋の足もとに小さな草むら
  function buildGreens(fronts) {
    const pot = merge([new THREE.CylinderGeometry(0.17, 0.13, 0.28, 8).translate(0, 0.14, 0)]), bush = new THREE.SphereGeometry(0.28, 7, 5).scale(1, 0.85, 1).translate(0, 0.5, 0);
    const pm = [];
    fronts.forEach(({ q, inn, en }, i) => { if (i % 4 || en) return; for (const u of [0.15, 0.85]) {
      const x = q[0][0] + (q[1][0] - q[0][0]) * u - inn[0] * 0.35, z = q[0][1] + (q[1][1] - q[0][1]) * u - inn[1] * 0.35;
      if (/,godot\b/.test(location.hash)) { (E.Hachi = E.Hachi || []).push([x, E.elevLocal(x, z), z, Math.atan2(-inn[0], -inn[1])].map((v) => +v.toFixed(3))); continue; } // Godot へ書き出すときは置く所だけ（tools/shina.gd が作りこんだ鉢植えを描く。6.5-28）
      pm.push(new THREE.Matrix4().makeTranslation(x, E.elevLocal(x, z), z)); } });
    const tuft = clumpGeo();
    const gm = [], add = (x, z) => { if (E.isWaterAt(x, z)) return; gm.push(new THREE.Matrix4().compose(new THREE.Vector3(x, E.elevLocal(x, z), z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6), new THREE.Vector3(1, 0.7 + rnd() * 0.6, 1))); };
    for (const f of D.fences?.features || []) { const c = f.geometry.coordinates.map((v) => E.toLocal(...v)), off = f.properties.kind === "neribei" ? 0.3 : 0.09; // 練塀は厚い（0.5m）
      for (let i = 0; i < c.length - 1; i++) { const L = Math.hypot(c[i + 1][0] - c[i][0], c[i + 1][1] - c[i][1]), nx = -(c[i + 1][1] - c[i][1]) / L, nz = (c[i + 1][0] - c[i][0]) / L;
        for (let t = rnd() * 1.5; t < L; t += 1.2 + rnd() * 1.5) { const x = c[i][0] + (c[i + 1][0] - c[i][0]) * t / L, z = c[i][1] + (c[i + 1][1] - c[i][1]) * t / L, sd = rnd() < 0.5 ? 1 : -1; add(x + nx * sd * off, z + nz * sd * off); /* 塀にぴったり寄せる（歩く人が塀の手前で止まる所より内側） */ } } }
    for (const f of D.buildings.features) { if (f.properties.kind !== "nagaya" || rnd() > 0.5) continue;
      const q = f.geometry.coordinates[0].slice(0, 4).map((c) => E.toLocal(...c)), ix = q[3][0] - q[0][0], iz = q[3][1] - q[0][1], il = Math.hypot(ix, iz);
      for (let k = 0; k < 2; k++) { const u = rnd(); add(q[0][0] + (q[1][0] - q[0][0]) * u - ix / il * 0.1, q[0][1] + (q[1][1] - q[0][1]) * u - iz / il * 0.1); } }
    const g = new THREE.Group(), potIm = instanced(pot, 0x7a5a42, pm, {}, { maxDist: 250 }), bushIm = instanced(bush, 0xffffff, pm, { name: "葉" }, { maxDist: 250 }), grassIm = instanced(tuft, 0xffffff, gm, { side: THREE.DoubleSide, name: "草" }, { CH: 200, maxDist: 150 }); // 草は 150m、鉢は 250m より遠い塊を描かない
    bushIm.castShadow = grassIm.castShadow = false;
    g.add(potIm, bushIm, grassIm); g.userData = { bushIm, grassIm }; return g;
  }
  const GREEN = { // 季節の色：[鉢の木, 草]
    shogatsu: [0x4a6a40, 0x9a8a5a], hina: [0x5a7a48, 0x8a9a5a], haru: [0x6a9a50, 0x8ab060], natsu: [0x4f8a40, 0x5f9a48], aki: [0x7a8a48, 0xb09a58], fuyu: [0x4a6040, 0x8a7a58],
  };
  let greens = null;
  function colorGreens(sn) {
    const [b, g] = GREEN[sn], c = new THREE.Color(), { bushIm, grassIm } = greens.userData;
    for (let i = 0; i < bushIm.count; i++) bushIm.setColorAt(i, c.set(b).offsetHSL(0, 0, ((i * 7) % 5 - 2) * 0.02));
    for (let i = 0; i < grassIm.count; i++) grassIm.setColorAt(i, c.set(g).offsetHSL(((i * 3) % 5 - 2) * 0.01, 0, ((i * 7) % 5 - 2) * 0.03));
    if (bushIm.instanceColor) bushIm.instanceColor.needsUpdate = true; if (grassIm.instanceColor) grassIm.instanceColor.needsUpdate = true; // 店・塀のない場面では0個
  }


  // 夏の朝顔（6.5-03。2026-12-18）：行灯仕立て（素焼きの鉢に細い竹を3本立て、竹の輪を2つ回して蔓をからませる）の鉢を、
  // 店先（鉢植えを置かない店の4軒に1軒）と、長屋の戸口（3軒に1軒ほど）に置く。夏だけ出す（Godot も「季=natsu」で夏だけ）。
  // 文化・文政（1804〜30）のころ江戸で朝顔づくりがはやったこと（通説）による。置き場所・数・形・花の色（藍・紫・紅・白）は創作。花は一日じゅう開いたまま（本当は昼前にしぼむ）
  function buildAsagao(fronts) {
    let sd = 7331; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); // ほかの物の並びを変えないよう、自分の乱数で
    const pos = [], col = [], C = (h) => new THREE.Color(h), tmp = new THREE.Color();
    const add = (geo, c, jit = 0) => { const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position.array; tmp.copy(c).offsetHSL(0, 0, (rr() - 0.5) * jit);
      for (let i = 0; i < p.length; i += 3) { pos.push(p[i], p[i + 1], p[i + 2]); col.push(tmp.r, tmp.g, tmp.b); } };
    // 鉢・竹・輪
    add(new THREE.CylinderGeometry(0.13, 0.1, 0.2, 9).translate(0, 0.1, 0), C(0x8a5e44));
    add(new THREE.CylinderGeometry(0.115, 0.115, 0.02, 9).translate(0, 0.195, 0), C(0x4a3a2c)); // 土
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.3; add(new THREE.CylinderGeometry(0.006, 0.007, 0.86, 4).translate(Math.cos(a) * 0.1, 0.62, Math.sin(a) * 0.1), C(0xb49c6a)); }
    for (const y of [0.6, 0.98]) add(new THREE.TorusGeometry(0.1, 0.005, 3, 14).rotateX(Math.PI / 2).translate(0, y, 0), C(0xb49c6a));
    // 葉（ハートの形を三角2つで。蔓に沿って、らせんに上る）
    const leaf = (x, y, z, a, s) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, -0.5, 0.55, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0.5, 0.55, 0], 3));
      return g.scale(s, s, s).rotateX(-0.9 + rr() * 0.5).rotateY(a + Math.PI / 2).translate(x, y, z); };
    for (let i = 0; i < 30; i++) { const t = i / 30, a = t * 14 + rr() * 0.6, r = 0.1 + rr() * 0.025, y = 0.24 + t * 0.78;
      add(leaf(Math.cos(a) * r, y, Math.sin(a) * r, a, 0.06 + rr() * 0.025), C(0x3f7a34), 0.12); }
    // 花（開いたラッパの形。外を向く）：藍・紫・紅・白を鉢ごとに混ぜる形を3つ作り、鉢ごとに選ぶ
    const FL = [0x2f4aa8, 0x6a3c9e, 0xc23c6c, 0xf2f0f4], base = pos.length, baseC = col.length, shapes = [];
    for (let v = 0; v < 3; v++) { pos.length = base; col.length = baseC;
      for (let i = 0; i < 9; i++) { const t = 0.25 + rr() * 0.75, a = rr() * 6.28, r = 0.13, y = 0.24 + t * 0.8, c = FL[(v + (rr() < 0.7 ? 0 : 1 + Math.floor(rr() * 3))) % 4];
        add(new THREE.ConeGeometry(0.045, 0.05, 8, 1, true).rotateX(-Math.PI / 2).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * r, y, Math.sin(a) * r), C(c)); // 開いた口が外を向く
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos.slice(), 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col.slice(), 3)); g.computeVertexNormals(); shapes.push(g); }
    // 置く所
    const pots = [[], [], []], Y = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3();
    const put = (x, z) => { if (E.isWaterAt?.(x, z)) return; const s = 0.9 + rr() * 0.25; pots[Math.floor(rr() * 3)].push(new THREE.Matrix4().compose(V.set(x, E.elevLocal(x, z), z), Q.setFromAxisAngle(Y, rr() * 6.28), S.set(s, s, s))); };
    fronts.forEach(({ q, inn, en }, i) => { if (i % 4 !== 2 || en) return; const u = 0.3 + rr() * 0.4; put(q[0][0] + (q[1][0] - q[0][0]) * u - inn[0] * 0.4, q[0][1] + (q[1][1] - q[0][1]) * u - inn[1] * 0.4); });
    for (const f of D.buildings.features) { if (f.properties.kind !== "nagaya" || rr() > 0.33) continue;
      const q = f.geometry.coordinates[0].slice(0, 4).map((c) => E.toLocal(...c)), ix = q[3][0] - q[0][0], iz = q[3][1] - q[0][1], il = Math.hypot(ix, iz), u = 0.1 + rr() * 0.8;
      put(q[0][0] + (q[1][0] - q[0][0]) * u - ix / il * 0.25, q[0][1] + (q[1][1] - q[0][1]) * u - iz / il * 0.25); }
    const g = new THREE.Group(); g.name = "朝顔";
    shapes.forEach((geo, k) => { if (pots[k].length) { const im = instanced(geo, 0xffffff, pots[k], { vertexColors: true, side: THREE.DoubleSide }, { CH: 200, maxDist: 120 }); im.castShadow = false; g.add(im); } });
    g.userData.count = pots.reduce((s, l) => s + l.length, 0); g.visible = false; return g;
  }

  // 降る雪：見ている場所のまわり（80m四方・高さ30m）を、ゆっくり降る白い粒
  function buildSnowfall() {
    const N = 5000, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = (rnd() - 0.5) * 80; pos[i * 3 + 1] = rnd() * 30; pos[i * 3 + 2] = (rnd() - 0.5) * 80; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    // 奥行は書かず、輪郭線用の面の向きの描画にも入れない（4.4-08。2026-11-30）。前は粒ごとに奥行・面の向きの差で輪郭線が付き、灰色の四角い点に見えて、遠くの雪の上では土の粒のようだった
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, sizeAttenuation: true, transparent: true, opacity: 0.9, fog: true, depthWrite: false }));
    p.onBeforeRender = () => { p.material.size = 0.09 * E.Style.koma; }; // 絵の細かさを下げているとき、粒だけ大きくならないように（karuku.js）
    p.userData.normalMat = new THREE.PointsMaterial({ visible: false }); // style.js の面の向きの描画では描かない
    p.frustumCulled = false; return p;
  }

  E.Season = {
    NAMES,
    current: "haru",
    get treeSpots() { return trees ? trees.userData.spots : []; },
    init(scene) {
      const fronts = shopFronts();
      kadomatsu = buildKadomatsu(fronts); sudare = buildSudare(fronts); trees = buildTrees(); snowfall = buildSnowfall(); greens = buildGreens(fronts); asagao = buildAsagao(fronts);
      scene.add(kadomatsu, sudare, trees, snowfall, greens, asagao); [kadomatsu, sudare, trees, greens, asagao].forEach(E.freeze); // 降る雪のほかは動かない（geo.js）
      return { trees: trees.userData.count };
    },
    set(s) {
      this.current = s;
      if (E.Town.hina) E.Town.hina.visible = s === "hina";
      kadomatsu.visible = s === "shogatsu";
      sudare.visible = s === "natsu";
      asagao.visible = s === "natsu"; // 夏の朝顔（6.5-03）
      snowfall.visible = s === "fuyu";
      E.Style.setSnow(s === "fuyu" ? 0.8 : s === "shogatsu" ? 0.25 : 0); // 冬は雪が積もる（正月はうっすら）
      colorTrees(s); colorGreens(s);
      E.Ground?.repaint(s); E.Kaido?.setSeason(s); E.Gake?.setSeason(s); E.Nori?.setSeason(s); E.Kachi?.setSeason(s); E.Backdrop?.setSeason(s); E.Outskirts?.setSeason(s); // 道中の場面：田畑の色・葉の色
      E.People?.setSeason(s);
    },
    // Godot へ書き出す（tools/godot/export_kisetsu.js。6.6-06）：季節で出したり隠したりする組と、出す季節
    _godot() {
      const all = Object.keys(NAMES), out = [{ g: kadomatsu, seasons: ["shogatsu"] }, { g: sudare, seasons: ["natsu"] }, { g: asagao, seasons: ["natsu"] }];
      if (E.Town.hina) out.push({ g: E.Town.hina, seasons: ["hina"] });
      if (E.Nori?._grp) out.push({ g: E.Nori._grp, seasons: all.filter((s) => !["natsu", "aki"].includes(s)) });
      if (E.Kachi?._grp) out.push({ g: E.Kachi._grp, seasons: all.filter((s) => (E.Kachi.list || []).some((K) => K.seasons.includes(s))) });
      return out;
    },
    // 降る雪を出す・消す（天気が「雪」のとき。tenki.js。2026-12-13 までは冬ならいつも降っていた）
    setSnowfall(v) { snowfall.visible = v; },
    // 毎コマ：降る雪を動かす（見ている場所 c のまわりに置き直す）
    update(dt, c) {
      if (!snowfall.visible) return;
      const p = snowfall.geometry.attributes.position, a = p.array, t = performance.now() / 1000;
      for (let i = 0; i < a.length; i += 3) {
        a[i + 1] -= dt * (0.9 + (i % 7) * 0.08); a[i] += Math.sin(t * 0.7 + i) * dt * 0.25;
        if (a[i + 1] < 0) a[i + 1] += 30;
      }
      p.needsUpdate = true;
      snowfall.position.set(c.x, E.elevLocal(c.x, c.z), c.z); // 雪の箱は見ている場所についてくる
    },
  };
})();
