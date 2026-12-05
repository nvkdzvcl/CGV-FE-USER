import React, { useState, useEffect, useMemo } from 'react';
import { Gift, Copy, Check, Clock, AlertCircle, Crown, Info, Ticket } from 'lucide-react';
import { PROMOTIONS } from '../data/mockData';
import { ApiService } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import '../styles/promotions-v2.css';

const USE_MOCK = import.meta.env.VITE_ENABLE_MOCK_FALLBACK === 'true';

// Hạng thành viên của backend (commondto MembershipTier): mã áp dụng cho hạng đó trở lên
const TIER_LEVEL = { ALL: 0, MEMBER: 1, SILVER: 2, GOLD: 3, PLATINUM: 4 };
const TIER_NAME = { MEMBER: 'Thành viên', SILVER: 'Bạc', GOLD: 'Vàng', PLATINUM: 'Bạch Kim' };

const isPercent = (p) => p.discountType === 'PERCENT' || p.discountType === 'PERCENTAGE';
const isTierOnly = (p) => Boolean(p.applicableTier) && p.applicableTier !== 'ALL';

const CATEGORIES = [
  { id: 'ALL', label: 'Tất cả', match: () => true },
  { id: 'PERCENT', label: 'Giảm theo %', match: isPercent },
  { id: 'FIXED', label: 'Giảm tiền trực tiếp', match: p => !isPercent(p) },
  { id: 'MEMBER', label: 'Theo hạng thành viên', match: isTierOnly },
];

const THEMES = ['rose', 'amber', 'violet', 'sky', 'emerald'];

function themeOf(promo, idx) {
  const key = String(promo.code || promo.id || idx);
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return THEMES[hash % THEMES.length];
}

const formatVnd = (n) => `${Number(n || 0).toLocaleString('vi-VN')} đ`;
const formatK = (n) => {
  const v = Number(n || 0);
  return v >= 1000 && v % 1000 === 0 ? `${(v / 1000).toLocaleString('vi-VN')}K` : formatVnd(v);
};

function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function valueLabel(p) {
  return isPercent(p) ? `${Number(p.discountValue)}%` : formatK(p.discountValue);
}

function tierText(tier) {
  if (!tier || tier === 'ALL') return 'Mọi khách hàng';
  if (tier === 'MEMBER') return 'Thành viên đã đăng ký';
  return `Từ hạng ${TIER_NAME[tier] || tier}`;
}

function conditions(p) {
  const list = [];
  if (Number(p.minOrderValue) > 0) list.push(`Đơn từ ${formatVnd(p.minOrderValue)}`);
  if (isPercent(p) && Number(p.maxDiscountAmount) > 0) list.push(`Giảm tối đa ${formatVnd(p.maxDiscountAmount)}`);
  if (Number(p.maxUsesPerUser) > 0) list.push(`Mỗi tài khoản dùng ${p.maxUsesPerUser} lần`);
  return list;
}

function CopyButton({ code, copied, onCopy, large = false }) {
  return (
    <button
      type="button"
      className={`pr-copy ${copied ? 'is-copied' : ''} ${large ? 'pr-copy-lg' : ''}`}
      onClick={() => onCopy(code)}
      aria-label={`Sao chép mã ${code}`}
    >
      {copied ? <><Check size={15} /> Đã sao chép</> : <><Copy size={15} /> Sao chép mã</>}
    </button>
  );
}

export default function PromotionsPage() {
  const { currentUser, isAuthenticated } = useAuth();
  const [copiedCode, setCopiedCode] = useState(null);
  const [activeCategory, setActiveCategory] = useState('ALL');
  // Dữ liệu mẫu chỉ dùng khi bật VITE_ENABLE_MOCK_FALLBACK
  const [promotions, setPromotions] = useState(USE_MOCK ? PROMOTIONS : []);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    setIsLoading(true);
    ApiService.getPromotions()
      .then(list => {
        const arr = Array.isArray(list) ? list : (list?.data || []);
        // Chỉ ưu đãi có mã mới áp dụng được khi đặt vé
        setPromotions(arr.filter(p => p.code && String(p.code).trim() !== ''));
        setLoadError(false);
      })
      .catch(err => {
        console.warn('Promotions API error:', err.message);
        setLoadError(true);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const handleCopy = (code) => {
    if (!code) return;
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(prev => (prev === code ? null : prev)), 2500);
  };

  const userTier = String(currentUser?.membershipTier?.code || currentUser?.tier || '').toUpperCase();
  const userLevel = isAuthenticated ? (TIER_LEVEL[userTier] ?? 1) : 0;
  const eligibility = (p) => {
    const need = TIER_LEVEL[p.applicableTier || 'ALL'] ?? 0;
    if (need === 0) return null;
    if (!isAuthenticated) return { ok: false, text: 'Đăng nhập để dùng' };
    return userLevel >= need ? { ok: true, text: 'Hạng của bạn dùng được' } : { ok: false, text: 'Chưa đủ hạng' };
  };

  // Ưu đãi nổi bật: mã cho mọi khách có mức giảm lớn nhất (ưu tiên %)
  const featured = useMemo(() => {
    const open = promotions.filter(p => !isTierOnly(p));
    const pool = open.length ? open : promotions;
    return [...pool].sort((a, b) => {
      const va = isPercent(a) ? Number(a.maxDiscountAmount || 0) || Number(a.discountValue) * 1000 : Number(a.discountValue);
      const vb = isPercent(b) ? Number(b.maxDiscountAmount || 0) || Number(b.discountValue) * 1000 : Number(b.discountValue);
      return vb - va;
    })[0];
  }, [promotions]);

  const counts = useMemo(
    () => Object.fromEntries(CATEGORIES.map(c => [c.id, promotions.filter(c.match).length])),
    [promotions]
  );

  const filtered = useMemo(() => {
    const category = CATEGORIES.find(c => c.id === activeCategory) || CATEGORIES[0];
    return promotions.filter(category.match);
  }, [promotions, activeCategory]);

  return (
    <div className="pr-page">
      <header className="pr-head">
        <h1 className="pr-title">Ưu đãi &amp; Khuyến mãi</h1>
        <p className="pr-sub">Sao chép mã và nhập ở bước chọn ghế, trước khi thanh toán VNPay.</p>
      </header>

      {featured && (
        <section className={`pr-hero pr-theme-${themeOf(featured, 0)}`}>
          <div className="pr-hero-main">
            <span className="pr-hero-tag"><Gift size={14} /> Ưu đãi nổi bật</span>
            <h2 className="pr-hero-title">{featured.name}</h2>
            {featured.description && <p className="pr-hero-desc">{featured.description}</p>}
            <div className="pr-hero-conds">
              <span><Crown size={14} /> {tierText(featured.applicableTier)}</span>
              {conditions(featured).map(c => <span key={c}>{c}</span>)}
              {featured.validTo && <span><Clock size={14} /> HSD {formatDate(featured.validTo)}</span>}
            </div>
          </div>
          <div className="pr-hero-code">
            <span className="pr-hero-value">{valueLabel(featured)}</span>
            <span className="pr-hero-off">GIẢM</span>
            <div className="pr-code-box">{featured.code}</div>
            <CopyButton code={featured.code} copied={copiedCode === featured.code} onCopy={handleCopy} large />
          </div>
        </section>
      )}

      <div className="pr-tabs" role="tablist" aria-label="Lọc ưu đãi">
        {CATEGORIES.map(cat => (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={activeCategory === cat.id}
            className={`pr-tab ${activeCategory === cat.id ? 'active' : ''}`}
            onClick={() => setActiveCategory(cat.id)}
          >
            {cat.label} <span>{counts[cat.id] || 0}</span>
          </button>
        ))}
      </div>

      {isLoading && promotions.length === 0 ? (
        <div className="pr-empty"><Ticket size={34} /><span>Đang tải ưu đãi...</span></div>
      ) : loadError && promotions.length === 0 ? (
        <div className="pr-empty"><AlertCircle size={34} /><strong>Không tải được ưu đãi</strong><span>Vui lòng thử lại sau.</span></div>
      ) : filtered.length === 0 ? (
        <div className="pr-empty"><AlertCircle size={34} /><strong>Chưa có ưu đãi trong nhóm này</strong></div>
      ) : (
        <div className="pr-grid">
          {filtered.map((p, idx) => {
            const elig = eligibility(p);
            return (
              <article key={p.id || p.code} className={`pr-coupon pr-theme-${themeOf(p, idx)}`}>
                <div className="pr-stub">
                  <span className="pr-stub-value">{valueLabel(p)}</span>
                  <span className="pr-stub-off">GIẢM</span>
                  {isPercent(p) && Number(p.maxDiscountAmount) > 0 && (
                    <span className="pr-stub-max">tối đa {formatK(p.maxDiscountAmount)}</span>
                  )}
                </div>

                <div className="pr-body">
                  <div className="pr-body-top">
                    <h3 className="pr-name">{p.name}</h3>
                    {elig && (
                      <span className={`pr-elig ${elig.ok ? 'is-ok' : ''}`}>{elig.text}</span>
                    )}
                  </div>
                  {p.description && <p className="pr-desc">{p.description}</p>}
                  <ul className="pr-conds">
                    <li><Crown size={13} /> {tierText(p.applicableTier)}</li>
                    {conditions(p).map(c => <li key={c}><Info size={13} /> {c}</li>)}
                  </ul>
                  <div className="pr-foot">
                    <span className="pr-exp"><Clock size={13} /> {p.validTo ? `HSD ${formatDate(p.validTo)}` : 'Không giới hạn'}</span>
                    <div className="pr-code-row">
                      <span className="pr-code">{p.code}</span>
                      <CopyButton code={p.code} copied={copiedCode === p.code} onCopy={handleCopy} />
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
