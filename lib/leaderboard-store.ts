import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { LeaderboardEntry, LeaderboardStorageMode } from "./types";

const MAX_STORED_ENTRIES = 100;
const REDIS_ZSET_KEY = "aniquila_bebes:leaderboard:z";
const REDIS_HASH_KEY = "aniquila_bebes:leaderboard:h";

const LOCAL_DATA_DIR = path.join(process.cwd(), "data");
const LOCAL_FILE = path.join(LOCAL_DATA_DIR, "leaderboard.json");
const TMP_FILE = path.join(os.tmpdir(), "aniquila_bebes_leaderboard.json");

let memoryFallback: LeaderboardEntry[] = [];

function getRedisConfig(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    return { url: url.replace(/\/$/, ""), token };
  }
  return null;
}

function sortEntries(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.exterminated !== a.exterminated) return b.exterminated - a.exterminated;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

function isValidEntry(item: unknown): item is LeaderboardEntry {
  return (
    typeof item === "object" &&
    item !== null &&
    typeof (item as LeaderboardEntry).id === "string" &&
    typeof (item as LeaderboardEntry).username === "string" &&
    typeof (item as LeaderboardEntry).score === "number" &&
    typeof (item as LeaderboardEntry).exterminated === "number" &&
    typeof (item as LeaderboardEntry).createdAt === "string"
  );
}

async function redisPipeline(
  cfg: { url: string; token: string },
  commands: Array<Array<string | number>>,
): Promise<Array<{ result: unknown; error?: string }>> {
  const res = await fetch(`${cfg.url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Redis REST error: ${res.status}`);
  }
  const data = (await res.json()) as Array<{ result: unknown; error?: string }>;
  for (const item of data) {
    if (item.error) {
      throw new Error(`Redis command error: ${item.error}`);
    }
  }
  return data;
}

async function readFromRedis(
  cfg: { url: string; token: string },
  limit: number,
): Promise<LeaderboardEntry[]> {
  const [zres] = await redisPipeline(cfg, [
    ["ZREVRANGE", REDIS_ZSET_KEY, 0, Math.max(0, limit - 1)],
  ]);
  const ids = Array.isArray(zres?.result)
    ? zres.result.filter((x): x is string => typeof x === "string")
    : [];
  if (ids.length === 0) return [];

  const [hres] = await redisPipeline(cfg, [
    ["HMGET", REDIS_HASH_KEY, ...ids],
  ]);
  const rawList = Array.isArray(hres?.result) ? hres.result : [];
  const entries: LeaderboardEntry[] = [];
  for (const raw of rawList) {
    if (typeof raw !== "string") continue;
    try {
      const parsed = JSON.parse(raw);
      if (isValidEntry(parsed)) entries.push(parsed);
    } catch {
      // Ignore malformed entry
    }
  }
  return sortEntries(entries).slice(0, limit);
}

async function writeToRedis(
  cfg: { url: string; token: string },
  entry: LeaderboardEntry,
): Promise<{ entry: LeaderboardEntry; rank: number; entries: LeaderboardEntry[] }> {
  const compositeScore = entry.score * 100000 + Math.min(99999, entry.exterminated);
  await redisPipeline(cfg, [
    ["ZADD", REDIS_ZSET_KEY, compositeScore, entry.id],
    ["HSET", REDIS_HASH_KEY, entry.id, JSON.stringify(entry)],
    ["ZREVRANK", REDIS_ZSET_KEY, entry.id],
  ]);

  const entries = await readFromRedis(cfg, 25);
  const rankIdx = entries.findIndex((e) => e.id === entry.id);
  const [rankRes] = await redisPipeline(cfg, [
    ["ZREVRANK", REDIS_ZSET_KEY, entry.id],
  ]);
  const redisRank =
    typeof rankRes?.result === "number"
      ? rankRes.result + 1
      : rankIdx >= 0
        ? rankIdx + 1
        : entries.length + 1;

  return { entry, rank: redisRank, entries };
}

async function readJsonFile(filePath: string): Promise<LeaderboardEntry[] | null> {
  try {
    const raw = await readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortEntries(parsed.filter(isValidEntry));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    return null;
  }
}

async function writeJsonFile(
  filePath: string,
  entries: LeaderboardEntry[],
): Promise<boolean> {
  try {
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(entries, null, 2), "utf-8");
    return true;
  } catch {
    return false;
  }
}

export async function readLeaderboard(limit = 25): Promise<{
  entries: LeaderboardEntry[];
  storage: LeaderboardStorageMode;
  persistent: boolean;
}> {
  const redisCfg = getRedisConfig();
  if (redisCfg) {
    const entries = await readFromRedis(redisCfg, limit);
    return { entries, storage: "redis", persistent: true };
  }

  // On Vercel without Redis, project dir is read-only; try local file first when not on Vercel
  if (!process.env.VERCEL) {
    const localEntries = await readJsonFile(LOCAL_FILE);
    if (localEntries !== null) {
      return {
        entries: localEntries.slice(0, limit),
        storage: "file",
        persistent: true,
      };
    }
  }

  const tmpEntries = await readJsonFile(TMP_FILE);
  if (tmpEntries !== null && tmpEntries.length > 0) {
    memoryFallback = tmpEntries;
  }
  return {
    entries: sortEntries(memoryFallback).slice(0, limit),
    storage: "ephemeral",
    persistent: false,
  };
}

export async function addLeaderboardEntry(input: {
  username: string;
  score: number;
  exterminated: number;
}): Promise<{
  entry: LeaderboardEntry;
  rank: number;
  entries: LeaderboardEntry[];
  storage: LeaderboardStorageMode;
  persistent: boolean;
}> {
  const entry: LeaderboardEntry = {
    id: crypto.randomUUID(),
    username: input.username,
    score: input.score,
    exterminated: input.exterminated,
    createdAt: new Date().toISOString(),
  };

  const redisCfg = getRedisConfig();
  if (redisCfg) {
    const res = await writeToRedis(redisCfg, entry);
    return { ...res, storage: "redis", persistent: true };
  }

  if (!process.env.VERCEL) {
    const existing = (await readJsonFile(LOCAL_FILE)) ?? [];
    const sorted = sortEntries([...existing, entry]).slice(0, MAX_STORED_ENTRIES);
    const wrote = await writeJsonFile(LOCAL_FILE, sorted);
    if (wrote) {
      const rankIdx = sorted.findIndex((item) => item.id === entry.id);
      return {
        entry,
        rank: rankIdx >= 0 ? rankIdx + 1 : sorted.length,
        entries: sorted.slice(0, 25),
        storage: "file",
        persistent: true,
      };
    }
  }

  // Ephemeral fallback for Vercel serverless when Redis is not connected yet
  const existingTmp = (await readJsonFile(TMP_FILE)) ?? memoryFallback;
  const sorted = sortEntries([...existingTmp, entry]).slice(0, MAX_STORED_ENTRIES);
  memoryFallback = sorted;
  await writeJsonFile(TMP_FILE, sorted);

  const rankIdx = sorted.findIndex((item) => item.id === entry.id);
  return {
    entry,
    rank: rankIdx >= 0 ? rankIdx + 1 : sorted.length,
    entries: sorted.slice(0, 25),
    storage: "ephemeral",
    persistent: false,
  };
}
