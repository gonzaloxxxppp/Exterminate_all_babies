import { NextResponse } from "next/server";
import { addLeaderboardEntry, readLeaderboard } from "@/lib/leaderboard-store";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

export async function GET() {
  try {
    const data = await readLeaderboard(25);
    return NextResponse.json(data, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("Failed to read leaderboard:", err);
    return NextResponse.json(
      { error: "No se pudo cargar el leaderboard." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const rawUsername = typeof body.username === "string" ? body.username.trim() : "";
    const username = rawUsername.replace(/\s+/g, " ").slice(0, 20);

    if (username.length < 1) {
      return NextResponse.json(
        { error: "Ingresá un nombre de usuario válido." },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const score = Number(body.score);
    const exterminated = Number(body.exterminated);

    if (
      !Number.isFinite(score) ||
      !Number.isFinite(exterminated) ||
      score < 0 ||
      exterminated < 0
    ) {
      return NextResponse.json(
        { error: "Puntaje inválido." },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const result = await addLeaderboardEntry({
      username,
      score: Math.floor(score),
      exterminated: Math.floor(exterminated),
    });

    return NextResponse.json(result, {
      status: 201,
      headers: NO_STORE_HEADERS,
    });
  } catch (err) {
    console.error("Failed to save leaderboard entry:", err);
    return NextResponse.json(
      { error: "No se pudo guardar el puntaje." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
