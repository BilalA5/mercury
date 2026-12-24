export type Profile = 'chrome' | 'midas' | 'onyx';
export interface Metal {
  studio: 0 | 1 | 2; f0: [number, number, number]; rough: number; exposure: number; width: number; bezel: number;
  flow: number; speed: number; grain: number; fringe: number; iridescence: number; sweep: number; shadow: number; glow: number; calm?: number;
}
export interface MercuryOptions { material?: Partial<Metal>; light?: { azimuth: number }; maxDpr?: number; forceFallback?: boolean; allowSoftware?: boolean }
export interface MercuryHandle {
  readonly active: boolean; readonly reason?: string;
  refresh(): void; invalidate(): void; set(el: Element, next: Partial<Metal>): void; setLight(next: { azimuth: number }): void;
  ripple(el: Element, x?: number, y?: number): void; stats(): Record<string, unknown>;
  benchmark?(redraws?: number): { redraw: number; metal: number; copy: number; script: number }; destroy(): void;
}
export const PROFILES: Record<Profile, Metal>;
export function mercury(root?: Document | Element, options?: MercuryOptions): MercuryHandle;
