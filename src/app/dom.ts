/** An element of index.html by id. */
export const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** Seeds only choose the wind and the judges' marks; the simulation itself never calls Math.random. */
export const randomSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0] as number;
