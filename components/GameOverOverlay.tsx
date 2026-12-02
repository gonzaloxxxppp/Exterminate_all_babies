"use client";

import { useState, type FormEvent } from "react";
import type { GameResult, LeaderboardEntry } from "@/lib/types";
import ObjectiveBackdrop from "./ObjectiveBackdrop";

const LOCAL_BACKUP_KEY = "aniquila_bebes_local_leaderboard";

function saveLocalBackup(entry: LeaderboardEntry) {
  try {
    const raw = localStorage.getItem(LOCAL_BACKUP_KEY);
    const list = raw ? (JSON.parse(raw) as LeaderboardEntry[]) : [];
    const next = Array.isArray(list) ? [...list, entry] : [entry];
    next.sort((a, b) => b.score - a.score || b.exterminated - a.exterminated);
    localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(next.slice(0, 25)));
  } catch {
    // Ignore storage quota errors
  }
}

interface GameOverOverlayProps {
  result: GameResult;
  onPlayAgain: () => void;
  onOpenLeaderboard: () => void;
  onBackToMenu: () => void;
}

export default function GameOverOverlay({
  result,
  onPlayAgain,
  onOpenLeaderboard,
  onBackToMenu,
}: GameOverOverlayProps) {
  const [username, setUsername] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedRank, setSavedRank] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = username.trim();
    if (!trimmed) {
      setError("Escribí un nombre de usuario para guardar tu puntaje.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: trimmed,
          score: result.score,
          exterminated: result.exterminated,
        }),
      });
      const data = (await res.json()) as {
        entry?: LeaderboardEntry;
        rank?: number;
        persistent?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "No se pudo guardar el puntaje.");
        return;
      }
      if (!data.persistent && data.entry) {
        saveLocalBackup(data.entry);
      }
      setSavedRank(data.rank ?? 1);
    } catch {
      setError("Error de conexión al guardar el puntaje.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ObjectiveBackdrop>
      <div className="w-full max-w-md border-4 border-black bg-white/95 p-6 text-center shadow-[8px_8px_0px_#000] sm:p-8">
        <h2
          className="mb-1 text-4xl font-black tracking-tight text-[#e60000] uppercase sm:text-5xl"
          style={{ textShadow: "2px 2px 0px #000" }}
        >
          ¡PERDISTE!
        </h2>
        <p className="mb-6 text-sm font-bold text-zinc-700">
          Un bebé llegó hasta vos.
        </p>

        <div className="mb-6 grid grid-cols-2 gap-3 border-2 border-black bg-zinc-100 p-4">
          <div>
            <p className="text-xs font-bold text-zinc-600 uppercase">Puntaje</p>
            <p className="text-2xl font-black text-[#ff1e1e]">{result.score}</p>
          </div>
          <div>
            <p className="text-xs font-bold text-zinc-600 uppercase">
              Exterminados
            </p>
            <p className="text-2xl font-black text-[#009900]">
              {result.exterminated}
            </p>
          </div>
        </div>

        {savedRank === null ? (
          <form onSubmit={handleSubmit} className="mb-6 flex flex-col gap-3">
            <label
              htmlFor="username-input"
              className="text-left text-sm font-extrabold text-black uppercase"
            >
              Tu usuario
            </label>
            <input
              id="username-input"
              type="text"
              maxLength={20}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Escribí tu nombre..."
              autoFocus
              disabled={saving}
              className="w-full border-3 border-black bg-white px-3.5 py-2.5 text-base font-bold text-black placeholder:text-zinc-400 focus:bg-yellow-50 focus:outline-none"
            />
            {error && (
              <p className="text-left text-xs font-bold text-red-600">{error}</p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer border-3 border-black bg-[#00a800] px-5 py-2.5 text-base font-black text-white uppercase shadow-[3px_3px_0px_#000] transition hover:bg-[#00c200] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Guardando..." : "Guardar puntaje"}
            </button>
          </form>
        ) : (
          <div className="mb-6 border-3 border-black bg-[#d8ffd8] p-3 text-sm font-black text-[#006600]">
            ¡Puntaje guardado! Quedaste en el puesto #{savedRank}.
          </div>
        )}

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex-1 cursor-pointer border-3 border-black bg-[#ff2400] px-4 py-2.5 text-sm font-black text-white uppercase shadow-[3px_3px_0px_#000] transition hover:bg-[#ff3c1a]"
          >
            Jugar de nuevo
          </button>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="flex-1 cursor-pointer border-3 border-black bg-yellow-300 px-4 py-2.5 text-sm font-black text-black uppercase shadow-[3px_3px_0px_#000] transition hover:bg-yellow-200"
          >
            Leaderboard
          </button>
          <button
            type="button"
            onClick={onBackToMenu}
            className="cursor-pointer border-3 border-black bg-zinc-200 px-4 py-2.5 text-sm font-black text-black uppercase shadow-[3px_3px_0px_#000] transition hover:bg-white"
          >
            Menú
          </button>
        </div>
      </div>
    </ObjectiveBackdrop>
  );
}
