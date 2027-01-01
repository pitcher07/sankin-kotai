// 遠くの山（4.5-01-01）：地図の外の遠景に、実際の地形から計算した山の稜線を描く。データは場面の scene.horizon、江戸の町は horizon（tools/lib/horizon.mjs）。
// 見る人のまわりの円筒（半径 2.3km 前後）に稜線を貼り、毎コマ見る人の位置へ動かす（近づいても大きくならない）。
// 見る人が動いたら、稜線を見る人の位置から見直す：近い丘は場面の中の格子の点の稜線を補間し、中くらい・遠い山は稜線の点（向き・距離・高さ）を見る人から見た向き・角に直す。
// 見る人の高さ（高い所・空からの眺め）も入れる。帯は3つ（近い丘・中くらいの山・遠い山）を、遠いほど青く淡く重ねる（浮世絵の遠景）。
// すそは霞にぼかす。雪は季節で変わる雪線より上を白く。霞の濃さは季節で変える（冬は澄み、夏はかすむ）。夜は暗く。霧（scene.fog）はかけず、霞は自分で混ぜる。
// 空と同じく、ほかの物より先に描き（奥行は書かない）、地面・木・家がその上に重なる。すそは深くのばして、地面の遠い端とのすき間をうめる。
// 浮世絵の見た目の後処理（style.js）は、遠くの物に強い霞をかけるので、この部品は色の透明度の値を 0.5 にして目じるしにし、後処理で霞をかけない。
// 名のある山には、名所絵のような小さな短冊の札を出す（「用語：入」のときだけ）。
(function () {
  const E = window.EDO3D, D = window.EDO_DATA, H = D?.scene?.horizon || D?.horizon;
  let grp = null, labels = null, nearLabels = null, last = null, built = [], veil = 0;
  const mats = [];
  const RAD = Math.PI / 180, R0 = 2300; // 円筒の半径（m）。カメラの far 3000 より手前
  const SNOW = { haru: 2300, natsu: 3500, aki: 3000, fuyu: 1500, shogatsu: 1500, hina: 1700 }; // 雪線（m。季節ごと。推定）
  const CLEAR = { haru: 1.3, hina: 1.2, natsu: 1.8, aki: 0.9, fuyu: 0.55, shogatsu: 0.55 }; // 霞の濃さの倍（冬は澄み、春・夏はかすむ。推定）
  const STYLE = [ // 近い丘・中くらいの山・遠い山：色・霞の濃さ・半径
    { col: 0x55634a, haze: 0.18, r: R0 - 100 },
    { col: 0x4f6779, haze: 0.26, r: R0 },
    { col: 0x4a6386, haze: 0.33, r: R0 + 100 },
  ];
  // 見る人が地面より高いとき（空からの眺め）は、地面から見た山並みを、この距離（m）で見下ろす角だけ下げる。帯ごとに本当の距離で下げると、
  // 帯の重なりの順が崩れ、平地の稜線が階段のようにがたつくため、全部の帯を同じだけ下げる（山並みの形は地面から見たまま）
  const DIP = 12000;
  const CH = 0.6; // 札の1字の大きさ（度）
  const VERT = `
    attribute float aDist; attribute float aBase; varying float vAng; varying float vDist; varying float vBase;
    void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAng = atan(position.y, length(position.xz)); vDist = aDist; vBase = aBase;
      gl_Position = projectionMatrix * viewMatrix * w; }`;
  const FRAG = `
    uniform vec3 col, hazeCol, snowCol; uniform float hazeK, hazeF, light, snowLine, eye, outA, veil; // veil：天気の霞（くもり・雨・霧で山を隠す。tenki.js）
    varying float vAng; varying float vDist; varying float vBase;
    void main() {
      // 雪：その列の距離で、雪線の見える角（地面の目の高さ eye から。帯と同じく vBase だけ下げる）より上
      float d = max(vDist, 1000.0), sA = atan((snowLine - d * d * 0.87 / 12742000.0 - eye) / d) + vBase;
      vec3 c = mix(col, snowCol, smoothstep(sA - 0.0004, sA + 0.0004, vAng));
      c *= mix(0.1, 1.0, smoothstep(0.35, 0.95, light)); // 夜は下の平野と同じくらい暗く（10.1-11。0.32 だと、夜の空より近い丘のほうが明るく浮いた）
      // 霞：帯ごとの濃さ（季節の倍）＋すそほど濃く（山のすその線から上 0.7度ほどでぼかす）。すその線より下は霞の色だけ
      float r = vAng - vBase, h = min(0.9, hazeK * hazeF);
      float k = h + (1.0 - h) * 0.5 * (1.0 - smoothstep(-0.001, 0.012, r));
      k = max(k, 1.0 - smoothstep(-0.008, -0.002, r));
      gl_FragColor = linearToOutputTexel(vec4(mix(c, hazeCol, max(k, veil)), outA));
    }`;

  // 見る人 (cx, cz) の地面＋1.6m（近い丘の格子の点の高さの補間）
  function eyeAt(cx, cz) {
    const L = H.layers[0], g = L.grid, fx = Math.min(Math.max((cx - g.x0) / g.dx, 0), g.nx - 1), fz = Math.min(Math.max((cz - g.z0) / g.dz, 0), g.nz - 1);
    const i0 = Math.min(Math.floor(fx), g.nx - 2), j0 = Math.min(Math.floor(fz), g.nz - 2), u = fx - i0, v = fz - j0, P = (i, j) => L.pts[j * g.nx + i].eye;
    return P(i0, j0) * (1 - u) * (1 - v) + P(i0 + 1, j0) * u * (1 - v) + P(i0, j0 + 1) * (1 - u) * v + P(i0 + 1, j0 + 1) * u * v;
  }
  // 帯の1列（向きの番号 k）を、見る人 (cx, cz) の地面の高さ（eye）から見た向き・距離・角に。返り値 [向きx, 向きz, 距離, 角, eye]（地面がない列は null）
  function colNear(L, k, cx, cz) {
    const g = L.grid, fx = Math.min(Math.max((cx - g.x0) / g.dx, 0), g.nx - 1), fz = Math.min(Math.max((cz - g.z0) / g.dz, 0), g.nz - 1);
    const i0 = Math.min(Math.floor(fx), g.nx - 2), j0 = Math.min(Math.floor(fz), g.nz - 2), u = fx - i0, v = fz - j0;
    let as = 0, ds = 0, ws = 0, es = 0;
    for (const [i, j, w] of [[i0, j0, (1 - u) * (1 - v)], [i0 + 1, j0, u * (1 - v)], [i0, j0 + 1, (1 - u) * v], [i0 + 1, j0 + 1, u * v]]) {
      const p = L.pts[j * g.nx + i]; es += w * p.eye; if (w > 0 && p.d[k] > 0) { as += w * Math.atan((p.h[k] - p.eye) / (p.d[k] * 10)); ds += w * p.d[k] * 10; ws += w; } }
    if (ws < 0.5) return null;
    const az = k * H.step_deg * RAD;
    return [Math.sin(az), -Math.cos(az), ds / ws, as / ws, es];
  }
  function colFar(L, k, cx, cz) {
    if (!(L.d[k] > 0)) return null;
    const az = k * H.step_deg * RAD, d0 = L.d[k] * 10, vx = Math.sin(az) * d0 - cx, vz = -Math.cos(az) * d0 - cz, d = Math.hypot(vx, vz);
    return [vx / d, vz / d, d, Math.atan((L.h[k] - H.eye_m) / d), H.eye_m];
  }

  // 遠くの平野と海（H.plain。場面の設定 far_plain。箱根の西坂から見おろす三島の平野と駿河湾。7.2-06。2026-12-29）：
  // 3D で描く地面の先の標高を、本当の位置のまま、見る人から 2250m の所へ縮めて描く（向きと角は変わらない）。地平線より下だけを描き、上は山の帯に任せる。
  // 遠い所から順に並べた三角形を、奥行を見ずに重ねる。霞は遠いほど・地平線に近いほど濃く
  let plain = null;
  const LAND = { haru: [0x93a56a, 0x5c7350], hina: [0x9aa56c, 0x5f7350], natsu: [0x7f9e5c, 0x4c6b48], aki: [0xb9a662, 0x6f7a4c], fuyu: [0xb2a478, 0x6c7355], shogatsu: [0xb2a478, 0x6c7355] };
  function buildPlain() {
    const Q = H.plain, nr = Q.r.length, B = E.bounds, o = (H.outer_m || 1500) - 200, pos = [], at = [], idx = [];
    const inside = (x, z) => x > B.minX - o && x < B.maxX + o && z > B.minZ - o && z < B.maxZ + o, V = (j, k) => Q.h[j * 360 + ((k + 360) % 360)];
    for (let j = 0; j < nr; j++) for (let k = 0; k < 360; k++) { const a = k * RAD, r = Q.r[j], h = V(j, k);
      pos.push(Math.sin(a) * r, Math.max(0, h), -Math.cos(a) * r);
      // 日の当たり（南東の空から）：まわりの標高の差から
      const j0 = Math.max(0, j - 1), j1 = Math.min(nr - 1, j + 1), gr = (Math.max(0, V(j1, k)) - Math.max(0, V(j0, k))) / (Q.r[j1] - Q.r[j0]), gt = (Math.max(0, V(j, k + 1)) - Math.max(0, V(j, k - 1))) / (2 * RAD * r);
      const gx = Math.sin(a) * gr + Math.cos(a) * gt, gz = -Math.cos(a) * gr + Math.sin(a) * gt, L = Math.hypot(gx, 1, gz);
      at.push(h < 0 ? 1 : 0, Math.max(0, Math.min(1, 0.55 + (-gx * 0.55 - gz * 0.55) * 2.2 / L))); }
    for (let j = nr - 2; j >= 0; j--) for (let k = 0; k < 360; k++) { const a = j * 360 + k, b = j * 360 + (k + 1) % 360, c = a + 360, d = b + 360;
      if ([a, b, c, d].every((i) => inside(pos[i * 3], pos[i * 3 + 2]))) continue; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aSea", new THREE.Float32BufferAttribute(at, 2)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, depthTest: false, depthWrite: false,
      uniforms: { cam: { value: new THREE.Vector3() }, top: { value: 0 }, low: { value: new THREE.Color(LAND.haru[0]) }, high: { value: new THREE.Color(LAND.haru[1]) }, sea: { value: new THREE.Color(0x3d6c8c) }, hazeCol: { value: new THREE.Color(0xf1e6cf) }, hazeF: { value: 1 }, light: { value: 1 }, outA: { value: 0.5 }, veil: { value: 0 } },
      vertexShader: `uniform vec3 cam; attribute vec2 aSea; varying float vAng; varying float vD; varying float vH; varying vec2 vS;
        void main() { vec3 v = position - cam; float d = max(length(v.xz), 1.0); v.y -= d * d * 0.87 / 12742000.0; vAng = v.y / d; vD = d; vH = position.y; vS = aSea;
          gl_Position = projectionMatrix * viewMatrix * vec4(cam + v * (2250.0 / d), 1.0); }`,
      fragmentShader: `uniform vec3 low, high, sea, hazeCol; uniform float top, hazeF, light, outA, veil; varying float vAng; varying float vD; varying float vH; varying vec2 vS;
        void main() { if (vAng > top) discard;
          vec3 c = mix(mix(low, high, smoothstep(25.0, 140.0, vH)) * mix(0.72, 1.12, vS.y), sea, smoothstep(0.45, 0.55, vS.x));
          c = mix(c, vec3(0.93, 0.90, 0.82), 0.55 * (smoothstep(0.30, 0.42, vS.x) - smoothstep(0.5, 0.56, vS.x))); // 波うちぎわの砂浜
          c *= mix(0.1, 1.0, smoothstep(0.35, 0.95, light)); // 夜は手前の地面と同じくらい暗く（山と同じ 0.32 だと、暗い山すその先に灰色の帯が光って見えた）
          float k = min(0.8, (1.0 - exp(-vD / 26000.0)) * hazeF); k = max(k, smoothstep(top - 0.010, top - 0.0005, vAng)); k = max(k, 0.8 * (1.0 - smoothstep(2200.0, 6500.0, vD))); // 手前は、3D の地面の遠い端（霞で白い）からなめらかにつなぐ
          gl_FragColor = linearToOutputTexel(vec4(mix(c, hazeCol, max(k, veil)), outA)); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -19.5; mats.push(m); return mesh;
  }

  E.buildBackdrop = function (scene) {
    if (!H) return null;
    // 輪郭線・雪（style.js）用の面の向きの描画（4.4-08。2026-11-30）：遠くの山の帯と名札は、横向きの面として描く（雪が積もらない）。
    // 前は材質を差し替えるふつうの面の向きの材質で描いていた。帯は面の向きの情報がなく、名札は透明な所まで板ごと描かれ、冬に空に白い四角が出た（酒匂川）
    const SIDE = "varying vec3 vN; void main(){ vN = normalize((viewMatrix * vec4(normalize(vec3(position.x, 0.0, position.z) + vec3(1e-4, 0.0, 0.0)), 0.0)).xyz); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
    const SIDE_NORMAL = new THREE.ShaderMaterial({ vertexShader: SIDE, fragmentShader: "varying vec3 vN; void main(){ gl_FragColor = vec4(normalize(vN) * 0.5 + 0.5, 1.0); }", side: THREE.DoubleSide, depthTest: false, depthWrite: false });
    // 遠くの平野と海の面の向きの描画（輪郭線・雪用）：描かない（奥の山の帯の横向きの面のまま）
    const PLAIN_NORMAL = new THREE.ShaderMaterial({ vertexShader: "void main(){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }", fragmentShader: "void main(){ discard; }", depthTest: false, depthWrite: false });
    const labelNormal = (tex) => new THREE.ShaderMaterial({ uniforms: { map: { value: tex } }, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normalize(normalMatrix * vec3(1.0, 0.0, 0.0)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform sampler2D map; varying vec2 vUv; varying vec3 vN; void main(){ if (texture2D(map, vUv).a < 0.5) discard; gl_FragColor = vec4(normalize(vN) * 0.5 + 0.5, 1.0); }" });
    grp = new THREE.Group(); grp.name = "遠くの山";
    const n = Math.round(360 / H.step_deg);
    H.layers.forEach((L, li) => {
      const st = STYLE[li] || STYLE[2], idx = [];
      for (let i = 0; i < n; i++) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      const g = new THREE.BufferGeometry(), N = (n + 1) * 2;
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute("aDist", new THREE.BufferAttribute(new Float32Array(N), 1)); g.setAttribute("aBase", new THREE.BufferAttribute(new Float32Array(N), 1)); g.setIndex(idx);
      const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, fog: false, depthTest: false, depthWrite: false,
        uniforms: { col: { value: new THREE.Color(st.col) }, hazeCol: { value: new THREE.Color(0xf1e6cf) }, snowCol: { value: new THREE.Color(0xf3f1ea) }, hazeK: { value: st.haze }, hazeF: { value: 1 }, light: { value: 1 }, snowLine: { value: 2300 }, eye: { value: H.eye_m }, outA: { value: 0.5 }, veil: { value: 0 } } });
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -20 - li; mesh.userData.normalMat = SIDE_NORMAL; grp.add(mesh); mats.push(m); // 空と同じく、いちばん先に描く（遠い帯から）。奥行は書かず、地面・木・家がその上に重なる
      built.push({ L, st, g, n, col: L.grid ? colNear : colFar });
    });
    if (H.plain) { plain = buildPlain(); plain.userData.normalMat = PLAIN_NORMAL; scene.add(plain); }
    // 名前の札（小さな短冊）：山頂の上 0.3度に、縦書き。札の大きさは角で一定（1字 約0.6度）。霞に少しなじませる
    labels = new THREE.Group();
    for (const p of H.peaks || []) {
      const name = p.name.replace(/（.*?）/, ""), cv = document.createElement("canvas"), N = [...name].length;
      cv.width = 64; cv.height = 36 + N * 46; const c = cv.getContext("2d");
      c.fillStyle = "#f2e6bd"; c.fillRect(6, 4, 52, cv.height - 8); c.strokeStyle = "#5a4e40"; c.lineWidth = 2; c.strokeRect(6, 4, 52, cv.height - 8);
      c.fillStyle = "#2a2420"; c.font = "bold 38px serif"; c.textAlign = "center"; c.textBaseline = "middle"; [...name].forEach((ch, i) => c.fillText(ch, 32, 25 + i * 46));
      const tex = new THREE.CanvasTexture(cv), r = R0 - 150, hgt = r * Math.tan(CH * RAD) * (N + 0.8), wid = hgt * cv.width / cv.height;
      const m = new THREE.ShaderMaterial({ fog: false, depthTest: false, depthWrite: false, uniforms: { map: { value: tex }, light: { value: 1 }, outA: { value: 0.5 }, hazeCol: { value: new THREE.Color(0xf1e6cf) } },
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform sampler2D map; uniform float light, outA; uniform vec3 hazeCol; varying vec2 vUv; void main(){ vec4 t = texture2D(map, vUv); if (t.a < 0.5) discard; gl_FragColor = linearToOutputTexel(vec4(mix(t.rgb * mix(0.4, 1.0, light), hazeCol, 0.3), outA)); }" });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(wid, hgt).translate(0, hgt / 2, 0), m);
      pl.userData.normalMatTmp = labelNormal(tex); // 面の向きの描画：札の形（字のある短冊）だけ、横向きの面として描く
      pl.frustumCulled = false; pl.renderOrder = -19; pl.userData = { normalMat: pl.userData.normalMatTmp, tip: `${p.name}（約${Math.round(p.dist_km)}km 先・標高${p.h}m）`, peak: p, r, span: CH * (N + 0.8) * RAD };
      labels.add(pl); mats.push(m);
    }
    grp.add(labels); scene.add(grp);
    // 3D で描く地面の中の名のある山（H.near_peaks。箱根の二子山）：その山の頂の上に同じ札を立てる。手前の地面・木に隠れる（奥行を見る）。
    // 札の大きさは遠くの札と同じ角（1字 約0.6度）になるよう、毎コマ、見る人からの距離で大きさを変え、見る人の方へ向ける（update）
    nearLabels = new THREE.Group();
    for (const p of H.near_peaks || []) {
      const name = p.name.replace(/（.*?）/, ""), cv = document.createElement("canvas"), N = [...name].length;
      cv.width = 64; cv.height = 36 + N * 46; const c = cv.getContext("2d");
      c.fillStyle = "#f2e6bd"; c.fillRect(6, 4, 52, cv.height - 8); c.strokeStyle = "#5a4e40"; c.lineWidth = 2; c.strokeRect(6, 4, 52, cv.height - 8);
      c.fillStyle = "#2a2420"; c.font = "bold 38px serif"; c.textAlign = "center"; c.textBaseline = "middle"; [...name].forEach((ch, i) => c.fillText(ch, 32, 25 + i * 46));
      const tex = new THREE.CanvasTexture(cv);
      const m = new THREE.ShaderMaterial({ fog: false, uniforms: { map: { value: tex }, light: { value: 1 }, outA: { value: 0.5 }, hazeCol: { value: new THREE.Color(0xf1e6cf) } },
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform sampler2D map; uniform float light, outA; uniform vec3 hazeCol; varying vec2 vUv; void main(){ vec4 t = texture2D(map, vUv); if (t.a < 0.5) discard; gl_FragColor = linearToOutputTexel(vec4(mix(t.rgb * mix(0.4, 1.0, light), hazeCol, 0.3), outA)); }" });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(cv.width / cv.height, 1).translate(0, 0.5, 0), m);
      pl.frustumCulled = false; pl.userData = { normalMat: Object.assign(labelNormal(tex), { depthTest: true, depthWrite: true }), peak: p, top: E.elevLocal(p.x, p.z), span: Math.tan(CH * (N + 0.8) * RAD) };
      nearLabels.add(pl); mats.push(m);
    }
    scene.add(nearLabels);
    E.Backdrop.setSeason(E.Season?.current || "haru");
    return { layers: H.layers.length, peaks: (H.peaks || []).map((p) => p.name) };
  };

  // 見る人 (cx, cy, cz) から見直す
  function rebuild(cx, cy, cz) {
    const eyeG = eyeAt(cx, cz); // 見る人の真下の地面＋1.6m
    for (const { st, g, n, L, col } of built) {
      const P = g.attributes.position.array, A = g.attributes.aDist.array, Bs = g.attributes.aBase.array, r = st.r;
      for (let i = 0; i <= n; i++) { const k = i % n, q = col(L, k, cx, cz);
        const az = k * H.step_deg * RAD, dx = q ? q[0] : Math.sin(az), dz = q ? q[1] : -Math.cos(az), d = q ? q[2] : 3000;
        const base = Math.atan((eyeG - cy) / DIP); // 山のすその線：見る人が地面より高いと下がる（DIP）
        const top = Math.max(q ? q[3] + base + Math.atan((q[4] - eyeG) / q[2]) : -Infinity, base - 0.25 * RAD), bot = base - 30 * RAD; // すそは深くのばす（地面より先に描くので、地面のある所は地面が重なる。上から見ても、地面の端とのすき間に空が見えない）
        P.set([dx * r, r * Math.tan(top), dz * r, dx * r, r * Math.tan(bot), dz * r], i * 6);
        A[i * 2] = A[i * 2 + 1] = d; Bs[i * 2] = Bs[i * 2 + 1] = base; }
      g.attributes.position.needsUpdate = g.attributes.aDist.needsUpdate = g.attributes.aBase.needsUpdate = true;
    }
    for (const pl of labels.children) { const { peak: p, r } = pl.userData, vx = p.x - cx, vz = p.z - cz, d = Math.hypot(vx, vz), a = Math.atan((p.h_app - H.eye_m) / d) + Math.atan((H.eye_m - eyeG) / d) + Math.atan((eyeG - cy) / DIP) + 0.3 * RAD; // 帯と同じ下げ方
      pl.position.set((vx / d) * r, r * Math.tan(a), (vz / d) * r); pl.lookAt(cx, cy + pl.position.y, cz); pl.userData.az = Math.atan2(vx, -vz); pl.userData.a = a; }
    // 札が重なるときは、先の山（PEAKS の順。富士が先）だけ出す（札の幅は約0.85度。日本橋から見ると、丹沢と富士がほぼ同じ向き）
    const shown = [];
    for (const pl of labels.children) { const u = pl.userData;
      u.hidden = shown.some((o) => { let da = Math.abs(u.az - o.az); da = Math.min(da, 2 * Math.PI - da); return da < 0.95 * RAD && u.a < o.a + o.span && o.a < u.a + u.span; });
      pl.visible = !u.hidden; if (!u.hidden) shown.push(u); }
    for (const m of mats) if (m.uniforms.eye) m.uniforms.eye.value = eyeG;
  }

  E.Backdrop = {
    // 毎コマ：見る人の位置へ動かし、霞の色・明るさを合わせる（light：空からの光の強さ 0〜1 ほど）。見る人が動いたら見直す
    update(camera, hazeColor, light) {
      if (!grp) return; const c = camera.position; grp.position.copy(c);
      if (!last || Math.hypot(c.x - last.x, c.z - last.z) > 2 || Math.abs(c.y - last.y) > 0.5) { rebuild(c.x, c.y, c.z); last = c.clone(); }
      if (plain) { const u = plain.material.uniforms; u.cam.value.copy(c); u.top.value = Math.min((eyeAt(c.x, c.z) - c.y) / DIP, -Math.sqrt(Math.max(0, c.y) * 2 * 0.87 / 6371000)); } // 描く上の端：山の帯のすその線と、海の地平線の低いほう
      const outA = E.Style?.mode === "model" ? 1 : 0.5; // 透明度の目じるしは、後処理のある見た目（浮世絵・輪郭）だけ。模型は画面へじかに描くので 1（0.5 だと白っぽく透ける）
      for (const m of mats) { m.uniforms.hazeCol.value.copy(hazeColor); m.uniforms.light.value = Math.min(1, light / 0.55); m.uniforms.outA.value = outA; }
      labels.visible = (E.Glossary ? E.Glossary.enabled !== false : true) && veil < 0.7; // 山が霞で隠れたら名前の札も出さない // 札ごとの重なりは rebuild（pl.visible）
      if (nearLabels) { nearLabels.visible = labels.visible; // 地面の中の山の札：頂の上 0.3度に、見る人の方へ向けて、角で一定の大きさに
        for (const pl of nearLabels.children) { const { peak: p, top, span } = pl.userData, d = Math.hypot(p.x - c.x, top - c.y, p.z - c.z), y = top + d * Math.tan(0.3 * RAD);
          const k = Math.min(1, 2900 / d); // カメラの描く先（far 3000m）より遠いときは、同じ向きのまま 2900m の所へ寄せる（見かけの大きさは同じ）
          pl.position.set(c.x + (p.x - c.x) * k, c.y + (y - c.y) * k, c.z + (p.z - c.z) * k); pl.quaternion.copy(camera.quaternion); pl.scale.setScalar(d * k * span); } }
    },
    setVeil(v) { veil = v; for (const m of mats) if (m.uniforms.veil) m.uniforms.veil.value = v; },
    setSeason(sn) { for (const m of mats) { if (m.uniforms.snowLine) m.uniforms.snowLine.value = SNOW[sn] ?? 2300; if (m.uniforms.hazeF) m.uniforms.hazeF.value = CLEAR[sn] ?? 1; }
      if (plain) { const [a, b] = LAND[sn] || LAND.haru; plain.material.uniforms.low.value.set(a); plain.material.uniforms.high.value.set(b); } },
  };
})();
