// Hash map with separate chaining. get / set / delete are O(1) on average, O(n) worst case.
// The table doubles when the load factor passes 0.75.
export default class HashMap {
  #buckets;
  #size = 0;

  constructor(capacity = 16) {
    this.#buckets = Array.from({ length: Math.max(1, capacity) }, () => []);
  }

  get size() {
    return this.#size;
  }

  // Polynomial string hash. Numbers and strings with the same text are different keys.
  #index(key) {
    const text = `${typeof key}:${key}`;
    let hash = 0;
    for (let i = 0; i < text.length; i += 1) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) >>> 0;
    return hash % this.#buckets.length;
  }

  #find(key) {
    const bucket = this.#buckets[this.#index(key)];
    for (let i = 0; i < bucket.length; i += 1) {
      if (bucket[i].key === key) return { bucket, position: i };
    }
    return { bucket, position: -1 };
  }

  set(key, value) {
    const { bucket, position } = this.#find(key);
    if (position >= 0) {
      bucket[position].value = value;
      return this;
    }
    bucket.push({ key, value });
    this.#size += 1;
    if (this.#size / this.#buckets.length > 0.75) this.#resize();
    return this;
  }

  get(key) {
    const { bucket, position } = this.#find(key);
    return position >= 0 ? bucket[position].value : undefined;
  }

  has(key) {
    return this.#find(key).position >= 0;
  }

  delete(key) {
    const { bucket, position } = this.#find(key);
    if (position < 0) return false;
    bucket.splice(position, 1);
    this.#size -= 1;
    return true;
  }

  entries() {
    const all = [];
    for (const bucket of this.#buckets) for (const entry of bucket) all.push([entry.key, entry.value]);
    return all;
  }

  keys() {
    return this.entries().map(([key]) => key);
  }

  #resize() {
    const old = this.#buckets;
    this.#buckets = Array.from({ length: old.length * 2 }, () => []);
    this.#size = 0;
    for (const bucket of old) for (const { key, value } of bucket) this.set(key, value);
  }
}
