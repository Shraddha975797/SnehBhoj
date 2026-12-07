// Undirected weighted graph as an adjacency list (our HashMap of neighbour lists).
// Vertices are location ids; weights are travel times in minutes.
import HashMap from './HashMap.js';

export default class Graph {
  #adjacency = new HashMap();

  addVertex(id) {
    if (!this.#adjacency.has(id)) this.#adjacency.set(id, []);
    return this;
  }

  hasVertex(id) {
    return this.#adjacency.has(id);
  }

  vertices() {
    return this.#adjacency.keys();
  }

  #require(id) {
    if (!this.#adjacency.has(id)) throw new Error(`Unknown vertex ${id}`);
    return this.#adjacency.get(id);
  }

  addEdge(from, to, weight, { blocked = false, mode = 'WALK' } = {}) {
    if (from === to) throw new Error('A vertex cannot connect to itself');
    if (!Number.isFinite(weight) || weight <= 0) throw new Error('Edge weight must be positive');
    const fromList = this.#require(from);
    const toList = this.#require(to);
    if (fromList.some((e) => e.to === to)) throw new Error(`Vertices ${from} and ${to} are already connected`);
    // one shared record, so blocking affects both directions
    const record = { weight, blocked, mode };
    fromList.push({ to, record });
    toList.push({ to: from, record });
    return this;
  }

  removeEdge(from, to) {
    const drop = (list, target) => {
      const index = list.findIndex((e) => e.to === target);
      if (index >= 0) list.splice(index, 1);
      return index >= 0;
    };
    const removed = drop(this.#require(from), to);
    drop(this.#require(to), from);
    return removed;
  }

  setBlocked(from, to, blocked) {
    const edge = this.#require(from).find((e) => e.to === to);
    if (!edge) return false;
    edge.record.blocked = blocked;
    return true;
  }

  // Usable neighbours only: blocked connections are left out.
  neighbours(id) {
    const list = this.#require(id);
    const open = [];
    for (const { to, record } of list) if (!record.blocked) open.push({ to, weight: record.weight, mode: record.mode });
    return open;
  }
}

// Builds the graph from database rows.
export function buildGraph(locations, edges) {
  const graph = new Graph();
  for (const location of locations) graph.addVertex(location.id);
  for (const edge of edges) {
    graph.addEdge(edge.from_id, edge.to_id, edge.time_min, { blocked: edge.blocked, mode: edge.mode });
  }
  return graph;
}
