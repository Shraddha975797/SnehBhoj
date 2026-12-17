import { useEffect, useState } from 'react';
import { buildGraph, railPath } from './rail';

// Road shapes for drawing only: travel times and stop order still come from the backend.
// Uses the free OSRM servers run by FOSSGIS (at most about one request a second).
// Train legs are traced over railway tracks saved in public/data/mumbai-rail.json (from OpenStreetMap).
// Any leg that cannot be traced is drawn as a straight line.
const SERVERS = {
  WALK: 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/',
  CYCLE: 'https://routing.openstreetmap.de/routed-bike/route/v1/driving/',
};
const GAP_MS = 1000;

const cache = new Map(); // key -> positions
const pending = new Map(); // key -> promise
let queue = Promise.resolve();

const straight = ({ from, to }) => [
  [from.lat, from.lng],
  [to.lat, to.lng],
];
const keyOf = ({ from, to, mode }) => `${mode}:${from.lng},${from.lat};${to.lng},${to.lat}`;

let railGraph = null;
function loadRail() {
  railGraph ??= fetch('/data/mumbai-rail.json')
    .then((response) => response.json())
    .then(buildGraph)
    .catch((error) => {
      railGraph = null;
      throw error;
    });
  return railGraph;
}

function fetchLeg(leg) {
  const key = keyOf(leg);
  if (leg.mode === 'TRAIN') {
    if (!pending.has(key)) {
      const run = loadRail()
        .then((graph) => {
          cache.set(key, railPath(graph, leg.from, leg.to) ?? straight(leg));
        })
        .catch(() => {
          pending.delete(key);
        });
      pending.set(key, run);
    }
    return pending.get(key);
  }
  if (!pending.has(key)) {
    const run = queue.then(async () => {
      const url = `${SERVERS[leg.mode]}${leg.from.lng},${leg.from.lat};${leg.to.lng},${leg.to.lat}?overview=full&geometries=geojson`;
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
        const data = await response.json();
        const road = data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng]);
        // keep the line attached to both markers, which may sit a little off the road
        const [start, end] = straight(leg);
        cache.set(key, [start, ...road, end]);
      } catch {
        pending.delete(key); // try again another time
      }
    });
    queue = run.then(() => new Promise((resolve) => setTimeout(resolve, GAP_MS)));
    pending.set(key, run);
  }
  return pending.get(key);
}

// legs: [{ from: {lat, lng}, to: {lat, lng}, mode }] -> one list of positions per leg
export function useRoadPaths(legs) {
  const [, setLoaded] = useState(0);
  const signature = legs.map(keyOf).join('|');

  useEffect(() => {
    let alive = true;
    legs
      .filter((leg) => (SERVERS[leg.mode] || leg.mode === 'TRAIN') && !cache.has(keyOf(leg)))
      .forEach((leg) => fetchLeg(leg).then(() => alive && setLoaded((n) => n + 1)));
    return () => {
      alive = false;
    };
  }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps

  return legs.map((leg) => cache.get(keyOf(leg)) ?? straight(leg));
}
