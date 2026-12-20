// ?perf overlay: what a frame costs on this screen and graphics card. Loaded only when asked for.
// Script time is measured around the frame function; graphics card time comes from a timer query where the browser offers one.
export function startPerf(renderer) {
  const el = document.createElement('pre');
  el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:50;margin:0;padding:8px 10px;font:11px/1.45 ui-monospace,Menlo,Consolas,monospace;color:#cfe3f5;background:rgba(6,10,18,.88);border:1px solid rgba(127,211,255,.25);border-radius:8px;pointer-events:none;white-space:pre';
  document.body.appendChild(el);
  const gl = renderer.getContext(), ext = gl.getExtension && gl.getExtension('EXT_disjoint_timer_query_webgl2');
  renderer.info.autoReset = false;   // count the whole frame, not only its last pass
  let t0 = 0, last = performance.now(), shown = last, n = 0, jsSum = 0, jsMax = 0, gapMax = 0, gpuSum = 0, gpuN = 0, query = null;
  const pending = [];
  return {
    begin() {
      const now = performance.now(); gapMax = Math.max(gapMax, now - last); last = now; t0 = now;
      renderer.info.reset();
      if (ext && !query) { query = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, query); }
    },
    end() {
      const now = performance.now(), js = now - t0; jsSum += js; jsMax = Math.max(jsMax, js); n++;
      if (ext && query) { gl.endQuery(ext.TIME_ELAPSED_EXT); pending.push(query); query = null; }
      while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = pending.shift();
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { gpuSum += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gpuN++; }
        gl.deleteQuery(q);
      }
      if (now - shown < 1000) return;
      const secs = (now - shown) / 1000, r = renderer.info.render, m = renderer.info.memory, c = renderer.domElement;
      const heap = performance.memory ? `\nscript memory   ${(performance.memory.usedJSHeapSize / 1048576).toFixed(0)} MB` : '';
      el.textContent =
        `frames/second   ${(n / secs).toFixed(0)}\n` +
        `longest gap     ${gapMax.toFixed(1)} ms\n` +
        `script / frame  ${(jsSum / n).toFixed(2)} ms (worst ${jsMax.toFixed(1)})\n` +
        `graphics card   ${gpuN ? (gpuSum / gpuN).toFixed(2) + ' ms / frame' : 'not reported by this browser'}\n` +
        `draw calls      ${r.calls}   triangles ${r.triangles.toLocaleString()}   points ${r.points.toLocaleString()}\n` +
        `textures ${m.textures}   geometries ${m.geometries}   shader programs ${renderer.info.programs ? renderer.info.programs.length : '?'}\n` +
        `canvas ${c.width} x ${c.height}   pixel ratio ${renderer.getPixelRatio()}` + heap;
      shown = now; n = 0; jsSum = jsMax = gapMax = gpuSum = gpuN = 0;
    }
  };
}
