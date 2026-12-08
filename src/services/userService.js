/**
 * userService.js
 * Tất cả API calls liên quan đến thông tin người dùng (profile, membership, v.v.)
 */

const API_BASE = import.meta.env.VITE_API_GATEWAY_URL || 'http://localhost:8000';
const USER_BASE = `${API_BASE}/api/v1/users`;

// ───────────────────────────────────────────────
// Helpers
// ───────────────────────────────────────────────

async function userRequest(url, options = {}, accessToken = null) {
  const headers = {
    'Content-Type': 'application/json',
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(url, { ...options, headers });
  const json = await response.json().catch(() => null);

  if (!response.ok) {
    const serverMessage =
      json?.message || json?.error || `Lỗi máy chủ (${response.status})`;
    throw new Error(serverMessage);
  }

  return json;
}

// ───────────────────────────────────────────────
// User APIs
// ───────────────────────────────────────────────

/**
 * Lấy thông tin profile người dùng hiện tại.
 * @param {string} accessToken
 * @returns {Promise<{ id, email, fullName, role, membershipTier, total_spend_ytd }>}
 */
export async function getMyProfile(accessToken) {
  const res = await userRequest(`${USER_BASE}/me`, {}, accessToken);
  return res.data;
}

/**
 * Cập nhật thông tin profile người dùng (fullName, v.v.)
 * @param {string} accessToken
 * @param {{ fullName?: string }} payload
 * @returns {Promise<any>}
 */
export async function updateProfile(accessToken, payload) {
  const res = await userRequest(
    `${USER_BASE}/me`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    accessToken
  );
  return res.data;
}

/**
 * Danh sách hạng thành viên (code, name, minSpend, description) từ identity-service.
 * @param {string} accessToken
 */
export async function getMembershipTiers(accessToken) {
  const res = await userRequest(`${API_BASE}/api/v1/membership-tiers`, {}, accessToken);
  const list = Array.isArray(res?.data) ? res.data : [];
  return [...list].sort((a, b) => Number(a.minSpend || 0) - Number(b.minSpend || 0));
}

/**
 * Đổi mật khẩu tài khoản hiện tại (xác minh mật khẩu cũ qua Keycloak ở backend).
 * @param {string} accessToken
 * @param {{ currentPassword: string, newPassword: string }} payload
 */
export async function changePassword(accessToken, payload) {
  const res = await userRequest(
    `${USER_BASE}/me/password`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    accessToken
  );
  return res;
}

/**
 * Tài khoản đã có mật khẩu chưa (tài khoản tạo bằng Google thì chưa) và các nhà cung cấp đăng nhập đã liên kết.
 * @param {string} accessToken
 * @returns {Promise<{ hasPassword: boolean, linkedProviders: string[] }>}
 */
export async function getPasswordStatus(accessToken) {
  const res = await userRequest(`${USER_BASE}/me/password-status`, {}, accessToken);
  return res.data;
}

/**
 * Gửi mã OTP về email của tài khoản đang đăng nhập để tạo mật khẩu (chỉ khi chưa có mật khẩu).
 * @param {string} accessToken
 */
export async function requestSetPasswordOtp(accessToken) {
  return userRequest(`${USER_BASE}/me/password/otp`, { method: 'POST' }, accessToken);
}

/**
 * Tạo mật khẩu lần đầu bằng mã OTP; phiên đăng nhập hiện tại vẫn giữ nguyên.
 * @param {string} accessToken
 * @param {{ otp: string, newPassword: string }} payload
 */
export async function setInitialPassword(accessToken, payload) {
  return userRequest(
    `${USER_BASE}/me/password`,
    { method: 'POST', body: JSON.stringify(payload) },
    accessToken
  );
}

// ───────────────────────────────────────────────
// Local Storage Helpers (persist user session)
// ───────────────────────────────────────────────

const STORAGE_KEY_TOKENS = 'cgv_auth_tokens';
const STORAGE_KEY_USER = 'cgv_user';

/**
 * Lưu tokens vào localStorage.
 * @param {{ accessToken: string, refreshToken?: string, expiresIn?: number }} tokens
 */
export function saveTokens(tokens) {
  localStorage.setItem(STORAGE_KEY_TOKENS, JSON.stringify(tokens));
}

/**
 * Lấy tokens từ localStorage.
 * @returns {{ accessToken: string, refreshToken?: string, expiresIn?: number } | null}
 */
export function getTokens() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TOKENS);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Lưu user info vào localStorage.
 * @param {object} user
 */
export function saveUser(user) {
  localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
}

/**
 * Lấy user info từ localStorage.
 * @returns {object | null}
 */
export function getSavedUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_USER);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Xóa toàn bộ session khỏi localStorage.
 */
export function clearSession() {
  localStorage.removeItem(STORAGE_KEY_TOKENS);
  localStorage.removeItem(STORAGE_KEY_USER);
  // backward-compat với key cũ
  localStorage.removeItem('cinego_user');
}
