import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Flag,
  EyeOff,
  Minus,
  Plus,
  RotateCcw,
  Trophy,
  Undo2,
  UserPlus,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  CounterError,
  counterBackToBids,
  counterBidSum,
  counterConfirmBids,
  counterConfirmResults,
  counterFinishNow,
  counterForbidden,
  counterMaxPossible,
  counterRanking,
  counterScore,
  counterSetBid,
  counterSetMaxHands,
  counterSetWon,
  counterUndo,
  counterWonSum,
  createCounter,
  isCounterState,
  maxHandsFor,
  nameOf,
  type CounterState,
} from "@nomercy/shared";
import { toast } from "../lib/store";
import { sfx } from "../lib/audio";
import { Logo } from "./Logo";

const KEY = "nomercy:counter";
const NAMES_KEY = "nomercy:counter-names";

function load(): CounterState | null {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return isCounterState(x) ? x : null;
  } catch {
    return null;
  }
}

function save(s: CounterState | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* sem armazenamento: segue só na memória */
  }
}

function loadNames(): string[] {
  try {
    const x = JSON.parse(localStorage.getItem(NAMES_KEY) ?? "null");
    if (Array.isArray(x) && x.length >= 2) return x.map(String).slice(0, 8);
  } catch {
    /* ignora */
  }
  return ["", "", "", ""];
}

/** Mantém a tela do celular acesa enquanto a contagem está aberta. */
function useWakeLock() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: {
        request: (t: "screen") => Promise<{ release: () => Promise<void> }>;
      };
    };
    const get = () => {
      if (document.visibilityState === "visible" && nav.wakeLock)
        nav.wakeLock
          .request("screen")
          .then((l) => (lock = l))
          .catch(() => undefined);
    };
    get();
    document.addEventListener("visibilitychange", get);
    return () => {
      document.removeEventListener("visibilitychange", get);
      void lock?.release().catch(() => undefined);
    };
  }, []);
}

/** Contador de pontos para jogar NO MERCY com baralho de verdade. */
export function Counter({ onExit }: { onExit: () => void }) {
  const [s, setS] = useState<CounterState | null>(() => load());
  useWakeLock();
  useEffect(() => save(s), [s]);

  const apply = (
    fn: (x: CounterState) => CounterState,
    sound?: Parameters<typeof sfx>[0],
  ) => {
    if (!s) return;
    try {
      setS(fn(s));
      if (sound) sfx(sound);
    } catch (e) {
      if (e instanceof CounterError) toast(e.message);
      else throw e;
    }
  };

  const reset = () => {
    if (
      s &&
      (s.hands.length > 0 || s.championId) &&
      !confirm("Começar uma nova contagem? A atual será apagada.")
    )
      return;
    setS(null);
  };

  return (
    <div className="relative min-h-full bg-[radial-gradient(ellipse_at_top,#3a2215_0%,#160d08_60%,#0b0705_100%)] px-3 pb-10 pt-3 sm:px-4">
      <header className="mx-auto flex max-w-2xl items-center gap-2 pb-3">
        <button
          className="btn-ghost !px-3 !py-2"
          onClick={onExit}
          aria-label="Voltar"
          data-testid="counter-exit"
        >
          <ArrowLeft size={18} />
        </button>
        <Logo size="sm" />
        <span className="chip hidden bg-gold/15 text-gold ring-1 ring-gold/30 sm:inline-flex">
          <Calculator size={12} /> Contador de pontos
        </span>
        <span className="flex-1" />
        {s && (
          <button
            className="btn-ghost !px-3 !py-2 text-sm"
            onClick={reset}
            data-testid="counter-new"
          >
            <RotateCcw size={16} /> Novo
          </button>
        )}
      </header>
      <main className="mx-auto max-w-2xl space-y-4">
        {!s ? (
          <Setup onStart={(st) => setS(st)} />
        ) : (
          <>
            {s.current ? (
              <HandPanel s={s} apply={apply} />
            ) : (
              <Champion s={s} onAgain={() => setS(rematch(s))} />
            )}
            {s.current ? (
              <Scoreboard s={s} apply={apply} />
            ) : (
              <button
                className="btn-ghost w-full !py-2 text-sm"
                onClick={() => apply(counterUndo)}
                data-testid="counter-undo"
              >
                <Undo2 size={16} /> Desfazer última partida
              </button>
            )}
            <History s={s} defaultOpen={!s.current} />
          </>
        )}
      </main>
    </div>
  );
}

function rematch(s: CounterState): CounterState {
  return createCounter(
    s.players.map((p) => p.name),
    (s.startDealer + 1) % s.players.length,
    s.maxHands,
  );
}

// ---------------------------------------------------------------- Configuração

function Setup({ onStart }: { onStart: (s: CounterState) => void }) {
  const [names, setNames] = useState<string[]>(loadNames);
  const [dealer, setDealer] = useState(0);
  const filled = names.map((n) => n.trim()).filter(Boolean);
  const n = filled.length;
  const [hands, setHands] = useState<number | null>(null);
  const maxPossible = counterMaxPossible(Math.max(2, n));
  const handsValue = Math.min(
    maxPossible,
    hands ?? maxHandsFor(Math.max(2, n)),
  );
  const dealerIdx = Math.min(dealer, Math.max(0, n - 1));

  const setName = (i: number, v: string) =>
    setNames((cur) => cur.map((x, j) => (j === i ? v : x)));
  const move = (i: number, d: number) =>
    setNames((cur) => {
      const j = i + d;
      if (j < 0 || j >= cur.length) return cur;
      const c = cur.slice();
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });

  const start = () => {
    try {
      try {
        localStorage.setItem(NAMES_KEY, JSON.stringify(filled));
      } catch {
        /* ignora */
      }
      onStart(createCounter(filled, dealerIdx, handsValue));
      sfx("shuffle");
    } catch (e) {
      if (e instanceof CounterError) toast(e.message);
      else throw e;
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="panel space-y-5 p-4 sm:p-5"
      data-testid="counter-setup"
    >
      <div>
        <h1 className="font-display text-2xl text-white">
          Jogo com baralho de verdade
        </h1>
        <p className="mt-1 text-sm text-mist/70">
          Anote os palpites e as rodadas de cada partida, e o contador soma os
          pontos com as regras do NO MERCY: regra do último, 1ª partida às cegas
          e desempate.
        </p>
      </div>

      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-widest text-mist/60">
          Jogadores, na ordem da mesa (sentido horário)
        </p>
        <div className="space-y-2">
          {names.map((nm, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-5 text-center font-display text-sm text-gold/80">
                {i + 1}
              </span>
              <input
                className="input !py-2.5 !text-base"
                value={nm}
                maxLength={20}
                placeholder={`Jogador ${i + 1}`}
                onChange={(e) => setName(i, e.target.value)}
                data-testid={`counter-name-${i}`}
              />
              <div className="flex flex-col">
                <button
                  className="rounded p-0.5 text-mist/60 hover:text-white disabled:opacity-20"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                  aria-label="Subir"
                >
                  <ArrowUp size={14} />
                </button>
                <button
                  className="rounded p-0.5 text-mist/60 hover:text-white disabled:opacity-20"
                  disabled={i === names.length - 1}
                  onClick={() => move(i, 1)}
                  aria-label="Descer"
                >
                  <ArrowDown size={14} />
                </button>
              </div>
              <button
                className="rounded-xl p-2 text-mist/50 hover:bg-white/5 hover:text-rose-300 disabled:opacity-20"
                disabled={names.length <= 2}
                onClick={() => setNames((cur) => cur.filter((_, j) => j !== i))}
                aria-label="Remover"
              >
                <X size={18} />
              </button>
            </div>
          ))}
        </div>
        {names.length < 8 && (
          <button
            className="btn-ghost mt-2 w-full !py-2 text-sm"
            onClick={() => setNames((c) => [...c, ""])}
            data-testid="counter-add"
          >
            <UserPlus size={16} /> Adicionar jogador
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-mist/60">
            Quem embaralha primeiro
          </span>
          <select
            className="input !py-2.5 !text-base"
            value={dealerIdx}
            onChange={(e) => setDealer(Number(e.target.value))}
            disabled={n < 2}
          >
            {filled.map((nm, i) => (
              <option key={i} value={i} className="bg-[#1d130c]">
                {nm}
              </option>
            ))}
          </select>
        </label>
        <div>
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-mist/60">
            Até quantas partidas?
          </span>
          <Stepper
            value={handsValue}
            min={1}
            max={maxPossible}
            onChange={setHands}
            testid="counter-hands"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[3, 5, 7, 10, 12, maxPossible]
              .filter((v, i, a) => v <= maxPossible && a.indexOf(v) === i)
              .map((v) => (
                <button
                  key={v}
                  onClick={() => setHands(v)}
                  className={`rounded-lg px-2.5 py-1 text-sm font-bold ${handsValue === v ? "bg-gold text-night" : "bg-white/10 text-mist ring-1 ring-white/10"}`}
                >
                  {v === maxPossible && v > 12 ? `${v} (máx.)` : v}
                </button>
              ))}
          </div>
          <p className="mt-1 text-[11px] text-mist/50">
            A partida 1 tem 1 carta, a 2 tem 2… Com {Math.max(2, n)} jogadores
            o baralho dá no máximo {maxPossible}. Dá para mudar durante o jogo.
          </p>
        </div>
      </div>

      <button
        className="btn-gold w-full text-lg"
        disabled={n < 2}
        onClick={start}
        data-testid="counter-start"
      >
        <Calculator size={20} /> Começar contagem
      </button>
      {n < 2 && (
        <p className="text-center text-xs text-mist/50">
          Digite pelo menos 2 nomes.
        </p>
      )}
    </motion.section>
  );
}

// ---------------------------------------------------------------- Partida atual

function HandPanel({
  s,
  apply,
}: {
  s: CounterState;
  apply: (
    fn: (x: CounterState) => CounterState,
    sound?: Parameters<typeof sfx>[0],
  ) => void;
}) {
  const c = s.current!;
  const forbidden = counterForbidden(s);
  const last = c.participants[c.participants.length - 1];
  const bidSum = counterBidSum(s);
  const wonSum = counterWonSum(s);
  const blind = c.stage === "TIEBREAK" || c.number === 1;
  const title =
    c.stage === "MAIN"
      ? `Partida ${c.number} de ${s.maxHands}`
      : `Desempate ${c.number}`;
  const allBids = c.participants.every((id) => c.bids[id] !== undefined);

  return (
    <motion.section
      key={`${c.stage}-${c.number}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="panel p-4 sm:p-5"
      data-testid="counter-hand"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl text-white">{title}</h2>
          <p className="text-sm text-mist/70">
            <b className="text-gold">{c.cards}</b>{" "}
            {c.cards === 1 ? "carta" : "cartas"} para cada · {c.cards}{" "}
            {c.cards === 1 ? "rodada" : "rodadas"}
          </p>
        </div>
        <div className="text-right text-xs text-mist/70">
          <p>
            Embaralha:{" "}
            <b className="text-white">{s.players[c.dealerSeat].name}</b>
          </p>
          <p>
            Começa: <b className="text-white">{nameOf(s, c.participants[0])}</b>
          </p>
        </div>
      </div>
      {blind && (
        <p className="mt-3 flex items-start gap-2 rounded-2xl bg-sky-400/10 p-2.5 text-xs text-sky-100 ring-1 ring-sky-300/25">
          <EyeOff size={16} className="mt-0.5 shrink-0 text-sky-300" />
          {c.stage === "TIEBREAK"
            ? "Desempate às cegas entre os empatados: 1 carta na testa, sem olhar a sua. Coringas valem o máximo."
            : "Partida às cegas: cada um põe a carta na testa sem olhar a sua. Nesta, o último pode palpitar qualquer valor."}
        </p>
      )}

      {/* Passos */}
      <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-black/30 p-1 text-sm font-bold">
        <span
          className={`rounded-xl py-1.5 text-center ${c.step === "BIDS" ? "bg-gold text-night" : "text-mist/60"}`}
        >
          1. Palpites
        </span>
        <span
          className={`rounded-xl py-1.5 text-center ${c.step === "RESULTS" ? "bg-gold text-night" : "text-mist/50"}`}
        >
          2. Rodadas vencidas
        </span>
      </div>

      <AnimatePresence mode="wait">
        {c.step === "BIDS" ? (
          <motion.div
            key="bids"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 10 }}
            className="mt-3 space-y-2"
          >
            {c.participants.map((id, i) => {
              const isLast = id === last && c.participants.length > 1;
              return (
                <div
                  key={id}
                  className="rounded-2xl bg-black/25 p-2.5 ring-1 ring-white/5"
                  data-testid={`counter-bid-row-${i}`}
                >
                  <div className="mb-1.5 flex items-center gap-2 text-sm">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold">
                      {i + 1}
                    </span>
                    <b className="truncate text-white">{nameOf(s, id)}</b>
                    {isLast && forbidden !== null && (
                      <span className="chip bg-rose-500/15 text-rose-200">
                        último · não pode {forbidden}
                      </span>
                    )}
                    <span className="flex-1" />
                    {c.bids[id] !== undefined && (
                      <span className="font-display text-lg text-gold">
                        {c.bids[id]}
                      </span>
                    )}
                  </div>
                  <NumberPick
                    max={c.cards}
                    value={c.bids[id]}
                    blocked={isLast ? forbidden : null}
                    onPick={(v) => apply((x) => counterSetBid(x, id, v), "bid")}
                    testid={`counter-bid-${i}`}
                  />
                </div>
              );
            })}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm">
              <span className="text-mist/70">
                Soma dos palpites: <b className="text-white">{bidSum}</b> de{" "}
                {c.cards}{" "}
                {allBids &&
                  (bidSum > c.cards ? (
                    <span className="text-rose-300">(disputa!)</span>
                  ) : bidSum < c.cards ? (
                    <span className="text-sky-300">(sobra rodada)</span>
                  ) : null)}
              </span>
              <button
                className="btn-gold"
                disabled={!allBids}
                onClick={() => apply(counterConfirmBids, "turn")}
                data-testid="counter-confirm-bids"
              >
                <Check size={18} /> Confirmar palpites
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="res"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            className="mt-3 space-y-2"
          >
            {c.participants.map((id, i) => {
              const won = c.won[id] ?? 0;
              const pts = counterScore(c.bids[id], won);
              return (
                <div
                  key={id}
                  className="flex items-center gap-3 rounded-2xl bg-black/25 p-2.5 ring-1 ring-white/5"
                  data-testid={`counter-won-row-${i}`}
                >
                  <div className="min-w-0 flex-1">
                    <b className="block truncate text-white">{nameOf(s, id)}</b>
                    <span className="text-xs text-mist/60">
                      palpite {c.bids[id]}
                    </span>
                  </div>
                  <Stepper
                    value={won}
                    min={0}
                    max={c.cards}
                    onChange={(v) => apply((x) => counterSetWon(x, id, v))}
                    testid={`counter-won-${i}`}
                    compact
                  />
                  <span
                    className={`w-14 text-right font-display text-lg ${pts ? "text-emerald-300" : "text-mist/40"}`}
                  >
                    {pts ? `+${pts}` : "0"}
                  </span>
                </div>
              );
            })}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm">
              <span
                className={
                  wonSum === c.cards ? "text-emerald-300" : "text-mist/70"
                }
              >
                Rodadas marcadas: <b>{wonSum}</b> de {c.cards}
              </span>
              <div className="flex gap-2">
                <button
                  className="btn-ghost !px-3"
                  onClick={() => apply(counterBackToBids)}
                >
                  <ArrowLeft size={16} /> Palpites
                </button>
                <button
                  className="btn-gold"
                  disabled={wonSum !== c.cards}
                  onClick={() => apply(counterConfirmResults, "roundWin")}
                  data-testid="counter-confirm-results"
                >
                  <Check size={18} /> Fechar partida
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}

function NumberPick({
  max,
  value,
  blocked,
  onPick,
  testid,
}: {
  max: number;
  value?: number;
  blocked: number | null;
  onPick: (v: number) => void;
  testid: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" data-testid={testid}>
      {Array.from({ length: max + 1 }, (_, v) => (
        <button
          key={v}
          disabled={v === blocked}
          onClick={() => onPick(v)}
          className={`h-10 min-w-10 rounded-xl px-2 font-display text-lg transition active:scale-95 ${
            value === v
              ? "bg-gold text-night shadow-glow"
              : v === blocked
                ? "bg-rose-950/40 text-rose-300/40 line-through"
                : "bg-white/10 text-white ring-1 ring-white/10 hover:bg-white/15"
          }`}
        >
          {v}
        </button>
      ))}
    </div>
  );
}

function Stepper({
  value,
  min,
  max,
  onChange,
  testid,
  compact,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  testid?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-1 ${compact ? "" : "w-full"}`}
      data-testid={testid}
    >
      <button
        className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/10 hover:bg-white/15 disabled:opacity-30"
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        aria-label="Menos"
      >
        <Minus size={18} />
      </button>
      <span
        className={`text-center font-display text-2xl text-white ${compact ? "w-9" : "flex-1"}`}
      >
        {value}
      </span>
      <button
        className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/10 hover:bg-white/15 disabled:opacity-30"
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        aria-label="Mais"
      >
        <Plus size={18} />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- Placar e histórico

function Scoreboard({
  s,
  apply,
}: {
  s: CounterState;
  apply: (fn: (x: CounterState) => CounterState, sound?: Parameters<typeof sfx>[0]) => void;
}) {
  const onUndo = () => apply(counterUndo);
  const inMain = s.current?.stage === "MAIN";
  const finish = () => {
    if (
      confirm(
        `Encerrar agora? Vale a pontuação das ${s.hands.length} partidas já fechadas.`,
      )
    )
      apply(counterFinishNow, "roundWin");
  };
  const rows = useMemo(() => counterRanking(s), [s]);
  const played = s.hands.length;
  const canUndo =
    played > 0 || s.tiebreaks.length > 0 || s.current?.step === "RESULTS";
  return (
    <section className="panel p-4 sm:p-5" data-testid="counter-scoreboard">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-bold text-white">Placar</h3>
        <span className="text-xs text-mist/60">
          {played} de {s.maxHands} partidas
        </span>
      </div>
      <ol className="space-y-1.5">
        {rows.map((r) => (
          <motion.li
            layout
            key={r.id}
            className={`flex items-center gap-3 rounded-2xl px-3 py-2 ${r.id === s.championId ? "bg-gold/15 ring-1 ring-gold/40" : "bg-black/25"}`}
          >
            <span
              className={`w-6 text-center font-display text-lg ${r.position === 1 ? "text-gold" : "text-mist/60"}`}
            >
              {r.position}º
            </span>
            <span className="min-w-0 flex-1 truncate font-semibold text-white">
              {r.id === s.championId && (
                <Trophy size={14} className="mr-1 inline text-gold" />
              )}
              {r.name}
            </span>
            <span className="text-xs text-mist/50">{r.hits} {r.hits === 1 ? 'acerto' : 'acertos'}</span>
            <span
              className="w-12 text-right font-display text-xl text-gold"
              data-testid={`counter-total-${r.id}`}
            >
              {r.total}
            </span>
          </motion.li>
        ))}
      </ol>
      {inMain && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-black/25 p-2.5 ring-1 ring-white/5">
          <span className="text-sm text-mist/80">Total de partidas</span>
          <Stepper
            value={s.maxHands}
            min={s.current!.number}
            max={counterMaxPossible(s.players.length)}
            onChange={(v) => apply((x) => counterSetMaxHands(x, v))}
            testid="counter-max-hands"
            compact
          />
        </div>
      )}
      <div className={`mt-3 grid gap-2 ${inMain ? "grid-cols-2" : ""}`}>
        <button
          className="btn-ghost w-full !py-2 text-sm"
          disabled={!canUndo}
          onClick={onUndo}
          data-testid="counter-undo"
        >
          <Undo2 size={16} /> Desfazer
        </button>
        {inMain && (
          <button
            className="btn-ghost w-full !py-2 text-sm"
            disabled={s.hands.length === 0}
            onClick={finish}
            data-testid="counter-finish"
          >
            <Flag size={16} /> Encerrar agora
          </button>
        )}
      </div>
    </section>
  );
}

function History({ s, defaultOpen }: { s: CounterState; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen);
  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);
  const all = [...s.hands, ...s.tiebreaks];
  if (!all.length) return null;
  const totals: Record<string, number> = {};
  for (const p of s.players) totals[p.id] = 0;
  return (
    <section className="panel p-4 sm:p-5">
      <button
        className="flex w-full items-center justify-between font-bold text-white"
        onClick={() => setOpen((o) => !o)}
      >
        Partida a partida{" "}
        {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>
      {open && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-max text-center text-xs">
            <thead>
              <tr className="text-mist/60">
                <th className="px-2 py-1 text-left">#</th>
                {s.players.map((p) => (
                  <th key={p.id} className="px-2 py-1 font-semibold">
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {all.map((h) => {
                if (h.stage === "MAIN")
                  for (const id of h.participants) totals[id] += h.points[id];
                return (
                  <tr
                    key={`${h.stage}-${h.number}`}
                    className="border-t border-white/5"
                  >
                    <td className="px-2 py-1.5 text-left font-bold text-mist/70">
                      {h.stage === "MAIN" ? h.number : `D${h.number}`}
                    </td>
                    {s.players.map((p) =>
                      h.participants.includes(p.id) ? (
                        <td key={p.id} className="px-2 py-1.5">
                          <span
                            className={
                              h.points[p.id]
                                ? "text-emerald-300"
                                : "text-rose-300/80"
                            }
                          >
                            {h.bids[p.id]}/{h.won[p.id]}
                          </span>
                          {h.stage === "MAIN" && (
                            <span className="block text-[10px] text-mist/50">
                              {totals[p.id]}
                            </span>
                          )}
                        </td>
                      ) : (
                        <td key={p.id} className="px-2 py-1.5 text-mist/30">
                          —
                        </td>
                      ),
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-mist/50">
            palpite/venceu · embaixo, o total acumulado · D = desempate
          </p>
        </div>
      )}
    </section>
  );
}

function Champion({ s, onAgain }: { s: CounterState; onAgain: () => void }) {
  const rows = counterRanking(s);
  const best = Math.max(1, ...rows.map((r) => r.total));
  return (
    <motion.section
      initial={{ scale: 0.95, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className="panel p-5"
      data-testid="counter-champion"
    >
      <div className="text-center">
        <Trophy
          size={44}
          className="mx-auto text-gold drop-shadow-[0_0_20px_rgba(227,169,72,.6)]"
        />
        <p className="mt-2 text-xs font-bold uppercase tracking-widest text-mist/60">
          Resultado final · {s.hands.length}{" "}
          {s.hands.length === 1 ? "partida" : "partidas"}
        </p>
        <h2 className="font-display text-3xl text-gold">
          {s.championId ? nameOf(s, s.championId) : ""}
        </h2>
        {s.tiebreaks.length > 0 && (
          <p className="mt-1 text-xs text-mist/60">
            Decidido no desempate ({s.tiebreaks.length}).
          </p>
        )}
      </div>
      <ol className="mt-5 space-y-2" data-testid="counter-final">
        {rows.map((r, i) => (
          <motion.li
            key={r.id}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.08 * i }}
            className={`rounded-2xl px-3 py-2.5 ${i === 0 ? "bg-gold/15 ring-1 ring-gold/40" : "bg-black/25"}`}
          >
            <div className="flex items-center gap-3">
              <span
                className={`w-8 text-center font-display text-xl ${i === 0 ? "text-gold" : "text-mist/60"}`}
              >
                {r.position}º
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold text-white">
                {r.name}
              </span>
              <span className="text-xs text-mist/60">
                {r.hits} {r.hits === 1 ? "acerto" : "acertos"}
              </span>
              <span className="w-16 text-right font-display text-2xl text-gold">
                {r.total}
                <span className="ml-0.5 text-xs text-mist/60">pts</span>
              </span>
            </div>
            <div className="ml-11 mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
              <motion.div
                className={`h-full rounded-full ${i === 0 ? "bg-gold" : "bg-mist/50"}`}
                initial={{ width: 0 }}
                animate={{ width: `${(r.total / best) * 100}%` }}
                transition={{ delay: 0.2 + 0.08 * i, duration: 0.6 }}
              />
            </div>
          </motion.li>
        ))}
      </ol>
      <p className="mt-3 text-center text-xs text-mist/50">
        Veja abaixo a pontuação de cada partida.
      </p>
      <button
        className="btn-gold mt-4 w-full"
        onClick={onAgain}
        data-testid="counter-again"
      >
        <RotateCcw size={18} /> Jogar de novo com os mesmos
      </button>
    </motion.section>
  );
}
