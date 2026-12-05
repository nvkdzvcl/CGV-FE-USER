import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { X, MapPin, Navigation, Clock, Film, ChevronDown } from 'lucide-react';
import { ApiService } from '../services/api';
import { realtime, REALTIME_EVENTS } from '../services/realtimeService';
import CgvAuraLoader from './CgvAuraLoader';
import ShowtimeCinemaList from './ShowtimeCinemaList';
import { buildDateOptions, formatTimeVN, slotMatches, FORMAT_FILTERS, MODE_FILTERS } from '../utils/schedule';
// schedule-modal.css vẫn được trang Rạp dùng cho các nút suất chiếu cũ
import '../styles/schedule-modal.css';
import '../styles/schedule-modal-v2.css';
import toast from '../services/toastService';

export default function MovieScheduleModal({ movie, onClose, onSelectShowtime }) {
  const dates = useMemo(() => buildDateOptions(14), []);
  const [selectedDate, setSelectedDate] = useState(dates[0].iso);
  const [regions, setRegions] = useState([]);
  const [cinemasMap, setCinemasMap] = useState({});
  const [selectedRegionId, setSelectedRegionId] = useState('all');
  const [isNearMeActive, setIsNearMeActive] = useState(false);
  const [userLocation, setUserLocation] = useState(null);
  const [isLocating, setIsLocating] = useState(false);

  // Bộ lọc suất chiếu: Định dạng (2D/IMAX/4DX) & Hình thức (Phụ đề/Lồng tiếng)
  const [selectedFormat, setSelectedFormat] = useState('ALL');
  const [selectedAudioMode, setSelectedAudioMode] = useState('ALL');

  const [loading, setLoading] = useState(false);
  const [cinemasWithShowtimes, setCinemasWithShowtimes] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');

  // 1. Tải các khu vực thực sự có suất chiếu của phim và thông tin rạp
  useEffect(() => {
    if (!movie?.id) return;

    ApiService.getShowtimes({ movieId: movie.id })
      .then(res => {
        const list = Array.isArray(res) ? res : (res?.data || []);
        const regMap = {};
        list.forEach(st => {
          const c = st.roomResponse?.cinemaResponse;
          const regId = c?.region?.id || c?.regionId;
          const regName = c?.region?.name || c?.regionName;
          if (regId && regName) {
            regMap[regId] = { id: regId, name: regName, slug: c?.region?.slug || `region-${regId}` };
          }
        });
        const activeRegions = Object.values(regMap);
        if (activeRegions.length > 0) setRegions(activeRegions);
      })
      .catch(() => {});

    ApiService.getCinemas()
      .then(res => {
        const list = Array.isArray(res) ? res : (res?.data || []);
        const map = {};
        list.forEach(c => { map[c.id] = c; });
        setCinemasMap(map);
      })
      .catch(() => {});
  }, [movie?.id]);

  // Nếu khu vực đang chọn không còn trong danh sách khả dụng thì quay về 'all'
  useEffect(() => {
    if (selectedRegionId !== 'all' && regions.length > 0) {
      const exists = regions.some(r => String(r.id) === String(selectedRegionId));
      if (!exists) setSelectedRegionId('all');
    }
  }, [regions, selectedRegionId]);

  // Đóng bằng phím Esc
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // 2. Tải lịch chiếu theo phim
  const fetchShowtimes = useCallback(async () => {
    if (!movie?.id) return;
    setLoading(true);
    setErrorMsg('');

    try {
      const scheduleRes = await ApiService.getMovieSchedule(movie.id, {
        date: selectedDate,
        regionId: (!isNearMeActive && selectedRegionId !== 'all') ? selectedRegionId : null,
        lat: (isNearMeActive && userLocation) ? userLocation.lat : null,
        lon: (isNearMeActive && userLocation) ? userLocation.lon : null,
        radiusKm: 35
      });

      if (scheduleRes) {
        if (Array.isArray(scheduleRes.availableRegions) && scheduleRes.availableRegions.length > 0) {
          setRegions(scheduleRes.availableRegions);
        }

        if (Array.isArray(scheduleRes.cinemas)) {
          const enriched = scheduleRes.cinemas.map(c => ({
            cinemaId: c.cinemaId,
            cinemaName: c.cinemaName,
            address: c.address || cinemasMap[c.cinemaId]?.address || '',
            regionId: c.regionId,
            regionName: c.regionName,
            distanceInKm: c.distanceInKm,
            showtimes: (c.showtimes || [])
              .filter(st => st.status !== 'CANCELLED' && st.status !== 'CLOSED' && st.roomStatus !== 'MAINTENANCE')
              .map(st => ({ ...st, id: st.showtimeId }))
          })).filter(c => c.showtimes.length > 0);
          if (isNearMeActive) enriched.sort((a, b) => (a.distanceInKm ?? 1e9) - (b.distanceInKm ?? 1e9));
          setCinemasWithShowtimes(enriched);
          return;
        }
      }

      // Dự phòng: gọi getShowtimes và nhóm theo cụm rạp
      const allShowtimes = await ApiService.getShowtimes({ movieId: movie.id, date: selectedDate });
      const showtimeList = Array.isArray(allShowtimes) ? allShowtimes : (allShowtimes?.data || []);

      const cinemaGroups = {};
      showtimeList.forEach(st => {
        // Bỏ phòng bảo trì, rạp ngừng hoạt động hoặc suất đã huỷ
        const rStatus = st.roomResponse?.status || st.roomStatus;
        const cStatus = st.roomResponse?.cinemaResponse?.status || cinemasMap[st.roomResponse?.cinemaResponse?.id || st.cinemaId]?.status;
        if (rStatus === 'MAINTENANCE' || st.status === 'CANCELLED' || st.status === 'CLOSED') return;
        if (cStatus && cStatus !== 'ACTIVE') return;

        const cId = st.roomResponse?.cinemaResponse?.id || st.cinemaId;
        if (!cId) return;
        const cInfo = st.roomResponse?.cinemaResponse;
        const cinemaObj = cinemasMap[cId];
        if (!cinemaGroups[cId]) {
          cinemaGroups[cId] = {
            cinemaId: cId,
            cinemaName: cInfo?.name || st.cinemaName || cinemaObj?.name || 'CGV Cinema',
            address: cInfo?.address || cinemaObj?.address || '',
            regionId: cInfo?.regionId || cinemaObj?.regionId,
            showtimes: []
          };
        }
        cinemaGroups[cId].showtimes.push({
          showtimeId: st.id,
          id: st.id,
          roomId: st.roomResponse?.id || st.roomId,
          roomName: st.roomResponse?.name || st.roomName,
          startTime: st.startTime,
          endTime: st.endTime,
          format: st.format || st.roomResponse?.format,
          viewingMode: st.viewingMode,
          language: st.language,
          subtitleLanguage: st.subtitleLanguage,
          basePrice: st.basePrice,
          availableSeats: st.availableSeats
        });
      });

      let grouped = Object.values(cinemaGroups);
      if (selectedRegionId !== 'all') {
        grouped = grouped.filter(c => String(c.regionId) === String(selectedRegionId));
      }
      setCinemasWithShowtimes(grouped);
    } catch (err) {
      console.error('Lỗi khi tải lịch chiếu:', err);
      setErrorMsg('Không thể tải lịch chiếu cho ngày đã chọn.');
    } finally {
      setLoading(false);
    }
  }, [movie, selectedDate, isNearMeActive, userLocation, selectedRegionId, cinemasMap]);

  useEffect(() => {
    fetchShowtimes();
  }, [fetchShowtimes]);

  // Realtime: cập nhật lịch chiếu khi admin đổi trạng thái phòng / rạp / suất chiếu
  useEffect(() => {
    const unsubscribe = realtime.subscribe((event) => {
      if (
        event?.type === REALTIME_EVENTS.ROOM_STATUS_CHANGED ||
        event?.type === REALTIME_EVENTS.CINEMA_STATUS_CHANGED ||
        event?.type === REALTIME_EVENTS.SHOWTIME_CHANGED
      ) {
        fetchShowtimes();
      }
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [fetchShowtimes]);

  // Bật/tắt "Rạp gần tôi"
  const handleToggleNearMe = () => {
    if (isNearMeActive) {
      setIsNearMeActive(false);
      return;
    }
    if (!navigator.geolocation) {
      toast.warning('Trình duyệt của bạn không hỗ trợ định vị.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setIsNearMeActive(true);
        setSelectedRegionId('all');
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
        toast.warning('Không lấy được vị trí. Hãy cho phép truy cập vị trí hoặc chọn khu vực.');
      },
      { timeout: 8000 }
    );
  };

  const visibleCinemas = useMemo(() => {
    return cinemasWithShowtimes
      .map(c => ({ ...c, showtimes: (c.showtimes || []).filter(st => slotMatches(st, selectedFormat, selectedAudioMode)) }))
      .filter(c => c.showtimes.length > 0);
  }, [cinemasWithShowtimes, selectedFormat, selectedAudioMode]);

  const selectedDateObj = dates.find(d => d.iso === selectedDate) || dates[0];
  const hasFilter = selectedFormat !== 'ALL' || selectedAudioMode !== 'ALL';
  const duration = movie.durationMinutes || movie.duration;

  const handleSelect = (cinema, slot) => {
    onSelectShowtime({
      movie,
      cinema: {
        id: cinema.cinemaId || cinema.id,
        name: cinema.cinemaName || cinema.name,
        address: cinema.address
      },
      showtime: slot,
      showtimeId: slot.showtimeId || slot.id,
      roomId: slot.roomId,
      date: selectedDate,
      timeSlot: formatTimeVN(slot.startTime)
    });
  };

  return (
    <div className="sm-backdrop" onClick={onClose}>
      <div className="sm-modal" role="dialog" aria-modal="true" aria-label={`Lịch chiếu ${movie.title}`} onClick={e => e.stopPropagation()}>
        <header className="sm-head">
          {movie.posterUrl ? (
            <img src={movie.posterUrl} alt="" className="sm-poster" />
          ) : (
            <span className="sm-poster sm-poster-empty"><Film size={20} /></span>
          )}
          <div className="sm-head-info">
            <div className="sm-title-row">
              {movie.ageRating && (
                <span className={`sm-age age-${movie.ageRating.toLowerCase()}`}>{movie.ageRating}</span>
              )}
              <h3 className="sm-title">{movie.title}</h3>
            </div>
            <div className="sm-meta">
              {duration && <span><Clock size={13} /> {duration} phút</span>}
              {movie.language && <span>{movie.language}</span>}
              {movie.subtitle && <span>Phụ đề {movie.subtitle}</span>}
            </div>
          </div>
          <button type="button" className="sm-close" onClick={onClose} aria-label="Đóng">
            <X size={20} />
          </button>
        </header>

        <div className="sm-body">
          <div className="sm-section-label">Chọn ngày chiếu</div>
          <div className="stl-dates" role="tablist" aria-label="Chọn ngày chiếu">
            {dates.map(d => (
              <button
                key={d.iso}
                type="button"
                role="tab"
                aria-selected={selectedDate === d.iso}
                className={`stl-date ${selectedDate === d.iso ? 'active' : ''}`}
                onClick={() => setSelectedDate(d.iso)}
              >
                <span className="stl-date-name">{d.shortName}</span>
                <span className="stl-date-day">{d.day}</span>
                <span className="stl-date-month">Th{d.month}</span>
              </button>
            ))}
          </div>

          <div className="sm-toolbar">
            <button
              type="button"
              className={`sm-near ${isNearMeActive ? 'active' : ''}`}
              onClick={handleToggleNearMe}
              disabled={isLocating}
            >
              <Navigation size={14} />
              {isLocating ? 'Đang định vị...' : 'Rạp gần tôi'}
            </button>

            <label className="sm-select">
              <MapPin size={14} />
              <select
                value={isNearMeActive ? 'all' : String(selectedRegionId)}
                onChange={(e) => { setIsNearMeActive(false); setSelectedRegionId(e.target.value); }}
                aria-label="Khu vực"
              >
                <option value="all">Toàn quốc</option>
                {regions.map(r => <option key={r.id} value={String(r.id)}>{r.name}</option>)}
              </select>
              <ChevronDown size={14} className="sm-select-caret" />
            </label>
          </div>

          <div className="stl-filters">
            <div className="stl-filter">
              <span className="stl-filter-label">Định dạng</span>
              {FORMAT_FILTERS.map(fmt => (
                <button
                  key={fmt}
                  type="button"
                  className={`stl-chip ${selectedFormat === fmt ? 'active' : ''}`}
                  onClick={() => setSelectedFormat(fmt)}
                >
                  {fmt === 'ALL' ? 'Tất cả' : fmt}
                </button>
              ))}
            </div>
            <div className="stl-filter">
              <span className="stl-filter-label">Hình thức</span>
              {MODE_FILTERS.map(mode => (
                <button
                  key={mode.id}
                  type="button"
                  className={`stl-chip ${selectedAudioMode === mode.id ? 'active' : ''}`}
                  onClick={() => setSelectedAudioMode(mode.id)}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="sm-empty"><CgvAuraLoader size="md" text="Đang tải suất chiếu..." /></div>
          ) : errorMsg ? (
            <div className="sm-empty"><p className="sm-error">{errorMsg}</p></div>
          ) : cinemasWithShowtimes.length === 0 ? (
            <div className="sm-empty">
              <Clock size={34} />
              <strong>Không có suất chiếu {selectedDateObj.dayName.toLowerCase()} ({selectedDateObj.day}/{selectedDateObj.month})</strong>
              <span>Hãy chọn ngày khác{isNearMeActive || selectedRegionId !== 'all' ? ' hoặc mở rộng khu vực' : ''}.</span>
            </div>
          ) : visibleCinemas.length === 0 ? (
            <div className="sm-empty">
              <Clock size={34} />
              <strong>Không có suất chiếu phù hợp bộ lọc</strong>
              {hasFilter && (
                <button type="button" className="sm-reset" onClick={() => { setSelectedFormat('ALL'); setSelectedAudioMode('ALL'); }}>
                  Bỏ bộ lọc
                </button>
              )}
            </div>
          ) : (
            <ShowtimeCinemaList cinemas={visibleCinemas} onSelect={handleSelect} />
          )}
        </div>
      </div>
    </div>
  );
}
