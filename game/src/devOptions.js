// Options for development, read from the page address: ?pilot=auto lets the demonstration pilot fly,
// ?mission=slalom starts a mission at once, ?warp=8 runs time faster, ?view=cockpit picks the view,
// ?debug exposes the running game to the console.

export function readDevOptions(search) {
  const params = new URLSearchParams(search);
  return {
    autoPilot: params.get('pilot') === 'auto',
    mission: params.get('mission'),
    warp: Math.max(1, Math.min(40, Number(params.get('warp')) || 1)),
    view: params.get('view'),
    debug: params.has('debug'),
  };
}
