"use client";

import { useCallback, useState } from "react";
import type { GameResult, GameScreen } from "@/lib/types";
import GameCanvas from "./GameCanvas";
import GameOverOverlay from "./GameOverOverlay";
import LeaderboardView from "./LeaderboardView";
import MenuScreen from "./MenuScreen";

export default function BabyExterminatorApp() {
  const [screen, setScreen] = useState<GameScreen>("menu");
  const [gameKey, setGameKey] = useState(0);
  const [lastResult, setLastResult] = useState<GameResult>({
    score: 0,
    exterminated: 0,
  });

  const startGame = useCallback(() => {
    setGameKey((k) => k + 1);
    setScreen("playing");
  }, []);

  const handleGameOver = useCallback((result: GameResult) => {
    setLastResult(result);
    setScreen("gameover");
  }, []);

  if (screen === "playing") {
    return <GameCanvas key={gameKey} onGameOver={handleGameOver} />;
  }

  if (screen === "gameover") {
    return (
      <GameOverOverlay
        result={lastResult}
        onPlayAgain={startGame}
        onOpenLeaderboard={() => setScreen("leaderboard")}
        onBackToMenu={() => setScreen("menu")}
      />
    );
  }

  if (screen === "leaderboard") {
    return (
      <LeaderboardView
        onPlay={startGame}
        onBackToMenu={() => setScreen("menu")}
      />
    );
  }

  return (
    <MenuScreen
      onPlay={startGame}
      onOpenLeaderboard={() => setScreen("leaderboard")}
    />
  );
}
