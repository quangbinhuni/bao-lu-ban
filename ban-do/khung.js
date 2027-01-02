// Khung của giao diện: bốn mục, tờ lớp bản đồ, tờ cài đặt, túi khẩn cấp. Không đụng tới số liệu hay mức nguy hiểm.
import { t } from './lang.js';
const $ = (id) => document.getElementById(id);
export const TABS = { map: 'ban-do', alerts: 'canh-bao', saved: 'da-luu', ready: 'chuan-bi' };
const tabOf = (hash) => Object.keys(TABS).find((k) => `#${TABS[k]}` === hash) ?? 'map';

/** opened(tab): báo cho trang biết vừa mở mục nào. */
export function shell({ memory, opened }) {
  const wide = matchMedia('(min-width:900px),(min-width:640px) and (orientation:landscape)'); const calm = () => (matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth');
  const go = (k, { top = true, keep = false } = {}) => {
    document.body.dataset.tab = k; layers(false);
    for (const b of $('tabs').querySelectorAll('button')) if (b.dataset.go === k) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    if (!keep) history.replaceState(null, '', `${location.pathname}${location.search}${k === 'map' ? '' : `#${TABS[k]}`}`);
    if (top) { scrollTo(0, 0); $('panel').scrollTop = 0; } opened(k);
  };
  $('tabs').onclick = (e) => { const k = e.target.closest('button')?.dataset.go; if (k) go(k); };
  addEventListener('hashchange', () => go(tabOf(location.hash), { keep: true }));

  // Tờ lớp bản đồ: trên điện thoại mở bằng nút, trên máy tính luôn nằm ở góc bản đồ.
  function layers(open) { const was = document.body.classList.contains('layers'); document.body.classList.toggle('layers', open); $('layers-open').setAttribute('aria-expanded', String(open)); if (open) $('layers').querySelector('[aria-pressed=true]')?.focus({ preventScroll: true }); else if (was && $('layers-box').contains(document.activeElement)) $('layers-open').focus({ preventScroll: true }); }
  $('layers-open').onclick = () => { scrollTo({ top: 0, behavior: calm() }); layers(!document.body.classList.contains('layers')); };
  $('layers-box').querySelector('.close').onclick = () => layers(false);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) layers(false); });
  addEventListener('scroll', () => { if (!wide.matches && scrollY > 60) layers(false); }, { passive: true });
  $('sky').addEventListener('pointerup', () => { if (!wide.matches) layers(false); });

  // Chạm vào tay nắm: kéo tờ tin lên, hoặc hạ xuống.
  $('grab').onclick = () => { const up = $('panel').getBoundingClientRect().top; scrollTo({ top: scrollY > up / 2 + 40 ? 0 : up + scrollY - 70, behavior: calm() }); };
  for (const b of document.querySelectorAll('.gear')) b.onclick = () => { $('settings-dialog').showModal(); $('settings-dialog').scrollTop = 0; };

  // Túi khẩn cấp: chỉ nhớ trên máy này.
  const boxes = [...document.querySelectorAll('#kit input')]; const have = new Set(memory.get('tui') ?? []);
  const count = () => { const n = boxes.filter((b) => b.checked).length; $('kit-count').textContent = n === boxes.length ? t(`Đã đủ ${n} thứ. Xem lại pin, nước và thuốc mỗi tháng.`, `All ${n} items ready. Check batteries, water and medicine every month.`) : t(`Đã có ${n} trên ${boxes.length} thứ.`, `${n} of ${boxes.length} items ready.`); };
  for (const b of boxes) { b.checked = have.has(b.value); b.onchange = () => { memory.set('tui', boxes.filter((x) => x.checked).map((x) => x.value)); count(); }; }
  count();
  const kept = () => { const sw = navigator.serviceWorker; $('kept').textContent = sw?.controller ? t('Máy này đã giữ sẵn trang, mất mạng vẫn mở được. Số liệu mới thì cần có mạng.', 'This device has kept the page, so it opens without internet. Fresh data still needs a connection.') : t('Mở trang khi có mạng trong khoảng nửa phút để máy giữ lại, sau đó mất mạng vẫn mở được.', 'Keep this page open online for about half a minute so that your device can store it for use without internet.'); };
  kept(); navigator.serviceWorker?.addEventListener?.('controllerchange', kept);

  /** Phần bản đồ đang bị thẻ che, để tên và cả nước nằm trọn trong phần còn thấy. */
  let now = null;
  const measure = () => {
    const c = $('sky').getBoundingClientRect(); const box = (e) => { const r = e.getBoundingClientRect(); return r.width ? [r.left - c.left - 4, r.top - c.top - 4, r.right - c.left + 4, r.bottom - c.top + 4] : null; };
    const head = box($('headline')); const blocked = [head, ...[...document.querySelectorAll('#tools>*')].map(box), $('sky-tape').hidden ? null : box($('sky-tape'))].filter(Boolean);
    const side = wide.matches ? box($('layers-box')) : null; if (side) blocked.push(side);
    const top = head && head[2] - head[0] > c.width * 0.55 ? Math.max(0, head[3] - 6) : 0;
    now = { pad: { top, bottom: wide.matches ? 0 : 34, left: side && side[2] < c.width * 0.5 ? side[2] : 0 }, blocked: blocked.filter(Boolean) };
  };
  const frame = () => { if (!now) measure(); return now; };
  const watch = (again) => { const o = new ResizeObserver(() => { now = null; again(); }); for (const id of ['headline', 'sky', 'layers-box', 'sky-tape']) o.observe($(id));
    // Dải báo mất mạng nằm trên cùng thì các thẻ lùi xuống đúng bằng chiều cao của nó.
    new ResizeObserver(() => { document.documentElement.style.setProperty('--off', `${$('notice').offsetHeight}px`); now = null; again(); }).observe($('notice')); };
  return { go, layers, frame, watch, wide, start: () => go(tabOf(location.hash), { keep: true }), tab: () => document.body.dataset.tab };
}
