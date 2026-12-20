// Plain numbers shared by every part of the page. Nothing here touches the document or three.js, so tests can import it.
export const D2R = Math.PI / 180, R2D = 180 / Math.PI, RE = 6371;
export const wrap = x => ((x + 540) % 360) - 180;
export function gcDist(a1, o1, a2, o2) { const p = D2R; return Math.acos(Math.min(1, Math.sin(a1 * p) * Math.sin(a2 * p) + Math.cos(a1 * p) * Math.cos(a2 * p) * Math.cos((o1 - o2) * p))) * RE; }
