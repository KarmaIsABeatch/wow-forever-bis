/** "My character": the raider id the reader chose, kept in this browser only. */
import { useSyncExternalStore } from "react";
import { store, stored } from "./storage";

const KEY = "me";
const listeners = new Set<() => void>();
let me = read();

function read(): number | null {
  const id = Number(stored(KEY));
  return Number.isInteger(id) && id > 0 ? id : null;
}
function subscribe(on: () => void) {
  listeners.add(on);
  return () => void listeners.delete(on);
}
export function setMe(id: number | null) {
  me = id;
  store(KEY, id === null ? null : String(id));
  for (const on of listeners) on();
}
export const useMe = () => [useSyncExternalStore(subscribe, () => me), setMe] as const;
