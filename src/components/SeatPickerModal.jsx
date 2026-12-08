import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { X, Clock, Check, Tag, ChevronDown, ChevronUp, Ticket, Gift, AlertCircle, AlertTriangle, ArrowRight, CheckCircle2, Lock, MoveHorizontal } from 'lucide-react';
import '../styles/seat-picker.css';
import { ApiService } from '../services/api';
import { realtime, REALTIME_EVENTS } from '../services/realtimeService';
import { useSeatSocket } from '../hooks/useSeatSocket';
import { useAuth } from '../hooks/useAuth';
import toast from '../services/toastService';

const DEFAULT_ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const DEFAULT_COLS = 10;

function formatVnd(num) {
  return Number(num || 0).toLocaleString('vi-VN') + ' đ';
}

// 85000 -> "85k" ; 150000 -> "150k" (chú thích gọn trên mobile)
function formatCompact(num) {
  const v = Number(num || 0);
  return v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`;
}

const AGE_MIN = { T13: 13, T16: 16, T18: 18 };
const SEAT_TYPE_LABEL = { normal: 'Vé Thường', vip: 'Vé VIP', sweetbox: 'Ghế Đôi' };
const SEAT_STATUS_LABEL = {
  available: 'còn trống',
  selected: 'đang chọn',
  holding: 'người khác đang giữ',
  booked: 'đã bán',
  maintenance: 'đang bảo trì',
};

function generateDefaultSeats(basePrice = 85000, surcharges = {}, rows = DEFAULT_ROWS, cols = DEFAULT_COLS) {
  const map = {};
  const vipSurcharge = Number(surcharges?.VIP ?? 15000);
  const sweetboxSurcharge = Number(surcharges?.SWEETBOX ?? 30000);

  rows.forEach(row => {
    for (let num = 1; num <= cols; num++) {
      const id = `${row}${num}`;
      let type = 'normal';
      let price = basePrice;

      if (['D', 'E', 'F', 'G'].includes(row)) {
        type = 'vip';
        price = basePrice + vipSurcharge;
      } else if (row === 'H') {
        type = 'sweetbox';
        price = basePrice + sweetboxSurcharge; // giá mỗi chỗ, 1 cặp = 2 chỗ
      }

      map[id] = {
        id,
        dbId: null,
        row,
        number: num,
        type,
        price,
        status: 'available'
      };
    }
  });
  return map;
}

export default function SeatPickerModal({ bookingContext, onClose, onBookingSuccess, onOpenAuth, seatReleaseRef }) {
  const { currentUser } = useAuth();
  const currentUserId = currentUser?.id;
  const [activeShowtime, setActiveShowtime] = useState(bookingContext?.showtime || null);
  const showtimeId = activeShowtime?.id || bookingContext?.showtime?.id || bookingContext?.showtimeId;
  const [pendingCheckout, setPendingCheckout] = useState(null);
  const pendingCheckoutRef = useRef(null);
  const [checkoutLoading, setCheckoutLoading] = useState(true);
  const [checkoutError, setCheckoutError] = useState('');

  // Base price from showtime
  const basePrice = Number(
    activeShowtime?.basePrice || bookingContext?.showtime?.basePrice || bookingContext?.basePrice || 85000
  );

  const [gridRows, setGridRows] = useState(DEFAULT_ROWS);
  const [seatsPerRow, setSeatsPerRow] = useState(DEFAULT_COLS);

  const [seatTypeSurcharges, setSeatTypeSurcharges] = useState({
    NORMAL: 0,
    VIP: 15000,
    SWEETBOX: 30000
  });

  const [seats, setSeats] = useState(() => generateDefaultSeats(basePrice, { NORMAL: 0, VIP: 15000, SWEETBOX: 30000 }, DEFAULT_ROWS, DEFAULT_COLS));
  const [isLoadingSeats, setIsLoadingSeats] = useState(true);
  const [seatLoadError, setSeatLoadError] = useState(null);
  const [seatLoadRetry, setSeatLoadRetry] = useState(0);
  const [isMaintenanceRoom, setIsMaintenanceRoom] = useState(false);
  const [selectedSeatIds, setSelectedSeatIds] = useState([]);

  useEffect(() => {
    if (showtimeId) localStorage.removeItem(`cgv_selected_seats_${showtimeId}`);
    setSelectedSeatIds([]);
  }, [showtimeId]);
  const previousAccountRef = useRef(currentUser?.id);
  useEffect(() => {
    if (previousAccountRef.current && previousAccountRef.current !== currentUser?.id) {
      setSelectedSeatIds([]);
      setSeatLoadRetry(attempt => attempt + 1);
    }
    previousAccountRef.current = currentUser?.id;
  }, [currentUser?.id]);
  const [timeLeft, setTimeLeft] = useState(240); // Phase 1: 4 phút (240s) giữ ghế
  const [showIdleWarning, setShowIdleWarning] = useState(false);
  const [idleCountdown, setIdleCountdown] = useState(15);
  const lastActivityRef = React.useRef(Date.now());

  // ─── Voucher state ───
  const [availableVouchers, setAvailableVouchers] = useState([]);
  const [isVoucherOpen, setIsVoucherOpen] = useState(false);
  const [selectedVoucher, setSelectedVoucher] = useState(null);
  const [couponCode, setCouponCode] = useState('');
  const [couponMsg, setCouponMsg] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState(null);

  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [successOrder, setSuccessOrder] = useState(null);
  const [checkoutNotice, setCheckoutNotice] = useState(null);

  useEffect(() => {
    if (!currentUser?.id || !showtimeId) {
      setPendingCheckout(null);
      setCheckoutLoading(false);
      return;
    }
    let active = true;
    pendingCheckoutRef.current = null;
    setPendingCheckout(null);
    setCheckoutError('');
    const checkBooking = async () => {
      try {
        const booking = await ApiService.getMyPendingBooking(showtimeId);
        if (!active) return;
        const previous = pendingCheckoutRef.current;
        if (previous && !booking) {
          setCheckoutNotice({ showtimeId, bookingId: previous.bookingId, status: 'ENDED' });
          setSeatLoadRetry(attempt => attempt + 1);
        }
        pendingCheckoutRef.current = booking;
        setPendingCheckout(booking);
        setCheckoutError('');
      } catch (err) {
        if (active) setCheckoutError('Không kiểm tra được đơn chờ thanh toán. Vui lòng thử lại trước khi chọn ghế.');
      } finally {
        if (active) setCheckoutLoading(false);
      }
    };
    setCheckoutLoading(true);
    checkBooking();
    const timer = setInterval(checkBooking, 30000);
    return () => { active = false; clearInterval(timer); };
  }, [currentUser?.id, showtimeId]);

  const userTier = useMemo(() => {
    const raw = currentUser?.membershipTier?.code
      || currentUser?.membershipTier
      || currentUser?.membership_tier
      || currentUser?.tier
      || 'MEMBER';
    const str = typeof raw === 'string' ? raw : (raw?.code || 'MEMBER');
    return String(str).toUpperCase();
  }, [currentUser]);

  // Dynamic price calculation directly from selected seats
  const normalPrice = basePrice;
  const vipPrice = basePrice + (seatTypeSurcharges.VIP ?? 15000);
  // Ghế đôi: backend tính mỗi chỗ = giá suất + phụ thu, một cặp gồm 2 chỗ
  const sweetboxPrice = 2 * (basePrice + (seatTypeSurcharges.SWEETBOX ?? 30000));

  const rawTotal = useMemo(() => {
    return selectedSeatIds.reduce((sum, id) => {
      const seatPrice = seats[id]?.price || normalPrice;
      return sum + seatPrice;
    }, 0);
  }, [selectedSeatIds, seats, normalPrice]);

  // Dynamic discount calculation
  const calcVoucherDiscount = useCallback((promo, total) => {
    if (!promo || total <= 0) return 0;
    const minVal = Number(promo.minOrderValue || 0);
    if (minVal > 0 && total < minVal) return 0;

    let disc = 0;
    const isPercent = promo.discountType === 'PERCENTAGE' || promo.discountType === 'PERCENT';
    if (isPercent) {
      disc = (total * Number(promo.discountValue)) / 100;
      if (promo.maxDiscountAmount && disc > Number(promo.maxDiscountAmount)) {
        disc = Number(promo.maxDiscountAmount);
      }
    } else {
      disc = Number(promo.discountValue || 0);
    }
    return Math.min(disc, total);
  }, []);

  const discountAmount = appliedVoucher ? appliedVoucher.discountAmount : 0;
  const finalTotal = Math.max(0, rawTotal - discountAmount);

  // 1. Fetch dynamic seat types from API
  useEffect(() => {
    ApiService.getSeatTypes()
      .then(res => {
        const list = Array.isArray(res) ? res : (res?.data || []);
        if (list.length > 0) {
          const map = {};
          list.forEach(st => {
            map[st.name] = Number(st.surcharge || 0);
          });
          setSeatTypeSurcharges(prev => ({ ...prev, ...map }));
        }
      })
      .catch(() => {});
  }, []);

  // Update seat prices if surcharges or basePrice change
  useEffect(() => {
    setSeats(prev => {
      const updated = { ...prev };
      let changed = false;
      const vipSurcharge = Number(seatTypeSurcharges?.VIP ?? 15000);
      const sweetboxSurcharge = Number(seatTypeSurcharges?.SWEETBOX ?? 30000);

      Object.keys(updated).forEach(id => {
        const s = updated[id];
        let newPrice = basePrice;
        if (s.type === 'vip') newPrice = basePrice + vipSurcharge;
        else if (s.type === 'sweetbox') newPrice = basePrice + sweetboxSurcharge;

        if (s.price !== newPrice) {
          updated[id] = { ...s, price: newPrice };
          changed = true;
        }
      });
      return changed ? updated : prev;
    });
  }, [basePrice, seatTypeSurcharges]);

  // 2. Resolve real showtime if ID is not UUID
  useEffect(() => {
    const isUuid = showtimeId && showtimeId.length === 36;
    if (!isUuid && bookingContext?.movie?.id) {
      ApiService.getShowtimes({ movieId: bookingContext.movie.id })
        .then(showtimes => {
          if (Array.isArray(showtimes) && showtimes.length > 0) {
            const cinemaId = bookingContext?.cinema?.id;
            const matched = showtimes.find(st => (st.roomResponse?.cinemaResponse?.id || st.cinemaId) === cinemaId) || showtimes[0];
            setActiveShowtime(matched);
          }
        })
        .catch(err => console.error('Lỗi khi tải suất chiếu thật:', err));
    }
  }, [bookingContext, showtimeId]);

  // 3. Load active promotions filtered by user tier & total amount from API
  useEffect(() => {
    ApiService.getAvailableVouchers(rawTotal, userTier)
      .then(list => {
        if (Array.isArray(list)) {
          setAvailableVouchers(list);
        }
      })
      .catch(err => console.warn('Lỗi tải voucher khả dụng:', err));
  }, [rawTotal, userTier, currentUser]);

  // Realtime WebSocket for seat lock events
  const handleSocketSeatEvent = useCallback((event) => {
    if (!event?.seatIds || !Array.isArray(event.seatIds)) return;
    setSeats(prevSeats => {
      const updated = { ...prevSeats };
      let changed = false;
      event.seatIds.forEach(targetId => {
        const seatKey = Object.keys(updated).find(k => updated[k]?.dbId === targetId || k === targetId);
        if (!seatKey || !updated[seatKey]) return;
        if (event.type === 'LOCK') {
          const isMyLock = event.userId === currentUserId;
          if (!isMyLock && !selectedSeatIds.includes(seatKey)) {
            updated[seatKey] = { ...updated[seatKey], status: 'holding' };
            changed = true;
          }
        } else if (event.type === 'RELEASE') {
          if (updated[seatKey].status === 'holding') {
            updated[seatKey] = { ...updated[seatKey], status: 'available' };
            changed = true;
          }
        } else if (event.type === 'BOOKED') {
          updated[seatKey] = { ...updated[seatKey], status: 'booked' };
          changed = true;
        }
      });
      return changed ? updated : prevSeats;
    });
  }, [currentUserId, selectedSeatIds]);

  const { isConnected: isSocketConnected } = useSeatSocket(showtimeId, handleSocketSeatEvent);

  // Kiểm tra trạng thái bảo trì của phòng chiếu & rạp
  useEffect(() => {
    const roomStatus = activeShowtime?.roomResponse?.status || bookingContext?.room?.status;
    const cinemaStatus = activeShowtime?.roomResponse?.cinemaResponse?.status || bookingContext?.cinema?.status;
    if (roomStatus === 'MAINTENANCE' || (cinemaStatus && cinemaStatus !== 'ACTIVE')) {
      setIsMaintenanceRoom(true);
    } else {
      setIsMaintenanceRoom(false);
    }
  }, [activeShowtime, bookingContext]);

  // Ưu tiên roomId trực tiếp từ bookingContext hoặc showtime
  const currentRoomId = bookingContext?.roomId
    || bookingContext?.showtime?.roomId
    || activeShowtime?.roomId
    || activeShowtime?.roomResponse?.id
    || bookingContext?.showtime?.roomResponse?.id;

  // Lắng nghe realtime sự kiện phòng chuyển sang bảo trì kỹ thuật đột xuất
  useEffect(() => {
    if (!currentRoomId) return;
    const unsubscribe = realtime.subscribe((event) => {
      if (event?.type === REALTIME_EVENTS.ROOM_STATUS_CHANGED) {
        if (event.payload?.roomId === currentRoomId && event.payload?.status === 'MAINTENANCE') {
          setIsMaintenanceRoom(true);
        } else if (event.payload?.roomId === currentRoomId && event.payload?.status === 'ACTIVE') {
          setIsMaintenanceRoom(false);
        }
      }
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [currentRoomId]);

  // 4. Resolve roomId & Load real seats from DB by roomId with API-driven prices
  useEffect(() => {
    let isMounted = true;
    setSeatLoadError(null);
    setIsLoadingSeats(true);
    if (!currentRoomId && showtimeId && showtimeId.length === 36) {
      ApiService.getShowtimeById(showtimeId)
        .then(st => {
          if (!isMounted) return;
          if (st) setActiveShowtime(st);
          else throw new Error('Không tìm thấy suất chiếu.');
        })
        .catch(err => {
          if (!isMounted) return;
          console.warn('Không thể tải chi tiết showtime:', err);
          setSeatLoadError(err.message);
          setIsLoadingSeats(false);
        });
      return () => { isMounted = false; };
    }

    if (!currentRoomId) {
      setSeatLoadError('Không xác định được phòng chiếu.');
      setIsLoadingSeats(false);
      return;
    }

    if (!showtimeId || showtimeId.length !== 36) {
      setSeatLoadError('Chưa xác định được suất chiếu hợp lệ.');
      setIsLoadingSeats(false);
      return;
    }

    Promise.all([
      ApiService.getSeatsByRoomId(currentRoomId),
      ApiService.getBookedSeats(showtimeId),
      ApiService.getActiveSeatLocks(showtimeId)
    ]).then(([seatsRes, bookedRes, locksRes]) => {
      if (!isMounted) return;

      const roomSeats = Array.isArray(seatsRes) ? seatsRes : (seatsRes?.data || []);

      if (roomSeats.length === 0) {
        throw new Error('Phòng chiếu chưa có dữ liệu ghế.');
      }

      if (!Array.isArray(bookedRes) || !Array.isArray(locksRes)) {
        throw new Error('Máy chủ không trả trạng thái ghế hợp lệ.');
      }
      const rawBooked = bookedRes;
      const bookedSet = new Set(rawBooked.map(String));
      setSelectedSeatIds(current => current.filter(id => {
        const seat = roomSeats.find(item => `${item.rowChar}${item.seatNumber}` === id);
        return seat && seat.isActive !== false && !bookedSet.has(String(seat.id));
      }));

      const rawLocks = locksRes;
      const locksSet = new Set(rawLocks.map(String));

      // Trích xuất hàng và số cột chuẩn xác trực tiếp từ Database BE
      const rowsFound = Array.from(new Set(roomSeats.map(s => s.rowChar).filter(Boolean))).sort();
      const maxColFound = Math.max(...roomSeats.map(s => Number(s.seatNumber) || 0), 10);
      if (rowsFound.length > 0) setGridRows(rowsFound);
      if (maxColFound > 0) setSeatsPerRow(maxColFound);

      const vipSurcharge = Number(seatTypeSurcharges.VIP ?? 15000);
      const sweetboxSurcharge = Number(seatTypeSurcharges.SWEETBOX ?? 30000);

      setSeats(() => {
        const updated = {};
        roomSeats.forEach(s => {
          const row = s.rowChar;
          const num = s.seatNumber;
          const id = `${row}${num}`;
          let type = 'normal';
          let price = basePrice;

          if (s.seatTypeName === 'VIP') {
            type = 'vip';
            price = basePrice + vipSurcharge;
          } else if (s.seatTypeName === 'SWEETBOX') {
            type = 'sweetbox';
            price = basePrice + sweetboxSurcharge;
          }

          let currentStatus = 'available';
          const sIdStr = String(s.id);
          if (s.isActive === false) {
            currentStatus = 'maintenance';
          } else if (bookedSet.has(sIdStr)) {
            currentStatus = 'booked';
          } else if (locksSet.has(sIdStr)) {
            if (!selectedSeatIdsRef.current.includes(id)) {
              currentStatus = 'holding';
            }
          }

          updated[id] = {
            id,
            dbId: s.id,
            row,
            number: num,
            type,
            price,
            status: currentStatus
          };
        });
        return updated;
      });
    }).catch(err => {
      console.error('Lỗi khi tải sơ đồ ghế:', err);
      if (isMounted) setSeatLoadError(err.message);
    }).finally(() => {
      if (isMounted) setIsLoadingSeats(false);
    });

    return () => {
      isMounted = false;
    };
  }, [activeShowtime, bookingContext, basePrice, seatTypeSurcharges, showtimeId, seatLoadRetry]);

  const selectedSeatIdsRef = useRef(selectedSeatIds);
  // Màn hình hẹp: cuộn sơ đồ ghế về giữa để thấy màn chiếu và lối đi
  const mapScrollRef = useRef(null);
  useEffect(() => {
    const el = mapScrollRef.current;
    if (!el || isLoadingSeats) return;
    el.scrollLeft = Math.max(0, (el.scrollWidth - el.clientWidth) / 2);
  }, [isLoadingSeats, seatsPerRow]);
  const seatsRef = useRef(seats);
  const showtimeIdRef = useRef(showtimeId);
  const successOrderRef = useRef(successOrder);

  useEffect(() => {
    selectedSeatIdsRef.current = selectedSeatIds;
    seatsRef.current = seats;
    showtimeIdRef.current = showtimeId;
    successOrderRef.current = successOrder;
    pendingCheckoutRef.current = pendingCheckout;
  }, [selectedSeatIds, seats, showtimeId, successOrder, pendingCheckout]);

  useEffect(() => {
    if (!seatReleaseRef) return;
    seatReleaseRef.current = async () => {
      if (pendingCheckoutRef.current) return;
      const dbIds = selectedSeatIdsRef.current.map(id => seatsRef.current[id]?.dbId).filter(Boolean);
      if (!dbIds.length) return;
      await ApiService.releaseSeats(showtimeIdRef.current, dbIds, AbortSignal.timeout(3000));
      selectedSeatIdsRef.current = [];
    };
    return () => { seatReleaseRef.current = null; };
  }, [seatReleaseRef]);

  // Giải phóng toàn bộ ghế ngay lập tức khi người dùng thoát hoặc đóng màn hình
  useEffect(() => {
    return () => {
      // Nếu đang chuyển hướng sang VNPay thì KHÔNG release ghế
      if (pendingCheckoutRef.current) return;

      if (!successOrderRef.current && selectedSeatIdsRef.current.length > 0 && showtimeIdRef.current && showtimeIdRef.current.length === 36) {
        const dbIds = selectedSeatIdsRef.current
          .map(id => seatsRef.current[id]?.dbId)
          .filter(id => id && id.length === 36);
        if (dbIds.length > 0) {
          ApiService.releaseSeats(showtimeIdRef.current, dbIds).catch(() => {});
        }
      }
    };
  }, []);

  const handleCloseModal = useCallback(() => {
    const hasActiveCheckout = Boolean(pendingCheckout);
    if (showtimeId) {
      localStorage.removeItem(`cgv_selected_seats_${showtimeId}`);
    }
    if (selectedSeatIds.length > 0 && !successOrder && !hasActiveCheckout && showtimeId && showtimeId.length === 36) {
      const dbIds = selectedSeatIds.map(id => seats[id]?.dbId).filter(id => id && id.length === 36);
      if (dbIds.length > 0) ApiService.releaseSeats(showtimeId, dbIds).catch(() => {});
    }
    onClose();
  }, [selectedSeatIds, successOrder, showtimeId, seats, onClose, pendingCheckout]);

  // ─── User Activity & Heartbeat / Idle Monitor ───
  const resetUserActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
    if (showIdleWarning) {
      setShowIdleWarning(false);
      setIdleCountdown(15);
    }
  }, [showIdleWarning]);

  useEffect(() => {
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    const handleEvent = () => resetUserActivity();
    events.forEach(e => window.addEventListener(e, handleEvent, { passive: true }));
    return () => {
      events.forEach(e => window.removeEventListener(e, handleEvent));
    };
  }, [resetUserActivity]);

  // Idle check timer: cảnh báo 15s nếu đứng yên 75s
  useEffect(() => {
    if (selectedSeatIds.length === 0 || isCheckingOut || successOrder || pendingCheckout) {
      if (showIdleWarning) setShowIdleWarning(false);
      return;
    }

    const idleTimer = setInterval(() => {
      if (!showIdleWarning) {
        const idleSecs = (Date.now() - lastActivityRef.current) / 1000;
        if (idleSecs >= 75) {
          setShowIdleWarning(true);
          setIdleCountdown(15);
        }
      } else {
        setIdleCountdown(prev => {
          if (prev <= 1) {
            clearInterval(idleTimer);
            setShowIdleWarning(false);
            const dbIds = selectedSeatIds.map(id => seats[id]?.dbId).filter(id => id && id.length === 36);
            if (dbIds.length > 0 && showtimeId && showtimeId.length === 36) {
              ApiService.releaseSeats(showtimeId, dbIds).catch(() => {});
              ApiService.reportExpiredLock(showtimeId).catch(() => {});
            }
            toast.warning('Bạn không có thao tác nào trong hơn 1 phút. Ghế đã được tự động giải phóng để nhường cho khán giả khác.', 6000);
            onClose();
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);

    return () => clearInterval(idleTimer);
  }, [selectedSeatIds, isCheckingOut, successOrder, pendingCheckout, showIdleWarning, seats, showtimeId, onClose]);

  // Countdown timer Phase 1 (4 minutes - 240s)
  useEffect(() => {
    if (pendingCheckout) return;
    if (selectedSeatIds.length === 0) {
      setTimeLeft(240);
      return;
    }
    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          toast.warning('Hết thời gian giữ ghế (4 phút). Ghế đã tự động được nhả về hệ thống.', 6000);
          if (selectedSeatIds.length > 0 && showtimeId && showtimeId.length === 36) {
            const dbIds = selectedSeatIds.map(id => seats[id]?.dbId).filter(id => id && id.length === 36);
            if (dbIds.length > 0) {
              ApiService.releaseSeats(showtimeId, dbIds).catch(() => {});
              ApiService.reportExpiredLock(showtimeId).catch(() => {});
            }
          }
          handleCloseModal();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [handleCloseModal, selectedSeatIds, showtimeId, seats, pendingCheckout]);

  const formatTimer = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Re-calculate applied voucher if rawTotal changes
  useEffect(() => {
    if (selectedVoucher && rawTotal > 0) {
      const disc = calcVoucherDiscount(selectedVoucher, rawTotal);
      if (disc > 0) {
        setAppliedVoucher({ discountAmount: disc, voucher: selectedVoucher });
        setCouponMsg('');
      } else {
        // Voucher is no longer valid for new total
        const minVal = Number(selectedVoucher.minOrderValue || 0);
        setAppliedVoucher(null);
        if (minVal > rawTotal) {
          setCouponMsg(`Mã ${selectedVoucher.code} yêu cầu đơn từ ${formatVnd(minVal)} (còn thiếu ${formatVnd(minVal - rawTotal)}).`);
        }
      }
    } else if (rawTotal === 0) {
      setAppliedVoucher(null);
      setCouponMsg('');
    }
  }, [rawTotal, selectedVoucher, calcVoucherDiscount]);

  // ─── Seat click handler ───
  // Ghép ghế đôi theo từng cặp liền nhau trong hàng (không dựa vào số chẵn/lẻ), cùng quy tắc với backend.
  // Ghế đôi bán theo cặp: chọn/bỏ một ghế là chọn/bỏ cả cặp.
  const { pairRole, seatPartner } = useMemo(() => {
    const role = {};
    const partner = {};
    gridRows.forEach(row => {
      let open = null;
      for (let num = 1; num <= seatsPerRow; num++) {
        const id = `${row}${num}`;
        if (seats[id]?.type !== 'sweetbox') { open = null; continue; }
        if (open) {
          role[open] = 'pair-l'; role[id] = 'pair-r';
          partner[open] = id; partner[id] = open;
          open = null;
        } else open = id;
      }
    });
    return { pairRole: role, seatPartner: partner };
  }, [gridRows, seatsPerRow, seats]);

  const toggleSeat = async (id) => {
    if (!currentUser) {
      onOpenAuth?.('login');
      return;
    }
    if (checkoutLoading || checkoutError) return;
    if (pendingCheckout) {
      toast.warning('Ghế của đơn cũ đang chờ VNPay. Hãy tiếp tục hoặc đối soát đơn cũ, không chọn lại ghế.');
      return;
    }
    if (isLoadingSeats || seatLoadError) return;
    if (isMaintenanceRoom) {
      toast.warning('Phòng chiếu này hiện đang được bảo trì kỹ thuật. Quý khách vui lòng chọn phòng khác!');
      return;
    }

    resetUserActivity();

    // Ghế đôi: thao tác trên cả cặp (vd bấm J7 → J7 + J8)
    const group = seatPartner[id]
      ? [id, seatPartner[id]].sort((a, b) => seats[a].number - seats[b].number)
      : [id];
    const groupSeats = group.map(gid => seats[gid]);
    if (groupSeats.some(s => !s || !s.dbId)) {
      toast.info('Sơ đồ ghế đang được đồng bộ từ phòng chiếu máy chủ. Vui lòng thử lại sau giây lát!');
      return;
    }
    const isSelected = selectedSeatIds.includes(id);

    // Nếu ghế chưa chọn: kiểm tra ghế (và ghế còn lại của cặp) đã bị người khác mua hoặc giữ chưa
    if (!isSelected) {
      if (['booked', 'holding', 'maintenance'].includes(seats[id].status)) return;
      if (groupSeats.some(s => ['booked', 'holding', 'maintenance'].includes(s.status))) {
        toast.warning(`Ghế đôi ${group.join('–')} bán theo cặp nhưng một ghế trong cặp không còn trống. Vui lòng chọn cặp khác!`);
        return;
      }
    }

    const groupDbIds = groupSeats.map(s => s.dbId).filter(dbId => dbId && dbId.length === 36);
    const canSyncLocks = showtimeId && showtimeId.length === 36 && groupDbIds.length === group.length;
    const revertGroup = () => {
      setSelectedSeatIds(prev => prev.filter(s => !group.includes(s)));
      setSeats(prev => {
        const next = { ...prev };
        group.forEach(gid => { if (next[gid]) next[gid] = { ...next[gid], status: 'available' }; });
        return next;
      });
    };

    if (isSelected) {
      // 1. Bỏ chọn ghế (cả cặp nếu là ghế đôi) ngay lập tức trên UI
      revertGroup();

      // 2. Gửi request giải phóng ghế xuống backend Redis
      if (canSyncLocks) {
        ApiService.releaseSeats(showtimeId, groupDbIds).catch(err => {
          console.warn('Lỗi khi release ghế:', err);
        });
      }
    } else {
      if (selectedSeatIds.length + group.length > 8) {
        toast.warning('Mỗi tài khoản chỉ được chọn tối đa 8 ghế trong một suất chiếu!');
        return;
      }

      // Tạm thời chọn ghế trên giao diện
      setSelectedSeatIds(prev => [...prev, ...group.filter(gid => !prev.includes(gid))]);

      // Gọi API lock ghế lên Redis BE
      if (canSyncLocks) {
        try {
          const lockRes = await ApiService.lockSeats(showtimeId, groupDbIds);
          if (lockRes?.data?.expiresAt || lockRes?.expiresAt) {
            const expTime = lockRes?.data?.expiresAt || lockRes?.expiresAt;
            const remaining = Math.max(10, Math.floor((new Date(expTime).getTime() - Date.now()) / 1000));
            setTimeLeft(remaining);
          }
        } catch (err) {
          console.warn('Lỗi khi lock ghế:', err);
          // Hủy chọn nếu lock thất bại (ví dụ: ghế vừa bị người khác chọn hoặc user bị cool-down)
          revertGroup();
          toast.error(err.message || 'Không thể giữ ghế này lúc này. Vui lòng chọn ghế khác!');
        }
      }
    }
  };

  const handleSelectVoucher = (voucher) => {
    if (rawTotal === 0) {
      setCouponMsg('Vui lòng chọn ít nhất 1 ghế trước khi áp dụng mã giảm giá.');
      return;
    }
    if (!currentUser && voucher.applicableTier && voucher.applicableTier !== 'ALL') {
      setCouponMsg(`Mã '${voucher.code}' chỉ dành cho thành viên CGV. Vui lòng đăng nhập tài khoản để sử dụng!`);
      return;
    }
    const minVal = Number(voucher.minOrderValue || 0);
    if (minVal > 0 && rawTotal < minVal) {
      setCouponMsg(`Đơn tối thiểu ${formatVnd(minVal)} để dùng mã này (còn thiếu ${formatVnd(minVal - rawTotal)}).`);
      return;
    }
    const disc = calcVoucherDiscount(voucher, rawTotal);
    setSelectedVoucher(voucher);
    setAppliedVoucher({ discountAmount: disc, voucher });
    setCouponCode(voucher.code || '');
    setCouponMsg('');
    setIsVoucherOpen(false);
  };

  const handleApplyCouponManual = async (e) => {
    e.preventDefault();
    if (!couponCode.trim()) return;
    if (rawTotal === 0) {
      setCouponMsg('Vui lòng chọn ghế trước khi áp dụng mã giảm giá.');
      return;
    }
    const result = await ApiService.validateVoucher(couponCode, rawTotal, userTier);
    if (result.valid) {
      setAppliedVoucher(result);
      setSelectedVoucher(result.voucher);
      setCouponMsg('');
      setIsVoucherOpen(false);
    } else {
      setAppliedVoucher(null);
      setSelectedVoucher(null);
      setCouponMsg(result.message);
    }
  };

  const handleRemoveVoucher = () => {
    setAppliedVoucher(null);
    setSelectedVoucher(null);
    setCouponCode('');
    setCouponMsg('');
  };

  // ─── Checkout & VNPay Payment Flow ───
  const resumeActiveCheckout = async () => {
    setIsCheckingOut(true);
    try {
      const booking = await ApiService.getMyPendingBooking(showtimeId);
      pendingCheckoutRef.current = booking;
      setPendingCheckout(booking);
      setCheckoutError('');
      if (!booking) {
        return false;
      }
      if (booking.status !== 'PAYMENT_PENDING' || !booking.paymentDeadline || Date.parse(booking.paymentDeadline) <= Date.now()) {
        throw new Error('Đơn trước đã hết hạn hoặc không còn chờ thanh toán. Kiểm tra trạng thái giao dịch, không đặt lại cùng ghế.');
      }
      let attempt = 'NONE';
      try {
        attempt = (await ApiService.getPaymentStatus(booking.bookingId))?.status || 'UNKNOWN';
      } catch (error) {
        if (error.status !== 404) throw error;
      }
      // Giao dịch VNPay còn PENDING (khách bỏ dở trang VNPay): backend trả lại đúng link cũ, cùng vnp_TxnRef,
      // nên VNPay không thể thu tiền lần hai. Các trạng thái khác cần kiểm tra kết quả trước.
      if (attempt === 'SUCCESS') {
        throw new Error('Đơn đã được thanh toán. Vé sẽ hiện trong "Vé của tôi" sau ít phút.');
      }
      if (attempt !== 'NONE' && attempt !== 'PENDING') {
        throw new Error('Đơn đã có giao dịch VNPay cần kiểm tra. Vui lòng xem "Vé của tôi" hoặc liên hệ hỗ trợ.');
      }
      const url = await ApiService.createVnpayPaymentUrl(booking.bookingId, booking.finalAmount);
      if (!url?.startsWith('http')) throw new Error('Không lấy được đường dẫn thanh toán.');
      window.location.href = url;
    } catch (err) {
      setCheckoutError(err.message || 'Không kiểm tra được đơn chờ thanh toán. Vui lòng tải lại trang.');
      toast.error(err.message || 'Không thể tiếp tục đơn đang thanh toán. Vui lòng liên hệ hỗ trợ.');
    } finally {
      setIsCheckingOut(false);
    }
    return true;
  };

  const handleCheckout = () => {
    if (!currentUser) {
      onOpenAuth?.('login');
      return;
    }
    if (checkoutLoading || checkoutError) return;
    if (pendingCheckout) {
      resumeActiveCheckout();
      return;
    }
    if (isMaintenanceRoom) {
      toast.warning('Phòng chiếu này hiện đang được bảo trì kỹ thuật, tạm ngưng nhận đặt vé. Quý khách vui lòng chọn phòng hoặc suất chiếu khác!');
      return;
    }

    if (selectedSeatIds.length === 0) {
      toast.warning('Vui lòng chọn ít nhất một ghế ngồi.');
      return;
    }

    proceedCheckout();
  };

  const proceedCheckout = async () => {
    if (await resumeActiveCheckout()) return;
    const targetShowtimeId = showtimeId;
    if (!targetShowtimeId || targetShowtimeId.length !== 36) {
      toast.warning('Chưa có thông tin suất chiếu hợp lệ (UUID). Vui lòng chọn lại suất chiếu!');
      return;
    }

    let seatDbIds = selectedSeatIds.map(id => seats[id]?.dbId).filter(Boolean);
    if (seatDbIds.length < selectedSeatIds.length) {
      const currentRoomId = activeShowtime?.roomResponse?.id || activeShowtime?.roomId
        || bookingContext?.showtime?.roomResponse?.id || bookingContext?.showtime?.roomId
        || bookingContext?.roomId;

      if (currentRoomId) {
        try {
          const res = await ApiService.getSeatsByRoomId(currentRoomId);
          const roomSeats = Array.isArray(res) ? res : (res?.data || []);
          const idToDbId = {};
          roomSeats.forEach(s => {
            idToDbId[`${s.rowChar}${s.seatNumber}`] = s.id;
          });
          seatDbIds = selectedSeatIds.map(id => idToDbId[id] || seats[id]?.dbId).filter(Boolean);
        } catch {
          // ignore
        }
      }
    }

    if (seatDbIds.length === 0) {
      toast.info('Sơ đồ ghế đang được đồng bộ với máy chủ rạp. Vui lòng thử lại sau 1-2 giây!');
      return;
    }

    setIsCheckingOut(true);
    let createdBookingId = null;
    try {
      const bookingPayload = {
        showtimeId: targetShowtimeId,
        seatIds: seatDbIds,
        promotionId: appliedVoucher?.voucher?.id || null
      };

      const bookingRes = await ApiService.createBooking(bookingPayload);
      const realBookingId = bookingRes?.id || bookingRes?.bookingId;
      if (!realBookingId) throw new Error('Không nhận được mã đặt vé từ máy chủ.');
      const amountToPay = bookingRes?.finalAmount || finalTotal;
      createdBookingId = realBookingId;

      // 2. Tạo link thanh toán VNPay
      const vnpayUrl = await ApiService.createVnpayPaymentUrl(realBookingId, amountToPay);

      if (vnpayUrl && typeof vnpayUrl === 'string' && vnpayUrl.startsWith('http')) {
        pendingCheckoutRef.current = bookingRes;
        localStorage.removeItem(`cgv_selected_seats_${targetShowtimeId}`);
        window.location.href = vnpayUrl;
        return;
      }

      throw new Error('Không nhận được URL VNPay. Kiểm tra trạng thái giao dịch trước khi thử lại.');
    } catch (err) {
      console.error('Checkout error:', err);
      toast.error(createdBookingId
        ? 'Đơn đã được tạo nhưng chưa rõ kết quả tạo giao dịch. Kiểm tra lịch sử vé trước khi thao tác tiếp.'
        : (err.message || 'Không thể tạo đơn đặt vé lúc này. Vui lòng thử lại.'), 8000);
    } finally {
      setIsCheckingOut(false);
    }
  };

  const movieTitle = bookingContext?.movie?.title || bookingContext?.movie?.movieTitle || 'CGV Cinema';
  const cinemaName = bookingContext?.cinema?.name || bookingContext?.cinema?.cinemaName || activeShowtime?.roomResponse?.cinemaResponse?.name || '';
  const ageRating = bookingContext?.movie?.ageRating;
  const ageMin = AGE_MIN[String(ageRating || '').toUpperCase()];
  const posterUrl = bookingContext?.movie?.posterUrl || activeShowtime?.movieResponse?.posterUrl || '';
  const stInfo = { ...(activeShowtime || {}), ...(bookingContext?.showtime || {}) };
  const roomName = stInfo.roomName || activeShowtime?.roomResponse?.name || bookingContext?.room?.name || '';
  const formatLabel = stInfo.format || activeShowtime?.roomResponse?.format || '';
  const modeText = `${stInfo.viewingMode || ''} ${stInfo.subtitleLanguage || ''}`;
  const modeLabel = /lồng|dub/i.test(modeText) ? 'Lồng tiếng' : (modeText.trim() ? 'Phụ đề' : '');
  const whenLabel = [bookingContext?.timeSlot, bookingContext?.date].filter(Boolean).join(', ');
  const subtitleLine = [cinemaName, roomName, formatLabel, modeLabel, whenLabel].filter(Boolean).join(' · ');

  const columns = Array.from({ length: seatsPerRow }, (_, i) => i + 1);
  const typesInRoom = new Set(Object.values(seats).map(s => s.type));
  const legendTypes = [
    { type: 'normal', label: 'Ghế Thường', short: 'Thường', price: normalPrice },
    { type: 'vip', label: 'Ghế VIP', short: 'VIP', price: vipPrice },
    { type: 'sweetbox', label: 'Ghế Đôi', short: 'Đôi', price: sweetboxPrice },
  ].filter(t => typesInRoom.size === 0 || typesInRoom.has(t.type));

  // "2x Vé VIP · 220.000 đ" cho từng loại ghế đang chọn
  const selectedBreakdown = Object.values(selectedSeatIds.reduce((acc, id) => {
    const s = seats[id];
    const type = s?.type || 'normal';
    acc[type] = acc[type] || { type, count: 0, sum: 0 };
    acc[type].count += type === 'sweetbox' ? 0.5 : 1; // ghế đôi đếm theo cặp
    acc[type].sum += s?.price || normalPrice;
    return acc;
  }, {})).map(g => `${Math.ceil(g.count)}x ${SEAT_TYPE_LABEL[g.type] || 'Vé'} · ${formatVnd(g.sum)}`).join(' + ');

  const shownTotal = pendingCheckout ? pendingCheckout.finalAmount : finalTotal;
  const submitDisabled = (!pendingCheckout && selectedSeatIds.length === 0) || isCheckingOut || checkoutLoading
    || !!checkoutError || (!pendingCheckout && isMaintenanceRoom) || isLoadingSeats || !!seatLoadError;

  const voucherReason = (v) => {
    const minVal = Number(v.minOrderValue || 0);
    if (rawTotal === 0) return 'Chọn ghế để dùng';
    if (minVal > rawTotal) return `Cần thêm ${formatVnd(minVal - rawTotal)}`;
    return '';
  };

  const renderSeat = (row, num) => {
    const id = `${row}${num}`;
    const s = seats[id];
    if (!s) return <span key={id} className="sp-gap" aria-hidden="true" />;
    const isSelected = selectedSeatIds.includes(id);
    const status = isSelected ? 'selected' : (s.status || 'available');
    const pair = pairRole[id] || '';
    const blocked = !isSelected && ['booked', 'holding', 'maintenance'].includes(status);
    let content = null;
    if (status === 'booked') content = <X size={14} strokeWidth={1.6} />;
    else if (status === 'maintenance') content = <Lock size={12} />;
    else if (status !== 'holding') content = id;
    return (
      <button
        key={id}
        type="button"
        className={`sp-seat t-${s.type || 'normal'} s-${status} ${pair}`}
        onClick={() => toggleSeat(id)}
        disabled={blocked}
        aria-pressed={isSelected}
        aria-label={`Ghế ${id}, ${SEAT_TYPE_LABEL[s.type] || 'Ghế'}, ${formatVnd(s.price)}, ${SEAT_STATUS_LABEL[status]}`}
        title={`${id} · ${SEAT_TYPE_LABEL[s.type] || 'Ghế'} · ${formatVnd(s.price)}`}
      >
        {content}
      </button>
    );
  };

  return (
    <div className="modal-backdrop seat-booking-backdrop" onClick={handleCloseModal}>
      <div className="sp-modal" role="dialog" aria-modal="true" aria-label={`Chọn ghế ${movieTitle}`} onClick={e => e.stopPropagation()}>
        <header className="sp-head">
          {posterUrl ? <img className="sp-poster" src={posterUrl} alt="" /> : <div className="sp-poster sp-poster-empty"><Ticket size={22} /></div>}
          <div className="sp-head-info">
            <h3 className="sp-title">
              {ageRating && <span className="sp-age">{ageRating}</span>}
              <span title={movieTitle}>{movieTitle}</span>
            </h3>
            {subtitleLine && <div className="sp-sub">{subtitleLine}</div>}
          </div>
          <div className="sp-head-actions">
            {!successOrder && (pendingCheckout ? (
              <div className="sp-timer" title="Đơn đang chờ thanh toán VNPay">
                <Clock size={15} /> Đơn VNPay đang chờ
              </div>
            ) : selectedSeatIds.length > 0 ? (
              <div className={`sp-timer ${timeLeft <= 60 ? 'is-urgent' : ''}`} title="Thời gian giữ ghế tạm">
                <Clock size={15} /> <span className="sp-timer-label">Giữ ghế còn</span> <strong>{formatTimer(timeLeft)}</strong>
              </div>
            ) : (
              <div className="sp-timer is-idle"><Clock size={15} /> Chưa giữ ghế</div>
            ))}
            <button type="button" className="sp-close" onClick={handleCloseModal} aria-label="Đóng">
              <X size={18} />
            </button>
          </div>
        </header>

        {!successOrder && ageMin && (
          <div className="sp-age-alert" role="note">
            <AlertTriangle size={15} />
            <span className="sp-age-long">
              <strong>Cảnh báo độ tuổi:</strong> Phim {ageRating} - Chỉ dành cho khán giả từ {ageMin} tuổi trở lên.
              Vui lòng mang theo CCCD hoặc giấy tờ chứng minh độ tuổi khi đến rạp.
            </span>
            <span className="sp-age-short">
              <strong>{ageRating}:</strong> Chỉ dành cho khán giả từ {ageMin} tuổi trở lên. Mang theo CCCD/giấy tờ khi đến rạp.
            </span>
          </div>
        )}

        {successOrder ? (
          <div className="sp-success">
            <div className="sp-success-icon"><Check size={34} /></div>
            <h2>Đặt vé thành công!</h2>
            <p>Mã đặt chỗ: <strong>{successOrder.id || successOrder.bookingId}</strong></p>
            <dl className="sp-success-box">
              {cinemaName && <><dt>Rạp</dt><dd>{cinemaName}</dd></>}
              <dt>Suất chiếu</dt><dd>{whenLabel}</dd>
              <dt>Ghế</dt><dd>{selectedSeatIds.join(', ')}</dd>
              <dt>Tổng thanh toán</dt><dd>{formatVnd(finalTotal)}</dd>
            </dl>
            <button type="button" className="sp-pay" onClick={onClose}>Hoàn tất</button>
          </div>
        ) : (
          <>
            <div className="sp-body">
              {isMaintenanceRoom && (
                <div className="sp-maint" role="alert">
                  <AlertCircle size={22} />
                  <div>
                    <strong>Phòng chiếu đang bảo trì kỹ thuật</strong>
                    <span>Phòng này tạm ngừng phục vụ. Quý khách vui lòng chọn suất chiếu hoặc phòng khác.</span>
                  </div>
                </div>
              )}

              <div className="sp-map-scroll" ref={mapScrollRef}>
                <div className="sp-map">
                  <div className="sp-screen"><span>MÀN HÌNH</span></div>
                  <div className={`sp-grid ${isLoadingSeats || seatLoadError ? 'is-dim' : ''}`}>
                    {gridRows.map(row => (
                      <div key={row} className="sp-row">
                        <span className="sp-row-label">{row}</span>
                        {columns.map(num => renderSeat(row, num))}
                        <span className="sp-row-label">{row}</span>
                      </div>
                    ))}
                  </div>
                  {isLoadingSeats && (
                    <div className="sp-map-overlay">
                      <span className="sp-spinner" />
                      Đang tải sơ đồ ghế...
                    </div>
                  )}
                  {seatLoadError && !isLoadingSeats && (
                    <div className="sp-map-overlay" role="alert">
                      <span>Không tải được trạng thái ghế: {seatLoadError}</span>
                      <button type="button" className="sp-retry" onClick={() => setSeatLoadRetry(value => value + 1)}>Thử lại</button>
                    </div>
                  )}
                </div>
              </div>
              <div className="sp-scroll-hint"><MoveHorizontal size={14} /> Vuốt ngang để xem hết sơ đồ</div>

              <div className="sp-legend">
                <div className="sp-legend-title">Chú thích</div>
                <div className="sp-legend-row">
                  {legendTypes.map(t => (
                    <span key={t.type} className={`sp-legend-item lg-${t.type}`}>
                      <i className={`sp-swatch t-${t.type}`} />
                      <span className="sp-lg-long">{t.label} ({formatVnd(t.price)}{t.type === 'sweetbox' ? '/cặp' : ''})</span>
                      <span className="sp-lg-short">{t.short} ({formatCompact(t.price)}{t.type === 'sweetbox' ? '/cặp' : ''})</span>
                    </span>
                  ))}
                </div>
                <div className="sp-legend-row">
                  <span className="sp-legend-item"><i className="sp-swatch t-normal" />Trống</span>
                  <span className="sp-legend-item"><i className="sp-swatch s-selected" />Đang chọn</span>
                  <span className="sp-legend-item"><i className="sp-swatch s-holding" />Đang giữ</span>
                  <span className="sp-legend-item"><X size={14} className="sp-legend-icon" />Đã bán</span>
                  <span className="sp-legend-item"><Lock size={13} className="sp-legend-icon" />Bảo trì</span>
                </div>
              </div>
            </div>

            <footer className="sp-bar">
              <div className="sp-bar-info">
                <div className="sp-bar-seats">
                  {pendingCheckout
                    ? `Đơn VNPay đang chờ: ${pendingCheckout.bookingId}`
                    : selectedSeatIds.length > 0 ? `Ghế: ${selectedSeatIds.join(', ')}` : 'Chưa chọn ghế'}
                </div>
                <div className="sp-mobile-total">{formatVnd(shownTotal)}</div>
                {!pendingCheckout && selectedBreakdown && <div className="sp-bar-break">{selectedBreakdown}</div>}
                {appliedVoucher && (
                  <div className="sp-bar-discount">Giảm giá ({appliedVoucher.voucher?.code}): -{formatVnd(discountAmount)}</div>
                )}
                {checkoutError && (
                  <div className="sp-bar-alert" role="alert">
                    {checkoutError}{' '}
                    <button type="button" onClick={() => window.location.reload()}>Tải lại trang</button>
                  </div>
                )}
                {checkoutNotice?.showtimeId === showtimeId && (
                  <div className="sp-bar-alert" role="alert">
                    {checkoutNotice.status === 'ENDED'
                      ? `Đơn ${checkoutNotice.bookingId} đã hủy/hoàn. Đã tải lại ghế; nếu đã mở VNPay hoặc thấy trừ tiền, giữ mã đơn để đối soát trước khi mua lại.`
                      : `Đơn ${checkoutNotice.bookingId} đã xác nhận. Vé thuộc đơn cũ; không thanh toán lại cùng ghế.`}
                  </div>
                )}
              </div>

              <div className="sp-voucher">
                {appliedVoucher ? (
                  <div className="sp-voucher-chip">
                    <button type="button" className="sp-voucher-chip-main" onClick={() => setIsVoucherOpen(v => !v)}>
                      <Tag size={15} />
                      <span><strong>{appliedVoucher.voucher?.code}</strong> · -{formatVnd(discountAmount)}</span>
                    </button>
                    <button type="button" className="sp-voucher-remove" onClick={handleRemoveVoucher} aria-label="Gỡ mã ưu đãi">
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="sp-voucher-trigger"
                    onClick={() => setIsVoucherOpen(v => !v)}
                    aria-expanded={isVoucherOpen}
                    disabled={!!pendingCheckout}
                  >
                    <span><Tag size={15} /> Mã ưu đãi</span>
                    {isVoucherOpen ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
                  </button>
                )}
                {couponMsg && <div className="sp-voucher-msg">{couponMsg}</div>}

                {isVoucherOpen && (
                  <>
                    <div className="sp-voucher-scrim" onClick={() => setIsVoucherOpen(false)} />
                    <div className="sp-voucher-pop" role="dialog" aria-label="Mã ưu đãi">
                      <span className="sp-sheet-handle" aria-hidden="true" />
                      <div className="sp-voucher-head">
                        <span>Mã ưu đãi (Voucher)</span>
                        <span className="sp-voucher-tier">Hạng {userTier}</span>
                        <button type="button" onClick={() => setIsVoucherOpen(false)} aria-label="Đóng danh sách mã">
                          <X size={16} />
                        </button>
                      </div>
                      <form className="sp-voucher-form" onSubmit={handleApplyCouponManual}>
                        <input
                          type="text"
                          placeholder="Nhập mã khuyến mãi..."
                          value={couponCode}
                          onChange={e => setCouponCode(e.target.value)}
                          aria-label="Mã khuyến mãi"
                        />
                        <button type="submit">Áp dụng</button>
                      </form>
                      <div className="sp-voucher-list">
                        {availableVouchers.length === 0 ? (
                          <div className="sp-voucher-empty">
                            <Gift size={26} />
                            Không có mã nào dành cho hạng {userTier} lúc này
                          </div>
                        ) : availableVouchers.map((v, idx) => {
                          const reason = voucherReason(v);
                          const isApplied = appliedVoucher?.voucher?.code === v.code;
                          const minVal = Number(v.minOrderValue || 0);
                          const isPercent = v.discountType === 'PERCENT' || v.discountType === 'PERCENTAGE';
                          const desc = [
                            isPercent ? `Giảm ${v.discountValue}%` : `Giảm ${formatVnd(v.discountValue)}`,
                            minVal > 0 ? `Đơn từ ${formatCompact(minVal)}` : 'Mọi đơn hàng',
                            v.applicableTier && v.applicableTier !== 'ALL' ? `Hạng ${v.applicableTier}+` : '',
                          ].filter(Boolean).join(' · ');
                          return (
                            <button
                              type="button"
                              key={v.id || v.code || idx}
                              className={`sp-voucher-item ${reason ? 'is-off' : ''} ${isApplied ? 'is-on' : ''}`}
                              onClick={() => (reason ? setCouponMsg(rawTotal === 0
                                ? 'Vui lòng chọn ghế trước để dùng ưu đãi này.'
                                : `${reason} để dùng mã ${v.code}.`) : handleSelectVoucher(v))}
                            >
                              <span className="sp-vi-top">
                                <strong>{v.code}</strong>
                                {reason ? (
                                  <span className="sp-vi-state no"><X size={12} /> {reason}</span>
                                ) : (
                                  <span className="sp-vi-state ok">
                                    <CheckCircle2 size={12} />
                                    {isApplied ? 'Đủ điều kiện - Đang áp dụng' : `Tiết kiệm ${formatVnd(calcVoucherDiscount(v, rawTotal))}`}
                                  </span>
                                )}
                              </span>
                              <span className="sp-vi-desc">{desc}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="sp-bar-total">
                <div className="sp-total">
                  {appliedVoucher && !pendingCheckout && <s>{formatVnd(rawTotal)}</s>}
                  <strong>{formatVnd(shownTotal)}</strong>
                </div>
                <button type="button" className="sp-pay" disabled={submitDisabled} onClick={handleCheckout}>
                  {isMaintenanceRoom ? 'Phòng đang bảo trì'
                    : isCheckingOut || checkoutLoading ? 'Đang kiểm tra đơn...'
                      : pendingCheckout ? 'Tiếp tục đơn cũ' : 'Thanh toán VNPay'}
                  {!isMaintenanceRoom && !isCheckingOut && !checkoutLoading && <ArrowRight size={17} />}
                </button>
              </div>
            </footer>
          </>
        )}
      </div>

      {/* Idle Warning Overlay */}
      {showIdleWarning && (
        <div className="idle-warning-overlay" onClick={resetUserActivity}>
          <div className="idle-warning-box" onClick={e => e.stopPropagation()}>
            <div className="idle-warning-icon">
              <AlertCircle size={32} />
            </div>
            <div className="idle-warning-title">Bạn còn đang ở đó không?</div>
            <div className="idle-warning-desc">
              Bạn chưa có thao tác nào trong hơn 1 phút. Ghế của bạn sẽ tự động được giải phóng để nhường cho khán giả khác sau:
            </div>
            <div className="idle-countdown-badge">
              {idleCountdown}s
            </div>
            <button
              type="button"
              className="idle-continue-btn"
              onClick={resetUserActivity}
            >
              Tôi vẫn đang chọn ghế
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
