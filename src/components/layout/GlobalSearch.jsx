import { useEffect, useRef, useState } from 'react';
import { Package, Search, Store, UtensilsCrossed, X } from 'lucide-react';
import { useBranch } from '../../context/BranchContext.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { canSeeFinancials } from '../../utils/permissions.js';
import { searchAll } from '../../services/dashboardService.js';
import { formatEGP } from '../../utils/dashboard.js';

export function GlobalSearch({ open, onClose }) {
  const { activeBranchId } = useBranch();
  const { user } = useAuth();
  const showPrices = user ? canSeeFinancials(user.role) : false;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setResults(null);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open ]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      setSearching(false);
      return undefined;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      const res = await searchAll(q, activeBranchId);
      setResults(res);
      setSearching(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, activeBranchId]);

  if (!open) return null;

  const total = results ? results.materials.length + results.suppliers.length + results.menuItems.length : 0;

  return (
    <div className="search-overlay" role="dialog" aria-label="بحث شامل" onClick={onClose}>
      <div className="search-panel" onClick={(e) => e.stopPropagation()}>
        <div className="search-panel__bar">
          <Search size={20} aria-hidden />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن خامة أو مورد أو طبق…"
            aria-label="ابحث عن خامة أو مورد أو طبق"
          />
          <button type="button" className="icon-btn" aria-label="إغلاق البحث" onClick={onClose}>
            <X size={20} aria-hidden />
          </button>
        </div>

        <div className="search-panel__results">
          {query.trim().length < 2 && <p className="search-panel__hint">اكتب حرفين على الأقل — مثال: دجاج، النيل، برجر.</p>}
          {searching && <p className="search-panel__hint">جارٍ البحث…</p>}
          {results && !searching && total === 0 && <p className="search-panel__hint">مفيش نتيجة مطابقة لـ «{query.trim()}».</p>}
          {results && !searching && total > 0 && (
            <>
              {results.materials.length > 0 && (
                <section>
                  <h3 className="search-panel__group">خامات</h3>
                  <ul>
                    {results.materials.map((m) => (
                      <li key={m.id} className="search-row" onClick={onClose}>
                        <Package size={18} aria-hidden />
                        <span className="search-row__text">
                          <span className="search-row__title">{m.name}</span>
                          <span className="search-row__sub">{m.category}</span>
                        </span>
                        <span className={`pill pill--${m.stock < m.parLevel ? 'error' : 'ok'}`}>
                          المتاح {m.stock} {m.baseUnit}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {results.suppliers.length > 0 && (
                <section>
                  <h3 className="search-panel__group">موردون</h3>
                  <ul>
                    {results.suppliers.map((s) => (
                      <li key={s.id} className="search-row" onClick={onClose}>
                        <Store size={18} aria-hidden />
                        <span className="search-row__text">
                          <span className="search-row__title">{s.name}</span>
                          <span className="search-row__sub" dir="ltr">
                            {s.phone}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {results.menuItems.length > 0 && (
                <section>
                  <h3 className="search-panel__group">أطباق</h3>
                  <ul>
                    {results.menuItems.map((d) => (
                      <li key={d.id} className="search-row" onClick={onClose}>
                        <UtensilsCrossed size={18} aria-hidden />
                        <span className="search-row__text">
                          <span className="search-row__title">{d.name}</span>
                          <span className="search-row__sub">{d.category}</span>
                        </span>
                        {showPrices && <span className="search-row__price">{formatEGP(d.price)}</span>}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
