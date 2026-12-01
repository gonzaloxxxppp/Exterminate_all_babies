"use client";

import { useEffect, useRef, useState } from "react";
import {
  type BabySprites,
  drawBaby,
  drawBackground,
  drawFlyswatter,
  drawHitEffects,
  drawHud,
  drawSubtitle,
  getBabyScreenTransform,
} from "@/lib/game/renderer";
import { soundManager } from "@/lib/game/sound";
import type { BabyEntity, HitEffect, SwatterState } from "@/lib/game/types";
import type { GameResult } from "@/lib/types";

interface GameCanvasProps {
  onGameOver: (result: GameResult) => void;
}

const CALLOUTS = ["GREAT!", "GREAT!", "GREAT!", "SMASH!", "EXTERMINATED!"];

export default function GameCanvas({ onGameOver }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [muted, setMuted] = useState(() => soundManager.isMuted());
  const onGameOverRef = useRef(onGameOver);

  useEffect(() => {
    onGameOverRef.current = onGameOver;
  }, [onGameOver]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const crawlImg = new Image();
    crawlImg.src = "/sprites/baby-crawl.png";
    const cryImg = new Image();
    cryImg.src = "/sprites/baby-cry.png";
    const sprites: BabySprites = {
      crawl: crawlImg,
      cry: cryImg,
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();
    window.addEventListener("resize", resize);

    let nextId = 1;
    const babies: BabyEntity[] = [];
    const hitEffects: HitEffect[] = [];
    const swatter: SwatterState = {
      x: width * 0.65,
      y: height * 0.55,
      swatTimer: 0,
      swatDuration: 0.14,
    };

    let score = 0;
    let exterminated = 0;
    let combo = 0;
    let spawnTimer = 0.25;
    let crySubtitleTimer = 0;
    let loseSequenceTimer = -1;
    let gameEnded = false;

    const spawnBaby = () => {
      const difficulty = Math.min(1, exterminated / 45);
      const speed = 0.125 + difficulty * 0.165 + Math.random() * 0.04;
      const laneX = (Math.random() * 2 - 1) * 0.4;
      const wobbleAmp = difficulty > 0.2 ? (12 + difficulty * 24) : 4;

      babies.push({
        id: nextId++,
        laneX,
        z: 0.04,
        speed,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleAmp,
        state: "crawling",
        cryTimer: 0,
        callout: "GREAT!",
      });
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      swatter.x = e.clientX - rect.left;
      swatter.y = e.clientY - rect.top;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || loseSequenceTimer >= 0 || gameEnded) return;
      const rect = canvas.getBoundingClientRect();
      swatter.x = e.clientX - rect.left;
      swatter.y = e.clientY - rect.top;
      swatter.swatTimer = swatter.swatDuration;

      // Check collision from closest baby (highest z) to farthest
      const candidates = babies
        .filter((b) => b.state === "crawling")
        .sort((a, b) => b.z - a.z);

      let hitBaby: BabyEntity | null = null;
      const swatterHalfW = 58;
      const swatterHalfH = 68;

      for (const baby of candidates) {
        const t = getBabyScreenTransform(baby, width, height);
        const dx = Math.abs(swatter.x - t.centerX);
        const dy = Math.abs(swatter.y - t.centerY);

        if (
          dx <= t.hitRadiusX + swatterHalfW &&
          dy <= t.hitRadiusY + swatterHalfH
        ) {
          hitBaby = baby;
          break;
        }
      }

      if (hitBaby) {
        hitBaby.state = "crying";
        hitBaby.cryTimer = 0.75;
        combo += 1;
        const basePoints = 150 + Math.round((1 - Math.min(1, hitBaby.z)) * 100);
        const comboBonus = Math.min(combo - 1, 10) * 25;
        score += basePoints + comboBonus;
        exterminated += 1;

        hitBaby.callout =
          combo >= 5 && combo % 5 === 0
            ? `GREAT! x${combo}`
            : CALLOUTS[Math.floor(Math.random() * CALLOUTS.length)];

        crySubtitleTimer = 0.85;
        hitEffects.push({
          id: nextId++,
          x: swatter.x,
          y: swatter.y,
          age: 0,
          duration: 0.25,
        });
        soundManager.playHitAndCry();
      } else {
        combo = 0;
        soundManager.playSwat();
      }
    };

    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerdown", handlePointerDown);

    let lastTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (loseSequenceTimer >= 0) {
        loseSequenceTimer -= dt;
        if (loseSequenceTimer <= 0 && !gameEnded) {
          gameEnded = true;
          onGameOverRef.current({ score, exterminated });
          return;
        }
      } else {
        // Spawn pacing scales smoothly with exterminated count
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnBaby();
          const difficulty = Math.min(1, exterminated / 50);
          const baseInterval = 1.35 - difficulty * 0.88;
          spawnTimer = Math.max(0.38, baseInterval + (Math.random() * 0.35 - 0.15));
        }

        // Update babies
        for (let i = babies.length - 1; i >= 0; i--) {
          const baby = babies[i];
          if (baby.state === "crawling") {
            baby.z += baby.speed * dt;
            if (baby.z >= 1.0) {
              baby.z = 1.0;
              loseSequenceTimer = 0.28;
              soundManager.playGameOver();
              break;
            }
          } else {
            baby.cryTimer -= dt;
            if (baby.cryTimer <= 0) {
              babies.splice(i, 1);
            }
          }
        }
      }

      // Update timers & effects
      if (swatter.swatTimer > 0) {
        swatter.swatTimer = Math.max(0, swatter.swatTimer - dt);
      }
      if (crySubtitleTimer > 0) {
        crySubtitleTimer = Math.max(0, crySubtitleTimer - dt);
      }
      for (let i = hitEffects.length - 1; i >= 0; i--) {
        hitEffects[i].age += dt;
        if (hitEffects[i].age >= hitEffects[i].duration) {
          hitEffects.splice(i, 1);
        }
      }

      // Render frame
      ctx.save();
      ctx.scale(dpr, dpr);

      if (loseSequenceTimer >= 0) {
        const shake = 10;
        ctx.translate(
          (Math.random() * 2 - 1) * shake,
          (Math.random() * 2 - 1) * shake,
        );
      }

      drawBackground(ctx, width, height);

      // Draw far-to-near (crawling behind, crying in front)
      const sortedBabies = [...babies].sort((a, b) => a.z - b.z);
      for (const baby of sortedBabies) {
        drawBaby(ctx, baby, width, height, sprites);
      }

      drawHitEffects(ctx, hitEffects);
      drawFlyswatter(ctx, swatter, width, height);
      drawHud(ctx, width, score, exterminated);

      if (crySubtitleTimer > 0) {
        drawSubtitle(ctx, width, height, "*Cries in baby*");
      }

      if (loseSequenceTimer >= 0) {
        ctx.fillStyle = "rgba(220, 0, 0, 0.28)";
        ctx.fillRect(-20, -20, width + 40, height + 40);
      }

      ctx.restore();

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerdown", handlePointerDown);
    };
  }, []);

  const toggleMute = () => {
    const next = !muted;
    soundManager.setMuted(next);
    setMuted(next);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden select-none bg-[#0077ff]">
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-none touch-none"
      />
      <button
        type="button"
        onClick={toggleMute}
        onPointerDown={(e) => e.stopPropagation()}
        className="fixed bottom-4 left-4 z-20 cursor-pointer rounded border border-black/40 bg-black/60 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-black/80"
        title={muted ? "Activar sonido" : "Silenciar"}
      >
        {muted ? "🔇 Sonido OFF" : "🔊 Sonido ON"}
      </button>
    </div>
  );
}
