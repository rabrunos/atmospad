import { PAD_STORE, SETTINGS_STORE } from "../config/constants.js";
import { getObjectStore, requestToPromise } from "./indexed-db.js";

export function getAllPads(db) {
  return requestToPromise(getObjectStore(db, PAD_STORE).getAll(), []);
}

export function savePad(db, pad) {
  return requestToPromise(getObjectStore(db, PAD_STORE, "readwrite").put(pad));
}

export function deletePadFromDb(db, padId) {
  return requestToPromise(getObjectStore(db, PAD_STORE, "readwrite").delete(padId));
}

export async function loadGlobalConfig(db) {
  try {
    const result = await requestToPromise(getObjectStore(db, SETTINGS_STORE).get("global"), null);
    return result?.value || null;
  } catch {
    return null;
  }
}

export async function saveGlobalConfig(db, value) {
  if (!db) return;

  try {
    await requestToPromise(getObjectStore(db, SETTINGS_STORE, "readwrite").put({
      id: "global",
      value
    }));
  } catch {}
}
