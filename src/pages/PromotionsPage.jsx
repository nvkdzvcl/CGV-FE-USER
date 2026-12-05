import React, { useState, useEffect, useMemo } from 'react';
import { Gift, Copy, Check, Flame, Tag, Clock, AlertCircle, Ticket } from 'lucide-react';
import { PROMOTIONS, VOUCHERS } from '../data/mockData';
import { ApiService } from '../services/api';

// Nhóm lọc dựa trên các trường API thật trả về (discountType, applicableTier)
const CATEGORIES = [
  { id: 'ALL', label: 'Tất cả ưu đãi', match: () => true },
  { id: 'PERCENT', label: 'Giảm theo %', match: p => p.discountType === 'PERCENT' || p.discountType === 'PERCENTAGE' },
  { id: 'FIXED', label: 'Giảm tiền trực tiếp', match: p => p.discountType === 'FIXED' || p.discountType === 'AMOUNT' },
  { id: 'MEMBER', label: 'Dành cho hạng thành viên', match: p => Boolean(p.applicableTier) && p.applicableTier !== 'ALL' },
];

function formatVnd(num) {
  return Number(num || 0).toLocaleString('vi-VN') + 'đ';
}

function formatExpiry(dateStr) {
  if (!dateStr) return 'Không giới hạn';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return dateStr;
  }
}

function getDiscountLabel(promo) {
  if (!promo) return '';
  if (promo.discountType === 'PERCENTAGE' || promo.discountType === 'PERCENT') {
    return `-${promo.discountValue}%`;
  }
  return `-${formatVnd(promo.discountValue)}`;
}

const USE_MOCK = import.meta.env.VITE_ENABLE_MOCK_FALLBACK === 'true';

// API khuyến mãi không có ảnh: mỗi thẻ dùng một nền màu cố định theo mã/ID để các thẻ phân biệt được.
const PROMO_THEMES = [
  'linear-gradient(135deg, #e71a0f 0%, #6d0a05 100%)',
  'linear-gradient(135deg, #f59e0b 0%, #92400e 100%)',
  'linear-gradient(135deg, #8b5cf6 0%, #3b0764 100%)',
  'linear-gradient(135deg, #0ea5e9 0%, #0c4a6e 100%)',
  'linear-gradient(135deg, #10b981 0%, #064e3b 100%)',
  'linear-gradient(135deg, #ec4899 0%, #701a3d 100%)',
];

function promoTheme(promo, idx) {
  const key = String(promo.code || promo.id || idx);
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return PROMO_THEMES[hash % PROMO_THEMES.length];
}

function tierLabel(tier) {
  if (!tier || tier === 'ALL') return 'Mọi thành viên';
  return `Hạng ${tier}`;
}

export default function PromotionsPage() {
  const [copiedCode, setCopiedCode] = useState(null);
  const [activeCategory, setActiveCategory] = useState('ALL');
  // Dữ liệu mẫu chỉ dùng khi bật VITE_ENABLE_MOCK_FALLBACK
  const [promotions, setPromotions] = useState(USE_MOCK ? PROMOTIONS : []);
  const [vouchers, setVouchers] = useState(USE_MOCK ? VOUCHERS : []);
  const [isLoading, setIsLoading] = useState(true);
  const [brokenImages, setBrokenImages] = useState(() => new Set());

  useEffect(() => {
    setIsLoading(true);
    ApiService.getPromotions()
      .then(list => {
        const arr = Array.isArray(list) ? list : (list?.data || []);
        setPromotions(arr);
        // Vouchers là promotions có code (mã giảm giá cụ thể)
        setVouchers(arr.filter(p => p.code && p.code.trim() !== ''));
      })
      .catch(err => console.warn('Promotions API fallback:', err.message))
      .finally(() => setIsLoading(false));
  }, []);

  const handleCopy = (code) => {
    if (!code) return;
    navigator.clipboard.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  // Promo cards for grid (banner-style promotions)
  const filteredPromos = useMemo(() => {
    const category = CATEGORIES.find(c => c.id === activeCategory) || CATEGORIES[0];
    const list = promotions.filter(category.match);
    return list.slice(0, 12); // Max 12 cards
  }, [promotions, activeCategory]);

  // Featured banner promo (first one or hardcoded highlight)
  const featuredPromo = promotions[0];

  return (
    <div className="promotions-page">
      <div className="page-with-sidebar">
        {/* Left Filter Sidebar */}
        <aside className="filter-sidebar">
          <div className="filter-group">
            <div className="filter-title">Hình thức ưu đãi</div>
            <div className="filter-nav-list">
              {CATEGORIES.map(cat => (
                <div
                  key={cat.id}
                  className={`filter-nav-item ${activeCategory === cat.id ? 'active' : ''}`}
                  onClick={() => setActiveCategory(cat.id)}
                >
                  <Gift size={16} /> {cat.label}
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Right Main Content */}
        <main>
          {/* Mobile Category Filter Bar */}
          <div className="mobile-promo-categories">
            {CATEGORIES.map(cat => (
              <button
                key={cat.id}
                type="button"
                className={`mobile-promo-chip ${activeCategory === cat.id ? 'active' : ''}`}
                onClick={() => setActiveCategory(cat.id)}
              >
                <Gift size={14} />
                <span>{cat.label}</span>
              </button>
            ))}
          </div>

          {/* Mega Sale Banner */}
          {featuredPromo && (
            <div className="promo-mega-banner">
              <span className="badge-tag" style={{ marginBottom: 12 }}>
                <Flame size={12} /> Hot deal độc quyền
              </span>
              <h2 className="promo-mega-title">
                {featuredPromo.name || 'MEGA SALE THỨ 4'}
              </h2>
              <div className="promo-mega-sub">
                {featuredPromo.description || 'Đồng giá vé chỉ từ 55K trên toàn hệ thống CGV'}
              </div>
              {featuredPromo.code && (
                <button
                  className="btn-primary"
                  style={{ marginTop: 16 }}
                  onClick={() => handleCopy(featuredPromo.code)}
                >
                  {copiedCode === featuredPromo.code
                    ? `Đã sao chép mã ${featuredPromo.code}!`
                    : `Nhận mã ngay (${featuredPromo.code})`}
                </button>
              )}
            </div>
          )}

          {/* Ưu đãi nổi bật */}
          <div className="section-header">
            <div className="section-title">
              <Flame className="section-title-icon" size={22} />
              <span>
                Ưu đãi nổi bật
                {isLoading && <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: 8, fontWeight: 400 }}>Đang tải...</span>}
              </span>
            </div>
          </div>

          {!isLoading && filteredPromos.length === 0 && (
            <div style={{ padding: '32px 0', textAlign: 'center', color: 'var(--text-muted)' }}>
              <AlertCircle size={22} style={{ marginBottom: 8 }} />
              <div>Hiện chưa có ưu đãi nào trong nhóm này.</div>
            </div>
          )}

          <div className="promo-grid">
            {filteredPromos.map((p, idx) => {
              const discLabel = getDiscountLabel(p);
              const cardKey = p.id || p.code || idx;
              const imgSrc = p.image || p.bannerUrl || p.imageUrl;
              const hasImage = Boolean(imgSrc) && !brokenImages.has(cardKey);
              return (
                <div key={cardKey} className="promo-card">
                  {hasImage ? (
                    <img
                      src={imgSrc}
                      alt={p.name || p.title}
                      className="promo-card-img"
                      onError={() => setBrokenImages(prev => new Set(prev).add(cardKey))}
                    />
                  ) : (
                    <div className="promo-card-img promo-card-visual" style={{ background: promoTheme(p, idx) }} aria-hidden="true">
                      <Ticket className="promo-card-visual-icon" size={88} />
                      <span className="promo-card-visual-value">{discLabel || 'Ưu đãi'}</span>
                      <span className="promo-card-visual-meta">
                        {tierLabel(p.applicableTier)}
                        {Number(p.minOrderValue) > 0 ? ` • Đơn từ ${formatVnd(p.minOrderValue)}` : ''}
                      </span>
                    </div>
                  )}
                  <div className="promo-card-body">
                    {/* Không có ảnh thì mức giảm đã nằm trên phần hình */}
                    {discLabel && hasImage && (
                      <div style={{ marginBottom: 8 }}>
                        <span className="badge-tag" style={{ background: 'rgba(231,26,15,0.2)', color: '#ff4d5a', border: '1px solid rgba(231,26,15,0.4)' }}>
                          {discLabel}
                        </span>
                      </div>
                    )}
                    <h4 className="promo-card-title">{p.name || p.title}</h4>
                    <p className="promo-card-desc">{p.description || p.desc}</p>

                    <div className="promo-card-footer">
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={12} />
                        Hạn: {formatExpiry(p.endDate || p.validTo)}
                      </span>
                      {/* Chỉ ưu đãi có mã mới áp dụng được khi đặt vé; không có chức năng "lưu vào ví" */}
                      {p.code && (
                        <button
                          className="btn-copy-code"
                          onClick={() => handleCopy(p.code)}
                          title={`Sao chép mã ${p.code}`}
                        >
                          {copiedCode === p.code ? <><Check size={13} /> Đã chép</> : <><Copy size={13} /> {p.code}</>}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Mã giảm giá section */}
          {vouchers.length > 0 && (
            <>
              <div className="section-header" style={{ marginTop: 32 }}>
                <div className="section-title">
                  <Tag className="section-title-icon" size={22} />
                  <span>Mã giảm giá đang áp dụng</span>
                </div>
              </div>

              <div className="vouchers-list">
                {vouchers.map((v, idx) => {
                  const discLabel = getDiscountLabel(v);
                  return (
                    <div key={v.id || v.code || idx} className="voucher-item">
                      <div className="voucher-left">
                        <div className="voucher-tag">{discLabel || v.tag}</div>
                        <div>
                          <div className="voucher-title">{v.name || v.title}</div>
                          <div className="voucher-meta">
                            {v.description || v.desc}
                            {v.minOrderValue && Number(v.minOrderValue) > 0 && (
                              <span style={{ color: '#94a3b8' }}> • Đơn từ {formatVnd(v.minOrderValue)}</span>
                            )}
                            {' • '}Hạn dùng: {formatExpiry(v.endDate || v.validTo)}
                          </div>
                        </div>
                      </div>

                      <div className="voucher-right">
                        <span className="voucher-code-badge">{v.code}</span>
                        <button
                          className="btn-copy-code"
                          onClick={() => handleCopy(v.code)}
                        >
                          {copiedCode === v.code ? (
                            <><Check size={14} /> Đã chép</>
                          ) : (
                            <><Copy size={14} /> Sao chép</>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}


        </main>
      </div>
    </div>
  );
}