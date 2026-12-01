export interface LeaderboardEntry {
  id: string;
  username: string;
  score: number;
  exterminated: number;
  createdAt: string;
}

export type GameScreen = "menu" | "playing" | "gameover" | "leaderboard";

export interface GameResult {
  score: number;
  exterminated: number;
}
