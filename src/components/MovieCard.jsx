import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Play, Film, Clapperboard } from "lucide-react";
import "../styles/movie-card.css";
import TrailerModal from "./TrailerModal";

const AGE_CONFIG = {
  T18: { label: "T18", className: "age-t18", name: "Phim cấm khán giả dưới 18 tuổi (18+)" },
  T16: { label: "T16", className: "age-t16", name: "Phim cấm khán giả dưới 16 tuổi (16+)" },
  T13: { label: "T13", className: "age-t13", name: "Phim cấm khán giả dưới 13 tuổi (13+)" },
  P: { label: "P", className: "age-p", name: "Phim dành cho mọi độ tuổi" },
  K: { label: "K", className: "age-k", name: "Dưới 13 tuổi có người lớn kèm" },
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

// variant: 'default' (trang chủ) | 'compact' (danh sách phim: Đặt vé + nút trailer)
export default function MovieCard({ movie, onBookTicket, variant = 'default' }) {
  const navigate = useNavigate();
  const [isTrailerModalOpen, setIsTrailerModalOpen] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

  const isNowShowing = movie.showingStatus === "NOW_SHOWING";
  const ageKey = (movie.ageRating || "P").toUpperCase();
  const ageInfo = AGE_CONFIG[ageKey] || { label: ageKey, className: "age-p", name: "Độ tuổi" };

  const handleOpenTrailer = (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (movie.trailerYoutubeUrl) {
      setIsTrailerModalOpen(true);
    } else {
      navigate(`/movies/${movie.id}`);
    }
  };

  const genreText = Array.isArray(movie?.genre)
    ? movie.genre.slice(0, 2).join(", ")
    : (typeof movie?.genre === "string" ? movie.genre : (movie?.genres || ""));

  const duration = movie.durationMinutes || movie.duration;
  const metaText = [genreText, duration ? `${duration} phút` : ''].filter(Boolean).join(' · ');

  return (
    <>
      <article className={`mc ${variant === 'compact' ? 'mc-compact' : ''}`}>
        <Link to={`/movies/${movie.id}`} className="mc-poster" title={`Xem chi tiết phim ${movie.title}`}>
          {movie.posterUrl && !posterFailed ? (
            <img src={movie.posterUrl} alt={movie.title} loading="lazy" onError={() => setPosterFailed(true)} />
          ) : (
            <span className="mc-poster-empty" role="img" aria-label={`Chưa có poster cho ${movie.title}`}>
              <Film size={34} aria-hidden="true" />
              <span>{movie.title}</span>
            </span>
          )}
          {movie.ageRating && (
            <span className={`mc-age ${ageInfo.className}`} title={ageInfo.name}>{ageInfo.label}</span>
          )}
          {variant !== 'compact' && (
            <span className="mc-hover">
              <span className="mc-hover-title">{isNowShowing ? 'Đặt nhanh' : 'Sắp chiếu'}</span>
              <span className="mc-hover-actions">
                {isNowShowing && (
                  <button
                    type="button"
                    className="mc-btn mc-btn-red"
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); onBookTicket?.(movie); }}
                  >
                    Đặt vé
                  </button>
                )}
                <button type="button" className="mc-btn" onClick={handleOpenTrailer}>
                  <Play size={12} fill="currentColor" /> Trailer
                </button>
              </span>
            </span>
          )}
        </Link>

        <div className="mc-body">
          <h4 className="mc-title">
            <Link to={`/movies/${movie.id}`} title={movie.title}>{movie.title}</Link>
          </h4>
          {metaText && <div className="mc-meta">{metaText}</div>}
          {!isNowShowing && movie.releaseDate && (
            <div className="mc-release">Khởi chiếu: {formatVnDate(movie.releaseDate)}</div>
          )}

          {variant === 'compact' ? (
            <div className="mc-actions">
              {isNowShowing ? (
                <button type="button" className="mc-btn mc-btn-red mc-grow" onClick={() => onBookTicket?.(movie)}>Đặt vé</button>
              ) : (
                <Link to={`/movies/${movie.id}`} className="mc-btn mc-grow">Chi tiết</Link>
              )}
              <button type="button" className="mc-btn mc-icon" onClick={handleOpenTrailer} aria-label={`Xem trailer ${movie.title}`}>
                <Clapperboard size={16} />
              </button>
            </div>
          ) : (
            <div className="mc-actions">
              {isNowShowing ? (
                <button type="button" className="mc-btn mc-btn-red mc-grow" onClick={() => onBookTicket?.(movie)}>Đặt vé</button>
              ) : (
                <button type="button" className="mc-btn mc-grow" onClick={handleOpenTrailer}>Trailer</button>
              )}
              <Link to={`/movies/${movie.id}`} className="mc-btn mc-grow">Chi tiết</Link>
            </div>
          )}
        </div>
      </article>

      {/* Xem nhanh trailer */}
      <TrailerModal
        isOpen={isTrailerModalOpen}
        onClose={() => setIsTrailerModalOpen(false)}
        trailerUrl={movie.trailerYoutubeUrl}
        title={movie.title}
      />
    </>
  );
}
