// Chạy trong trình duyệt (thẻ github.io): đọc bản đồ nguy cơ ngập của JRC (bản sao mở ở source.coop), cắt theo Việt Nam, đổi sang ô bản đồ.
// Mỗi điểm 4 bit: hai bit cao là độ sâu trong trận lũ 10 năm, hai bit thấp là trận lũ 100 năm (0 khô, 1 dưới 0,5 m, 2 tới 1,5 m, 3 sâu hơn).
const BASE = 'https://data.source.coop/nlebovits/jrc-glofas/';
const SHEETS = [['ID209_N30_E100', 30], ['ID210_N20_E100', 20], ['ID211_N10_E100', 10]]; // góc tây bắc: 100 độ Đông
const inflate = async (b) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
async function openCog(kind, id) {
  const j = await (await fetch(`${BASE}${kind}/${id}/${id}.json`)).json(); const base = `${BASE}${kind}/${id}/`;
  const u = new URL(Object.values(j.assets).map((x) => x.href).find((x) => /tif/.test(x)), base).href;
  const range = async (a, n) => { for (let k = 0; ; k++) { try { const r = await fetch(u, { headers: { Range: `bytes=${a}-${a + n - 1}` } }); if (r.status !== 206) throw new Error(r.status); return await r.arrayBuffer(); } catch (e) { if (k > 4) throw e; await new Promise((q) => setTimeout(q, 1000 * (k + 1))); } } };
  const head = new DataView(await range(0, 65536)); const p = head.getUint32(4, true); const n = head.getUint16(p, true); const T = {};
  for (let i = 0; i < n; i++) { const q = p + 2 + i * 12; T[head.getUint16(q, true)] = { type: head.getUint16(q + 2, true), count: head.getUint32(q + 4, true), at: q + 8 }; }
  const one = (t) => (T[t].type === 3 ? head.getUint16(T[t].at, true) : head.getUint32(T[t].at, true));
  const list = async (t) => { const o = head.getUint32(T[t].at, true); const w = T[t].type === 3 ? 2 : 4; const v = o + T[t].count * w <= 65536 ? new DataView(head.buffer, o, T[t].count * w) : new DataView(await range(o, T[t].count * w)); return Array.from({ length: T[t].count }, (_, i) => (w === 2 ? v.getUint16(i * 2, true) : v.getUint32(i * 4, true))); };
  const dbl = async (t) => { const o = head.getUint32(T[t].at, true); return Array.from({ length: T[t].count }, (_, i) => head.getFloat64(o + i * 8, true)); };
  return { u, range, w: one(256), h: one(257), pred: T[317] ? one(317) : 1, off: await list(324), len: await list(325), scale: await dbl(33550), tie: await dbl(33922), bits: one(258) };
}
/** Giải một khối 512 x 512 số thực. */
async function block(cog, buf) {
  const b = await inflate(buf); const N = 512; const out = new Float32Array(N * N);
  if (cog.pred === 3) {
    const row = new Uint8Array(N * 4); const v = new DataView(new ArrayBuffer(4));
    for (let y = 0; y < N; y++) { const s = y * N * 4; row[0] = b[s]; for (let i = 1; i < N * 4; i++) row[i] = (row[i - 1] + b[s + i]) & 255; for (let x = 0; x < N; x++) { v.setUint8(0, row[x]); v.setUint8(1, row[N + x]); v.setUint8(2, row[2 * N + x]); v.setUint8(3, row[3 * N + x]); out[y * N + x] = v.getFloat32(0, false); } }
  } else {
    const a = new Uint32Array(b.buffer, b.byteOffset, N * N); if (cog.pred === 2) for (let y = 0; y < N; y++) for (let x = 1; x < N; x++) a[y * N + x] = (a[y * N + x] + a[y * N + x - 1]) >>> 0;
    out.set(new Float32Array(a.buffer, a.byteOffset, N * N));
  }
  return out;
}
const klass = (d) => (d > 0.1 && d < 1000 ? (d < 0.5 ? 1 : d < 1.5 ? 2 : 3) : 0);
/** want(lon0, lat0, lon1, lat1): khối này có chạm Việt Nam không. Trả về lưới một byte mỗi ô. */
async function sheet(kind, id, north, want, note) {
  const c = await openCog(kind, id); const across = Math.ceil(c.w / 512); const need = [];
  const lon0 = c.tie[3]; const lat0 = c.tie[4]; const px = c.scale[0];
  c.off.forEach((o, i) => { const x = (i % across) * 512; const y = Math.floor(i / across) * 512; if (c.len[i] && want(lon0 + x * px, lat0 - (y + 512) * px, lon0 + (x + 512) * px, lat0 - y * px)) need.push(i); });
  const grid = new Map(); let bytes = 0; let done = 0;
  const work = async () => { while (need.length) { const i = need.shift(); const buf = await c.range(c.off[i], c.len[i]); bytes += c.len[i]; const f = await block(c, buf); const k = new Uint8Array(512 * 512); for (let j = 0; j < k.length; j++) k[j] = klass(f[j]); grid.set(i, k); note?.(`${kind} ${id} ${++done}`); } };
  await Promise.all(Array.from({ length: 8 }, work));
  return { grid, across, lon0, lat0, px, bytes, at(lon, lat) { const x = Math.floor((lon - lon0) / px); const y = Math.floor((lat0 - lat) / px); if (x < 0 || y < 0 || x >= c.w || y >= c.h) return -1; const g = grid.get(Math.floor(y / 512) * across + Math.floor(x / 512)); return g ? g[(y % 512) * 512 + (x % 512)] : -1; } };
}
window.NGAP = { openCog, sheet, klass, SHEETS, inflate };

// Độ cao so với dòng nước gần nhất (HAND, ASF, từ địa hình Copernicus 30 m): bổ sung cho sông suối nhỏ mà bản đồ JRC bỏ qua.
function lzw(src, size) {
  const out = new Uint8Array(size); let o = 0; const pre = new Uint16Array(4096), suf = new Uint8Array(4096), len = new Uint16Array(4096);
  for (let i = 0; i < 256; i++) { suf[i] = i; len[i] = 1; } let bits = 9, next = 258, old = -1, acc = 0, have = 0, p = 0; let first = 0;
  for (;;) {
    while (have < bits) { if (p >= src.length) return out; acc = ((acc << 8) | src[p++]) >>> 0; have += 8; }
    const code = (acc >>> (have - bits)) & ((1 << bits) - 1); have -= bits; acc &= (1 << have) - 1;
    if (code === 257) return out; if (code === 256) { bits = 9; next = 258; old = -1; continue; }
    const base = code < next ? code : old; const n = len[base]; let c = base; for (let k = n - 1; k >= 0; k--) { out[o + k] = suf[c]; c = pre[c]; } first = out[o]; o += n; if (code >= next) out[o++] = first;
    if (old >= 0 && next < 4096) { pre[next] = old; suf[next] = first; len[next] = len[old] + 1; next++; if (next === (1 << bits) - 1 && bits < 12) bits++; }
    old = code; if (o >= size) return out;
  }
}
const handUrl = (la, lo) => `https://glo-30-hand.s3.amazonaws.com/v1/2021/Copernicus_DSM_COG_10_N${String(la).padStart(2, '0')}_00_E${String(lo).padStart(3, '0')}_00_HAND.tif`;
async function hand(la, lo, level = 2) {
  const u = handUrl(la, lo); const range = async (a, n) => { for (let k = 0; ; k++) { const r = await fetch(u, { headers: { Range: `bytes=${a}-${a + n - 1}` } }).catch(() => null); if (r?.status === 404 || r?.status === 403) return null; if (r?.status === 206) return r.arrayBuffer(); if (k > 4) throw new Error('hand'); await new Promise((q) => setTimeout(q, 1500)); } };
  const b = await range(0, 16384); if (!b) return null; const v = new DataView(b); const G = (p) => Number(v.getBigUint64(p, true)); let p = G(8); let T;
  for (let k = 0; k <= level; k++) { const n = G(p); T = {}; for (let i = 0; i < n; i++) { const q = p + 8 + i * 20; const ty = v.getUint16(q + 2, true); T[v.getUint16(q, true)] = { ty, n: G(q + 4), at: q + 12, val: ty === 3 ? v.getUint16(q + 12, true) : ty === 4 ? v.getUint32(q + 12, true) : G(q + 12) }; } p = G(p + 8 + n * 20); }
  const W = T[256].val, H = T[257].val; const w = { 3: 2, 4: 4, 16: 8 }; const list = (t) => { const e = T[t]; const s = w[e.ty]; const a = e.n * s <= 8 ? e.at : e.val; return Array.from({ length: e.n }, (_, i) => (s === 2 ? v.getUint16(a + i * 2, true) : s === 4 ? v.getUint32(a + i * 4, true) : G(a + i * 8))); };
  const off = list(324), len = list(325); const out = new Float32Array(W * H); const ac = Math.ceil(W / 512); let bytes = 0;
  const lo0 = Math.min(...off), hi = Math.max(...off.map((o, i) => o + len[i])); const all = hi - lo0 < 12e6 ? new Uint8Array(await range(lo0, hi - lo0)) : null; bytes += hi - lo0;
  for (let i = 0; i < off.length; i++) { const src = all.subarray(off[i] - lo0, off[i] - lo0 + len[i]); const f = new Float32Array(lzw(src, 512 * 512 * 4).buffer); const x0 = (i % ac) * 512, y0 = Math.floor(i / ac) * 512; for (let y = 0; y < 512 && y0 + y < H; y++) for (let x = 0; x < 512 && x0 + x < W; x++) out[(y0 + y) * W + x0 + x] = f[y * 512 + x]; }
  return { W, H, la, lo, out, bytes, at(lon, lat) { const x = Math.floor((lon - lo) * W), y = Math.floor((la + 1 - lat) * H); return x < 0 || y < 0 || x >= W || y >= H ? NaN : out[y * W + x]; } };
}
Object.assign(window.NGAP, { hand, lzw });

// ---------- Ghép thành ô bản đồ: ô mức 9, mỗi ô 1024 điểm (khoảng 73 m một điểm) ----------
// Chỉ số màu: 0 trống, 1 sông hồ, 2 đất thấp sát sông suối, 3-5 chỉ lũ trăm năm (nông, vừa, sâu), 6-14 lũ mười năm (sâu a) và trăm năm (sâu b).
const PX = 1024, TZ = 9, WN = 2 ** TZ;
const tx = (lon) => ((lon + 180) / 360) * WN; const ty = (lat) => (0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)) * WN;
const lonOf = (x) => (x / WN) * 360 - 180; const latOf = (y) => (Math.atan(Math.exp((0.5 - y / WN) * 2 * Math.PI)) * 360) / Math.PI - 90;
const PALETTE = (() => { const p = [[0, 0, 0], [120, 200, 218], [196, 211, 245]]; for (let b = 0; b < 3; b++) p.push([128, 166, 238 + b]); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const h = [[63, 111, 214], [44, 84, 190], [24, 54, 150]][a]; p.push([h[0], h[1], h[2] + b]); } p.push([255, 0, 255]); return p; })();
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return (b) => { let c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }; })();
async function png(idx, w, h) {
  const row = w / 2 + 1; const raw = new Uint8Array(row * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x += 2) raw[y * row + 1 + x / 2] = (idx[y * w + x] << 4) | idx[y * w + x + 1];
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const chunk = (name, d) => { const b = new Uint8Array(12 + d.length); const v = new DataView(b.buffer); v.setUint32(0, d.length); for (let i = 0; i < 4; i++) b[4 + i] = name.charCodeAt(i); b.set(d, 8); v.setUint32(8 + d.length, CRC(b.subarray(4, 8 + d.length))); return b; };
  const hd = new Uint8Array(13); const v = new DataView(hd.buffer); v.setUint32(0, w); v.setUint32(4, h); hd[8] = 4; hd[9] = 3;
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('PLTE', new Uint8Array(PALETTE.flat())), chunk('tRNS', new Uint8Array([1, ...Array(14).fill(255), 0])), chunk('IDAT', z), chunk('IEND', new Uint8Array())], { type: 'image/png' });
}
/** Ranh giới xã: số hiệu 0,0005 độ. */
function rings(r0, each) { for (const r of r0) { let x = 0, y = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; each(x * 0.0005, y * 0.0005, i === 0); } } }
async function build(log) {
  const list = (await (await fetch('/bao-lu-ban/maps/xa.json')).json()).provinces; const com = [];
  for (const [pcode, , l] of list) { const b = await (await fetch(`/bao-lu-ban/maps/xa/${pcode}.json`)).json(); for (const [id] of l) if (b[id] && id !== '20333' && id !== '22736') { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; rings(b[id], (lo, la) => { const x = tx(lo), y = ty(la); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }); com.push({ id, r: b[id], x0, y0, x1, y1, n: 0, c: new Float64Array(16) }); } }
  const keys = new Map(); for (const c of com) for (let y = Math.floor(c.y0); y <= c.y1; y++) for (let x = Math.floor(c.x0); x <= c.x1; x++) { const k = `${x}_${y}`; (keys.get(k) ?? keys.set(k, []).get(k)).push(c); }
  log.o = keys.size; const boxes = [...keys.keys()].map((k) => { const [x, y] = k.split('_').map(Number); return [lonOf(x), latOf(y + 1), lonOf(x + 1), latOf(y)]; });
  const want = (a, b, c, d) => boxes.some((q) => a < q[2] && c > q[0] && b < q[3] && d > q[1]);
  const S = (window.KHO ??= {}); for (const rp of ['depth-rp10', 'depth-rp100']) for (const [id] of SHEETS) { S[rp + id] ??= await sheet(rp, id, 0, want, (t) => { log.buoc = t; }); }
  log.mb = Object.values(S).reduce((a, s) => a + s.bytes, 0) / 1e6;
  const at = (rp, lon, lat) => { const s = S[rp + (lat > SPLIT1 ? SHEETS[0][0] : lat > SPLIT2 ? SHEETS[1][0] : SHEETS[2][0])]; const v = s.at(lon, lat); return v > 0 ? v : 0; };
  const SPLIT1 = S[`depth-rp10${SHEETS[1][0]}`].lat0; const SPLIT2 = S[`depth-rp10${SHEETS[2][0]}`].lat0;
  const HB = new Map(); const getHand = async (la, lo) => { const k = `${la},${lo}`; if (!HB.has(k)) { HB.set(k, await hand(la, lo).catch((e) => { log.loi = `hand ${k} ${e}`; return null; })); if (HB.size > 14) HB.delete(HB.keys().next().value); } return HB.get(k); };
  const gsw = async (x, y) => { // nước quanh năm: JRC Global Surface Water, tần suất từ 60%
    const west = Math.floor(lonOf(x + 0.5) / 10) * 10; const north = Math.ceil(latOf(y + 0.5) / 10) * 10; const occ = new Uint8Array(PX * PX);
    const c = new OffscreenCanvas(PX, PX).getContext('2d', { willReadFrequently: true }); let any = false;
    for (const n of new Set([north, Math.ceil(latOf(y) / 10) * 10, Math.ceil(latOf(y + 1) / 10) * 10])) { const u = `https://planetarycomputer.microsoft.com/api/data/v1/item/tiles/WebMercatorQuad/${TZ}/${x}/${y}@2x.png?collection=jrc-gsw&item=${west}E_${n}Nv1_3_2020&assets=occurrence&rescale=0,100&nodata=255`; const r = await fetch(u).catch(() => null); if (!r?.ok) continue; const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); c.imageSmoothingEnabled = false; c.drawImage(b, 0, 0, PX, PX); any = true; }
    if (!any) { log.nuoc = (log.nuoc ?? 0) + 1; return occ; } const d = c.getImageData(0, 0, PX, PX).data; for (let i = 0; i < occ.length; i++) if (d[i * 4 + 3]) occ[i] = d[i * 4] >= 153 ? 1 : 0; return occ;
  };
  const out = new Map(); const land = new OffscreenCanvas(PX, PX).getContext('2d', { willReadFrequently: true }); const mask = new OffscreenCanvas(PX, PX).getContext('2d', { willReadFrequently: true }); let done = 0; const over = new Map();
  for (const [k, cs] of [...keys].sort((a, b) => a[0].split('_')[1] - b[0].split('_')[1])) {
    const [X, Y] = k.split('_').map(Number); const water = await gsw(X, Y); mask.clearRect(0, 0, PX, PX); land.clearRect(0, 0, PX, PX); land.lineWidth = 1.6;
    cs.forEach((c, i) => { mask.fillStyle = `rgb(${(i + 1) >> 8},${(i + 1) & 255},0)`; mask.beginPath(); rings(c.r, (lo, la, first) => { const x = (tx(lo) - X) * PX, y = (ty(la) - Y) * PX; if (first) mask.moveTo(x, y); else mask.lineTo(x, y); }); mask.fill('evenodd'); const q = new Path2D(); rings(c.r, (lo, la, first) => { const x = (tx(lo) - X) * PX, y = (ty(la) - Y) * PX; if (first) q.moveTo(x, y); else q.lineTo(x, y); }); land.fill(q, 'evenodd'); land.stroke(q); });
    const m = mask.getImageData(0, 0, PX, PX).data; const L = land.getImageData(0, 0, PX, PX).data; const idx = new Uint8Array(PX * PX).fill(15); let some = false;
    const H = {}; for (let la = Math.floor(latOf(Y + 1)); la <= latOf(Y); la++) for (let lo = Math.floor(lonOf(X)); lo <= lonOf(X + 1); lo++) H[`${la},${lo}`] = await getHand(la, lo);
    const lons = Array.from({ length: PX }, (_, x) => lonOf(X + (x + 0.5) / PX));
    for (let y = 0; y < PX; y++) {
      const lat = latOf(Y + (y + 0.5) / PX); const la = Math.floor(lat);
      for (let x = 0; x < PX; x++) {
        const i = y * PX + x; if (L[i * 4 + 3] < 200) continue; const lon = lons[x]; const lo = Math.floor(lon);
        const a = at('depth-rp10', lon, lat); const b = Math.max(a, at('depth-rp100', lon, lat)); let v = 0;
        if (water[i]) v = 1; else if (a) v = 6 + (a - 1) * 3 + (b - 1); else if (b) v = 2 + b; else { const h = H[`${la},${lo}`]; if (h) { const fx = (lon - lo) * h.W - 0.5, fy = (la + 1 - lat) * h.H - 0.5; const x0 = Math.max(0, Math.min(h.W - 2, Math.floor(fx))), y0 = Math.max(0, Math.min(h.H - 2, Math.floor(fy))); const u = Math.min(1, Math.max(0, fx - x0)), w = Math.min(1, Math.max(0, fy - y0)); const o = h.out, W = h.W; const z = (o[y0 * W + x0] * (1 - u) + o[y0 * W + x0 + 1] * u) * (1 - w) + (o[(y0 + 1) * W + x0] * (1 - u) + o[(y0 + 1) * W + x0 + 1] * u) * w; if (z <= 2) v = 2; } else log.thieu = (log.thieu ?? 0) + 1; }
        idx[i] = v; some = true; if (m[i * 4 + 3] === 255) { const c = cs[m[i * 4] * 256 + m[i * 4 + 1] - 1]; if (c) { c.n++; c.c[v]++; } }
      }
    }
    if (some) out.set(k, await png(idx, PX, PX));
    // Ảnh nhỏ cho cả nước: ô mức 6, thu 8 lần, lấy hạng nhiều nhất nếu chiếm từ một phần ba.
    const K = `${X >> 3}_${Y >> 3}`; const O = over.get(K) ?? over.set(K, new Uint8Array(PX * PX).fill(15)).get(K); const ox = (X & 7) * 128, oy = (Y & 7) * 128;
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const n = new Uint8Array(4); let off = 0; for (let q = 0; q < 8; q++) for (let p = 0; p < 8; p++) { const v = idx[(y * 8 + q) * PX + x * 8 + p]; if (v === 15) off++; else n[v === 0 ? 0 : v === 1 ? 1 : v === 2 ? 2 : 3]++; } const wet = n[2] + n[3]; let v = 0; if (off > 40) v = 15; else if (n[1] > 32) v = 1; else if (wet >= 22) { if (n[3] >= n[2]) { let hi = 0, all = 0; for (let q = 0; q < 8; q++) for (let p = 0; p < 8; p++) { const t = idx[(y * 8 + q) * PX + x * 8 + p]; if (t > 2 && t < 15) { all++; if (t > 5) hi++; } } v = hi * 2 >= all ? 10 : 4; } else v = 2; } O[(oy + y) * PX + ox + x] = v; }
    log.xong = `${++done}/${keys.size}`; log.kb = Math.round([...out.values()].reduce((a, b) => a + b.size, 0) / 1024); await new Promise((r) => { const m = new MessageChannel(); m.port1.onmessage = r; m.port2.postMessage(0); });
  }
  for (const [k, o] of over) out.set(`6_${k}`, await png(o, PX, PX));
  const share = Object.fromEntries(com.filter((c) => c.n).map((c) => { const s = (a, b) => Math.round((c.c.slice(a, b).reduce((p, q) => p + q, 0) / (c.n - c.c[1] || 1)) * 100); return [c.id, [s(6, 15), s(3, 15), s(2, 15)]]; }));
  log.het = true; return { tiles: out, share, com };
}
Object.assign(window.NGAP, { build, png, PALETTE });
