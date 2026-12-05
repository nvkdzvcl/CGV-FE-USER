import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  MapPin,
  Navigation,
  Clock,
  Film,
  LocateFixed,
  Search,
  X,
  Phone,
  Sparkles,
  Volume2,
  Sofa,
  Car,
  UtensilsCrossed,
  Smartphone,
} from 'lucide-react';
import CgvAuraLoader from '../components/CgvAuraLoader';
import { SlotGroups } from '../components/ShowtimeCinemaList';
import { CINEMAS, REGIONS } from '../data/mockData';
import { ApiService } from '../services/api';
import { AMENITY_OPTIONS, getCinemaAmenities, amenityLabel } from '../utils/amenities';
import { buildDateOptions, normalizeFormat, viewingModeLabel, formatTimeVN } from '../utils/schedule';
import toast from '../services/toastService';
import '../styles/cinemas-v2.css';

const USE_MOCK = import.meta.env.VITE_ENABLE_MOCK_FALLBACK === 'true';

const AMENITY_ICONS = {
  IMAX: Film,
  '4D': Sparkles,
  DOLBY_ATMOS: Volume2,
  SWEETBOX: Sofa,
  PARKING: Car,
  FOOD_COURT: UtensilsCrossed,
  ONLINE_BOOKING: Smartphone,
};

const isHcmRegion = (name) => /hồ chí minh|hcm/i.test(String(name || ''));
const regionOf = (c) => c?.regionId ?? c?.region?.id;
const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

function distanceText(c) {
  if (typeof c?.distance === 'number') return `${c.distance.toFixed(1)} km`;
  if (c?.distanceInKm != null) return `${Number(c.distanceInKm).toFixed(1)} km`;
  return '';
}

function AmenityTag({ value }) {
  const Icon = AMENITY_ICONS[value] || Sparkles;
  return <span className="cn-amenity"><Icon size={13} /> {amenityLabel(value)}</span>;
}

export default function CinemasPage({ onOpenBooking }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const idParam = searchParams.get('id');

  const dateOptions = useMemo(() => buildDateOptions(7), []);
  const [activeDate, setActiveDate] = useState(dateOptions[0]);

  // Chỉ dùng dữ liệu mẫu khi bật VITE_ENABLE_MOCK_FALLBACK; mặc định lấy hoàn toàn từ API
  const [cinemas, setCinemas] = useState(USE_MOCK ? CINEMAS : []);
  const [regions, setRegions] = useState(USE_MOCK ? REGIONS : []);
  // null = chưa chọn: sau khi tải khu vực sẽ mặc định TP.HCM (tìm theo tên, không phụ thuộc id)
  const [selectedRegionId, setSelectedRegionId] = useState(null);
  const [selectedCinema, setSelectedCinema] = useState(USE_MOCK ? CINEMAS[0] : null);

  // Rỗng = không lọc; chọn tiện ích nào thì rạp phải có đủ các tiện ích đó
  const [selectedFacilities, setSelectedFacilities] = useState([]);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [isNearbyActive, setIsNearbyActive] = useState(false);

  const [scheduleData, setScheduleData] = useState(null);
  const [isLoadingSchedule, setIsLoadingSchedule] = useState(false);
  const handledIdRef = useRef(null);

  // 1. Tải danh sách rạp & khu vực
  const loadCinemas = () => {
    ApiService.getCinemas().then(res => {
      const list = Array.isArray(res) ? res : (res?.data || []);
      if (list.length > 0) {
        setCinemas(list);
        setSelectedCinema(prev => {
          const updated = prev && list.find(c => c.id === prev.id);
          if (updated) return updated;
          return list.find(c => isHcmRegion(c.regionName || c.region?.name)) || list[0];
        });
      }
    }).catch(e => console.warn('Using fallback cinemas:', e.message));
  };

  useEffect(() => {
    loadCinemas();

    ApiService.getRegions().then(res => {
      const list = Array.isArray(res) ? res : (res?.data || []);
      if (list.length > 0) {
        setRegions(list);
        setSelectedRegionId(prev => prev ?? (list.find(r => isHcmRegion(r.name))?.id ?? 'all'));
      }
    }).catch(e => console.warn('Using fallback regions:', e.message));

    window.addEventListener('cgv_realtime_cinema_updated', loadCinemas);
    window.addEventListener('cgv_realtime_showtime_updated', loadCinemas);
    return () => {
      window.removeEventListener('cgv_realtime_cinema_updated', loadCinemas);
      window.removeEventListener('cgv_realtime_showtime_updated', loadCinemas);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ?id=<cinemaId> (VD: từ ô tìm kiếm trên thanh điều hướng): chọn rạp đó và chuyển sang khu vực của rạp
  useEffect(() => {
    if (!idParam || handledIdRef.current === idParam || cinemas.length === 0) return;
    const target = cinemas.find(c => String(c.id) === idParam);
    if (!target) return;
    handledIdRef.current = idParam;
    setSelectedCinema(target);
    setIsNearbyActive(false);
    setSearchKeyword('');
    setSelectedRegionId(regionOf(target) ?? 'all');
  }, [idParam, cinemas]);

  // 2. Lịch chiếu của rạp đang chọn theo ngày
  useEffect(() => {
    if (!selectedCinema?.id) return undefined;
    let isMounted = true;
    setIsLoadingSchedule(true);
    ApiService.getCinemaSchedules(selectedCinema.id, activeDate.iso)
      .then((res) => { if (isMounted) setScheduleData(res || null); })
      .catch((err) => {
        console.warn('Failed to load cinema schedule:', err);
        if (isMounted) setScheduleData(null);
      })
      .finally(() => { if (isMounted) setIsLoadingSchedule(false); });
    return () => { isMounted = false; };
  }, [selectedCinema?.id, activeDate.iso]);

  const selectCinema = (cinema, { scroll = false } = {}) => {
    setSelectedCinema(cinema);
    handledIdRef.current = String(cinema.id);
    const next = new URLSearchParams(searchParams);
    next.set('id', cinema.id);
    setSearchParams(next, { replace: true });
    if (scroll && window.innerWidth <= 960) {
      document.getElementById('cn-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleToggleFacility = (fac) => {
    setSelectedFacilities(prev => (prev.includes(fac) ? prev.filter(f => f !== fac) : [...prev, fac]));
  };

  const handleSelectRegion = (regionId) => {
    setIsNearbyActive(false);
    setSelectedRegionId(regionId);
    if (regionId !== 'all' && selectedCinema && String(regionOf(selectedCinema)) !== String(regionId)) {
      const inRegion = cinemas.find(c => String(regionOf(c)) === String(regionId));
      if (inRegion) selectCinema(inRegion);
    }
  };

  // Tìm rạp gần tôi
  const handleFindNearby = () => {
    if (isNearbyActive) {
      setIsNearbyActive(false);
      loadCinemas();
      return;
    }
    if (!navigator.geolocation) {
      toast.warning('Trình duyệt của bạn không hỗ trợ định vị.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const nearby = await ApiService.getCinemasNearby(latitude, longitude);
          if (Array.isArray(nearby) && nearby.length > 0) {
            setCinemas(nearby);
            selectCinema(nearby[0]);
            setIsNearbyActive(true);
          } else {
            toast.info('Không có rạp nào trong bán kính 25 km quanh bạn.');
          }
        } catch (err) {
          console.warn('GPS Nearby API call failed:', err);
          toast.error('Không tìm được rạp gần bạn lúc này.');
        } finally {
          setIsLocating(false);
        }
      },
      () => {
        setIsLocating(false);
        toast.error('Không thể lấy vị trí hiện tại. Vui lòng cho phép truy cập vị trí trong trình duyệt.');
      },
      { timeout: 10000 }
    );
  };

  const regionCounts = useMemo(() => {
    const map = {};
    cinemas.forEach(c => { const r = regionOf(c); if (r != null) map[r] = (map[r] || 0) + 1; });
    return map;
  }, [cinemas]);

  const filteredCinemas = useMemo(() => {
    let list = [...cinemas];
    if (searchKeyword.trim()) {
      const q = fold(searchKeyword.trim());
      list = list.filter(c => fold(`${c.name} ${c.address} ${c.city || ''}`).includes(q));
    }
    if (!isNearbyActive && selectedRegionId != null && selectedRegionId !== 'all') {
      list = list.filter(c => String(regionOf(c)) === String(selectedRegionId));
    }
    if (selectedFacilities.length > 0) {
      list = list.filter(c => {
        const amenities = getCinemaAmenities(c);
        return selectedFacilities.every(value => amenities.includes(value));
      });
    }
    return list;
  }, [cinemas, searchKeyword, isNearbyActive, selectedRegionId, selectedFacilities]);

  // Rạp đang chọn không còn thỏa bộ lọc tiện ích -> chuyển sang rạp phù hợp đầu tiên
  useEffect(() => {
    if (selectedFacilities.length === 0 || filteredCinemas.length === 0) return;
    if (!filteredCinemas.some(c => c.id === selectedCinema?.id)) setSelectedCinema(filteredCinemas[0]);
  }, [selectedFacilities]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSlotClick = (movie, slot) => {
    if (!onOpenBooking) return;
    onOpenBooking({
      movie: {
        id: movie.movieId || movie.id,
        title: movie.movieTitle || movie.title,
        posterUrl: movie.posterUrl,
        durationMinutes: movie.durationMinutes,
        ageRating: movie.ageRating,
        language: movie.language
      },
      cinema: selectedCinema,
      date: activeDate.label,
      dateIso: activeDate.iso,
      timeSlot: formatTimeVN(slot.startTime),
      showtime: slot,
      showtimeId: slot.showtimeId || slot.id,
      roomId: slot.roomId,
      roomName: slot.roomName,
      format: normalizeFormat(slot.format),
      viewingMode: viewingModeLabel(slot),
      basePrice: slot.basePrice
    });
  };

  const cinema = selectedCinema;
  const amenities = useMemo(() => getCinemaAmenities(cinema), [cinema]);
  const hasCoords = cinema?.latitude != null && cinema?.longitude != null;
  const lat = Number(cinema?.latitude);
  const lon = Number(cinema?.longitude);
  const mapSrc = hasCoords
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${lon - 0.012},${lat - 0.008},${lon + 0.012},${lat + 0.008}&layer=mapnik&marker=${lat},${lon}`
    : null;
  const directionsHref = hasCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cinema?.address || '')}`;
  const moviesList = scheduleData?.movies || [];

  return (
    <div className="cn-page">
      <header className="cn-head">
        <div>
          <h1 className="cn-title">Rạp chiếu</h1>
          <p className="cn-sub">{cinemas.length} cụm rạp CGV · chọn rạp để xem lịch chiếu</p>
        </div>
        <div className="cn-head-tools">
          <label className="cn-search">
            <Search size={16} />
            <input
              type="text"
              value={searchKeyword}
              onChange={e => setSearchKeyword(e.target.value)}
              placeholder="Tìm tên rạp, địa chỉ, quận..."
              aria-label="Tìm rạp"
            />
            {searchKeyword && (
              <button type="button" onClick={() => setSearchKeyword('')} aria-label="Xoá từ khoá"><X size={14} /></button>
            )}
          </label>
          <button
            type="button"
            className={`cn-near ${isNearbyActive ? 'active' : ''}`}
            onClick={handleFindNearby}
            disabled={isLocating}
          >
            <LocateFixed size={16} className={isLocating ? 'spin-animate' : ''} />
            {isLocating ? 'Đang định vị...' : isNearbyActive ? 'Đang xem rạp gần tôi' : 'Rạp gần tôi'}
          </button>
        </div>
      </header>

      <div className="cn-filters">
        <div className="cn-chip-row" role="tablist" aria-label="Khu vực">
          <button
            type="button"
            className={`cn-chip ${!isNearbyActive && (selectedRegionId === 'all' || selectedRegionId == null) ? 'active' : ''}`}
            onClick={() => handleSelectRegion('all')}
          >
            Tất cả <span>{cinemas.length}</span>
          </button>
          {regions.map(r => (
            <button
              key={r.id}
              type="button"
              className={`cn-chip ${!isNearbyActive && String(selectedRegionId) === String(r.id) ? 'active' : ''}`}
              onClick={() => handleSelectRegion(r.id)}
            >
              {r.name} {regionCounts[r.id] ? <span>{regionCounts[r.id]}</span> : null}
            </button>
          ))}
        </div>
        <div className="cn-chip-row cn-amenity-row" aria-label="Tiện ích">
          <span className="cn-filter-label">Tiện ích</span>
          {AMENITY_OPTIONS.map(({ value, label }) => {
            const Icon = AMENITY_ICONS[value] || Sparkles;
            const active = selectedFacilities.includes(value);
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                className={`cn-chip cn-chip-sm ${active ? 'active' : ''}`}
                onClick={() => handleToggleFacility(value)}
              >
                <Icon size={13} /> {label}
              </button>
            );
          })}
          {selectedFacilities.length > 0 && (
            <button type="button" className="cn-link" onClick={() => setSelectedFacilities([])}>Bỏ lọc</button>
          )}
        </div>
      </div>

      <div className="cn-layout">
        {/* Danh sách rạp */}
        <aside className="cn-list" aria-label="Danh sách rạp">
          <div className="cn-list-head">{filteredCinemas.length} rạp{isNearbyActive ? ' gần bạn' : ''}</div>
          {filteredCinemas.length === 0 ? (
            <div className="cn-empty">
              <MapPin size={30} />
              <span>Không có rạp phù hợp bộ lọc hoặc từ khoá.</span>
            </div>
          ) : (
            filteredCinemas.map(c => {
              const dist = distanceText(c);
              const list = getCinemaAmenities(c);
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`cn-item ${cinema?.id === c.id ? 'active' : ''}`}
                  aria-current={cinema?.id === c.id ? 'true' : undefined}
                  onClick={() => selectCinema(c, { scroll: true })}
                >
                  <span className="cn-item-top">
                    <strong>{c.name}</strong>
                    {dist ? <em className="cn-dist">{dist}</em> : c.regionName ? <em>{c.regionName}</em> : null}
                  </span>
                  <span className="cn-item-addr">{c.address}</span>
                  {list.length > 0 && (
                    <span className="cn-item-tags">
                      {list.slice(0, 3).map(v => <span key={v}>{amenityLabel(v)}</span>)}
                      {list.length > 3 && <span>+{list.length - 3}</span>}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </aside>

        {/* Chi tiết rạp + lịch chiếu */}
        <main className="cn-detail" id="cn-detail">
          {!cinema ? (
            <div className="cn-empty cn-empty-lg"><CgvAuraLoader size="md" text="Đang tải danh sách rạp..." /></div>
          ) : (
            <>
              <section className="cn-info">
                <div className="cn-info-main">
                  <h2 className="cn-name">{cinema.name}</h2>
                  <p className="cn-line"><MapPin size={15} /> {cinema.address}</p>
                  <div className="cn-meta">
                    {cinema.openingHours && <span><Clock size={14} /> {cinema.openingHours}</span>}
                    {cinema.phone && <a href={`tel:${cinema.phone.replace(/\s/g, '')}`}><Phone size={14} /> {cinema.phone}</a>}
                    {distanceText(cinema) && <span><Navigation size={14} /> Cách bạn {distanceText(cinema)}</span>}
                  </div>
                  {amenities.length > 0 && (
                    <div className="cn-amenities">
                      {amenities.map(v => <AmenityTag key={v} value={v} />)}
                    </div>
                  )}
                  <div className="cn-actions">
                    <a href={directionsHref} target="_blank" rel="noreferrer" className="cn-btn">
                      <Navigation size={15} /> Chỉ đường
                    </a>
                  </div>
                </div>
                {mapSrc && (
                  <div className="cn-map">
                    <iframe title={`Bản đồ ${cinema.name}`} src={mapSrc} loading="lazy" />
                  </div>
                )}
              </section>

              <section className="cn-schedule">
                <div className="cn-schedule-head">
                  <h3>Lịch chiếu</h3>
                </div>
                <div className="stl-dates" role="tablist" aria-label="Chọn ngày chiếu">
                  {dateOptions.map(d => (
                    <button
                      key={d.iso}
                      type="button"
                      role="tab"
                      aria-selected={activeDate.iso === d.iso}
                      className={`stl-date ${activeDate.iso === d.iso ? 'active' : ''}`}
                      onClick={() => setActiveDate(d)}
                    >
                      <span className="stl-date-name">{d.shortName}</span>
                      <span className="stl-date-day">{d.day}</span>
                      <span className="stl-date-month">Th{d.month}</span>
                    </button>
                  ))}
                </div>

                {isLoadingSchedule ? (
                  <div className="cn-empty cn-empty-lg"><CgvAuraLoader size="md" text="Đang tải lịch chiếu..." /></div>
                ) : moviesList.length === 0 ? (
                  <div className="cn-empty cn-empty-lg">
                    <Film size={34} />
                    <strong>Chưa có suất chiếu {activeDate.dayName.toLowerCase()} ({activeDate.day}/{activeDate.month})</strong>
                    <span>Hãy chọn ngày khác hoặc xem rạp khác.</span>
                    {dateOptions[1] && activeDate.iso === dateOptions[0].iso && (
                      <button type="button" className="cn-btn" onClick={() => setActiveDate(dateOptions[1])}>
                        Xem ngày mai
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="cn-movies">
                    {moviesList.map(movie => {
                      const age = movie.ageRating ? String(movie.ageRating).toUpperCase() : null;
                      return (
                        <article key={movie.movieId} className="cn-movie">
                          <Link to={`/movies/${movie.movieId}`} className="cn-movie-poster">
                            {movie.posterUrl ? <img src={movie.posterUrl} alt={movie.movieTitle} loading="lazy" /> : <Film size={22} />}
                          </Link>
                          <div className="cn-movie-body">
                            <div className="cn-movie-head">
                              {age && <span className={`cn-age age-${age.toLowerCase()}`}>{age}</span>}
                              <Link to={`/movies/${movie.movieId}`} className="cn-movie-title">{movie.movieTitle}</Link>
                            </div>
                            <div className="cn-movie-meta">
                              {movie.durationMinutes && <span><Clock size={13} /> {movie.durationMinutes} phút</span>}
                              {movie.language && <span>{movie.language}</span>}
                            </div>
                            <SlotGroups slots={movie.showtimes} onSelect={(slot) => handleSlotClick(movie, slot)} />
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
