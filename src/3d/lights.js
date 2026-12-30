// 夜の灯り（3.3）。店先の提灯・行灯、木戸と自身番の灯、2階の窓明かり、夜道を行く人の提灯。
// 灯りの光（にじんだ光の玉）は、浮世絵の色づけ（夜は全体を暗く青くする）のあとに足し描きする（style.js の overlay）。
// こうしないと灯りまで暗くなってしまう。建物の陰になった光は、奥行の画像と比べて描かない。
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  let seedV = 7; const rnd = () => ((seedV = (seedV * 16807) % 2147483647) / 2147483647);
  const MAXDYN = 300; // 人が持つ提灯の数の上限
  let pts = null, mat = null, nStatic = 0, bodies = null;

  const VERT = `
    attribute float size; attribute vec3 tint;
    uniform float scale; varying vec3 vTint; varying float vZ;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = size * scale / max(0.5, -mv.z);
      mv.xyz *= 1.0 - min(0.5, 0.28 / max(0.1, -mv.z)); // 光の中心は提灯の胴の中にある。胴の手前（目の側へ 0.28m）に出し、近くで胴が暗く見えないように（2026-12-24）
      gl_Position = projectionMatrix * mv;
      vTint = tint;
    }`;
  const FRAG = `
    uniform sampler2D tDepth; uniform vec2 resolution; uniform float on, useDepth;
    varying vec3 vTint;
    void main() {
      if (useDepth > 0.5 && gl_FragCoord.z > texture2D(tDepth, gl_FragCoord.xy / resolution).x + 0.00002) discard; // 建物の陰
      float d = length(gl_PointCoord - 0.5) * 2.0;
      float a = exp(-d * d * 9.0) + 0.35 * exp(-d * d * 2.5); // 芯と、まわりのにじみ
      a *= 1.0 - smoothstep(0.55, 1.0, d); // 四角の縁で 0 にする（2026-12-13。縁でも 3% ほど明るく、暗い夜に四角が見えることがあった。Godot の jikan.gd と同じ）
      gl_FragColor = vec4(vTint * a * on, 1.0);
    }`;

  E.Lights = {
    scene: new THREE.Scene(), // 足し描きする灯りだけの場
    init() {
      const P = [], S = [], T = [], lantern = [], andon = [];
      const warm = [1.0, 0.72, 0.38], red = [1.0, 0.45, 0.25], win = [0.95, 0.7, 0.42];
      const add = (x, y, z, size, t) => { P.push(x, y, z); S.push(size); T.push(...t); };
      // 店先：提灯（庇の下、赤っぽい）と行灯（足もと）。2階の窓明かり。間口の狭い店で吊り看板（端から 0.6m）と重なるときは、提灯を内へ寄せる（k）
      for (const f of D.buildings.features) {
        const p = f.properties; if (p.kind !== "machiya") continue;
        const q = f.geometry.coordinates[0].slice(0, 4).map((c) => E.toLocal(...c)), ix = q[3][0] - q[0][0], iz = q[3][1] - q[0][1], il = Math.hypot(ix, iz);
        const mx = (q[0][0] + q[1][0]) / 2, mz = (q[0][1] + q[1][1]) / 2, y0 = E.elevLocal(mx, mz), shop = p.facade === "mise" && ["main", "major"].includes(p.street_grade);
        if (shop && rnd() < 0.55) { const k = p.signs?.some((v) => v.type === "tsuri") && Math.abs(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) * 0.2 - 0.6) < 0.22 ? 0.35 : 0.2, u = rnd() < 0.5 ? k : 1 - k, x = q[0][0] + (q[1][0] - q[0][0]) * u - ix / il * 0.75, z = q[0][1] + (q[1][1] - q[0][1]) * u - iz / il * 0.75;
          add(x, y0 + 2.15, z, 2.4, red); lantern.push([x, y0 + 2.15, z]); }
        if (shop && rnd() < 0.3) { const x = mx - ix / il * 0.6, z = mz - iz / il * 0.6; if (!(p.trade === "茶屋" && E.Kaido?.semai?.(q[0], q[1]))) { add(x, y0 + 0.55, z, 1.8, warm); andon.push([x, y0, z]); } } // 狭い街道の茶屋は、同じ所に縁台があるので置かない
        if (p.stories !== "1" && rnd() < 0.25) add(mx - ix / il * 0.1, y0 + 4.0, mz - iz / il * 0.1, 3.0, win.map((v) => v * 0.6));
      }
      // 木戸（門の上）と自身番
      for (const f of D.facilities.features) {
        const [x, z] = E.toLocal(...f.geometry.coordinates), y = E.elevLocal(x, z);
        if (f.properties.kind === "kido") { // 町名の板（まん中）のわきに下げる（2026-12-24。前は板と重なっていた）
          const r = -(f.properties.bearing || 0) * Math.PI / 180, lx = x + 1.15 * Math.cos(r), lz = z - 1.15 * Math.sin(r); add(lx, y + 2.6, lz, 3.2, warm); lantern.push([lx, y + 2.62, lz]); }
        if (f.properties.kind === "sekisho") for (const q of E.Facilities?.akariSekisho?.(f) || []) { add(q[0], q[1] + 0.55, q[2], 2.6, warm); andon.push(q); } // 関所の番所の行灯
        if (f.properties.kind === "jishinban") { // 軒先の提灯と、部屋の中の行灯（facilities.js の位置。置くときは -bearing 回す）
          const r = -(f.properties.bearing || 0) * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r), at = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
          const [lx, lz] = at(-0.75, -1.65), [ix, iz] = at(0, -0.8); add(lx, y + 2.0, lz, 2.2, warm); add(ix, y + 1.1, iz, 2.6, warm);
        }
      }
      nStatic = S.length;
      // 人の提灯の分をあけておく
      for (let i = 0; i < MAXDYN; i++) { P.push(0, -999, 0); S.push(2.0); T.push(...warm); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute("size", new THREE.Float32BufferAttribute(S, 1));
      geo.setAttribute("tint", new THREE.Float32BufferAttribute(T, 3));
      mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
        uniforms: { tDepth: { value: null }, resolution: { value: new THREE.Vector2(1, 1) }, scale: { value: 500 }, on: { value: 0 }, useDepth: { value: 1 } } });
      pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
      this.scene.add(pts);
      // 提灯と行灯の本体（昼も見える。町の場に置く）
      const lg = new THREE.CylinderGeometry(0.16, 0.16, 0.42, 8), ag = new THREE.BoxGeometry(0.32, 0.55, 0.32).translate(0, 0.45, 0);
      const mk = (geo, list, color) => new E.InstancedChunks(geo, new THREE.MeshLambertMaterial({ color }), list.map((p) => new THREE.Matrix4().makeTranslation(...p)), { maxDist: 350 }); // 塊ごとに分けて、画面の外の塊と 350m より遠い塊は描かない（geo.js。4.6-06）
      bodies = new THREE.Group(); bodies.add(mk(lg, lantern, 0xd8c8a8), mk(ag, andon, 0xe6dcc6)); E.freeze(bodies);
      return { lights: nStatic, bodies };
    },
    // 夜の度合い（0＝昼〜1＝夜）
    setNight(v) { if (mat) mat.uniforms.on.value = v; },
    get night() { return mat ? mat.uniforms.on.value : 0; },
    // 人の持つ提灯の位置（[x,y,z] の配列）
    setCarried(list) {
      if (!pts) return;
      const p = pts.geometry.attributes.position;
      for (let i = 0; i < MAXDYN; i++) { const v = list[i]; p.setXYZ(nStatic + i, v ? v[0] : 0, v ? v[1] : -999, v ? v[2] : 0); }
      p.needsUpdate = true;
    },
    // 描く前に、奥行の画像・画面の大きさ・視野を合わせる（style.js から呼ぶ）
    prepare(depthTex, w, h, camera) {
      if (!mat) return false;
      mat.uniforms.tDepth.value = depthTex; mat.uniforms.useDepth.value = depthTex ? 1 : 0; mat.uniforms.resolution.value.set(w, h);
      mat.uniforms.scale.value = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
      mat.depthTest = !depthTex; // 奥行の画像がない（模型の見た目）ときは、ふつうに奥行で隠す
      return mat.uniforms.on.value > 0.01;
    },
  };
})();
