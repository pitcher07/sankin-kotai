// 絵の細かさの加減と、絵が止まったときの札（7.5-01。PC は 7.9-07 から）
// ・絵の細かさ（画面の 1 点をいくつの点で描くか）を、毎秒の枚数を見て自分で加減する
//   はじめ：スマホ・タブレットは 1.5、PC は画面そのものの細かさ（2 まで）
//   遅い（スマホは毎秒 24 枚、PC は 32 枚より少ない）と 1 段粗く、速い（毎秒 50 枚より多い）と 1 段細かくする
//   粗くしても速くならないとき（描く点の多さではなく、計算の量で遅いとき）は、もとの細かさに戻して、それより粗くしない
//   いちばん粗くて、スマホは 0.75、PC は 1（画面の拡大が 100% の PC は 0.75）
//   決まった細かさは、同じタブのあいだ覚えておく（町を移るたびに、細かいところから下げ直さない）
// ・絵が止まったとき（スマホがメモリーを取り返したとき）は、読み込み直す札を出す
// ・URL の末尾：,lq で細かさ 1 のまま・,hq で加減しない。PC の画面なしの確かめ（撮影など）でも加減しない（,jido でする）
(function () {
  const E = window.EDO3D, LIGHT = !!window.EDO_DEV?.light, H = location.hash;
  const STEPS = [0.75, 1, 1.25, 1.5, 2], SPAN = 2.5; // 細かさの段と、1 回に数える秒数
  const OFF = /,(lq|hq)\b/.test(H) || (!LIGHT && /Headless/.test(navigator.userAgent) && !/,jido\b/.test(H)), OSOI = LIGHT ? 24 : 32;
  let renderer, i = LIGHT ? 3 : 4, n = 0, t = 0, slow = 0, fast = 0, floor = 0, top = STEPS.length - 1, best = top, trial = null, wait = 0;
  let mae = null; if (!OFF) try { mae = JSON.parse(sessionStorage.getItem("edo3d.komakasa")); } catch {} // 前の町で決まった細かさ { i, top }
  if (mae && mae.i >= 0 && mae.i < i) i = mae.i; else mae = null;
  const cap = () => window.devicePixelRatio || 1;
  const oboeru = () => { try { sessionStorage.setItem("edo3d.komakasa", JSON.stringify({ i, top })); } catch {} };
  // 細かさを変える：画面の板はそのままで、中で描く絵だけを小さくする（style.js の koma）。画面の板より細かくするときだけ、板を作り直す（少し止まる。速いときにしか起きない）
  const put = (k) => { i = k; wait = 1; const r = Math.min(STEPS[i], cap()), ita = renderer.getPixelRatio();
    if (r > ita + 0.01) { const s = renderer.getSize(new THREE.Vector2()); renderer.setDrawingBufferSize(s.x, s.y, r); E.Style.koma = 1; E.Style.resize(); } else E.Style.koma = r / ita;
    oboeru(); };

  E.Karuku = {
    light: LIGHT,
    first: () => Math.min(/,lq\b/.test(H) ? 1 : STEPS[i], cap()), // はじめの細かさ
    init(r) {
      renderer = r; if (/,lq\b/.test(H)) i = 1;
      while (i > 0 && STEPS[i - 1] >= cap()) i--;
      while (top > 0 && STEPS[top - 1] >= cap()) top--; // 画面そのものの細かさより上にはしない
      best = top; if (!LIGHT && cap() > 1) floor = Math.min(1, i); if (mae) top = Math.max(i, Math.min(top, mae.top));
      r.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault();
        const d = document.createElement("div"); d.id = "tomatta"; d.innerHTML = `<p>絵が止まりました。${LIGHT ? "スマホ" : "この機械"}のメモリーが足りなくなったようです。</p><button>読み込み直す</button>`;
        d.querySelector("button").addEventListener("click", () => location.reload()); document.body.append(d); });
    },
    get state() { return { ratio: Math.min(STEPS[i], cap()), floor: STEPS[floor], top: STEPS[top], off: OFF }; }, // 確かめ用
    // 毎コマ。busy：町を読み込んでいるあいだ（家を作る手間で遅くなるので、毎秒 12 枚より少ないときだけ遅いと数え、細かくはしない）
    tick(dt, busy) {
      if (OFF) return;
      if (document.hidden || dt > 4) { n = 0; t = 0; return; } // ほかの画面を見ていたとき
      if (wait > 0) { wait -= dt; n = 0; t = 0; return; } // 変えた直後の 1 秒は数えない（画面を作り直す間の遅さを、遅いと数えないため）
      n++; t += dt; if (t < SPAN || n < 3) return;
      const fps = n / t; n = 0; t = 0;
      if (trial !== null) { const ok = fps > trial * 1.12; trial = null; if (!ok) { floor = top = i + 1; put(floor); slow = 0; return; } }
      slow = fps < (busy ? 12 : OSOI) ? slow + 1 : 0; fast = fps > 50 && !busy ? fast + 1 : 0;
      if (slow >= 2 && i > floor) { slow = 0; top = Math.max(i - 1, 0); trial = fps; put(i - 1); }
      else if (fast >= 3 && i < top) { fast = 0; put(i + 1); }
      else if (fast >= 24 && top < best) { fast = 0; top++; oboeru(); } // 1 分ずっと速ければ、もう 1 段細かくしてみる（ほかのソフトで一時だけ遅かったとき）
    },
  };
})();
