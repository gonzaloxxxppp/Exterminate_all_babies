"use client";

import { useEffect, useState } from "react";
import type { LeaderboardEntry, LeaderboardStorageMode } from "@/lib/types";
import ObjectiveBackdrop from "./ObjectiveBackdrop";

const LOCAL_BACKUP_KEY = "aniquila_bebes_local_leaderboard";

interface LeaderboardViewProps {
  onBackToMenu: () => void;
  onPlay: () => void;
}

function mergeLocalBackup(serverEntries: LeaderboardEntry[]): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_BACKUP_KEY);
    if (!raw) return serverEntries;
    const localList = JSON.parse(raw) as LeaderboardEntry[];
    if (!Array.isArray(localList)) return serverEntries;

    const byId = new Map<string, LeaderboardEntry>();
    for (const entry of serverEntries) byId.set(entry.id, entry);
    for (const entry of localList) {
      if (entry && typeof entry.id === "string" && !byId.has(entry.id)) {
        byId.set(entry.id, entry);
      }
    }
    return [...byId.values()]
      .sort((a, b) => b.score - a.score || b.exterminated - a.exterminated)
      .slice(0, 25);
  } catch {
    return serverEntries;
  }
}

export default function LeaderboardView({
  onBackToMenu,
  onPlay,
}: LeaderboardViewProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [storageMode, setStorageMode] =
    useState<LeaderboardStorageMode>("redis");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/leaderboard", { cache: "no-store" });
        const data = (await res.json()) as {
          entries?: LeaderboardEntry[];
          storage?: LeaderboardStorageMode;
          persistent?: boolean;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error ?? "No se pudo cargar el leaderboard.");
        }
        if (!cancelled) {
          const serverList = data.entries ?? [];
          setStorageMode(data.storage ?? "file");
          setEntries(
            data.persistent === false ? mergeLocalBackup(serverList) : serverList,
          );
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "No se pudo cargar el leaderboard.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <ObjectiveBackdrop>
      <div className="w-full max-w-2xl border-4 border-black bg-white/95 p-6 shadow-[8px_8px_0px_#000] sm:p-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b-3 border-black pb-4">
          <h2
            className="text-3xl font-black tracking-tight text-[#f01900] uppercase sm:text-4xl"
            style={{ textShadow: "2px 2px 0px #000" }}
          >
            Leaderboard
          </h2>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onPlay}
              className="cursor-pointer border-3 border-black bg-[#ff2400] px-4 py-2 text-sm font-black text-white uppercase shadow-[3px_3px_0px_#000] transition hover:bg-[#ff3b1a]"
            >
              Jugar
            </button>
            <button
              type="button"
              onClick={onBackToMenu}
              className="cursor-pointer border-3 border-black bg-zinc-200 px-4 py-2 text-sm font-black text-black uppercase shadow-[3px_3px_0px_#000] transition hover:bg-white"
            >
              Volver
            </button>
          </div>
        </div>

        {storageMode === "ephemeral" && (
          <p className="mb-4 border-2 border-amber-500 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
            Modo temporal activo en Vercel: conectá{" "}
            <span className="underline">Upstash Redis / Vercel KV</span> en tu
            proyecto de Vercel para compartir el ranking global entre todos los
            jugadores.
          </p>
        )}

        {loading ? (
          <p className="py-10 text-center text-base font-bold text-zinc-700">
            Cargando mejores jugadores...
          </p>
        ) : error ? (
          <p className="py-10 text-center text-base font-bold text-red-600">
            {error}
          </p>
        ) : entries.length === 0 ? (
          <p className="py-10 text-center text-base font-bold text-zinc-700">
            Todavía no hay puntajes guardados. ¡Sé el primero en jugar!
          </p>
        ) : (
          <div className="max-h-[420px] overflow-y-auto border-2 border-black">
            <table className="w-full border-collapse text-left text-sm sm:text-base">
              <thead className="sticky top-0 bg-black text-white uppercase">
                <tr>
                  <th className="px-3 py-2.5 font-black">#</th>
                  <th className="px-3 py-2.5 font-black">Usuario</th>
                  <th className="px-3 py-2.5 text-right font-black">Bebés</th>
                  <th className="px-3 py-2.5 text-right font-black">Puntaje</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry, idx) => {
                  const rowBg =
                    idx === 0
                      ? "bg-yellow-100"
                      : idx % 2 === 0
                        ? "bg-white"
                        : "bg-zinc-100";
                  return (
                    <tr
                      key={entry.id}
                      className={`${rowBg} border-t border-zinc-300 font-bold text-black`}
                    >
                      <td className="px-3 py-2.5 font-black">#{idx + 1}</td>
                      <td className="max-w-[200px] truncate px-3 py-2.5">
                        {entry.username}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#008800]">
                        {entry.exterminated}
                      </td>
                      <td className="px-3 py-2.5 text-right font-black text-[#e60000]">
                        {entry.score}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ObjectiveBackdrop>
  );
}
