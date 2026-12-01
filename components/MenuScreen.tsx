"use client";

import ObjectiveBackdrop from "./ObjectiveBackdrop";

interface MenuScreenProps {
  onPlay: () => void;
  onOpenLeaderboard: () => void;
}

export default function MenuScreen({
  onPlay,
  onOpenLeaderboard,
}: MenuScreenProps) {
  return (
    <ObjectiveBackdrop>
      <div className="flex flex-col items-center text-center">
        <p className="mb-12 text-3xl font-normal tracking-tight text-black sm:text-5xl">
          Objective - 1
        </p>

        <h1
          className="mb-14 origin-center scale-y-150 font-sans text-4xl font-extrabold tracking-tight text-[#f01900] uppercase sm:text-6xl md:text-7xl"
          style={{
            textShadow: "4px 5px 4px rgba(0, 0, 0, 0.85)",
          }}
        >
          EXTERMINATE ALL BABIES
        </h1>

        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:gap-6">
          <button
            type="button"
            onClick={onPlay}
            className="min-w-[200px] cursor-pointer border-3 border-black bg-[#ff2400] px-8 py-3.5 text-xl font-black tracking-wide text-white uppercase shadow-[4px_4px_0px_#000] transition hover:-translate-y-0.5 hover:bg-[#ff3b1a] active:translate-y-0.5 active:shadow-[2px_2px_0px_#000]"
          >
            Jugar
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="min-w-[200px] cursor-pointer border-3 border-black bg-[#f2f2f2] px-8 py-3.5 text-xl font-black tracking-wide text-black uppercase shadow-[4px_4px_0px_#000] transition hover:-translate-y-0.5 hover:bg-white active:translate-y-0.5 active:shadow-[2px_2px_0px_#000]"
          >
            Leaderboard
          </button>
        </div>
      </div>
    </ObjectiveBackdrop>
  );
}
