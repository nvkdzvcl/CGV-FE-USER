import React, { useMemo } from 'react';
import { Navigation } from 'lucide-react';
import { getCinemaAmenities, amenityLabel } from '../utils/amenities';

export default function CinemaCard({ cinema, onSelectCinema, isSelected }) {
  const cinemaImg = cinema.image || 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=800&q=80';
  // Chỉ hiển thị tiện ích thật của rạp (không tự điền tiện ích mặc định)
  const facilitiesList = useMemo(() => getCinemaAmenities(cinema).map(amenityLabel), [cinema]);

  const distStr = typeof cinema.distance === 'number'
    ? `${cinema.distance.toFixed(1)} km`
    : (cinema.distanceInKm ? `${Number(cinema.distanceInKm).toFixed(1)} km` : (typeof cinema.distance === 'string' ? (cinema.distance.includes('km') ? cinema.distance : `${cinema.distance} km`) : ''));

  return (
    <div className={`cinema-card ${isSelected ? 'selected' : ''}`}>
      <img src={cinemaImg} alt={cinema.name} className="cinema-card-img" loading="lazy" />
      <div className="cinema-card-body">
        <h4 className="cinema-card-name">{cinema.name}</h4>
        
        <div className="cinema-card-info">
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Navigation size={12} color="var(--primary)" />
            {distStr || cinema.regionName || 'CGV Cinema'}
          </span>
        </div>

        {facilitiesList.length > 0 && (
          <div className="cinema-card-tags">
            {facilitiesList.slice(0, 3).map((f, i) => (
              <span key={i} className="badge-outline">{f}</span>
            ))}
            {facilitiesList.length > 3 && (
              <span className="badge-outline">+{facilitiesList.length - 3}</span>
            )}
          </div>
        )}

        <button
          className="btn-primary"
          style={{ width: '100%', fontSize: '0.85rem', padding: '8px 12px' }}
          onClick={() => onSelectCinema && onSelectCinema(cinema)}
        >
          Xem suất chiếu
        </button>
      </div>
    </div>
  );
}