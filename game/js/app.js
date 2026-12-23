// BotArena screens: arena live duel, replay, leaderboard, version
// comparison, developer page (bot interface + JSON export/import).
import { BOTS, runDuel, runLeaderboard, compareVersions,
         exportDuelLogJson, importDuelLogJson } from "./engine.js";

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get("screen") || "arena",
  botA: params.get("a") || "Taktik v2",
  botB: params.get("b") || "Marge",
  seed: Number(params.get("seed") || 42),
  step: Number(params.get("step") || 18),
  playing: false, timer: null, imported: null,
};
const app = document.getElementById("app");
const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const botOptions = (sel) => Object.keys(BOTS).map((n) =>
  `<option ${n === sel ? "selected" : ""}>${esc(n)}</option>`).join("");

function controls() {
  return `<div class="controls">
    <div><label>Bot A (seat 1 first)</label>
      <select id="botA">${botOptions(state.botA)}</select></div>
    <div><label>Bot B</label>
      <select id="botB">${botOptions(state.botB)}</select></div>
    <div><label>Seed</label>
      <input id="seed" type="number" value="${state.seed}" style="width:110px"></div>
    <button class="btn" id="run">Run duel</button>
    <span class="seedhash">seed <b>${state.seed}</b> · log hash
      <b id="hash">…</b></span></div>`;
}

function bindControls() {
  const run = document.getElementById("run");
  if (!run) return;
  run.onclick = () => {
    state.botA = document.getElementById("botA").value;
    state.botB = document.getElementById("botB").value;
    state.seed = Number(document.getElementById("seed").value) || 0;
    state.step = 0; render();
  };
}

function scoreCards(log, step) {
  // Running totals for botA/botB up to step (rows are seat-labelled).
  let a = 0, b = 0, capA = 24, capB = 24;
  log.rows.slice(0, step).forEach((r) => {
    const aIsSeat1 = r.seat1 === log.botA;
    a += 0; // recomputed below from row scores per playing
    if (r.playing === 1) {
      a = r.score1; b = r.score2; capA = r.cap1; capB = r.cap2;
    } else {
      a = (log.rows[29]?.score1 ?? 0) + r.score2;
      b = (log.rows[29]?.score2 ?? 0) + r.score1;
      capA = r.cap2; capB = r.cap1;
    }
    void aIsSeat1;
  });
  const card = (name, score, cap, other) => `
    <div class="card ${score > other ? "win" : ""}">
      <h2>${esc(name)}</h2><div class="blurb">${esc(BOTS[name].blurb)}</div>
      <div class="big">${score} pts</div>
      <div>capacity left: <b>${cap} / 24</b></div>
      <div class="meter"><i style="width:${cap / 24 * 100}%"></i></div>
    </div>`;
  return `<div class="cards">${card(log.botA, a, capA, b)}
    ${card(log.botB, b, capB, a)}</div>`;
}

function rowsTable(log, step, showAll) {
  const rows = log.rows.map((r, i) => {
    const cls = i === step - 1 ? "current" : i >= step && !showAll ? "future" : "";
    const bid = (v) => v === null ? '<span class="pass">pass</span>' : v;
    return `<tr class="${cls}"><td>P${r.playing} #${r.n}</td>
      <td>${r.size} units</td><td>≤ ${r.ceiling}</td>
      <td>${esc(r.seat1)}: ${bid(r.bid1)}</td>
      <td>${esc(r.seat2)}: ${bid(r.bid2)}</td>
      <td class="winner">${r.winner ? esc(r.winner) : "—"}</td>
      <td class="reason">${esc(r.reason)}</td>
      <td>${r.cap1} / ${r.cap2}</td><td>${r.score1} – ${r.score2}</td></tr>`;
  }).join("");
  return `<table><tr><th>Order</th><th>Size</th><th>Ceiling</th>
    <th>Seat 1 bid</th><th>Seat 2 bid</th><th>Winner</th><th>Why</th>
    <th>Capacity</th><th>Score</th></tr>${rows}</table>`;
}

function duelScreen(replay) {
  const log = state.imported || runDuel(state.botA, state.botB, state.seed);
  state.step = Math.max(0, Math.min(60, state.step));
  const done = state.step >= 60;
  app.innerHTML = `<h1>${replay ? "Replay" : "Arena — live duel"}:
    ${esc(log.botA)} vs ${esc(log.botB)}</h1>${controls()}
    ${scoreCards(log, state.step)}
    <div class="controls">
      <button class="btn ghost" id="back">◀ Step back</button>
      <button class="btn" id="play">${state.playing ? "Pause" : "▶ Play"}</button>
      <button class="btn ghost" id="fwd">Step forward ▶</button>
      <button class="btn ghost" id="end">Jump to end</button>
      <span class="seedhash">order <b>${state.step} / 60</b>
      ${done ? `· final ${log.totalA} – ${log.totalB} ·
        <b>${esc(log.winner)}</b>` : ""}</span></div>
    <div class="progress"><i style="width:${state.step / 60 * 100}%"></i></div>
    ${rowsTable(log, state.step, replay)}`;
  document.getElementById("hash").textContent = log.hash;
  bindControls();
  const go = (d) => { state.step += d; render(); };
  document.getElementById("back").onclick = () => go(-1);
  document.getElementById("fwd").onclick = () => go(1);
  document.getElementById("end").onclick = () => { state.step = 60; render(); };
  document.getElementById("play").onclick = () => {
    state.playing = !state.playing;
    clearInterval(state.timer);
    if (state.playing) state.timer = setInterval(() => {
      if (state.step >= 60) { state.playing = false;
        clearInterval(state.timer); }
      else state.step++;
      render();
    }, 650);
    render();
  };
}

function leaderboardScreen() {
  const rows = runLeaderboard(state.seed).map((r, i) => `<tr>
    <td>${i + 1}. ${esc(r.name)}</td><td>${r.w}</td><td>${r.d}</td>
    <td>${r.l}</td><td><b>${r.pts}</b></td><td>${r.avg}</td>
    <td class="reason">${esc(BOTS[r.name].blurb)}</td></tr>`).join("");
  app.innerHTML = `<h1>Leaderboard — round-robin, both seat orders</h1>
    ${controls()}
    <p>Every pair duels on seed-derived order sequences (30 orders, played
    twice with seats swapped). League points: 3 per win, 1 per draw.</p>
    <table><tr><th>Bot</th><th>W</th><th>D</th><th>L</th><th>Points</th>
    <th>Avg score</th><th>Style</th></tr>${rows}</table>`;
  document.getElementById("hash").textContent =
    runDuel(state.botA, state.botB, state.seed).hash;
  bindControls();
}

function compareScreen() {
  const opponents = ["Sprint", "Marge", "Zufall-fix"];
  const results = compareVersions("Taktik", "Taktik v2", opponents, state.seed);
  const blocks = results.map((r) => `<div class="card">
    <h2>vs ${esc(r.opponent)} <small>(seed ${r.seed})</small></h2>
    <p>Taktik <b>${r.xScore}</b> – ${r.xOpp} &nbsp;→&nbsp;
       Taktik v2 <b>${r.yScore}</b> – ${r.yOpp} &nbsp;
       <span class="${r.delta >= 0 ? "delta-pos" : "delta-neg"}">
       Δ ${r.delta >= 0 ? "+" : ""}${r.delta}</span></p>
    <p>${r.changed.length} orders changed (bid or winner):</p>
    <table><tr><th>Order</th><th>Size</th><th>Ceiling</th>
    <th>Taktik</th><th>Taktik v2</th></tr>
    ${r.changed.slice(0, 8).map((c) => `<tr><td>P${c.playing} #${c.n}</td>
      <td>${c.size}</td><td>≤ ${c.ceiling}</td><td>${c.x}</td>
      <td>${c.y}</td></tr>`).join("")}</table></div>`).join("");
  app.innerHTML = `<h1>Version comparison — Taktik vs Taktik v2</h1>
    ${controls()}<p>Same three opponents, same seeds, identical order
    sequences: only the bot version changes.</p>
    <div class="grid2">${blocks}</div>`;
  document.getElementById("hash").textContent =
    runDuel(state.botA, state.botB, state.seed).hash;
  bindControls();
}

function developerScreen() {
  const log = runDuel(state.botA, state.botB, state.seed);
  app.innerHTML = `<h1>Developer page — write your own bot</h1>${controls()}
  <div class="grid2"><div class="card"><h2>Bot interface</h2>
  <p>A bot is a JavaScript function receiving the visible state and
  returning an integer bid or <code>null</code> to pass. A bid is valid
  only above cost (3 × size), at or below the ceiling, with enough
  capacity left. Lowest valid bid wins; seat 1 wins ties.</p>
  <pre>// game/js/engine.js — add to BOTS
MyBot: {
  blurb: "What it does",
  bid(state) {
    // state = { order, size, ceiling,
    //   capacity, ordersLeft, seat,
    //   score, opponentScore, seed }
    const cost = 3 * state.size;
    if (state.size &gt; state.capacity ||
        state.ceiling &lt;= cost) return null;
    return cost + 2; // or null to pass
  },
}</pre>
  <p>Determinism: no <code>Math.random()</code>, no clock. Use
  <code>seededRng(seed)</code> from the engine. Same seed + same bots =
  same duel log and same 12-hex log hash, shown on Arena and Replay.</p>
  </div><div class="card"><h2>Duel log JSON export / import</h2>
  <label>Export — ${esc(log.botA)} vs ${esc(log.botB)}, seed ${log.seed},
  hash ${log.hash}</label>
  <textarea id="exportBox" readonly>${esc(exportDuelLogJson(log))}</textarea>
  <label>Import a duel log to replay it</label>
  <textarea id="importBox" placeholder="Paste exported JSON here"></textarea>
  <button class="btn" id="importBtn">Import &amp; replay</button>
  <span id="importMsg"></span></div></div>`;
  document.getElementById("hash").textContent = log.hash;
  bindControls();
  document.getElementById("importBtn").onclick = () => {
    try {
      const { log: imported, hashMatches } = importDuelLogJson(
        document.getElementById("importBox").value);
      state.imported = imported; state.step = 60; state.screen = "replay";
      render();
      if (!hashMatches) alert("Imported, but hash does not match content.");
    } catch (e) {
      document.getElementById("importMsg").textContent = " " + e.message;
    }
  };
}

function render() {
  document.querySelectorAll("#tabs button").forEach((b) =>
    b.classList.toggle("active", b.dataset.screen === state.screen));
  if (state.screen === "arena") duelScreen(false);
  else if (state.screen === "replay") duelScreen(true);
  else if (state.screen === "leaderboard") leaderboardScreen();
  else if (state.screen === "compare") compareScreen();
  else developerScreen();
}
document.querySelectorAll("#tabs button").forEach((b) =>
  b.onclick = () => { state.screen = b.dataset.screen;
    clearInterval(state.timer); state.playing = false; render(); });
render();
