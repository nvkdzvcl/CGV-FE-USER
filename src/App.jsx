import React, { useState, useEffect, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import SeatPickerModal from './components/SeatPickerModal';
import MovieScheduleModal from './components/MovieScheduleModal';
import AuthModal from './components/AuthModal';
import ToastContainer from './components/ToastContainer';
import ConfirmDialogHost from './components/ConfirmDialogHost';
import { confirmDialog } from './services/confirmService';
import ErrorBoundary from './components/ErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import { ApiService } from './services/api';
import toast from './services/toastService';

import HomePage from './pages/HomePage';
import MoviesPage from './pages/MoviesPage';
import CinemasPage from './pages/CinemasPage';
import PromotionsPage from './pages/PromotionsPage';
import OAuthCallbackPage from './pages/OAuthCallbackPage';
import ProfilePage from './pages/ProfilePage';
import MovieDetailPage from './pages/MovieDetailPage';
import NotFoundPage from './pages/NotFoundPage';
import VnpayReturnPage from './pages/VnpayReturnPage';
import PolicyPage from './pages/PolicyPage';

// ─────────────────────────────────────────────
// Inner App (cần phải nằm bên trong AuthProvider)
// ─────────────────────────────────────────────
function AppContent() {
  const { currentUser, logoutUser } = useAuth();
  const [authModal, setAuthModal] = useState({ isOpen: false, tab: 'login' });
  const [scheduleMovie, setScheduleMovie] = useState(null);
  const [bookingContext, setBookingContext] = useState(null);
  const seatReleaseRef = useRef(null);

  // Real-time synchronization notifications
  useEffect(() => {
    const handleMovieUpdated = (e) => {
      const payload = e.detail;
      const statusText = payload?.showingStatus === 'NOW_SHOWING' ? 'Đang chiếu' : (payload?.showingStatus === 'COMING_SOON' ? 'Sắp chiếu' : 'Đã kết thúc / Ngừng chiếu');
      toast.info(`🎬 Trạng thái phim ${payload?.title ? `"${payload.title}"` : ''} vừa cập nhật sang [${statusText}].`);
    };

    const handleCinemaUpdated = (e) => {
      const payload = e.detail;
      const statusText = payload?.status === 'ACTIVE' ? 'Hoạt động' : (payload?.status === 'MAINTENANCE' ? 'Đang bảo trì kỹ thuật' : 'Tạm ngưng');
      toast.info(`🏢 Cụm rạp ${payload?.name ? `"${payload.name}"` : ''} vừa cập nhật trạng thái [${statusText}].`);
    };

    // Làm mới token thất bại: báo cho khách biết thay vì lặng lẽ đăng xuất
    const handleSessionExpired = (e) => {
      if (e.detail?.hadSession === false) return; // khách chưa đăng nhập gọi API cần quyền
      toast.warning('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 6000);
    };

    window.addEventListener('cgv_realtime_movie_updated', handleMovieUpdated);
    window.addEventListener('cgv_realtime_cinema_updated', handleCinemaUpdated);
    window.addEventListener('cgv_session_expired', handleSessionExpired);
    return () => {
      window.removeEventListener('cgv_realtime_movie_updated', handleMovieUpdated);
      window.removeEventListener('cgv_realtime_cinema_updated', handleCinemaUpdated);
      window.removeEventListener('cgv_session_expired', handleSessionExpired);
    };
  }, []);

  const handleOpenAuth = (tab = 'login') => {
    setAuthModal({ isOpen: true, tab });
  };

  const handleCloseAuth = () => {
    setAuthModal({ isOpen: false, tab: 'login' });
  };

  const handleLogout = async () => {
    if (await confirmDialog({
      title: 'Đăng xuất',
      message: 'Bạn có chắc chắn muốn đăng xuất tài khoản? Ghế đang giữ (nếu có) sẽ được nhả.',
      confirmText: 'Đăng xuất',
      cancelText: 'Ở lại',
    })) {
      try {
        await seatReleaseRef.current?.();
      } catch (err) {
        console.warn('Không thể nhả khóa ghế trước khi đăng xuất; khóa sẽ hết TTL:', err);
      }
      await logoutUser();
    }
  };

  const handleOpenBooking = (context) => {
    if (!currentUser) {
      handleOpenAuth('login');
      return;
    }
    // Nếu đã có suất chiếu thật từ QuickBooking hoặc MovieScheduleModal, mở thẳng màn hình chọn ghế
    if (context?.showtimeId || context?.showtime?.id) {
      setBookingContext(context);
      return;
    }
    // Nếu chưa chọn suất, mở Lịch chiếu chuẩn CGV (chọn ngày, rạp gần tôi, suất chiếu)
    if (context?.movie) {
      setScheduleMovie(context.movie);
      return;
    }
    setBookingContext(context);
  };

  const handleSelectShowtime = (ctx) => {
    setScheduleMovie(null);
    if (!currentUser) {
      handleOpenAuth('login');
      return;
    }
    setBookingContext(ctx);
  };

  const handleCloseBooking = () => {
    setBookingContext(null);
  };

  return (
    <div className="app-container">
      <Navbar
        currentUser={currentUser}
        onOpenAuth={handleOpenAuth}
        onLogout={handleLogout}
      />

      <main className="main-content">
        <Routes>
          <Route path="/" element={<HomePage onOpenBooking={handleOpenBooking} />} />
          <Route path="/movies" element={<MoviesPage onOpenBooking={handleOpenBooking} />} />
          <Route path="/movies/:id" element={<MovieDetailPage onOpenBooking={handleOpenBooking} />} />
          <Route path="/cinemas" element={<CinemasPage onOpenBooking={handleOpenBooking} />} />
          <Route path="/promotions" element={<PromotionsPage />} />
          <Route path="/chinh-sach" element={<PolicyPage />} />
          {/* OAuth callback route - xử lý redirect từ Keycloak */}
          <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
          {/* VNPAY payment return route */}
          <Route path="/payment/vnpay-return" element={<VnpayReturnPage />} />
          {/* User profile route */}
          <Route path="/profile" element={<ProfilePage onOpenAuth={handleOpenAuth} />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>

      <Footer />

      {/* 1. Modal Lịch chiếu chuẩn CGV (Chọn ngày, chọn khu vực, rạp gần tôi) */}
      {scheduleMovie && (
        <MovieScheduleModal
          movie={scheduleMovie}
          onClose={() => setScheduleMovie(null)}
          onSelectShowtime={handleSelectShowtime}
        />
      )}

      {/* 2. Modal Chọn ghế Realtime & Thanh toán */}
      {bookingContext && (
        <ErrorBoundary onReset={handleCloseBooking}>
          <SeatPickerModal
            bookingContext={bookingContext}
            seatReleaseRef={seatReleaseRef}
            onClose={handleCloseBooking}
            onOpenAuth={handleOpenAuth}
            onBookingSuccess={(res) => console.log('Booking successful:', res)}
          />
        </ErrorBoundary>
      )}

      {/* Login / Register Modal */}
      {authModal.isOpen && (
        <AuthModal
          initialTab={authModal.tab}
          onClose={handleCloseAuth}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// Root App với Providers
// ─────────────────────────────────────────────
export default function App() {
  return (
    <Router>
      <ErrorBoundary>
        {/* AuthProvider quản lý global auth state */}
        <AuthProvider>
          <AppContent />
          {/* ToastContainer phải trong Router để có thể navigate */}
          <ToastContainer />
          <ConfirmDialogHost />
        </AuthProvider>
      </ErrorBoundary>
    </Router>
  );
}
