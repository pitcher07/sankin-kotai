// 目のまわりの木を Blender の木（ki_*.glb。tools/blender/kata_ki.py）にする（WBS 5.1-05。2026-12-02）。
// 道中の松並木・林・屋敷林・一里塚（kaido.js）と、江戸の川ばたの柳・桜・松（season.js）は、同じ形をたくさん並べる描き方（InstancedMesh）で、
// 数千本ある。全部を Blender の木（1本 100〜3,000 三角形）にすると重いので、目から R m の中の木だけを Blender の木で描き、その外は今の木のまま。
// ・今の木の材質に、目のまわり（中心 uKiC・半径 uKiR）の木を描かない処理を足す（hide。色・影・輪郭線の描画のどれでも）
// ・目のまわりの木を、Blender の木の形で並べ直す（add で登録した組ごと。目が STEP m 動いたとき・季節が変わったときに選び直す）
// 中心と半径は、今の木を消す処理と同じ値を使うので、どの木もどちらか一方だけで描かれる（重なったり、抜けたりしない）
(function () {
  const E = window.EDO3D;
  const R = 90, STEP = 6, CELL = 30;
  const U = { c: { value: new THREE.Vector2(1e9, 1e9) }, r: { value: R } };
  const OFF = location.hash.includes(",noglb");
  const inject = (sh) => {
    sh.uniforms.uKiC = U.c; sh.uniforms.uKiR = U.r;
    sh.vertexShader = "uniform vec2 uKiC; uniform float uKiR;\n" + sh.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\n#ifdef USE_INSTANCING\n{ vec4 kiP = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); if (distance(kiP.xz, uKiC) < uKiR) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }\n#endif");
  };
  const hooked = new WeakSet();
  const hookMat = (m) => { if (hooked.has(m)) return; hooked.add(m); const prev = m.onBeforeCompile, pk = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); inject(sh); }; m.customProgramCacheKey = () => pk() + "|ki"; m.needsUpdate = true; };
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depthMat.onBeforeCompile = inject; depthMat.customProgramCacheKey = () => "ki-depth";
  const normalMat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide }); normalMat.onBeforeCompile = inject; normalMat.customProgramCacheKey = () => "ki-normal";

  const sets = []; let root = null, center = null, season = null;
  const _m = new THREE.Matrix4(), _c = new THREE.Color(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0), I = new THREE.Matrix4();
  // 組 s の目のまわりの形（Blender の木の材質ごとに1つの InstancedMesh）を作る。葉（leaf*）・塚の草（kusa）は、季節の色を木ごとに塗る
  function makeNear(s) {
    const P = E.Models.pieces(s.model); if (!P) return [];
    if (!root) { root = new THREE.Group(); root.name = "目のまわりの木（Blender）"; E.scene.add(root); }
    const out = [];
    for (const list of P.values()) for (const it of list) {
      const leaf = !!s.color && /^leaf|^kusa$/.test(it.name || ""); // 葉の色を渡さない組は、部品の色のまま
      const mat = leaf ? new THREE.MeshLambertMaterial({ color: 0xffffff }) : it.mat;
      const im = new THREE.InstancedMesh(it.geo, mat, 16); im.count = 0; if (leaf) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(16 * 3), 3); // 葉の色の入れ物は描く前に作る（あとで作ると、色なしで作ったシェーダーのまま白く出た） im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true;
      im.userData.ki = { leaf, m: it.m }; root.add(im); E.Style?.adopt(im); out.push(im);
    }
    return out;
  }
  function grow(im, n) { // 入れ物が足りなければ大きくする（作り直す）
    if (im.instanceMatrix.count >= n) return im;
    const cap = Math.max(n, im.instanceMatrix.count * 2), nm = new THREE.InstancedMesh(im.geometry, im.material, cap);
    if (im.instanceColor) nm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    nm.frustumCulled = false; nm.castShadow = nm.receiveShadow = true; nm.userData = im.userData; root.add(nm); root.remove(im); im.dispose(); return nm;
  }
  function rebuild(s, x, z, sn) {
    const idx = [], i0 = Math.floor((x - R) / CELL), i1 = Math.floor((x + R) / CELL), j0 = Math.floor((z - R) / CELL), j1 = Math.floor((z + R) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const k of s.grid.get(i * 100003 + j) || []) { const p = s.pos[k]; if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < R * R) idx.push(k); }
    if (!s.near) s.near = makeNear(s);
    const col = s.color ? s.color(sn) : null;
    s.near = s.near.map((im0) => {
      const im = grow(im0, idx.length), { leaf, m } = im.userData.ki;
      idx.forEach((k, n) => {
        if (leaf && col === null) { im.setMatrixAt(n, ZERO); return; } // 葉のない季節
        _m.multiplyMatrices(s.mats[k], s.fix || I).multiply(m); im.setMatrixAt(n, _m);
        if (leaf) im.setColorAt(n, _c.set(col).offsetHSL(((k * 3) % 5 - 2) * 0.006, 0, ((k * 7) % 5 - 2) * 0.025));
      });
      im.count = idx.length; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      return im;
    });
  }

  E.Ki = {
    R,
    // 今の木（InstancedMesh、またはそれを含む組）に、目のまわりの木を描かない処理を足す
    hide(objs) { if (OFF) return; for (const o of objs) o && o.traverse((m) => { if (!m.isInstancedMesh) return; hookMat(m.material); m.customDepthMaterial = depthMat; m.userData.normalMat = normalMat; }); },
    // 目のまわりで Blender の木 model を並べる組。mats：木ごとの置き方（今の木と同じ行列）、color(季節)：葉の色（null なら葉なし。なければ部品の色）、fix：形の大きさの直し（今の木の形に合わせる）
    add(o) { if (OFF || !o.mats.length || !E.Models?.has(o.model)) return false;
      const pos = o.mats.map((m) => [m.elements[12], m.elements[14]]), grid = new Map();
      pos.forEach((p, k) => { const key = Math.floor(p[0] / CELL) * 100003 + Math.floor(p[1] / CELL); (grid.get(key) || grid.set(key, []).get(key)).push(k); });
      sets.push({ ...o, pos, grid, near: null }); center = null; return true; },
    // 毎コマ（main.js）：目が STEP m 動いたら、または季節が変わったら、目のまわりの木を選び直す
    update(cam) {
      if (!sets.length || !cam) return; const x = cam.position.x, z = cam.position.z, sn = E.Season?.current || "haru";
      if (center && (x - center[0]) ** 2 + (z - center[1]) ** 2 < STEP * STEP && sn === season) return;
      center = [x, z]; season = sn; U.c.value.set(x, z);
      for (const s of sets) rebuild(s, x, z, sn);
    },
    // Godot へ書き出す（tools/godot/export_page.js。6.6-02）：組ごとに、Blender の木の部品（形・材質・部品の置き方・葉か）と、
    // 木ごとの置き方（今の木の行列 × fix）と葉の色（今の季節の色。木ごとに少しずらす。rebuild と同じ）を返す。leafless：葉のない季節
    exportSets() { const sn = E.Season?.current || "haru"; return sets.map((s) => {
      const P = E.Models.pieces(s.model), pieces = []; if (P) for (const list of P.values()) for (const it of list) pieces.push({ geo: it.geo, mat: it.mat, m: it.m, leaf: !!s.color && /^leaf|^kusa$/.test(it.name || "") });
      const col = s.color ? s.color(sn) : null, n = s.mats.length, T = new Float32Array(n * 16), C = new Float32Array(n * 3);
      s.mats.forEach((mm, k) => { _m.multiplyMatrices(mm, s.fix || I); T.set(_m.elements, k * 16); if (col !== null && s.color) { _c.set(col).offsetHSL(((k * 3) % 5 - 2) * 0.006, 0, ((k * 7) % 5 - 2) * 0.025); C[k * 3] = _c.r; C[k * 3 + 1] = _c.g; C[k * 3 + 2] = _c.b; } });
      return { model: s.model, pieces, T, C, leafless: !!s.color && col === null }; }); },
    get count() { let n = 0; for (const s of sets) n += s.near?.[0]?.count || 0; return { sets: sets.length, near: n }; },
  };
})();
