export type BabyVariant = 0 | 1 | 2;

export interface BabyEntity {
  id: number;
  /** Horizontal normalized anchor around center (-0.42 to +0.42 of canvas width) */
  laneX: number;
  /** Depth progress from horizon (0.04) toward player (1.0 = reached you!) */
  z: number;
  /** Base forward speed in z-units per second */
  speed: number;
  /** Subtle horizontal wobble phase */
  wobblePhase: number;
  wobbleAmp: number;
  /** Color palette variant matching video frames (pink/red, peach/pink, peach/orange) */
  variant: BabyVariant;
  /** Current state */
  state: "crawling" | "crying";
  /** Remaining time in crying state before disappearing */
  cryTimer: number;
  /** Floating callout word when hit */
  callout: string;
  /** Optional bonus label (e.g. "Bonus (+100)") */
  bonusText?: string;
}

export interface HitEffect {
  id: number;
  x: number;
  y: number;
  age: number;
  duration: number;
}

export interface SwatterState {
  x: number;
  y: number;
  /** Remaining swat animation time in seconds */
  swatTimer: number;
  swatDuration: number;
}
