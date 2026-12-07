// Dijkstra's shortest paths with our MinHeap ("lazy" insertion). O((V + E) log V).
// Requires non-negative weights, which Graph guarantees.
import HashMap from './HashMap.js';
import MinHeap from './MinHeap.js';
import Stack from './Stack.js';

export function dijkstra(graph, source) {
  if (!graph.hasVertex(source)) throw new Error(`Unknown vertex ${source}`);

  const distances = new HashMap();
  const previous = new HashMap();
  const done = new HashMap();
  // ties are broken by vertex id so results are repeatable
  const heap = new MinHeap((a, b) => a.distance - b.distance || a.vertex - b.vertex);

  distances.set(source, 0);
  heap.insert({ vertex: source, distance: 0 });

  while (!heap.isEmpty()) {
    const { vertex, distance } = heap.extractMin();
    if (done.has(vertex)) continue; // an outdated heap entry
    done.set(vertex, true);

    for (const { to, weight } of graph.neighbours(vertex)) {
      const candidate = distance + weight;
      if (!distances.has(to) || candidate < distances.get(to)) {
        distances.set(to, candidate);
        previous.set(to, vertex);
        heap.insert({ vertex: to, distance: candidate });
      }
    }
  }

  return {
    source,
    distanceTo: (target) => (distances.has(target) ? distances.get(target) : Infinity),
    previousOf: (target) => previous.get(target),
    isReachable: (target) => distances.has(target),
    // Walk back through predecessors, then pop the stack to get source -> target order.
    pathTo(target) {
      if (!distances.has(target)) return null;
      const stack = new Stack();
      for (let current = target; current !== undefined; current = current === source ? undefined : previous.get(current)) {
        stack.push(current);
      }
      const path = [];
      while (!stack.isEmpty()) path.push(stack.pop());
      return path;
    },
  };
}
