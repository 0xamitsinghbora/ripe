/** Minimal MMKV interface so pure logic and unit tests run in Node without native bindings. */
export type StorageLike = {
  getString: (key: string) => string | undefined;
  getNumber: (key: string) => number | undefined;
  set: (key: string, value: string | number | boolean) => void;
  delete: (key: string) => void;
};
