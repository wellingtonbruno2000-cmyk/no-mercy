import { DECK_SIZE, maxHandsFor } from "./cards";

/**
 * Contador de pontos para jogar NO MERCY com baralho de verdade.
 * Segue as mesmas regras do jogo online: partida n = n cartas, palpites com a regra do último
 * (menos na 1ª partida, às cegas), 10 + palpite quando acerta, desempate às cegas entre os empatados.
 */

export interface CounterPlayer {
  id: string;
  name: string;
}

export type CounterStep = "BIDS" | "RESULTS";

export interface CounterHand {
  stage: "MAIN" | "TIEBREAK";
  /** Número da partida (ou do desempate). */
  number: number;
  /** Cartas na mão de cada um = rodadas da partida. */
  cards: number;
  dealerId: string;
  /** Ordem dos palpites (começa à esquerda de quem embaralhou). */
  participants: string[];
  bids: Record<string, number>;
  won: Record<string, number>;
  points: Record<string, number>;
}

export interface CounterCurrent {
  stage: "MAIN" | "TIEBREAK";
  number: number;
  cards: number;
  dealerSeat: number;
  participants: string[];
  bids: Record<string, number>;
  won: Record<string, number>;
  step: CounterStep;
}

export interface CounterState {
  v: 1;
  players: CounterPlayer[];
  /** Quem embaralha a partida 1 (posição na mesa). */
  startDealer: number;
  maxHands: number;
  hands: CounterHand[];
  tiebreaks: CounterHand[];
  current: CounterCurrent | null;
  championId: string | null;
  createdAt: number;
}

export class CounterError extends Error {}

/** Quantas partidas dá para jogar no máximo com o baralho de 55 cartas. */
export function counterMaxPossible(players: number): number {
  return Math.max(1, Math.floor(DECK_SIZE / Math.max(1, players)));
}

function orderFrom(
  players: CounterPlayer[],
  dealerSeat: number,
  ids: string[],
): string[] {
  const n = players.length;
  const out: string[] = [];
  for (let k = 1; k <= n; k++) {
    const p = players[(dealerSeat + k) % n];
    if (ids.includes(p.id)) out.push(p.id);
  }
  return out;
}

function mainHand(s: CounterState, number: number): CounterCurrent {
  const n = s.players.length;
  const dealerSeat = (s.startDealer + number - 1) % n;
  return {
    stage: "MAIN",
    number,
    cards: number,
    dealerSeat,
    participants: orderFrom(
      s.players,
      dealerSeat,
      s.players.map((p) => p.id),
    ),
    bids: {},
    won: {},
    step: "BIDS",
  };
}

function tiebreakHand(s: CounterState, tied: string[]): CounterCurrent {
  const n = s.players.length;
  const number = s.tiebreaks.length + 1;
  const dealerSeat = (s.startDealer + s.maxHands + number - 1) % n;
  return {
    stage: "TIEBREAK",
    number,
    cards: 1,
    dealerSeat,
    participants: orderFrom(s.players, dealerSeat, tied),
    bids: {},
    won: {},
    step: "BIDS",
  };
}

export function createCounter(
  names: string[],
  startDealer = 0,
  maxHands?: number,
): CounterState {
  const clean = names.map((x) => x.trim()).filter(Boolean);
  if (clean.length < 2)
    throw new CounterError("Coloque pelo menos 2 jogadores.");
  if (clean.length > 8) throw new CounterError("No máximo 8 jogadores.");
  const players = clean.map((name, i) => ({
    id: `p${i + 1}`,
    name: name.slice(0, 20),
  }));
  const limit = counterMaxPossible(players.length);
  const max = Math.min(
    limit,
    Math.max(1, Math.floor(maxHands ?? maxHandsFor(players.length))),
  );
  const s: CounterState = {
    v: 1,
    players,
    startDealer:
      ((startDealer % players.length) + players.length) % players.length,
    maxHands: max,
    hands: [],
    tiebreaks: [],
    current: null,
    championId: null,
    createdAt: Date.now(),
  };
  s.current = mainHand(s, 1);
  return s;
}

/** Valor que o último a palpitar não pode escolher (soma dos palpites = rodadas). Null = livre. */
export function counterForbidden(s: CounterState): number | null {
  const c = s.current;
  if (!c) return null;
  if (c.stage === "MAIN" && c.number === 1) return null; // 1ª partida às cegas: todos livres
  const last = c.participants[c.participants.length - 1];
  let sum = 0;
  for (const id of c.participants) if (id !== last) sum += c.bids[id] ?? 0;
  const f = c.cards - sum;
  return f >= 0 && f <= c.cards ? f : null;
}

export function counterBidSum(s: CounterState): number {
  const c = s.current;
  if (!c) return 0;
  return c.participants.reduce((a, id) => a + (c.bids[id] ?? 0), 0);
}

export function counterWonSum(s: CounterState): number {
  const c = s.current;
  if (!c) return 0;
  return c.participants.reduce((a, id) => a + (c.won[id] ?? 0), 0);
}

const copy = (s: CounterState): CounterState => JSON.parse(JSON.stringify(s));

export function counterSetBid(
  prev: CounterState,
  id: string,
  bid: number,
): CounterState {
  const s = copy(prev);
  const c = s.current;
  if (!c || c.step !== "BIDS" || !c.participants.includes(id)) return prev;
  c.bids[id] = Math.max(0, Math.min(c.cards, Math.round(bid)));
  return s;
}

export function counterConfirmBids(prev: CounterState): CounterState {
  const s = copy(prev);
  const c = s.current;
  if (!c || c.step !== "BIDS") return prev;
  const missing = c.participants.filter((id) => c.bids[id] === undefined);
  if (missing.length)
    throw new CounterError(
      "Falta o palpite de " +
        missing.map((id) => nameOf(s, id)).join(", ") +
        ".",
    );
  const f = counterForbidden(s);
  const last = c.participants[c.participants.length - 1];
  if (f !== null && c.bids[last] === f)
    throw new CounterError(
      `${nameOf(s, last)} é o último e não pode palpitar ${f} (a soma daria ${c.cards}).`,
    );
  c.step = "RESULTS";
  for (const id of c.participants) if (c.won[id] === undefined) c.won[id] = 0;
  return s;
}

export function counterBackToBids(prev: CounterState): CounterState {
  const s = copy(prev);
  if (s.current?.step === "RESULTS") s.current.step = "BIDS";
  return s;
}

export function counterSetWon(
  prev: CounterState,
  id: string,
  won: number,
): CounterState {
  const s = copy(prev);
  const c = s.current;
  if (!c || c.step !== "RESULTS" || !c.participants.includes(id)) return prev;
  c.won[id] = Math.max(0, Math.min(c.cards, Math.round(won)));
  return s;
}

export function counterScore(bid: number, won: number): number {
  return bid === won ? 10 + bid : 0;
}

export function counterTotals(s: CounterState): Record<string, number> {
  const t: Record<string, number> = {};
  for (const p of s.players) t[p.id] = 0;
  for (const h of s.hands)
    for (const id of h.participants) t[id] += h.points[id] ?? 0;
  return t;
}

function topTied(ids: string[], score: (id: string) => number): string[] {
  let best = -Infinity;
  for (const id of ids) best = Math.max(best, score(id));
  return ids.filter((id) => score(id) === best);
}

/** Fecha a partida: calcula os pontos e prepara a próxima (ou o desempate, ou o fim). */
export function counterConfirmResults(prev: CounterState): CounterState {
  const s = copy(prev);
  const c = s.current;
  if (!c || c.step !== "RESULTS") return prev;
  const sum = counterWonSum(s);
  if (sum !== c.cards)
    throw new CounterError(
      `A soma das rodadas vencidas tem que ser ${c.cards} (cada rodada tem um vencedor). Agora está ${sum}.`,
    );
  const points: Record<string, number> = {};
  for (const id of c.participants)
    points[id] = counterScore(c.bids[id], c.won[id] ?? 0);
  const rec: CounterHand = {
    stage: c.stage,
    number: c.number,
    cards: c.cards,
    dealerId: s.players[c.dealerSeat].id,
    participants: c.participants.slice(),
    bids: { ...c.bids },
    won: { ...c.won },
    points,
  };
  if (c.stage === "MAIN") {
    s.hands.push(rec);
    if (c.number < s.maxHands) {
      s.current = mainHand(s, c.number + 1);
      return s;
    }
    const totals = counterTotals(s);
    const tied = topTied(
      s.players.map((p) => p.id),
      (id) => totals[id],
    );
    if (tied.length === 1) {
      s.championId = tied[0];
      s.current = null;
    } else s.current = tiebreakHand(s, tied);
    return s;
  }
  s.tiebreaks.push(rec);
  const tied = topTied(c.participants, (id) => points[id]);
  if (tied.length === 1) {
    s.championId = tied[0];
    s.current = null;
  } else s.current = tiebreakHand(s, tied);
  return s;
}

/** Muda o total de partidas no meio do jogo (não pode ser menor que a partida atual). */
export function counterSetMaxHands(prev: CounterState, max: number): CounterState {
  const s = copy(prev);
  const c = s.current;
  if (!c || c.stage !== "MAIN") return prev;
  const limit = counterMaxPossible(s.players.length);
  s.maxHands = Math.max(c.number, Math.min(limit, Math.floor(max)));
  return s;
}

/** Encerra o jogo agora, contando só as partidas já fechadas (empate vai para o desempate). */
export function counterFinishNow(prev: CounterState): CounterState {
  const s = copy(prev);
  const c = s.current;
  if (!c || c.stage !== "MAIN") return prev;
  if (s.hands.length === 0)
    throw new CounterError("Feche pelo menos uma partida antes de encerrar.");
  s.maxHands = s.hands.length;
  const totals = counterTotals(s);
  const tied = topTied(
    s.players.map((p) => p.id),
    (id) => totals[id],
  );
  if (tied.length === 1) {
    s.championId = tied[0];
    s.current = null;
  } else s.current = tiebreakHand(s, tied);
  return s;
}

/** Desfaz a última partida fechada (volta para a tela de resultados dela). */
export function counterUndo(prev: CounterState): CounterState {
  const s = copy(prev);
  const fromTb = s.tiebreaks.length > 0;
  const rec = fromTb ? s.tiebreaks.pop() : s.hands.pop();
  if (!rec) {
    if (s.current?.step === "RESULTS") s.current.step = "BIDS";
    return s;
  }
  const n = s.players.length;
  const dealerSeat = s.players.findIndex((p) => p.id === rec.dealerId);
  s.current = {
    stage: rec.stage,
    number: rec.number,
    cards: rec.cards,
    dealerSeat: dealerSeat >= 0 ? dealerSeat : 0 % n,
    participants: rec.participants,
    bids: rec.bids,
    won: rec.won,
    step: "RESULTS",
  };
  s.championId = null;
  return s;
}

export function nameOf(s: CounterState, id: string): string {
  return s.players.find((p) => p.id === id)?.name ?? "?";
}

/** Classificação: maior pontuação primeiro; campeão (após desempate) sempre em 1º. */
export function counterRanking(
  s: CounterState,
): {
  id: string;
  name: string;
  total: number;
  position: number;
  hits: number;
}[] {
  const t = counterTotals(s);
  const hits: Record<string, number> = {};
  for (const p of s.players) hits[p.id] = 0;
  for (const h of s.hands)
    for (const id of h.participants) if (h.points[id] > 0) hits[id]++;
  const rows = s.players
    .map((p, seat) => ({
      id: p.id,
      name: p.name,
      total: t[p.id],
      seat,
      hits: hits[p.id],
    }))
    .sort((a, b) =>
      a.id === s.championId
        ? -1
        : b.id === s.championId
          ? 1
          : b.total - a.total || a.seat - b.seat,
    );
  const out: {
    id: string;
    name: string;
    total: number;
    position: number;
    hits: number;
  }[] = [];
  rows.forEach((r, i) => {
    let position = i + 1;
    const prevRow = out[i - 1];
    if (
      prevRow &&
      r.id !== s.championId &&
      prevRow.id !== s.championId &&
      prevRow.total === r.total
    )
      position = prevRow.position;
    out.push({
      id: r.id,
      name: r.name,
      total: r.total,
      position,
      hits: r.hits,
    });
  });
  return out;
}

export function isCounterState(x: unknown): x is CounterState {
  const s = x as CounterState;
  return (
    !!s &&
    s.v === 1 &&
    Array.isArray(s.players) &&
    Array.isArray(s.hands) &&
    Array.isArray(s.tiebreaks)
  );
}
