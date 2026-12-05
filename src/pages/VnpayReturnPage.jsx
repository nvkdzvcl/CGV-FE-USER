import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { Check, X, Ticket, RefreshCw, AlertTriangle } from 'lucide-react';
import { ApiService } from '../services/api';
import { realtime } from '../services/realtimeService';
import { useAuth } from '../hooks/useAuth';
import TicketDetailModal from '../components/TicketDetailModal';
import '../styles/vnpay-return.css';

function formatShowtime(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const time = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
  const day = d.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
  return `${time} · ${day.charAt(0).toUpperCase()}${day.slice(1)}`;
}

const VNPAY_ERROR_CODES = {
  '07': 'Trừ tiền thành công nhưng giao dịch bị nghi ngờ gian lận.',
  '09': 'Thẻ/Tài khoản chưa đăng ký dịch vụ Internet Banking tại ngân hàng.',
  '10': 'Khách hàng xác thực thông tin thẻ/tài khoản không đúng quá 3 lần.',
  '11': 'Đã hết hạn chờ thanh toán. Xin vui lòng thực hiện lại giao dịch.',
  '12': 'Thẻ/Tài khoản của khách hàng bị khóa.',
  '13': 'Quý khách nhập sai mật khẩu xác thực giao dịch (OTP).',
  '24': 'Khách hàng đã bấm Hủy giao dịch thanh toán.',
  '51': 'Tài khoản của quý khách không đủ số dư để thực hiện giao dịch.',
  '65': 'Tài khoản đã vượt quá hạn mức giao dịch trong ngày.',
  '75': 'Ngân hàng thanh toán đang bảo trì.',
  '79': 'Khách hàng nhập sai mật khẩu thanh toán quá số lần quy định.',
  '99': 'Lỗi không xác định từ cổng thanh toán VNPAY.'
};

export default function VnpayReturnPage() {
  const { currentUser } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [bookingDetails, setBookingDetails] = useState(null);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const [accessNotice, setAccessNotice] = useState('');
  const [showTicket, setShowTicket] = useState(false);
  const [failedBooking, setFailedBooking] = useState(null);

  // Extract VNPAY query params
  const vnp_ResponseCode = searchParams.get('vnp_ResponseCode');
  const vnp_TxnRef = searchParams.get('vnp_TxnRef'); // bookingId
  const vnp_Amount = searchParams.get('vnp_Amount'); // raw amount * 100
  const vnp_BankCode = searchParams.get('vnp_BankCode');
  const vnp_TransactionNo = searchParams.get('vnp_TransactionNo');
  const vnp_PayDate = searchParams.get('vnp_PayDate');

  const actualAmount = vnp_Amount ? Number(vnp_Amount) / 100 : 0;

  // Extract clean booking UUID from "CGV_<UUID>_<timestamp>" format
  const cleanBookingId = React.useMemo(() => {
    if (!vnp_TxnRef) return null;
    if (vnp_TxnRef.startsWith('CGV_')) {
      const parts = vnp_TxnRef.split('_');
      return parts[1] || vnp_TxnRef;
    }
    return vnp_TxnRef;
  }, [vnp_TxnRef]);

  useEffect(() => {
    let active = true;
    let pollTimer;
    async function verifyPayment() {
      setLoading(true);
      setAccessNotice('');
      try {
        if (!vnp_ResponseCode) {
          setErrorMsg('Không tìm thấy thông tin phản hồi từ cổng thanh toán VNPAY.');
          setIsSuccess(false);
          setLoading(false);
          return;
        }

        // Call backend verification
        const callbackResult = await ApiService.verifyVnpayCallback(window.location.search);

        if (vnp_ResponseCode === '00' && callbackResult !== false) {
          setAwaitingConfirmation(true);
          if (cleanBookingId && cleanBookingId.length === 36) {
            if (!currentUser?.id) {
              setAccessNotice('Đã đăng xuất. Đăng nhập lại đúng tài khoản rồi bấm Kiểm tra lại; không thanh toán lại trước khi biết kết quả.');
              return;
            }
            let attempts = 0;
            const pollBooking = async () => {
              if (!active) return;
              try {
                const booking = await ApiService.getBookingById(cleanBookingId);
                if (!active) return;
                if (booking.status === 'CONFIRMED' || booking.status === 'USED') {
                  setBookingDetails(booking);
                  setIsSuccess(true);
                  setAwaitingConfirmation(false);
                  return;
                }
                if (booking.status === 'CANCELLED' || booking.status === 'REFUNDED') {
                  setAwaitingConfirmation(false);
                  setErrorMsg('Đơn không được xác nhận. Vui lòng liên hệ hỗ trợ và cung cấp mã giao dịch để đối soát/hoàn tiền.');
                  return;
                }
              } catch (err) {
                console.warn('Chưa thể kiểm tra trạng thái đơn:', err);
                if (err.message?.includes('403') || err.message?.includes('quyền') || err.message?.includes('Access denied')) {
                  setAccessNotice('Không xem được đơn bằng tài khoản này. Đăng nhập đúng chủ đơn rồi kiểm tra lại.');
                  return;
                }
              }
              if (++attempts < 15) pollTimer = setTimeout(pollBooking, 2000);
            };
            await pollBooking();
          }
        } else {
          setIsSuccess(false);
          setErrorMsg(vnp_ResponseCode === '00'
            ? 'VNPay báo đã thanh toán nhưng đơn chưa cấp vé. Vui lòng giữ mã giao dịch và liên hệ hỗ trợ để đối soát/hoàn tiền; không đặt lại ngay.'
            : (VNPAY_ERROR_CODES[vnp_ResponseCode] || 'Giao dịch thanh toán không thành công.'));
        }
      } catch (err) {
        console.error('Error verifying VNPAY callback:', err);
        setIsSuccess(false);
        setErrorMsg(err.message || 'Lỗi kiểm tra chữ ký giao dịch.');
      } finally {
        setLoading(false);
      }
    }

    verifyPayment();

    // Lắng nghe realtime SSE từ booking-service: Ngay khi Kafka/Webhook commit, tự động hoàn tất
    const unsubscribe = cleanBookingId && cleanBookingId.length === 36
      ? realtime.subscribeToBookingPayment(
          cleanBookingId,
          (payload) => {
            console.log('[Realtime] Payment confirmed via backend SSE:', payload);
            if (payload?.status !== 'CONFIRMED') return;
            ApiService.getBookingById(cleanBookingId).then(booking => {
              if (!active || booking.status !== 'CONFIRMED') return;
              setBookingDetails(booking);
              setIsSuccess(true);
              setAwaitingConfirmation(false);
              setLoading(false);
            }).catch(() => {});
          },
          (payload) => {
            console.warn('[Realtime] Payment failed via backend SSE:', payload);
            setIsSuccess(false);
            setAwaitingConfirmation(false);
            setLoading(false);
            setErrorMsg(vnp_ResponseCode === '00'
              ? 'Giao dịch cần đối soát: chưa cấp vé. Giữ mã giao dịch và liên hệ hỗ trợ trước khi đặt lại.'
              : (payload?.reason || 'Thanh toán không thành công.'));
          }
        )
      : () => {};

    return () => {
      active = false;
      clearTimeout(pollTimer);
      unsubscribe();
    };
  }, [vnp_ResponseCode, vnp_TxnRef, cleanBookingId, currentUser?.id]);

  // Thanh toán thất bại: lấy lại đơn để biết ghế nào được nhả
  useEffect(() => {
    if (loading || isSuccess || awaitingConfirmation || !currentUser?.id) return;
    if (!cleanBookingId || cleanBookingId.length !== 36) return;
    let active = true;
    ApiService.getBookingById(cleanBookingId)
      .then(b => { if (active) setFailedBooking(b?.data || b); })
      .catch(() => {});
    return () => { active = false; };
  }, [loading, isSuccess, awaitingConfirmation, cleanBookingId, currentUser?.id]);

  // Format VNPAY PayDate: YYYYMMDDHHmmss -> DD/MM/YYYY HH:mm
  const formatPayDate = (raw) => {
    if (!raw || raw.length < 14) return new Date().toLocaleString('vi-VN');
    const y = raw.substring(0, 4);
    const m = raw.substring(4, 6);
    const d = raw.substring(6, 8);
    const h = raw.substring(8, 10);
    const min = raw.substring(10, 12);
    return `${d}/${m}/${y} ${h}:${min}`;
  };

  const receiptBooking = bookingDetails || failedBooking;
  const ticketCode = cleanBookingId ? `CGV-${cleanBookingId.replace(/-/g, '').slice(0, 10).toUpperCase()}` : (vnp_TxnRef || '—');
  const seatText = receiptBooking?.seatLabels?.length ? receiptBooking.seatLabels.join(', ') : '';
  const cinemaLine = [receiptBooking?.cinemaName, receiptBooking?.roomName].filter(Boolean).join(' · ');
  const paidAmount = receiptBooking?.finalAmount ?? actualAmount;
  const paidOk = vnp_ResponseCode === '00';

  return (
    <div className="vr-page">
      {loading ? (
        <section className="vr-card" aria-live="polite">
          <div className="vr-ring" aria-hidden="true" />
          <h1 className="vr-title">Đang xác thực giao dịch...</h1>
          <p className="vr-desc">
            Hệ thống đang kiểm tra kết quả thanh toán từ VNPay, vui lòng không tắt trình duyệt hoặc tải lại trang lúc này.
          </p>
        </section>
      ) : awaitingConfirmation ? (
        <section className="vr-card" aria-live="polite">
          <div className="vr-ring is-amber" aria-hidden="true" />
          <h1 className="vr-title">Đang xác nhận vé...</h1>
          <p className="vr-desc">
            {accessNotice || 'VNPay đã trả kết quả; vé chỉ có hiệu lực khi đơn được xác nhận. Giữ mã đơn dưới đây để tra soát.'}
          </p>
          <div className="vr-receipt">
            <div className="vr-row"><span>Mã đặt vé:</span><strong className="vr-mono">{ticketCode}</strong></div>
          </div>
          <div className="vr-actions">
            <button type="button" className="vr-btn vr-btn-red" onClick={() => window.location.reload()}>
              <RefreshCw size={17} /> Kiểm tra lại
            </button>
            <button type="button" className="vr-btn" onClick={() => navigate('/')}>Về trang chủ</button>
          </div>
        </section>
      ) : isSuccess ? (
        <section className="vr-card is-success">
          <div className="vr-icon is-success"><Check size={46} strokeWidth={2.4} /></div>
          <h1 className="vr-title is-success">Đặt vé thành công!</h1>
          <div className="vr-receipt">
            <div className="vr-receipt-head">Thông tin giao dịch</div>
            <div className="vr-row"><span>Mã đặt vé:</span><strong className="vr-mono">{ticketCode}</strong></div>
            {vnp_TransactionNo && <div className="vr-row"><span>Mã GD VNPay:</span><strong>{vnp_TransactionNo}</strong></div>}
            {receiptBooking?.movieTitle && <div className="vr-row"><span>Phim:</span><strong>{receiptBooking.movieTitle}</strong></div>}
            {receiptBooking?.showtimeStart && <div className="vr-row"><span>Suất chiếu:</span><strong>{formatShowtime(receiptBooking.showtimeStart)}</strong></div>}
            {cinemaLine && <div className="vr-row"><span>Rạp:</span><strong>{cinemaLine}</strong></div>}
            {seatText && <div className="vr-row"><span>Ghế:</span><strong>{seatText}</strong></div>}
            <div className="vr-row"><span>Thời gian:</span><strong>{formatPayDate(vnp_PayDate)}</strong></div>
            <div className="vr-row vr-row-total">
              <span>Đã thanh toán:</span>
              <strong>{Number(paidAmount || 0).toLocaleString('vi-VN')} đ</strong>
            </div>
            <div className="vr-paid-note">
              {receiptBooking?.discountAmount > 0 ? '(Đã trừ giảm giá) ' : ''}qua <span className="vr-badge">VNPay</span>
              {vnp_BankCode && <span className="vr-badge is-muted">{vnp_BankCode}</span>}
            </div>
          </div>
          <p className="vr-hint">Vé và mã QR cũng được gửi tới email tài khoản của bạn.</p>
          <div className="vr-actions">
            <button type="button" className="vr-btn vr-btn-red" onClick={() => setShowTicket(true)}>
              <Ticket size={17} /> Xem vé điện tử
            </button>
            <button type="button" className="vr-btn" onClick={() => navigate('/')}>Về trang chủ</button>
          </div>
        </section>
      ) : (
        <section className="vr-card is-failed">
          <div className="vr-icon is-failed"><X size={46} strokeWidth={2.4} /></div>
          <h1 className="vr-title is-failed">Thanh toán thất bại!</h1>
          <p className="vr-desc">{errorMsg || 'Giao dịch không thành công hoặc đã bị hủy từ ứng dụng thanh toán.'}</p>
          {paidOk ? (
            <div className="vr-warn">
              <AlertTriangle size={18} />
              <span>VNPay báo đã trừ tiền nhưng vé chưa được cấp. Giữ mã đặt vé <strong>{ticketCode}</strong> và liên hệ hỗ trợ để đối soát, không đặt lại ngay.</span>
            </div>
          ) : (
            <div className="vr-warn">
              <AlertTriangle size={18} />
              <span>
                {seatText ? `Ghế của bạn (${seatText}) sẽ được nhả` : 'Ghế giữ cho đơn này sẽ được nhả'}, bạn có thể đặt lại bất kỳ lúc nào.
              </span>
            </div>
          )}
          <div className="vr-receipt is-compact">
            <div className="vr-row"><span>Mã lỗi VNPay:</span><strong className="vr-err">{vnp_ResponseCode || '—'}</strong></div>
            <div className="vr-row"><span>Mã đặt vé:</span><strong className="vr-mono">{ticketCode}</strong></div>
          </div>
          <div className="vr-actions">
            <button type="button" className="vr-btn vr-btn-red" onClick={() => navigate('/movies')}>
              {paidOk ? 'Xem phim khác' : 'Thử lại ngay'}
            </button>
            <button type="button" className="vr-btn" onClick={() => navigate('/')}>Về trang chủ</button>
          </div>
        </section>
      )}
      {showTicket && bookingDetails && (
        <TicketDetailModal booking={bookingDetails} onClose={() => setShowTicket(false)} />
      )}
    </div>
  );
}
