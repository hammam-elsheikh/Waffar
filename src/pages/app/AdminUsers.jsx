import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { deleteUser, getUsers } from '../../services/adminService.js';
import { ROLE_META, ROLES } from '../../utils/roles.js';
import { ACTIONS, MODULES, can } from '../../utils/permissions.js';
import { countOwners, isLastOwner } from '../../utils/admin.js';
import TextField from '../../components/common/TextField.jsx';
import SelectField from '../../components/common/SelectField.jsx';
import Button from '../../components/common/Button.jsx';
import Alert from '../../components/common/Alert.jsx';

/**
 * Admin users list. Reads are owner/admin/manager (matrix VIEW); writes
 * are owner/admin only — the create/edit/delete buttons hide for managers.
 * Delete is refused for your own account and for the last owner; the reason
 * is shown next to the disabled button, and a server refusal is surfaced
 * as an alert too.
 */
export function AdminUsersPage() {
  const { user } = useAuth();
  const canCreate = can(user?.role, MODULES.USERS, ACTIONS.CREATE);
  const canUpdate = can(user?.role, MODULES.USERS, ACTIONS.UPDATE);
  const canDelete = can(user?.role, MODULES.USERS, ACTIONS.DELETE);
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const ownerCount = useMemo(() => countOwners(users), [users]);

  const load = async (nextPage = 1) => {
    setLoading(true);
    setError(null);
    try {
      const { users: list, pagination: pg } = await getUsers({ page: nextPage, role: roleFilter || undefined });
      setUsers(list);
      setPagination(pg);
      setPage(nextPage);
    } catch (err) {
      setError(err?.message ?? 'تعذّر تحميل المستخدمين. جرّب تاني.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleFilter]);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return users;
    return users.filter(
      (u) => u.fullName.includes(q) || u.email.toLowerCase().includes(q.toLowerCase()),
    );
  }, [users, query]);

  const handleDelete = async (id) => {
    setBusyId(id);
    setActionError(null);
    try {
      await deleteUser(id, user);
      setConfirmDeleteId(null);
      await load(page);
    } catch (err) {
      setActionError(err?.message ?? 'تعذّر حذف المستخدم. حاول تاني.');
    } finally {
      setBusyId(null);
    }
  };

  /** Why the delete button is disabled for this row, if it is. */
  const deleteDisabledReason = (target) => {
    if (String(target.id) === String(user?.id)) return 'ده حسابك انت — مينفعش تحذفه.';
    if (isLastOwner(users, target.id)) return 'ده آخر مالك في النظام — مينفعش يتمسح.';
    return null;
  };

  const roleOptions = Object.values(ROLES).map((r) => ({ value: r, label: ROLE_META[r].labelAr }));

  return (
    <div>
      <div className="page-head">
        <h1>المستخدمين</h1>
        <p>حسابات النظام وأدوارها وفروعها. الحذف نهائي من ناحية الاستخدام — الحساب بيتقفل وبيفضّل بريده محجوز.</p>
      </div>

      <div className="page-actions">
        {canCreate && (
          <Link className="btn btn--primary" to="/admin/users/new">
            <Plus size={20} aria-hidden="true" /> مستخدم جديد
          </Link>
        )}
      </div>

      {error && (
        <Alert variant="error">
          {error}{' '}
          <button type="button" className="btn btn--secondary" onClick={() => load(page)}>
            حاول تاني
          </button>
        </Alert>
      )}
      {actionError && <Alert variant="error">{actionError}</Alert>}

      <div className="inv-toolbar">
        <TextField
          id="user-search"
          label="ابحث بالاسم أو البريد"
          icon={Search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="مثال: سارة أو keeper@waffer.test"
        />
        <SelectField
          id="role-filter"
          label="الدور"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          options={roleOptions}
          placeholder="كل الأدوار"
        />
      </div>

      {loading ? (
        <div className="card"><p className="card__empty">بنحمّل المستخدمين…</p></div>
      ) : filtered.length === 0 ? (
        <div className="card"><p className="card__empty">مفيش مستخدمين مطابقين للبحث.</p></div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>الاسم</th>
                <th>البريد</th>
                <th>الدور</th>
                <th>الفرع</th>
                <th>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => {
                const disabledReason = deleteDisabledReason(u);
                const isSelf = String(u.id) === String(user?.id);
                return (
                  <tr key={u.id}>
                    <td>
                      {u.fullName}
                      {isSelf && <span className="pill pill--ok">أنت</span>}
                    </td>
                    <td dir="ltr" style={{ textAlign: 'right' }}>{u.email}</td>
                    <td>{u.roleLabel ?? ROLE_META[u.role]?.labelAr ?? u.role}</td>
                    <td>{u.branchName ?? '—'}</td>
                    <td>
                      <div className="card-actions">
                        {canUpdate && (
                          <Link className="btn btn--secondary" to={`/admin/users/${u.id}/edit`} aria-label={`تعديل ${u.fullName}`}>
                            <Pencil size={18} aria-hidden="true" /> تعديل
                          </Link>
                        )}
                        {canDelete && (confirmDeleteId === u.id ? (
                          <>
                            <Button
                              variant="danger"
                              loading={busyId === u.id}
                              onClick={() => handleDelete(u.id)}
                            >
                              <Trash2 size={18} aria-hidden="true" /> أكّد الحذف
                            </Button>
                            <Button variant="secondary" onClick={() => setConfirmDeleteId(null)}>
                              إلغاء
                            </Button>
                          </>
                        ) : (
                          <Button
                            variant="danger"
                            className="btn--icon-only"
                            disabled={Boolean(disabledReason)}
                            title={disabledReason ?? 'حذف'}
                            aria-label="حذف المستخدم"
                            onClick={() => setConfirmDeleteId(u.id)}
                          >
                            <Trash2 size={18} aria-hidden="true" />
                          </Button>
                        ))}
                      </div>
                      {disabledReason && <p className="field__hint">{disabledReason}</p>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pagination && pagination.lastPage > 1 && (
        <div className="form-actions">
          <Button
            variant="secondary"
            disabled={page <= 1}
            onClick={() => load(page - 1)}
          >
            السابق
          </Button>
          <span>
            صفحة {page} من {pagination.lastPage} ({pagination.total} مستخدم)
          </span>
          <Button
            variant="secondary"
            disabled={page >= pagination.lastPage}
            onClick={() => load(page + 1)}
          >
            التالي
          </Button>
        </div>
      )}

      {ownerCount <= 1 && (
        <p className="field__hint">تنبيه: فيه مالك واحد بس في النظام. لازم تضيف مالك تاني قبل ما تغيّر دور المالك الحالي أو تحذفه.</p>
      )}
    </div>
  );
}
