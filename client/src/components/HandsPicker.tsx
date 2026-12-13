import { Layers, Minus, Plus } from 'lucide-react';
import { resolveHands } from '@nomercy/shared';

/** Escolha de até quantas partidas vai o NO MERCY clássico (0 = padrão, até 12). */
export function HandsPicker({
  value,
  max,
  players,
  disabled,
  onChange,
}: {
  value: number;
  max: number;
  players: number;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  const shown = resolveHands(players, value);
  const presets = [3, 5, 7, 10, 12].filter((v) => v <= max);
  const set = (v: number) => !disabled && onChange(Math.max(1, Math.min(max, v)));
  return (
    <div>
      <h2 className="mb-3 flex items-center gap-2 font-bold text-white">
        <Layers size={18} /> Até quantas partidas?
      </h2>
      <div className="flex items-center gap-2">
        <button
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/10 disabled:opacity-30"
          disabled={disabled || shown <= 1}
          onClick={() => set(shown - 1)}
          aria-label="Menos partidas"
        >
          <Minus size={18} />
        </button>
        <span className="flex-1 text-center font-display text-3xl text-white" data-testid="hands-value">
          {shown}
        </span>
        <button
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/10 disabled:opacity-30"
          disabled={disabled || shown >= max}
          onClick={() => set(shown + 1)}
          aria-label="Mais partidas"
        >
          <Plus size={18} />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          disabled={disabled}
          onClick={() => !disabled && onChange(0)}
          className={`rounded-lg px-2.5 py-1 text-sm font-bold ${value === 0 ? 'bg-gold text-night' : 'bg-white/10 text-mist ring-1 ring-white/10'}`}
        >
          Padrão
        </button>
        {presets.map((v) => (
          <button
            key={v}
            disabled={disabled}
            onClick={() => set(v)}
            className={`rounded-lg px-2.5 py-1 text-sm font-bold ${value === v ? 'bg-gold text-night' : 'bg-white/10 text-mist ring-1 ring-white/10'}`}
          >
            {v}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-mist/50">
        A partida 1 tem 1 carta, a 2 tem 2… Com {players} jogadores o baralho dá no máximo {max}. No fim aparece a
        pontuação de todos.
      </p>
    </div>
  );
}
