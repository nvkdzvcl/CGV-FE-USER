import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, ArrowRight } from "lucide-react";
import MovieCard from "./MovieCard";
import "../styles/movie-row.css";

// Băng chuyền ngang cho trang chủ: hiện tối đa `limit` phim, cuộn bằng nút ‹ › (máy tính) hoặc vuốt (điện thoại);
// còn phim thì thêm ô "Xem tất cả" ở cuối để sang trang danh sách.
export default function MovieRow({ movies, label, moreLink, limit = 12, onBookTicket }) {
  const trackRef = useRef(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);

  const items = movies.slice(0, limit);
  const hasMore = movies.length > items.length;

  const updateEdges = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 4);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return undefined;
    updateEdges();
    el.addEventListener("scroll", updateEdges, { passive: true });
    window.addEventListener("resize", updateEdges);
    return () => {
      el.removeEventListener("scroll", updateEdges);
      window.removeEventListener("resize", updateEdges);
    };
  }, [updateEdges, items.length, hasMore]);

  // Mỗi lần bấm cuộn đúng một "trang" (bề rộng khung); scroll-snap căn lại đầu thẻ
  const scrollPage = (dir) => {
    const el = trackRef.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth, behavior: "smooth" });
  };

  if (items.length === 0) return null;

  return (
    <div className="mrow" role="region" aria-roledescription="carousel" aria-label={label}>
      <button
        type="button"
        className="mrow-arrow prev"
        onClick={() => scrollPage(-1)}
        disabled={atStart}
        aria-label={`${label}: phim trước`}
      >
        <ChevronLeft size={22} />
      </button>

      <ul className="mrow-track" ref={trackRef}>
        {items.map((movie) => (
          <li key={movie.id} className="mrow-item">
            <MovieCard movie={movie} onBookTicket={onBookTicket} />
          </li>
        ))}
        {hasMore && moreLink && (
          <li className="mrow-item">
            <Link to={moreLink} className="mrow-more">
              <span className="mrow-more-icon"><ArrowRight size={22} /></span>
              <span className="mrow-more-text">Xem tất cả</span>
              <span className="mrow-more-count">{movies.length} phim</span>
            </Link>
          </li>
        )}
      </ul>

      <button
        type="button"
        className="mrow-arrow next"
        onClick={() => scrollPage(1)}
        disabled={atEnd}
        aria-label={`${label}: phim tiếp theo`}
      >
        <ChevronRight size={22} />
      </button>
    </div>
  );
}
