/**
 * ProfilePage.jsx
 * Trang xem và quản lý hồ sơ người dùng CGV Cinema:
 *  - Thông tin cá nhân & Cho phép sửa (Họ tên, SĐT, Ngày sinh, Giới tính, Địa chỉ)
 *  - Hạng thành viên theo chi tiêu năm, tiến trình lên hạng, bảng hạng lấy từ API
 *  - Vé của tôi: xem vé, thanh toán tiếp đơn chờ, huỷ đơn, gửi yêu cầu huỷ vé
 *  - Đổi mật khẩu bảo mật (Mật khẩu cũ, Mật khẩu mới, Xác nhận mật khẩu)
 *  - Thông tin đăng nhập Google
 */

import React, { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  User,
  Crown,
  Lock,
  Share2,
  Mail,
  Phone,
  Calendar,
  MapPin,
  CheckCircle2,
  Eye,
  EyeOff,
  ShieldCheck,
  RotateCcw,
  Ticket,
  CreditCard,
  ScanLine,
  X,
  Clock,
  XCircle,
  Film,
  Map as MapIcon,
  House,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { loadVnAddress, composeAddress, parseAddress, shortProvinceName } from '../utils/vnAddress';
import { ApiService } from '../services/api';
import {
  updateProfile, changePassword, getMembershipTiers,
  getPasswordStatus, requestSetPasswordOtp, setInitialPassword
} from '../services/userService';
import toast from '../services/toastService';
import { confirmDialog } from '../services/confirmService';
import TicketDetailModal from '../components/TicketDetailModal';
import '../styles/profile.css';
import '../styles/profile-v2.css';

// SVG Icons cho Social Login
function GoogleIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 48 48" fill="none">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.5 6.8 29.5 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.4-.4-3.5z"/>
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 19 13 24 13c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.5 6.8 29.5 4 24 4 16.3 4 9.7 8.4 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-1.9 13.5-5.1l-6.2-5.2C29.4 35.5 26.8 36 24 36c-5.3 0-9.7-3.3-11.3-7.9l-6.5 5C9.6 39.6 16.3 44 24 44z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.9 2.4-2.5 4.4-4.6 5.8l6.2 5.2C36.9 39.2 44 33.8 44 24c0-1.2-.1-2.4-.4-3.5z"/>
    </svg>
  );
}

const TABS = {
  INFO: 'info',
  MEMBERSHIP: 'membership',
  BOOKINGS: 'bookings',
  SECURITY: 'security',
  SOCIAL: 'social',
};

// Giá trị mặc định khi backend chưa trả về trường tương ứng
const EMPTY_PROFILE = {
  fullName: '',
  email: '',
  phone: '',
  birthDate: '',
  gender: '',
  address: '',
  tier: 'MEMBER',
  total_spend_ytd: 0,
};

// Lấy profile từ currentUser (đồng bộ từ GET /users/me trong AuthContext)
function getInitialProfile(currentUser) {
  return {
    ...EMPTY_PROFILE,
    ...(currentUser || {}),
    fullName: currentUser?.fullName || '',
    email: currentUser?.email || '',
    phone: currentUser?.phone || '',
    birthDate: currentUser?.birthDate || '',
    gender: currentUser?.gender || EMPTY_PROFILE.gender,
    address: currentUser?.address || '',
    tier: (currentUser?.membershipTier?.code || currentUser?.tier || EMPTY_PROFILE.tier).toUpperCase(),
    total_spend_ytd: Number(currentUser?.total_spend_ytd ?? 0),
  };
}

const GENDERS = [
  { value: 'MALE', label: 'Nam' },
  { value: 'FEMALE', label: 'Nữ' },
  { value: 'OTHER', label: 'Khác' },
];

const PAID_STATUSES = ['CONFIRMED', 'SUCCESS', 'USED'];

const BOOKING_STATUS = {
  CONFIRMED: { label: 'Đã thanh toán', tone: 'ok', icon: CheckCircle2 },
  SUCCESS: { label: 'Đã thanh toán', tone: 'ok', icon: CheckCircle2 },
  USED: { label: 'Đã sử dụng', tone: 'muted', icon: CheckCircle2 },
  PAYMENT_PENDING: { label: 'Chờ thanh toán', tone: 'warn', icon: Clock },
  CANCELLED: { label: 'Đã huỷ', tone: 'bad', icon: XCircle },
  EXPIRED: { label: 'Hết hạn', tone: 'bad', icon: XCircle },
  REFUNDED: { label: 'Đã hoàn tiền', tone: 'muted', icon: RotateCcw },
};

const formatVnd = (value) => `${Number(value || 0).toLocaleString('vi-VN')} đ`;

const shortCode = (id) => `CGV-${String(id || '').replace(/-/g, '').slice(0, 10).toUpperCase()}`;

const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

// "19:30 · T7, 12/12/2026" theo giờ Việt Nam
function formatShowtime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const vn = new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  const time = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
  const date = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
  return `${time} · ${WEEKDAY[vn.getDay()]}, ${date}`;
}

const formatClock = (iso) => new Date(iso).toLocaleTimeString('vi-VN', {
  hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh',
});

export default function ProfilePage({ onOpenAuth }) {
  const { currentUser, tokens, updateUser, isAuthenticated } = useAuth();
  const [tiers, setTiers] = useState([]);

  useEffect(() => {
    if (!tokens?.accessToken) return;
    getMembershipTiers(tokens.accessToken)
      .then(setTiers)
      .catch(err => console.warn('Không tải được danh sách hạng thành viên:', err.message));
  }, [tokens?.accessToken]);
  const [searchParams, setSearchParams] = useSearchParams();

  // Tab hiện tại
  const urlTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(urlTab || TABS.INFO);

  useEffect(() => {
    if (urlTab && urlTab !== activeTab) {
      setActiveTab(urlTab);
    }
  }, [urlTab, activeTab]);

  // Profile Data State
  const [profile, setProfile] = useState(() => getInitialProfile(currentUser));

  // State Form Thông tin cá nhân
  const [infoForm, setInfoForm] = useState({
    fullName: profile.fullName,
    email: profile.email,
    phone: profile.phone,
    birthDate: profile.birthDate,
    gender: profile.gender,
    address: profile.address,
  });
  const [infoLoading, setInfoLoading] = useState(false);

  // Địa chỉ 2 cấp: Tỉnh/Thành phố → Phường/Xã, cộng số nhà, tên đường
  const [provinces, setProvinces] = useState(null);
  const [addrError, setAddrError] = useState('');
  const [addr, setAddr] = useState({ street: '', ward: '', province: '', legacy: false });

  // State Form Đổi mật khẩu
  const [pwdForm, setPwdForm] = useState({
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwdLoading, setPwdLoading] = useState(false);

  // Tài khoản Google chưa có mật khẩu → "Tạo mật khẩu" bằng OTP gửi email thay cho "Đổi mật khẩu"
  const [pwdStatus, setPwdStatus] = useState({ loading: false, hasPassword: null });
  const [createPwdForm, setCreatePwdForm] = useState({ otp: '', newPassword: '', confirmPassword: '' });
  const [otpSent, setOtpSent] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpSending, setOtpSending] = useState(false);
  const [createPwdLoading, setCreatePwdLoading] = useState(false);

  // State Lịch sử vé đã đặt
  const [bookings, setBookings] = useState([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [selectedTicketModal, setSelectedTicketModal] = useState(null);
  const [bookingFilterStatus, setBookingFilterStatus] = useState('CONFIRMED');
  const [paymentAttempts, setPaymentAttempts] = useState({});
  // Hộp thoại gửi yêu cầu hủy vé (thay cho window.prompt)
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundSubmitting, setRefundSubmitting] = useState(false);

  const checkPaymentAttempt = async (bookingId) => {
    try {
      const payment = await ApiService.getPaymentStatus(bookingId);
      setPaymentAttempts(previous => ({ ...previous, [bookingId]: payment.status }));
      return payment.status;
    } catch (error) {
      if (error.status !== 404) {
        setPaymentAttempts(previous => ({ ...previous, [bookingId]: 'UNKNOWN' }));
        throw error;
      }
      setPaymentAttempts(previous => ({ ...previous, [bookingId]: 'NONE' }));
      return 'NONE';
    }
  };

  const fetchBookings = async () => {
    setBookingsLoading(true);
    try {
      const res = await ApiService.getMyBookings(0, 30);
      const list = Array.isArray(res) ? res : (res?.data || []);

      // Tự động làm giàu thông tin suất chiếu từ catalog nếu các trường đang rỗng
      const enrichedList = await Promise.all(
        list.map(async (b) => {
          let enriched = { ...b };
          if (b.showtimeId && (!b.movieTitle || !b.showtimeStart || !b.cinemaName)) {
            try {
              const sRes = await ApiService.getShowtimeById(b.showtimeId);
              const s = sRes?.data || sRes;
              if (s) {
                enriched.movieTitle = enriched.movieTitle || s.movieTitle || s.movie?.title;
                enriched.cinemaName = enriched.cinemaName || s.roomResponse?.cinemaResponse?.name;
                enriched.cinemaAddress = enriched.cinemaAddress || s.roomResponse?.cinemaResponse?.address;
                enriched.roomName = enriched.roomName || s.roomResponse?.name;
                enriched.showtimeStart = enriched.showtimeStart || s.startTime;
              }
            } catch (err) {
              console.warn('Lỗi làm giàu showtime cho booking:', b.bookingId, err);
            }
          }
          return enriched;
        })
      );

      setBookings(enrichedList);
      await Promise.all(enrichedList.filter(booking => booking.status === 'PAYMENT_PENDING')
        .map(booking => checkPaymentAttempt(booking.bookingId).catch(() => null)));
    } catch (err) {
      console.warn('Could not load user bookings:', err.message);
    } finally {
      setBookingsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === TABS.BOOKINGS) {
      fetchBookings();
    }
  }, [activeTab]);

  const handlePayPendingBooking = async (booking) => {
    try {
      const attempt = await checkPaymentAttempt(booking.bookingId);
      if (attempt === 'SUCCESS') {
        toast.info('Đơn đã được thanh toán. Vé sẽ hiện trong danh sách sau ít phút.');
        fetchBookings();
        return;
      }
      // PENDING = khách bỏ dở trang VNPay: backend trả lại đúng link cũ (cùng vnp_TxnRef), không tạo giao dịch thứ hai
      if (attempt !== 'NONE' && attempt !== 'PENDING') {
        toast.warning('Đơn đã có giao dịch VNPay cần kiểm tra. Vui lòng liên hệ hỗ trợ trước khi thanh toán lại.');
        return;
      }
      if (!booking.paymentDeadline || Date.parse(booking.paymentDeadline) <= Date.now()) {
        toast.warning('Đơn đã hết hạn thanh toán. Vui lòng kiểm tra trạng thái đơn.');
        return;
      }
      const paymentUrl = await ApiService.createVnpayPaymentUrl(booking.bookingId, booking.finalAmount);
      if (paymentUrl && paymentUrl.startsWith('http')) {
        window.location.href = paymentUrl;
      } else {
        toast.warning('Không thể tạo liên kết thanh toán lúc này.');
      }
    } catch (err) {
      toast.error(err.message || 'Không xác minh được giao dịch. Vui lòng thử kiểm tra lại.');
    }
  };

  const handleCancelPendingBooking = async (bookingId) => {
    if (!(await confirmDialog({
      title: 'Hủy đơn đặt vé',
      message: 'Bạn có chắc chắn muốn hủy đơn đặt vé này? Ghế sẽ được trả lại cho rạp.',
      confirmText: 'Hủy đơn',
      cancelText: 'Giữ đơn',
    }))) return;
    try {
      if (await checkPaymentAttempt(bookingId) !== 'NONE') {
        toast.warning('Đơn có giao dịch VNPay; cần kiểm tra kết quả trước khi hủy.');
        return;
      }
      await ApiService.cancelBooking(bookingId);
      toast.success('Đã hủy đơn đặt vé thành công!');
      fetchBookings();
    } catch (err) {
      toast.error(err.message || 'Không thể hủy đơn đặt vé.');
    }
  };

  // Gửi yêu cầu hủy vé đã thanh toán (rạp sẽ duyệt và hoàn tiền qua VNPay, hoặc từ chối)
  const handleRequestRefund = (booking) => {
    setRefundTarget(booking);
    setRefundReason('');
  };

  const closeRefundDialog = () => {
    if (!refundSubmitting) setRefundTarget(null);
  };

  const submitRefundRequest = async (e) => {
    e.preventDefault();
    if (!refundTarget) return;
    if (!refundReason.trim()) {
      toast.warning('Vui lòng nhập lý do hủy vé.');
      return;
    }
    setRefundSubmitting(true);
    try {
      await ApiService.requestRefund(refundTarget.bookingId, refundReason.trim());
      toast.success('Đã gửi yêu cầu hủy vé. Rạp sẽ xử lý trong thời gian sớm nhất.');
      setRefundTarget(null);
      fetchBookings();
    } catch (err) {
      toast.error(err.message || 'Không gửi được yêu cầu hủy vé.');
    } finally {
      setRefundSubmitting(false);
    }
  };

  // Khi currentUser thay đổi từ auth context (đăng nhập/đăng xuất)
  useEffect(() => {
    const updated = getInitialProfile(currentUser);
    setProfile(updated);
    setInfoForm({
      fullName: updated.fullName,
      email: updated.email,
      phone: updated.phone,
      birthDate: updated.birthDate,
      gender: updated.gender,
      address: updated.address,
    });
  }, [currentUser]);

  // Tải danh sách tỉnh/phường khi mở tab thông tin
  useEffect(() => {
    if (activeTab !== TABS.INFO || provinces) return;
    let alive = true;
    loadVnAddress()
      .then(list => { if (alive) { setProvinces(list); setAddrError(''); } })
      .catch(() => { if (alive) setAddrError('Không tải được danh sách tỉnh/thành. Hãy tải lại trang.'); });
    return () => { alive = false; };
  }, [activeTab, provinces]);

  // Tách địa chỉ đã lưu thành các ô chọn
  useEffect(() => {
    if (provinces) setAddr(parseAddress(profile.address, provinces));
  }, [provinces, profile.address]);

  const selectedProvince = provinces?.find(p => p.name === addr.province);

  // Đổi tab
  const handleTabChange = (tabKey) => {
    setActiveTab(tabKey);
    setSearchParams({ tab: tabKey });
  };

  // ── Xử lý Lưu thông tin cá nhân ──
  const handleSaveInfo = async (e) => {
    e.preventDefault();
    if (!infoForm.fullName.trim()) {
      toast.warning('Vui lòng không để trống họ và tên.');
      return;
    }
    if (!tokens?.accessToken) {
      toast.error('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
      return;
    }

    // Chưa tải được danh sách thì giữ nguyên địa chỉ cũ
    let address = infoForm.address?.trim() ?? null;
    if (provinces) {
      if (addr.province && !addr.ward) {
        toast.warning('Vui lòng chọn Phường / Xã.');
        return;
      }
      if (addr.street.trim() && !addr.province && !addr.legacy) {
        toast.warning('Vui lòng chọn Tỉnh / Thành phố.');
        return;
      }
      // Địa chỉ cũ chưa chọn lại tỉnh/phường thì lưu nguyên như trước
      address = addr.legacy && !addr.province ? addr.street.trim() : composeAddress(addr);
      if (address.length > 255) {
        toast.warning('Địa chỉ quá dài (tối đa 255 ký tự).');
        return;
      }
    }

    setInfoLoading(true);
    try {
      const saved = await updateProfile(tokens.accessToken, {
        fullName: infoForm.fullName.trim(),
        phone: infoForm.phone?.trim() || null,
        birthDate: infoForm.birthDate || null,
        gender: infoForm.gender || null,
        address,
      });
      updateUser(saved);
      toast.success('Cập nhật hồ sơ cá nhân thành công! 🎉');
    } catch (err) {
      toast.error(err.message || 'Không thể cập nhật hồ sơ.');
    } finally {
      setInfoLoading(false);
    }
  };

  // ── Xử lý Đổi mật khẩu ──
  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!pwdForm.oldPassword) {
      toast.warning('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (!pwdForm.newPassword || pwdForm.newPassword.length < 6) {
      toast.warning('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      toast.error('Mật khẩu xác nhận không trùng khớp!');
      return;
    }
    if (pwdForm.oldPassword === pwdForm.newPassword) {
      toast.warning('Mật khẩu mới không được trùng với mật khẩu cũ.');
      return;
    }

    if (!tokens?.accessToken) {
      toast.error('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
      return;
    }

    setPwdLoading(true);
    try {
      await changePassword(tokens.accessToken, {
        currentPassword: pwdForm.oldPassword,
        newPassword: pwdForm.newPassword,
      });
      setPwdForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Đổi mật khẩu thành công! Mật khẩu mới đã có hiệu lực. 🔒');
    } catch (err) {
      toast.error(err.message || 'Không thể đổi mật khẩu.');
    } finally {
      setPwdLoading(false);
    }
  };

  // Hỏi backend tài khoản đã có mật khẩu chưa (một lần, khi mở tab bảo mật)
  useEffect(() => {
    if (activeTab !== TABS.SECURITY || !tokens?.accessToken || pwdStatus.hasPassword !== null || pwdStatus.loading) return;
    setPwdStatus({ loading: true, hasPassword: null });
    getPasswordStatus(tokens.accessToken)
      .then(status => setPwdStatus({ loading: false, hasPassword: status?.hasPassword !== false }))
      // Không hỏi được thì giữ form đổi mật khẩu như cũ
      .catch(() => setPwdStatus({ loading: false, hasPassword: true }));
  }, [activeTab, tokens?.accessToken, pwdStatus.hasPassword, pwdStatus.loading]);

  useEffect(() => {
    if (otpCooldown <= 0) return undefined;
    const timer = setTimeout(() => setOtpCooldown(s => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [otpCooldown]);

  const handleSendSetPasswordOtp = async () => {
    if (!tokens?.accessToken) {
      toast.error('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
      return;
    }
    setOtpSending(true);
    try {
      await requestSetPasswordOtp(tokens.accessToken);
      setOtpSent(true);
      setOtpCooldown(30);
      toast.success(`Đã gửi mã xác nhận tới ${profile.email}.`);
    } catch (err) {
      toast.error(err.message || 'Không gửi được mã xác nhận.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleSetPassword = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(createPwdForm.otp)) {
      toast.warning('Mã xác nhận gồm 6 chữ số.');
      return;
    }
    if (createPwdForm.newPassword.length < 6) {
      toast.warning('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (createPwdForm.newPassword !== createPwdForm.confirmPassword) {
      toast.error('Mật khẩu xác nhận không trùng khớp!');
      return;
    }
    setCreatePwdLoading(true);
    try {
      await setInitialPassword(tokens.accessToken, { otp: createPwdForm.otp, newPassword: createPwdForm.newPassword });
      setCreatePwdForm({ otp: '', newPassword: '', confirmPassword: '' });
      setOtpSent(false);
      setPwdStatus({ loading: false, hasPassword: true });
      toast.success('Đã tạo mật khẩu! Từ giờ bạn có thể đăng nhập bằng email và mật khẩu này. 🔒');
    } catch (err) {
      toast.error(err.message || 'Không thể tạo mật khẩu.');
    } finally {
      setCreatePwdLoading(false);
    }
  };

  // Menu cuộn ngang trên mobile: đưa tab đang chọn vào giữa
  const navRef = useRef(null);
  useEffect(() => {
    const nav = navRef.current;
    const btn = nav?.querySelector('.pf-nav-btn.active');
    if (nav && btn && nav.scrollWidth > nav.clientWidth) {
      nav.scrollLeft = btn.offsetLeft - (nav.clientWidth - btn.offsetWidth) / 2;
    }
  }, [activeTab]);

  // Avatar chữ cái
  const avatarLetter = (infoForm.fullName || profile.fullName || 'C')
    .trim()
    .charAt(0)
    .toUpperCase();

  // Tier info tính toán từ dữ liệu thật (GET /membership-tiers)
  const currentTier = (profile.tier || 'MEMBER').toUpperCase();
  const spendYTD = Number(profile.total_spend_ytd || 0);
  const currentTierInfo = tiers.find(t => t.code === currentTier);
  const nextTier = tiers.find(t => Number(t.minSpend || 0) > spendYTD && t.code !== currentTier);
  const nextTierTarget = Number(nextTier?.minSpend || 0);
  const progressPercent = nextTier
    ? Math.min(Math.round((spendYTD / nextTierTarget) * 100), 100)
    : 100;

  // Chưa đăng nhập hoặc phiên đã hết hạn (AuthContext xóa currentUser/tokens): không dựng hồ sơ rỗng
  if (!isAuthenticated) {
    return (
      <div className="pf-page">
        <div className="pf-login">
          <Lock size={34} />
          <h2>Vui lòng đăng nhập</h2>
          <p>
            Bạn chưa đăng nhập hoặc phiên đăng nhập đã hết hạn. Đăng nhập lại để xem hồ sơ,
            vé đã mua và hạng thành viên.
          </p>
          <button type="button" className="pf-btn pf-btn-red" onClick={() => onOpenAuth?.('login')}>
            Đăng nhập
          </button>
        </div>
      </div>
    );
  }

  const NAV = [
    { key: TABS.INFO, icon: User, label: 'Thông tin tài khoản' },
    { key: TABS.MEMBERSHIP, icon: Crown, label: 'Hạng thành viên' },
    { key: TABS.BOOKINGS, icon: Ticket, label: 'Vé của tôi' },
    { key: TABS.SECURITY, icon: Lock, label: pwdStatus.hasPassword === false ? 'Tạo mật khẩu' : 'Đổi mật khẩu' },
    { key: TABS.SOCIAL, icon: Share2, label: 'Đăng nhập Google' },
  ];

  const paidBookings = bookings.filter(b => PAID_STATUSES.includes(b.status));
  const pendingBookings = bookings.filter(b => b.status === 'PAYMENT_PENDING');
  const displayedBookings = bookingFilterStatus === 'CONFIRMED'
    ? paidBookings
    : bookingFilterStatus === 'PENDING'
      ? pendingBookings
      : bookings;
  const tierName = currentTierInfo?.name || currentTier;
  const tierTone = `pf-tier-${currentTier.toLowerCase()}`;

  return (
    <div className="pf-page">
      {/* ── Thẻ đầu trang ── */}
      <section className={`pf-head ${tierTone}`}>
        <div className="pf-head-user">
          <div className="pf-avatar" aria-hidden="true">{avatarLetter}</div>
          <div className="pf-head-info">
            <h1 className="pf-name">{infoForm.fullName || profile.fullName || 'Thành viên CGV'}</h1>
            <p className="pf-email">{profile.email}</p>
            <span className="pf-tier-badge"><Crown size={13} /> {tierName}</span>
          </div>
        </div>

        <div className="pf-head-stats">
          <div className="pf-stat">
            <span className="pf-stat-label">Hạng thành viên</span>
            <strong className="pf-stat-value pf-stat-tier">{tierName}</strong>
          </div>
          <div className="pf-stat">
            <span className="pf-stat-label">Chi tiêu năm nay</span>
            <strong className="pf-stat-value">{formatVnd(spendYTD)}</strong>
          </div>
          <div className="pf-stat">
            <span className="pf-stat-label">Hạng tiếp theo</span>
            <strong className="pf-stat-value">
              {nextTier ? nextTier.name : 'Đã cao nhất'}
            </strong>
            {nextTier && (
              <span className="pf-stat-sub">còn {formatVnd(Math.max(nextTierTarget - spendYTD, 0))}</span>
            )}
          </div>
        </div>
      </section>

      <div className="pf-layout">
        {/* ── Menu ── */}
        <nav className="pf-nav" aria-label="Mục hồ sơ" ref={navRef}>
          {NAV.map(({ key, icon: Icon, label }) => (
            <button
              key={key}
              type="button"
              className={`pf-nav-btn ${activeTab === key ? 'active' : ''}`}
              aria-current={activeTab === key ? 'page' : undefined}
              onClick={() => handleTabChange(key)}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <main className="pf-card">
          {/* ──────── THÔNG TIN CÁ NHÂN ──────── */}
          {activeTab === TABS.INFO && (
            <>
              <header className="pf-card-head">
                <div>
                  <h2>Thông tin tài khoản</h2>
                  <p>Cập nhật họ tên, số điện thoại và thông tin liên hệ.</p>
                </div>
              </header>

              <form onSubmit={handleSaveInfo} className="pf-form">
                <div className="pf-grid">
                  <label className="pf-field">
                    <span className="pf-label">Họ và tên</span>
                    <span className="pf-input-wrap">
                      <User size={16} />
                      <input
                        type="text"
                        className="pf-input"
                        value={infoForm.fullName}
                        onChange={(e) => setInfoForm({ ...infoForm, fullName: e.target.value })}
                        placeholder="Nhập họ và tên"
                        required
                      />
                    </span>
                  </label>

                  <label className="pf-field">
                    <span className="pf-label">Email <em className="pf-hint">Không thể thay đổi</em></span>
                    <span className="pf-input-wrap is-readonly">
                      <Mail size={16} />
                      <input type="email" className="pf-input" value={infoForm.email} readOnly />
                    </span>
                  </label>

                  <label className="pf-field">
                    <span className="pf-label">Số điện thoại</span>
                    <span className="pf-input-wrap">
                      <Phone size={16} />
                      <input
                        type="tel"
                        className="pf-input"
                        value={infoForm.phone}
                        onChange={(e) => setInfoForm({ ...infoForm, phone: e.target.value })}
                        placeholder="0912 345 678"
                      />
                    </span>
                  </label>

                  <label className="pf-field">
                    <span className="pf-label">Ngày sinh</span>
                    <span className="pf-input-wrap">
                      <Calendar size={16} />
                      <input
                        type="date"
                        className="pf-input"
                        value={infoForm.birthDate}
                        onChange={(e) => setInfoForm({ ...infoForm, birthDate: e.target.value })}
                      />
                    </span>
                  </label>

                  <div className="pf-field">
                    <span className="pf-label">Giới tính</span>
                    <div className="pf-segment" role="radiogroup" aria-label="Giới tính">
                      {GENDERS.map(g => (
                        <button
                          key={g.value}
                          type="button"
                          role="radio"
                          aria-checked={infoForm.gender === g.value}
                          className={infoForm.gender === g.value ? 'active' : ''}
                          onClick={() => setInfoForm({ ...infoForm, gender: g.value })}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pf-field">
                    <span className="pf-label" id="pf-address-label">Địa chỉ</span>
                    <div className="pf-address" role="group" aria-labelledby="pf-address-label">
                      <div className="pf-address-row">
                        <span className="pf-input-wrap pf-select-wrap">
                          <MapIcon size={16} />
                          <select
                            className={`pf-input pf-select${addr.province ? '' : ' is-empty'}`}
                            aria-label="Tỉnh / Thành phố"
                            value={addr.province}
                            disabled={!provinces}
                            onChange={(e) => setAddr({
                              ...addr,
                              province: e.target.value,
                              ward: '',
                              // Địa chỉ cũ: chọn tỉnh mới thì bỏ phần quận/huyện/tỉnh cũ khỏi ô số nhà
                              street: addr.legacy ? (addr.legacyStreet ?? addr.street) : addr.street,
                              legacy: false,
                            })}
                          >
                            <option value="">{provinces ? 'Tỉnh / Thành phố' : 'Đang tải...'}</option>
                            {provinces?.map(p => <option key={p.name} value={p.name}>{shortProvinceName(p.name)}</option>)}
                          </select>
                          <ChevronDown size={16} className="pf-select-caret" />
                        </span>

                        <span className="pf-input-wrap pf-select-wrap">
                          <MapPin size={16} />
                          <select
                            className={`pf-input pf-select${addr.ward ? '' : ' is-empty'}`}
                            aria-label="Phường / Xã"
                            value={addr.ward}
                            disabled={!selectedProvince}
                            onChange={(e) => setAddr({ ...addr, ward: e.target.value })}
                          >
                            <option value="">{selectedProvince ? 'Phường / Xã' : 'Chọn tỉnh trước'}</option>
                            {selectedProvince?.wards.map(w => <option key={w} value={w}>{w}</option>)}
                          </select>
                          <ChevronDown size={16} className="pf-select-caret" />
                        </span>
                      </div>

                      <span className="pf-input-wrap">
                        <House size={16} />
                        <input
                          type="text"
                          className="pf-input"
                          aria-label="Số nhà, tên đường"
                          value={addr.street}
                          maxLength={150}
                          onChange={(e) => setAddr({ ...addr, street: e.target.value })}
                          placeholder="Số nhà, tên đường"
                          disabled={!provinces && !addrError}
                        />
                      </span>

                      {addrError && <p className="pf-field-error" role="alert">{addrError}</p>}
                      {addr.legacy && !addr.province && (
                        <p className="pf-address-note">
                          Địa chỉ cũ chưa theo đơn vị hành chính mới (bỏ cấp quận/huyện từ 1/7/2025).
                          Hãy chọn lại Tỉnh / Thành phố và Phường / Xã.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pf-actions">
                  <button type="submit" className="pf-btn pf-btn-red" disabled={infoLoading}>
                    {infoLoading ? 'Đang lưu...' : 'Lưu thay đổi'}
                  </button>
                </div>
              </form>
            </>
          )}

          {/* ──────── HẠNG THÀNH VIÊN ──────── */}
          {activeTab === TABS.MEMBERSHIP && (
            <>
              <header className="pf-card-head">
                <div>
                  <h2>Hạng thành viên</h2>
                  <p>Hạng được xét theo tổng chi tiêu trong năm.</p>
                </div>
              </header>

              <div className={`pf-tier-card ${tierTone}`}>
                <div className="pf-tier-top">
                  <div>
                    <span className="pf-tier-caption">Hạng hiện tại</span>
                    <strong className="pf-tier-name"><Crown size={22} /> {tierName}</strong>
                  </div>
                  <div className="pf-tier-spend">
                    <span className="pf-tier-caption">Chi tiêu năm nay</span>
                    <strong>{formatVnd(spendYTD)}</strong>
                  </div>
                </div>

                <div className="pf-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent}>
                  <div className="pf-progress-fill" style={{ width: `${progressPercent}%` }} />
                </div>
                <div className="pf-progress-info">
                  {nextTier ? (
                    <>
                      <span>Chi tiêu thêm <strong>{formatVnd(Math.max(nextTierTarget - spendYTD, 0))}</strong> để lên hạng <strong>{nextTier.name}</strong></span>
                      <span>{formatVnd(spendYTD)} / {formatVnd(nextTierTarget)}</span>
                    </>
                  ) : (
                    <span>Bạn đang ở hạng cao nhất.</span>
                  )}
                </div>
              </div>

              <h3 className="pf-subtitle">Các hạng thành viên</h3>
              {tiers.length === 0 ? (
                <p className="pf-muted">Đang tải danh sách hạng thành viên...</p>
              ) : (
                <div className="pf-table-wrap">
                  <table className="pf-table">
                    <thead>
                      <tr>
                        <th>Hạng thẻ</th>
                        <th>Chi tiêu tối thiểu / năm</th>
                        <th>Quyền lợi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tiers.map(t => (
                        <tr key={t.code} className={t.code === currentTier ? 'is-current' : ''}>
                          <td>
                            <span className={`pf-tier-dot pf-tier-${String(t.code).toLowerCase()}`} />
                            <strong>{t.name}</strong>
                            {t.code === currentTier && <span className="pf-current-tag">Hạng của bạn</span>}
                          </td>
                          <td>{formatVnd(t.minSpend)}</td>
                          <td>{t.description || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* ──────── VÉ CỦA TÔI ──────── */}
          {activeTab === TABS.BOOKINGS && (
            <>
              <header className="pf-card-head">
                <div>
                  <h2>Vé của tôi</h2>
                  <p>Xem vé đã mua, tiếp tục thanh toán hoặc gửi yêu cầu huỷ vé.</p>
                </div>
                <button type="button" className="pf-btn pf-btn-ghost" onClick={fetchBookings} disabled={bookingsLoading}>
                  <RotateCcw size={15} className={bookingsLoading ? 'spin-animate' : ''} /> Làm mới
                </button>
              </header>

              <div className="pf-filter" role="tablist" aria-label="Lọc vé">
                {[
                  { id: 'CONFIRMED', label: 'Đã thanh toán', count: paidBookings.length },
                  { id: 'PENDING', label: 'Chờ thanh toán', count: pendingBookings.length },
                  { id: 'ALL', label: 'Tất cả', count: bookings.length },
                ].map(f => (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={bookingFilterStatus === f.id}
                    className={bookingFilterStatus === f.id ? 'active' : ''}
                    onClick={() => setBookingFilterStatus(f.id)}
                  >
                    {f.label} <span className="pf-count">{f.count}</span>
                  </button>
                ))}
              </div>

              {bookingsLoading && bookings.length === 0 ? (
                <div className="pf-empty"><RotateCcw size={28} className="spin-animate" /><span>Đang tải danh sách vé...</span></div>
              ) : displayedBookings.length === 0 ? (
                <div className="pf-empty">
                  <Ticket size={40} />
                  <strong>
                    {bookingFilterStatus === 'CONFIRMED' ? 'Bạn chưa có vé đã thanh toán'
                      : bookingFilterStatus === 'PENDING' ? 'Không có đơn chờ thanh toán'
                        : 'Chưa có lịch sử đặt vé'}
                  </strong>
                  <span>Chọn phim và suất chiếu để đặt vé ngay.</span>
                  <Link to="/movies" className="pf-btn pf-btn-red">Khám phá phim</Link>
                </div>
              ) : (
                <div className="pf-bookings">
                  {displayedBookings.map(b => {
                    const isPending = b.status === 'PAYMENT_PENDING';
                    const isConfirmed = b.status === 'CONFIRMED' || b.status === 'SUCCESS';
                    const attempt = paymentAttempts[b.bookingId];
                    const st = BOOKING_STATUS[b.status] || { label: b.status, tone: 'muted', icon: Clock };
                    const StatusIcon = st.icon;
                    const beforeDeadline = Boolean(b.paymentDeadline) && Date.parse(b.paymentDeadline) > Date.now();
                    // PENDING trước hạn = khách bỏ dở trang VNPay: cho mở lại đúng giao dịch đó
                    const canPay = isPending && beforeDeadline && (attempt === 'NONE' || attempt === 'PENDING');
                    const canRefund = isConfirmed && b.refundRequestStatus !== 'PENDING'
                      && (!b.showtimeStart || Date.parse(b.showtimeStart) > Date.now());
                    const seats = b.seatLabels?.length ? b.seatLabels : [];
                    const amount = Number(b.finalAmount ?? b.totalBaseAmount ?? 0);

                    return (
                      <article key={b.bookingId} className={`pf-bk pf-bk-${st.tone}`}>
                        <div className="pf-bk-poster">
                          {b.posterUrl ? <img src={b.posterUrl} alt="" loading="lazy" /> : <Film size={24} />}
                        </div>

                        <div className="pf-bk-main">
                          <div className="pf-bk-top">
                            <h3 className="pf-bk-title">{b.movieTitle || 'Vé xem phim'}</h3>
                            <span className={`pf-status pf-status-${st.tone}`}><StatusIcon size={13} /> {st.label}</span>
                          </div>

                          <div className="pf-bk-meta">
                            {b.showtimeStart && <span><Clock size={14} /> {formatShowtime(b.showtimeStart)}</span>}
                            {(b.cinemaName || b.roomName) && (
                              <span><MapPin size={14} /> {[b.cinemaName, b.roomName].filter(Boolean).join(' · ')}</span>
                            )}
                          </div>

                          <div className="pf-bk-seats">
                            {seats.length > 0
                              ? seats.map(s => <span key={s} className="pf-seat">{s}</span>)
                              : <span className="pf-muted">{b.seatIds?.length || 0} ghế</span>}
                            <span className="pf-bk-code" title={b.bookingId}>Mã đơn: {shortCode(b.bookingId)}</span>
                          </div>

                          {(b.refundRequestStatus || isPending || b.status === 'CANCELLED' || b.status === 'REFUNDED') && (
                            <div className="pf-bk-notes">
                              {isConfirmed && b.refundRequestStatus === 'PENDING' && (
                                <span role="status" className="pf-note-warn">Đã gửi yêu cầu huỷ vé · đang chờ rạp xử lý</span>
                              )}
                              {isConfirmed && b.refundRequestStatus === 'REJECTED' && (
                                <span role="status" className="pf-note-bad">
                                  Yêu cầu huỷ bị từ chối{b.refundRequestNote ? `: ${b.refundRequestNote}` : ''}
                                </span>
                              )}
                              {b.status === 'REFUNDED' && (
                                <span className="pf-muted">Đã hoàn tiền{b.refundRequestStatus === 'APPROVED' ? ' theo yêu cầu huỷ vé của bạn' : ''}</span>
                              )}
                              {b.status === 'CANCELLED' && <span className="pf-muted">Đơn đã huỷ · ghế đã được trả lại</span>}
                              {canPay && attempt === 'NONE' && (
                                <span className="pf-note-warn">Thanh toán trước {formatClock(b.paymentDeadline)} để giữ ghế</span>
                              )}
                              {canPay && attempt === 'PENDING' && (
                                <span className="pf-note-warn">Bạn chưa hoàn tất thanh toán VNPay · tiếp tục trước {formatClock(b.paymentDeadline)} để giữ ghế</span>
                              )}
                              {isPending && !canPay && attempt && attempt !== 'NONE' && (
                                <span role="status" className="pf-note-warn">
                                  {attempt === 'PENDING' ? 'Đang chờ xác minh giao dịch VNPay' : 'Cần kiểm tra kết quả giao dịch trước khi thao tác tiếp'}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="pf-bk-side">
                          <div className="pf-bk-amount">
                            <span>{isConfirmed || b.status === 'USED' ? 'Đã thanh toán' : 'Tổng tiền'}</span>
                            <strong>{formatVnd(amount)}</strong>
                            {Number(b.discountAmount) > 0 && <em>Đã giảm {formatVnd(b.discountAmount)}</em>}
                          </div>
                          <div className="pf-bk-actions">
                            {(isConfirmed || b.status === 'USED') && (
                              <button type="button" className="pf-btn pf-btn-red pf-btn-sm" onClick={() => setSelectedTicketModal(b)}>
                                <ScanLine size={15} /> Xem vé
                              </button>
                            )}
                            {canRefund && (
                              <button type="button" className="pf-btn pf-btn-danger pf-btn-sm" onClick={() => handleRequestRefund(b)}>
                                {b.refundRequestStatus === 'REJECTED' ? 'Gửi lại yêu cầu huỷ' : 'Yêu cầu huỷ vé'}
                              </button>
                            )}
                            {canPay && (
                              <button type="button" className="pf-btn pf-btn-red pf-btn-sm" onClick={() => handlePayPendingBooking(b)}>
                                <CreditCard size={15} /> {attempt === 'PENDING' ? 'Tiếp tục thanh toán' : 'Thanh toán ngay'}
                              </button>
                            )}
                            {isPending && attempt === 'NONE' && (
                              <button type="button" className="pf-btn pf-btn-danger pf-btn-sm" onClick={() => handleCancelPendingBooking(b.bookingId)}>
                                Huỷ đơn
                              </button>
                            )}
                            {isPending && !canPay && attempt && attempt !== 'NONE' && (
                              <button type="button" className="pf-btn pf-btn-ghost pf-btn-sm" onClick={fetchBookings}>
                                Kiểm tra lại
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* ──────── ĐỔI MẬT KHẨU ──────── */}
          {activeTab === TABS.SECURITY && pwdStatus.hasPassword === null && (
            <p className="pf-hint" role="status">Đang kiểm tra thông tin đăng nhập...</p>
          )}

          {/* ──────── TẠO MẬT KHẨU (tài khoản Google chưa có mật khẩu) ──────── */}
          {activeTab === TABS.SECURITY && pwdStatus.hasPassword === false && (
            <>
              <header className="pf-card-head">
                <div>
                  <h2>Tạo mật khẩu</h2>
                  <p>Tài khoản của bạn đăng nhập bằng Google nên chưa có mật khẩu.</p>
                </div>
              </header>

              <div className="pf-tip">
                <ShieldCheck size={20} />
                <span>
                  Tạo mật khẩu để đăng nhập được bằng email <b>{profile.email}</b> và mật khẩu, bên cạnh nút Google.
                  Mã xác nhận sẽ được gửi tới email này (hiệu lực 5 phút).
                </span>
              </div>

              <form onSubmit={handleSetPassword} className="pf-form pf-form-narrow">
                <div className="pf-field">
                  <span className="pf-label">Mã xác nhận qua email</span>
                  <div className="pf-otp-row">
                    <span className="pf-input-wrap">
                      <Mail size={16} />
                      <input
                        className="pf-input"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder={otpSent ? 'Nhập 6 chữ số' : 'Bấm "Gửi mã" để nhận mã'}
                        value={createPwdForm.otp}
                        onChange={(e) => setCreatePwdForm({ ...createPwdForm, otp: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                        disabled={!otpSent}
                        aria-label="Mã xác nhận gồm 6 chữ số"
                      />
                    </span>
                    <button
                      type="button"
                      className="pf-btn pf-btn-ghost"
                      onClick={handleSendSetPasswordOtp}
                      disabled={otpSending || otpCooldown > 0}
                    >
                      {otpSending ? 'Đang gửi...' : otpCooldown > 0 ? `Gửi lại (${otpCooldown}s)` : otpSent ? 'Gửi lại mã' : 'Gửi mã'}
                    </button>
                  </div>
                </div>

                {[
                  { key: 'newPassword', label: 'Mật khẩu mới', show: showNew, toggle: setShowNew, placeholder: 'Tối thiểu 6 ký tự' },
                  { key: 'confirmPassword', label: 'Xác nhận mật khẩu mới', show: showConfirm, toggle: setShowConfirm, placeholder: 'Nhập lại mật khẩu mới' },
                ].map(f => (
                  <label key={f.key} className="pf-field">
                    <span className="pf-label">{f.label}</span>
                    <span className="pf-input-wrap">
                      <Lock size={16} />
                      <input
                        type={f.show ? 'text' : 'password'}
                        className="pf-input"
                        placeholder={f.placeholder}
                        value={createPwdForm[f.key]}
                        onChange={(e) => setCreatePwdForm({ ...createPwdForm, [f.key]: e.target.value })}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        disabled={!otpSent}
                      />
                      <button
                        type="button"
                        className="pf-eye"
                        onClick={() => f.toggle(v => !v)}
                        aria-label={f.show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      >
                        {f.show ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </span>
                  </label>
                ))}

                {createPwdForm.confirmPassword && createPwdForm.newPassword !== createPwdForm.confirmPassword && (
                  <p className="pf-field-error">Mật khẩu xác nhận chưa khớp.</p>
                )}

                <div className="pf-actions">
                  <button type="submit" className="pf-btn pf-btn-red" disabled={!otpSent || createPwdLoading}>
                    {createPwdLoading ? 'Đang tạo...' : 'Tạo mật khẩu'}
                  </button>
                </div>
              </form>
            </>
          )}

          {activeTab === TABS.SECURITY && pwdStatus.hasPassword === true && (
            <>
              <header className="pf-card-head">
                <div>
                  <h2>Đổi mật khẩu</h2>
                  <p>Nhập mật khẩu hiện tại trước khi đặt mật khẩu mới.</p>
                </div>
              </header>

              <div className="pf-tip">
                <ShieldCheck size={20} />
                <span>Mật khẩu nên có ít nhất 6 ký tự, kết hợp chữ cái, chữ số và ký tự đặc biệt.</span>
              </div>

              <form onSubmit={handleChangePassword} className="pf-form pf-form-narrow">
                {[
                  { key: 'oldPassword', label: 'Mật khẩu hiện tại', show: showOld, toggle: setShowOld, placeholder: 'Nhập mật khẩu đang dùng' },
                  { key: 'newPassword', label: 'Mật khẩu mới', show: showNew, toggle: setShowNew, placeholder: 'Tối thiểu 6 ký tự', min: 6 },
                  { key: 'confirmPassword', label: 'Xác nhận mật khẩu mới', show: showConfirm, toggle: setShowConfirm, placeholder: 'Nhập lại mật khẩu mới', min: 6 },
                ].map(f => (
                  <label key={f.key} className="pf-field">
                    <span className="pf-label">{f.label}</span>
                    <span className="pf-input-wrap">
                      <Lock size={16} />
                      <input
                        type={f.show ? 'text' : 'password'}
                        className="pf-input"
                        placeholder={f.placeholder}
                        value={pwdForm[f.key]}
                        onChange={(e) => setPwdForm({ ...pwdForm, [f.key]: e.target.value })}
                        required
                        minLength={f.min}
                        autoComplete={f.key === 'oldPassword' ? 'current-password' : 'new-password'}
                      />
                      <button
                        type="button"
                        className="pf-eye"
                        onClick={() => f.toggle(v => !v)}
                        aria-label={f.show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      >
                        {f.show ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </span>
                  </label>
                ))}

                {pwdForm.confirmPassword && pwdForm.newPassword !== pwdForm.confirmPassword && (
                  <p className="pf-field-error">Mật khẩu xác nhận chưa khớp.</p>
                )}

                <div className="pf-actions">
                  <button type="submit" className="pf-btn pf-btn-red" disabled={pwdLoading}>
                    {pwdLoading ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                  </button>
                </div>
              </form>
            </>
          )}

          {/* ──────── GOOGLE ──────── */}
          {activeTab === TABS.SOCIAL && (
            <>
              <header className="pf-card-head">
                <div>
                  <h2>Đăng nhập Google</h2>
                  <p>Dùng nút "Tiếp tục với Google" ở màn đăng nhập. Trang này không liên kết hoặc huỷ liên kết tài khoản.</p>
                </div>
              </header>

              <div className="pf-social">
                <div className="pf-social-icon"><GoogleIcon /></div>
                <div>
                  <strong>Google</strong>
                  <p>Trạng thái liên kết được quản lý trong Keycloak, không thay đổi tại đây.</p>
                </div>
              </div>
            </>
          )}
        </main>
      </div>

      {/* Hộp thoại gửi yêu cầu huỷ vé */}
      {refundTarget && (
        <div className="pf-dialog-backdrop" onClick={closeRefundDialog}>
          <div
            className="pf-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="refund-dialog-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" onClick={closeRefundDialog} className="pf-dialog-close" aria-label="Đóng">
              <X size={18} />
            </button>
            <h3 id="refund-dialog-title">
              {refundTarget.refundRequestStatus === 'REJECTED' ? 'Gửi lại yêu cầu huỷ vé' : 'Yêu cầu huỷ vé'}
            </h3>
            <p className="pf-dialog-text">
              {refundTarget.movieTitle ? <strong>{refundTarget.movieTitle}</strong> : 'Vé'}
              {refundTarget.seatLabels?.length ? ` · Ghế ${refundTarget.seatLabels.join(', ')}` : ''}
              <br />
              Rạp sẽ xem xét và hoàn tiền qua VNPay nếu yêu cầu được duyệt.
            </p>
            {refundTarget.refundRequestStatus === 'REJECTED' && refundTarget.refundRequestNote && (
              <p role="note" className="pf-note-bad">Lần trước bị từ chối: {refundTarget.refundRequestNote}</p>
            )}
            <form onSubmit={submitRefundRequest}>
              <label className="pf-label" htmlFor="refund-reason">Lý do huỷ vé</label>
              <textarea
                id="refund-reason"
                className="pf-textarea"
                rows={4}
                maxLength={500}
                placeholder="Ví dụ: Tôi có việc đột xuất, không thể đến xem phim"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                disabled={refundSubmitting}
                autoFocus
              />
              <div className="pf-dialog-actions">
                <button type="button" className="pf-btn pf-btn-ghost" onClick={closeRefundDialog} disabled={refundSubmitting}>
                  Đóng
                </button>
                <button type="submit" className="pf-btn pf-btn-red" disabled={refundSubmitting || !refundReason.trim()}>
                  {refundSubmitting ? 'Đang gửi...' : 'Gửi yêu cầu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedTicketModal && (
        <TicketDetailModal
          booking={selectedTicketModal}
          onClose={() => setSelectedTicketModal(null)}
        />
      )}
    </div>
  );
}
