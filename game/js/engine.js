// BotArena engine: deterministic sealed-bid delivery duels.
// A duel is 30 orders (size 1-5, ceiling 8-28), each bot starts a playing
// with 24 capacity, cost is 3 points per unit, lowest valid bid wins,
// seat 1 wins ties, winner spends capacity and earns bid minus cost.
// The same order sequence is played twice with seats swapped.

export function seededRng(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rng = seededRng(seed);
  const orders = [];
  for (let i = 0; i < 30; i++) {
    const size = 1 + Math.floor(rng() * 5);
    const ceiling = 8 + Math.floor(rng() * 21);
    orders.push({ n: i + 1, size, ceiling });
  }
  return orders;
}

export function hashDuelLog(log) {
  const text = JSON.stringify(log);
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 0x01000193);
    h2 = Math.imul(h2 ^ text.charCodeAt(i), 0x85ebca6b);
  }
  return ((h1 >>> 0).toString(16).padStart(8, "0") +
          (h2 >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
}

// Bot interface: bid(visibleState) -> integer bid or null to pass.
// visibleState = {order, size, ceiling, capacity, ordersLeft, seat, score,
//                 opponentScore, seed}
function clampBid(state, bid) {
  const cost = 3 * state.size;
  if (state.size > state.capacity || state.ceiling <= cost) return null;
  return Math.max(cost + 1, Math.min(state.ceiling, Math.round(bid)));
}

export const BOTS = {
  Sprint: {
    blurb: "Bids low to win volume; burns capacity early.",
    bid(s) { return clampBid(s, 3 * s.size + 1 + (s.ceiling > 20 ? 1 : 0)); },
  },
  Marge: {
    blurb: "Bids for margin; demands most of the ceiling spread.",
    bid(s) {
      const cost = 3 * s.size;
      if (s.ceiling - cost < 4) return null;
      return clampBid(s, cost + (s.ceiling - cost) * 0.72);
    },
  },
  Taktik: {
    blurb: "Adapts to remaining capacity and orders left.",
    bid(s) {
      const cost = 3 * s.size;
      const scarcity = Math.min(1, Math.max(0,
        1 - s.capacity / (3 * s.ordersLeft)));
      if (s.ceiling - cost <= 2 && scarcity > 0.35) return null;
      return clampBid(s, cost + Math.max(1,
        (s.ceiling - cost) * (0.22 + 0.45 * scarcity)));
    },
  },
  "Taktik v2": {
    blurb: "Taktik tuned: value-density filter, margin-first, seat-aware.",
    bid(s) {
      const cost = 3 * s.size;
      const density = (s.ceiling - cost) / s.size; // profit per unit
      // Capacity is the scarce resource (90 units demanded, 24 held):
      // skip thin orders early, demand most of the margin on rich ones.
      if (density < 2.2 && s.ordersLeft > 7) return null;
      if (s.ceiling - cost <= 2 && s.ordersLeft > 5) return null;
      let bid = cost + Math.max(1, (s.ceiling - cost) * 0.62);
      if (s.seat === 2) bid -= 1; // seat 2 loses ties, win outright
      if (s.ordersLeft <= 4) bid = cost + Math.max(1,
        (s.ceiling - cost) * 0.4); // spend leftover capacity
      return clampBid(s, bid);
    },
  },
  "Zufall-fix": {
    blurb: "Seeded pseudo-random; same seed, same bids.",
    bid(s) {
      const rng = seededRng(s.seed * 7919 + s.order * 131 + s.seat);
      const cost = 3 * s.size;
      if (rng() < 0.15) return null;
      return clampBid(s, cost + 1 + rng() * (s.ceiling - cost - 1));
    },
  },
};

function playOnce(orders, seat1Name, seat2Name, seed, playing) {
  const bots = [BOTS[seat1Name], BOTS[seat2Name]];
  const names = [seat1Name, seat2Name];
  const capacity = [24, 24];
  const score = [0, 0];
  const rows = [];
  for (const order of orders) {
    const bids = [null, null];
    for (let seat = 0; seat < 2; seat++) {
      const state = {
        order: order.n, size: order.size, ceiling: order.ceiling,
        capacity: capacity[seat], ordersLeft: 31 - order.n,
        seat: seat + 1, score: score[seat],
        opponentScore: score[1 - seat], seed,
      };
      const raw = bots[seat].bid(state);
      const cost = 3 * order.size;
      bids[seat] = (Number.isInteger(raw) && raw > cost &&
        raw <= order.ceiling && order.size <= capacity[seat]) ? raw : null;
    }
    let winner = -1;
    if (bids[0] !== null && bids[1] !== null)
      winner = bids[0] <= bids[1] ? 0 : 1; // seat 1 wins ties
    else if (bids[0] !== null) winner = 0;
    else if (bids[1] !== null) winner = 1;
    let reason;
    if (winner === -1) reason = "no valid bid — order unfilled";
    else if (bids[1 - winner] === null)
      reason = names[winner] + " only valid bid";
    else if (bids[0] === bids[1])
      reason = "equal bids — seat 1 priority";
    else reason = names[winner] + " bid lower by " +
      Math.abs(bids[0] - bids[1]);
    if (winner >= 0) {
      capacity[winner] -= order.size;
      score[winner] += bids[winner] - 3 * order.size;
    }
    rows.push({
      playing, n: order.n, size: order.size, ceiling: order.ceiling,
      seat1: names[0], seat2: names[1], bid1: bids[0], bid2: bids[1],
      winner: winner === -1 ? null : names[winner], reason,
      cap1: capacity[0], cap2: capacity[1],
      score1: score[0], score2: score[1],
    });
  }
  return { rows, score, capacity };
}

export function runDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const first = playOnce(orders, botA, botB, seed, 1);
  const second = playOnce(orders, botB, botA, seed, 2); // seats swapped
  const totalA = first.score[0] + second.score[1];
  const totalB = first.score[1] + second.score[0];
  const log = {
    game: "BotArena", version: 1, seed, botA, botB,
    seatPriority: "seat 1 wins equal bids",
    orders, rows: [...first.rows, ...second.rows],
    totalA, totalB,
    winner: totalA === totalB ? "draw" : totalA > totalB ? botA : botB,
  };
  log.hash = hashDuelLog({ ...log, hash: undefined });
  return log;
}

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.game !== "BotArena" || !Array.isArray(log.rows) ||
      typeof log.seed !== "number")
    throw new Error("not a BotArena duel log");
  const recomputed = hashDuelLog({ ...log, hash: undefined });
  return { log, hashMatches: recomputed === log.hash };
}

export function runLeaderboard(seed) {
  const names = Object.keys(BOTS);
  const table = new Map(names.map((n) => [n,
    { name: n, w: 0, d: 0, l: 0, pts: 0, score: 0, duels: 0 }]));
  for (let i = 0; i < names.length; i++)
    for (let j = i + 1; j < names.length; j++) {
      const log = runDuel(names[i], names[j], seed + i * 100 + j);
      const a = table.get(names[i]), b = table.get(names[j]);
      a.duels++; b.duels++;
      a.score += log.totalA; b.score += log.totalB;
      if (log.winner === "draw") { a.d++; b.d++; a.pts++; b.pts++; }
      else if (log.winner === names[i]) { a.w++; b.l++; a.pts += 3; }
      else { b.w++; a.l++; b.pts += 3; }
    }
  return [...table.values()]
    .map((r) => ({ ...r, avg: (r.score / r.duels).toFixed(1) }))
    .sort((x, y) => y.pts - x.pts || y.avg - x.avg);
}

export function compareVersions(versionX, versionY, opponents, seed) {
  const results = [];
  for (const opp of opponents) {
    const x = runDuel(versionX, opp, seed);
    const y = runDuel(versionY, opp, seed);
    const changed = [];
    for (let i = 0; i < x.rows.length; i++) {
      const a = x.rows[i], b = y.rows[i];
      const aWin = a.winner === versionX, bWin = b.winner === versionY;
      const aBid = a.seat1 === versionX ? a.bid1 : a.bid2;
      const bBid = b.seat1 === versionY ? b.bid1 : b.bid2;
      if (aWin !== bWin || aBid !== bBid)
        changed.push({ playing: a.playing, n: a.n, size: a.size,
          ceiling: a.ceiling,
          x: aWin ? "won" : "lost/passed", y: bWin ? "won" : "lost/passed" });
    }
    results.push({ opponent: opp, seed,
      xScore: x.totalA, yScore: y.totalA, xOpp: x.totalB, yOpp: y.totalB,
      delta: y.totalA - x.totalA, changed });
  }
  return results;
}
