import { useEffect, useMemo, useState } from 'react';
import { getAuditLog, getBranches, getUsers } from '../../services/adminService.js';
import { auditActionLabel } from '../../utils/admin.js';
import { timeAgo } from '../../utils/dashboard.js';
import TextField from '../../components/common/TextField.jsx';
import SelectField from '../../components/common/SelectField.jsx';
import Button from '../../components/common/Button.jsx';
import Alert from '../../components/common/Alert.jsx';

/** Known audit actions, for the action filter (new ones still show as-is). */
const ACTION_OPTIONS = Object.freeze([
  'auth.login',
  'auth.logout',
  'auth.register',
  'auth.password.changed',
  'auth.profile.updated',
  'auth.password_reset.requested',
  'auth.password_reset.completed',
  'auth.invite.accepted',
  'admin.user.created',
  'admin.user.updated',
  'admin.user.deleted',
  'admin.branch.created',
  'admin.branch.updated',
  'admin.branch.deleted',
  'admin.settings.updated',
  'inventory.purchase_order.created',
  'inventory.purchase_order.sent',
  'inventory.receipt.created',
  'inventory.ingredient.created',
  'inventory.ingredient.updated',
  'inventory.supplier.created',
  'waste.logged',
  'waste.approved',
  'waste.rejected',
  'count.created',
  'count.submitted',
  'count.approved',
]);

/**
 * Audit log (owner/admin only — the backend 403s every other role).
 * Read-only: newest first, paginated, filtered by user / branch / action /
 * date range. The branch filter matches the acting user's branch — the log
 * rows themselves carry no branch.
 */
export function AdminAuditLogPage() {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [userFilter, setUserFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [users, setUsers] = useState([]);
  const [branches, setBranches] = useState([]);

  const branchName = useMemo(() => {
    const map = new Map(branches.map((b) => [b.id, b.name]));
    return (id) => map.get(id) ?? '—';
  }, [branches]);

  const load = async (nextPage = 1) => {
    setLoading(true);
    setError(null);
    try {
      const { logs: rows, pagination: pg } = await getAuditLog({
        page: nextPage,
        userId: userFilter || undefined,
        branchId: branchFilter || undefined,
        action: actionFilter || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      setLogs(rows);
      setPagination(pg);
      setPage(nextPage);
    } catch (err) {
      setError(err?.message ?? 'تعذّر تحميل سجل التدقيق. جرّب تاني.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getUsers({ page: 1 })
      .then(({ users: list }) => setUsers(list))
      .catch(() => setUsers([]));
    getBranches()
      .then((list) => setBranches(list))
      .catch(() => setBranches([]));
  }, []);

  useEffect(() => {
    load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userFilter, branchFilter, actionFilter, dateFrom, dateTo]);

  return (
    <div>
      <div className="page-head">
        <h1>سجل التدقيق</h1>
        <p>كل الأحداث المهمة في النظام — مين عمل إيه وإمتى. للقراءة بس، ومفيش حاجة هنا بتتمسح.</p>
      </div>

      {error && (
        <Alert variant="error">
          {error}{' '}
          <button type="button" className="btn btn--secondary" onClick={() => load(page)}>
            حاول تاني
          </button>
        </Alert>
      )}

      <div className="inv-toolbar">
        <SelectField
          id="audit-user"
          label="المستخدم"
          value={userFilter}
          onChange={(e) => setUserFilter(e.target.value)}
          options={users.map((u) => ({ value: String(u.id), label: `${u.fullName} (${u.email})` }))}
          placeholder="كل المستخدمين"
        />
        <SelectField
          id="audit-branch"
          label="الفرع"
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          options={branches.map((b) => ({ value: b.id, label: b.name }))}
          placeholder="كل الفروع"
        />
        <SelectField
          id="audit-action"
          label="الحدث"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          options={ACTION_OPTIONS.map((a) => ({ value: a, label: auditActionLabel(a) }))}
          placeholder="كل الأحداث"
        />
        <TextField
          id="audit-date-from"
          label="من تاريخ"
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
        />
        <TextField
          id="audit-date-to"
          label="إلى تاريخ"
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="card"><p className="card__empty">بنحمّل السجل…</p></div>
      ) : logs.length === 0 ? (
        <div className="card"><p className="card__empty">مفيش أحداث مطابقة للفلاتر دي.</p></div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>المستخدم</th>
                <th>الحدث</th>
                <th>الموضوع</th>
                <th>الفرع</th>
                <th>الوقت</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td>
                    {l.userName ?? '—'}
                    {l.userEmail && <span className="list-row__sub">{l.userEmail}</span>}
                  </td>
                  <td>
                    {auditActionLabel(l.action)}
                    <span className="list-row__sub">{l.action}</span>
                  </td>
                  <td>
                    {l.subjectType && l.subjectId ? `${l.subjectType}: ${l.subjectId}` : '—'}
                  </td>
                  <td>{l.userBranchId ? branchName(l.userBranchId) : 'كل الفروع'}</td>
                  <td title={l.createdAt ? new Date(l.createdAt).toLocaleString('ar-EG') : ''}>
                    {l.createdAt ? timeAgo(l.createdAt) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagination && pagination.lastPage > 1 && (
        <div className="form-actions">
          <Button variant="secondary" disabled={page <= 1} onClick={() => load(page - 1)}>
            السابق
          </Button>
          <span>
            صفحة {page} من {pagination.lastPage} ({pagination.total} حدث)
          </span>
          <Button variant="secondary" disabled={page >= pagination.lastPage} onClick={() => load(page + 1)}>
            التالي
          </Button>
        </div>
      )}
    </div>
  );
}
