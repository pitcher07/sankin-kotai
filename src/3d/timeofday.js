// 時刻の変化（朝・昼・夕・夜）。時刻（0〜24時）から、日の向き・光の色と強さ・空の色・霞の色・全体の色味を決める。
// 色は時刻ごとの見本（KEYS）の間をなめらかにつなぐ。夕方の空は広重の夕景にならい、地平の朱から上の藍へぼかす。
// 色の見本は春分ごろ（日の出6時・日の入り18時）で作り、季節ごとの日の出・日の入りに合わせて時刻を伸び縮みさせて使う。
// 江戸の時刻（不定時法）も、日の出〜日の入りを6つ、日の入り〜日の出を6つに分けるので、同じ伸び縮みで呼び名が決まる。
(function () {
  const E = (window.EDO3D = window.EDO3D || {});
  const C = (h) => (window.THREE ? new THREE.Color(h) : h); // 道中図（src/dochu.html）は Three.js を読まずに、時刻の呼び名（label・koku）だけ使う
  // h：時刻、sun/sunI：日の光の色と強さ、sky/skyI/gnd：空からの光（上の色・強さ・地面の照り返し）、
  // top/low：空の上と地平の色、start：ぼかしの始まる高さ（画面の下0〜上1）、haze：霞の色、tint：全体の色味
  const KEYS = [
    { h: 0,    sun: 0x9fb0e0, sunI: 0.10, sky: 0x3a4a78, skyI: 0.22, gnd: 0x1e2230, top: 0x141d33, low: 0x2c3654, start: 0.40, haze: 0x2a3350, tint: 0x5a6890 },
    { h: 4.5,  sun: 0x9fb0e0, sunI: 0.10, sky: 0x3a4a78, skyI: 0.22, gnd: 0x1e2230, top: 0x141d33, low: 0x2c3654, start: 0.40, haze: 0x2a3350, tint: 0x5a6890 },
    { h: 5.5,  sun: 0xffa070, sunI: 0.22, sky: 0xb9a9c2, skyI: 0.34, gnd: 0x4a4048, top: 0x3d4c78, low: 0xf0b48e, start: 0.45, haze: 0xe6c2ae, tint: 0xd9c3c0 },
    { h: 7,    sun: 0xffe2b8, sunI: 0.50, sky: 0xfff1e0, skyI: 0.50, gnd: 0x6f6248, top: 0x3a5a80, low: 0xf2e2c8, start: 0.70, haze: 0xf0e2c8, tint: 0xfaf3ea },
    { h: 12,   sun: 0xfff1d6, sunI: 0.60, sky: 0xfff6e5, skyI: 0.55, gnd: 0x6f6248, top: 0x34557a, low: 0xefe4c9, start: 0.74, haze: 0xefe4c9, tint: 0xffffff },
    { h: 15.5, sun: 0xffe2b0, sunI: 0.58, sky: 0xfff0dc, skyI: 0.52, gnd: 0x6f6248, top: 0x34557a, low: 0xf2e0c0, start: 0.72, haze: 0xf0e0c4, tint: 0xfff6e8 },
    { h: 17.2, sun: 0xff9a5a, sunI: 0.50, sky: 0xf2c0a0, skyI: 0.42, gnd: 0x5a4434, top: 0x2f4a76, low: 0xe8743c, start: 0.42, haze: 0xeeaa7c, tint: 0xf4d2b4 },
    { h: 18.2, sun: 0xd2603a, sunI: 0.18, sky: 0x9a7c98, skyI: 0.34, gnd: 0x3a2e30, top: 0x26365e, low: 0xb4504a, start: 0.38, haze: 0x8a6070, tint: 0xb4949c },
    { h: 19.5, sun: 0x9fb0e0, sunI: 0.10, sky: 0x4a5684, skyI: 0.25, gnd: 0x22242e, top: 0x1a2440, low: 0x3c4466, start: 0.40, haze: 0x343c5a, tint: 0x6a7698 },
    { h: 24,   sun: 0x9fb0e0, sunI: 0.10, sky: 0x3a4a78, skyI: 0.22, gnd: 0x1e2230, top: 0x141d33, low: 0x2c3654, start: 0.40, haze: 0x2a3350, tint: 0x5a6890 },
  ].map((k) => Object.fromEntries(Object.entries(k).map(([n, v]) => [n, ["h", "sunI", "skyI", "start"].includes(n) ? v : C(v)])));

  // 江戸の時刻の呼び名（不定時法。春分ごろはおよそ2時間ごと）
  const KOKU = { 0: "暁九つ", 2: "暁八つ", 4: "暁七つ", 6: "明け六つ", 8: "朝五つ", 10: "昼四つ", 12: "昼九つ", 14: "昼八つ", 16: "夕七つ", 18: "暮れ六つ", 20: "夜五つ", 22: "夜四つ" };

  // 季節ごとの日の出・日の入り（江戸のおよその時刻）
  const DAY = { shogatsu: [6.85, 16.75], hina: [6.05, 17.85], haru: [5.8, 18.1], natsu: [4.6, 19.0], aki: [5.85, 17.6], fuyu: [6.75, 16.55] };
  // 実際の時刻 h を、春分ごろの時刻（日の出6時・日の入り18時）に直す
  const toEq = (h) => {
    const [rise, set] = DAY[E.Season?.current] || DAY.haru;
    if (h >= rise && h <= set) return 6 + ((h - rise) / (set - rise)) * 12;
    const n = h < rise ? h + 24 : h; return (18 + ((n - set) / (rise + 24 - set)) * 12) % 24;
  };

  E.TimeOfDay = {
    DAY,
    // 時刻 h の光と色
    at(h0) {
      const h = toEq(((h0 % 24) + 24) % 24);
      let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
      const a = KEYS[i], b = KEYS[i + 1], t = (h - a.h) / (b.h - a.h || 1), s = t * t * (3 - 2 * t);
      const k = {};
      for (const n of Object.keys(a)) k[n] = typeof a[n] === "number" ? a[n] + (b[n] - a[n]) * s : a[n].clone().lerp(b[n], s);
      // 日の向き：6時に東の地平、12時に南の空（高さ約55度）、18時に西の地平。夜は月明かり（南西の高い所）として扱う
      const day = h > 5.6 && h < 18.4, th = ((Math.min(Math.max(h, 6), 18) - 6) / 12) * Math.PI;
      k.dir = day ? new THREE.Vector3(Math.cos(th), Math.max(0.12, Math.sin(th) * 0.82), Math.sin(th) * 0.57 + 0.15).normalize()
                  : new THREE.Vector3(-0.4, 0.8, 0.45).normalize();
      return k;
    },
    // 刻（時の鐘の数）：九つ〜四つ
    koku(h) { const e = (Math.floor(toEq(h) / 2) * 2) % 24, name = KOKU[e]; return { name, n: { 0: 9, 2: 8, 4: 7, 6: 6, 8: 5, 10: 4, 12: 9, 14: 8, 16: 7, 18: 6, 20: 5, 22: 4 }[e] }; },
    // 時刻の呼び名（例：「暮れ六つ（およそ18時）」）
    label(h) {
      const e = (Math.floor(toEq(h) / 2) * 2) % 24, tm = Math.round((((h % 24) + 24) % 24) * 60), hh = Math.floor(tm / 60) % 24, mm = tm % 60; // 分に丸めてから分ける（前は「6時60分」と出た。9.5-02）
      return `${KOKU[e]}（${hh}時${mm ? String(mm).padStart(2, "0") + "分" : ""}ごろ）`;
    },
  };
})();
