import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, ChevronLeft, Clock, Gift, ArrowRight } from "lucide-react";
import TrailerModal from "../components/TrailerModal";
import QuickBooking from "../components/QuickBooking";
import MovieRow from "../components/MovieRow";
import { MOVIES, CINEMAS } from "../data/mockData";
import { ApiService } from "../services/api";
import "../styles/home-v2.css";

const formatVnDate = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

export default function HomePage({ onOpenBooking }) {
  const [allMovies, setAllMovies] = useState(import.meta.env.VITE_ENABLE_MOCK_FALLBACK === 'true' ? MOVIES : []);
  const [moviesError, setMoviesError] = useState(false);
  const [heroIdx, setHeroIdx] = useState(0);
  // Lưu phim của trailer đang mở (không dùng slide hiện tại) để video không đổi khi carousel chạy
  const [heroTrailer, setHeroTrailer] = useState(null);
  const [spotTrailer, setSpotTrailer] = useState(null);

  const loadMovies = () => {
    ApiService.getMovies()
      .then(res => {
        if (Array.isArray(res)) {
          setAllMovies(res);
          setMoviesError(false);
        }
      })
      .catch(err => {
        setMoviesError(true);
        console.warn('Could not load real movies from API:', err.message);
      });
  };

  useEffect(() => {
    loadMovies();

    const handleRealtimeUpdate = () => {
      loadMovies();
    };

    window.addEventListener('cgv_realtime_movie_updated', handleRealtimeUpdate);
    return () => {
      window.removeEventListener('cgv_realtime_movie_updated', handleRealtimeUpdate);
    };
  }, []);

  const nowShowing = allMovies.filter((m) => m.showingStatus === "NOW_SHOWING");
  const comingSoon = allMovies.filter((m) => m.showingStatus === "COMING_SOON");

  // Phim nổi bật (isFeatured) do Admin cấu hình
  const featuredMovies = allMovies.filter((m) => m.isFeatured === true);

  // Hero banner ưu tiên phim nổi bật
  const heroCandidates = featuredMovies.length > 0 ? featuredMovies : allMovies;
  const heroMovies = heroCandidates.filter((m) => m.backdropUrl || m.posterUrl);
  const currentHero = heroMovies[heroIdx] || allMovies[0] || {};

  // Bảng xếp hạng phim xem nhiều: Ưu tiên hiển thị phim có isFeatured = true
  const topMovies = featuredMovies.length > 0
    ? [...featuredMovies, ...nowShowing.filter(m => !m.isFeatured)].slice(0, 5)
    : nowShowing.slice(0, 5);

  // Tự chuyển slide sau 5 giây; đếm lại từ đầu mỗi lần đổi slide (kể cả bấm mũi tên/chấm)
  // và tạm dừng khi đang xem trailer.
  const trailerOpen = Boolean(heroTrailer || spotTrailer);
  useEffect(() => {
    if (heroMovies.length < 2 || trailerOpen) return;
    const timer = setTimeout(() => {
      setHeroIdx((prev) => (prev + 1) % heroMovies.length);
    }, 5000);
    return () => clearTimeout(timer);
  }, [heroIdx, heroMovies.length, trailerOpen]);

  const handlePrevSlide = () => {
    if (heroMovies.length === 0) return;
    setHeroIdx((prev) => (prev - 1 + heroMovies.length) % heroMovies.length);
  };

  const handleNextSlide = () => {
    if (heroMovies.length === 0) return;
    setHeroIdx((prev) => (prev + 1) % heroMovies.length);
  };

  const handleHeroBook = () => {
    onOpenBooking({
      movie: currentHero
    });
  };

  const heroGenres = Array.isArray(currentHero.genre) ? currentHero.genre.join(', ') : (currentHero.genre || '');
  const heroDuration = currentHero.durationMinutes || currentHero.duration;
  const [spotlight, ...sideFeatured] = topMovies;

  const bookOrDetail = (m) => (m.showingStatus === 'COMING_SOON' ? null : () => onOpenBooking({ movie: m }));

  return (
    <div className="home-page hp">
      {moviesError && (
        <p role="alert" className="hp-error">
          Không tải được phim từ máy chủ. <button type="button" onClick={loadMovies}>Thử lại</button>
        </p>
      )}

      {allMovies.length > 0 && (
        <section className="hp-hero" aria-roledescription="carousel" aria-label="Phim nổi bật">
          <img
            key={currentHero.id}
            src={currentHero.backdropUrl || currentHero.posterUrl}
            alt=""
            className="hp-hero-img"
          />
          <div className="hp-hero-shade" />

          <div className="hp-hero-inner">
            <div className="hp-hero-content">
              <Link to={`/movies/${currentHero.id}`} className="hp-hero-title cine-title">{currentHero.title}</Link>
              <div className="hp-hero-meta">
                {currentHero.ageRating && <span className="hp-age">{currentHero.ageRating}</span>}
                {heroDuration && <span>{heroDuration} phút</span>}
                {currentHero.showingStatus === 'COMING_SOON' && currentHero.releaseDate && (
                  <span>Khởi chiếu {formatVnDate(currentHero.releaseDate)}</span>
                )}
              </div>
              {heroGenres && <div className="hp-hero-genres">{heroGenres}</div>}
              {currentHero.synopsis && <p className="hp-hero-synopsis">{currentHero.synopsis}</p>}

              <div className="hp-hero-actions">
                {currentHero.showingStatus === 'COMING_SOON' ? (
                  // Phim sắp chiếu chưa có suất để đặt: không mở hộp đặt vé rỗng
                  <button className="hp-btn hp-btn-red" type="button" disabled>
                    <Clock size={16} /> Sắp khởi chiếu
                  </button>
                ) : (
                  <button className="hp-btn hp-btn-red" type="button" onClick={handleHeroBook}>
                    Đặt vé ngay
                  </button>
                )}
                {currentHero.trailerYoutubeUrl ? (
                  <button type="button" className="hp-btn hp-btn-ghost" onClick={() => setHeroTrailer(currentHero)}>
                    Xem trailer
                  </button>
                ) : (
                  <Link to={`/movies/${currentHero.id}`} className="hp-btn hp-btn-ghost">Chi tiết phim</Link>
                )}
              </div>
            </div>
          </div>

          {heroMovies.length > 1 && (
            <>
              <button type="button" className="hp-hero-arrow prev" onClick={handlePrevSlide} aria-label="Phim trước">
                <ChevronLeft size={22} />
              </button>
              <button type="button" className="hp-hero-arrow next" onClick={handleNextSlide} aria-label="Phim kế tiếp">
                <ChevronRight size={22} />
              </button>
              <div className="hp-hero-dots">
                {heroMovies.map((m, i) => (
                  <button
                    type="button"
                    key={m.id || i}
                    className={`hp-dot ${i === heroIdx ? 'active' : ''}`}
                    onClick={() => setHeroIdx(i)}
                    aria-label={`Xem phim ${i + 1}`}
                    aria-current={i === heroIdx}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      )}

      <section className="hp-section hp-quick">
        <h2 className="hp-heading">Đặt vé nhanh</h2>
        <QuickBooking onSelectBooking={onOpenBooking} />
      </section>

      <section className="hp-section">
        <div className="hp-section-head">
          <h2 className="hp-heading">Phim Đang Chiếu</h2>
          <Link to="/movies?status=now" className="hp-more">
            Xem tất cả{nowShowing.length > 0 && ` (${nowShowing.length})`} <ChevronRight size={16} />
          </Link>
        </div>
        <MovieRow
          movies={nowShowing}
          label="Phim đang chiếu"
          moreLink="/movies?status=now"
          onBookTicket={(m) => onOpenBooking({ movie: m })}
        />
      </section>

      {spotlight && (
        <section className="hp-section">
          <div className="hp-section-head">
            <h2 className="hp-heading">Phim Nổi Bật</h2>
          </div>
          <div className="hp-featured">
            <article className="hp-spot">
              <Link to={`/movies/${spotlight.id}`} className="hp-spot-media">
                <img src={spotlight.backdropUrl || spotlight.posterUrl} alt="" loading="lazy" />
                <span className="hp-spot-tag">Nổi bật</span>
              </Link>
              <div className="hp-spot-body">
                <Link to={`/movies/${spotlight.id}`} className="hp-spot-title">{spotlight.title}</Link>
                {spotlight.synopsis && <p className="hp-spot-text">{spotlight.synopsis}</p>}
                <span className="hp-spot-label">
                  {spotlight.showingStatus === 'COMING_SOON' ? 'Phim sắp chiếu nổi bật' : 'Phim đang chiếu nổi bật'}
                </span>
                <div className="hp-spot-actions">
                  {spotlight.trailerYoutubeUrl ? (
                    <button type="button" className="hp-btn hp-btn-ghost" onClick={() => setSpotTrailer(spotlight)}>Xem trailer</button>
                  ) : (
                    <Link to={`/movies/${spotlight.id}`} className="hp-btn hp-btn-ghost">Chi tiết phim</Link>
                  )}
                  {bookOrDetail(spotlight) ? (
                    <button type="button" className="hp-btn hp-btn-red" onClick={bookOrDetail(spotlight)}>Đặt vé ngay</button>
                  ) : (
                    <Link to={`/movies/${spotlight.id}`} className="hp-btn hp-btn-red">Xem lịch khởi chiếu</Link>
                  )}
                </div>
              </div>
            </article>

            <div className="hp-side">
              {sideFeatured.slice(0, 3).map((m) => (
                <article key={m.id} className="hp-side-item">
                  <Link to={`/movies/${m.id}`} className="hp-side-thumb">
                    <img src={m.backdropUrl || m.posterUrl} alt="" loading="lazy" />
                  </Link>
                  <div className="hp-side-body">
                    <Link to={`/movies/${m.id}`} className="hp-side-title">{m.title}</Link>
                    {m.synopsis && <p className="hp-side-text">{m.synopsis}</p>}
                    {bookOrDetail(m) ? (
                      <button type="button" className="hp-btn-sm" onClick={bookOrDetail(m)}>Đặt vé nhanh</button>
                    ) : (
                      <Link to={`/movies/${m.id}`} className="hp-btn-sm">Xem chi tiết</Link>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {comingSoon.length > 0 && (
        <section className="hp-section">
          <div className="hp-section-head">
            <h2 className="hp-heading">Phim Sắp Chiếu</h2>
            <Link to="/movies?status=soon" className="hp-more">
              Xem tất cả ({comingSoon.length}) <ChevronRight size={16} />
            </Link>
          </div>
          <MovieRow
            movies={comingSoon}
            label="Phim sắp chiếu"
            moreLink="/movies?status=soon"
            onBookTicket={(m) => onOpenBooking({ movie: m })}
          />
        </section>
      )}

      <section className="hp-promo">
        <div className="hp-promo-icon"><Gift size={30} /></div>
        <div className="hp-promo-text">
          <h3>Ưu đãi thành viên CGV Cinema</h3>
          <p>Mã giảm giá theo hạng thành viên, áp dụng ngay khi đặt vé trực tuyến.</p>
        </div>
        <Link to="/promotions" className="hp-btn hp-btn-red">
          Nhận ưu đãi ngay <ArrowRight size={16} />
        </Link>
      </section>

      <TrailerModal
        isOpen={!!heroTrailer}
        onClose={() => setHeroTrailer(null)}
        trailerUrl={heroTrailer?.trailerYoutubeUrl}
        title={heroTrailer?.title}
      />
      <TrailerModal
        isOpen={!!spotTrailer}
        onClose={() => setSpotTrailer(null)}
        trailerUrl={spotTrailer?.trailerYoutubeUrl}
        title={spotTrailer?.title}
      />
    </div>
  );
}
