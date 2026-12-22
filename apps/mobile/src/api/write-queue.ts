// Each repository owns its own queue. A rejected write reaches its caller,
// but must not block later writes or reads waiting for earlier work.
export function createWriteQueue() {
  let tail = Promise.resolve();
  return {
    run<T>(operation: () => Promise<T>) {
      const result = tail.then(operation);
      tail = result.then(() => {}, () => {});
      return result;
    },
    settled: () => tail,
  };
}
