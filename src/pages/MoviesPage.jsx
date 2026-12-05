import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Film, RotateCcw, X, SlidersHorizontal, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import MovieCard from '../components/MovieCard';
import { MOVIES } from '../data/mockData';
import { ApiService } from '../services/api';
import '../styles/movies-v2.css';

const AGE_RATINGS = [
  { code: 'P', label: 'P', name: 'Mọi lứa tuổi', chipClass: 'age-p' },
  { code: 'K', label: 'K', name: 'Dưới 13 có người lớn đi kèm', chipClass: 'age-k' },
  { code: 'T13', label: 'T13', name: 'Từ 13 tuổi', chipClass: 'age-t13' },
  { code: 'T16', label: 'T16', name: 'Từ 16 tuổi', chipClass: 'age-t16' },
  { code: 'T18', label: 'T18', name: 'Từ 18 tuổi', chipClass: 'age-t18' },
];

const SORTS = [
  { id: 'newest', label: 'Mới nhất' },
  { id: 'duration-desc', label: 'Thời lượng dài nhất' },
  { id: 'duration-asc', label: 'Thời lượng ngắn nhất' },
];

const STATUS_PARAM = { NOW_SHOWING: 'now', COMING_SOON: 'soon', ALL: 'all' };
const PAGE_SIZE = 12;

const genresOf = (m) => (Array.isArray(m.genre) ? m.genre : (m.genre ? [m.genre] : []));
const normGenre = (g) => String(g).trim().toLocaleLowerCase('vi');
// Viết hoa chữ cái đầu mỗi từ để hiển thị thống nhất ("hành động" -> "Hành Động")
const titleCase = (g) => String(g).trim().toLocaleLowerCase('vi').replace(/(^|\s)(\S)/g, (_, s, c) => s + c.toLocaleUpperCase('vi'));

export default function MoviesPage({ onOpenBooking }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQ = searchParams.get('q') || '';
  const statusParam = searchParams.get('status');
  const activeTab = statusParam === 'soon' ? 'COMING_SOON'
    : statusParam === 'now' ? 'NOW_SHOWING'
      : statusParam === 'all' || searchQ ? 'ALL'
        : 'NOW_SHOWING';

  const [movieList, setMovieList] = useState(import.meta.env.VITE_ENABLE_MOCK_FALLBACK === 'true' ? MOVIES : []);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [selectedGenres, setSelectedGenres] = useState([]);
  const [selectedCountry, setSelectedCountry] = useState('ALL');
  const [selectedAge, setSelectedAge] = useState('ALL');
  const [sortBy, setSortBy] = useState('newest');
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadMovies = () => {
      (searchQ ? ApiService.searchMovies(searchQ) : ApiService.getMovies()).then(res => {
        if (active && Array.isArray(res)) setMovieList(res);
      }).catch(e => console.warn('Could not load movies in MoviesPage:', e.message))
        .finally(() => { if (active) setIsLoading(false); });
    };
    setIsLoading(true);
    loadMovies();

    window.addEventListener('cgv_realtime_movie_updated', loadMovies);
    return () => {
      active = false;
      window.removeEventListener('cgv_realtime_movie_updated', loadMovies);
    };
  }, [searchQ]);

  // Khoá cuộn nền khi mở bộ lọc trên mobile
  useEffect(() => {
    if (!mobileFilterOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [mobileFilterOpen]);

  const setTab = (tab) => {
    const next = new URLSearchParams(searchParams);
    next.set('status', STATUS_PARAM[tab]);
    setSearchParams(next);
  };

  const counts = useMemo(() => ({
    NOW_SHOWING: movieList.filter(m => m.showingStatus === 'NOW_SHOWING').length,
    COMING_SOON: movieList.filter(m => m.showingStatus === 'COMING_SOON').length,
    ALL: movieList.length,
  }), [movieList]);

  // Thể loại và quốc gia lấy từ chính dữ liệu phim (không dùng danh sách cố định)
  const genreOptions = useMemo(() => {
    const map = new Map();
    movieList.forEach(m => genresOf(m).forEach(g => {
      const key = normGenre(g);
      if (!key) return;
      const item = map.get(key) || { key, label: titleCase(g), count: 0 };
      item.count += 1;
      map.set(key, item);
    }));
    return [...map.values()].sort((a, b) => a.label.localeCompare(b.label, 'vi'));
  }, [movieList]);

  const countryOptions = useMemo(() => {
    const set = new Set(movieList.map(m => m.country).filter(Boolean));
    return [...set].sort((a, b) => a.localeCompare(b, 'vi'));
  }, [movieList]);

  const toggleGenre = (key) => {
    setSelectedGenres(prev => (prev.includes(key) ? prev.filter(g => g !== key) : [...prev, key]));
  };

  const clearAllFilters = () => {
    setSelectedGenres([]);
    setSelectedCountry('ALL');
    setSelectedAge('ALL');
    if (searchQ) {
      const next = new URLSearchParams(searchParams);
      next.delete('q');
      setSearchParams(next);
    }
  };

  const hasActiveFilters = selectedGenres.length > 0 || selectedCountry !== 'ALL' || selectedAge !== 'ALL' || Boolean(searchQ);
  const activeFilterCount = selectedGenres.length + (selectedCountry !== 'ALL' ? 1 : 0) + (selectedAge !== 'ALL' ? 1 : 0);

  const filteredMovies = useMemo(() => {
    return movieList.filter(m => {
      if (activeTab !== 'ALL' && m.showingStatus !== activeTab) return false;
      if (selectedGenres.length > 0) {
        const keys = genresOf(m).map(normGenre);
        if (!selectedGenres.some(g => keys.includes(g))) return false;
      }
      if (selectedCountry !== 'ALL' && m.country !== selectedCountry) return false;
      if (selectedAge !== 'ALL' && String(m.ageRating || '').toUpperCase() !== selectedAge) return false;
      return true;
    }).sort((a, b) => {
      if (sortBy === 'duration-desc') return (b.durationMinutes || b.duration || 0) - (a.durationMinutes || a.duration || 0);
      if (sortBy === 'duration-asc') return (a.durationMinutes || a.duration || 0) - (b.durationMinutes || b.duration || 0);
      if (searchQ) return 0; // giữ thứ tự liên quan từ Elasticsearch
      return String(b.releaseDate || '').localeCompare(String(a.releaseDate || ''));
    });
  }, [movieList, activeTab, selectedGenres, selectedCountry, selectedAge, sortBy, searchQ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQ, activeTab, selectedGenres, selectedCountry, selectedAge, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredMovies.length / PAGE_SIZE));
  const paginatedMovies = filteredMovies.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const goPage = (p) => {
    setCurrentPage(Math.min(totalPages, Math.max(1, p)));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const genreLabel = (key) => genreOptions.find(g => g.key === key)?.label || key;

  return (
    <div className="mv-page">
      <header className="mv-head">
        <div>
          <h1 className="mv-title">{searchQ ? 'Kết quả tìm kiếm' : 'Phim'}</h1>
          {searchQ && (
            <p className="mv-query">
              <Search size={15} /> Từ khoá "<strong>{searchQ}</strong>"
            </p>
          )}
        </div>

        <div className="mv-tabs" role="tablist" aria-label="Trạng thái phim">
          {[
            { id: 'NOW_SHOWING', label: 'Đang chiếu' },
            { id: 'COMING_SOON', label: 'Sắp chiếu' },
            { id: 'ALL', label: 'Tất cả' },
          ].map(t => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              className={`mv-tab ${activeTab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label} <span className="mv-tab-count">{counts[t.id]}</span>
            </button>
          ))}
        </div>
      </header>

      <div className="mv-layout">
        {mobileFilterOpen && <div className="mv-filter-backdrop" onClick={() => setMobileFilterOpen(false)} />}

        <aside className={`mv-filters ${mobileFilterOpen ? 'is-open' : ''}`} aria-label="Bộ lọc phim">
          <div className="mv-filters-head">
            <strong><SlidersHorizontal size={16} /> Bộ lọc</strong>
            {activeFilterCount > 0 && (
              <button type="button" className="mv-link" onClick={clearAllFilters}>Xoá tất cả</button>
            )}
            <button type="button" className="mv-filters-close" onClick={() => setMobileFilterOpen(false)} aria-label="Đóng bộ lọc">
              <X size={18} />
            </button>
          </div>

          <section className="mv-fgroup">
            <h3 className="mv-ftitle">Sắp xếp</h3>
            <div className="mv-sort">
              {SORTS.map(s => (
                <label key={s.id} className={`mv-radio ${sortBy === s.id ? 'active' : ''}`}>
                  <input type="radio" name="sort" checked={sortBy === s.id} onChange={() => setSortBy(s.id)} />
                  <span>{s.label}</span>
                </label>
              ))}
            </div>
          </section>

          <section className="mv-fgroup">
            <h3 className="mv-ftitle">Độ tuổi</h3>
            <div className="mv-chips">
              <button type="button" className={`mv-chip ${selectedAge === 'ALL' ? 'active' : ''}`} onClick={() => setSelectedAge('ALL')}>
                Tất cả
              </button>
              {AGE_RATINGS.map(a => (
                <button
                  key={a.code}
                  type="button"
                  title={a.name}
                  className={`mv-chip ${selectedAge === a.code ? 'active' : ''}`}
                  onClick={() => setSelectedAge(a.code)}
                >
                  <span className={`mv-age-dot ${a.chipClass}`} /> {a.label}
                </button>
              ))}
            </div>
          </section>

          {genreOptions.length > 0 && (
            <section className="mv-fgroup">
              <h3 className="mv-ftitle">Thể loại</h3>
              <div className="mv-checks">
                {genreOptions.map(g => (
                  <label key={g.key} className="mv-check">
                    <input type="checkbox" checked={selectedGenres.includes(g.key)} onChange={() => toggleGenre(g.key)} />
                    <span className="mv-check-box" aria-hidden="true" />
                    <span className="mv-check-label">{g.label}</span>
                    <span className="mv-check-count">{g.count}</span>
                  </label>
                ))}
              </div>
            </section>
          )}

          {countryOptions.length > 0 && (
            <section className="mv-fgroup">
              <h3 className="mv-ftitle">Quốc gia</h3>
              <div className="mv-chips">
                <button type="button" className={`mv-chip ${selectedCountry === 'ALL' ? 'active' : ''}`} onClick={() => setSelectedCountry('ALL')}>
                  Tất cả
                </button>
                {countryOptions.map(c => (
                  <button key={c} type="button" className={`mv-chip ${selectedCountry === c ? 'active' : ''}`} onClick={() => setSelectedCountry(c)}>
                    {c}
                  </button>
                ))}
              </div>
            </section>
          )}

          <button type="button" className="mv-apply" onClick={() => setMobileFilterOpen(false)}>
            Xem {filteredMovies.length} phim
          </button>
        </aside>

        <main className="mv-main">
          <div className="mv-toolbar">
            <span className="mv-count"><strong>{filteredMovies.length}</strong> phim</span>

            {hasActiveFilters && (
              <div className="mv-active">
                {searchQ && (
                  <span className="mv-active-chip">
                    "{searchQ}"
                    <button type="button" onClick={() => { const n = new URLSearchParams(searchParams); n.delete('q'); setSearchParams(n); }} aria-label="Bỏ từ khoá">
                      <X size={12} />
                    </button>
                  </span>
                )}
                {selectedAge !== 'ALL' && (
                  <span className="mv-active-chip">
                    {selectedAge}
                    <button type="button" onClick={() => setSelectedAge('ALL')} aria-label="Bỏ lọc độ tuổi"><X size={12} /></button>
                  </span>
                )}
                {selectedCountry !== 'ALL' && (
                  <span className="mv-active-chip">
                    {selectedCountry}
                    <button type="button" onClick={() => setSelectedCountry('ALL')} aria-label="Bỏ lọc quốc gia"><X size={12} /></button>
                  </span>
                )}
                {selectedGenres.map(g => (
                  <span key={g} className="mv-active-chip">
                    {genreLabel(g)}
                    <button type="button" onClick={() => toggleGenre(g)} aria-label={`Bỏ lọc ${genreLabel(g)}`}><X size={12} /></button>
                  </span>
                ))}
                <button type="button" className="mv-link" onClick={clearAllFilters}>
                  <RotateCcw size={13} /> Xoá bộ lọc
                </button>
              </div>
            )}

            <button type="button" className="mv-filter-toggle" onClick={() => setMobileFilterOpen(true)}>
              <SlidersHorizontal size={16} /> Bộ lọc{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>
          </div>

          {isLoading && movieList.length === 0 ? (
            <div className="mv-empty"><Film size={40} /><span>Đang tải danh sách phim...</span></div>
          ) : filteredMovies.length === 0 ? (
            <div className="mv-empty">
              <Film size={40} />
              <strong>Không tìm thấy phim phù hợp</strong>
              <span>Thử bỏ bớt bộ lọc hoặc chọn trạng thái khác.</span>
              {hasActiveFilters && (
                <button type="button" className="mv-btn" onClick={clearAllFilters}>Xoá bộ lọc</button>
              )}
            </div>
          ) : (
            <>
              <div className="mv-grid">
                {paginatedMovies.map(movie => (
                  <MovieCard
                    key={movie.id}
                    movie={movie}
                    variant="compact"
                    onBookTicket={(m) => onOpenBooking({ movie: m })}
                  />
                ))}
              </div>

              {totalPages > 1 && (
                <nav className="mv-pager" aria-label="Phân trang">
                  <span className="mv-pager-info">
                    {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredMovies.length)} / {filteredMovies.length} phim
                  </span>
                  <div className="mv-pager-btns">
                    <button type="button" disabled={currentPage <= 1} onClick={() => goPage(currentPage - 1)} aria-label="Trang trước">
                      <ChevronLeft size={16} />
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                      <button
                        key={p}
                        type="button"
                        className={currentPage === p ? 'active' : ''}
                        aria-current={currentPage === p ? 'page' : undefined}
                        onClick={() => goPage(p)}
                      >
                        {p}
                      </button>
                    ))}
                    <button type="button" disabled={currentPage >= totalPages} onClick={() => goPage(currentPage + 1)} aria-label="Trang sau">
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </nav>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
