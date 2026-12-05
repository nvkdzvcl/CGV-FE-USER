import React from 'react';
import { MapPin, Navigation } from 'lucide-react';
import { groupSlots, formatTimeVN } from '../utils/schedule';
import '../styles/showtime-list.css';

const LOW_SEATS = 15;

const formatVnd = (value) => `${Number(value).toLocaleString('vi-VN')} đ`;

// Danh sách cụm rạp và suất chiếu (dùng ở trang chi tiết phim và modal Lịch chiếu)
export default function ShowtimeCinemaList({ cinemas, onSelect }) {
  const now = Date.now();

  return (
    <div className="stl">
      {cinemas.map((cinema) => (
        <article key={cinema.cinemaId || cinema.id} className="stl-cinema">
          <header className="stl-head">
            <div className="stl-head-main">
              <h4 className="stl-name">{cinema.cinemaName || cinema.name}</h4>
              {cinema.address && (
                <p className="stl-addr"><MapPin size={13} /> <span>{cinema.address}</span></p>
              )}
            </div>
            {cinema.distanceInKm != null ? (
              <span className="stl-distance"><Navigation size={12} /> {Number(cinema.distanceInKm).toFixed(1)} km</span>
            ) : cinema.regionName ? (
              <span className="stl-region">{cinema.regionName}</span>
            ) : null}
          </header>

          {groupSlots(cinema.slots || cinema.showtimes || []).map((group) => {
            const prices = group.items.map((s) => Number(s.basePrice)).filter((n) => n > 0);
            const minPrice = prices.length ? Math.min(...prices) : null;
            return (
              <div key={group.label} className="stl-group">
                <div className="stl-group-label">
                  <span>{group.label}</span>
                  {minPrice && <span className="stl-price">từ {formatVnd(minPrice)}</span>}
                </div>
                <div className="stl-slots">
                  {group.items.map((slot) => {
                    const started = slot.startTime && new Date(slot.startTime).getTime() <= now;
                    const seats = slot.availableSeats;
                    const soldOut = seats === 0;
                    const disabled = started || soldOut;
                    const low = !disabled && seats != null && seats <= LOW_SEATS;
                    return (
                      <button
                        key={slot.showtimeId || slot.id}
                        type="button"
                        className={`stl-slot ${low ? 'is-low' : ''}`}
                        disabled={disabled}
                        title={slot.roomName || undefined}
                        onClick={() => onSelect(cinema, slot)}
                      >
                        <span className="stl-time">{formatTimeVN(slot.startTime)}</span>
                        {slot.endTime && <span className="stl-end">~ {formatTimeVN(slot.endTime)}</span>}
                        <span className="stl-seats">
                          {started ? 'Đã bắt đầu' : soldOut ? 'Hết vé' : seats != null ? `Còn ${seats} ghế` : 'Còn vé'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </article>
      ))}
    </div>
  );
}
