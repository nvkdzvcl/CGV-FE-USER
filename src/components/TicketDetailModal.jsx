import React, { useState, useEffect, useCallback } from 'react';
import QRCode from 'qrcode';
import { X, Printer, Download, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ApiService } from '../services/api';
import '../styles/ticket-modal.css';

// ─── Code 128B Barcode Patterns ───
const CODE128_PATTERNS = [
  "212222","222122","222221","121223","121322","131222","122213","122312","132212","221213",
  "221312","231212","112232","122132","122231","113222","123122","123221","223211","221132",
  "221231","213212","223112","312131","311222","321122","321221","312212","322112","322211",
  "212123","212321","232121","111323","131123","131321","112313","132113","132311","211313",
  "231113","231311","112133","112331","132131","113123","113321","133121","313121","211331",
  "231131","213113","213311","213131","311123","311321","331121","312113","312311","332111",
  "314111","221411","431111","111224","111422","121124","121421","141122","141221","112214",
  "112412","122114","122411","142112","142211","241211","221114","413111","241112","134111",
  "111242","121142","121241","114212","124112","124211","411212","421112","421211","212141",
  "214121","412121","111143","111341","131141","114113","114311","411113","411311","113141",
  "114131","311141","411131","211412","211214","211232","2331112"
];

function generateCode128Modules(text) {
  const clean = String(text || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20) || 'CGV-TICKET';
  let indices = [104]; // Start B
  let checksum = 104;

  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i) - 32;
    if (code >= 0 && code <= 95) {
      indices.push(code);
      checksum += code * (i + 1);
    }
  }
  indices.push(checksum % 103);
  indices.push(106); // Stop

  let patternStr = indices.map(idx => CODE128_PATTERNS[idx] || CODE128_PATTERNS[0]).join('');
  let modules = [];
  let isBar = true;
  for (const digit of patternStr) {
    const width = parseInt(digit, 10);
    for (let w = 0; w < width; w++) {
      modules.push(isBar ? 1 : 0);
    }
    isBar = !isBar;
  }
  return { modules, text: clean };
}

function BarcodeSvg({ value, height = 50, showText = true }) {
  const { modules, text } = generateCode128Modules(value);
  const barWidth = 2;
  const quietZone = 8;
  const totalWidth = modules.length * barWidth + quietZone * 2;

  return (
    <div className="barcode-container">
      <svg
        viewBox={`0 0 ${totalWidth} ${height}`}
        className="barcode-svg"
        shapeRendering="crispEdges"
        preserveAspectRatio="xMidYMid meet"
      >
        <rect x="0" y="0" width={totalWidth} height={height} fill="#ffffff" />
        {modules.map((m, idx) =>
          m === 1 ? (
            <rect
              key={idx}
              x={quietZone + idx * barWidth}
              y="0"
              width={barWidth}
              height={height}
              fill="#000000"
            />
          ) : null
        )}
      </svg>
      {showText && <div className="barcode-text">*{text}*</div>}
    </div>
  );
}

// Bọc ngoài: chưa có vé thì không render gì. Hook nằm hết trong TicketDetailContent để luôn được gọi
// theo cùng thứ tự (trước đây useCallback/useEffect nằm sau lệnh return sớm, vi phạm rules-of-hooks).
export default function TicketDetailModal({ booking, onClose }) {
  if (!booking) return null;
  return <TicketDetailContent booking={booking} onClose={onClose} />;
}

const vnd = (n) => `${Number(n || 0).toLocaleString('vi-VN')} đ`;

const VIEWING_MODE_LABEL = { SUBTITLED: 'Phụ đề', SUBTITLE: 'Phụ đề', DUBBED: 'Lồng tiếng', ORIGINAL: 'Nguyên bản' };

function formatShowtime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const time = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
  const day = d.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
  return `${time} · ${day.charAt(0).toUpperCase()}${day.slice(1)}`;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Chia chữ thành nhiều dòng vừa chiều rộng cho canvas
function wrapLines(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  words.forEach(word => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  });
  if (line) lines.push(line);
  return lines;
}

function TicketDetailContent({ booking, onClose }) {
  const { currentUser } = useAuth();
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [downloading, setDownloading] = useState(false);

  const [details, setDetails] = useState({
    movieTitle: booking?.movieTitle || '',
    posterUrl: booking?.posterUrl || '',
    ageRating: booking?.ageRating || '',
    cinemaName: booking?.cinemaName || '',
    cinemaAddress: booking?.cinemaAddress || '',
    roomName: booking?.roomName || '',
    showtimeStart: booking?.showtimeStart || null,
    seatLabels: booking?.seatLabels || [],
    // Định dạng chiếu và phụ đề/lồng tiếng lấy từ suất chiếu; đơn đặt vé không lưu các trường này
    format: booking?.format || '',
    viewingMode: booking?.viewingMode || '',
  });

  // QR sinh tại chỗ bằng thư viện qrcode, nội dung giữ nguyên để máy soát vé đọc được
  useEffect(() => {
    if (!booking?.bookingId) return;
    QRCode.toDataURL(`CGV_TICKET_${booking.bookingId}`, {
      width: 300,
      margin: 1,
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then(url => setQrDataUrl(url))
      .catch(err => console.error('Lỗi sinh QR code nội bộ:', err));
  }, [booking?.bookingId]);

  // Bổ sung thông tin suất chiếu, độ tuổi và ghế từ API nếu đơn chưa có
  useEffect(() => {
    let isMounted = true;
    const showtimeId = booking?.showtimeId;
    const bookingId = booking?.bookingId;

    if (showtimeId) {
      ApiService.getShowtimeById(showtimeId)
        .then(res => {
          if (!isMounted) return;
          const s = res?.data || res;
          if (!s) return;
          setDetails(prev => ({
            ...prev,
            movieTitle: prev.movieTitle || s.movieTitle || s.movie?.title || '',
            cinemaName: prev.cinemaName || s.roomResponse?.cinemaResponse?.name || '',
            cinemaAddress: prev.cinemaAddress || s.roomResponse?.cinemaResponse?.address || '',
            roomName: prev.roomName || s.roomResponse?.name || '',
            showtimeStart: prev.showtimeStart || s.startTime || null,
            format: s.format || s.roomResponse?.format || prev.format,
            viewingMode: s.viewingMode || prev.viewingMode,
          }));
          if (s.movieId && ApiService.getMovieById) {
            ApiService.getMovieById(s.movieId)
              .then(m => {
                const movie = m?.data || m;
                if (!isMounted || !movie) return;
                setDetails(prev => ({
                  ...prev,
                  ageRating: prev.ageRating || movie.ageRating || '',
                  posterUrl: prev.posterUrl || movie.posterUrl || '',
                }));
              })
              .catch(() => {});
          }
        })
        .catch(err => console.warn('Lỗi khi tải thông tin suất chiếu từ catalog:', err));
    }

    if (bookingId && (!details.seatLabels || details.seatLabels.length === 0)) {
      ApiService.getBookingById(bookingId)
        .then(res => {
          if (!isMounted) return;
          const bData = res?.data || res;
          if (bData?.seatLabels && bData.seatLabels.length > 0) {
            setDetails(prev => ({
              ...prev,
              seatLabels: bData.seatLabels,
              movieTitle: prev.movieTitle || bData.movieTitle,
              cinemaName: prev.cinemaName || bData.cinemaName,
              roomName: prev.roomName || bData.roomName,
              showtimeStart: prev.showtimeStart || bData.showtimeStart,
              posterUrl: prev.posterUrl || bData.posterUrl || '',
            }));
          }
        })
        .catch(err => console.warn('Lỗi khi tải chi tiết ghế booking:', err));
    }

    return () => { isMounted = false; };
  }, [booking]);

  const isConfirmed = booking.status === 'CONFIRMED' || booking.status === 'SUCCESS' || booking.status === 'ĐÃ THANH TOÁN';
  const cleanId = String(booking.bookingId || '').replace(/-/g, '').slice(0, 10).toUpperCase();
  const barcodeValue = `CGV-${cleanId}`;

  // Thiếu dữ liệu thì để trống, không in thông tin mẫu lên vé
  const movieTitle = details.movieTitle || '—';
  const cinemaName = details.cinemaName || '—';
  const roomName = details.roomName || '—';
  const roomLabel = details.format && !roomName.toUpperCase().includes(String(details.format).toUpperCase())
    ? `${roomName} (${details.format})`
    : roomName;
  const formatLine = [details.format, VIEWING_MODE_LABEL[String(details.viewingMode).toUpperCase()]].filter(Boolean).join(' · ') || '—';
  const timeLabel = formatShowtime(details.showtimeStart);
  const seatList = details.seatLabels?.length ? details.seatLabels : (booking.seatLabels || []);
  const seatText = seatList.length ? seatList.join(', ') : '—';

  // Khách hàng: chỉ hiện tên, không hiện email
  const customerName = currentUser?.fullName || currentUser?.name || currentUser?.username || '—';
  const customerTier = (currentUser?.membershipTier?.name || currentUser?.membershipTier?.code || currentUser?.tier || '').toString();

  const finalAmount = Number(booking.finalAmount ?? booking.totalBaseAmount ?? 0);
  const discount = Number(booking.discountAmount || 0);
  const baseAmount = Number(booking.totalBaseAmount ?? finalAmount + discount);
  const paidLabel = isConfirmed ? 'ĐÃ THANH TOÁN (VNPay)' : 'CHỜ THANH TOÁN';

  const handlePrint = useCallback(() => {
    const ticketElem = document.getElementById('printable-ticket');
    if (!ticketElem) {
      window.print();
      return;
    }
    document.getElementById('cgv-ticket-print-iframe')?.remove();

    // In riêng chiếc vé qua iframe ẩn, nền trắng cho tiết kiệm mực
    const iframe = document.createElement('iframe');
    iframe.id = 'cgv-ticket-print-iframe';
    Object.assign(iframe.style, { position: 'fixed', top: '-9999px', left: '-9999px', width: '800px', height: '1100px', border: 'none' });
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentWindow.document;
    frameDoc.open();
    frameDoc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Ve_Xem_Phim_CGV_${cleanId}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 0; font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #111827; background: #fff; }
    .tk-card { width: 440px; margin: 0 auto; border: 2px dashed #9ca3af; border-radius: 14px; padding: 22px 24px; }
    .tk-top { display: flex; justify-content: space-between; align-items: flex-start; }
    .tk-brand { display: flex; align-items: center; gap: 10px; }
    .tk-logo { font-weight: 900; font-size: 1.6rem; color: #e11d48; font-style: italic; }
    .tk-brand b { display: block; font-size: 0.95rem; }
    .tk-brand small, .tk-customer small { color: #6b7280; font-size: 0.7rem; letter-spacing: 0.06em; }
    .tk-customer { text-align: right; }
    .tk-customer b { display: block; font-size: 0.9rem; }
    .tk-movie { display: flex; align-items: center; gap: 12px; margin: 16px 0 12px; }
    .tk-poster { width: 56px; height: 80px; object-fit: cover; border-radius: 6px; }
    .tk-age { background: #f59e0b; color: #111; font-weight: 800; font-size: 0.75rem; padding: 2px 7px; border-radius: 5px; }
    .tk-title { font-size: 1.15rem; font-weight: 800; margin: 0; text-transform: uppercase; }
    .tk-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 18px; font-size: 0.85rem; }
    .tk-col + .tk-col { border-left: 1px solid #e5e7eb; padding-left: 18px; }
    .tk-field { margin-bottom: 8px; }
    .tk-field label { display: block; color: #6b7280; font-size: 0.78rem; }
    .tk-seats { color: #e11d48; font-weight: 800; }
    .tk-money { display: grid; grid-template-columns: 1fr 1fr 1.3fr; gap: 8px; margin-top: 8px; padding: 10px 12px; border-radius: 8px; background: #f3f4f6; font-size: 0.8rem; }
    .tk-money label { display: block; color: #6b7280; font-size: 0.72rem; }
    .tk-money .is-discount { color: #059669; }
    .tk-money .is-total { color: #e11d48; text-align: right; }
    .tk-money .is-total b { font-size: 1rem; }
    .tk-perf { border-top: 2px dashed #d1d5db; margin: 18px -24px; }
    .tk-perf i { display: none; }
    .tk-codes { text-align: center; }
    .tk-qr { width: 150px; height: 150px; }
    .barcode-container { display: flex; justify-content: center; margin-top: 6px; }
    .barcode-svg { width: 240px; height: 44px; }
    .tk-code-label { color: #6b7280; font-size: 0.78rem; margin-top: 8px; }
    .tk-code { font-family: ui-monospace, Consolas, monospace; font-size: 1.6rem; font-weight: 800; letter-spacing: 0.08em; }
    .tk-hint { color: #4b5563; font-size: 0.78rem; font-weight: 600; }
    .tk-checked, .tk-status, .tk-actions, .tk-perf-bottom { display: none; }
  </style>
</head>
<body>${ticketElem.outerHTML}</body>
</html>`);
    frameDoc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (err) {
        console.error('Lỗi khi in qua iframe:', err);
      } finally {
        setTimeout(() => iframe.remove(), 3000);
      }
    }, 250);
  }, [cleanId]);

  // Vẽ vé ra ảnh PNG bằng canvas (không cần thư viện ngoài). Poster nằm ở máy chủ khác nên không vẽ vào ảnh.
  const handleDownloadImage = useCallback(async () => {
    if (!qrDataUrl) return;
    setDownloading(true);
    try {
      const W = 600;
      const H = 960;
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = W * scale;
      canvas.height = H * scale;
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);
      const font = (weight, size) => `${weight} ${size}px "Segoe UI", Roboto, Arial, sans-serif`;

      ctx.fillStyle = '#0b0b10';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#18181d';
      ctx.beginPath();
      ctx.roundRect(24, 24, W - 48, H - 48, 18);
      ctx.fill();

      ctx.fillStyle = '#e11d48';
      ctx.font = `italic ${font(900, 38)}`;
      ctx.fillText('CGV', 52, 84);
      ctx.fillStyle = '#ffffff';
      ctx.font = font(700, 18);
      ctx.fillText('VÉ ĐIỆN TỬ', 148, 66);
      ctx.fillStyle = '#a1a1aa';
      ctx.font = font(500, 12);
      ctx.fillText('DIGITAL TICKET', 148, 86);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffffff';
      ctx.font = font(700, 16);
      ctx.fillText(customerName, W - 52, 66);
      ctx.textAlign = 'left';

      let y = 136;
      ctx.font = font(800, 24);
      ctx.fillStyle = '#ffffff';
      const titleText = details.ageRating ? `[${details.ageRating}] ${movieTitle.toUpperCase()}` : movieTitle.toUpperCase();
      wrapLines(ctx, titleText, W - 104).slice(0, 2).forEach(line => { ctx.fillText(line, 52, y); y += 32; });

      y += 8;
      const rows = [
        ['Rạp', cinemaName], ['Phòng', roomLabel], ['Ghế', seatText],
        ['Suất chiếu', timeLabel], ['Định dạng', formatLine],
      ];
      rows.forEach(([label, value]) => {
        ctx.fillStyle = '#a1a1aa';
        ctx.font = font(500, 14);
        ctx.fillText(label, 52, y);
        ctx.fillStyle = label === 'Ghế' ? '#fb7185' : '#ffffff';
        ctx.font = font(600, 15);
        ctx.textAlign = 'right';
        ctx.fillText(value, W - 52, y);
        ctx.textAlign = 'left';
        y += 30;
      });

      y += 6;
      ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
      ctx.beginPath();
      ctx.roundRect(44, y - 22, W - 88, 52, 10);
      ctx.fill();
      ctx.font = font(500, 13);
      ctx.fillStyle = '#d4d4d8';
      ctx.fillText(`Tạm tính ${vnd(baseAmount)}`, 58, y + 8);
      if (discount > 0) {
        ctx.fillStyle = '#34d399';
        ctx.fillText(`Giảm -${vnd(discount)}`, 228, y + 8);
      }
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fb7185';
      ctx.font = font(800, 17);
      ctx.fillText(vnd(finalAmount), W - 58, y + 9);
      ctx.textAlign = 'left';

      y += 62;
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(44, y);
      ctx.lineTo(W - 44, y);
      ctx.stroke();
      ctx.setLineDash([]);

      y += 28;
      const qr = await loadImage(qrDataUrl);
      const qrSize = 200;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect((W - qrSize) / 2 - 10, y - 10, qrSize + 20, qrSize + 20);
      ctx.drawImage(qr, (W - qrSize) / 2, y, qrSize, qrSize);
      y += qrSize + 26;

      const { modules } = generateCode128Modules(barcodeValue);
      const barW = 1.6;
      const bw = modules.length * barW;
      const bx = (W - bw) / 2;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx - 12, y - 8, bw + 24, 64);
      ctx.fillStyle = '#000000';
      modules.forEach((m, i) => { if (m) ctx.fillRect(bx + i * barW, y, barW, 48); });
      y += 86;

      ctx.textAlign = 'center';
      ctx.fillStyle = '#a1a1aa';
      ctx.font = font(500, 14);
      ctx.fillText('Mã đặt vé', W / 2, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = font(800, 34);
      ctx.fillText(barcodeValue, W / 2, y + 42);
      ctx.fillStyle = '#a1a1aa';
      ctx.font = font(600, 14);
      ctx.fillText('Đưa mã này cho nhân viên soát vé', W / 2, y + 72);

      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Ve_CGV_${cleanId}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {
      console.error('Không tạo được ảnh vé:', err);
    } finally {
      setDownloading(false);
    }
  }, [qrDataUrl, customerName, movieTitle, details.ageRating, cinemaName, roomLabel, seatText, timeLabel,
    formatLine, baseAmount, discount, finalAmount, barcodeValue, cleanId]);

  // Ctrl+P / Cmd+P in vé khi modal đang mở; Esc để đóng
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        handlePrint();
      } else if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handlePrint, onClose]);

  return (
    <div className="modal-backdrop ticket-modal-backdrop" onClick={onClose}>
      <div className="tk-wrap" role="dialog" aria-modal="true" aria-label="Vé điện tử" onClick={e => e.stopPropagation()}>
        <div className="tk-card" id="printable-ticket">
          <div className="tk-top">
            <div className="tk-brand">
              <span className="tk-logo">CGV</span>
              <div>
                <b>VÉ ĐIỆN TỬ</b>
                <small>DIGITAL TICKET</small>
              </div>
            </div>
            <div className="tk-customer">
              <b>{customerName}</b>
              {customerTier && <small>{customerTier}</small>}
            </div>
          </div>

          <div className="tk-movie">
            {details.posterUrl && <img className="tk-poster" src={details.posterUrl} alt="" />}
            {details.ageRating && <span className="tk-age">{details.ageRating}</span>}
            <h3 className="tk-title">{movieTitle}</h3>
          </div>

          <div className="tk-grid">
            <div className="tk-col">
              <div className="tk-field"><label>Rạp:</label><span>{cinemaName}</span></div>
              <div className="tk-field"><label>Phòng:</label><span>{roomLabel}</span></div>
              <div className="tk-field"><label>Ghế:</label><span className="tk-seats">{seatText}</span></div>
            </div>
            <div className="tk-col">
              <div className="tk-field"><label>Suất chiếu:</label><span>{timeLabel}</span></div>
              <div className="tk-field"><label>Định dạng:</label><span>{formatLine}</span></div>
            </div>
          </div>

          <div className={`tk-money ${isConfirmed ? '' : 'is-pending'}`}>
            <div><label>Tạm tính:</label><span>{vnd(baseAmount)}</span></div>
            <div className="is-discount"><label>Giảm giá:</label><span>{discount > 0 ? `-${vnd(discount)}` : vnd(0)}</span></div>
            <div className="is-total"><label>{paidLabel}</label><b>{vnd(finalAmount)}</b></div>
          </div>

          <div className="tk-perf" aria-hidden="true"><i /><i /></div>

          <div className="tk-codes">
            {qrDataUrl
              ? <img className="tk-qr" src={qrDataUrl} alt={`Mã QR vé ${barcodeValue}`} />
              : <div className="tk-qr tk-qr-empty" />}
            <BarcodeSvg value={barcodeValue} height={44} showText={false} />
            <div className="tk-code-label">Mã đặt vé</div>
            <div className="tk-code">{barcodeValue}</div>
            <div className="tk-hint">Đưa mã này cho nhân viên soát vé</div>
            {booking.checkedInAt && (
              <div className="tk-checked">
                <CheckCircle2 size={14} /> Đã soát vé lúc {formatShowtime(booking.checkedInAt)}
              </div>
            )}
          </div>

          <div className="tk-perf tk-perf-bottom" aria-hidden="true"><i /><i /></div>

          <div className="tk-actions">
            <button type="button" className="tk-btn tk-btn-red" onClick={handlePrint}>
              <Printer size={17} /> In vé
            </button>
            <button type="button" className="tk-btn tk-btn-red" onClick={handleDownloadImage} disabled={!qrDataUrl || downloading}>
              <Download size={17} /> {downloading ? 'Đang tạo ảnh...' : 'Tải ảnh vé'}
            </button>
            <button type="button" className="tk-btn" onClick={onClose}>
              <X size={17} /> Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
