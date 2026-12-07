import L from 'leaflet';

// Markers are drawn with HTML + CSS (styles/map.css), so no marker image files are needed.
//   HOME = circle, STATION = square, OFFICE = diamond.
const LETTERS = { HOME: 'H', STATION: 'S', OFFICE: 'O' };
const cache = new Map();

function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

export function placeIcon(type, { selected = false, faded = false } = {}) {
  return cached(`place-${type}-${selected}-${faded}`, () =>
    L.divIcon({
      className: `pin pin--${type.toLowerCase()} ${selected ? 'is-selected' : ''} ${faded ? 'is-faded' : ''}`,
      html: `<span class="pin__shape"></span><span class="pin__letter">${LETTERS[type] ?? '?'}</span>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
      popupAnchor: [0, -12],
    }),
  );
}

// A numbered stop on a collector's route. kind: start | stop | end
export function stopIcon(label, color, kind = 'stop') {
  return cached(`stop-${label}-${color}-${kind}`, () => {
    const width = Math.max(28, String(label).length * 8 + 16);
    return L.divIcon({
      className: `stop-pin stop-pin--${kind}`,
      html: `<span style="--stop-color:${color}">${label}</span>`,
      iconSize: [width, 28],
      iconAnchor: [width / 2, 34],
      popupAnchor: [0, -32],
    });
  });
}

export const pickIcon = () =>
  cached('pick', () => L.divIcon({ className: 'pick-pin', html: '<span></span>', iconSize: [18, 18], iconAnchor: [9, 9] }));
