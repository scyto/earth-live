// Time controls: live, and replay of the last 24 hours at a chosen speed. Never ahead of now.
import { $ } from '../core/dom.js';
import { isLive, setRate, setSim, sim, speed } from '../core/clock.js';

// Time only ever runs live or replays the past: the speed buttons set how fast the last 24 hours are replayed,
// and a replay that catches up with the present goes back to live. Nothing is shown ahead of now, because
// earthquakes, weather and events cannot be predicted.
export let replaySpeed = 3600;
export function setSpeed(s, b) {
  if (s === 1) setSim(Date.now());                                  // Live
  else if (s > 1) { replaySpeed = s; if (sim > Date.now() - 5000) setSim(Date.now() - 864e5); }   // a speed pressed while live starts the replay
  setRate(s); showSpeed();
}
export function showSpeed() {
  const rep = !isLive();
  document.querySelectorAll('[data-s]').forEach(x => { const v = +x.dataset.s; x.setAttribute('aria-pressed', v === 1 ? !rep : v === 0 ? speed === 0 : rep && v === replaySpeed); });
  $('replay').setAttribute('aria-pressed', rep);
}
document.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => setSpeed(+b.dataset.s, b)));
$('replay').addEventListener('click', () => { setSim(Date.now() - 864e5); setSpeed(replaySpeed); });
