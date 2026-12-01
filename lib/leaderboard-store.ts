import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { LeaderboardEntry } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const LEADERBOARD_FILE = path.join(DATA_DIR, "leaderboard.json");
const MAX_STORED_ENTRIES = 100;

function sortEntries(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.exterminated !== a.exterminated) return b.exterminated - a.exterminated;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export async function readLeaderboard(limit = 25): Promise<LeaderboardEntry[]> {
  try {
    const raw = await readFile(LEADERBOARD_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is LeaderboardEntry =>
        typeof item === "object" &&
        item !== null &&
        typeof item.id === "string" &&
        typeof item.username === "string" &&
        typeof item.score === "number" &&
        typeof item.exterminated === "number" &&
        typeof item.createdAt === "string",
    );
    return sortEntries(valid).slice(0, limit);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw err;
  }
}

export async function addLeaderboardEntry(input: {
  username: string;
  score: number;
  exterminated: number;
}): Promise<{ entry: LeaderboardEntry; rank: number; entries: LeaderboardEntry[] }> {
  const existing = await readLeaderboard(MAX_STORED_ENTRIES);
  const entry: LeaderboardEntry = {
    id: crypto.randomUUID(),
    username: input.username,
    score: input.score,
    exterminated: input.exterminated,
    createdAt: new Date().toISOString(),
  };

  const sorted = sortEntries([...existing, entry]).slice(0, MAX_STORED_ENTRIES);
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(LEADERBOARD_FILE, JSON.stringify(sorted, null, 2), "utf-8");

  const rankIndex = sorted.findIndex((item) => item.id === entry.id);
  return {
    entry,
    rank: rankIndex >= 0 ? rankIndex + 1 : sorted.length,
    entries: sorted.slice(0, 25),
  };
}
