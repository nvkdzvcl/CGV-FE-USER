// Địa chỉ theo đơn vị hành chính 2 cấp (từ 1/7/2025): Tỉnh/Thành phố → Phường/Xã.
// Dữ liệu 34 tỉnh/thành và 3.321 phường/xã nằm ở public/data/vn-address.json (nguồn provinces.open-api.vn v2),
// chỉ tải khi mở form. Backend lưu địa chỉ là một chuỗi: "Số nhà, tên đường, Phường/Xã, Tỉnh/Thành phố".

const SEP = ', ';
// Tên đơn vị hành chính (kể cả cấp quận/huyện cũ) trong địa chỉ nhập tay
const ADMIN_UNIT = /^(quận|q\.|huyện|h\.|thị xã|tx\.|thành phố|tp\.?|tp\s|tỉnh|phường|p\.|xã|thị trấn|tt\.)/i;
let cache = null;

const viSort = (a, b) => a.localeCompare(b, 'vi');
// "Thành phố Hồ Chí Minh" → "Hồ Chí Minh", để sắp xếp theo tên chứ không theo tiền tố
const bareName = (name) => name.replace(/^(Thành phố|Tỉnh|Phường|Xã|Đặc khu)\s+/, '');

/** @returns {Promise<Array<{ name: string, wards: string[] }>>} tỉnh/thành và phường/xã, xếp theo bảng chữ cái */
export function loadVnAddress() {
  if (!cache) {
    cache = fetch('/data/vn-address.json')
      .then(res => {
        if (!res.ok) throw new Error('Không tải được danh sách tỉnh/thành');
        return res.json();
      })
      .then(list => list
        .map(p => ({ name: p.n, wards: [...p.w].sort((a, b) => viSort(bareName(a), bareName(b))) }))
        .sort((a, b) => viSort(bareName(a.name), bareName(b.name))))
      .catch(err => {
        cache = null; // lần sau thử tải lại
        throw err;
      });
  }
  return cache;
}

/** Tên hiển thị gọn trong ô chọn: "Thành phố Hồ Chí Minh" → "TP. Hồ Chí Minh", "Tỉnh Cà Mau" → "Cà Mau". */
export function shortProvinceName(name) {
  return name.replace(/^Thành phố\s+/, 'TP. ').replace(/^Tỉnh\s+/, '');
}

/** Ghép các phần thành chuỗi lưu xuống backend; bỏ phần trống. */
export function composeAddress({ street, ward, province }) {
  return [street?.trim(), ward, province].filter(Boolean).join(SEP);
}

/**
 * Tách chuỗi địa chỉ đã lưu. Chỉ nhận ra tỉnh/phường khi khớp đúng tên trong danh sách hiện hành;
 * địa chỉ cũ (nhập tay, còn quận/huyện) thì để nguyên ở ô số nhà và đánh dấu legacy để người dùng chọn lại.
 */
export function parseAddress(text, provinces) {
  const value = (text || '').trim();
  const empty = { street: '', ward: '', province: '', legacy: false };
  if (!value) return empty;

  const parts = value.split(',').map(s => s.trim()).filter(Boolean);
  const province = provinces.find(p => p.name === parts[parts.length - 1]);
  if (!province) {
    // Phần còn lại sau khi bỏ quận/huyện/phường/tỉnh cũ: dùng làm số nhà khi người dùng chọn lại tỉnh mới
    const provinceNames = new Set(provinces.map(p => bareName(p.name).toLowerCase()));
    const legacyStreet = parts
      .filter(part => !ADMIN_UNIT.test(part) && !provinceNames.has(part.toLowerCase()))
      .join(SEP);
    return { ...empty, street: value, legacy: true, legacyStreet };
  }

  const wardName = parts[parts.length - 2];
  if (wardName && province.wards.includes(wardName)) {
    return { street: parts.slice(0, -2).join(SEP), ward: wardName, province: province.name, legacy: false };
  }
  return { street: parts.slice(0, -1).join(SEP), ward: '', province: province.name, legacy: false };
}
