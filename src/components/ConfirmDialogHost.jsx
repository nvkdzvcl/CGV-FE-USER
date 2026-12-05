/**
 * ConfirmDialogHost.jsx
 * Hiển thị hộp thoại do confirmDialog() yêu cầu. Đặt một lần trong App.jsx.
 */

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { registerConfirmHost } from '../services/confirmService';

export default function ConfirmDialogHost() {
  const [request, setRequest] = useState(null);
  const requestRef = useRef(null);

  useEffect(() => registerConfirmHost((next) => {
    // Hộp thoại cũ chưa trả lời thì coi như hủy
    requestRef.current?.resolve(false);
    requestRef.current = next;
    setRequest(next);
  }), []);

  const close = (answer) => {
    requestRef.current?.resolve(answer);
    requestRef.current = null;
    setRequest(null);
  };

  useEffect(() => {
    if (!request) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [request]);

  if (!request) return null;

  const danger = request.danger !== false;

  return (
    <div className="modal-backdrop" style={{ zIndex: 5000 }} onClick={() => close(false)}>
      <div
        className="auth-modal-box"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 420 }}
      >
        <button type="button" onClick={() => close(false)} className="modal-close-btn" aria-label="Đóng">
          <X size={20} />
        </button>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <AlertTriangle size={22} style={{ color: danger ? '#f87171' : '#fbbf24', flexShrink: 0, marginTop: 2 }} />
          <div>
            <h3 id="confirm-dialog-title" style={{ margin: '0 0 6px', color: '#fff', fontSize: '1.1rem' }}>
              {request.title || 'Xác nhận'}
            </h3>
            <p id="confirm-dialog-message" style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.55 }}>
              {request.message}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
          <button type="button" className="btn-secondary" onClick={() => close(false)}
            style={{ padding: '8px 16px', fontSize: '0.86rem' }}>
            {request.cancelText || 'Không'}
          </button>
          <button type="button" className="btn-primary" onClick={() => close(true)} autoFocus
            style={{ padding: '8px 18px', fontSize: '0.86rem' }}>
            {request.confirmText || 'Đồng ý'}
          </button>
        </div>
      </div>
    </div>
  );
}
