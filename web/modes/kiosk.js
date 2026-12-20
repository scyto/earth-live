// ?kiosk: for a screen that is left running with nobody at it (a wall screen, a Looking Glass on a shelf).
// The tour runs by itself, the controls and the pointer get out of the way, the screen is asked to stay awake,
// and the page reloads itself when a newer build or newer data has been published (see the version check in app.js).
// Touching the page brings the controls back and stops the tour as usual; both resume when it is left alone again.
import { $ } from '../core/dom.js';
import { QS, qnum, DISPLAY } from '../core/stage.js';
import { setTour, tourOn, lastTouch } from '../ui/tour.js';

export const KIOSK = QS.has('kiosk');
export const VERSION_CHECK_S = KIOSK ? Math.max(5, qnum('check', 600)) : 600;   // how often to look for a newer version
const HIDE_AFTER = 30000, TOUR_AFTER = 120000;
export let lastSeen = -1e9;   // the last time anyone moved the pointer or pressed a key, anywhere on the page
export const kioskIdle = () => performance.now() - Math.max(lastSeen, lastTouch) > HIDE_AFTER;

if (KIOSK) {
  document.body.classList.add('kiosk', 'kiosk-idle');
  // A browser sends a pointer-move of its own when a page loads under a resting pointer. That is not a person, so a move
  // counts only when the pointer is somewhere other than where it was last seen; the first one just records the place.
  let px = null, py = null;
  ['pointermove', 'pointerdown', 'keydown', 'wheel'].forEach(ev => addEventListener(ev, e => {
    if (ev === 'pointermove') { const still = px === null || (e.clientX === px && e.clientY === py); px = e.clientX; py = e.clientY; if (still) return; }
    lastSeen = performance.now(); document.body.classList.remove('kiosk-idle');
  }, { passive: true }));
  setInterval(() => {
    const quiet = performance.now() - Math.max(lastSeen, lastTouch);
    document.body.classList.toggle('kiosk-idle', quiet > HIDE_AFTER);
    if (!DISPLAY && !tourOn && $('load').classList.contains('done') && quiet > TOUR_AFTER) setTour(true);
  }, 1000);
  // Ask the screen to stay on. Browsers drop the request when the tab is hidden, so it is asked again when the tab returns.
  const awake = () => { if (navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').catch(() => {}); };
  awake(); document.addEventListener('visibilitychange', awake);
}
