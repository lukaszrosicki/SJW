export interface SnowParams { start: number; max: number; endK: number }
export const DEFAULTS: SnowParams;
export function thickness(xm: number, kr: number, p: SnowParams): number;
export function polyY(poly: [number, number][], x: number): number;
export function simplify(pts: [number, number][], tol: number): [number, number][];
export function snowLine(ground: [number, number][], edgeX: number, endX: number, kr: number, pk: number, params?: SnowParams, tol?: number): [number, number][];
export const SNOW_ELEMENT_RE: RegExp;
export function snowPathD(pts: [number, number][]): string;
export function snowElement(pts: [number, number][]): string;
export function removeSnow(svg: string): string;
export function insertSnow(svg: string, pts: [number, number][]): string;
