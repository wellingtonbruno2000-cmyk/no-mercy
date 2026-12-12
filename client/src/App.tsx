import { WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { useStore } from "./lib/store";
import { useAudioSettings } from "./lib/audio";
import { useGameSounds } from "./lib/useGameSounds";
import { useTaunts } from "./lib/useTaunts";
import { applyVoiceOutput, syncVoiceWithRoom } from "./lib/voice";
import { Game } from "./components/Game";
import { BluffGame } from "./components/BluffGame";
import { useBluffVoices } from "./lib/useBluffVoices";
import { Home } from "./components/Home";
import { Lobby } from "./components/Lobby";
import { Toasts } from "./components/Toasts";
import { Counter } from "./components/Counter";

const isCounterHash = () =>
  typeof location !== "undefined" && location.hash === "#contador";

export default function App() {
  const { room, connected } = useStore();
  const audio = useAudioSettings();
  // Contador de pontos (jogo com baralho de verdade): abre em /#contador
  const [counter, setCounter] = useState(isCounterHash);
  useEffect(() => {
    const on = () => setCounter(isCounterHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  useGameSounds(room);
  useTaunts(room);
  useBluffVoices(room);
  useEffect(() => syncVoiceWithRoom(room), [room]);
  useEffect(() => applyVoiceOutput(), [audio]);
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        sessionStorage.removeItem("nomercy:reloaded");
      } catch {
        /* ignora */
      }
    }, 10000);
    return () => clearTimeout(t);
  }, []);
  return (
    <>
      {!room && counter ? (
        <Counter
          onExit={() => {
            history.replaceState(null, "", location.pathname + location.search);
            setCounter(false);
          }}
        />
      ) : !room ? (
        <Home />
      ) : room.status === "LOBBY" ? (
        <Lobby room={room} />
      ) : room.bluff ? (
        <BluffGame room={room} />
      ) : (
        <Game room={room} />
      )}
      {room && !connected && (
        <div className="fixed inset-x-0 top-0 z-[90] flex items-center justify-center gap-2 bg-rose-600 py-1.5 text-sm font-bold text-white">
          <WifiOff size={16} /> Conexão perdida — reconectando…
        </div>
      )}
      <Toasts />
    </>
  );
}
