import { Answer, Comment, Landed, Review } from './greenroom';

/** A finished talk with its recording and feedback. Kept in this browser only. */
export interface Take { id: number; venue: string; report: any; moments: { t: number; kind: string; text: string }[]; landed: Landed[]; audio: Blob | null; review: Review | null; points: { text: string; done: boolean }[] | null; comments: Comment[] | null; answers: Answer[] | null; }

let db: Promise<IDBDatabase> | null = null;
const wait = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const open = () => (db ??= new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('greenroom', 1); r.onupgradeneeded = () => r.result.createObjectStore('takes', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); }; }));
const store = async (mode: IDBTransactionMode = 'readonly') => (await open()).transaction('takes', mode).objectStore('takes');

export const takes = {
  async put(t: Take) { await wait((await store('readwrite')).put(t)); },
  async get(id: number) { return (await wait((await store()).get(id))) as Take | undefined; },
  async ids() { return (await wait((await store()).getAllKeys())) as number[]; },
  async remove(id: number) { await wait((await store('readwrite')).delete(id)); },
  async clear() { await wait((await store('readwrite')).clear()); },
  /** Recordings take space: only the newest are kept. Scores stay. */
  async prune(n: number) { for (const id of (await this.ids()).sort((a, b) => b - a).slice(n)) await this.remove(id); },
};
