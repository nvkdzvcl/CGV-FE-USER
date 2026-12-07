import React, { useState, useEffect, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { Clock, Calendar, Globe, Film, Play, Ticket, ChevronRight, MapPin, Share2, AlertTriangle } from "lucide-react";
import { MOVIES } from "../data/mockData";
import { ApiService } from "../services/api";
import TrailerModal from "../components/TrailerModal";
import ShowtimeCinemaList from "../components/ShowtimeCinemaList";
import {
  buildDateOptions, normalizeFormat, viewingModeLabel, formatTimeVN, slotMatches, FORMAT_FILTERS, MODE_FILTERS
} from "../utils/schedule";
import "../styles/movie-detail-v2.css";
import CgvAuraLoader from "../components/CgvAuraLoader";
import toast from '../services/toastService';

const AGE_CONFIG = {
  T18: {
    label: "T18",
    className: "age-t18",
    name: "Phim cấm khán giả dưới 18 tuổi (18+)",
    desc: "Khán giả từ 18 tuổi trở lên. Vui lòng mang CCCD/giấy tờ tùy thân khi xem phim."
  },
  T16: {
    label: "T16",
    className: "age-t16",
    name: "Phim cấm khán giả dưới 16 tuổi (16+)",
    desc: "Khán giả từ 16 tuổi trở lên. Rạp sẽ kiểm tra giấy tờ tùy thân tại cổng soát vé."
  },
  T13: {
    label: "T13",
    className: "age-t13",
    name: "Phim cấm khán giả dưới 13 tuổi (13+)",
    desc: "Phù hợp khán giả từ 13 tuổi trở lên."
  },
  P: {
    label: "P",
    className: "age-p",
    name: "Phim dành cho mọi độ tuổi",
    desc: "Phim được phép phổ biến rộng rãi cho mọi đối tượng khán giả."
  },
  K: {
    label: "K",
    className: "age-k",
    name: "Dưới 13 tuổi có người lớn kèm",
    desc: "Khán giả dưới 13 tuổi có thể xem khi có cha mẹ hoặc người giám hộ đi kèm."
  }
};

const formatVnDate = (dateStr) => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return dateStr;
  }
};

const ROLE_LABELS = {
  DIRECTOR: "Đạo diễn",
  LEAD: "Vai chính",
  SUPPORTING: "Vai phụ",
  CAMEO: "Khách mời"
};

// Chuẩn hóa link YouTube sang link nhúng phân giải cao 1080p
function getYouTubeEmbedUrl(url) {
  if (!url) return '';
  const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
  if (match && match[1]) {
    return `https://www.youtube.com/embed/${match[1]}?vq=hd1080&hd=1&rel=0&modestbranding=1`;
  }
  if (url.includes('/embed/')) {
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}vq=hd1080&hd=1&rel=0&modestbranding=1`;
  }
  return url;
}

const MODE_LABELS = { SUBTITLED: "Phụ đề", DUBBED: "Lồng tiếng", VOICEOVER: "Thuyết minh" };

const initials = (name = "") =>
  name.trim().split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]).join("").toUpperCase();

export default function MovieDetailPage({ onOpenBooking }) {
  const { id } = useParams();
  const [activeTab, setActiveTab] = useState("info");
  const [isTrailerOpen, setIsTrailerOpen] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

  // 7 ngày chiếu động
  const dateOptions = useMemo(() => buildDateOptions(7), []);
  const [selectedDateObj, setSelectedDateObj] = useState(dateOptions[0]);

  // Bộ lọc format & mode
  const [selectedFormat, setSelectedFormat] = useState('ALL');
  const [selectedMode, setSelectedMode] = useState('ALL'); // 'ALL' | 'Phụ đề' | 'Lồng tiếng'

  const [movie, setMovie] = useState(() => import.meta.env.VITE_ENABLE_MOCK_FALLBACK === 'true' ? MOVIES.find((m) => m.id === id || m.id === Number(id)) || null : null);
  const [movieError, setMovieError] = useState(null);
  const [retry, setRetry] = useState(0);
  const [scheduleData, setScheduleData] = useState(null);
  const [isLoadingSchedule, setIsLoadingSchedule] = useState(false);
  const [isLoadingMovie, setIsLoadingMovie] = useState(() => !movie);

  // Lọc danh sách cụm rạp & suất chiếu theo Format & Viewing Mode
  const filteredCinemas = useMemo(() => {
    const list = scheduleData?.cinemas || [];
    if (list.length === 0) return [];

    return list
      .map(c => ({
        ...c,
        showtimes: (c.showtimes || []).filter(st =>
          st.status !== 'CANCELLED' && st.status !== 'CLOSED' && slotMatches(st, selectedFormat, selectedMode))
      }))
      .filter(c => c.showtimes.length > 0);
  }, [scheduleData, selectedFormat, selectedMode]);

  const sortedCasts = useMemo(() => {
    return [...(movie?.casts || [])].sort((a, b) => {
      const roleWeight = (role) => (role === 'DIRECTOR' ? 0 : role === 'LEAD' ? 1 : 2);
      const diff = roleWeight(a.roleType) - roleWeight(b.roleType);
      if (diff !== 0) return diff;
      return (a.displayOrder || 0) - (b.displayOrder || 0);
    });
  }, [movie?.casts]);

  useEffect(() => {
    let active = true;
    window.scrollTo({ top: 0, behavior: "smooth" });
    setMovie(null);
    setMovieError(null);
    setIsLoadingMovie(true);
    ApiService.getMovieById(id)
      .then(result => {
        if (!active) return;
        setMovie(result);
        if (!result) setMovieError('API không trả dữ liệu phim.');
      })
      .catch(error => {
        if (active) setMovieError(error.message);
      })
      .finally(() => {
        if (active) setIsLoadingMovie(false);
      });

    const handleMovieUpdated = (e) => {
      const updatedMovieId = e.detail?.movieId;
      if (!updatedMovieId || updatedMovieId === id) setRetry(current => current + 1);
    };
    window.addEventListener('cgv_realtime_movie_updated', handleMovieUpdated);
    return () => {
      active = false;
      window.removeEventListener('cgv_realtime_movie_updated', handleMovieUpdated);
    };
  }, [id, retry]);

  // 2. Tải lịch chiếu thật của phim này từ Backend
  useEffect(() => {
    if (!movie?.id) return;
    let isMounted = true;
    setIsLoadingSchedule(true);

    ApiService.getMovieSchedule(movie.id, { date: selectedDateObj.iso })
      .then(res => {
        if (isMounted) setScheduleData(res || null);
      })
      .catch(err => {
        console.warn('Lỗi tải lịch chiếu theo phim:', err.message);
        if (isMounted) setScheduleData(null);
      })
      .finally(() => {
        if (isMounted) setIsLoadingSchedule(false);
      });

    return () => { isMounted = false; };
  }, [movie?.id, selectedDateObj.iso]);

  if (isLoadingMovie && !movie) {
    return (
      <div className="md-page md-state">
        <CgvAuraLoader text="Đang tải thông tin phim..." />
      </div>
    );
  }

  if (!movie) {
    return (
      <div className="md-page md-state">
        <Film size={56} className="md-state-icon" />
        <h2>{movieError ? 'Không tải được phim' : 'Không tìm thấy phim'}</h2>
        <p>{movieError ? `Lỗi kết nối hoặc máy chủ: ${movieError}` : 'Phim bạn tìm không tồn tại hoặc đã ngừng chiếu.'}</p>
        <div className="md-actions">
          {movieError && <button type="button" className="md-btn md-btn-red" onClick={() => setRetry(current => current + 1)}>Thử lại</button>}
          <Link to="/movies" className="md-btn">Về danh sách phim</Link>
        </div>
      </div>
    );
  }

  const isNowShowing = movie.showingStatus === "NOW_SHOWING";
  const ageKey = movie.ageRating?.toUpperCase();
  const ageInfo = (ageKey && AGE_CONFIG[ageKey]) || {
    label: ageKey || "?",
    className: "age-p",
    name: "Chưa có phân loại độ tuổi",
    desc: "Cần kiểm tra phân loại chính thức trước khi đặt vé."
  };
  const genres = Array.isArray(movie.genre) ? movie.genre : (movie.genre ? [movie.genre] : []);
  const duration = movie.durationMinutes || movie.duration;
  const releaseYear = movie.releaseDate ? new Date(movie.releaseDate).getFullYear() : null;
  const director = sortedCasts.find(c => c.roleType === 'DIRECTOR')?.actorName || movie.director;
  const leads = sortedCasts.filter(c => c.roleType === 'LEAD').map(c => c.actorName).join(", ") || movie.cast;
  const modes = (movie.supportedModes || '').split(',').map(m => m.trim()).filter(Boolean);
  const backdrop = movie.backdropUrl || movie.posterUrl;

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: movie.title,
          text: `Xem thông tin & lịch chiếu phim ${movie.title} tại CGV Cinema`,
          url: window.location.href
        });
      } catch {
        // người dùng huỷ chia sẻ
      }
    } else {
      navigator.clipboard.writeText(window.location.href);
      toast.success("Đã sao chép liên kết phim!");
    }
  };

  const scrollToSection = (tabKey) => {
    setActiveTab(tabKey);
    const elem = document.getElementById(`section-${tabKey}`);
    if (elem) elem.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const embedTrailerUrl = getYouTubeEmbedUrl(movie.trailerYoutubeUrl || movie.trailerUrl);

  const handleSlotClick = (cinema, slot) => {
    onOpenBooking({
      movie,
      cinema: {
        id: cinema.cinemaId || cinema.id,
        name: cinema.cinemaName || cinema.name,
        address: cinema.address
      },
      showtime: slot,
      showtimeId: slot.showtimeId || slot.id,
      roomId: slot.roomId,
      date: selectedDateObj.label,
      dateIso: selectedDateObj.iso,
      timeSlot: formatTimeVN(slot.startTime),
      format: normalizeFormat(slot.format),
      viewingMode: viewingModeLabel(slot),
      basePrice: slot.basePrice
    });
  };

  const tabs = [
    { key: "info", label: "Thông tin phim" },
    { key: "casts", label: `Diễn viên (${sortedCasts.length})` },
    ...(embedTrailerUrl ? [{ key: "trailer", label: "Trailer" }] : []),
    { key: "showtimes", label: "Lịch chiếu" },
  ];

  const specs = [
    ["Đạo diễn", director],
    ["Diễn viên chính", leads],
    ["Thể loại", genres.join(", ")],
    ["Thời lượng", duration ? `${duration} phút` : null],
    ["Khởi chiếu", formatVnDate(movie.releaseDate)],
    ["Kết thúc dự kiến", formatVnDate(movie.endDate)],
    ["Ngôn ngữ", movie.language],
    ["Phụ đề", movie.subtitle],
    ["Quốc gia", movie.country],
  ].filter(([, value]) => value);

  return (
    <div className="md-page">
      {/* Hero: nền mờ từ ảnh phim */}
      <section className="md-hero">
        {backdrop && <div className="md-hero-bg" style={{ backgroundImage: `url(${backdrop})` }} aria-hidden="true" />}
        <div className="md-hero-shade" aria-hidden="true" />

        <div className="md-hero-inner">
          <nav className="md-crumbs" aria-label="Breadcrumb">
            <Link to="/">Trang chủ</Link>
            <ChevronRight size={14} />
            <Link to="/movies">Phim</Link>
            <ChevronRight size={14} />
            <span>{movie.title}</span>
          </nav>

          <div className="md-hero-row">
            <div className="md-poster">
              {movie.posterUrl && !posterFailed ? (
                <img src={movie.posterUrl} alt={movie.title} loading="eager" onError={() => setPosterFailed(true)} />
              ) : (
                <div className="md-poster-empty" role="img" aria-label={`Chưa có poster cho ${movie.title}`}>
                  <Film size={34} aria-hidden="true" /><span>{movie.title}</span>
                </div>
              )}
              {embedTrailerUrl && (
                <button type="button" className="md-poster-play" onClick={() => setIsTrailerOpen(true)} aria-label="Xem trailer">
                  <Play size={26} fill="#fff" />
                </button>
              )}
            </div>

            <div className="md-info">
              <div className="md-badges">
                <span className={`md-status ${isNowShowing ? "is-now" : "is-soon"}`}>
                  {isNowShowing ? (<><span className="md-live-dot" /> Đang chiếu</>) : "Sắp chiếu"}
                </span>
                {movie.ageRating && (
                  <span className={`md-age ${ageInfo.className}`} title={ageInfo.name}>{ageInfo.label}</span>
                )}
              </div>

              <h1 className="md-title cine-title">{movie.title}</h1>
              {(movie.originalTitle || releaseYear) && (
                <p className="md-original">
                  {[movie.originalTitle, releaseYear].filter(Boolean).join(" · ")}
                </p>
              )}

              <div className="md-meta">
                {duration && <span><Clock size={15} /> {duration} phút</span>}
                {movie.releaseDate && <span><Calendar size={15} /> Khởi chiếu {formatVnDate(movie.releaseDate)}</span>}
                {movie.language && <span><Globe size={15} /> {movie.language}</span>}
                {movie.country && <span><MapPin size={15} /> {movie.country}</span>}
              </div>

              {genres.length > 0 && (
                <div className="md-genres">
                  {genres.map((g) => <span key={g} className="md-genre">{g}</span>)}
                </div>
              )}

              {movie.synopsis && <p className="md-synopsis">{movie.synopsis}</p>}

              <div className="md-actions">
                {isNowShowing ? (
                  <button type="button" className="md-btn md-btn-red" onClick={() => scrollToSection("showtimes")}>
                    <Ticket size={18} /> Đặt vé ngay
                  </button>
                ) : (
                  <button type="button" className="md-btn md-btn-muted" disabled>
                    <Calendar size={18} /> Khởi chiếu {formatVnDate(movie.releaseDate) || "sắp tới"}
                  </button>
                )}
                {embedTrailerUrl && (
                  <button type="button" className="md-btn" onClick={() => setIsTrailerOpen(true)}>
                    <Play size={17} fill="currentColor" /> Xem trailer
                  </button>
                )}
                <button type="button" className="md-btn md-btn-icon" onClick={handleShare} aria-label="Chia sẻ phim">
                  <Share2 size={18} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Thanh tab dính */}
      <nav className="md-tabs" aria-label="Mục nội dung">
        <div className="md-tabs-inner">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`md-tab ${activeTab === t.key ? "active" : ""}`}
              onClick={() => scrollToSection(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      <div className="md-body">
        <div className="md-main">
          <section id="section-info" className="md-card">
            <h3 className="md-card-title">Nội dung phim</h3>
            <p className="md-text">{movie.synopsis || "Nội dung phim đang được cập nhật."}</p>
          </section>

          <section id="section-casts" className="md-card">
            <h3 className="md-card-title">Diễn viên &amp; Đạo diễn</h3>
            {sortedCasts.length > 0 ? (
              <div className="md-casts">
                {sortedCasts.map((cast) => (
                  <div key={cast.id} className="md-cast">
                    <div className="md-cast-avatar">
                      {cast.avatarUrl ? (
                        <img src={cast.avatarUrl} alt={cast.actorName} loading="lazy" />
                      ) : (
                        <span aria-hidden="true">{initials(cast.actorName)}</span>
                      )}
                    </div>
                    <div className="md-cast-name">{cast.actorName}</div>
                    <div className="md-cast-role">
                      {cast.roleType === 'DIRECTOR' ? 'Đạo diễn' : (cast.characterName || ROLE_LABELS[cast.roleType] || 'Diễn viên')}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="md-muted">Thông tin diễn viên đang được cập nhật.</p>
            )}
          </section>

          {embedTrailerUrl && (
            <section id="section-trailer" className="md-card">
              <h3 className="md-card-title">Trailer chính thức</h3>
              <div className="md-trailer">
                <iframe
                  src={embedTrailerUrl}
                  title={`Trailer ${movie.title}`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              </div>
            </section>
          )}

          <section id="section-showtimes" className="md-card">
            <h3 className="md-card-title">Lịch chiếu</h3>

            {isNowShowing ? (
              <>
                <div className="stl-dates" role="tablist" aria-label="Chọn ngày chiếu">
                  {dateOptions.map((d) => (
                    <button
                      key={d.iso}
                      type="button"
                      role="tab"
                      aria-selected={selectedDateObj.iso === d.iso}
                      className={`stl-date ${selectedDateObj.iso === d.iso ? "active" : ""}`}
                      onClick={() => setSelectedDateObj(d)}
                    >
                      <span className="stl-date-name">{d.shortName}</span>
                      <span className="stl-date-day">{d.day}</span>
                      <span className="stl-date-month">Th{d.month}</span>
                    </button>
                  ))}
                </div>

                <div className="stl-filters">
                  <div className="stl-filter">
                    <span className="stl-filter-label">Định dạng</span>
                    {FORMAT_FILTERS.map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        className={`stl-chip ${selectedFormat === fmt ? "active" : ""}`}
                        onClick={() => setSelectedFormat(fmt)}
                      >
                        {fmt === 'ALL' ? 'Tất cả' : fmt}
                      </button>
                    ))}
                  </div>
                  <div className="stl-filter">
                    <span className="stl-filter-label">Hình thức</span>
                    {MODE_FILTERS.map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        className={`stl-chip ${selectedMode === mode.id ? "active" : ""}`}
                        onClick={() => setSelectedMode(mode.id)}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                {isLoadingSchedule ? (
                  <div className="md-empty"><CgvAuraLoader size="md" text="Đang tải lịch chiếu..." /></div>
                ) : filteredCinemas.length === 0 ? (
                  <div className="md-empty">
                    <Film size={34} />
                    <strong>Không có suất chiếu phù hợp</strong>
                    <span>Thử chọn ngày khác hoặc đổi bộ lọc định dạng / hình thức.</span>
                    {(selectedFormat !== 'ALL' || selectedMode !== 'ALL') && (
                      <button type="button" className="md-btn md-btn-small" onClick={() => { setSelectedFormat('ALL'); setSelectedMode('ALL'); }}>
                        Bỏ bộ lọc
                      </button>
                    )}
                  </div>
                ) : (
                  <ShowtimeCinemaList cinemas={filteredCinemas} onSelect={handleSlotClick} />
                )}
              </>
            ) : (
              <div className="md-empty">
                <Calendar size={34} />
                <strong>Phim chưa mở bán vé</strong>
                <span>
                  {movie.releaseDate ? `Phim khởi chiếu ngày ${formatVnDate(movie.releaseDate)}. ` : ''}
                  Lịch chiếu sẽ hiển thị tại đây khi có suất chiếu.
                </span>
              </div>
            )}
          </section>
        </div>

        <aside className="md-aside">
          <div className="md-card">
            <h3 className="md-card-title">Thông tin phim</h3>
            <dl className="md-specs">
              {specs.map(([label, value]) => (
                <div key={label} className="md-spec">
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
              {modes.length > 0 && (
                <div className="md-spec">
                  <dt>Hình thức</dt>
                  <dd className="md-mode-list">
                    {modes.map((m) => <span key={m} className="md-mode">{MODE_LABELS[m] || m}</span>)}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          <div className={`md-agebox ${ageInfo.className}-box`}>
            <span className={`md-age md-age-lg ${ageInfo.className}`}>{ageInfo.label}</span>
            <div>
              <strong>{ageInfo.name}</strong>
              <p>{ageInfo.desc}</p>
            </div>
          </div>

          <div className="md-card md-notes">
            <h3 className="md-card-title"><AlertTriangle size={17} /> Lưu ý khi xem phim</h3>
            <ul>
              <li>Vui lòng đến trước giờ chiếu ít nhất 15 phút để nhận vé.</li>
              <li>Không mang thức ăn, nước uống từ bên ngoài vào rạp.</li>
              <li>Mang giấy tờ tùy thân có ảnh để xác minh độ tuổi khi được yêu cầu.</li>
            </ul>
          </div>
        </aside>
      </div>

      {isTrailerOpen && embedTrailerUrl && (
        <TrailerModal
          isOpen={isTrailerOpen}
          onClose={() => setIsTrailerOpen(false)}
          videoUrl={embedTrailerUrl}
          movieTitle={movie.title}
        />
      )}
    </div>
  );
}
