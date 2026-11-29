// ICI2-102 Grade Finalization adapter (mock until deadline-lock backend ICI2-25 is wired).
// Supports per-subject readiness/approval, deadline updates, lock/reopen with reason,
// and finalization gated on every subject being approved.
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const copy = value => JSON.parse(JSON.stringify(value));

function seedScopes(now) {
  const future = days => new Date(now + days * DAY).toISOString();
  return [
    {
      id: 'scope-2026-2027-q1-grade11-stem-a',
      academicYear: '2026–2027',
      gradingPeriod: 'Quarter 1',
      gradeLevel: 'Grade 11',
      section: '11-STEM-A',
      deadline: future(5),
      lockedAt: null,
      lockedBy: null,
      lockReason: null,
      finalizedAt: null,
      finalizedBy: null,
      offerings: [
        {
          id: 'off-101',
          subject: 'General Mathematics',
          teacher: 'Michael Reyes',
          submittedRecords: 28,
          submittedIncRecords: 0,
          totalRecords: 28,
          unresolvedInc: 0,
          approved: true,
        },
        {
          id: 'off-102',
          subject: 'Oral Communication',
          teacher: 'Angela Lim',
          submittedRecords: 28,
          submittedIncRecords: 2,
          totalRecords: 28,
          unresolvedInc: 2,
          approved: false,
        },
        {
          id: 'off-103',
          subject: 'Earth and Life Science',
          teacher: 'Carlo Bautista',
          submittedRecords: 16,
          submittedIncRecords: 0,
          totalRecords: 28,
          unresolvedInc: 0,
          approved: false,
        },
      ],
      history: [],
    },
    {
      id: 'scope-2026-2027-q1-grade11-stem-b',
      academicYear: '2026–2027',
      gradingPeriod: 'Quarter 1',
      gradeLevel: 'Grade 11',
      section: '11-STEM-B',
      deadline: future(7),
      lockedAt: null,
      lockedBy: null,
      lockReason: null,
      finalizedAt: null,
      finalizedBy: null,
      offerings: [
        {
          id: 'off-104',
          subject: 'General Mathematics',
          teacher: 'Liza Ramos',
          submittedRecords: 30,
          submittedIncRecords: 0,
          totalRecords: 30,
          unresolvedInc: 0,
          approved: true,
        },
        {
          id: 'off-105',
          subject: 'Oral Communication',
          teacher: 'Angela Lim',
          submittedRecords: 30,
          submittedIncRecords: 1,
          totalRecords: 30,
          unresolvedInc: 1,
          approved: true,
        },
      ],
      history: [],
    },
    {
      id: 'scope-2026-2027-q1-grade12-abm-a',
      academicYear: '2026–2027',
      gradingPeriod: 'Quarter 1',
      gradeLevel: 'Grade 12',
      section: '12-ABM-A',
      deadline: future(3),
      lockedAt: null,
      lockedBy: null,
      lockReason: null,
      finalizedAt: null,
      finalizedBy: null,
      offerings: [
        {
          id: 'off-106',
          subject: 'Business Finance',
          teacher: 'Rosa Mendoza',
          submittedRecords: 18,
          submittedIncRecords: 1,
          totalRecords: 32,
          unresolvedInc: 1,
          approved: false,
        },
        {
          id: 'off-107',
          subject: 'Applied Economics',
          teacher: 'David Tan',
          submittedRecords: 32,
          submittedIncRecords: 0,
          totalRecords: 32,
          unresolvedInc: 0,
          approved: false,
        },
      ],
      history: [],
    },
    {
      id: 'scope-2025-2026-q4-grade12-humss-a',
      academicYear: '2025–2026',
      gradingPeriod: 'Quarter 4',
      gradeLevel: 'Grade 12',
      section: '12-HUMSS-A',
      deadline: future(-160),
      lockedAt: null,
      lockedBy: null,
      lockReason: null,
      finalizedAt: null,
      finalizedBy: null,
      offerings: [
        {
          id: 'off-108',
          subject: 'Creative Writing',
          teacher: 'Rosa Mendoza',
          submittedRecords: 29,
          submittedIncRecords: 0,
          totalRecords: 29,
          unresolvedInc: 0,
          approved: true,
        },
        {
          id: 'off-109',
          subject: 'Community Engagement',
          teacher: 'Ben Cruz',
          submittedRecords: 29,
          submittedIncRecords: 0,
          totalRecords: 29,
          unresolvedInc: 0,
          approved: true,
        },
      ],
      history: [],
    },
  ];
}

export function deriveReadinessState(offering) {
  const complete = offering.totalRecords > 0 && offering.submittedRecords >= offering.totalRecords;
  if (!complete) return 'Waiting on teacher';
  return offering.approved ? 'Approved' : 'Needs approval';
}

function submissionStatus(offering) {
  if (offering.submittedRecords >= offering.totalRecords && offering.totalRecords > 0) return 'Submitted';
  return offering.submittedRecords > 0 ? 'In progress' : 'Not started';
}

function hydrateScope(rawScope) {
  const scope = copy(rawScope);
  scope.offerings = scope.offerings.map(offering => ({
    ...offering,
    approved: Boolean(offering.approved),
    submissionStatus: submissionStatus(offering),
    readinessState: deriveReadinessState(offering),
  }));
  return scope;
}

function finalizeSubmittedRecords(scope) {
  scope.offerings.forEach(offering => {
    const submittedIncRecords = Math.min(offering.submittedIncRecords || 0, offering.submittedRecords);
    offering.finalizedIncRecords = submittedIncRecords;
    offering.finalizedGradeRecords = offering.submittedRecords - submittedIncRecords;
    offering.unsubmittedRecords = Math.max(0, offering.totalRecords - offering.submittedRecords);
  });
}

export function createGradingLocksMock({ clock = () => Date.now() } = {}) {
  const scopes = seedScopes(clock());

  function applyAutomaticLocks() {
    const now = clock();
    scopes.forEach(scope => {
      if (!scope.lockedAt && !scope.finalizedAt && scope.deadline && Date.parse(scope.deadline) <= now) {
        finalizeSubmittedRecords(scope);
        scope.lockedAt = new Date(now).toISOString();
        scope.lockedBy = 'System';
        scope.lockReason = 'deadline';
        scope.history.unshift({
          id: `auto-${scope.id}-${now}`,
          action: 'Submissions automatically locked at deadline',
          actor: 'System',
          occurredAt: scope.lockedAt,
        });
      }
    });
  }

  function findScope(scopeId) {
    const scope = scopes.find(item => item.id === scopeId);
    if (!scope) throw new Error('The selected grading scope could not be found.');
    return scope;
  }

  return {
    async listScopes() {
      applyAutomaticLocks();
      return { items: scopes.map(hydrateScope) };
    },
    async getScope(scopeId) {
      applyAutomaticLocks();
      return hydrateScope(findScope(scopeId));
    },
    async updateDeadline(scopeId, deadline, actor) {
      applyAutomaticLocks();
      const scope = findScope(scopeId);
      if (scope.finalizedAt) throw new Error('This scope is finalized. Its deadline can no longer be changed.');
      if (scope.lockedAt) throw new Error('This scope is locked. Reopen submissions before changing the deadline.');
      const time = Date.parse(deadline);
      if (!Number.isFinite(time)) throw new Error('Enter a valid submission deadline.');
      scope.deadline = new Date(time).toISOString();
      scope.history.unshift({
        id: `deadline-${clock()}`,
        action: 'Submission deadline updated',
        actor,
        occurredAt: new Date(clock()).toISOString(),
      });
      applyAutomaticLocks();
      return this.getScope(scopeId);
    },
    async approveOffering(scopeId, offeringId, actor) {
      applyAutomaticLocks();
      const scope = findScope(scopeId);
      if (scope.finalizedAt) throw new Error('This scope is already finalized.');
      const offering = scope.offerings.find(item => item.id === offeringId);
      if (!offering) throw new Error('Subject offering not found.');
      if (offering.submittedRecords < offering.totalRecords || offering.totalRecords <= 0) {
        throw new Error('Wait until the teacher submits all grade records before approving.');
      }
      if (!offering.approved) {
        offering.approved = true;
        scope.history.unshift({
          id: `approve-${offeringId}-${clock()}`,
          action: `Approved ${offering.subject}`,
          actor,
          occurredAt: new Date(clock()).toISOString(),
        });
      }
      return this.getScope(scopeId);
    },
    async lockSubmissions(scopeId, actor) {
      applyAutomaticLocks();
      const scope = findScope(scopeId);
      if (scope.finalizedAt) throw new Error('This scope is already finalized.');
      if (scope.lockedAt) throw new Error('Submissions are already locked for this scope.');
      scope.lockedAt = new Date(clock()).toISOString();
      scope.lockedBy = actor;
      scope.lockReason = 'manual';
      scope.history.unshift({
        id: `lock-${clock()}`,
        action: 'Submissions manually locked',
        actor,
        occurredAt: scope.lockedAt,
      });
      return this.getScope(scopeId);
    },
    async reopenSubmissions(scopeId, reason, actor) {
      applyAutomaticLocks();
      const scope = findScope(scopeId);
      if (scope.finalizedAt) throw new Error('A finalized scope cannot be reopened here. Use Grade Corrections instead.');
      if (!scope.lockedAt) throw new Error('Submissions are already open.');
      const trimmed = String(reason || '').trim();
      if (!trimmed) throw new Error('Provide a reason before reopening submissions.');
      const now = clock();
      scope.lockedAt = null;
      scope.lockedBy = null;
      scope.lockReason = null;
      if (scope.deadline && Date.parse(scope.deadline) <= now) {
        scope.deadline = null;
      }
      scope.history.unshift({
        id: `reopen-${now}`,
        action: `Submissions reopened — ${trimmed}`,
        actor,
        occurredAt: new Date(now).toISOString(),
      });
      return this.getScope(scopeId);
    },
    async finalizeScope(scopeId, actor) {
      applyAutomaticLocks();
      const scope = findScope(scopeId);
      if (scope.finalizedAt) throw new Error('This scope is already finalized.');
      const unapproved = scope.offerings.filter(item => deriveReadinessState(item) !== 'Approved');
      if (unapproved.length > 0) {
        throw new Error(
          `Cannot finalize while ${unapproved.length} subject${unapproved.length === 1 ? '' : 's'} remain unapproved.`
        );
      }
      finalizeSubmittedRecords(scope);
      const nowIso = new Date(clock()).toISOString();
      if (!scope.lockedAt) {
        scope.lockedAt = nowIso;
        scope.lockedBy = actor;
        scope.lockReason = 'manual';
      }
      scope.finalizedAt = nowIso;
      scope.finalizedBy = actor;
      scope.history.unshift({
        id: `finalize-${clock()}`,
        action: 'Grades finalized and locked',
        actor,
        occurredAt: nowIso,
      });
      return this.getScope(scopeId);
    },
    // Backward-compatible alias
    async lockScope(scopeId, actor) {
      return this.finalizeScope(scopeId, actor);
    },
  };
}

const mock = createGradingLocksMock();
export const listGradingScopes = () => mock.listScopes();
export const getGradingScope = scopeId => mock.getScope(scopeId);
export const updateGradingDeadline = (scopeId, deadline, actor) => mock.updateDeadline(scopeId, deadline, actor);
export const approveSubjectOffering = (scopeId, offeringId, actor) => mock.approveOffering(scopeId, offeringId, actor);
export const lockGradingSubmissions = (scopeId, actor) => mock.lockSubmissions(scopeId, actor);
export const reopenGradingSubmissions = (scopeId, reason, actor) => mock.reopenSubmissions(scopeId, reason, actor);
export const finalizeGradingScope = (scopeId, actor) => mock.finalizeScope(scopeId, actor);
export const finalizeAndLockScope = (scopeId, actor) => mock.finalizeScope(scopeId, actor);
