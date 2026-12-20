// The time the page is showing. Everything reads sim (milliseconds), speed (1 = live) and A (Sun and Moon at sim);
// only the time controls, the display link and the frame loop change them, through the setters.
import { astro } from './astro.js';

export let sim = Date.now(), speed = 1, A = astro(sim);
export const setSim = v => { sim = v; };
export const setRate = v => { speed = v; };
export const setAstro = v => { A = v; };
export const isLive = () => speed === 1 && Math.abs(sim - Date.now()) < 5000;
