// 確かめの歩き（4.6-05）：画面なしのブラウザで、歩くモードを数値で確かめる。
// URL の # に walktest=… を付けると、読み込んだあと、決めた点の列を順に歩かせ（コマの速さによらず 0.05 秒ずつ進める）、
// 足もとの高さ・1歩ごとの段差・止まった所（ぶつかって進めない）・町の出口の案内を記録して、ページの <pre id="walktest"> に JSON で書く。
// 道具 tools/walktest.mjs が、画面なしの Edge（--dump-dom）で開いて、この文字を受け取る。エラー（window.onerror）も同じ所に書く。
// 指定：walktest=点;点;…（点＝x_z。ローカル座標）。続けて ;run で走る。;enter=kamigata／edo で、前後の町から移ってきた所から歩き始める（1点目は使わない）
(function () {
  const E = window.EDO3D;
  const errors = [];
  window.addEventListener("error", (e) => errors.push(String(e.message || e.error) + (e.filename ? ` (${e.filename.split("/").pop()}:${e.lineno})` : "")));
  const out = (o) => { let el = document.getElementById("walktest"); if (!el) { el = document.createElement("pre"); el.id = "walktest"; el.hidden = true; document.body.appendChild(el); } el.textContent = JSON.stringify(o); document.title = "WALKTEST " + (o.ok ? "OK" : "NG"); };

  E.WalkTest = {
    run(spec) {
      const t0 = performance.now();
      try {
        const parts = spec.split(";"), run = parts.includes("run"), enter = (parts.find((v) => v.startsWith("enter=")) || "").slice(6);
        const pts = parts.filter((v) => /^-?[\d.]+_-?[\d.]+$/.test(v)).map((v) => v.split("_").map(Number));
        const W = E.Walk; W._test.opt.noPeople = true;
        let start = pts[0];
        if (enter) { if (!E.Travel.enter(enter)) return out({ ok: false, error: `enter=${enter} で立てなかった`, errors }); const p = W.position; start = [p[0], p[2]]; }
        else if (!W.enter(start, [pts[1][0] - start[0], pts[1][1] - start[1]])) return out({ ok: false, error: `始めの点 ${start} に立てない`, errors });
        const DT = 0.05, legs = [], prompts = new Map(); let total = 0;
        const travelText = () => { const b = document.getElementById("travel"); return b && !b.hidden ? (b.querySelector(".where")?.textContent || "") + "｜" + (b.querySelector(".msg")?.textContent || "") : null; };
        for (let i = enter ? 0 : 1; i < pts.length; i++) {
          const tgt = pts[i], leg = { to: tgt, dist: 0, time: 0, yMin: Infinity, yMax: -Infinity, maxStep: 0, stuck: null, reached: false };
          let p = W.position, from = [p[0], p[2]], lastY = W.groundY(...from), lastProg = 0, stall = 0, acc = 0;
          for (let k = 0; k < 6000; k++) { // 1区間あたり最長 300 秒
            p = W.position; const dx = tgt[0] - p[0], dz = tgt[1] - p[2], d = Math.hypot(dx, dz);
            if (d < 0.5) { leg.reached = true; break; }
            W._test.set(["f", ...(run ? ["run"] : [])], Math.atan2(-dx, -dz)); W.update(DT); E.Travel.update(true, W.position[0], W.position[2]);
            const q = W.position, step = Math.hypot(q[0] - p[0], q[2] - p[2]); leg.dist += step; leg.time += DT; acc += step;
            const gy = W.groundY(q[0], q[2]); leg.yMin = Math.min(leg.yMin, gy); leg.yMax = Math.max(leg.yMax, gy);
            if (acc >= 0.5) { const st = Math.abs(gy - lastY); if (st > leg.maxStep) { leg.maxStep = st; leg.maxStepAt = [+q[0].toFixed(1), +q[2].toFixed(1), +gy.toFixed(2)]; } lastY = gy; acc = 0; } // 0.5m ごとの足もとの高さの差（石段・段差）
            const tx = travelText(); if (tx && !prompts.has(tx)) prompts.set(tx, [+q[0].toFixed(1), +q[2].toFixed(1)]);
            const prog = Math.hypot(q[0] - from[0], q[2] - from[1]);
            if (prog > lastProg + 0.05) { lastProg = prog; stall = 0; } else if (++stall > 60) { leg.stuck = [+q[0].toFixed(1), +q[2].toFixed(1), +gy.toFixed(2)]; break; } // 3 秒進めなければ止まったとみなす
          }
          for (const k of ["dist", "time", "yMin", "yMax", "maxStep"]) leg[k] = +leg[k].toFixed(2);
          legs.push(leg); total += leg.dist; if (leg.stuck) break;
        }
        W._test.set([], W._test.yaw);
        const end = W.position;
        out({ ok: legs.every((l) => l.reached) && !errors.length, legs, total: +total.toFixed(1), end: end.map((v) => +v.toFixed(2)), prompts: [...prompts].map(([text, at]) => ({ text, at })), errors, ms: Math.round(performance.now() - t0) });
      } catch (e) { errors.push(String(e && e.stack || e)); out({ ok: false, error: "walktest の中でエラー", errors }); }
    },
    errors,
  };
})();
