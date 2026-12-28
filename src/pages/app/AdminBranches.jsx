import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { deleteBranch, getBranches } from '../../services/adminService.js';
import { ACTIONS, MODULES, can } from '../../utils/permissions.js';
import Button from '../../components/common/Button.jsx';
import Alert from '../../components/common/Alert.jsx';

/**
 * Admin branches list. Reads are owner/admin/manager (matrix VIEW); writes
 * are owner/admin only — the create/edit/delete buttons hide for managers.
 * Delete is refused with 422 while the branch still has users, stock
 * batches, or open purchase orders; the server's message is shown.
 */
export function AdminBranchesPage() {
  const { user } = useAuth();
  const canCreate = can(user?.role, MODULES.BRANCHES, ACTIONS.CREATE);
  const canUpdate = can(user?.role, MODULES.BRANCHES, ACTIONS.UPDATE);
  const canDelete = can(user?.role, MODULES.BRANCHES, ACTIONS.DELETE);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setBranches(await getBranches());
    } catch (err) {
      setError(err?.message ?? 'تعذّر تحميل الفروع. جرّب تاني.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = async (id) => {
    setBusyId(id);
    setActionError(null);
    try {
      await deleteBranch(id, user);
      setConfirmDeleteId(null);
      await load();
    } catch (err) {
      setActionError(err?.message ?? 'تعذّر حذف الفرع. حاول تاني.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="page-head">
        <h1>الفروع</h1>
        <p>فروع المطعم. معرّف الفرع ثابت بعد إنشائه، والفرع المستخدم (فيه مستخدمين أو مخزون أو طلبات شراء مفتوحة) مينفعش يتمسح.</p>
      </div>

      <div className="page-actions">
        {canCreate && (
          <Link className="btn btn--primary" to="/admin/branches/new">
            <Plus size={20} aria-hidden="true" /> فرع جديد
          </Link>
        )}
      </div>

      {error && (
        <Alert variant="error">
          {error}{' '}
          <button type="button" className="btn btn--secondary" onClick={load}>
            حاول تاني
          </button>
        </Alert>
      )}
      {actionError && <Alert variant="error">{actionError}</Alert>}

      {loading ? (
        <div className="card"><p className="card__empty">بنحمّل الفروع…</p></div>
      ) : branches.length === 0 ? (
        <div className="card"><p className="card__empty">مفيش فروع مسجّلة.</p></div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>المعرّف</th>
                <th>الاسم</th>
                <th>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {branches.map((b) => (
                <tr key={b.id}>
                  <td dir="ltr" style={{ textAlign: 'right' }}>{b.id}</td>
                  <td>{b.name}</td>
                  <td>
                    <div className="card-actions">
                      {canUpdate && (
                        <Link className="btn btn--secondary" to={`/admin/branches/${b.id}/edit`} aria-label={`تعديل ${b.name}`}>
                          <Pencil size={18} aria-hidden="true" /> تعديل
                        </Link>
                      )}
                      {canDelete && (confirmDeleteId === b.id ? (
                        <>
                          <Button
                            variant="danger"
                            loading={busyId === b.id}
                            onClick={() => handleDelete(b.id)}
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
                          aria-label="حذف الفرع"
                          title="حذف"
                          onClick={() => setConfirmDeleteId(b.id)}
                        >
                          <Trash2 size={18} aria-hidden="true" />
                        </Button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
