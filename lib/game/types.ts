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
  /** Current state */
  state: "crawling" | "crying";
  /** Remaining time in crying state before disappearing */
  cryTimer: number;
  /** Floating callout word when hit */
  callout: string;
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
