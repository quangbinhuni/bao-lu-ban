// Mô hình nước dâng đơn giản: nước tràn từ sông sang mọi ô đất thấp hơn mặt nước và nối liền với sông.
// Không tính tốc độ chảy, đê, cống, thoát nước. Địa hình Copernicus 30 m gộp thành ô khoảng 120 m, sai số vài mét.
export const N = 256;

// q0: lượng nước ngày thường. Tại qRef mặt nước là hRef mét. hRef chọn sao cho vùng ngập tính ra trùm được
// vùng nước mà vệ tinh Sentinel-1 thấy lúc 18:05 ngày 18/10/2020 (xem test/flood.test.js).
export const AREAS = {
  'le-thuy': { file: 'lethuy', name: 'Lệ Thủy', river: 'lethuy', bbox: [106.66, 17.10, 106.94, 17.38], q0: 13, qRef: 539, hRef: 4.5 },
  'dong-ha': { file: 'dongha', name: 'Đông Hà', river: 'dongha', bbox: [106.98, 16.68, 107.26, 16.96], q0: 80, qRef: 2306, hRef: 4 },
  'dong-hoi': { file: 'donghoi', name: 'Đồng Hới', river: 'donghoi', bbox: [106.48, 17.28, 106.76, 17.56], q0: 38, qRef: 2031, hRef: 3 },
};

// Lượng nước mỗi ngày theo mô hình GloFAS, từ 5/10 đến 24/10/2020.
export const REPLAY = {
  start: '2020-10-05', satellite: '2020-10-18',
  'le-thuy': [11, 15, 70, 250, 396, 415, 392, 500, 636, 546, 418, 377, 456, 539, 507, 483, 480, 403, 309, 235],
  'dong-ha': [48, 117, 770, 1958, 2359, 1900, 1595, 2420, 2641, 1258, 457, 592, 1785, 2306, 1275, 1008, 886, 478, 213, 112],
  'dong-hoi': [41, 52, 228, 884, 1509, 1625, 1530, 1853, 2349, 2083, 1599, 1392, 1678, 2031, 1985, 1935, 1935, 1643, 1267, 963],
};

export const areaFor = (p) => Object.entries(AREAS).find(([, a]) => p.lon > a.bbox[0] && p.lon < a.bbox[2] && p.lat > a.bbox[1] && p.lat < a.bbox[3])?.[0] ?? null;

/** Mặt nước (mét) ứng với lượng nước q. Ngày thường là 0: không vẽ ngập. */
export const stage = (area, q) => (q <= area.q0 ? 0 : area.hRef * ((q - area.q0) / (area.qRef - area.q0)) ** 0.6);

/** Đọc ảnh dữ liệu: kênh đỏ là độ cao 0-60 m, kênh lục 0-1200 m, kênh lam là các lớp nước. */
export function decode(rgba) {
  const n = N * N;
  const g = { low: new Float32Array(n), high: new Float32Array(n), river: new Uint8Array(n), sat2020: new Uint8Array(n), satNow: new Uint8Array(n) };
  for (let i = 0; i < n; i++) {
    const [r, gr, b] = [rgba[i * 4], rgba[i * 4 + 1], Math.round(rgba[i * 4 + 2] / 17)];
    g.low[i] = (r * 60) / 255;
    g.high[i] = r < 255 ? g.low[i] : (gr * 1200) / 255;
    g.river[i] = b & 1;
    const flat = r < 64 && !(b & 1);
    g.sat2020[i] = flat && (b & 2) && !(b & 4) ? 1 : 0;
    g.satNow[i] = flat && (b & 8) && !(b & 4) ? 1 : 0;
  }
  g.need = connect(g.low, g.river);
  return g;
}

/** Với mỗi ô: mặt nước phải cao bao nhiêu thì nước từ sông mới tới được ô đó (đường đi thấp nhất). */
export function connect(low, river) {
  const need = new Float32Array(low.length).fill(1e9);
  // Độ cao đã làm tròn theo 60/255 m, nên xếp ô theo bậc thay cho hàng đợi ưu tiên.
  const steps = Array.from({ length: 256 }, () => []);
  const step = (z) => Math.min(255, Math.round((z * 255) / 60));
  const size = Math.round(Math.sqrt(low.length));
  for (let i = 0; i < low.length; i++) if (river[i] && low[i] < 6) { need[i] = low[i]; steps[step(low[i])].push(i); }
  for (const list of steps) for (let k = 0; k < list.length; k++) {
    const i = list[k]; const x = i % size; const y = (i - x) / size;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const u = x + dx; const v = y + dy;
      if (u < 0 || v < 0 || u >= size || v >= size) continue;
      const j = v * size + u; const z = Math.max(need[i], low[j]);
      if (z < need[j]) { need[j] = z; steps[step(z)].push(j); }
    }
  }
  return need;
}

export const depthAt = (g, i, h) => (!g.river[i] && h > 0 && g.need[i] <= h ? Math.max(0.1, h - g.low[i]) : 0);

export function cellOf(area, p) {
  const [w, s, e, n] = area.bbox;
  const x = Math.floor(((p.lon - w) / (e - w)) * N); const y = Math.floor(((n - p.lat) / (n - s)) * N);
  return x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x;
}

/** So vùng ngập tính ra với vùng nước vệ tinh thấy. */
export function compare(g, h) {
  let both = 0; let seen = 0; let wet = 0;
  for (let i = 0; i < N * N; i++) { const w = depthAt(g, i, h) > 0; wet += w; seen += g.sat2020[i]; both += w && g.sat2020[i]; }
  return { covered: both / seen, confirmed: both / wet, seen, wet };
}
