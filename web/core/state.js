// What the viewer has switched on or off. A layer is on unless its entry here is false.
export const layerOn = {};

// The data being shown: the latest earthquakes, aurora, space weather and events, however they arrived.
export let live = null;
export const setLive = v => { live = v; };
