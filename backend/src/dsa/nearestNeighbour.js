// Nearest FEASIBLE stop heuristic. A delivery is feasible only after its pickup.
// A MinHeap holds the candidates at each step. O(k^2 log k) for k tasks.
import MinHeap from './MinHeap.js';
import Queue from './Queue.js';

export function nearestNeighbour(start, orders, matrix) {
  // pickups waiting to be considered, in order of creation
  const waiting = new Queue(orders.map((order) => ({ type: 'PICKUP', orderId: order.id, location: order.pickup, deadline: order.deadline, order })));
  let open = [];
  while (!waiting.isEmpty()) open.push(waiting.dequeue());

  const route = [];
  let here = start;
  while (open.length) {
    // closest first; ties go to the earlier deadline, then the lower order id
    const heap = new MinHeap((a, b) => a.distance - b.distance || a.task.deadline - b.task.deadline || a.task.orderId - b.task.orderId);
    for (let index = 0; index < open.length; index += 1) {
      heap.insert({ index, task: open[index], distance: matrix.distance(here, open[index].location) });
    }
    const { index, task } = heap.extractMin();
    open.splice(index, 1);
    if (task.type === 'PICKUP') {
      const { order } = task;
      open.push({ type: 'DROP', orderId: order.id, location: order.destination, deadline: order.deadline });
    }
    route.push({ type: task.type, orderId: task.orderId, location: task.location, deadline: task.deadline });
    here = task.location;
  }
  return route;
}
