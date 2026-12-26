// Chỉ nhớ địa điểm đã lưu trên thiết bị, không lưu tọa độ GPS của máy.
const LIMIT = 20;
export function readFavorites(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value.filter((p) => {
    if (!p || typeof p.id !== 'string' || !/^\d+$/.test(p.id) || typeof p.name !== 'string' || typeof p.province !== 'string' || typeof p.pcode !== 'string' || ![0, 1, 2].includes(p.type) || !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || seen.has(p.id)) return false;
    seen.add(p.id); return true;
  }).slice(0, LIMIT);
}
export function toggleFavorite(value, place) {
  const old = readFavorites(value);
  if (old.some(p => p.id === place.id)) return old.filter(p => p.id !== place.id);
  if (old.length >= LIMIT) return old;
  return readFavorites([...old, place]);
}
export { LIMIT };
