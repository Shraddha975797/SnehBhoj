// Binary min-heap used as a priority queue.
// insert O(log n), extractMin O(log n), peek O(1).
// `compare(a, b)` returns a negative number when `a` has higher priority.
export default class MinHeap {
  #items = [];
  #compare;

  constructor(compare = (a, b) => a - b) {
    this.#compare = compare;
  }

  size() {
    return this.#items.length;
  }

  isEmpty() {
    return this.#items.length === 0;
  }

  peek() {
    return this.#items[0];
  }

  insert(item) {
    this.#items.push(item);
    this.#siftUp(this.#items.length - 1);
  }

  extractMin() {
    if (this.isEmpty()) return undefined;
    const min = this.#items[0];
    const last = this.#items.pop();
    if (!this.isEmpty()) {
      this.#items[0] = last;
      this.#siftDown(0);
    }
    return min;
  }

  #siftUp(index) {
    let i = index;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.#compare(this.#items[i], this.#items[parent]) >= 0) break;
      this.#swap(i, parent);
      i = parent;
    }
  }

  #siftDown(index) {
    let i = index;
    const n = this.#items.length;
    for (;;) {
      const left = 2 * i + 1;
      const right = left + 1;
      let smallest = i;
      if (left < n && this.#compare(this.#items[left], this.#items[smallest]) < 0) smallest = left;
      if (right < n && this.#compare(this.#items[right], this.#items[smallest]) < 0) smallest = right;
      if (smallest === i) return;
      this.#swap(i, smallest);
      i = smallest;
    }
  }

  #swap(a, b) {
    const held = this.#items[a];
    this.#items[a] = this.#items[b];
    this.#items[b] = held;
  }
}
