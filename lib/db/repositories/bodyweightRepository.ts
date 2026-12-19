import { createJsonStore } from "../../storage/mmkv";
import generateId from "../id";

/** One weigh-in: when it was, and the weight in kg (shown in the user's unit). */
export type WeighIn = { id: string; at: number; kg: number };

export const WEIGH_INS_KEY = "weigh_ins";

const store = createJsonStore<WeighIn[]>(WEIGH_INS_KEY, []);

export const getWeighIns = store.get;

export function addWeighIns(entries: readonly Omit<WeighIn, "id">[]): void {
  if (entries.length === 0) return;
  store.save([...store.get(), ...entries.map((entry) => ({ id: generateId(), ...entry }))]);
}

/** Saves one weigh-in and returns its id, for Undo. */
export function addWeighIn(entry: Omit<WeighIn, "id">): string {
  const id = generateId();
  store.save([...store.get(), { id, ...entry }]);
  return id;
}

export function removeWeighIn(id: string): void {
  store.save(store.get().filter((entry) => entry.id !== id));
}

export const resetWeighIns = store.clear;
