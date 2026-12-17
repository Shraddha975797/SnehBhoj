// Finds the path along railway tracks between two points, for drawing train legs on the map.
const metres = (a, b) => Math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 105200);
const SNAP_M = 500;

export function buildGraph({ nodes, edges }) {
  const next = nodes.map(() => []);
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i], b = edges[i + 1], length = metres(nodes[a], nodes[b]);
    next[a].push([b, length]);
    next[b].push([a, length]);
  }
  return { nodes, next };
}

function push(heap, item) {
  let i = heap.push(item) - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (heap[parent][0] <= item[0]) break;
    heap[i] = heap[parent];
    i = parent;
  }
  heap[i] = item;
}

function pop(heap) {
  const top = heap[0], last = heap.pop();
  if (heap.length) {
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= heap.length) break;
      if (child + 1 < heap.length && heap[child + 1][0] < heap[child][0]) child += 1;
      if (heap[child][0] >= last[0]) break;
      heap[i] = heap[child];
      i = child;
    }
    heap[i] = last;
  }
  return top;
}

// Dijkstra from every track point near `from` to the best track point near `to`; null if there is none.
export function railPath({ nodes, next }, from, to) {
  const start = [from.lat, from.lng], end = [to.lat, to.lng];
  const cost = new Float64Array(nodes.length).fill(Infinity);
  const previous = new Int32Array(nodes.length).fill(-1);
  const heap = [];
  nodes.forEach((point, i) => {
    const away = metres(point, start);
    if (away <= SNAP_M) {
      cost[i] = away * 3;
      push(heap, [cost[i], i]);
    }
  });
  let best = -1, bestCost = Infinity;
  while (heap.length) {
    const [soFar, node] = pop(heap);
    if (soFar > cost[node]) continue;
    if (soFar >= bestCost) break;
    const away = metres(nodes[node], end);
    if (away <= SNAP_M && soFar + away * 3 < bestCost) {
      bestCost = soFar + away * 3;
      best = node;
    }
    for (const [other, length] of next[node]) {
      if (soFar + length < cost[other]) {
        cost[other] = soFar + length;
        previous[other] = node;
        push(heap, [cost[other], other]);
      }
    }
  }
  if (best < 0) return null;
  const path = [];
  for (let node = best; node >= 0; node = previous[node]) path.push(nodes[node]);
  path.reverse();
  return [start, ...path, end];
}
