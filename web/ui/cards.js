// Side panels that show one card at a time and rotate.
import { $ } from '../core/dom.js';
import { QS } from '../core/stage.js';
import { tl } from '../core/loading.js';

// Each side shows one card at a time and moves on every few seconds. Hovering pauses it, a pip jumps to a card, "All" shows everything.
export const tickers = [];
export function rotate(host, cards, secs) {
  host.classList.add('rot');
  const pips = document.createElement('div'); pips.className = 'pips'; host.appendChild(pips);
  let i = 0, hold = false, next = performance.now() + secs * 1000;
  const btns = cards.map((c, k) => { const b = document.createElement('button'); b.appendChild(document.createElement('i')); b.title = c.querySelector('h2')?.firstChild?.textContent?.trim() || 'Card ' + (k + 1); b.setAttribute('aria-label', b.title); b.addEventListener('click', () => show(k)); pips.appendChild(b); return b; });
  const all = document.createElement('button'); all.className = 'all'; all.textContent = 'All'; all.title = 'Show every card at once'; all.setAttribute('aria-pressed', false); pips.appendChild(all);
  all.addEventListener('click', () => all.setAttribute('aria-pressed', host.classList.toggle('all')));
  function show(k) { i = (k + cards.length) % cards.length; cards.forEach((c, j) => c.classList.toggle('on', j === i)); btns.forEach((b, j) => b.setAttribute('aria-pressed', j === i)); next = performance.now() + secs * 1000; }
  host.addEventListener('pointerenter', () => hold = true); host.addEventListener('pointerleave', () => { hold = false; next = performance.now() + secs * 1000; });
  tickers.push(() => { if (!hold && !host.classList.contains('all') && performance.now() > next) show(i + 1); });   // checked once a frame
  show(0);
}
rotate($('tr'), [...$('tr').querySelectorAll(':scope > .card')], 14);
rotate($('tl'), [$('sunCard'), $('clocksCard')], 20);
// switches this page in and out of hologram mode (the ?holo address), keeping any other settings in the address
$('lkgB').setAttribute('aria-pressed', QS.has('holo'));
$('lkgB').addEventListener('click', () => {
  const q = new URLSearchParams(location.search); q.delete('display'); q.delete('v');
  if (q.has('holo')) q.delete('holo'); else q.set('holo', '1');
  const t = q.toString(); location.href = location.pathname + (t ? '?' + t : '') + location.hash;
});
$('layB').addEventListener('click', () => $('layB').setAttribute('aria-pressed', $('bot').classList.toggle('lay')));
$('more').addEventListener('click', () => { const o = $('tr').classList.toggle('open'); $('more').setAttribute('aria-pressed', o); });
