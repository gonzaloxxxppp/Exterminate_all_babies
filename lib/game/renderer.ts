import type {
  BabyEntity,
  BabyVariant,
  HitEffect,
  SwatterState,
} from "./types";

const SKIN_PINK = "#ffcaf5";
const SHIRT_RED = "#b50b00";
const PANTS_BLUE = "#0038b8";
const SWATTER_BROWN = "#a84100";
const SWATTER_DARK = "#1c1c1c";

export type BabySpriteSource = HTMLImageElement | HTMLCanvasElement;

export interface BabySprites {
  crawlVariants: Record<BabyVariant, BabySpriteSource | null>;
  cryVariants: Record<BabyVariant, BabySpriteSource | null>;
}

const VARIANT_PALETTES: Record<
  Exclude<BabyVariant, 0>,
  { skin: [number, number, number]; shirt: [number, number, number] }
> = {
  1: { skin: [255, 224, 212], shirt: [230, 26, 85] }, // Peach skin + hot-pink vest (00:02)
  2: { skin: [255, 208, 181], shirt: [235, 46, 0] }, // Warm peach + orange-red vest (00:09)
};

export function createRecoloredBabyVariant(
  img: HTMLImageElement,
  variant: Exclude<BabyVariant, 0>,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  const target = VARIANT_PALETTES[variant];

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 20) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // Pink skin pixels (high R & B, lower G)
    if (r > 195 && b > 175 && r > g + 15 && b > g + 10) {
      const lum = (r + g + b) / (255 + 202 + 245);
      data[i] = Math.min(255, Math.round(target.skin[0] * lum));
      data[i + 1] = Math.min(255, Math.round(target.skin[1] * lum));
      data[i + 2] = Math.min(255, Math.round(target.skin[2] * lum));
    } else if (r > 110 && g < 55 && b < 55) {
      // Red shirt pixels
      const lum = r / 180;
      data[i] = Math.min(255, Math.round(target.shirt[0] * lum));
      data[i + 1] = Math.min(255, Math.round(target.shirt[1] * lum));
      data[i + 2] = Math.min(255, Math.round(target.shirt[2] * lum));
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

export interface BabyScreenRect {
  centerX: number;
  centerY: number;
  scale: number;
  hitRadiusX: number;
  hitRadiusY: number;
}

export function getBabyScreenTransform(
  baby: BabyEntity,
  width: number,
  height: number,
): BabyScreenRect {
  const horizonY = height * 0.6;
  const clampedZ = Math.max(0, Math.min(1.15, baby.z));
  const perspective = Math.pow(clampedZ, 1.42);

  // Scale proportional to viewport height: ~11% height at horizon -> ~55% height in foreground
  const baseUnit = height / 287;
  const minScaleFactor = 0.11;
  const maxScaleFactor = 0.55;
  const scale = baseUnit * (minScaleFactor + perspective * (maxScaleFactor - minScaleFactor));

  // Babies fan outward slightly as they get closer (perspective)
  const spreadFactor = 0.42 + perspective * 0.72;
  const wobble =
    baby.state === "crawling"
      ? Math.sin(baby.wobblePhase + clampedZ * 10) * baby.wobbleAmp * scale
      : 0;
  const centerX = width * 0.5 + baby.laneX * width * spreadFactor + wobble;

  // Start cleanly right on the horizon line and advance to foreground bottom
  const startY = horizonY - height * minScaleFactor * 0.18;
  const endY = height - height * maxScaleFactor * 0.44;
  const centerY = startY + perspective * (endY - startY);

  return {
    centerX,
    centerY,
    scale,
    hitRadiusX: 138 * scale,
    hitRadiusY: 132 * scale,
  };
}

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  elapsedTime = 0,
) {
  const horizonY = height * 0.6;

  // Blue sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGrad.addColorStop(0, "#006ee6");
  skyGrad.addColorStop(0.55, "#0080ff");
  skyGrad.addColorStop(1, "#209bff");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, horizonY + 10);

  // Drifting neon magenta/pink clouds matching Juego.mp4
  const drift1 = ((0.08 + elapsedTime * 0.032) % 1.36) - 0.18;
  const drift2 = ((0.88 - elapsedTime * 0.024) % 1.36 + 1.36) % 1.36 - 0.18;
  drawNeonCloud(
    ctx,
    width * drift1,
    height * 0.25,
    width * 0.26,
    height * 0.16,
  );
  drawNeonCloud(
    ctx,
    width * drift2,
    height * 0.31,
    width * 0.22,
    height * 0.14,
  );

  // Green ground gradient
  const groundGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  groundGrad.addColorStop(0, "#003f00");
  groundGrad.addColorStop(0.45, "#005e00");
  groundGrad.addColorStop(1, "#007a00");

  ctx.beginPath();
  ctx.moveTo(0, horizonY + 4);
  ctx.quadraticCurveTo(width * 0.5, horizonY - 8, width, horizonY + 4);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fillStyle = groundGrad;
  ctx.fill();

  // Crisp black horizon line
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 4);
  ctx.quadraticCurveTo(width * 0.5, horizonY - 8, width, horizonY + 4);
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawNeonCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const grad = ctx.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
  grad.addColorStop(0, "rgba(255, 0, 255, 0.92)");
  grad.addColorStop(0.45, "rgba(255, 20, 245, 0.72)");
  grad.addColorStop(1, "rgba(255, 0, 255, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawBaby(
  ctx: CanvasRenderingContext2D,
  baby: BabyEntity,
  width: number,
  height: number,
  sprites?: BabySprites,
) {
  const rect = getBabyScreenTransform(baby, width, height);

  ctx.save();
  if (baby.state === "crying") {
    const crySprite =
      sprites?.cryVariants[baby.variant] ?? sprites?.cryVariants[0] ?? null;
    if (crySprite) {
      drawCryingBabySprite(ctx, baby, rect, crySprite);
      ctx.restore();
      return;
    }
    drawCryingBaby(ctx, baby, rect);
  } else {
    const crawlSprite =
      sprites?.crawlVariants[baby.variant] ?? sprites?.crawlVariants[0] ?? null;
    if (crawlSprite) {
      drawCrawlingBabySprite(ctx, baby, rect, crawlSprite);
      ctx.restore();
      return;
    }
    drawCrawlingBaby(ctx, baby, rect);
  }
  ctx.restore();
}

function getSpriteSize(src: BabySpriteSource): { w: number; h: number } {
  if (src instanceof HTMLImageElement) {
    return { w: src.naturalWidth, h: src.naturalHeight };
  }
  return { w: src.width, h: src.height };
}

function drawCrawlingBabySprite(
  ctx: CanvasRenderingContext2D,
  baby: BabyEntity,
  rect: BabyScreenRect,
  img: BabySpriteSource,
) {
  const { centerX, centerY, scale } = rect;
  const crawl = Math.sin(baby.wobblePhase * 2.2 + baby.z * 26);
  const bob = Math.abs(crawl) * 6;
  const tilt = crawl * 0.045;
  const { w, h } = getSpriteSize(img);
  if (w === 0 || h === 0) return;

  ctx.save();
  ctx.translate(centerX, centerY - bob * scale);
  ctx.scale(scale, scale);

  // Ground shadow under crawling baby
  ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
  ctx.beginPath();
  ctx.ellipse(0, h * 0.48, w * 0.42, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(tilt);
  ctx.scale(1 + Math.abs(crawl) * 0.03, 1 - Math.abs(crawl) * 0.025);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawCryingBabySprite(
  ctx: CanvasRenderingContext2D,
  baby: BabyEntity,
  rect: BabyScreenRect,
  img: BabySpriteSource,
) {
  const { centerX, centerY, scale } = rect;
  const progress = 1 - Math.max(0, baby.cryTimer) / 0.85;
  const shakeX = Math.sin(progress * 44) * 5;
  // Brief recoil up, then slides down while crying like Juego.mp4 (00:03 & 00:10)
  const slideY =
    progress < 0.22
      ? -Math.sin((progress / 0.22) * Math.PI) * 14
      : Math.pow((progress - 0.22) / 0.78, 1.35) * 165;
  const popScale = scale * (1 + Math.sin(Math.min(1, progress * 2) * Math.PI) * 0.1);
  const fadeAlpha = baby.cryTimer < 0.18 ? Math.max(0, baby.cryTimer / 0.18) : 1;
  const { w, h } = getSpriteSize(img);
  if (w === 0 || h === 0) return;

  ctx.save();
  ctx.globalAlpha = fadeAlpha;
  ctx.translate(centerX + shakeX, centerY + slideY * scale);
  ctx.scale(popScale, popScale);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);

  // Glowing "GREAT!" / "PERFECT!" / "EXCELLENT" callout above baby head (matching Juego.mp4)
  ctx.font = "900 42px Arial, Impact, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.shadowColor = "#ff00cc";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#e60000";
  ctx.fillText(baby.callout, -4, -h / 2 - 14);
  ctx.shadowBlur = 6;
  ctx.fillText(baby.callout, -4, -h / 2 - 14);

  if (baby.bonusText) {
    ctx.font = "900 22px Arial, sans-serif";
    ctx.shadowColor = "#000000";
    ctx.shadowBlur = 4;
    ctx.fillStyle = "#35ff35";
    ctx.fillText(baby.bonusText, w * 0.34, -h * 0.12);
  }

  ctx.restore();
}

function drawCrawlingBaby(
  ctx: CanvasRenderingContext2D,
  baby: BabyEntity,
  rect: BabyScreenRect,
) {
  const { centerX, centerY, scale } = rect;
  const crawl = Math.sin(baby.wobblePhase * 2.2 + baby.z * 26);
  const bob = Math.abs(crawl) * 4;

  ctx.save();
  ctx.translate(centerX, centerY - bob * scale);
  ctx.scale(scale, scale);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2.4;

  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.24)";
  ctx.beginPath();
  ctx.ellipse(2, 74, 96, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Blue pants / crawling back leg sticking out right-rear (matching Image 2)
  ctx.fillStyle = PANTS_BLUE;
  ctx.beginPath();
  ctx.moveTo(-10, 22);
  ctx.quadraticCurveTo(38, 22, 68, 34);
  ctx.quadraticCurveTo(78, 52, 62, 62);
  ctx.quadraticCurveTo(30, 62, -22, 46);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Red sleeveless shirt torso
  ctx.fillStyle = SHIRT_RED;
  ctx.beginPath();
  ctx.moveTo(-50, -18);
  ctx.quadraticCurveTo(-2, -28, 46, -16);
  ctx.quadraticCurveTo(64, 16, 40, 44);
  ctx.quadraticCurveTo(0, 52, -40, 32);
  ctx.quadraticCurveTo(-56, 8, -50, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Black collar & right armhole shadow (matching Image 2)
  ctx.fillStyle = "#000000";
  ctx.beginPath();
  ctx.ellipse(-6, -15, 25, 11, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(45, -1, 10, 14, -0.45, 0, Math.PI * 2);
  ctx.fill();

  // Left chunky crawling arm bending down with flat splayed 5-finger hand (Image 2)
  const leftShift = crawl * 6;
  ctx.fillStyle = SKIN_PINK;
  ctx.beginPath();
  ctx.moveTo(-45, -12);
  ctx.quadraticCurveTo(-76, 4 + leftShift * 0.4, -76, 38 + leftShift);
  ctx.lineTo(-76, 56 + leftShift);
  // Splayed fingers on grass
  ctx.lineTo(-96, 70 + leftShift);
  ctx.lineTo(-86, 72 + leftShift);
  ctx.lineTo(-77, 64 + leftShift);
  ctx.lineTo(-81, 74 + leftShift);
  ctx.lineTo(-72, 74 + leftShift);
  ctx.lineTo(-68, 64 + leftShift);
  ctx.lineTo(-68, 74 + leftShift);
  ctx.lineTo(-59, 73 + leftShift);
  ctx.lineTo(-60, 63 + leftShift);
  ctx.lineTo(-52, 71 + leftShift);
  ctx.lineTo(-47, 67 + leftShift);
  ctx.lineTo(-52, 54 + leftShift);
  ctx.quadraticCurveTo(-52, 30 + leftShift * 0.4, -36, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Right chunky foreshortened crawling arm resting forward-right (Image 2)
  const rightShift = -crawl * 6;
  ctx.fillStyle = SKIN_PINK;
  ctx.beginPath();
  ctx.moveTo(46, -6);
  ctx.quadraticCurveTo(78, 12 + rightShift * 0.5, 82, 46 + rightShift);
  // Splayed hand on grass
  ctx.lineTo(90, 56 + rightShift);
  ctx.lineTo(84, 59 + rightShift);
  ctx.lineTo(79, 54 + rightShift);
  ctx.lineTo(80, 63 + rightShift);
  ctx.lineTo(72, 63 + rightShift);
  ctx.lineTo(70, 55 + rightShift);
  ctx.lineTo(66, 63 + rightShift);
  ctx.lineTo(58, 61 + rightShift);
  ctx.lineTo(59, 53 + rightShift);
  ctx.lineTo(50, 57 + rightShift);
  ctx.lineTo(47, 51 + rightShift);
  ctx.lineTo(56, 38 + rightShift * 0.7);
  ctx.quadraticCurveTo(54, 20 + rightShift * 0.4, 34, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Small low ears
  ctx.fillStyle = SKIN_PINK;
  ctx.beginPath();
  ctx.ellipse(-45, -39, 6, 10, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(36, -39, 6, 10, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Big bald slightly lumpy head with huge forehead (Image 2)
  ctx.fillStyle = SKIN_PINK;
  ctx.beginPath();
  ctx.moveTo(-42, -46);
  ctx.bezierCurveTo(-48, -82, -24, -95, -2, -93);
  ctx.bezierCurveTo(22, -94, 42, -78, 37, -45);
  ctx.bezierCurveTo(36, -24, 22, -13, -4, -13);
  ctx.bezierCurveTo(-28, -13, -41, -24, -42, -46);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wide-set almond eyes positioned in lower half of head
  drawCrawlingEye(ctx, -23, -44);
  drawCrawlingEye(ctx, 13, -44);

  // Thin upper eyelid / brow creases + subtle nose nostrils
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-31, -50);
  ctx.quadraticCurveTo(-23, -53, -15, -49);
  ctx.moveTo(5, -49);
  ctx.quadraticCurveTo(13, -53, 21, -50);
  // Button nose
  ctx.moveTo(-12, -37);
  ctx.quadraticCurveTo(-8, -35, -5, -37);
  ctx.quadraticCurveTo(-2, -39, 2, -37);
  ctx.quadraticCurveTo(5, -35, 8, -37);
  ctx.stroke();

  // Flat-bottomed open mouth with thick beige lip outline (Image 2)
  ctx.lineWidth = 1.8;
  ctx.fillStyle = "#d9ba98";
  ctx.beginPath();
  ctx.ellipse(-4, -24, 17, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#160707";
  ctx.beginPath();
  ctx.ellipse(-4, -24, 12, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCrawlingEye(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = "#ffffff";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(x, y, 7.2, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#000000";
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawCryingBaby(
  ctx: CanvasRenderingContext2D,
  baby: BabyEntity,
  rect: BabyScreenRect,
) {
  const { centerX, centerY, scale } = rect;
  const progress = 1 - Math.max(0, baby.cryTimer) / 0.75;
  const shakeX = Math.sin(progress * 42) * 5;
  const popScale = scale * (1 + Math.sin(progress * Math.PI) * 0.14);

  ctx.save();
  ctx.translate(centerX + shakeX, centerY - progress * 24 * scale);
  ctx.scale(popScale, popScale);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2.4;

  // Red vest torso upright (Image 1)
  ctx.fillStyle = SHIRT_RED;
  ctx.beginPath();
  ctx.moveTo(-48, 28);
  ctx.lineTo(-42, 95);
  ctx.lineTo(44, 95);
  ctx.lineTo(48, 28);
  ctx.quadraticCurveTo(0, 14, -48, 28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Thick black collar crescent & armhole shadow
  ctx.fillStyle = "#000000";
  ctx.beginPath();
  ctx.ellipse(0, 26, 28, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Left panicked raised arm + open 5 fingers (Image 1)
  ctx.fillStyle = SKIN_PINK;
  ctx.beginPath();
  ctx.moveTo(-46, 36);
  ctx.quadraticCurveTo(-78, 24, -84, -8);
  ctx.lineTo(-96, -24);
  ctx.lineTo(-90, -28);
  ctx.lineTo(-82, -16);
  ctx.lineTo(-82, -35);
  ctx.lineTo(-76, -35);
  ctx.lineTo(-74, -17);
  ctx.lineTo(-70, -34);
  ctx.lineTo(-65, -32);
  ctx.lineTo(-66, -15);
  ctx.lineTo(-60, -25);
  ctx.lineTo(-56, -21);
  ctx.lineTo(-60, 0);
  ctx.quadraticCurveTo(-56, 20, -40, 56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Right raised arm + curled fist (Image 1)
  ctx.beginPath();
  ctx.moveTo(46, 36);
  ctx.quadraticCurveTo(72, 24, 78, -6);
  ctx.quadraticCurveTo(92, -16, 86, -30);
  ctx.quadraticCurveTo(72, -38, 62, -24);
  ctx.quadraticCurveTo(56, -10, 62, 2);
  ctx.quadraticCurveTo(56, 22, 42, 56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Low small ears
  ctx.beginPath();
  ctx.ellipse(-43, -18, 7, 13, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(43, -18, 7, 13, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Tall egg/potato bald head with huge smooth forehead (Image 1)
  ctx.beginPath();
  ctx.moveTo(-43, -34);
  ctx.bezierCurveTo(-45, -78, -22, -92, 0, -92);
  ctx.bezierCurveTo(22, -92, 45, -78, 43, -34);
  ctx.bezierCurveTo(42, 4, 24, 20, 0, 20);
  ctx.bezierCurveTo(-24, 20, -42, 4, -43, -34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Squeezed-shut wrinkled crying eyes, furrow lines & nose scrunch (Image 1)
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  // Forehead furrow curves
  ctx.moveTo(-16, -58);
  ctx.quadraticCurveTo(-9, -46, -4, -52);
  ctx.moveTo(16, -58);
  ctx.quadraticCurveTo(9, -46, 4, -52);
  ctx.moveTo(-5, -45);
  ctx.quadraticCurveTo(0, -49, 5, -45);

  // Left squeezed eye + crow's feet wrinkles
  ctx.moveTo(-33, -44);
  ctx.quadraticCurveTo(-19, -36, -6, -40);
  ctx.moveTo(-34, -36);
  ctx.quadraticCurveTo(-20, -37, -7, -38);
  ctx.moveTo(-31, -29);
  ctx.quadraticCurveTo(-19, -34, -9, -35);

  // Right squeezed eye + crow's feet wrinkles
  ctx.moveTo(33, -44);
  ctx.quadraticCurveTo(19, -36, 6, -40);
  ctx.moveTo(34, -36);
  ctx.quadraticCurveTo(20, -37, 7, -38);
  ctx.moveTo(31, -29);
  ctx.quadraticCurveTo(19, -34, 9, -35);

  // Scrunched nose bridge & nostril bump
  ctx.moveTo(-10, -28);
  ctx.quadraticCurveTo(0, -35, 10, -28);
  ctx.moveTo(-12, -23);
  ctx.quadraticCurveTo(-6, -20, 0, -23);
  ctx.quadraticCurveTo(6, -20, 12, -23);
  ctx.stroke();

  // Huge screaming open mouth (Image 1)
  ctx.lineWidth = 2;
  ctx.fillStyle = "#e2c09e";
  ctx.beginPath();
  ctx.ellipse(0, -4, 20, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#0b0303";
  ctx.beginPath();
  ctx.ellipse(0, -3, 15, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Glowing "GREAT!" callout above baby head (matching Image 1)
  ctx.save();
  ctx.font = "900 34px Arial, Impact, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.shadowColor = "#ff00cc";
  ctx.shadowBlur = 16;
  ctx.fillStyle = "#e60000";
  ctx.fillText(baby.callout, 0, -102);
  ctx.shadowBlur = 6;
  ctx.fillText(baby.callout, 0, -102);
  ctx.restore();

  ctx.restore();
}

export function drawHitEffects(
  ctx: CanvasRenderingContext2D,
  effects: HitEffect[],
) {
  for (const fx of effects) {
    const t = fx.age / fx.duration;
    const alpha = Math.max(0, 1 - t);
    const radius = 34 + t * 76;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "#ffff00";
    ctx.lineCap = "round";
    ctx.lineWidth = 7 * (1 - t * 0.4);

    // Chunky yellow comic slap dashes radiating outward (matching f_040.png)
    const count = 12;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + ((fx.id + i) % 3) * 0.12;
      const r1 = radius * (0.55 + ((i * 7) % 3) * 0.08);
      const r2 = radius * (1.02 + ((i * 5) % 4) * 0.1);
      ctx.beginPath();
      ctx.moveTo(fx.x + Math.cos(angle) * r1, fx.y + Math.sin(angle) * r1);
      ctx.lineTo(fx.x + Math.cos(angle) * r2, fx.y + Math.sin(angle) * r2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawFlyswatter(
  ctx: CanvasRenderingContext2D,
  swatter: SwatterState,
  canvasWidth: number,
  canvasHeight: number,
) {
  const swatT =
    swatter.swatTimer > 0
      ? Math.sin((1 - swatter.swatTimer / swatter.swatDuration) * Math.PI)
      : 0;

  const angle = -0.22 + swatT * 0.34;
  const scale = 1 - swatT * 0.14;

  ctx.save();
  ctx.translate(swatter.x, swatter.y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  // Subtle shadow offset when hovering vs closer during swat
  const shadowOffset = (1 - swatT) * 14 + 4;
  ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
  ctx.beginPath();
  ctx.roundRect(-64 + shadowOffset, -76 + shadowOffset, 128, 152, 10);
  ctx.fill();

  // Outer brown paddle frame with transparent center cutout (evenodd)
  const paddleW = 128;
  const paddleH = 152;
  const left = -paddleW / 2;
  const top = -paddleH / 2;
  const border = 14;

  ctx.fillStyle = SWATTER_BROWN;
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2.4;

  // Draw brown outer frame with inner cutout
  ctx.beginPath();
  ctx.roundRect(left, top, paddleW, paddleH, 10);
  ctx.rect(
    left + border,
    top + border,
    paddleW - border * 2,
    paddleH - border * 2,
  );
  ctx.fill("evenodd");

  ctx.beginPath();
  ctx.roundRect(left, top, paddleW, paddleH, 10);
  ctx.stroke();
  ctx.strokeRect(
    left + border,
    top + border,
    paddleW - border * 2,
    paddleH - border * 2,
  );

  // Inner dark grid bars (leaving real transparent square holes!)
  const innerX = left + border;
  const innerY = top + border;
  const innerW = paddleW - border * 2;
  const innerH = paddleH - border * 2;

  const cols = 4;
  const rows = 5;
  const holeW = 15;
  const holeH = 16;
  const gapX = (innerW - cols * holeW) / (cols + 1);
  const gapY = (innerH - rows * holeH) / (rows + 1);

  ctx.fillStyle = SWATTER_DARK;
  ctx.beginPath();
  ctx.rect(innerX, innerY, innerW, innerH);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const hx = innerX + gapX + c * (holeW + gapX);
      const hy = innerY + gapY + r * (holeH + gapY);
      ctx.rect(hx, hy, holeW, holeH);
    }
  }
  ctx.fill("evenodd");

  // Brown tapered handle extending downward
  ctx.fillStyle = SWATTER_BROWN;
  ctx.beginPath();
  ctx.moveTo(-15, paddleH / 2 - 2);
  ctx.lineTo(-9, paddleH / 2 + 26);
  ctx.lineTo(-14, paddleH / 2 + 170);
  ctx.quadraticCurveTo(0, paddleH / 2 + 186, 15, paddleH / 2 + 170);
  ctx.lineTo(10, paddleH / 2 + 26);
  ctx.lineTo(16, paddleH / 2 - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Hanging hole at bottom of handle
  ctx.fillStyle = "#4d2100";
  ctx.beginPath();
  ctx.ellipse(0, paddleH / 2 + 158, 5, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cartoon arm & hand gripping handle (matching Image 1)
  const handY = paddleH / 2 + 64;
  ctx.fillStyle = "#ffd187";
  ctx.beginPath();
  ctx.moveTo(8, handY - 18);
  ctx.quadraticCurveTo(36, handY - 12, 46, handY + 14);
  // Arm stretching down-right toward bottom-right edge
  const armExtend = Math.max(canvasWidth, canvasHeight) * 0.45;
  ctx.lineTo(46 + armExtend * 0.45, handY + 14 + armExtend * 0.55);
  ctx.lineTo(4 + armExtend * 0.45, handY + 62 + armExtend * 0.55);
  ctx.lineTo(-8, handY + 46);
  // Fingers wrapping left side of handle
  ctx.lineTo(-34, handY + 42);
  ctx.lineTo(-16, handY + 34);
  ctx.lineTo(-38, handY + 28);
  ctx.lineTo(-16, handY + 20);
  ctx.lineTo(-42, handY + 12);
  ctx.lineTo(-16, handY + 6);
  ctx.lineTo(-38, handY - 4);
  ctx.lineTo(-12, handY - 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawHud(
  ctx: CanvasRenderingContext2D,
  width: number,
  score: number,
  exterminated: number,
  hudFlashTimer = 0,
) {
  ctx.save();
  const flashing = hudFlashTimer > 0;

  // Top-left: small flyswatter icon + "= <score>" in bright red (flashes white on hit)
  const leftX = 28;
  const topY = 24;
  drawMiniSwatterIcon(ctx, leftX, topY);

  ctx.font = "bold 28px Arial, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = flashing ? "#ffffff" : "#ff1f1f";
  ctx.fillText(`= ${score}`, leftX + 36, topY + 13);

  // Top-right: cute sitting baby icon + "/ <exterminated>" in bright green (flashes red on hit)
  const countText = `/ ${exterminated}`;
  ctx.font = "bold 28px Arial, sans-serif";
  const textW = ctx.measureText(countText).width;
  const rightMargin = 28;
  const iconCenterX = width - rightMargin - textW - 32;

  drawMiniBabyIcon(ctx, iconCenterX, topY + 14);

  ctx.fillStyle = flashing ? "#ff1f44" : "#24ff24";
  ctx.textAlign = "right";
  ctx.fillText(countText, width - rightMargin, topY + 14);

  ctx.restore();
}

function drawMiniSwatterIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#2b2b2b";
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 1.5;
  ctx.fillRect(0, 0, 26, 26);
  ctx.strokeRect(0, 0, 26, 26);

  ctx.strokeStyle = "#525252";
  ctx.lineWidth = 1.2;
  for (let i = 1; i <= 3; i++) {
    const pos = (26 / 4) * i;
    ctx.beginPath();
    ctx.moveTo(pos, 2);
    ctx.lineTo(pos, 24);
    ctx.moveTo(2, pos);
    ctx.lineTo(24, pos);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMiniBabyIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 1.4;

  // Sitting legs
  ctx.fillStyle = "#ffd1b3";
  ctx.beginPath();
  ctx.ellipse(-10, 12, 6, 4, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(10, 12, 6, 4, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Diaper & torso
  ctx.fillStyle = "#ffd1b3";
  ctx.beginPath();
  ctx.ellipse(0, 4, 8, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(0, 9, 9, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.fillStyle = "#ffd1b3";
  ctx.beginPath();
  ctx.arc(0, -8, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Blonde hair tuft
  ctx.fillStyle = "#f2cf1d";
  ctx.beginPath();
  ctx.moveTo(-6, -15);
  ctx.quadraticCurveTo(0, -23, 7, -15);
  ctx.quadraticCurveTo(2, -13, -6, -15);
  ctx.fill();
  ctx.stroke();

  // Eyes & smile
  ctx.fillStyle = "#000000";
  ctx.beginPath();
  ctx.arc(-3, -9, 1.3, 0, Math.PI * 2);
  ctx.arc(3, -9, 1.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, -5.5, 2.2, 0, Math.PI);
  ctx.stroke();

  ctx.restore();
}

export function drawSubtitle(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string,
) {
  ctx.save();
  ctx.font = "600 22px Arial, sans-serif";
  const paddingX = 18;
  const textWidth = ctx.measureText(text).width;
  const boxW = textWidth + paddingX * 2;
  const boxH = 38;
  const x = (width - boxW) / 2;
  const y = height - boxH - 16;

  ctx.fillStyle = "rgba(0, 0, 0, 0.78)";
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, 4);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, width / 2, y + boxH / 2 + 1);
  ctx.restore();
}
