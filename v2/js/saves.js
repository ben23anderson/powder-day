// Saved resorts. Each has its own slot in this browser, and an index lists them for the menu.
const KEY = 'powder-day-v2', INDEX = KEY + '.index', slotKey = (id) => `${KEY}.slot.${id}`;
/** @private */
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
/** @private Writing can fail in private browsing, or when the browser's allowance is full. */
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

// Newest first. The single save from before there were slots becomes the first one.
export function saves() {
  let list = read(INDEX);
  const old = !list && read(KEY);
  if (old) { writeSave(newId(), { name: 'Granite Ridge', ...old }); list = read(INDEX); }
  return (list || []).sort((a, b) => b.at - a.at);
}
export const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
export const readSave = (id) => read(slotKey(id));

// Save a resort, and note what its card in the menu shows. True if it worked.
export function writeSave(id, d, thumb) {
  const list = read(INDEX) || [], was = list.find((e) => e.id === id);
  if (!write(slotKey(id), d)) return false;
  const card = { id, name: d.name, stage: d.stage, winter: d.season?.no || 1, day: d.season?.day || d.dayNo, cash: d.cash, free: !!d.free, lifts: d.lifts.length, trails: d.trails.length, at: Date.now(), thumb: thumb || was?.thumb };
  return write(INDEX, [card, ...list.filter((e) => e !== was)]);
}
export function setThumb(id, thumb) { write(INDEX, saves().map((e) => (e.id === id ? { ...e, thumb } : e))); }
export function renameSave(id, name) { const d = readSave(id); d.name = name; write(slotKey(id), d); write(INDEX, saves().map((e) => (e.id === id ? { ...e, name } : e))); }
export function deleteSave(id) { write(INDEX, saves().filter((e) => e.id !== id)); try { localStorage.removeItem(slotKey(id)); } catch { /* nothing was stored */ } }
export function copySave(id) { const d = readSave(id); return writeSave(newId(), { ...d, name: `${d.name} copy`.slice(0, 28) }, saves().find((e) => e.id === id)?.thumb); }

// Names end up on the page, so anything that could be read as markup is dropped.
export const plain = (s) => s.replace(/[<>&"'`]/g, (c) => (c === "'" ? '’' : ''));
/** @private */
const scrub = (v) => (typeof v === 'string' ? plain(v) : Array.isArray(v) ? v.map(scrub) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, q]) => [plain(k), scrub(q)])) : v);

// Read an exported resort. Returns its data, or null if it isn't one.
export function parseSave(text) {
  try {
    const d = scrub(JSON.parse(text));
    return d.date && [d.lifts, d.trails, d.buildings, d.trees].every(Array.isArray) && d.stage >= 0 && d.stage <= 3 ? { name: 'Imported resort', ...d } : null;
  } catch { return null; }
}
