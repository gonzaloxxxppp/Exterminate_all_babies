"use client";

import { useEffect, useRef, useState } from "react";
import {
  type BabySprites,
  createRecoloredBabyVariant,
  drawBaby,
  drawBackground,
  drawFlyswatter,
  drawHitEffects,
  drawHud,
  drawSubtitle,
  getBabyScreenTransform,
} from "@/lib/game/renderer";
import { soundManager } from "@/lib/game/sound";
import type {
  BabyEntity,
  BabyVariant,
  HitEffect,
  SwatterState,
} from "@/lib/game/types";
import type { GameResult } from "@/lib/types";

interface GameCanvasProps {
  onGameOver: (result: GameResult) => void;
}

const CALLOUTS = ["PERFECT!", "GREAT!", "EXCELLENT", "GREAT!"];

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

    const sprites: BabySprites = {
      crawlVariants: { 0: null, 1: null, 2: null },
      cryVariants: { 0: null, 1: null, 2: null },
    };

    const crawlImg = new Image();
    crawlImg.onload = () => {
      sprites.crawlVariants[0] = crawlImg;
      sprites.crawlVariants[1] = createRecoloredBabyVariant(crawlImg, 1);
      sprites.crawlVariants[2] = createRecoloredBabyVariant(crawlImg, 2);
    };
    crawlImg.src = "/sprites/baby-crawl.png";

    const cryImg = new Image();
    cryImg.onload = () => {
      sprites.cryVariants[0] = cryImg;
      sprites.cryVariants[1] = createRecoloredBabyVariant(cryImg, 1);
      sprites.cryVariants[2] = createRecoloredBabyVariant(cryImg, 2);
    };
    cryImg.src = "/sprites/baby-cry.png";

    // Start "Exterminate all babies" intro voice + arcade piano loop after voice finishes
    soundManager.playIntroVoice();
    const musicStartTimeout = window.setTimeout(() => {
      soundManager.startMusic();
    }, 1600);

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
    let spawnTimer = 0.35;
    let crySubtitleTimer = 0;
    let hudFlashTimer = 0;
    let giggleCooldown = 1.6;
    let elapsedTime = 0;
    let loseSequenceTimer = -1;
    let gameEnded = false;

    const spawnBaby = (forcedLaneX?: number) => {
      const progress = Math.min(1, exterminated / 100);
      const overdrive = Math.min(0.35, Math.max(0, (exterminated - 100) / 140));
      const speed =
        0.135 +
        Math.pow(progress, 0.85) * 0.22 +
        overdrive * 0.12 +
        Math.random() * 0.055;
      const laneX =
        forcedLaneX ?? (Math.random() * 2 - 1) * 0.41;
      const wobbleAmp = progress > 0.15 ? 10 + progress * 30 : 4;
      const variant = Math.floor(Math.random() * 3) as BabyVariant;

      babies.push({
        id: nextId++,
        laneX,
        z: 0.04,
        speed,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleAmp,
        variant,
        state: "crawling",
        cryTimer: 0,
        callout: "GREAT!",
      });

      if (giggleCooldown <= 0) {
        soundManager.playBabyGiggle();
        giggleCooldown = 1.9 + Math.random() * 1.7;
      }

      return laneX;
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
        hitBaby.cryTimer = 0.85;
        combo += 1;

        const isFastHit = hitBaby.z < 0.48;
        const callout = isFastHit
          ? "EXCELLENT"
          : CALLOUTS[Math.floor(Math.random() * CALLOUTS.length)];
        const bonusPoints = callout === "EXCELLENT" || combo >= 3 ? 100 : 0;

        const basePoints = 150 + Math.round((1 - Math.min(1, hitBaby.z)) * 100);
        const comboBonus = Math.min(combo - 1, 10) * 25;
        score += basePoints + comboBonus + bonusPoints;
        exterminated += 1;

        hitBaby.callout =
          combo >= 5 && combo % 5 === 0 ? `${callout} x${combo}` : callout;
        hitBaby.bonusText =
          bonusPoints > 0 ? `Bonus (+${bonusPoints})` : undefined;

        crySubtitleTimer = 0.85;
        hudFlashTimer = 0.22;
        hitEffects.push({
          id: nextId++,
          x: swatter.x,
          y: swatter.y,
          age: 0,
          duration: 0.28,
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
      elapsedTime += dt;

      if (loseSequenceTimer >= 0) {
        loseSequenceTimer -= dt;
        if (loseSequenceTimer <= 0 && !gameEnded) {
          gameEnded = true;
          soundManager.stopMusic();
          onGameOverRef.current({ score, exterminated });
          return;
        }
      } else {
        spawnTimer -= dt;
        giggleCooldown -= dt;
        if (spawnTimer <= 0) {
          const firstLane = spawnBaby();
          const progress = Math.min(1, exterminated / 100);
          const overdrive = Math.min(
            0.35,
            Math.max(0, (exterminated - 100) / 140),
          );

          // Starting around baby 20, occasional double spawns in an opposite lane
          const doubleChance =
            exterminated >= 20 ? 0.1 + progress * 0.28 : 0;
          if (Math.random() < doubleChance) {
            const secondLane =
              firstLane >= 0
                ? -0.15 - Math.random() * 0.26
                : 0.15 + Math.random() * 0.26;
            spawnBaby(secondLane);
          }

          const baseInterval =
            1.15 - Math.pow(progress, 0.85) * 0.83 - overdrive * 0.08;
          spawnTimer = Math.max(
            0.26,
            baseInterval + (Math.random() * 0.18 - 0.08),
          );
        }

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

      if (swatter.swatTimer > 0) {
        swatter.swatTimer = Math.max(0, swatter.swatTimer - dt);
      }
      if (crySubtitleTimer > 0) {
        crySubtitleTimer = Math.max(0, crySubtitleTimer - dt);
      }
      if (hudFlashTimer > 0) {
        hudFlashTimer = Math.max(0, hudFlashTimer - dt);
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

      drawBackground(ctx, width, height, elapsedTime);

      const sortedBabies = [...babies].sort((a, b) => a.z - b.z);
      for (const baby of sortedBabies) {
        drawBaby(ctx, baby, width, height, sprites);
      }

      drawHitEffects(ctx, hitEffects);
      drawFlyswatter(ctx, swatter, width, height);
      drawHud(ctx, width, score, exterminated, hudFlashTimer);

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
      window.clearTimeout(musicStartTimeout);
      soundManager.stopMusic();
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerdown", handlePointerDown);
    };
  }, []);

  const toggleMute = () => {
    const next = !muted;
    soundManager.setMuted(next);
    if (!next) {
      soundManager.startMusic();
    }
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
