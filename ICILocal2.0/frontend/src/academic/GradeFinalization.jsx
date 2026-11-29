import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { Button, Dialog, ProgressMeter, StatTile, StatusChip } from '../ui/components.jsx';
import {
  approveSubjectOffering,
  deriveReadinessState,
  finalizeGradingScope,
  getGradingScope,
  listGradingScopes,
  lockGradingSubmissions,
  reopenGradingSubmissions,
  updateGradingDeadline,
} from './gradeFinalizationApi.js';
import './grade-finalization.css';

const filterKeys = ['academicYear', 'gradingPeriod', 'gradeLevel', 'section'];
const filterLabels = {
  academicYear: 'Academic year',
  gradingPeriod: 'Grading period',
  gradeLevel: 'Grade level',
  section: 'Section',
};

const uniqueValues = (items, key) => [...new Set(items.map(item => item[key]))].sort();

function localInputValue(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function toIso(value) {
  return new Date(value).toISOString();
}

function formatDate(value) {
  if (!value) return 'No deadline set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function stateTone(readinessState) {
  if (readinessState === 'Approved') return 'success';
  if (readinessState === 'Needs approval') return 'attention';
  return 'blocked';
}

export default function GradeFinalization() {
  const { user } = useAuth();
  const actor = user?.fullName || 'Registrar staff';

  const [scopes, setScopes] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [scope, setScope] = useState(null);
  const [deadlineInput, setDeadlineInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Confirm dialogs: 'lock' | 'reopen' | 'finalize' | null
  const [dialogMode, setDialogMode] = useState(null);
  const [reopenReason, setReopenReason] = useState('');

  async function refresh(preferredId = selectedId) {
    setError('');
    try {
      const result = await listGradingScopes();
      setScopes(result.items);
      const nextId = result.items.some(item => item.id === preferredId) ? preferredId : result.items[0]?.id || '';
      setSelectedId(nextId);
      if (nextId) {
        const nextScope = await getGradingScope(nextId);
        setScope(nextScope);
        setDeadlineInput(localInputValue(nextScope.deadline));
      } else {
        setScope(null);
      }
    } catch (requestError) {
      setError(requestError.message || 'Grading scopes could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Periodically check whether an active deadline passed.
  useEffect(() => {
    if (!selectedId || scope?.lockedAt || scope?.finalizedAt) return undefined;
    const timer = window.setInterval(async () => {
      try {
        const updated = await getGradingScope(selectedId);
        setScope(updated);
        setScopes(current => current.map(item => (item.id === updated.id ? updated : item)));
        if (updated.lockedAt) {
          setNotice('The configured deadline passed. Submissions are now locked.');
          setDeadlineInput(localInputValue(updated.deadline));
        }
      } catch (requestError) {
        setError(requestError.message || 'Grading scope could not be refreshed.');
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [selectedId, scope?.lockedAt, scope?.finalizedAt]);

  const selectedFilters = scope ? Object.fromEntries(filterKeys.map(key => [key, scope[key]])) : {};
  const filterOptions = useMemo(
    () =>
      Object.fromEntries(
        filterKeys.map((key, index) => {
          const candidates = scopes.filter(item =>
            filterKeys.slice(0, index).every(previous => item[previous] === selectedFilters[previous])
          );
          return [key, uniqueValues(candidates, key)];
        })
      ),
    [scopes, scope]
  );

  function chooseFilter(key, value) {
    const index = filterKeys.indexOf(key);
    const nextFilters = { ...selectedFilters, [key]: value };
    const match = scopes.find(item =>
      filterKeys.slice(0, index + 1).every(filter => item[filter] === nextFilters[filter])
    );
    if (match) {
      setNotice('');
      refresh(match.id);
    }
  }

  function applyUpdatedScope(updated) {
    setScope(updated);
    setScopes(current => current.map(item => (item.id === updated.id ? updated : item)));
    setDeadlineInput(localInputValue(updated.deadline));
  }

  async function handleSaveDeadline(event) {
    event.preventDefault();
    if (!scope || !deadlineInput) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await updateGradingDeadline(scope.id, toIso(deadlineInput), actor);
      applyUpdatedScope(updated);
      setNotice(
        updated.lockReason === 'deadline'
          ? 'The configured deadline is already due. Submissions are now locked.'
          : 'Submission deadline saved.'
      );
    } catch (requestError) {
      setError(requestError.message || 'The deadline could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveOffering(offering) {
    if (!scope) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await approveSubjectOffering(scope.id, offering.id, actor);
      applyUpdatedScope(updated);
      setNotice(`${offering.subject} marked as Approved.`);
    } catch (requestError) {
      setError(requestError.message || 'The subject could not be approved.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmLock() {
    if (!scope) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await lockGradingSubmissions(scope.id, actor);
      applyUpdatedScope(updated);
      setDialogMode(null);
      setNotice('Submissions locked. Subject teachers can no longer edit grades while locked.');
    } catch (requestError) {
      setError(requestError.message || 'Submissions could not be locked.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReopen() {
    if (!scope || !reopenReason.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await reopenGradingSubmissions(scope.id, reopenReason.trim(), actor);
      applyUpdatedScope(updated);
      setDialogMode(null);
      setReopenReason('');
      setNotice('Submissions reopened. Teachers can resume submitting grades.');
    } catch (requestError) {
      setError(requestError.message || 'Submissions could not be reopened.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmFinalize() {
    if (!scope) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await finalizeGradingScope(scope.id, actor);
      applyUpdatedScope(updated);
      setDialogMode(null);
      setNotice('Grades finalized and locked for this section and grading period.');
    } catch (requestError) {
      setError(requestError.message || 'The grading scope could not be finalized.');
    } finally {
      setBusy(false);
    }
  }

  const offerings = useMemo(
    () =>
      (scope?.offerings || []).map(offering => ({
        ...offering,
        readinessState: offering.readinessState || deriveReadinessState(offering),
      })),
    [scope]
  );

  const isFinalized = Boolean(scope?.finalizedAt);
  const isLocked = Boolean(scope?.lockedAt || scope?.finalizedAt);
  const approvedCount = offerings.filter(item => item.readinessState === 'Approved').length;
  const blockingOfferings = offerings.filter(item => item.readinessState !== 'Approved');
  const blockingCount = blockingOfferings.length;
  const totalStudents = offerings.length ? Math.max(...offerings.map(item => item.totalRecords || 0)) : 0;
  const studentsWithAllGrades = offerings.length
    ? Math.min(...offerings.map(item => item.submittedRecords || 0))
    : 0;
  const canFinalize = !isFinalized && offerings.length > 0 && blockingCount === 0;
  const scopeLabel = scope
    ? `${scope.academicYear} / ${scope.gradingPeriod} / ${scope.gradeLevel} / ${scope.section}`
    : '';

  return (
    <div className="gf-screen">
      <header className="gf-heading">
        <p className="eyebrow">Academic records · Registrar staff</p>
        <h1>Grade Finalization</h1>
        <p>Check subject readiness, set the submission deadline, lock submissions, and finalize section grades.</p>
      </header>

      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {error && (
        <div className="notice notice-error" role="alert">
          {error}{' '}
          <Button variant="secondary" onClick={() => refresh()}>
            Retry
          </Button>
        </div>
      )}
      {loading && <p role="status">Loading grading scopes…</p>}
      {!loading && !error && !scopes.length && (
        <div className="empty-state">
          <h2>No grading scopes available</h2>
          <p>Grading scopes will appear here once sections and grading periods are configured.</p>
        </div>
      )}

      {scope && (
        <>
          {/* Compact scope row with Open/Locked chip and small "Not yet enforced" chip */}
          <section className="gf-scope-bar" aria-label="Grading scope selection">
            {filterKeys.map(key => (
              <label key={key} className="gf-field">
                {filterLabels[key]}
                <select
                  aria-label={filterLabels[key]}
                  value={scope[key]}
                  disabled={busy}
                  onChange={event => chooseFilter(key, event.target.value)}
                >
                  {filterOptions[key].map(value => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            ))}

            <div className="gf-scope-chips">
              <StatusChip tone={isFinalized ? 'info' : isLocked ? 'blocked' : 'success'}>
                {isFinalized ? 'Finalized' : isLocked ? 'Locked' : 'Open'}
              </StatusChip>
              <StatusChip tone="attention" title="Deadline and lock controls await ICI2-25 backend enforcement">
                Not yet enforced
              </StatusChip>
            </div>
          </section>

          {/* Summary tiles */}
          <section className="gf-tiles" aria-label="Finalization summary">
            <StatTile
              label="Subjects approved"
              value={`${approvedCount} / ${offerings.length}`}
              hint={blockingCount === 0 ? 'All subjects approved' : `${blockingCount} remaining`}
              tone={blockingCount === 0 ? 'success' : 'attention'}
            />
            <StatTile
              label="Students with all grades"
              value={`${studentsWithAllGrades} / ${totalStudents}`}
              hint={`Across ${offerings.length} subject${offerings.length === 1 ? '' : 's'}`}
              tone={studentsWithAllGrades === totalStudents && totalStudents > 0 ? 'success' : undefined}
            />
            <StatTile
              label="Deadline"
              value={scope.deadline ? formatDate(scope.deadline) : 'Not set'}
              hint={
                isFinalized
                  ? 'Finalized'
                  : isLocked
                    ? scope.lockReason === 'deadline'
                      ? 'Auto-locked at deadline'
                      : 'Manually locked'
                    : 'Window open'
              }
            />
            <StatTile
              label="Blocking finalization"
              value={String(blockingCount)}
              hint={
                blockingCount === 0
                  ? 'Ready to finalize'
                  : `${blockingCount} subject${blockingCount === 1 ? '' : 's'} not yet approved`
              }
              tone={blockingCount === 0 ? 'success' : 'blocked'}
            />
          </section>

          {/* Readiness by subject table */}
          <section className="gf-card" aria-labelledby="readiness-heading">
            <div className="gf-card-head">
              <div>
                <h2 id="readiness-heading">Readiness by subject</h2>
                <p>{scopeLabel}</p>
              </div>
              <StatusChip tone={blockingCount === 0 ? 'success' : 'attention'}>
                {blockingCount === 0
                  ? 'All subjects approved'
                  : `${blockingCount} subject${blockingCount === 1 ? '' : 's'} blocking`}
              </StatusChip>
            </div>

            <div className="gf-table-wrap">
              <table className="gf-table">
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Teacher</th>
                    <th>Submitted</th>
                    <th>State</th>
                  </tr>
                </thead>
                <tbody>
                  {offerings.map(offering => {
                    const isBlocking = offering.readinessState !== 'Approved';
                    return (
                      <tr key={offering.id} className={isBlocking ? 'is-blocking' : undefined}>
                        <td>
                          <span className="gf-subject-name">{offering.subject}</span>
                          {offering.unresolvedInc > 0 && (
                            <span className="gf-subject-sub">{offering.unresolvedInc} unresolved INC</span>
                          )}
                          {isFinalized && offering.finalizedGradeRecords != null && (
                            <span className="gf-subject-sub">
                              Finalized: {offering.finalizedGradeRecords} grades + {offering.finalizedIncRecords || 0} INC
                            </span>
                          )}
                        </td>
                        <td>{offering.teacher}</td>
                        <td className="gf-meter-cell">
                          <ProgressMeter
                            label={`${offering.subject} submitted`}
                            value={offering.submittedRecords}
                            max={offering.totalRecords}
                            valueText={`${offering.submittedRecords} / ${offering.totalRecords}`}
                          />
                        </td>
                        <td>
                          <div className="gf-state-cell">
                            <StatusChip tone={stateTone(offering.readinessState)}>
                              {offering.readinessState}
                            </StatusChip>
                            {offering.readinessState === 'Needs approval' && !isFinalized && (
                              <Button
                                variant="secondary"
                                className="gf-inline-approve"
                                disabled={busy}
                                aria-label={`Approve ${offering.subject}`}
                                onClick={() => handleApproveOffering(offering)}
                              >
                                Approve
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Three numbered cards: 1 Deadline, 2 Lock submissions, 3 Finalize */}
          <section className="gf-steps" aria-label="Finalization steps">
            <article className={`gf-step-card${scope.deadline ? ' is-complete' : ''}`}>
              <div className="gf-step-header">
                <span className="gf-step-num" aria-hidden="true">
                  1
                </span>
                <h3>Deadline</h3>
              </div>
              <p className="gf-step-copy">
                Set the cutoff date and time for teachers to submit grades for this section and period.
              </p>
              <form className="gf-step-form" onSubmit={handleSaveDeadline}>
                <label className="gf-field" htmlFor="submission-deadline">
                  Deadline date and time
                  <input
                    id="submission-deadline"
                    type="datetime-local"
                    required
                    value={deadlineInput}
                    disabled={busy || isLocked}
                    onChange={event => setDeadlineInput(event.target.value)}
                  />
                </label>
                {isLocked && (
                  <p className="gf-step-meta">
                    {isFinalized
                      ? 'Finalized scopes cannot edit deadlines.'
                      : 'Reopen submissions in Step 2 to adjust the deadline.'}
                  </p>
                )}
                <Button type="submit" variant="secondary" disabled={busy || isLocked || !deadlineInput}>
                  {busy ? 'Saving…' : 'Save deadline'}
                </Button>
              </form>
            </article>

            <article className={`gf-step-card${isLocked ? ' is-complete' : ''}`}>
              <div className="gf-step-header">
                <span className="gf-step-num" aria-hidden="true">
                  2
                </span>
                <h3>Lock submissions</h3>
              </div>
              <p className="gf-step-copy">
                Freeze teacher grade entry before final review. Locking can be reopened with a documented reason until
                grades are finalized.
              </p>
              <div className="gf-step-meta">
                {isLocked ? (
                  <>
                    <strong>{scope.lockReason === 'deadline' ? 'Locked automatically' : 'Locked manually'}</strong>
                    <div>
                      By {scope.lockedBy || 'Registrar'} · {formatDate(scope.lockedAt)}
                    </div>
                  </>
                ) : (
                  <>
                    <strong>Window is open.</strong> Teachers can still submit grades for unapproved subjects.
                  </>
                )}
              </div>
              <div className="gf-step-actions">
                {!isLocked ? (
                  <Button variant="secondary" disabled={busy} onClick={() => setDialogMode('lock')}>
                    Lock submissions
                  </Button>
                ) : !isFinalized ? (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setReopenReason('');
                      setDialogMode('reopen');
                    }}
                  >
                    Reopen submissions
                  </Button>
                ) : (
                  <Button variant="secondary" disabled>
                    Locked &amp; finalized
                  </Button>
                )}
              </div>
            </article>

            <article className={`gf-step-card${isFinalized ? ' is-complete' : ''}`}>
              <div className="gf-step-header">
                <span className="gf-step-num" aria-hidden="true">
                  3
                </span>
                <h3>Finalize</h3>
              </div>
              <p className="gf-step-copy">
                Seal all approved subject grades into official academic records. Post-finalization edits require a Grade
                Correction request.
              </p>

              {isFinalized ? (
                <div className="gf-step-meta">
                  <strong>Finalized</strong>
                  <div>
                    By {scope.finalizedBy || 'Registrar'} · {formatDate(scope.finalizedAt)}
                  </div>
                </div>
              ) : blockingCount > 0 ? (
                <p className="gf-step-blocker" role="status">
                  {blockingCount} subject{blockingCount === 1 ? '' : 's'} remaining before finalization. Approve every
                  subject above to enable this step.
                </p>
              ) : (
                <div className="gf-step-meta">
                  <strong>All {offerings.length} subjects approved.</strong> Ready to finalize this grading period.
                </div>
              )}

              <div className="gf-step-actions">
                <Button
                  variant="primary"
                  disabled={busy || !canFinalize}
                  onClick={() => setDialogMode('finalize')}
                >
                  {isFinalized ? 'Finalized' : 'Finalize grades'}
                </Button>
              </div>
            </article>
          </section>

          {/* Compact activity history */}
          <section className="gf-card" aria-labelledby="finalization-history-title">
            <div className="gf-card-head">
              <div>
                <h2 id="finalization-history-title">Finalization history</h2>
                <p>Deadline changes, subject approvals, lock/reopen events, and finalization records.</p>
              </div>
            </div>
            {scope.history?.length ? (
              <ol className="gf-history">
                {scope.history.map(item => (
                  <li key={item.id}>
                    <strong>{item.action}</strong>
                    <span className="gf-history-meta">
                      {item.actor} · {formatDate(item.occurredAt)}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="gf-empty-history">No finalization activity recorded for this scope yet.</p>
            )}
          </section>
        </>
      )}

      {/* Confirm Lock Dialog */}
      <Dialog
        open={dialogMode === 'lock' && Boolean(scope)}
        onClose={() => !busy && setDialogMode(null)}
        title="Lock grade submissions?"
        actions={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setDialogMode(null)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={busy} onClick={handleConfirmLock}>
              {busy ? 'Locking…' : 'Confirm lock'}
            </Button>
          </>
        }
      >
        <p>
          This will lock teacher grade submissions for <strong>{scopeLabel}</strong> across all {offerings.length}{' '}
          subjects.
        </p>
        <p>You can reopen submissions with a recorded reason anytime before finalizing grades.</p>
      </Dialog>

      {/* Confirm Reopen Dialog (requires reason) */}
      <Dialog
        open={dialogMode === 'reopen' && Boolean(scope)}
        onClose={() => !busy && setDialogMode(null)}
        title="Reopen grade submissions?"
        actions={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setDialogMode(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy || !reopenReason.trim()}
              onClick={handleConfirmReopen}
            >
              {busy ? 'Reopening…' : 'Confirm reopen'}
            </Button>
          </>
        }
      >
        <p>
          Reopening allows teachers to submit or update grades again for <strong>{scopeLabel}</strong>. Enter a reason
          for the audit trail.
        </p>
        <div className="gf-dialog-field">
          <label className="gf-field" htmlFor="reopen-reason">
            Reason for reopening
            <textarea
              id="reopen-reason"
              required
              maxLength={2000}
              placeholder="Explain why submissions are being reopened…"
              value={reopenReason}
              disabled={busy}
              onChange={event => setReopenReason(event.target.value)}
            />
          </label>
        </div>
      </Dialog>

      {/* Confirm Finalize Dialog */}
      <Dialog
        open={dialogMode === 'finalize' && Boolean(scope)}
        onClose={() => !busy && setDialogMode(null)}
        title="Finalize section grades?"
        actions={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setDialogMode(null)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={busy} onClick={handleConfirmFinalize}>
              {busy ? 'Finalizing…' : 'Confirm finalize'}
            </Button>
          </>
        }
      >
        <p>
          This will permanently finalize and lock all {offerings.length} approved subjects for{' '}
          <strong>{scopeLabel}</strong>.
        </p>
        <p>
          Submitted grades and INC marks will be sealed as official records. Any later change will require the Grade
          Correction workflow.
        </p>
      </Dialog>
    </div>
  );
}
