// 町から前後の町へ移る（4.5-02 の2段目。設計は design/dochu.md）。
// 歩いて町の出口（見附・渡し場など。場面の一覧 data/scenes/index.js の exits）の外へ出ると、画面の上に「次の宿へ／前の宿へ」を出す。
// 押すか Enter キーで、道中図の早送り（dochu.html#tabi=…。道中がなければじかに）を通って次の場面（view3d.html?scene=…）を開き、その町の手前の出口の少し内側から、町の奥へ向いて歩き始める（#enter=kamigata／edo）。
// 時刻・季節・見た目は引き継ぐ。前後の町は、場面の一覧の並び（小田原からの km の順。最後が江戸の町）で決める。
(function () {
  const E = window.EDO3D, LIST = window.SCENE_INDEX || [];
  const KEY = window.EDO_SCENE || ""; // 江戸の町は ""
  const idx = LIST.findIndex((s) => s.key === KEY), me = LIST[idx];
  let box = null, exits = [], shown = null;

  const norm = (v) => { const n = Math.hypot(v[0], v[1]) || 1; return [v[0] / n, v[1] / n]; };
  // 出口を 3D の座標に直す：p＝出口の点、o＝外向き、near＝まわり何 m の内で案内を出すか（0 なら、線を外へ越えたら）
  function build() {
    if (!me?.exits) return [];
    const out = [];
    for (const side of ["kamigata", "edo"]) {
      const x = me.exits[side]; if (!x) continue;
      let p, o, near = x.near_m || 0;
      if (x.bridge) { // 江戸の町の日本橋：橋の上に立つと案内を出す。外向き＝今川橋から日本橋へ（南）
        const b = E.bridgeInfo[x.bridge], im = E.bridgeInfo["今川橋"]; if (!b || !im) continue;
        p = b.mid; o = norm([b.mid[0] - im.mid[0], b.mid[1] - im.mid[1]]); near = 16;
      } else { p = E.toLocal(...x.ll); const q = E.toLocal(...x.out); o = norm([q[0] - p[0], q[1] - p[1]]); }
      const target = LIST[idx + (side === "edo" ? 1 : -1)] || null;
      out.push({ side, p, o, near, x, target, armed: true });
    }
    return out;
  }
  // 東海道の宿の並び（箱根から西へ）。西の端の場面の「この先（○○宿・京の方）」に使う
  const NISHI = "箱根 三島 沼津 原 吉原 蒲原 由比 興津 江尻 府中 鞠子 岡部 藤枝 島田 金谷 日坂 掛川 袋井 見附 浜松 舞坂 新居 白須賀 二川 吉田 御油 赤坂 藤川 岡崎 池鯉鮒 鳴海 宮 桑名 四日市 石薬師 庄野 亀山 関 坂下 土山 水口 石部 草津 大津".split(" ");
  const nishiNoShuku = () => { const i = NISHI.findIndex((n) => LIST[idx]?.title === n + "宿"), n = i >= 0 && NISHI[i + 1]; return n ? n + "宿・" : ""; };
  const inZone = (ex, X, Z) => {
    const dx = X - ex.p[0], dz = Z - ex.p[1];
    if (ex.near) return Math.hypot(dx, dz) < ex.near;
    const s = dx * ex.o[0] + dz * ex.o[1], lat = Math.abs(-dx * ex.o[1] + dz * ex.o[0]);
    return s > 3 && s < 250 && lat < 45; // 出口の線を 3m 越えたら（道から大きく外れた所は数えない）
  };
  // 次の場面までの道中の長さ（km）
  const gapKm = (ex) => { const t = ex.target, tx = t?.exits?.[ex.side === "edo" ? "kamigata" : "edo"]; if (!tx) return null;
    return ex.side === "edo" ? tx.km - ex.x.km : ex.x.km - tx.km; };
  // 道中があれば（0.3km より長い）、道中図の早送り（dochu.html#tabi=…）を通って次の場面へ。続いている場面へはじかに移る
  const urlOf = (ex) => { const t = ex.target, h = +document.getElementById("time").value, side = ex.side === "edo" ? "kamigata" : "edo", g = gapKm(ex);
    if (g != null && g > 0.3) return "dochu.html#tabi=" + [KEY || "edo", t.key || "edo", side, h, E.Season.current, E.Style.mode].join(",");
    return "view3d.html" + (t.key ? "?scene=" + t.key : "") + "#enter=" + side + "," + E.Style.mode + ",t=" + h + ",s=" + E.Season.current; };
  function go() { if (!shown?.target) return; try { E.Walk.kind === "uma" ? sessionStorage.setItem("edo3d.uma", "1") : sessionStorage.removeItem("edo3d.uma"); } catch { /* 覚えられない環境では、次の町は歩きから */ } location.href = urlOf(shown); } // 馬で出たら、次の町でも馬（main.js。7.9-04）

  function show(ex) {
    if (shown === ex) return; shown = ex;
    if (!ex) { box.hidden = true; return; }
    const t = ex.target, g = gapKm(ex), word = ex.side === "edo" ? "次" : "前";
    box.querySelector(".where").textContent = ex.x.where || (ex.x.near_m || ex.x.bridge ? ex.x.label : ex.x.label + "を出ました"); // where：借りた見附（borrow）は「○○宿 上方見附」とだけ出す
    box.querySelector(".msg").textContent = t
      ? `${word}${t.kind === "宿場" ? "の宿" : ""}へ：${t.title}` + (g == null ? "" : g > 0.3 ? `（道中 約${g.toFixed(1)}km は、まだ 3D にしていません）` : "（そのまま続きます）")
      : ex.side === "kamigata" ? `この先（${nishiNoShuku()}京の方）は、まだ作っていません` : "この先は、まだ作っていません"; // 西のいちばん端の場面。次の宿の名は、宿の並びから（京都まで足していく。Phase 10）
    box.querySelector(".hint").textContent = ex.x.hint || "";
    box.querySelector(".go").hidden = !t;
    box.querySelector(".go").textContent = `${t ? t.title : ""}へ進む${window.EDO_DEV?.key("（Enter）") ?? "（Enter）"}`;
    box.hidden = false;
  }

  E.Travel = {
    // Godot へ書き出す出口（tools/godot/export_walk.js。6.6-04）：3D の座標の出口の点・外向き・案内を出す範囲と、案内の文
    get _exits() { return exits.map((ex) => ({ side: ex.side, p: ex.p, o: ex.o, near: ex.near, bridge: !!ex.x.bridge,
      where: ex.x.where || (ex.x.near_m || ex.x.bridge ? ex.x.label : ex.x.label + "を出ました"), hint: ex.x.hint || "" })); },
    init(el) {
      box = el; exits = build();
      box.querySelector(".go").addEventListener("click", go);
      box.querySelector(".map").href = "dochu.html#" + (KEY || "edo");
      window.addEventListener("keydown", (e) => { if (e.key === "Enter" && shown?.target && E.Walk.active) { e.preventDefault(); go(); } });
    },
    // 歩いているとき毎コマ呼ぶ。出口の外にいれば案内を出す。
    // 前後の町から移ってきた直後に出口の内にいたとき（日本橋の上に入ったときなど）は、一度その外へ出るまで出さない（enter で armed を下ろす）
    update(active, X, Z) {
      if (!box) return;
      if (!active) { show(null); return; }
      let hit = null;
      for (const ex of exits) { const z = inZone(ex, X, Z); if (!z) ex.armed = true; if (z && ex.armed) hit = ex; }
      show(hit);
    },
    // #enter=kamigata（上方の出口から入る）／edo：出口の少し内側に立ち、町の奥へ向いて歩き始める。立てなければ false
    enter(side) {
      const ex = exits.find((v) => v.side === side); if (!ex) return false;
      const back = ex.x.bridge ? [0] : ex.near ? [ex.near + 6, ex.near + 14, ex.near] : [15, 25, 8, 35];
      for (const d of back) for (const s of [0, 2, -2, 4, -4]) {
        const p = [ex.p[0] - ex.o[0] * d - ex.o[1] * s, ex.p[1] - ex.o[1] * d + ex.o[0] * s];
        if (E.Walk.enter(p, [-ex.o[0], -ex.o[1]])) { for (const v of exits) v.armed = !inZone(v, ...p); return true; }
      }
      return false;
    },
  };
})();
