import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ActorContext,
  addWorkingDays,
  canDo,
  canViewTask,
  computeQuickUpdateColor,
  computeTaskVisualState,
  countWorkingDaysBetween,
  resolveReportTargetStatus,
  toVietnamDateKey,
  validatePasswordStrength,
} from '../index';

describe('Shared RBAC & Workflow Rules (PRD v2.0)', () => {
  const tp: ActorContext = { id: 'u-tp', systemRole: 'TP', ledTeamIds: ['t1', 't2'], memberTeamIds: ['t1', 't2'] };
  const pp: ActorContext = { id: 'u-pp', systemRole: 'PP', ledTeamIds: ['t3'], memberTeamIds: ['t3'] };
  const ppDel: ActorContext = {
    id: 'u-pp',
    systemRole: 'PP',
    ledTeamIds: ['t3'],
    memberTeamIds: ['t3'],
    activeDelegation: {
      id: 'd1',
      delegatorId: 'u-tp',
      delegateeId: 'u-pp',
      startsAt: '2026-12-01T00:00:00Z',
      endsAt: '2026-12-31T23:59:59Z',
      reason: 'Đi công tác',
      permissions: { assign: true, approve: true, schedule: false, reports: true },
    },
  };
  const ttCv: ActorContext = { id: 'u-tt', systemRole: 'CV', ledTeamIds: ['t6'], memberTeamIds: ['t6'] };
  const cv: ActorContext = { id: 'u-cv', systemRole: 'CV', ledTeamIds: [], memberTeamIds: ['t3'] };
  const lds: ActorContext = { id: 'u-lds', systemRole: 'LDS', ledTeamIds: [], memberTeamIds: [] };

  it('TC-RBAC-01: PP without delegation cannot assign_any or approve_tp, but can approve_tt for own led team', () => {
    assert.equal(canDo(pp, 'assign_any').allowed, false);
    assert.equal(canDo(pp, 'approve_tp').allowed, false);
    assert.equal(canDo(pp, 'approve_tt', { teamId: 't3', teamLeaderId: 'u-pp' }).allowed, true);
    assert.equal(canDo(pp, 'approve_tt', { teamId: 't4', teamLeaderId: 'u-other' }).allowed, false);
  });

  it('TC-RBAC-02: PP_DEL respects checked permissions and is hard-blocked from sub-delegation, admin, leader change, cancel', () => {
    assert.equal(canDo(ppDel, 'assign_any').allowed, true);
    assert.equal(canDo(ppDel, 'approve_tp').allowed, true);
    assert.equal(canDo(ppDel, 'approve_schedule').allowed, false);
    assert.equal(canDo(ppDel, 'manage_delegation').allowed, false);
    assert.equal(canDo(ppDel, 'admin_system').allowed, false);
    assert.equal(canDo(ppDel, 'change_team_leader').allowed, false);
    assert.equal(canDo(ppDel, 'cancel_task').allowed, false);
  });

  it('TC-RBAC-03: TT cannot assign outside team or approve other team', () => {
    assert.equal(
      canDo(ttCv, 'assign_in_team', { teamId: 't6', teamMemberIds: ['u-tt', 'u-m1'], targetAssigneeId: 'u-m1' }).allowed,
      true,
    );
    assert.equal(
      canDo(ttCv, 'assign_in_team', { teamId: 't6', teamMemberIds: ['u-tt', 'u-m1'], targetAssigneeId: 'u-outsider' }).allowed,
      false,
    );
    assert.equal(canDo(ttCv, 'approve_tt', { teamId: 't3' }).allowed, false);
  });

  it('TC-RBAC-04: CV visibility & co-owner restrictions', () => {
    assert.equal(canViewTask(cv, { ownerId: 'u-cv', coOwnerIds: [], watcherIds: [], teamId: 't3' }), true);
    assert.equal(canViewTask(cv, { ownerId: 'u-other', coOwnerIds: ['u-cv'], watcherIds: [], teamId: 't3' }), true);
    assert.equal(canViewTask(cv, { ownerId: 'u-other', coOwnerIds: [], watcherIds: [], teamId: 't3' }), false);
    assert.equal(canDo(cv, 'report_complete', { ownerId: 'u-other', coOwnerIds: ['u-cv'] }).allowed, false);
    assert.equal(canDo(cv, 'report_complete', { ownerId: 'u-cv' }).allowed, true);
  });

  it('TC-RBAC-05: LDS is strictly read-only + give_lds_directive', () => {
    assert.equal(canDo(lds, 'give_lds_directive').allowed, true);
    assert.equal(canDo(lds, 'self_create_task').allowed, false);
    assert.equal(canDo(lds, 'edit_mine').allowed, false);
    assert.equal(canDo(lds, 'approve_tp').allowed, false);
    assert.equal(canViewTask(lds, { ownerId: 'u-cv', coOwnerIds: [], watcherIds: [], teamId: 't3' }), true);
  });

  it('TC-FLOW-01 & 02: 2-level approval routing skips WAIT_TT when TP leads team or PP owns task', () => {
    assert.equal(
      resolveReportTargetStatus({ ownerId: 'u-cv', ownerRole: 'CV', teamId: 't1', teamLeaderId: 'u-tp', teamLeaderRole: 'TP' }),
      'WAIT_TP',
    );
    assert.equal(
      resolveReportTargetStatus({ ownerId: 'u-cv', ownerRole: 'CV', teamId: 't3', teamLeaderId: 'u-pp', teamLeaderRole: 'PP' }),
      'WAIT_TT',
    );
    assert.equal(
      resolveReportTargetStatus({ ownerId: 'u-pp', ownerRole: 'PP', teamId: 't3', teamLeaderId: 'u-pp', teamLeaderRole: 'PP' }),
      'WAIT_TP',
    );
    assert.equal(
      resolveReportTargetStatus({ ownerId: 'u-cv', ownerRole: 'CV', teamId: null, teamLeaderId: null, teamLeaderRole: null }),
      'WAIT_TP',
    );
  });

  it('TC-QU-01 & 7-color visual state + TK-03 password policy', () => {
    const ref = new Date('2026-12-20T09:00:00+07:00');
    assert.equal(computeQuickUpdateColor('2026-12-20T08:00:00+07:00', ref), 'GREEN');
    assert.equal(computeQuickUpdateColor('2026-12-19T16:00:00+07:00', ref), 'YELLOW');
    assert.equal(computeQuickUpdateColor('2026-12-18T16:00:00+07:00', ref), 'RED');
    assert.equal(computeQuickUpdateColor(null, ref), 'RED');

    assert.equal(computeTaskVisualState({ status: 'IN_PROGRESS', dueDate: '2026-12-19T17:00:00+07:00' }, ref), 'OVERDUE');
    assert.equal(computeTaskVisualState({ status: 'IN_PROGRESS', dueDate: '2026-12-22T17:00:00+07:00' }, ref), 'DUE_SOON');
    assert.equal(computeTaskVisualState({ status: 'IN_PROGRESS', dueDate: '2026-12-28T17:00:00+07:00' }, ref), 'ON_TRACK');
    assert.equal(computeTaskVisualState({ status: 'PAUSED', dueDate: '2026-12-10T17:00:00+07:00' }, ref), 'PAUSED');
    assert.equal(computeTaskVisualState({ status: 'COMPLETED', dueDate: '2026-12-10T17:00:00+07:00' }, ref), 'COMPLETED');

    assert.equal(validatePasswordStrength('weak').valid, false);
    assert.equal(validatePasswordStrength('Dcks@2026').valid, true);
    assert.equal(canDo(tp, 'admin_system').allowed, true);
  });

  it('TC-CLOCK-01: Working-day engine skips Sat/Sun and public holidays accurately', () => {
    const holidays = new Set(['2027-01-01']); // Friday New Year holiday
    // Mon 2026-12-28 -> Thu 2027-01-07 spans: Tue 29, Wed 30, Thu 31, (Fri 1/1 holiday), (Sat 2, Sun 3), Mon 4, Tue 5, Wed 6, Thu 7 = 7 working days
    const paused = countWorkingDaysBetween('2026-12-28T09:00:00+07:00', '2027-01-07T09:00:00+07:00', holidays);
    assert.equal(paused, 7);

    // Shifting dueDate 2027-01-08 (Fri) forward by 7 working days -> Mon 11, Tue 12, Wed 13, Thu 14, Fri 15, Mon 18, Tue 19 = 2027-01-19
    const shifted = addWorkingDays('2027-01-08T17:00:00+07:00', paused, holidays);
    assert.equal(toVietnamDateKey(shifted), '2027-01-19');
  });

  it('Admin granular permissionOverrides can grant or revoke individual actions per user without bypassing LDS or resource scope', () => {
    const cvWithExtra: ActorContext = {
      ...cv,
      permissionOverrides: {
        import_eoffice: true,
        edit_mine: false,
        approve_tt: true,
        edit_task_execution: true,
        report_complete: true,
      },
    };
    assert.equal(canDo(cvWithExtra, 'import_eoffice').allowed, true);
    assert.equal(canDo(cvWithExtra, 'edit_mine').allowed, false);
    assert.equal(canDo(cvWithExtra, 'assign_any').allowed, false);
    // Resource-scoped overrides MUST NOT bypass ownership/team leadership checks
    assert.equal(canDo(cvWithExtra, 'approve_tt', { teamId: 't3', teamLeaderId: 'u-pp' }).allowed, false);
    assert.equal(canDo(cvWithExtra, 'edit_task_execution', { ownerId: 'u-other', teamId: 't3' }).allowed, false);
    assert.equal(canDo(cvWithExtra, 'report_complete', { ownerId: 'u-other' }).allowed, false);

    // LDS read-only (Điều 15) cannot be bypassed via permissionOverrides
    const ldsWithOverrides: ActorContext = {
      ...lds,
      permissionOverrides: { approve_tp: true, edit_mine: true },
    };
    assert.equal(canDo(ldsWithOverrides, 'approve_tp').allowed, false);
    assert.equal(canDo(ldsWithOverrides, 'edit_mine').allowed, false);
    assert.equal(canDo(ldsWithOverrides, 'give_lds_directive').allowed, true);
  });
});
