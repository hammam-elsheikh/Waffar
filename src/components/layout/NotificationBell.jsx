import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useBranch } from '../../context/BranchContext.jsx';
import { getNotifications, markAllNotificationsRead, markNotificationRead } from '../../services/dashboardService.js';
import { timeAgo } from '../../utils/dashboard.js';

const TYPE_TONE = Object.freeze({
  expiry: 'error',
  waste_review: 'error',
  count: 'warning',
  low_stock: 'warning',
  receipt: 'ok',
});

export function NotificationBell() {
  const { activeBranchId } = useBranch();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const panelRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    getNotifications(activeBranchId).then((list) => {
      if (!cancelled) setItems(list);
    });
    return () => {
      cancelled = true;
    };
  }, [activeBranchId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open ]);

  const unread = items.filter((n) => !n.read).length;

  const handleOpen = async (item) => {
    await markNotificationRead(item.id);
    setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
    setOpen(false);
  };

  const handleMarkAll = async () => {
    await markAllNotificationsRead(activeBranchId);
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <div className="notif" ref={panelRef}>
      <button
        type="button"
        className="icon-btn notif__btn"
        aria-label={unread > 0 ? `الإشعارات — ${unread} غير مقروءة` : 'الإشعارات'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Bell size={20} aria-hidden />
        {unread > 0 && <span className="notif__badge">{unread}</span>}
      </button>

      {open && (
        <>
          <button type="button" className="notif__backdrop" aria-label="إغلاق الإشعارات" onClick={() => setOpen(false)} />
          <div className="notif__panel" role="dialog" aria-label="الإشعارات">
            <div className="notif__head">
              <strong>الإشعارات</strong>
              {unread > 0 && (
                <button type="button" className="link-btn notif__mark-all" onClick={handleMarkAll}>
                  <CheckCheck size={16} aria-hidden />
                  تحديد الكل كمقروء
                </button>
              )}
            </div>
            {items.length === 0 ? (
              <p className="notif__empty">مفيش إشعارات حالياً.</p>
            ) : (
              <ul className="notif__list">
                {items.map((item) => (
                  <li key={item.id}>
                    <Link to={item.link} className={`notif__item ${item.read ? 'notif__item--read' : ''}`} onClick={() => handleOpen(item)}>
                      <span className={`notif__dot notif__dot--${TYPE_TONE[item.type] ?? 'ok'}`} aria-hidden />
                      <span className="notif__text">
                        <span className="notif__title">{item.title}</span>
                        <span className="notif__body">{item.body}</span>
                        <span className="notif__meta">
                          {item.branchName} · {timeAgo(item.createdAt)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
