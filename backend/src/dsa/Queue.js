// FIFO queue as a linked list: enqueue, dequeue and peek are all O(1).
export default class Queue {
  #head = null;
  #tail = null;
  #size = 0;

  constructor(items = []) {
    for (const item of items) this.enqueue(item);
  }

  size() {
    return this.#size;
  }

  isEmpty() {
    return this.#size === 0;
  }

  enqueue(value) {
    const node = { value, next: null };
    if (this.#tail) this.#tail.next = node;
    else this.#head = node;
    this.#tail = node;
    this.#size += 1;
  }

  dequeue() {
    if (!this.#head) return undefined;
    const { value } = this.#head;
    this.#head = this.#head.next;
    if (!this.#head) this.#tail = null;
    this.#size -= 1;
    return value;
  }

  peek() {
    return this.#head?.value;
  }
}
