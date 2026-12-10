import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChefHat, Pencil, Plus, Search, Trash2, UtensilsCrossed } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { deleteMenuItem, getDishCost, getMenuItems, getRecipes } from '../../services/menuService.js';
import { BRANCH_ALL } from '../../services/mockDashboardData.js';
import { formatEGP } from '../../utils/dashboard.js';
import { ACTIONS, can, canSeeFinancials, MODULES } from '../../utils/permissions.js';
import TextField from '../../components/common/TextField.jsx';
import Button from '../../components/common/Button.jsx';
import Alert from '../../components/common/Alert.jsx';
import { StatCard } from '../../components/dashboard/StatCard.jsx';

/**
 * Menu page: dishes with search + category filter, price and dish cost
 * (owner/manager only — kitchen sees names and recipes, never money),
 * and an expandable recipe view (active version + older versions).
 */
export function MenuPage() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [data, setData] = useState(null);
  const [costs, setCosts] = useState({});
  const [recipesByItem, setRecipesByItem] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [expandedId, setExpandedId] = useState(null);
  const [recipesLoading, setRecipesLoading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);

  const showMoney = canSeeFinancials(user?.role);
  const canManage = can(user?.role, MODULES.MENU_ITEMS, ACTIONS.CREATE);
  const canDelete = can(user?.role, MODULES.MENU_ITEMS, ACTIONS.DELETE);

  // Dish cost needs one concrete branch; "all branches" falls back to Tanta.
  const costBranchId = activeBranchId === BRANCH_ALL ? 'br-tanta' : activeBranchId;

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getMenuItems(user?.role);
      setData(result);
      if (canSeeFinancials(user?.role)) {
        const entries = await Promise.all(
          result.items.map(async (item) => {
            try {
              return [item.id, await getDishCost(item.id, costBranchId, user?.role)];
            } catch {
              return [item.id, null];
            }
          }),
        );
        setCosts(Object.fromEntries(entries));
      }
    } catch {
      setError('تعذّر تحميل المنيو. جرّب تاني.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBranchId]);

  const categories = useMemo(() => {
    const set = new Set((data?.items ?? []).map((item) => item.category));
    return [...set].sort();
  }, [data]);

  const visible = useMemo(() => {
    const q = query.trim();
    return (data?.items ?? []).filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (q && !item.name.includes(q) && !item.category.includes(q)) return false;
      return true;
    });
  }, [data, query, categoryFilter]);

  const avgMarginPct = useMemo(() => {
    const margins = Object.values(costs).filter((c) => c?.marginPct !== null && c?.marginPct !== undefined);
    if (margins.length === 0) return null;
    return Math.round((margins.reduce((sum, c) => sum + c.marginPct, 0) / margins.length) * 100) / 100;
  }, [costs]);

  const withRecipe = useMemo(
    () => (data?.items ?? []).filter((item) => item.activeRecipeVersion).length,
    [data],
  );

  const toggleRecipes = async (itemId) => {
    if (expandedId === itemId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(itemId);
    if (recipesByItem[itemId]) return;
    setRecipesLoading(true);
    try {
      const result = await getRecipes(itemId, user?.role);
      setRecipesByItem((prev) => ({ ...prev, [itemId]: result.recipes }));
    } catch {
      setRecipesByItem((prev) => ({ ...prev, [itemId]: [] }));
    } finally {
      setRecipesLoading(false);
    }
  };

  const handleDelete = async (itemId) => {
    setBusyId(itemId);
    setActionError(null);
    try {
      await deleteMenuItem(itemId, user?.role);
      setConfirmDeleteId(null);
      await load();
    } catch (err) {
      setActionError(err?.message ?? 'تعذّر حذف الطبق. حاول تاني.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="page-head">
        <h1>المنيو</h1>
        <p>بنحمّل الأطباق…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-head">
        <h1>المنيو</h1>
        <Alert tone="error">{error}</Alert>
        <Button onClick={load}>حاول تاني</Button>
      </div>
    );
  }

  return (
    <div>
      <div className="page-head">
        <h1>المنيو</h1>
        <p>{branchName} — الأطباق والوصفات وتكلفة كل طبق.</p>
        {activeBranchId === BRANCH_ALL && showMoney && (
          <p>التكلفة محسوبة على فرع طنطا (لازم فرع واحد لحساب التكلفة).</p>
        )}
        {canManage && (
          <div className="page-actions">
            <Link className="btn btn--primary" to="/menu/new">
              <Plus size={18} aria-hidden /> طبق جديد
            </Link>
          </div>
        )}
      </div>

      {actionError && <Alert tone="error">{actionError}</Alert>}

      <div className="stat-grid">
        <StatCard icon={UtensilsCrossed} label="أطباق" value={data?.itemsCount ?? 0} />
        {showMoney && (
          <StatCard
            icon={ChefHat}
            label="متوسط هامش الربح"
            value={avgMarginPct === null ? '—' : `${avgMarginPct.toLocaleString('ar-EG')}%`}
          />
        )}
        <StatCard icon={ChefHat} label="أطباق ليها وصفة" value={`${withRecipe} من ${data?.itemsCount ?? 0}`} />
      </div>

      <div className="inv-toolbar">
        <TextField
          id="menu-search"
          label="ابحث عن طبق"
          icon={Search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="مثال: تشيكن برجر"
        />
        <div className="inv-filters" role="group" aria-label="فلتر حسب الفئة">
          <button
            type="button"
            className={`filter-chip ${categoryFilter === 'all' ? 'filter-chip--active' : ''}`}
            onClick={() => setCategoryFilter('all')}
          >
            الكل
          </button>
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              className={`filter-chip ${categoryFilter === category ? 'filter-chip--active' : ''}`}
              onClick={() => setCategoryFilter(category)}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="card__empty">مفيش أطباق مطابقة للبحث.</div>
      ) : (
        <div className="menu-grid">
          {visible.map((item) => {
            const cost = costs[item.id];
            const recipes = recipesByItem[item.id];
            const isExpanded = expandedId === item.id;
            return (
              <article key={item.id} className="menu-card">
                <div className="menu-card__head">
                  <div>
                    <h2>{item.name}</h2>
                    <span className="pill pill--ok">{item.category}</span>
                    {item.activeRecipeVersion && (
                      <span className="pill">وصفة v{item.activeRecipeVersion}</span>
                    )}
                  </div>
                  {showMoney && item.price !== undefined && (
                    <strong className="menu-card__price">{formatEGP(item.price)}</strong>
                  )}
                </div>

                {showMoney && cost?.hasRecipe && (
                  <dl className="menu-card__cost">
                    <div>
                      <dt>التكلفة</dt>
                      <dd>{formatEGP(cost.totalCost)}</dd>
                    </div>
                    <div>
                      <dt>هامش الربح</dt>
                      <dd>
                        {formatEGP(cost.margin)}
                        {cost.marginPct !== null && cost.marginPct !== undefined
                          ? ` (${cost.marginPct.toLocaleString('ar-EG')}%)`
                          : ''}
                      </dd>
                    </div>
                  </dl>
                )}
                {showMoney && cost && !cost.hasRecipe && (
                  <p className="menu-card__hint">الطبق ده لسه مالوش وصفة — ضيفها من التعديل.</p>
                )}

                <div className="card-actions">
                  <Button variant="secondary" onClick={() => toggleRecipes(item.id)}>
                    {isExpanded ? 'اخفي الوصفة' : 'شوف الوصفة'}
                  </Button>
                  {canManage && (
                    <Link className="btn btn--secondary" to={`/menu/${item.id}/edit`}>
                      <Pencil size={16} aria-hidden /> تعديل
                    </Link>
                  )}
                  {canDelete && (
                    <Button
                      variant="danger"
                      loading={busyId === item.id}
                      onClick={() => setConfirmDeleteId(item.id)}
                    >
                      <Trash2 size={16} aria-hidden /> حذف
                    </Button>
                  )}
                </div>

                {confirmDeleteId === item.id && (
                  <div className="menu-card__confirm">
                    <p>متأكد إنك عايز تحذف «{item.name}»؟ مينفعش تحذفه لو عليه مبيعات مسجّلة.</p>
                    <div className="card-actions">
                      <Button variant="danger" loading={busyId === item.id} onClick={() => handleDelete(item.id)}>
                        أيوه، احذفه
                      </Button>
                      <Button variant="secondary" onClick={() => setConfirmDeleteId(null)}>
                        إلغاء
                      </Button>
                    </div>
                  </div>
                )}

                {isExpanded && (
                  <div className="recipe-view">
                    {recipesLoading && !recipes ? (
                      <p>بنحمّل الوصفة…</p>
                    ) : !recipes || recipes.length === 0 ? (
                      <p>الطبق ده لسه مالوش وصفة.</p>
                    ) : (
                      recipes.map((recipe) => (
                        <section key={recipe.id} className="recipe-version">
                          <h3>
                            الوصفة v{recipe.version}
                            {recipe.isActive && <span className="pill pill--ok">النشطة</span>}
                          </h3>
                          <p className="recipe-version__meta">
                            {recipe.createdBy ? `بواسطة ${recipe.createdBy}` : ''}
                            {recipe.createdAt ? ` — ${new Date(recipe.createdAt).toLocaleDateString('ar-EG')}` : ''}
                          </p>
                          <ul className="recipe-list">
                            {recipe.items.map((line) => (
                              <li key={line.ingredientId}>
                                <span>{line.ingredientName}</span>
                                <strong>
                                  {line.qty.toLocaleString('ar-EG')} {line.unit}
                                </strong>
                              </li>
                            ))}
                          </ul>
                        </section>
                      ))
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
