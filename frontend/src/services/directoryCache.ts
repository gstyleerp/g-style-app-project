import { clear, createStore, getMany, keys, setMany } from "idb-keyval";
import type { SyncData, Timestamps } from "./api/endpoints";

const store = createStore("g-style-directories", "directories");
const stampKey = (id: string) => `timestamp:${id}`;

export async function readTimestamps(): Promise<Timestamps> {
  // Не загружаем в память сами справочники и не отправляем метки без данных.
  const ids = (await keys<string>(store)).filter((id) => id.startsWith("directory"));
  const stamps = await getMany<string | null>(ids.map(stampKey), store);
  const timestamps: Timestamps = {};
  ids.forEach((id, index) => {
    const stamp = stamps[index];
    if (typeof stamp === "string" || stamp === null) timestamps[id] = stamp;
  });
  return timestamps;
}

export async function saveDirectories(items: SyncData["items"]) {
  const entries: [string, unknown][] = [];
  for (const [id, item] of Object.entries(items)) {
    if (item.status === "success") {
      entries.push([id, item.data], [stampKey(id), item.timestamp]);
    }
  }
  // setMany записывает данные и их метки в одной транзакции.
  if (entries.length) await setMany(entries, store);
}

export function clearDirectories() {
  return clear(store);
}
