import React from 'react';
import { Link } from 'react-router-dom';
import { Shield, Phone, Mail, MapPin } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div className="footer-grid">
          <div className="footer-col">
            <div className="navbar-brand" style={{ marginBottom: 14 }}>
              <span className="brand-logo" style={{ fontSize: '2.2rem' }}>CGV</span>
            </div>
            <p>
              Hệ thống rạp chiếu phim kỹ thuật số tiêu chuẩn quốc tế. Mang đến trải nghiệm điện ảnh chân thực, màn chiếu khổng lồ IMAX, âm thanh vòm Dolby Atmos và hệ sinh thái ưu đãi độc quyền.
            </p>
            <div style={{ display: 'flex', gap: 12, color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Phone size={14} /> 1900 6017
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Mail size={14} /> cskh@cgv.vn
              </span>
            </div>
          </div>

          <div className="footer-col">
            <h4>Khám phá</h4>
            <ul>
              <li><a href="/movies">Phim đang chiếu</a></li>
              <li><a href="/movies">Phim sắp chiếu</a></li>
              <li><a href="/cinemas">Cụm rạp toàn quốc</a></li>
              <li><a href="/promotions">Ưu đãi & Khuyến mãi</a></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>Chính sách</h4>
            <ul>
              <li><Link to="/chinh-sach#dieu-khoan">Điều khoản sử dụng</Link></li>
              <li><Link to="/chinh-sach#bao-mat">Chính sách bảo mật</Link></li>
              <li><Link to="/chinh-sach#quy-dinh-ve">Quy định vé & Đổi trả</Link></li>
              <li><Link to="/chinh-sach#do-tuoi">Tiêu chuẩn độ tuổi (P, K, T13, T16, T18)</Link></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>Dịch vụ Doanh nghiệp</h4>
            <ul>
              <li>
                <a href="mailto:business@cgv.vn" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Mail size={16} aria-hidden="true" /> business@cgv.vn
                </a>
              </li>
              <li>
                <a href="tel:19006017" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Phone size={16} aria-hidden="true" /> 1900 6017 (nhánh 2)
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <span>&copy; 2026 CGV Enterprise. Nền tảng đặt vé Microservices chuẩn CGV.</span>
        </div>
      </div>
    </footer>
  );
}