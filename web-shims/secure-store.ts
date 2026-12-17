const mem = new Map<string, string>();
const ls = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return mem.get(k) ?? null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { mem.set(k, v); } }, del: (k: string) => { try { localStorage.removeItem(k); } catch { mem.delete(k); } } };
export const getItemAsync = async (k: string) => ls.get("la.ss." + k);
export const setItemAsync = async (k: string, v: string) => ls.set("la.ss." + k, v);
export const deleteItemAsync = async (k: string) => ls.del("la.ss." + k);
export const getItem = (k: string) => ls.get("la.ss." + k);
export const setItem = (k: string, v: string) => ls.set("la.ss." + k, v);
