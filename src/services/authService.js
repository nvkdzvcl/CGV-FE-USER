/**
 * authService.js
 * Tất cả API calls liên quan đến xác thực: login, register, OTP, social sync, refresh, logout.
 */

const API_BASE = import.meta.env.VITE_API_GATEWAY_URL || 'http://localhost:8000';
const AUTH_BASE = `${API_BASE}/api/v1/auth`;

// ───────────────────────────────────────────────
// Helpers
// ───────────────────────────────────────────────

/**
 * Thực hiện một API request và ném lỗi có cấu trúc từ server.
 * @param {string} url
 * @param {RequestInit} options
 * @returns {Promise<any>} data từ response body
 */
async function authRequest(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const json = await response.json().catch(() => null);

  if (!response.ok) {
    // Lấy message từ server nếu có, ngược lại fallback
    let serverMessage =
      json?.message ||
      json?.error ||
      `Lỗi máy chủ (${response.status})`;
    // Kong trả thông báo tiếng Anh khi vượt giới hạn tần suất
    if (response.status === 429 && /rate limit/i.test(serverMessage)) {
      serverMessage = 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.';
    }
    throw new Error(serverMessage);
  }

  return json;
}

// ───────────────────────────────────────────────
// Auth APIs
// ───────────────────────────────────────────────

/**
 * Đăng nhập bằng email + password.
 * @param {{ username: string, password: string }} credentials
 * @returns {Promise<{ accessToken, refreshToken, expiresIn, authenticated }>}
 */
export async function login(credentials) {
  const res = await authRequest(`${AUTH_BASE}/login`, {
    method: 'POST',
    body: JSON.stringify(credentials),
  });
  return res.data; // { accessToken, refreshToken, expiresIn, authenticated }
}

/**
 * Bước 1 đăng ký: gửi OTP về email.
 * @param {{ email: string, fullName: string, phone: string, password: string }} payload
 * @returns {Promise<{ message: string }>}
 */
export async function registerInit(payload) {
  const res = await authRequest(`${AUTH_BASE}/register/init`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return { message: res.message };
}

/**
 * Bước 2 đăng ký: xác thực OTP và tạo tài khoản.
 * @param {{ email: string, fullName: string, phone: string, password: string, otp: string }} payload
 * @returns {Promise<{ id, email, fullName, phone, role, membershipTier }>}
 */
export async function registerVerify(payload) {
  const res = await authRequest(`${AUTH_BASE}/register/verify`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data; // UserResponse
}

// ───────────────────────────────────────────────
// Quên mật khẩu: email → OTP → token dùng một lần → mật khẩu mới
// ───────────────────────────────────────────────

/**
 * Bước 1: xin mã OTP. Server luôn trả cùng một thông báo dù email có tài khoản hay không.
 * @param {string} email
 * @returns {Promise<{ message: string }>}
 */
export async function forgotPasswordInit(email) {
  const res = await authRequest(`${AUTH_BASE}/forgot-password/init`, {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
  return { message: res.message };
}

/**
 * Bước 2: đổi OTP lấy token đặt lại mật khẩu (hiệu lực 10 phút, dùng một lần).
 * @param {{ email: string, otp: string }} payload
 * @returns {Promise<{ resetToken: string, expiresIn: number }>}
 */
export async function forgotPasswordVerify(payload) {
  const res = await authRequest(`${AUTH_BASE}/forgot-password/verify`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data;
}

/**
 * Bước 3: đặt mật khẩu mới. Mọi phiên đăng nhập cũ của tài khoản sẽ bị đăng xuất.
 * @param {{ email: string, resetToken: string, newPassword: string }} payload
 * @returns {Promise<{ message: string }>}
 */
export async function forgotPasswordReset(payload) {
  const res = await authRequest(`${AUTH_BASE}/forgot-password/reset`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return { message: res.message };
}

/**
 * Đồng bộ user từ Google về DB local.
 * @param {string} accessToken - JWT access token từ Keycloak
 * @param {string} [fullName] - Họ và tên tùy chỉnh do user nhập
 * @returns {Promise<any>} UserResponse từ server
 */
export async function socialSync(accessToken, fullName) {
  const res = await authRequest(`${AUTH_BASE}/social-sync`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: fullName ? JSON.stringify({ fullName }) : undefined,
  });
  return res.data;
}

/**
 * Refresh access token.
 * Hỗ trợ fallback trực tiếp Keycloak nếu backend identity-service bận hoặc khởi động lại.
 * @param {string} refreshTokenValue
 * @returns {Promise<{ accessToken, refreshToken, expiresIn, authenticated }>}
 */
export async function refreshToken(refreshTokenValue) {
  // 1. Thử refresh qua Backend API (Kong Gateway -> identity-service)
  try {
    const res = await authRequest(`${AUTH_BASE}/refresh`, {
      method: 'POST',
      body: JSON.stringify({ refreshToken: refreshTokenValue }),
    });
    if (res?.data?.accessToken) {
      return res.data;
    }
  } catch (backendErr) {
    console.warn('[refreshToken] Backend refresh failed, trying Keycloak directly...', backendErr.message);
  }

  // 2. Fallback: Trực tiếp Keycloak Token Endpoint
  const keycloakBase = import.meta.env.VITE_KEYCLOAK_URL || 'http://localhost:8180';
  const realm = import.meta.env.VITE_KEYCLOAK_REALM || 'cgv-realm';
  const clientId = import.meta.env.VITE_KEYCLOAK_CLIENT_ID || 'CGV_App';
  const clientSecret = '2doTmSyizJFxCmngTmi0XrJQ6ksr4uV5';

  const bodyParams = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshTokenValue,
  });

  const response = await fetch(`${keycloakBase}/realms/${realm}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: bodyParams.toString(),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error_description || data.error || 'Phiên làm việc đã hết hạn');
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || refreshTokenValue,
    expiresIn: data.expires_in,
    authenticated: true,
  };
}

/**
 * Đổi Authorization Code lấy Access Token + Refresh Token (Authorization Code Flow).
 * @param {string} code
 * @param {string} [redirectUri]
 * @returns {Promise<{ accessToken: string, refreshToken: string, idToken?: string, expiresIn: number, authenticated: boolean }>}
 */
export async function exchangeCodeForTokens(code, redirectUri) {
  const finalRedirectUri = redirectUri || `${window.location.origin}/oauth/callback`;
  const keycloakBase = import.meta.env.VITE_KEYCLOAK_URL || 'http://localhost:8180';
  const realm = import.meta.env.VITE_KEYCLOAK_REALM || 'cgv-realm';
  const clientId = import.meta.env.VITE_KEYCLOAK_CLIENT_ID || 'CGV_App';
  const clientSecret = '2doTmSyizJFxCmngTmi0XrJQ6ksr4uV5';

  const bodyParams = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: clientId,
    client_secret: clientSecret,
    code,
    redirect_uri: finalRedirectUri,
  });

  const response = await fetch(`${keycloakBase}/realms/${realm}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: bodyParams.toString(),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error_description || data.error || 'Xác thực mã Authorization Code thất bại');
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    idToken: data.id_token,
    expiresIn: data.expires_in,
    authenticated: true,
  };
}

/**
 * Logout: revoke token trên Keycloak.
 * @param {string} refreshTokenValue
 * @returns {Promise<void>}
 */
export async function logout(refreshTokenValue) {
  await authRequest(`${AUTH_BASE}/logout`, {
    method: 'POST',
    body: JSON.stringify({ refreshToken: refreshTokenValue }),
  });
}

// ───────────────────────────────────────────────
// Keycloak Social Login URLs (Authorization Code Flow)
// ───────────────────────────────────────────────

export function buildSocialLoginUrl() {
  let keycloakBase =
    import.meta.env.VITE_KEYCLOAK_URL || 'https://d2z63drupmmdh8.cloudfront.net';
  if (keycloakBase.startsWith('http://') && !keycloakBase.includes('localhost')) {
    keycloakBase = 'https://d2z63drupmmdh8.cloudfront.net';
  }
  const realm = import.meta.env.VITE_KEYCLOAK_REALM || 'cgv-realm';
  const clientId = import.meta.env.VITE_KEYCLOAK_CLIENT_ID || 'CGV_App';

  const redirectUri = encodeURIComponent(
    `${window.location.origin}/oauth/callback`
  );
  return (
    `${keycloakBase}/realms/${realm}/protocol/openid-connect/auth` +
    `?client_id=${clientId}` +
    `&redirect_uri=${redirectUri}` +
    `&response_type=code` +
    `&scope=openid+profile+email` +
    `&kc_idp_hint=google` +
    `&prompt=login`
  );
}

/**
 * URL để đăng xuất sạch session của Keycloak trên trình duyệt.
 * Nếu có idToken (id_token_hint), Keycloak sẽ logout ngay lập tức mà KHÔNG hỏi xác nhận.
 * @param {string} [idToken]
 */
export function buildKeycloakLogoutUrl(idToken) {
  const keycloakBase =
    import.meta.env.VITE_KEYCLOAK_URL || 'http://localhost:8180';
  const realm = import.meta.env.VITE_KEYCLOAK_REALM || 'cgv-realm';
  const clientId = import.meta.env.VITE_KEYCLOAK_CLIENT_ID || 'CGV_App';
  const redirectUri = encodeURIComponent(window.location.origin);
  let url = `${keycloakBase}/realms/${realm}/protocol/openid-connect/logout?client_id=${clientId}&post_logout_redirect_uri=${redirectUri}`;
  if (idToken) {
    url += `&id_token_hint=${encodeURIComponent(idToken)}`;
  }
  return url;
}

/**
 * Parse fragment (#...) trong URL để lấy access_token, id_token, refresh_token, etc.
 * Keycloak trả về implicit flow tokens trong URL fragment.
 * @param {string} hash - window.location.hash
 * @returns {{ accessToken?: string, idToken?: string, refreshToken?: string, expiresIn?: number, error?: string }}
 */
export function parseOAuthFragment(hash) {
  if (!hash || hash.length < 2) return {};
  const params = new URLSearchParams(hash.substring(1)); // bỏ dấu #
  return {
    accessToken: params.get('access_token') || undefined,
    idToken: params.get('id_token') || undefined,
    refreshToken: params.get('refresh_token') || undefined,
    expiresIn: params.get('expires_in')
      ? Number(params.get('expires_in'))
      : undefined,
    error: params.get('error') || undefined,
    errorDescription: params.get('error_description') || undefined,
  };
}

/**
 * Chuyển tiếng Việt có dấu thành không dấu.
 * @param {string} str
 * @returns {string}
 */
export function removeVietnameseDiacritics(str) {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .trim();
}

/**
 * Giải mã JWT payload hỗ trợ UTF-8 (không bị lỗi ký tự Latin-1 như atob thuần).
 * @param {string} token
 * @returns {Record<string, any>}
 */
export function decodeJwtPayload(token) {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder('utf-8').decode(bytes));
  } catch {
    return {};
  }
}
