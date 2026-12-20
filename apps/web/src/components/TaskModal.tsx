'use client';

import React, { useMemo, useState } from 'react';
import { canDo } from '@qlcv/shared';
import { apiFetch, StaffMember, TeamItem } from '@/lib/api';
import { useAuth } from './AuthProvider';
import { IconX } from './Icons';

interface TaskModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  staff: StaffMember[];
  teams: TeamItem[];
}

export function TaskModal({
  open,
  onClose,
  onCreated,
  staff,
  teams,
}: TaskModalProps) {
  const { user } = useAuth();
  const [title, setTitle] = useState('');
  const [type, setType] = useState('CHI_DAO');
  const [priority, setPriority] = useState('NORMAL');
  const [teamId, setTeamId] = useState('');
  const [ownerId, setOwnerId] = useState(user?.id ?? '');
  const [dueDate, setDueDate] = useState('');
  const [docInNo, setDocInNo] = useState('');
  const [orgName, setOrgName] = useState('');
  const [checklistText, setChecklistText] = useState(
    'Rà soát hồ sơ / văn bản căn cứ\nDự thảo văn bản kết quả trên eOffice',
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canAssignRoom = user ? canDo(user, 'assign_any').allowed : false;
  const ledTeams = useMemo(
    () => teams.filter((t) => user?.ledTeamIds.includes(t.id)),
    [teams, user],
  );
  const isTeamLeaderOnly = !canAssignRoom && ledTeams.length > 0;

  const selectedTeam = teams.find((t) => t.id === teamId);
  const allowedAssignees = useMemo(() => {
    if (!user) return [];
    if (canAssignRoom) return staff.filter((s) => s.systemRole !== 'LDS');
    if (isTeamLeaderOnly && selectedTeam) {
      return staff.filter((s) => selectedTeam.memberIds.includes(s.id));
    }
    return staff.filter((s) => s.id === user.id);
  }, [user, canAssignRoom, isTeamLeaderOnly, selectedTeam, staff]);

  if (!open || !user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const checklist = checklistText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((text, idx) => ({ id: `c-${idx + 1}`, text, done: false }));

      const effectiveOwnerId =
        !canAssignRoom && !selectedTeam ? user.id : ownerId || user.id;

      await apiFetch('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title,
          type,
          priority,
          teamId: teamId || null,
          ownerId: effectiveOwnerId,
          dueDate: dueDate ? new Date(`${dueDate}T17:00:00+07:00`).toISOString() : null,
          docInNo: docInNo || null,
          orgName: orgName || null,
          checklist,
          isSelfCreated: !canAssignRoom && !selectedTeam,
        }),
      });
      setTitle('');
      setDocInNo('');
      setOrgName('');
      onCreated();
      onClose();
    } catch (err: any) {
      setError(err?.message ?? 'Không thể tạo nhiệm vụ.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="surface-card w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-bold">
              {canAssignRoom
                ? 'Giao nhiệm vụ mới'
                : isTeamLeaderOnly
                  ? 'Giao việc trong Tổ / Tự thêm việc'
                  : 'Tự thêm nhiệm vụ phát sinh (Điều 9.3)'}
            </h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Tự động cấp mã NV-xxxx; để trống hạn hoàn thành sẽ mặc định +07 ngày lịch (Điều 10.2).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <IconX size={20} />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl text-sm border border-red-400/40 bg-red-500/10 text-red-500">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">
              Tên nhiệm vụ *
            </label>
            <textarea
              rows={2}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border text-sm"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
              placeholder="Nhập tên nhiệm vụ cụ thể..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Loại việc</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <option value="CHI_DAO">Chỉ đạo / Điều hành</option>
                <option value="TTHC">Hồ sơ TTHC</option>
                <option value="BAO_CAO">Báo cáo định kỳ</option>
                <option value="KIEM_TRA">Thanh tra / Kiểm tra</option>
                <option value="PHOI_HOP">Phối hợp / Kiến nghị</option>
                <option value="KHAC">Khác</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Mức độ ưu tiên</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <option value="URGENT">Khẩn cấp</option>
                <option value="HIGH">Cao</option>
                <option value="NORMAL">Bình thường</option>
                <option value="LOW">Thấp</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Tổ công tác</label>
              <select
                value={teamId}
                onChange={(e) => {
                  const nextTeam = e.target.value;
                  setTeamId(nextTeam);
                  if (!canAssignRoom && !nextTeam) {
                    setOwnerId(user.id);
                  }
                }}
                className="w-full px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <option value="">— Nhiệm vụ trực tiếp (không theo Tổ) —</option>
                {(canAssignRoom ? teams : ledTeams).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                Người chủ trì *
              </label>
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                disabled={!canAssignRoom && !selectedTeam}
                className="w-full px-3 py-2 rounded-xl border text-sm disabled:opacity-75"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {allowedAssignees.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.officialTitle})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">
                Hạn hoàn thành (mặc định +7 ngày)
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                Số văn bản đến eOffice
              </label>
              <input
                type="text"
                value={docInNo}
                onChange={(e) => setDocInNo(e.target.value)}
                placeholder="VD: 1520/UBND-CN"
                className="w-full px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">
              Doanh nghiệp / Đơn vị liên quan
            </label>
            <input
              type="text"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Tên tổ chức, doanh nghiệp hoặc địa bàn..."
              className="w-full px-3 py-2 rounded-xl border text-sm"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">
              Checklist bước thực hiện (mỗi dòng 1 đầu mục)
            </label>
            <textarea
              rows={3}
              value={checklistText}
              onChange={(e) => setChecklistText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border text-sm"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border text-sm font-medium cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Đang tạo...' : 'Lưu & Cấp mã NV'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
