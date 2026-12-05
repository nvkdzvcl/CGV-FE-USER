// Tiện ích dùng chung cho lịch chiếu (trang chi tiết phim và modal Lịch chiếu)

const WEEKDAYS = ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const WEEKDAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

// Danh sách ngày chiếu bắt đầu từ hôm nay
export function buildDateOptions(count = 7) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dayName = i === 0 ? 'Hôm nay' : i === 1 ? 'Ngày mai' : WEEKDAYS[d.getDay()];
    return {
      iso: `${yyyy}-${mm}-${dd}`,
      day: dd,
      month: mm,
      dayName,
      shortName: i === 0 ? 'Hôm nay' : WEEKDAYS_SHORT[d.getDay()],
      label: `${dayName} (${dd}/${mm})`,
    };
  });
}

export function normalizeFormat(fmt) {
  if (!fmt) return '2D';
  const s = String(fmt).toUpperCase().trim();
  if (s.includes('4D')) return '4DX';
  if (s.includes('IMAX')) return 'IMAX';
  if (s === 'THREE_D' || s === '3D') return '3D';
  if (s.includes('SCREEN')) return 'SCREENX';
  if (s === 'TWO_D') return '2D';
  return s;
}

export function viewingModeLabel(slot) {
  const mode = String(slot?.viewingMode || '').toUpperCase();
  if (mode === 'DUBBED' || mode === 'LONG_TIENG') return 'Lồng tiếng';
  if (mode === 'VOICEOVER' || mode === 'THUYET_MINH') return 'Thuyết minh';
  if (mode === 'SUBTITLED' || mode === 'PHU_DE') return 'Phụ đề';
  const lang = `${slot?.language || ''} ${slot?.subtitleLanguage || ''}`.toLowerCase();
  if (lang.includes('lồng')) return 'Lồng tiếng';
  if (lang.includes('thuyết minh')) return 'Thuyết minh';
  return 'Phụ đề';
}

export const MODE_FILTERS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'Phụ đề', label: 'Phụ đề' },
  { id: 'Lồng tiếng', label: 'Lồng tiếng' },
];

export const FORMAT_FILTERS = ['ALL', '2D', '3D', 'IMAX', '4DX'];

export function formatTimeVN(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
}

export function formatPriceShort(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return '';
  return `${Math.round(n / 1000)}K`;
}

export function slotMatches(slot, format, mode) {
  if (format !== 'ALL' && normalizeFormat(slot.format) !== format) return false;
  if (mode !== 'ALL' && viewingModeLabel(slot) !== mode) return false;
  return true;
}

// Gom suất chiếu trong một rạp theo "định dạng · hình thức", sắp theo giờ
export function groupSlots(slots) {
  const groups = new Map();
  [...slots]
    .sort((a, b) => new Date(a.startTime) - new Date(b.startTime))
    .forEach((slot) => {
      const key = `${normalizeFormat(slot.format)} · ${viewingModeLabel(slot)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(slot);
    });
  return [...groups.entries()].map(([label, items]) => ({ label, items }));
}
