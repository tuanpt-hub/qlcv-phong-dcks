'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { EofficeMappingConfig } from '@qlcv/shared';
import {
  apiFetch,
  downloadEofficeSample,
  StaffMember,
  TeamItem,
  uploadEofficeFile,
} from '@/lib/api';
import { IconCheck, IconDownload, IconUpload } from '@/components/Icons';
import { LoadingState } from '@/components/LoadingState';

interface ParseResponse {
  fileName: string;
  totalRows: number;
  headers: string[];
  rows: Array<Record<string, string>>;
  suggestedMapping: EofficeMappingConfig;
  savedMappings: Array<{
    id: string;
    name: string;
    isDefault: boolean;
    mappingJson: EofficeMappingConfig;
  }>;
}

interface PreviewItem {
  rowIndex: number;
  title: string;
  docInNo: string | null;
  oneStopCode: string | null;
  orgName: string | null;
  type: string;
  priority: string;
  dueDate: string;
  dueDateAutoFilled: boolean;
  isDuplicate: boolean;
  existingTaskCode: string | null;
  suggestedOwnerId: string;
  suggestedTeamId: string | null;
  suggestionReason: string;
  selected: boolean;
}

export default function EofficeImportPage() {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [parsed, setParsed] = useState<ParseResponse | null>(null);
  const [mapping, setMapping] = useState<EofficeMappingConfig>({
    titleCol: '',
    docInNoCol: null,
    docDateCol: null,
    orgNameCol: null,
    dueDateCol: null,
    priorityCol: null,
    oneStopCodeCol: null,
  });
  const [templateName, setTemplateName] = useState('Mẫu eOffice Sở Công Thương');
  const [previewItems, setPreviewItems] = useState<PreviewItem[]>([]);
  const [previewSummary, setPreviewSummary] = useState<{
    total: number;
    duplicates: number;
    autoFilledDueDates: number;
    readyToImport: number;
  } | null>(null);
  const [committedTasks, setCommittedTasks] = useState<
    Array<{ id: string; code: string; title: string; docInNo: string | null }>
  >([]);

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<StaffMember[]>('/users'),
      apiFetch<TeamItem[]>('/teams'),
    ])
      .then(([u, t]) => {
        setStaff(u.filter((x) => x.systemRole !== 'LDS'));
        setTeams(t);
      })
      .catch(() => {})
      .finally(() => setInitialLoading(false));
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const res = await uploadEofficeFile<ParseResponse>(file);
      setParsed(res);
      setMapping(res.suggestedMapping);
      setStep(2);
    } catch (err: any) {
      setError(err?.message ?? 'Không thể đọc tệp eOffice.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!templateName.trim()) return;
    setError(null);
    setBusy(true);
    try {
      await apiFetch('/eoffice/mappings', {
        method: 'POST',
        body: JSON.stringify({
          name: templateName,
          mapping,
          isDefault: true,
        }),
      });
    } catch (err: any) {
      setError(err?.message ?? 'Không thể lưu mẫu đối chiếu.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoPreview = async () => {
    if (!parsed) return;
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{
        items: PreviewItem[];
        summary: {
          total: number;
          duplicates: number;
          autoFilledDueDates: number;
          readyToImport: number;
        };
      }>('/eoffice/preview', {
        method: 'POST',
        body: JSON.stringify({ rows: parsed.rows, mapping }),
      });
      setPreviewItems(res.items);
      setPreviewSummary(res.summary);
      setStep(3);
    } catch (err: any) {
      setError(err?.message ?? 'Không thể xem trước dữ liệu.');
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    const selected = previewItems.filter((i) => i.selected && !i.isDuplicate);
    if (selected.length === 0) {
      setError('Vui lòng chọn ít nhất 01 dòng hợp lệ (không trùng) để nhập.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{
        importedCount: number;
        tasks: Array<{ id: string; code: string; title: string; docInNo: string | null }>;
      }>('/eoffice/commit', {
        method: 'POST',
        body: JSON.stringify({
          items: selected.map((i) => ({
            title: i.title,
            docInNo: i.docInNo,
            oneStopCode: i.oneStopCode,
            orgName: i.orgName,
            type: i.type,
            priority: i.priority,
            ownerId: i.suggestedOwnerId,
            teamId: i.suggestedTeamId,
            dueDate: i.dueDate,
          })),
        }),
      });
      setCommittedTasks(res.tasks);
      setStep(4);
    } catch (err: any) {
      setError(err?.message ?? 'Không thể nhập hàng loạt nhiệm vụ.');
    } finally {
      setBusy(false);
    }
  };

  if (initialLoading) {
    return <LoadingState />;
  }

  return (
    <div className="space-y-5 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">
            Nhập nhiệm vụ tự động từ eOffice (4 bước)
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Đối chiếu cột lưu mẫu · Tự phát hiện văn bản trùng · Tự điền hạn +07 ngày lịch (Điều 10.2) · Gợi ý Chủ trì theo địa bàn Phụ lục II
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadEofficeSample()}
          className="px-3.5 py-2 rounded-xl border text-sm font-medium flex items-center gap-2 cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <IconDownload size={16} /> Tải tệp Excel mẫu eOffice
        </button>
      </div>

      {/* 4-Step Progress Indicator */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {[
          { num: 1, label: '1. Tải tệp Excel/CSV' },
          { num: 2, label: '2. Đối chiếu cột' },
          { num: 3, label: '3. Xem trước & Phân công' },
          { num: 4, label: '4. Hoàn tất cấp mã NV' },
        ].map((s) => {
          const active = step === s.num;
          const done = step > s.num;
          return (
            <div
              key={s.num}
              className="surface-card rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold flex items-center gap-2"
              style={{
                borderColor: active || done ? 'var(--accent)' : 'var(--border-subtle)',
                backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                color: active || done ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              {done && <IconCheck size={15} />}
              <span>{s.label}</span>
            </div>
          );
        })}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-red-400/40 bg-red-500/10 text-red-500 text-sm">
          {error}
        </div>
      )}

      {/* Step 1: Upload */}
      {step === 1 && (
        <div className="surface-card rounded-2xl p-8 text-center space-y-4">
          <div
            className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            <IconUpload size={26} />
          </div>
          <div>
            <h2 className="text-base font-bold">
              Chọn tệp Excel (.xlsx) hoặc CSV xuất từ hệ thống eOffice
            </h2>
            <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
              Bạn có thể bấm &ldquo;Tải tệp Excel mẫu eOffice&rdquo; ở góc trên để thử ngay toàn bộ 4 bước.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold btn-accent cursor-pointer">
            <IconUpload size={16} />
            <span>{busy ? 'Đang phân tích tệp...' : 'Chọn tệp từ máy tính'}</span>
            <input
              type="file"
              accept=".xlsx,.csv"
              disabled={busy}
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>
      )}

      {/* Step 2: Column Mapping */}
      {step === 2 && parsed && (
        <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">
                Đối chiếu cột cho tệp: {parsed.fileName} ({parsed.totalRows} dòng)
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Hệ thống đã tự động nhận diện các cột phổ biến từ eOffice. Bạn có thể lưu thành mẫu dùng lại cho các lần nhập sau.
              </p>
            </div>
            {parsed.savedMappings.length > 0 && (
              <select
                onChange={(e) => {
                  const found = parsed.savedMappings.find((m) => m.id === e.target.value);
                  if (found) setMapping(found.mappingJson);
                }}
                className="px-3 py-2 rounded-xl border text-xs sm:text-sm"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <option value="">— Áp dụng mẫu đã lưu —</option>
                {parsed.savedMappings.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.isDefault ? '(Mặc định)' : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { key: 'titleCol', label: 'Trích yếu / Nội dung *', required: true },
              { key: 'docInNoCol', label: 'Số, ký hiệu văn bản' },
              { key: 'orgNameCol', label: 'Cơ quan ban hành / Doanh nghiệp' },
              { key: 'dueDateCol', label: 'Hạn xử lý (trống → +7 ngày)' },
              { key: 'priorityCol', label: 'Độ khẩn / Mức ưu tiên' },
              { key: 'oneStopCodeCol', label: 'Mã hồ sơ Một cửa (nếu có)' },
            ].map((field) => (
              <div key={field.key}>
                <label className="block text-xs font-semibold mb-1.5">
                  {field.label}
                </label>
                <select
                  value={(mapping as any)[field.key] ?? ''}
                  onChange={(e) =>
                    setMapping((prev) => ({
                      ...prev,
                      [field.key]: e.target.value || null,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {!field.required && <option value="">— Không dùng —</option>}
                  {parsed.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex gap-2 items-center">
              <input
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="Tên mẫu đối chiếu..."
                className="px-3 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveTemplate}
                className="px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                Lưu mẫu mặc định
              </button>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                Chọn tệp khác
              </button>
              <button
                type="button"
                disabled={busy || !mapping.titleCol}
                onClick={handleGoPreview}
                className="px-5 py-2 rounded-xl text-sm font-semibold btn-accent cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Đang phân tích...' : 'Tiếp tục: Xem trước & Gợi ý phân công'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Preview & Assign */}
      {step === 3 && previewSummary && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="surface-card rounded-xl p-3.5">
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Tổng số dòng đọc được</div>
              <div className="text-xl font-bold mt-0.5">{previewSummary.total}</div>
            </div>
            <div className="surface-card rounded-xl p-3.5 border-l-4 border-l-emerald-500">
              <div className="text-xs text-emerald-500 font-semibold">Sẵn sàng nhập</div>
              <div className="text-xl font-bold mt-0.5">
                {previewItems.filter((i) => i.selected && !i.isDuplicate).length}
              </div>
            </div>
            <div className="surface-card rounded-xl p-3.5 border-l-4 border-l-red-500">
              <div className="text-xs text-red-500 font-semibold">Phát hiện văn bản trùng</div>
              <div className="text-xl font-bold mt-0.5">{previewSummary.duplicates}</div>
            </div>
            <div className="surface-card rounded-xl p-3.5 border-l-4 border-l-amber-500">
              <div className="text-xs text-amber-500 font-semibold">Thiếu hạn → Tự +07 ngày (Đ10.2)</div>
              <div className="text-xl font-bold mt-0.5">{previewSummary.autoFilledDueDates}</div>
            </div>
          </div>

          <div className="space-y-3">
            {previewItems.map((item, idx) => (
              <div
                key={item.rowIndex}
                className="surface-card rounded-2xl p-4 space-y-3 border-l-4"
                style={{
                  borderLeftColor: item.isDuplicate
                    ? '#EF4444'
                    : item.dueDateAutoFilled
                      ? '#F59E0B'
                      : '#10B981',
                  opacity: item.isDuplicate ? 0.72 : 1,
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-[240px]">
                    <input
                      type="checkbox"
                      disabled={item.isDuplicate}
                      checked={item.selected}
                      onChange={(e) =>
                        setPreviewItems((prev) =>
                          prev.map((p, i) =>
                            i === idx ? { ...p, selected: e.target.checked } : p,
                          ),
                        )
                      }
                      className="mt-1 w-4 h-4 accent-blue-600"
                    />
                    <div>
                      <div className="text-sm font-semibold">{item.title}</div>
                      <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {[item.docInNo && `Số VB: ${item.docInNo}`, item.orgName]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {item.isDuplicate && (
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-red-500/15 text-red-500">
                        Trùng {item.existingTaskCode} — Bỏ qua
                      </span>
                    )}
                    {item.dueDateAutoFilled && (
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-500">
                        Tự điền hạn +7 ngày (Đ10.2)
                      </span>
                    )}
                  </div>
                </div>

                {!item.isDuplicate && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div>
                      <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                        Chủ trì ({item.suggestionReason})
                      </label>
                      <select
                        value={item.suggestedOwnerId}
                        onChange={(e) =>
                          setPreviewItems((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, suggestedOwnerId: e.target.value } : p,
                            ),
                          )
                        }
                        className="w-full px-3 py-1.5 rounded-xl border text-xs sm:text-sm"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        {staff.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName} ({s.officialTitle})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                        Tổ công tác
                      </label>
                      <select
                        value={item.suggestedTeamId ?? ''}
                        onChange={(e) =>
                          setPreviewItems((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, suggestedTeamId: e.target.value || null } : p,
                            ),
                          )
                        }
                        className="w-full px-3 py-1.5 rounded-xl border text-xs sm:text-sm"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <option value="">— Nhiệm vụ trực tiếp —</option>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                        Hạn hoàn thành
                      </label>
                      <input
                        type="date"
                        value={item.dueDate}
                        onChange={(e) =>
                          setPreviewItems((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, dueDate: e.target.value } : p,
                            ),
                          )
                        }
                        className="w-full px-3 py-1.5 rounded-xl border text-xs sm:text-sm"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              Quay lại Bước 2
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleCommit}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold btn-accent cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Đang tạo hàng loạt...' : 'Xác nhận nhập & Cấp mã NV-xxxx'}
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Completed */}
      {step === 4 && (
        <div className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
              <IconCheck size={22} />
            </div>
            <div>
              <h2 className="text-base font-bold">
                Đã nhập thành công {committedTasks.length} nhiệm vụ từ eOffice!
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Toàn bộ nhiệm vụ đã được cấp mã NV tuần tự, gắn nguồn eOffice và gửi thông báo tới cán bộ chủ trì.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {committedTasks.map((t) => (
              <div
                key={t.id}
                className="p-3 rounded-xl border text-sm flex items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div>
                  <span className="font-mono font-bold mr-2">{t.code}</span>
                  <span>{t.title}</span>
                </div>
                {t.docInNo && (
                  <span className="text-xs opacity-70 whitespace-nowrap">VB: {t.docInNo}</span>
                )}
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            <Link
              href="/tasks"
              className="px-4 py-2 rounded-xl text-sm font-semibold btn-accent"
            >
              Xem trong Danh sách nhiệm vụ
            </Link>
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setParsed(null);
                setPreviewItems([]);
                setCommittedTasks([]);
              }}
              className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              Nhập tệp tiếp theo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
