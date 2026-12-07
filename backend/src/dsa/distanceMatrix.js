// Shortest travel times between the places of one optimisation run.
// Dijkstra runs once per distinct source and the result is cached for this matrix only,
// so a changed network can never leave stale values behind.
import HashMap from './HashMap.js';
import { dijkstra } from './dijkstra.js';

export default class DistanceMatrix {
  #graph;
  #cache = new HashMap();

  constructor(graph) {
    this.#graph = graph;
  }

  #from(source) {
    if (!this.#cache.has(source)) this.#cache.set(source, dijkstra(this.#graph, source));
    return this.#cache.get(source);
  }

  distance(a, b) {
    return this.#from(a).distanceTo(b);
  }

  path(a, b) {
    return this.#from(a).pathTo(b);
  }

  isReachable(a, b) {
    return this.#from(a).isReachable(b);
  }
}
