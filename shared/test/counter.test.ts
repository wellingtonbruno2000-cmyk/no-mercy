import { describe, expect, it } from "vitest";
import {
  CounterError,
  counterConfirmBids,
  counterConfirmResults,
  counterFinishNow,
  counterForbidden,
  counterSetMaxHands,
  counterRanking,
  counterSetBid,
  counterSetWon,
  counterTotals,
  counterUndo,
  createCounter,
  type CounterState,
} from "../src/counter";

/** Joga uma partida inteira: palpites e rodadas vencidas por id. */
function play(s: CounterState, bids: number[], won: number[]): CounterState {
  const ids = s.current!.participants;
  ids.forEach((id, i) => (s = counterSetBid(s, id, bids[i])));
  s = counterConfirmBids(s);
  ids.forEach((id, i) => (s = counterSetWon(s, id, won[i])));
  return counterConfirmResults(s);
}

describe("contador de pontos (vida real)", () => {
  it("cria com limite de 12 partidas e ordem a partir da esquerda de quem embaralha", () => {
    const s = createCounter(["Ana", "Bia", "Caio"], 0);
    expect(s.maxHands).toBe(12);
    expect(s.current!.cards).toBe(1);
    expect(s.current!.participants).toEqual(["p2", "p3", "p1"]);
    expect(createCounter(["a", "b", "c", "d", "e", "f"]).maxHands).toBe(9);
  });

  it("1ª partida sem regra do último; nas outras o último não pode fechar a soma", () => {
    let s = createCounter(["A", "B"], 0);
    expect(counterForbidden(s)).toBeNull();
    s = play(s, [1, 0], [1, 0]);
    expect(s.current!.number).toBe(2);
    // partida 2: embaralha B, começa A; último é B
    expect(s.current!.participants).toEqual(["p1", "p2"]);
    s = counterSetBid(s, "p1", 1);
    expect(counterForbidden(s)).toBe(1);
    s = counterSetBid(s, "p2", 1);
    expect(() => counterConfirmBids(s)).toThrow(CounterError);
  });

  it("pontua 10 + palpite quando acerta, 0 quando erra, e exige soma das rodadas = cartas", () => {
    let s = createCounter(["A", "B"], 0);
    s = play(s, [1, 1], [1, 0]); // p2 acerta 1? participants [p2,p1]: p2 palpite 1 venceu 1, p1 palpite 1 venceu 0
    expect(counterTotals(s)).toEqual({ p1: 0, p2: 11 });
    let t = s;
    t.current!.participants.forEach((id) => (t = counterSetBid(t, id, 0)));
    t = counterConfirmBids(t);
    t = counterSetWon(t, "p1", 1);
    expect(() => counterConfirmResults(t)).toThrow(/soma/);
  });

  it("desfazer volta para os resultados da última partida", () => {
    let s = createCounter(["A", "B"], 0);
    s = play(s, [0, 1], [0, 1]);
    const u = counterUndo(s);
    expect(u.hands).toHaveLength(0);
    expect(u.current!.number).toBe(1);
    expect(u.current!.step).toBe("RESULTS");
  });

  it("empate no fim vai para desempate às cegas até ter um campeão", () => {
    let s = createCounter(["A", "B"], 0, 1);
    s = play(s, [0, 1], [0, 1]); // os dois acertam: 10 e 11 -> sem empate
    expect(s.championId).toBe("p1");
    let e = createCounter(["A", "B"], 0, 1);
    e = play(e, [1, 1], [1, 0]); // p2: 1/1 = 11; p1: 1/0 = 0
    expect(e.championId).toBe("p2");
    let tie = createCounter(["A", "B", "C"], 0, 1);
    // participants [p2,p3,p1]: todos erram -> empate triplo em 0
    tie = play(tie, [1, 1, 1], [1, 0, 0]);
    expect(counterTotals(tie)).toEqual({ p1: 0, p2: 11, p3: 0 });
    expect(tie.championId).toBe("p2");
    let t3 = createCounter(["A", "B"], 0, 1);
    t3 = play(t3, [1, 0], [0, 1]); // ambos erram -> 0 x 0
    expect(t3.current!.stage).toBe("TIEBREAK");
    expect(t3.current!.cards).toBe(1);
    t3 = play(t3, [0, 0], [1, 0]);
    const champ = t3.championId!;
    expect(champ).toBeTruthy();
    expect(counterRanking(t3)[0].id).toBe(champ);
  });

  it("dá para mudar o total de partidas e encerrar antes", () => {
    let s = createCounter(["A", "B"], 0, 5);
    expect(() => counterFinishNow(s)).toThrow(CounterError);
    s = play(s, [1, 0], [1, 0]); // p2 (primeiro) acerta 1 -> 11
    s = counterSetMaxHands(s, 1);
    expect(s.maxHands).toBe(2); // não pode ficar abaixo da partida atual
    s = counterSetMaxHands(s, 20);
    expect(s.maxHands).toBe(20);
    s = counterSetMaxHands(s, 99);
    expect(s.maxHands).toBe(27); // 55 cartas / 2 jogadores
    s = counterFinishNow(s);
    expect(s.maxHands).toBe(1);
    expect(s.current).toBeNull();
    expect(s.championId).toBe("p2");
  });
});
