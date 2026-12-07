// One place that decides each collector's colour, so the table, route list,
// selector and map line always match. Chosen to stay distinct on map tiles.
const COLLECTOR_COLORS = [
  '#a8432a', // brick
  '#1d5c85', // ink blue
  '#7b3b73', // plum
  '#8a6210', // ochre
  '#2c6a4c', // leaf
  '#524296', // violet
  '#93304a', // wine
  '#47535e', // slate
];

export function collectorColor(id) {
  const index = Math.abs(Number(id) - 1) % COLLECTOR_COLORS.length;
  return COLLECTOR_COLORS[index] ?? COLLECTOR_COLORS[0];
}

export function initials(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return `${words[0][0]}${last}`.toUpperCase();
}
