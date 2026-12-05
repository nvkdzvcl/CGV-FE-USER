import React, { useState, useEffect, useRef } from "react";
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import { Search, Film, User, Crown, Lock, Share2, LogOut, Menu, X, Loader2, Ticket, ChevronDown, ChevronRight, Home, Clapperboard, Building2, Gift, UserRound } from "lucide-react";
import { ApiService } from "../services/api";
import CgvAuraLoader from "./CgvAuraLoader";

const MOBILE_LINKS = [
  { to: '/', label: 'Trang chủ', Icon: Home },
  { to: '/movies', label: 'Phim', sub: 'Đang chiếu & sắp chiếu', Icon: Clapperboard },
  { to: '/cinemas', label: 'Rạp chiếu', Icon: Building2 },
  { to: '/promotions', label: 'Ưu đãi & Khuyến mãi', Icon: Gift },
  { to: '/profile?tab=bookings', label: 'Vé của tôi', Icon: Ticket },
  { to: '/profile', label: 'Thành viên', Icon: UserRound },
];

// Bỏ dấu để tìm rạp không phân biệt "Đồng Khởi" / "dong khoi"
const fold = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const movieYear = (m) => {
  const raw = m.releaseDate || m.release_date;
  const y = raw ? new Date(raw).getFullYear() : NaN;
  return Number.isNaN(y) ? '' : y;
};

export default function Navbar({ onOpenAuth, currentUser, onLogout }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const navContainerRef = useRef(null);
  const userMenuRef = useRef(null);
  const searchBoxRef = useRef(null);
  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0, opacity: 0 });
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [allCinemas, setAllCinemas] = useState(null);

  // Debounced search qua Elasticsearch API
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsSearchOpen(false);
      return;
    }

    setIsSearching(true);
    setIsSearchOpen(true);

    const timer = setTimeout(() => {
      ApiService.searchMovies(searchQuery.trim())
        .then(res => {
          const results = Array.isArray(res) ? res : (res?.data || []);
          setSearchResults(results);
        })
        .catch(err => {
          console.warn('Navbar search error:', err);
          setSearchResults([]);
        })
        .finally(() => setIsSearching(false));
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Danh sách rạp tải một lần khi bắt đầu tìm, rồi lọc tại chỗ
  useEffect(() => {
    if (!searchQuery.trim() || allCinemas) return;
    ApiService.getCinemas()
      .then(res => setAllCinemas(Array.isArray(res) ? res : (res?.data || [])))
      .catch(() => setAllCinemas([]));
  }, [searchQuery, allCinemas]);

  const cinemaResults = (() => {
    const q = fold(searchQuery.trim());
    if (!q || !allCinemas) return [];
    return allCinemas.filter(c => fold(`${c.name} ${c.address}`).includes(q));
  })();
  const totalResults = searchResults.length + cinemaResults.length;

  const goTo = (path) => {
    navigate(path);
    setIsSearchOpen(false);
    setSearchQuery('');
    setMobileMenuOpen(false);
  };

  // Close dropdowns when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setUserMenuOpen(false);
      }
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target)) {
        setIsSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Update sliding indicator position based on active NavLink on desktop
  useEffect(() => {
    if (navContainerRef.current) {
      const activeEl = navContainerRef.current.querySelector(".nav-link.active");
      if (activeEl) {
        setIndicatorStyle({
          left: activeEl.offsetLeft,
          width: activeEl.offsetWidth,
          opacity: 1
        });
      } else {
        setIndicatorStyle((prev) => ({ ...prev, opacity: 0 }));
      }
    }
  }, [location.pathname]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/movies?q=${encodeURIComponent(searchQuery.trim())}`);
      setMobileMenuOpen(false);
    }
  };

  const avatarLetter = currentUser?.fullName
    ? currentUser.fullName[0].toUpperCase()
    : currentUser?.email
      ? currentUser.email[0].toUpperCase()
      : "U";

  const tierLabel = currentUser?.membershipTier?.code || currentUser?.tier || "MEMBER";

  return (
    <nav className="navbar">
      <div className="navbar-inner">
        {/* Brand Logo */}
        <NavLink to="/" className="navbar-brand" onClick={() => setMobileMenuOpen(false)}>
          <span className="brand-logo">CGV</span>
        </NavLink>

        {/* Desktop Navigation Links with animated indicator */}
        <div className="navbar-links" ref={navContainerRef}>
          <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            Trang chủ
          </NavLink>
          <NavLink to="/movies" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            Phim
          </NavLink>
          <NavLink to="/cinemas" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            Rạp chiếu
          </NavLink>
          <NavLink to="/promotions" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            Ưu đãi
          </NavLink>
          <NavLink to="/profile" className={({ isActive }) => `nav-link ${isActive && !location.search.includes('tab=bookings') ? "active" : ""}`}>
            Thành viên
          </NavLink>

          {/* Smooth Sliding Underline */}
          <div
            className="nav-sliding-indicator"
            style={{
              left: indicatorStyle.left,
              width: indicatorStyle.width,
              opacity: indicatorStyle.opacity
            }}
          />
        </div>

        {/* Desktop Right Actions */}
        <div className="navbar-actions">
          {/* Search with Elasticsearch Live Dropdown */}
          <div className="search-box-wrapper" ref={searchBoxRef}>
            <form className="search-box" onSubmit={handleSearchSubmit}>
              <Search size={16} className="search-icon" />
              <input
                type="text"
                className="search-input"
                placeholder="Tìm phim, diễn viên, rạp..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => {
                  if (searchQuery.trim() && searchResults.length > 0) setIsSearchOpen(true);
                }}
              />
              {isSearching && <Loader2 size={14} className="search-spinner animate-spin" />}
              {searchQuery && !isSearching && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => { setSearchQuery(''); setSearchResults([]); setIsSearchOpen(false); }}
                  title="Xóa tìm kiếm"
                >
                  <X size={14} />
                </button>
              )}
            </form>

            {/* Live Search Popup: phim (Elasticsearch) + cụm rạp (lọc tại chỗ) */}
            {isSearchOpen && searchQuery.trim() && (
              <div className="navbar-search-dropdown nsd">
                <div className="nsd-head">Kết quả tìm kiếm cho "{searchQuery.trim()}"</div>
                {isSearching && searchResults.length === 0 ? (
                  <div className="search-loading-state" style={{ padding: '20px 10px', display: 'flex', justifyContent: 'center' }}>
                    <CgvAuraLoader size="sm" text="Đang tìm kiếm..." />
                  </div>
                ) : totalResults === 0 ? (
                  <div className="search-empty-state">
                    <Film size={24} style={{ opacity: 0.4, marginBottom: 6 }} />
                    <p>Không tìm thấy phim hoặc rạp phù hợp.</p>
                  </div>
                ) : (
                  <>
                    {searchResults.length > 0 && (
                      <div className="nsd-group">
                        <div className="nsd-label">Phim điện ảnh</div>
                        {searchResults.slice(0, 4).map((m) => (
                          <button type="button" key={m.id} className="nsd-item" onClick={() => goTo(`/movies/${m.id}`)}>
                            <img src={m.posterUrl} alt="" className="nsd-thumb" />
                            <span className="nsd-info">
                              <span className="nsd-title">{m.title}{movieYear(m) ? ` (${movieYear(m)})` : ''}</span>
                              {m.ageRating && <span className="nsd-age">{m.ageRating}</span>}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {cinemaResults.length > 0 && (
                      <div className="nsd-group">
                        <div className="nsd-label">Cụm rạp</div>
                        {cinemaResults.slice(0, 3).map((c) => (
                          <button type="button" key={c.id} className="nsd-item is-cinema" onClick={() => goTo(`/cinemas?id=${c.id}`)}>
                            <span className="nsd-info">
                              <span className="nsd-title">{c.name}</span>
                              {c.address && <span className="nsd-sub">{c.address}</span>}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      className="nsd-footer"
                      onClick={() => goTo(`/movies?q=${encodeURIComponent(searchQuery.trim())}`)}
                    >
                      Xem tất cả {totalResults} kết quả cho "{searchQuery.trim()}" <ChevronRight size={14} />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {currentUser ? (
            <div className="user-menu-wrapper" ref={userMenuRef}>
              <div
                className="user-badge"
                onClick={() => setUserMenuOpen((v) => !v)}
                title="Xem menu tài khoản"
              >
                <div className="user-avatar">{avatarLetter}</div>
                <span className="user-name">
                  {currentUser.fullName || currentUser.email || "Thành viên"}
                </span>
                <ChevronDown size={16} className="user-badge-caret" />
              </div>

              {userMenuOpen && (
                <div className="user-dropdown">
                  <div className="user-dropdown-header">
                    <div className="user-dropdown-name">
                      {currentUser.fullName || "Thành viên CGV"}
                    </div>
                    <div className="user-dropdown-email">{currentUser.email}</div>
                  </div>

                  <button
                    type="button"
                    className="user-dropdown-item"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate("/profile?tab=bookings");
                    }}
                    style={{ background: 'rgba(225, 29, 72, 0.08)', fontWeight: 600 }}
                  >
                    <Ticket size={16} style={{ color: '#e11d48' }} />
                    <span style={{ color: '#fff' }}>Vé của tôi (Lịch sử)</span>
                  </button>

                  <button
                    type="button"
                    className="user-dropdown-item"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate("/profile?tab=info");
                    }}
                  >
                    <User size={16} />
                    <span>Hồ sơ cá nhân</span>
                  </button>

                  <button
                    type="button"
                    className="user-dropdown-item"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate("/profile?tab=membership");
                    }}
                  >
                    <Crown size={16} />
                    <span>Hạng thành viên</span>
                  </button>

                  <button
                    type="button"
                    className="user-dropdown-item"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate("/profile?tab=security");
                    }}
                  >
                    <Lock size={16} />
                    <span>Đổi mật khẩu</span>
                  </button>

                  <button
                    type="button"
                    className="user-dropdown-item"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate("/profile?tab=social");
                    }}
                  >
                    <Share2 size={16} />
                    <span>Tài khoản liên kết</span>
                  </button>

                  <button
                    type="button"
                    className="user-dropdown-item logout-item"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onLogout();
                    }}
                  >
                    <LogOut size={16} />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="auth-btn-group">
              <button className="btn-nav-login" onClick={() => onOpenAuth("login")}>
                <User size={16} />
                Đăng nhập
              </button>
              <button className="btn-nav-register" onClick={() => onOpenAuth("register")}>
                Đăng ký
              </button>
            </div>
          )}

          {/* Mobile Hamburger Toggle */}
          <button
            type="button"
            className="navbar-mobile-toggle"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="navbar-mobile-drawer">
          <form className="mobile-search-box" onSubmit={handleSearchSubmit}>
            <Search size={16} className="search-icon" />
            <input
              type="text"
              className="search-input"
              placeholder="Tìm phim, diễn viên, rạp..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => { setSearchQuery(''); setSearchResults([]); }}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                title="Xóa tìm kiếm"
              >
                <X size={16} />
              </button>
            )}
          </form>

          {/* Live Mobile Search Results */}
          {searchQuery.trim() && totalResults > 0 && (
            <div className="nsd nsd-mobile">
              {searchResults.slice(0, 3).map((m) => (
                <button type="button" key={m.id} className="nsd-item" onClick={() => goTo(`/movies/${m.id}`)}>
                  <img src={m.posterUrl} alt="" className="nsd-thumb" />
                  <span className="nsd-info">
                    <span className="nsd-title">{m.title}</span>
                    {m.ageRating && <span className="nsd-age">{m.ageRating}</span>}
                  </span>
                </button>
              ))}
              {cinemaResults.slice(0, 2).map((c) => (
                <button type="button" key={c.id} className="nsd-item is-cinema" onClick={() => goTo(`/cinemas?id=${c.id}`)}>
                  <span className="nsd-info">
                    <span className="nsd-title">{c.name}</span>
                    {c.address && <span className="nsd-sub">{c.address}</span>}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="mobile-nav-links">
            {MOBILE_LINKS.map(({ to, label, sub, Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) => `mobile-nav-link ${isActive && !(to === '/profile' && location.search.includes('tab=bookings')) ? 'active' : ''}`}
                onClick={() => setMobileMenuOpen(false)}
              >
                <Icon size={20} />
                <span>
                  {label}
                  {sub && <small>{sub}</small>}
                </span>
              </NavLink>
            ))}
          </div>

          <div className="mobile-drawer-footer">
            {currentUser ? (
              <div className="mobile-user-card">
                <div className="user-avatar">{avatarLetter}</div>
                <div className="mobile-user-info">
                  <span className="user-name">{currentUser.fullName || currentUser.email}</span>
                  {currentUser.email && <span className="mobile-user-email">{currentUser.email}</span>}
                  <span className="mobile-user-tier"><Crown size={12} /> {tierLabel}</span>
                </div>
                <button
                  type="button"
                  className="btn-mobile-logout"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout();
                  }}
                >
                  <LogOut size={14} />
                  Đăng xuất
                </button>
              </div>
            ) : (
              <div className="mobile-auth-group">
                <button
                  type="button"
                  className="btn-primary"
                  style={{ width: "100%" }}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth("login");
                  }}
                >
                  <User size={16} />
                  Đăng nhập
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ width: "100%" }}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth("register");
                  }}
                >
                  Đăng ký tài khoản
                </button>
              </div>
            )}
          </div>
        </div>
      )}

    </nav>
  );
}
