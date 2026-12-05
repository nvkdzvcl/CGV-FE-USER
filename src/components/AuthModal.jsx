/**
 * AuthModal.jsx
 * Modal đăng nhập / đăng ký với đầy đủ luồng thật:
 *  - Tab "Đăng nhập": email + password → POST /auth/login
 *  - Tab "Đăng ký": email + fullName + password → POST /register/init → nhập OTP → POST /register/verify
 *  - Nút Google: redirect sang Keycloak SSO
 *  - Tất cả lỗi được bắt và hiển thị qua toast
 */

import React, { useEffect, useState } from 'react';
import {
  X, Mail, Lock, User, Eye, EyeOff, ChevronLeft, Phone, Check,
  Ticket, CreditCard, Crown, QrCode, Clock, RotateCw, AlertTriangle, ArrowRight,
} from 'lucide-react';
import {
  login, registerInit, registerVerify, buildSocialLoginUrl,
  forgotPasswordInit, forgotPasswordVerify, forgotPasswordReset,
} from '../services/authService';
import { getMyProfile } from '../services/userService';
import { useAuth } from '../hooks/useAuth';
import OtpInput from './OtpInput';
import toast from '../services/toastService';
import '../styles/auth-modal-v2.css';

// ─────────── Hằng số ───────────
const TAB = { LOGIN: 'login', REGISTER: 'register', FORGOT: 'forgot' };
const REGISTER_STEP = { FORM: 'form', OTP: 'otp' };

// Những gì tài khoản thật sự dùng được trong hệ thống
const BENEFITS = [
  { icon: Ticket, text: 'Chọn ghế trực tiếp trên sơ đồ phòng chiếu' },
  { icon: CreditCard, text: 'Thanh toán an toàn qua VNPay' },
  { icon: QrCode, text: 'Vé điện tử có mã QR để soát vé tại rạp' },
  { icon: Crown, text: 'Lên hạng thành viên theo chi tiêu trong năm' },
];

// ─────────── Google SVG Icon ───────────
function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.5 6.8 29.5 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.4-.4-3.5z"/>
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 19 13 24 13c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.5 6.8 29.5 4 24 4 16.3 4 9.7 8.4 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-1.9 13.5-5.1l-6.2-5.2C29.4 35.5 26.8 36 24 36c-5.3 0-9.7-3.3-11.3-7.9l-6.5 5C9.6 39.6 16.3 44 24 44z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.9 2.4-2.5 4.4-4.6 5.8l6.2 5.2C36.9 39.2 44 33.8 44 24c0-1.2-.1-2.4-.4-3.5z"/>
    </svg>
  );
}

// ─────────── Khối giao diện dùng chung ───────────
function Field({ label, icon: Icon, aside, hint, children }) {
  return (
    <div className="au-field">
      <div className="au-label-row">
        <label className="au-label">{label}</label>
        {aside}
      </div>
      <div className="au-input-wrap">
        {Icon && <Icon size={17} className="au-input-icon" />}
        {children}
      </div>
      {hint && <p className="au-hint">{hint}</p>}
    </div>
  );
}

function PasswordInput({ value, onChange, disabled, autoComplete, autoFocus, placeholder = '••••••••' }) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <input
        type={visible ? 'text' : 'password'}
        className="au-input has-toggle"
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        disabled={disabled}
        required
        minLength={6}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
      />
      <button
        type="button"
        className="au-toggle"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
      >
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </>
  );
}

function SubmitButton({ loading, loadingText, disabled, children }) {
  return (
    <button type="submit" className="au-btn au-btn-primary" disabled={loading || disabled}>
      {loading ? (
        <><span className="au-spin" /> {loadingText}</>
      ) : (
        children
      )}
    </button>
  );
}

function Stepper({ steps, current }) {
  return (
    <ol className="au-stepper" aria-label="Các bước">
      {steps.map((label, i) => {
        const state = i < current ? 'done' : i === current ? 'active' : '';
        return (
          <li key={label} className={`au-step ${state}`} aria-current={i === current ? 'step' : undefined}>
            <span className="au-step-dot">{i < current ? <Check size={13} strokeWidth={3} /> : i + 1}</span>
            <span className="au-step-label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

// ─────────── Social Login Button ───────────
function SocialLoginButton({ onClick }) {
  return (
    <button type="button" className="au-btn au-google" onClick={onClick}>
      <GoogleIcon />
      <span>Tiếp tục với Google</span>
    </button>
  );
}

// ─────────── Constants từ env ───────────
// VITE_OTP_EXPIRY_SECONDS khớp với backend (Redis TTL = 5 phút)
const OTP_EXPIRY_SECONDS = Number(
  import.meta.env.VITE_OTP_EXPIRY_SECONDS || 300 // 5 phút
);
const RESEND_COOLDOWN_SECONDS = Number(
  import.meta.env.VITE_OTP_RESEND_COOLDOWN || 30
);

/** Chuyển giây → mm:ss */
function formatCountdown(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// ─────────── OTP Step ───────────
function OtpStep({ email, password, fullName, phone, onBack, onSuccess }) {
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  // Resend cooldown: 30s mỗi lần gửi lại
  const [resendCooldown, setResendCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  // Expiry countdown: 5 phút kể từ khi OTP được gửi (khớp Redis TTL phía BE)
  const [expiry, setExpiry] = useState(OTP_EXPIRY_SECONDS);
  const [expired, setExpired] = useState(false);

  // Đếm ngược resend cooldown
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  // Đếm ngược thời hạn OTP (5 phút)
  useEffect(() => {
    if (expired || expiry <= 0) {
      setExpired(true);
      return;
    }
    const t = setTimeout(() => setExpiry((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [expiry, expired]);

  async function handleVerify(e) {
    e.preventDefault();
    if (expired) {
      toast.warning('Mã OTP đã hết hạn. Vui lòng gửi lại mã mới.');
      return;
    }
    if (otp.replace(/\s/g, '').length < 6) {
      toast.warning('Vui lòng nhập đủ 6 chữ số OTP.');
      return;
    }
    setLoading(true);
    try {
      const user = await registerVerify({ email, password, fullName, phone, otp });
      toast.success('Đăng ký tài khoản thành công! Chào mừng bạn! 🎉');
      onSuccess(user);
    } catch (err) {
      toast.error(err.message || 'OTP không hợp lệ. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (resendCooldown > 0) return;
    try {
      await registerInit({ email, fullName, phone, password });
      toast.info('Đã gửi lại mã OTP về email của bạn.');
      // Reset cả hai countdown
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setExpiry(OTP_EXPIRY_SECONDS);
      setExpired(false);
      setOtp('');
    } catch (err) {
      toast.error(err.message || 'Không thể gửi lại OTP. Vui lòng thử lại sau.');
    }
  }

  const expiryTone = expired ? 'is-expired' : expiry <= 60 ? 'is-warn' : '';

  return (
    <div className="au-pane">
      <Stepper steps={['Thông tin', 'Xác thực email']} current={1} />

      <div className="au-otp-head">
        <span className="au-otp-icon"><Mail size={24} /></span>
        <p className="au-desc">
          Nhập mã 6 chữ số đã gửi tới<br /><strong>{email}</strong>
        </p>
        <span className={`au-expiry ${expiryTone}`}>
          <Clock size={14} />
          {expired ? 'Mã đã hết hạn' : <>Hiệu lực còn <strong>{formatCountdown(expiry)}</strong></>}
        </span>
      </div>

      <form className="au-form" onSubmit={handleVerify} noValidate>
        <div className="au-otp">
          <OtpInput value={otp} onChange={setOtp} disabled={loading || expired} />
        </div>

        {expired && (
          <p className="au-alert"><AlertTriangle size={15} /> Mã OTP đã hết hạn. Bấm "Gửi lại mã" để nhận mã mới.</p>
        )}

        <SubmitButton
          loading={loading}
          loadingText="Đang xác thực..."
          disabled={expired || otp.replace(/\s/g, '').length < 6}
        >
          Xác nhận &amp; tạo tài khoản
        </SubmitButton>
      </form>

      <div className="au-resend">
        {resendCooldown > 0 ? (
          <span>Gửi lại mã sau <strong>{resendCooldown}s</strong></span>
        ) : (
          <button type="button" className="au-link" onClick={handleResend}>
            <RotateCw size={14} /> Gửi lại mã
          </button>
        )}
      </div>

      <button type="button" className="au-back" onClick={onBack}>
        <ChevronLeft size={16} /> Sửa thông tin đăng ký
      </button>
    </div>
  );
}

// ─────────── Login Form ───────────
function LoginForm({ onClose, onForgotPassword, initialEmail = '' }) {
  const { loginWithTokens } = useAuth();
  const [username, setUsername] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!username.trim() || !password) return;

    setLoading(true);
    try {
      const tokens = await login({ username: username.trim(), password });
      // Lấy thông tin user trực tiếp từ Database PostgreSQL để đảm bảo fullName luôn chính xác từ DB
      let dbUser = null;
      try {
        dbUser = await getMyProfile(tokens.accessToken);
      } catch (profileErr) {
        console.warn('Lấy thông tin profile từ DB thất bại, fallback token claims:', profileErr);
      }
      loginWithTokens(tokens, dbUser);
      toast.success('Đăng nhập thành công! Chào mừng bạn! 👋');
      onClose();
    } catch (err) {
      toast.error(err.message || 'Đăng nhập thất bại. Kiểm tra lại email và mật khẩu.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="au-form" onSubmit={handleSubmit} noValidate>
      <Field label="Email tài khoản" icon={Mail}>
        <input
          type="email"
          className="au-input"
          placeholder="example@gmail.com"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          disabled={loading}
          required
          autoComplete="email"
        />
      </Field>

      <Field
        label="Mật khẩu"
        icon={Lock}
        aside={(
          <button type="button" className="au-link au-link-sm" onClick={() => onForgotPassword(username)}>
            Quên mật khẩu?
          </button>
        )}
      >
        <PasswordInput
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={loading}
          autoComplete="current-password"
        />
      </Field>

      <SubmitButton loading={loading} loadingText="Đang đăng nhập..." disabled={!username.trim() || !password}>
        Đăng nhập <ArrowRight size={17} />
      </SubmitButton>
    </form>
  );
}

// ─────────── Register Form ───────────
function RegisterForm({ onOtpStep }) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim() || !email.trim() || !password) {
      toast.warning('Vui lòng điền đầy đủ họ tên, số điện thoại, email và mật khẩu.');
      return;
    }
    if (!/^[0-9+]{9,13}$/.test(phone.trim())) {
      toast.warning('Số điện thoại không hợp lệ (9-12 chữ số).');
      return;
    }
    if (password.length < 6) {
      toast.warning('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }

    setLoading(true);
    try {
      const res = await registerInit({
        email: email.trim(),
        fullName: fullName.trim(),
        phone: phone.trim(),
        password,
      });
      toast.success(res.message || 'Mã OTP đã được gửi đến email của bạn!');
      onOtpStep({ email: email.trim(), fullName: fullName.trim(), phone: phone.trim(), password });
    } catch (err) {
      toast.error(err.message || 'Không thể gửi OTP. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="au-form" onSubmit={handleSubmit} noValidate>
      <Stepper steps={['Thông tin', 'Xác thực email']} current={0} />

      <div className="au-grid-2">
        <Field label="Họ và tên" icon={User}>
          <input
            type="text"
            className="au-input"
            placeholder="Nguyễn Văn A"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            disabled={loading}
            required
            autoComplete="name"
          />
        </Field>

        <Field label="Số điện thoại" icon={Phone}>
          <input
            type="tel"
            className="au-input"
            placeholder="0912345678"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            disabled={loading}
            required
            autoComplete="tel"
          />
        </Field>
      </div>

      <Field label="Email tài khoản" icon={Mail} hint="Mã OTP xác thực sẽ được gửi tới email này.">
        <input
          type="email"
          className="au-input"
          placeholder="example@gmail.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={loading}
          required
          autoComplete="email"
        />
      </Field>

      <Field label="Mật khẩu" icon={Lock} hint="Ít nhất 6 ký tự.">
        <PasswordInput
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={loading}
          autoComplete="new-password"
        />
      </Field>

      <SubmitButton loading={loading} loadingText="Đang gửi OTP...">
        Tiếp tục <ArrowRight size={17} />
      </SubmitButton>
    </form>
  );
}

// ─────────── Forgot Password Form ───────────
const FORGOT_STEPS = ['EMAIL', 'OTP', 'RESET'];

function ForgotPasswordForm({ initialEmail = '', onBackToLogin }) {
  const [step, setStep] = useState('EMAIL'); // 'EMAIL' | 'OTP' | 'RESET'
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [expiry, setExpiry] = useState(OTP_EXPIRY_SECONDS);

  useEffect(() => {
    if (step === 'OTP' && resendCooldown > 0) {
      const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [step, resendCooldown]);

  useEffect(() => {
    if (step === 'OTP' && expiry > 0) {
      const t = setTimeout(() => setExpiry((c) => c - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [step, expiry]);

  const expired = expiry <= 0;

  async function requestOtp() {
    const res = await forgotPasswordInit(email.trim());
    setOtp('');
    setResendCooldown(RESEND_COOLDOWN_SECONDS);
    setExpiry(OTP_EXPIRY_SECONDS);
    toast.info(res.message || 'Nếu email đã đăng ký, mã OTP sẽ được gửi tới hộp thư.');
  }

  const handleSendOtp = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.warning('Vui lòng nhập địa chỉ email.');
      return;
    }
    setLoading(true);
    try {
      await requestOtp();
      setStep('OTP');
    } catch (err) {
      toast.error(err.message || 'Không gửi được mã OTP. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || resending) return;
    setResending(true);
    try {
      await requestOtp();
    } catch (err) {
      toast.error(err.message || 'Không gửi lại được mã OTP. Vui lòng thử lại sau.');
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (expired) {
      toast.warning('Mã OTP đã hết hạn. Vui lòng gửi lại mã mới.');
      return;
    }
    if (!otp || otp.length < 6) {
      toast.warning('Vui lòng nhập đầy đủ 6 chữ số OTP.');
      return;
    }
    setLoading(true);
    try {
      const data = await forgotPasswordVerify({ email: email.trim(), otp });
      setResetToken(data?.resetToken || '');
      setStep('RESET');
      toast.success('Mã OTP hợp lệ! Vui lòng nhập mật khẩu mới.');
    } catch (err) {
      setOtp('');
      toast.error(err.message || 'Mã OTP không chính xác.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      toast.warning('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Mật khẩu xác nhận không trùng khớp!');
      return;
    }
    setLoading(true);
    try {
      const res = await forgotPasswordReset({ email: email.trim(), resetToken, newPassword });
      toast.success(res.message || 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới.');
      onBackToLogin(email.trim());
    } catch (err) {
      toast.error(err.message || 'Không đặt lại được mật khẩu. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const mismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  return (
    <div className="au-pane">
      <Stepper steps={['Email', 'Mã OTP', 'Mật khẩu mới']} current={FORGOT_STEPS.indexOf(step)} />

      {step === 'EMAIL' && (
        <form className="au-form" onSubmit={handleSendOtp} noValidate>
          <p className="au-desc">Nhập email tài khoản để nhận mã xác thực đặt lại mật khẩu.</p>
          <Field label="Email tài khoản" icon={Mail}>
            <input
              type="email"
              className="au-input"
              placeholder="example@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              required
              autoFocus
              autoComplete="email"
            />
          </Field>
          <SubmitButton loading={loading} loadingText="Đang gửi mã...">
            Gửi mã xác thực <ArrowRight size={17} />
          </SubmitButton>
        </form>
      )}

      {step === 'OTP' && (
        <form className="au-form" onSubmit={handleVerifyOtp} noValidate>
          <div className="au-otp-head">
            <p className="au-desc">
              Nếu <strong>{email}</strong> đã đăng ký tài khoản,<br />mã 6 chữ số đã được gửi tới hộp thư.
            </p>
            <span className={`au-expiry ${expired ? 'is-expired' : expiry <= 60 ? 'is-warn' : ''}`}>
              <Clock size={14} />
              {expired ? 'Mã đã hết hạn' : <>Hiệu lực còn <strong>{formatCountdown(expiry)}</strong></>}
            </span>
          </div>
          <div className="au-otp">
            <OtpInput value={otp} onChange={setOtp} disabled={loading || expired} />
          </div>
          <SubmitButton loading={loading} loadingText="Đang xác thực..." disabled={expired || otp.length < 6}>
            Xác nhận mã <ArrowRight size={17} />
          </SubmitButton>
          <div className="au-resend">
            {resendCooldown > 0 ? (
              <span>Gửi lại mã sau <strong>{resendCooldown}s</strong></span>
            ) : (
              <button type="button" className="au-link" onClick={handleResend} disabled={resending}>
                <RotateCw size={14} /> {resending ? 'Đang gửi...' : 'Gửi lại mã'}
              </button>
            )}
            <span className="au-dot" aria-hidden="true">•</span>
            <button type="button" className="au-link" onClick={() => setStep('EMAIL')}>
              Đổi email
            </button>
          </div>
        </form>
      )}

      {step === 'RESET' && (
        <form className="au-form" onSubmit={handleResetPassword} noValidate>
          <p className="au-desc">Đặt mật khẩu mới cho <strong>{email}</strong>.</p>
          <Field label="Mật khẩu mới" icon={Lock} hint="Ít nhất 6 ký tự.">
            <PasswordInput
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={loading}
              autoComplete="new-password"
              autoFocus
            />
          </Field>
          <Field
            label="Nhập lại mật khẩu mới"
            icon={Lock}
            hint={mismatch ? <span className="au-hint-error">Mật khẩu nhập lại chưa khớp.</span> : null}
          >
            <PasswordInput
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={loading}
              autoComplete="new-password"
            />
          </Field>
          <SubmitButton loading={loading} loadingText="Đang cập nhật...">
            Cập nhật mật khẩu
          </SubmitButton>
        </form>
      )}

      <button type="button" className="au-back" onClick={() => onBackToLogin(email)}>
        <ChevronLeft size={16} /> Quay lại đăng nhập
      </button>
    </div>
  );
}

// ─────────── Main AuthModal ───────────
export default function AuthModal({ initialTab = TAB.LOGIN, onClose }) {
  const { loginWithTokens } = useAuth();
  const [tab, setTab] = useState(initialTab);
  const [registerStep, setRegisterStep] = useState(REGISTER_STEP.FORM);
  const [pendingRegistration, setPendingRegistration] = useState(null);
  const [forgotEmail, setForgotEmail] = useState('');
  const [loginEmail, setLoginEmail] = useState('');

  // Esc để đóng
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function handleSwitchTab(newTab) {
    setTab(newTab);
    setRegisterStep(REGISTER_STEP.FORM);
    setPendingRegistration(null);
  }

  function handleOtpStep(data) {
    setPendingRegistration(data);
    setRegisterStep(REGISTER_STEP.OTP);
  }

  function handleOtpBack() {
    setRegisterStep(REGISTER_STEP.FORM);
    setPendingRegistration(null);
  }

  function handleForgotPassword(email) {
    setForgotEmail(email || '');
    setTab(TAB.FORGOT);
  }

  function handleBackToLogin(email) {
    setLoginEmail(email || '');
    setTab(TAB.LOGIN);
  }

  /**
   * Sau khi verify OTP thành công: nhận UserResponse từ server → tự động đăng nhập.
   * Lưu ý: /register/verify trả về UserResponse, không có token.
   * Nên ta cần login lại với email/password vừa đăng ký.
   */
  async function handleRegisterSuccess(userResponse) {
    try {
      const tokens = await login({
        username: pendingRegistration.email,
        password: pendingRegistration.password,
      });
      loginWithTokens(tokens, userResponse);
      onClose();
    } catch {
      // Đăng ký thành công nhưng auto-login thất bại → cho user tự login
      toast.info('Tài khoản đã tạo thành công! Vui lòng đăng nhập để tiếp tục.');
      handleSwitchTab(TAB.LOGIN);
    }
  }

  function handleSocialLogin() {
    const url = buildSocialLoginUrl();
    window.location.href = url;
  }

  const isOtp = tab !== TAB.FORGOT && registerStep === REGISTER_STEP.OTP && pendingRegistration;
  const showTabs = registerStep === REGISTER_STEP.FORM && tab !== TAB.FORGOT;

  const heading = tab === TAB.FORGOT
    ? { title: 'Khôi phục mật khẩu', sub: 'Lấy lại quyền truy cập tài khoản qua email.' }
    : isOtp
      ? { title: 'Xác thực email', sub: 'Bước cuối để hoàn tất tạo tài khoản.' }
      : tab === TAB.REGISTER
        ? { title: 'Tạo tài khoản', sub: 'Đăng ký để đặt vé và theo dõi hạng thành viên.' }
        : { title: 'Chào mừng trở lại', sub: 'Đăng nhập để đặt vé và xem lịch sử giao dịch.' };

  return (
    <div className="au-backdrop" onClick={onClose}>
      <div
        className="au-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="au-title"
        onClick={(e) => e.stopPropagation()}
      >
        <aside className="au-side" aria-hidden="true">
          <span className="au-logo">CGV</span>
          <div className="au-side-body">
            <h2 className="au-side-title">Đặt vé xem phim chỉ trong vài bước</h2>
            <ul className="au-benefits">
              {BENEFITS.map(({ icon: Icon, text }) => (
                <li key={text}><span><Icon size={16} /></span>{text}</li>
              ))}
            </ul>
          </div>
          <p className="au-side-foot">Một tài khoản cho mọi rạp trong hệ thống.</p>
        </aside>

        <div className="au-main">
          <button type="button" onClick={onClose} className="au-close" aria-label="Đóng">
            <X size={20} />
          </button>

          <header className="au-head">
            <span className="au-logo au-logo-sm">CGV</span>
            <h3 id="au-title" className="au-title">{heading.title}</h3>
            <p className="au-sub">{heading.sub}</p>
          </header>

          {showTabs && (
            <div className="au-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === TAB.LOGIN}
                className={`au-tab ${tab === TAB.LOGIN ? 'active' : ''}`}
                onClick={() => handleSwitchTab(TAB.LOGIN)}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === TAB.REGISTER}
                className={`au-tab ${tab === TAB.REGISTER ? 'active' : ''}`}
                onClick={() => handleSwitchTab(TAB.REGISTER)}
              >
                Đăng ký
              </button>
            </div>
          )}

          {tab === TAB.FORGOT ? (
            <ForgotPasswordForm initialEmail={forgotEmail} onBackToLogin={handleBackToLogin} />
          ) : isOtp ? (
            <OtpStep
              email={pendingRegistration.email}
              password={pendingRegistration.password}
              fullName={pendingRegistration.fullName}
              phone={pendingRegistration.phone}
              onBack={handleOtpBack}
              onSuccess={handleRegisterSuccess}
            />
          ) : (
            <div className="au-pane" key={tab}>
              {tab === TAB.LOGIN && (
                <LoginForm onClose={onClose} onForgotPassword={handleForgotPassword} initialEmail={loginEmail} />
              )}
              {tab === TAB.REGISTER && <RegisterForm onOtpStep={handleOtpStep} />}

              <div className="au-divider"><span>hoặc</span></div>
              <SocialLoginButton onClick={handleSocialLogin} />

              <p className="au-switch">
                {tab === TAB.LOGIN ? (
                  <>Chưa có tài khoản?{' '}
                    <button type="button" className="au-link" onClick={() => handleSwitchTab(TAB.REGISTER)}>Đăng ký ngay</button>
                  </>
                ) : (
                  <>Đã có tài khoản?{' '}
                    <button type="button" className="au-link" onClick={() => handleSwitchTab(TAB.LOGIN)}>Đăng nhập</button>
                  </>
                )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
