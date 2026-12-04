// Tiện ích rạp: giá trị lưu ở BE (enum Amenity của catalog-service) và nhãn hiển thị
export const AMENITY_OPTIONS = [
  { value: 'IMAX', label: 'IMAX' },
  { value: '4D', label: '4DX' },
  { value: 'DOLBY_ATMOS', label: 'Dolby Atmos' },
  { value: 'SWEETBOX', label: 'Ghế Sweetbox' },
  { value: 'PARKING', label: 'Bãi đỗ xe' },
  { value: 'FOOD_COURT', label: 'Khu ẩm thực' },
  { value: 'ONLINE_BOOKING', label: 'Đặt vé online' },
];

// Tên gọi khác (dữ liệu mẫu cũ) quy về cùng một giá trị
const ALIASES = {
  '4DX': '4D',
  'GHẾ ĐÔI': 'SWEETBOX',
  'GHẾ SWEETBOX': 'SWEETBOX',
};

function toAmenityValue(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';
  const upper = text.toUpperCase();
  const option = AMENITY_OPTIONS.find(o => o.value === upper || o.label.toUpperCase() === upper);
  return option ? option.value : (ALIASES[upper] || text);
}

/** Danh sách giá trị tiện ích của một rạp (chấp nhận mảng chuỗi/đối tượng hoặc chuỗi phân tách dấu phẩy). */
export function getCinemaAmenities(cinema) {
  const raw = cinema?.amenities ?? cinema?.facilities;
  const list = Array.isArray(raw)
    ? raw.map(f => (typeof f === 'object' ? (f?.amenity || f?.name) : f))
    : (typeof raw === 'string' ? raw.split(',') : []);
  return [...new Set(list.map(toAmenityValue).filter(Boolean))];
}

export function amenityLabel(value) {
  return AMENITY_OPTIONS.find(o => o.value === value)?.label || value;
}
