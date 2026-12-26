// 見物でなる鳶・馬の、形と動き（7.9-04。設計は design/naru.md の「ブラウザ版」）。飛び方・とまり方は naru_tobi.js、走り方は naru_uma.js、切りかえは naru.js
// ・データは src/assets/naru.js（tools/build_naru.mjs が Godot 版と同じ形から作る。約 630KB）。はじめて鳶・馬になるときに読む。読めるまで（読めないときも）、姿が出ないだけで飛べる・走れる
// ・骨の動きは、コマごとの表（骨 1 本につき 12 個の数）を混ぜて、絵を描く部品（THREE.SkinnedMesh）の骨の表へそのまま書く
(function () {
  const E = window.EDO3D;
  const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  let yomu = null; const made = {};

  function load() {
    return yomu || (yomu = new Promise((ok) => { if (window.EDO_NARU) return ok(true);
      const s = document.createElement("script"); s.src = "assets/naru.js"; s.onload = () => ok(!!window.EDO_NARU); s.onerror = () => { yomu = null; ok(false); }; document.head.appendChild(s); }));
  }

  // 形を作る（name：tobi・uma）。データがまだなら null
  function make(name, side) {
    if (made[name]) return made[name];
    if (!window.EDO_NARU) { load(); return null; }
    const D = window.EDO_NARU[name], S = window.EDO_NARU.s, g = new THREE.BufferGeometry(), N = D.bones.length;
    const f = (a, k) => Float32Array.from(a, (v) => v / k), col = Float32Array.from(bytes(D.col), (v) => lin(v / 255));
    g.setAttribute("position", new THREE.BufferAttribute(f(new Int16Array(bytes(D.pos).buffer), S), 3)); g.setAttribute("normal", new THREE.BufferAttribute(f(new Int8Array(bytes(D.nrm).buffer), 127), 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("skinIndex", new THREE.BufferAttribute(Uint16Array.from(bytes(D.bone)), 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(f(bytes(D.wgt), 255), 4));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(D.idx).buffer), 1));
    const sk = new THREE.Skeleton(Array.from({ length: N }, () => new THREE.Bone()), Array.from({ length: N }, () => new THREE.Matrix4()));
    sk.computeBoneTexture(); sk.update = () => { sk.boneTexture.needsUpdate = true; }; // 骨の表は pose() が書く
    const mesh = new THREE.SkinnedMesh(g, new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side }));
    mesh.name = name; mesh.bindMode = "detached"; mesh.bind(sk, new THREE.Matrix4()); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.castShadow = true; mesh.visible = false;
    const clips = {}; for (const [k, c] of Object.entries(D.clips)) clips[k] = { n: c.n, sec: c.sec, stride: c.stride, mat: f(new Int16Array(bytes(c.mat).buffer), S) };
    E.scene.add(mesh); E.Style.adopt(mesh);
    const acc = new Float32Array(N * 12);
    return (made[name] = { mesh, clips, bones: D.bones,
      // 動きを混ぜて骨の表へ。L：[[動きの名, その動きの中の時刻 0〜1, 重み], …]（重みの合計は 1）
      pose(L) {
        acc.fill(0);
        for (const [k, t, w] of L) { if (w < 0.002) continue; const c = clips[k], q = (t - Math.floor(t)) * c.n, i = Math.floor(q) % c.n, u = q - Math.floor(q), a = i * N * 12, b = ((i + 1) % c.n) * N * 12, wa = w * (1 - u), wb = w * u, m = c.mat;
          for (let j = 0; j < N * 12; j++) acc[j] += m[a + j] * wa + m[b + j] * wb; }
        const o = sk.boneMatrices;
        for (let b = 0; b < N; b++) { const p = b * 12, r = b * 16; for (let c = 0; c < 4; c++) { o[r + c * 4] = acc[p + c]; o[r + c * 4 + 1] = acc[p + 4 + c]; o[r + c * 4 + 2] = acc[p + 8 + c]; o[r + c * 4 + 3] = c === 3 ? 1 : 0; } }
      },
      // 動き k の時刻 t（0〜1）に、骨 b といっしょに動く点 p が来る所 [x, y, z]
      honeAt(k, t, b, p) { const c = clips[k], q = (t - Math.floor(t)) * c.n, i = Math.floor(q) % c.n, u = q - Math.floor(q), o = [0, 0, 0];
        for (const [j, w] of [[i, 1 - u], [(i + 1) % c.n, u]]) { const s = (j * N + b) * 12; for (let r = 0; r < 3; r++) o[r] += (c.mat[s + r * 4] * p[0] + c.mat[s + r * 4 + 1] * p[1] + c.mat[s + r * 4 + 2] * p[2] + c.mat[s + r * 4 + 3]) * w; }
        return o; },
    });
  }
  // 下ごしらえ（style.js の jumbi から）：形のデータ（630KB）はまだ読まずに、同じ描き方の小さな三角だけを場に置く。返す関数で場から外す（材質は捨てない。捨てると下ごしらえも消える）
  function jumbi() {
    const g = new THREE.BufferGeometry(), v = (n, k) => new THREE.BufferAttribute(new Float32Array(n * 3), k ?? n);
    for (const k of ["position", "normal", "color"]) g.setAttribute(k, v(3)); g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint16Array(12), 4)); g.setAttribute("skinWeight", v(4));
    const L = [THREE.FrontSide, THREE.DoubleSide].map((side) => { const b = new THREE.Bone(), m = new THREE.SkinnedMesh(g, new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side })); m.bind(new THREE.Skeleton([b]), new THREE.Matrix4()); m.visible = false; E.scene.add(m); E.Style.adopt(m); return m; });
    return () => { for (const m of L) E.scene.remove(m); };
  }
  E.NaruKata = { load, make, jumbi };

  // ---------- 鳶・馬の動きで使う計算 ----------
  const M = Math, TAU = M.PI * 2;
  E.NaruKazu = {
    TAU, lerp: (a, b, t) => a + (b - a) * t, clamp: (v, a, b) => M.max(a, M.min(b, v)), wrap: (a) => M.atan2(M.sin(a), M.cos(a)), mod: (a, n) => ((a % n) + n) % n,
    oi: (dt, k) => 1 - M.exp(-dt * k), // 追いつく割合（1 秒に k の速さで）
    step: (v, to, d) => (M.abs(to - v) <= d ? to : v + M.sign(to - v) * d),
    smooth: (a, b, v) => { const t = M.max(0, M.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); },
  };
})();
