// 海苔ひび・海苔の干し場（4.4-07-02 大森〜鈴ヶ森で足した）。データは nori の層（tools/build_scene.mjs が scene.json の nori から作る）
// ・ひび（hibi。線）：遠浅の海に立てた竹や粗朶の列。海苔の胞子がつき、冬に海苔が育つ。線に沿って 0.9m ごとに細い竹を立てる（水の中 0.8m から、水の上 1.2〜2m）
// ・干し場（hoshiba。点と向き rot）：海苔を漉いて貼った簀（す）を、浜や家のまわりの台に斜めに立てかけて日に干す。台1つ＝幅 3.6m の簀の面と脚
// 海苔は冬から春のもの。夏・秋は隠す（season.js から setSeason）。形・数・並びは創作
// 近くは Blender のひび（mizu の nori_hibi）・干し場の台（nori_hoshiba）に差しかえる（4.7-08。1本・1台ずつ。切りかえは town.js の staticMerger の区画ごと）。
// 前はひび・干し場をそれぞれ1つのインスタンスの形（同じ形を並べる描き方）で描いていた。区画ごとに隠せるよう、ふつうの形にまとめ直した
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const F = D?.nori?.features || [];
  let grp = null;
  let seed = 7731; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
  // 簀の面の画像：わらの簀の上に、黒緑の海苔の四角（およそ 20cm）を並べる
  function sudaTex() {
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 128; const g = cv.getContext("2d");
    g.fillStyle = "#b9a46e"; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = "rgba(110,90,50,0.35)"; for (let x = 0; x < 256; x += 3) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); }
    for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) { g.fillStyle = (r + c) % 5 ? "#22281c" : "#2f3524"; g.fillRect(6 + c * 27.5, 8 + r * 29, 22, 24); }
    const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; return t;
  }

  E.buildNori = function (scene) {
    if (!F.length) return null;
    grp = new THREE.Group(); grp.name = "海苔";
    const wy = E.WATER_LEVEL - 0.6, m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    // ---- ひび ----
    const poles = [];
    for (const f of F.filter((v) => v.properties.kind === "hibi")) {
      const P = f.geometry.coordinates.map((c) => E.toLocal(...c)), step = f.properties.step_m || 0.9;
      for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.floor(L / step));
        for (let k = 0; k <= n; k++) { if (rnd() < 0.08) continue; const t = k / n; poles.push([a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * 0.3, a[1] + (b[1] - a[1]) * t + (rnd() - 0.5) * 0.3, 1.2 + rnd() * 0.8]); } }
      const c = P[Math.floor(P.length / 2)];
      E.Kaido?.glossaryItems.push({ it: { type: "fac", x: c[0], z: c[1], r: 6, top: 2, y: wy, info: { term: "海苔ひび", sub: f.properties.name || "" } }, xs: [c[0] - 6, c[0] + 6], zs: [c[1] - 6, c[1] + 6] });
    }
    // ひび1本・干し場1台ずつを差しかえの1つにする（近くの形を作る仕事を1コマずつに分けられるように。区画にまとめて切りかえるのは town.js）
    const merger = E.Town.staticMerger(undefined, grp), items = [];
    const item = () => { const c = { far: new THREE.Group(), near: [] }; items.push(c); return c; };
    if (poles.length) {
      const geo = new THREE.CylinderGeometry(0.02, 0.035, 1, 4).translate(0, 0.5, 0), mat = lam(0x6e5c3c);
      poles.forEach(([x, z, h]) => { const base = Math.min(wy - 0.8, E.elevLocal(x, z)), rx = (rnd() - 0.5) * 0.12, rz = (rnd() - 0.5) * 0.12, c = item();
        const o = new THREE.Mesh(geo, mat); o.position.set(x, base, z); o.rotation.set(rx, 0, rz); o.scale.set(1, wy + h - base, 1); c.far.add(o);
        // 近く：竹の高さ（水面から h）に合わせて縦に伸ばす（Blender のひびは高さ 2.4 で作った）
        c.near.push(() => { const n = E.Models.place("mizu", { only: ["nori_hibi"], x, y: base, z, sy: (wy + h - base) / 2.4 }); n.rotation.set(rx, 0, rz); return n; }); });
    }
    // ---- 干し場 ----
    const racks = F.filter((v) => v.properties.kind === "hoshiba").map((f) => { const [x, z] = E.toLocal(...f.geometry.coordinates); return { x, z, rot: f.properties.rot || 0 }; });
    if (racks.length) {
      const W = 3.6, H = 1.4, TILT = 0.95; // 簀の面：幅・高さ（m）、立てかける角度（ラジアン。水平から約55度）
      const pGeo = new THREE.PlaneGeometry(W, H).translate(0, H / 2, 0), pMat = new THREE.MeshLambertMaterial({ map: sudaTex(), side: THREE.DoubleSide }), lGeo = new THREE.BoxGeometry(0.07, 1, 0.07).translate(0, 0.5, 0), lMat = lam(0x6b553a);
      racks.forEach((r) => { const y = E.elevLocal(r.x, r.z), c = item();
        // 面：下の辺を地面から 0.25m 上に置き、後ろ（-z がわ）へ倒す。rot＝向き（面が向く方。0＝南）
        const pn = new THREE.Mesh(pGeo, pMat); pn.position.set(r.x, y + 0.25, r.z); pn.rotation.set(-(Math.PI / 2 - TILT), r.rot, 0, "YXZ"); c.far.add(pn);
        const back = Math.cos(TILT) * H, top = 0.25 + Math.sin(TILT) * H, cs = Math.cos(r.rot), sn = Math.sin(r.rot);
        [[-W / 2 + 0.2, 0, 0.25], [W / 2 - 0.2, 0, 0.25], [0, -back, top]].forEach(([lx, lz, h]) => { const x = r.x + lx * cs + lz * sn, z = r.z - lx * sn + lz * cs;
          const lg = new THREE.Mesh(lGeo, lMat); lg.position.set(x, E.elevLocal(x, z) - 0.1, z); lg.scale.set(1, h + 0.1, 1); c.far.add(lg); });
        // 近く：Blender の干し場の台（原点は台のまん中の地面）。Blender の台は海苔を貼った面が -z を向くので、半回り回して面が向く方（rot）へ向ける。台のまん中は今の台と同じ所（倒した向きへ back/2）
        c.near.push(() => E.Models.place("mizu", { only: ["nori_hoshiba"], x: r.x + sn * (-back / 2), y, z: r.z + cs * (-back / 2), ry: r.rot + Math.PI }));
        E.Kaido?.blockRects.push([r.x, r.z, r.rot, W + 0.2, 1.3]);
      });
      for (const r of racks.filter((_, i) => i % 4 === 0)) E.Kaido?.glossaryItems.push({ it: { type: "fac", x: r.x, z: r.z, r: 2.5, top: 1.6, y: E.elevLocal(r.x, r.z), info: { term: "海苔の干し場", sub: "" } }, xs: [r.x - 2.5, r.x + 2.5], zs: [r.z - 2.5, r.z + 2.5] });
    }
    for (const c of items) merger.add(new THREE.Group().add(E.Models.swap(c.far, ["mizu"], () => { const N = new THREE.Group(); for (const f of c.near) N.add(f()); return N; }, 50)));
    grp.add(merger.finish("海苔のひびと干し場"));
    scene.add(grp);
    E.Nori.setSeason(E.Season?.current || "haru");
    return { poles: poles.length, racks: racks.length };
  };
  E.Nori = { setSeason(sn) { if (grp) grp.visible = !["natsu", "aki"].includes(sn); }, get _grp() { return grp; } }; // _grp：Godot へ書き出すとき（6.6-06） // 海苔は冬から春（夏・秋は隠す）
})();
