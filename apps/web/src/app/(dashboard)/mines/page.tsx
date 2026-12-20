'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_MINE_GROUPS,
  MINE_GRANT_METHODS,
  MINE_RECORD_TYPES,
  MINE_STATUS_OPTIONS,
  toVietnamDateKey,
} from '@qlcv/shared';
import { API_BASE, apiFetch, downloadBinaryFile, getStoredToken, StaffMember } from '@/lib/api';
import { LoadingState } from '@/components/LoadingState';
import { ComboboxOption, SearchableCombobox } from '@/components/SearchableCombobox';
import {
  IconAlert,
  IconCheck,
  IconDownload,
  IconEdit,
  IconFilter,
  IconMapPin,
  IconPlus,
  IconSearch,
  IconTag,
  IconTrash,
  IconUndo,
  IconUpload,
  IconX,
} from '@/components/Icons';

interface MineHistoryEntry {
  at: string;
  actorName: string;
  action: 'CREATE' | 'UPDATE' | 'UNDO';
  summary: string;
}

interface MineralTypeItem {
  id: string;
  code: string;
  name: string;
  groupName: string;
  unit: string;
  color: string | null;
  sortOrder: number;
  isActive: boolean;
  description: string | null;
  mineCount: number;
}

interface MineItem {
  id: string;
  recordType: 'GIAY_PHEP' | 'THU_HOI';
  mineGroup: string;
  name: string;
  mineralType: string;
  commune: string;
  oldDistrict: string | null;
  areaM2: number | null;
  areaHa: number | null;
  coordsVn2000: string | null;
  companyName: string | null;
  licenseNo: string | null;
  issuer: string | null;
  issueDate: string | null;
  licenseDuration: string | null;
  expiryDate: string | null;
  expiryDateText: string | null;
  reserveTotal: string | null;
  reserveTotalNum: number | null;
  reserveRemaining: string | null;
  capacityYear: string | null;
  capacityYearNum: number | null;
  capacity2027: string | null;
  capacity2027Num: number | null;
  grantMethod: string | null;
  status: string;
  statusDetail: string | null;
  notes: string | null;
  ownerId: string | null;
  owner: { id: string; fullName: string; officialTitle: string } | null;
  updatedBy: { id: string; fullName: string } | null;
  updatedAt: string;
  daysUntilExpiry: number | null;
  isExpired: boolean;
  isExpiringSoon: boolean;
  history: MineHistoryEntry[];
}

interface FacetCount {
  value: string;
  count: number;
}

interface MinesResponse {
  items: MineItem[];
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  summary: {
    totalAll: number;
    total: number;
    activeCount: number;
    notStartedCount: number;
    stoppedCount: number;
    expiringSoon: number;
    expired: number;
    special664Count: number;
    recoveryCount: number;
    totalAreaM2: number;
    totalReserveM3: number;
    totalCapacityYear: number;
    totalCapacity2027: number;
  };
  facets: {
    mineGroups: FacetCount[];
    mineralTypes: FacetCount[];
    oldDistricts: FacetCount[];
    communes: FacetCount[];
    grantMethods: FacetCount[];
    statuses: FacetCount[];
    locationPairs?: Array<{ commune: string; oldDistrict: string }>;
  };
  mineralTypeCatalog: MineralTypeItem[];
  mineGroups: string[];
  permissions: { canEdit: boolean; canDeleteUndo: boolean };
}

const fmtNum = (n: number | null | undefined) =>
  n !== null && n !== undefined && Number.isFinite(n)
    ? new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(n)
    : '—';

const STATUS_BADGE_MAP: Record<string, { label: string; className: string }> = {
  DANG_HOAT_DONG: {
    label: 'Đang hoạt động',
    className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  CHUA_HOAT_DONG: {
    label: 'Chưa hoạt động',
    className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  DUNG_HOAT_DONG: {
    label: 'Dừng hoạt động',
    className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
  HET_TRU_LUONG: {
    label: 'Hết trữ lượng',
    className: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30',
  },
  DONG_CUA_MO: {
    label: 'Đóng cửa mỏ',
    className: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
  },
  TRA_GIAY_PHEP: {
    label: 'Trả / Thu hồi GP',
    className: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
  },
};

const GROUP_BADGE_COLORS: Record<string, string> = {
  amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  sky: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  slate: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
  purple: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
  emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  indigo: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  rose: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
};

const COLOR_OPTIONS = [
  { value: 'amber', label: 'Vàng đất' },
  { value: 'sky', label: 'Xanh cát' },
  { value: 'slate', label: 'Xám đá' },
  { value: 'purple', label: 'Tím khoáng sản' },
  { value: 'emerald', label: 'Xanh lá' },
  { value: 'indigo', label: 'Xanh chàm' },
  { value: 'rose', label: 'Đỏ hồng' },
];

export default function MinesPage() {
  // Multi-dimensional filters
  const [search, setSearch] = useState('');
  const [mineGroup, setMineGroup] = useState('ALL');
  const [mineralType, setMineralType] = useState('ALL');
  const [recordType, setRecordType] = useState('ALL');
  const [oldDistrict, setOldDistrict] = useState('ALL');
  const [commune, setCommune] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [grantMethod, setGrantMethod] = useState('ALL');
  const [expiryFilter, setExpiryFilter] = useState('ALL');
  const [ownerId, setOwnerId] = useState('ALL');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(true);

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [data, setData] = useState<MinesResponse | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mineModalError, setMineModalError] = useState<string | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogNotice, setCatalogNotice] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailNotice, setDetailNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Detail & History modal
  const [historyMine, setHistoryMine] = useState<MineItem | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const facetsLoadedRef = useRef(false);

  // Debounce search text (300ms) to avoid spamming API on every keystroke
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  // Reset to page 1 when any filter or pageSize changes
  useEffect(() => {
    setPage(1);
  }, [
    debouncedSearch,
    mineGroup,
    mineralType,
    recordType,
    oldDistrict,
    commune,
    statusFilter,
    grantMethod,
    expiryFilter,
    ownerId,
    pageSize,
  ]);

  const openHistoryModal = useCallback(async (mine: MineItem) => {
    setDetailError(null);
    setDetailNotice(null);
    setHistoryMine(mine);
    setLoadingHistory(true);
    try {
      const full = await apiFetch<MineItem>(`/mines/${mine.id}`);
      setHistoryMine(full);
    } catch {
      // keep list snapshot if detail fetch fails
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  // Create / Edit Mine modal
  const [editingMine, setEditingMine] = useState<MineItem | 'NEW' | null>(null);
  const [form, setForm] = useState({
    recordType: 'GIAY_PHEP' as 'GIAY_PHEP' | 'THU_HOI',
    mineGroup: 'Đất san lấp',
    name: '',
    mineralType: 'Đất san lấp',
    companyName: '',
    commune: '',
    oldDistrict: '',
    areaM2: '',
    coordsVn2000: '',
    licenseNo: '',
    issuer: 'UBND tỉnh Thanh Hóa',
    issueDate: '',
    licenseDuration: '',
    expiryDate: '',
    expiryDateText: '',
    reserveTotal: '',
    reserveRemaining: '',
    capacityYear: '',
    capacity2027: '',
    grantMethod: 'Đấu giá',
    status: 'DANG_HOAT_DONG',
    statusDetail: '',
    notes: '',
    ownerId: '',
  });

  // Mineral Type Catalog modal
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogGroupFilter, setCatalogGroupFilter] = useState('ALL');
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  const [typeForm, setTypeForm] = useState({
    name: '',
    groupName: 'Đất san lấp',
    unit: 'm3',
    color: 'amber',
    sortOrder: 10,
    description: '',
  });

  // Excel import input
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const buildFilterQueryString = useCallback(() => {
    const qs = new URLSearchParams();
    if (debouncedSearch.trim()) qs.set('search', debouncedSearch.trim());
    if (mineGroup !== 'ALL') qs.set('mineGroup', mineGroup);
    if (mineralType !== 'ALL') qs.set('mineralType', mineralType);
    if (recordType !== 'ALL') qs.set('recordType', recordType);
    if (oldDistrict !== 'ALL') qs.set('oldDistrict', oldDistrict);
    if (commune !== 'ALL') qs.set('commune', commune);
    if (statusFilter !== 'ALL') qs.set('status', statusFilter);
    if (grantMethod !== 'ALL') qs.set('grantMethod', grantMethod);
    if (expiryFilter !== 'ALL') qs.set('expiryFilter', expiryFilter);
    if (ownerId !== 'ALL') qs.set('ownerId', ownerId);
    return qs.toString() ? `?${qs.toString()}` : '';
  }, [
    debouncedSearch,
    mineGroup,
    mineralType,
    recordType,
    oldDistrict,
    commune,
    statusFilter,
    grantMethod,
    expiryFilter,
    ownerId,
  ]);

  const load = useCallback(
    async (opts?: { refreshFacets?: boolean; signal?: AbortSignal }) => {
      const refreshFacets = opts?.refreshFacets ?? true;
      setLoading(true);
      try {
        const baseQs = buildFilterQueryString();
        const qs = new URLSearchParams(baseQs.startsWith('?') ? baseQs.slice(1) : baseQs);
        if (pageSize > 0) {
          qs.set('page', String(page));
          qs.set('pageSize', String(pageSize));
        }
        if (!refreshFacets && facetsLoadedRef.current) {
          qs.set('includeFacets', 'false');
        }
        const querySuffix = qs.toString() ? `?${qs.toString()}` : '';
        const res = await apiFetch<Partial<MinesResponse> & { items: MineItem[]; summary: MinesResponse['summary']; permissions: MinesResponse['permissions'] }>(
          `/mines${querySuffix}`,
          { signal: opts?.signal },
        );
        if (opts?.signal?.aborted) return;
        if (res.facets) {
          facetsLoadedRef.current = true;
        }
        setData((prev) => ({
          items: res.items,
          pagination: res.pagination,
          summary: res.summary,
          permissions: res.permissions,
          facets: res.facets ?? prev?.facets ?? {
            mineGroups: [],
            mineralTypes: [],
            oldDistricts: [],
            communes: [],
            grantMethods: [],
            statuses: [],
            locationPairs: [],
          },
          mineralTypeCatalog: res.mineralTypeCatalog ?? prev?.mineralTypeCatalog ?? [],
          mineGroups: res.mineGroups ?? prev?.mineGroups ?? [...DEFAULT_MINE_GROUPS],
        }));
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setError(err?.message ?? 'Không thể tải CSDL mỏ khoáng sản.');
      } finally {
        if (!opts?.signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [buildFilterQueryString, page, pageSize],
  );

  useEffect(() => {
    apiFetch<StaffMember[]>('/users')
      .then((u) => setStaff(u.filter((x) => x.systemRole !== 'LDS' && x.systemRole !== 'ADMIN')))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load({ refreshFacets: !facetsLoadedRef.current, signal: controller.signal });
    return () => controller.abort();
  }, [load]);

  const activeFilterCount = useMemo(() => {
    let c = 0;
    if (search.trim()) c++;
    if (mineGroup !== 'ALL') c++;
    if (mineralType !== 'ALL') c++;
    if (recordType !== 'ALL') c++;
    if (oldDistrict !== 'ALL') c++;
    if (commune !== 'ALL') c++;
    if (statusFilter !== 'ALL') c++;
    if (grantMethod !== 'ALL') c++;
    if (expiryFilter !== 'ALL') c++;
    if (ownerId !== 'ALL') c++;
    return c;
  }, [
    search,
    mineGroup,
    mineralType,
    recordType,
    oldDistrict,
    commune,
    statusFilter,
    grantMethod,
    expiryFilter,
    ownerId,
  ]);

  const clearAllFilters = () => {
    setSearch('');
    setMineGroup('ALL');
    setMineralType('ALL');
    setRecordType('ALL');
    setOldDistrict('ALL');
    setCommune('ALL');
    setStatusFilter('ALL');
    setGrantMethod('ALL');
    setExpiryFilter('ALL');
    setOwnerId('ALL');
  };

  // Map mineralType name -> color badge
  const mineralColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of data?.mineralTypeCatalog ?? []) {
      map.set(t.name, t.color ?? 'slate');
    }
    return map;
  }, [data?.mineralTypeCatalog]);

  // Server-paginated items (falls back to client slice if pageSize === 0 "Tất cả")
  const items = data?.items ?? [];
  const totalPages = data?.pagination
    ? data.pagination.totalPages
    : pageSize === 0
      ? 1
      : Math.max(1, Math.ceil(items.length / pageSize));
  const pagedItems = useMemo(() => {
    if (data?.pagination || pageSize === 0) return items;
    const start = (page - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [data?.pagination, items, page, pageSize]);

  // Quick group tabs counts from facets
  const groupCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of data?.facets.mineGroups ?? []) {
      map.set(f.value, f.count);
    }
    return map;
  }, [data?.facets.mineGroups]);

  const special664Total = useMemo(() => {
    return data?.facets.grantMethods.find((f) => f.value === '66.4')?.count ?? 0;
  }, [data?.facets.grantMethods]);

  const openMineModal = (target: MineItem | 'NEW') => {
    setError(null);
    if (target === 'NEW') {
      const defaultGroup = mineGroup !== 'ALL' ? mineGroup : 'Đất san lấp';
      const defaultType =
        data?.mineralTypeCatalog.find((t) => t.isActive && t.groupName === defaultGroup)?.name ??
        data?.mineralTypeCatalog.find((t) => t.isActive)?.name ??
        'Đất san lấp';
      setForm({
        recordType: defaultGroup.startsWith('Thu hồi') ? 'THU_HOI' : 'GIAY_PHEP',
        mineGroup: defaultGroup,
        name: '',
        mineralType: defaultType,
        companyName: '',
        commune: '',
        oldDistrict: oldDistrict !== 'ALL' ? oldDistrict : '',
        areaM2: '',
        coordsVn2000: '',
        licenseNo: '',
        issuer: 'UBND tỉnh Thanh Hóa',
        issueDate: '',
        licenseDuration: '',
        expiryDate: '',
        expiryDateText: '',
        reserveTotal: '',
        reserveRemaining: '',
        capacityYear: '',
        capacity2027: '',
        grantMethod: defaultGroup.startsWith('Thu hồi') ? 'Thu hồi dự án' : 'Đấu giá',
        status: 'DANG_HOAT_DONG',
        statusDetail: '',
        notes: '',
        ownerId: staff[0]?.id ?? '',
      });
    } else {
      setForm({
        recordType: target.recordType ?? 'GIAY_PHEP',
        mineGroup: target.mineGroup || 'Đất san lấp',
        name: target.name,
        mineralType: target.mineralType,
        companyName: target.companyName ?? '',
        commune: target.commune,
        oldDistrict: target.oldDistrict ?? '',
        areaM2:
          target.areaM2 !== null
            ? String(target.areaM2)
            : target.areaHa !== null
              ? String(Math.round(target.areaHa * 10000))
              : '',
        coordsVn2000: target.coordsVn2000 ?? '',
        licenseNo: target.licenseNo ?? '',
        issuer: target.issuer ?? 'UBND tỉnh Thanh Hóa',
        issueDate: target.issueDate ? toVietnamDateKey(target.issueDate) : '',
        licenseDuration: target.licenseDuration ?? '',
        expiryDate: target.expiryDate ? toVietnamDateKey(target.expiryDate) : '',
        expiryDateText: target.expiryDateText ?? '',
        reserveTotal: target.reserveTotal ?? '',
        reserveRemaining: target.reserveRemaining ?? '',
        capacityYear: target.capacityYear ?? '',
        capacity2027: target.capacity2027 ?? '',
        grantMethod: target.grantMethod ?? '',
        status: target.status,
        statusDetail: target.statusDetail ?? '',
        notes: target.notes ?? '',
        ownerId: target.ownerId ?? '',
      });
    }
    setMineModalError(null);
    setEditingMine(target);
  };

  const handleSaveMine = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMineModalError(null);
    try {
      const areaM2Num = form.areaM2.trim() ? Number(form.areaM2.replace(/,/g, '')) : null;
      const payload = {
        recordType: form.recordType,
        mineGroup: form.mineGroup,
        name:
          form.name.trim() ||
          `Mỏ ${form.mineralType} – ${form.commune}${form.oldDistrict ? ` (${form.oldDistrict})` : ''}`,
        mineralType: form.mineralType,
        companyName: form.companyName.trim() || null,
        commune: form.commune.trim(),
        oldDistrict: form.oldDistrict.trim() || null,
        areaM2: areaM2Num !== null && Number.isFinite(areaM2Num) ? areaM2Num : null,
        coordsVn2000: form.coordsVn2000.trim() || null,
        licenseNo: form.licenseNo.trim() || null,
        issuer: form.issuer.trim() || null,
        issueDate: form.issueDate || null,
        licenseDuration: form.licenseDuration.trim() || null,
        expiryDate: form.expiryDate || null,
        expiryDateText: form.expiryDateText.trim() || null,
        reserveTotal: form.reserveTotal.trim() || null,
        reserveRemaining: form.reserveRemaining.trim() || null,
        capacityYear: form.capacityYear.trim() || null,
        capacity2027: form.capacity2027.trim() || null,
        grantMethod: form.grantMethod || null,
        status: form.status,
        statusDetail: form.statusDetail.trim() || null,
        notes: form.notes.trim() || null,
        ownerId: form.ownerId || null,
      };
      if (editingMine === 'NEW') {
        await apiFetch('/mines', { method: 'POST', body: JSON.stringify(payload) });
        setNotice(`Đã thêm mới hồ sơ mỏ "${payload.name}".`);
      } else if (editingMine) {
        await apiFetch(`/mines/${editingMine.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setNotice(`Đã cập nhật hồ sơ mỏ "${payload.name}".`);
      }
      setMineModalError(null);
      setEditingMine(null);
      await load();
    } catch (err: any) {
      setMineModalError(err?.message ?? 'Không thể lưu hồ sơ mỏ.');
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async (mine: MineItem) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/mines/${mine.id}/undo`, { method: 'POST' });
      setNotice(`Đã hoàn tác lần sửa gần nhất của "${mine.name}".`);
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Không thể hoàn tác.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMine = async (mine: MineItem) => {
    if (!window.confirm(`Ẩn/xóa mềm hồ sơ mỏ "${mine.companyName || mine.name}"?`)) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/mines/${mine.id}`, { method: 'DELETE' });
      setNotice(`Đã xóa mềm hồ sơ mỏ "${mine.companyName || mine.name}".`);
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Không thể xóa hồ sơ mỏ.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateReviewTask = async (mine: MineItem, fromDetailModal = false) => {
    setBusy(true);
    if (fromDetailModal) {
      setDetailError(null);
      setDetailNotice(null);
    } else {
      setError(null);
    }
    try {
      const created = await apiFetch<{ code: string; title: string }>(
        `/mines/${mine.id}/create-review-task`,
        { method: 'POST' },
      );
      const msg = `Đã tạo nhanh nhiệm vụ rà soát ${created.code}: ${created.title}`;
      if (fromDetailModal) setDetailNotice(msg);
      else setNotice(msg);
    } catch (err: any) {
      const msg = err?.message ?? 'Không thể tạo nhiệm vụ rà soát.';
      if (fromDetailModal) setDetailError(msg);
      else setError(msg);
    } finally {
      setBusy(false);
    }
  };

  // ========================
  // MINERAL TYPE CATALOG HANDLERS
  // ========================
  const resetTypeForm = () => {
    setEditingTypeId(null);
    setTypeForm({
      name: '',
      groupName: 'Đất san lấp',
      unit: 'm3',
      color: 'amber',
      sortOrder: 10,
      description: '',
    });
  };

  const handleSaveMineralType = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setCatalogError(null);
    setCatalogNotice(null);
    try {
      if (editingTypeId) {
        const res = await apiFetch<{ name: string; syncedCount?: number }>(
          `/mines/mineral-types/${editingTypeId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              name: typeForm.name,
              groupName: typeForm.groupName,
              unit: typeForm.unit,
              color: typeForm.color,
              sortOrder: Number(typeForm.sortOrder) || 0,
              description: typeForm.description || null,
              syncMines: true,
            }),
          },
        );
        setCatalogNotice(
          `Đã cập nhật loại khoáng sản "${res.name}"${res.syncedCount ? ` (đồng bộ ${res.syncedCount} mỏ)` : ''}.`,
        );
      } else {
        const res = await apiFetch<{ name: string }>('/mines/mineral-types', {
          method: 'POST',
          body: JSON.stringify({
            name: typeForm.name,
            groupName: typeForm.groupName,
            unit: typeForm.unit,
            color: typeForm.color,
            sortOrder: Number(typeForm.sortOrder) || 0,
            description: typeForm.description || null,
          }),
        });
        setCatalogNotice(`Đã thêm loại khoáng sản mới "${res.name}".`);
      }
      resetTypeForm();
      await load();
    } catch (err: any) {
      setCatalogError(err?.message ?? 'Không thể lưu loại khoáng sản.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTypeActive = async (t: MineralTypeItem) => {
    setBusy(true);
    setCatalogError(null);
    setCatalogNotice(null);
    try {
      await apiFetch(`/mines/mineral-types/${t.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !t.isActive }),
      });
      setCatalogNotice(
        t.isActive
          ? `Đã tạm ẩn loại "${t.name}" khỏi danh sách chọn mới.`
          : `Đã kích hoạt lại loại khoáng sản "${t.name}".`,
      );
      await load();
    } catch (err: any) {
      setCatalogError(err?.message ?? 'Không thể cập nhật trạng thái loại khoáng sản.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMineralType = async (t: MineralTypeItem) => {
    const confirmMsg =
      t.mineCount > 0
        ? `Loại "${t.name}" đang gắn với ${t.mineCount} mỏ. Hệ thống sẽ tạm ẩn khỏi danh sách chọn mới (giữ nguyên dữ liệu các mỏ cũ). Tiếp tục?`
        : `Xóa vĩnh viễn loại khoáng sản "${t.name}" khỏi danh mục?`;
    if (!window.confirm(confirmMsg)) return;
    setBusy(true);
    setCatalogError(null);
    setCatalogNotice(null);
    try {
      const res = await apiFetch<{ message: string }>(`/mines/mineral-types/${t.id}`, {
        method: 'DELETE',
      });
      setCatalogNotice(res.message);
      await load();
    } catch (err: any) {
      setCatalogError(err?.message ?? 'Không thể xóa loại khoáng sản.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setBusy(true);
    setError(null);
    try {
      const token = getStoredToken();
      const fd = new FormData();
      fd.append('file', file);
      const resp = await fetch(`${API_BASE}/mines/import-xlsx`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json?.message ?? 'Nhập Excel thất bại.');
      }
      setNotice(
        `Đã đọc ${json.parsedCount} dòng từ "${file.name}": thêm mới ${json.insertedCount} mỏ, bỏ qua ${json.skippedDuplicates} mỏ trùng, đồng bộ ${json.registeredTypesCount} loại khoáng sản.`,
      );
      await load();
    } catch (err: any) {
      setError(err?.message ?? 'Không thể nhập tệp Excel.');
    } finally {
      setBusy(false);
    }
  };

  const filteredCatalog = useMemo(() => {
    return (data?.mineralTypeCatalog ?? []).filter((t) => {
      if (catalogGroupFilter !== 'ALL' && t.groupName !== catalogGroupFilter) return false;
      if (catalogSearch.trim()) {
        const q = catalogSearch.trim().toLowerCase();
        return (
          t.name.toLowerCase().includes(q) ||
          t.groupName.toLowerCase().includes(q) ||
          (t.description ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data?.mineralTypeCatalog, catalogGroupFilter, catalogSearch]);

  const activeCatalogTypes = useMemo(
    () => (data?.mineralTypeCatalog ?? []).filter((t) => t.isActive),
    [data?.mineralTypeCatalog],
  );

  const availableGroups = useMemo(() => {
    const s = new Set<string>(DEFAULT_MINE_GROUPS);
    for (const g of data?.mineGroups ?? []) s.add(g);
    return [...s];
  }, [data?.mineGroups]);

  const communeToDistrictMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of data?.facets.locationPairs ?? []) {
      if (!map.has(p.commune.toLowerCase())) {
        map.set(p.commune.toLowerCase(), p.oldDistrict);
      }
    }
    return map;
  }, [data?.facets.locationPairs]);

  const mineralTypeComboboxOptions = useMemo<ComboboxOption[]>(() => {
    return activeCatalogTypes.map((t) => ({
      value: t.name,
      subLabel: t.groupName,
      badge: `${t.mineCount} mỏ`,
    }));
  }, [activeCatalogTypes]);

  const oldDistrictComboboxOptions = useMemo<ComboboxOption[]>(() => {
    return (data?.facets.oldDistricts ?? []).map((d) => ({
      value: d.value,
      badge: `${d.count} mỏ`,
    }));
  }, [data?.facets.oldDistricts]);

  const communeComboboxOptions = useMemo<ComboboxOption[]>(() => {
    const selectedDistrict = form.oldDistrict.trim().toLowerCase();
    const list = (data?.facets.communes ?? []).map((c) => {
      const dist = communeToDistrictMap.get(c.value.toLowerCase());
      const matchesSelected = Boolean(
        selectedDistrict && dist && dist.toLowerCase() === selectedDistrict,
      );
      return {
        value: c.value,
        subLabel: dist,
        badge: `${c.count} mỏ`,
        _priority: matchesSelected ? 0 : 1,
      };
    });
    list.sort(
      (a, b) => a._priority - b._priority || a.value.localeCompare(b.value, 'vi'),
    );
    return list.map(({ value, subLabel, badge }) => ({ value, subLabel, badge }));
  }, [data?.facets.communes, communeToDistrictMap, form.oldDistrict]);

  return (
    <div className="space-y-4 w-full">
      {/* Header & Top Action Bar */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2 flex-wrap">
            <IconMapPin size={22} />
            <span>CSDL Mỏ khoáng sản (Điều 14.2)</span>
            {data && (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                {data.summary.total} / {data.summary.totalAll} hồ sơ
              </span>
            )}
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Chuẩn hóa theo mẫu Tổng hợp danh sách các mỏ (Xã mới · Huyện/Thị xã cũ · Diện tích m² · Trữ lượng · Công suất &amp; Dự kiến 2027 · Cơ chế 66.4 · Thu hồi dự án)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              resetTypeForm();
              setCatalogOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl border text-sm font-medium flex items-center gap-1.5 cursor-pointer hover:opacity-90"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <IconTag size={16} />
            <span>Loại khoáng sản ({data?.mineralTypeCatalog.filter((t) => t.isActive).length ?? 0})</span>
          </button>

          {data?.permissions.canEdit && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={handleImportExcel}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl border text-sm font-medium flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <IconUpload size={16} /> Nhập Excel mẫu
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() =>
              downloadBinaryFile(
                `/mines/export.xlsx${buildFilterQueryString()}`,
                `CSDL_Mo_KhoangSan_${new Date().toISOString().slice(0, 10)}.xlsx`,
              )
            }
            className="px-3.5 py-2 rounded-xl border text-sm font-medium flex items-center gap-1.5 cursor-pointer hover:opacity-90"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <IconDownload size={16} /> Xuất Excel ({data?.summary.total ?? 0})
          </button>

          {data?.permissions.canEdit && (
            <button
              type="button"
              onClick={() => openMineModal('NEW')}
              className="px-3.5 py-2 rounded-xl text-sm font-semibold text-white flex items-center gap-1.5 cursor-pointer hover:opacity-95"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <IconPlus size={16} /> Thêm mỏ mới
            </button>
          )}
        </div>
      </div>

      {/* Notices & Errors */}
      {error && (
        <div className="p-3 rounded-xl text-sm bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/30 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <IconX size={16} />
          </button>
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl text-sm bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <IconX size={16} />
          </button>
        </div>
      )}

      {/* Quick-Filter Tabs by Phụ lục / Nhóm mỏ (Matches Excel Sheets + 66.4) */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setMineGroup('ALL');
            if (grantMethod === '66.4') setGrantMethod('ALL');
          }}
          className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium border cursor-pointer transition ${
            mineGroup === 'ALL' && grantMethod !== '66.4'
              ? 'text-white border-transparent'
              : ''
          }`}
          style={
            mineGroup === 'ALL' && grantMethod !== '66.4'
              ? { backgroundColor: 'var(--accent)' }
              : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }
          }
        >
          Tất cả ({data?.summary.totalAll ?? 0})
        </button>

        {availableGroups.map((g) => {
          const cnt = groupCountMap.get(g) ?? 0;
          const active = mineGroup === g && grantMethod !== '66.4';
          return (
            <button
              key={g}
              type="button"
              onClick={() => {
                setMineGroup(active ? 'ALL' : g);
                setMineralType('ALL');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium border cursor-pointer transition ${
                active ? 'text-white border-transparent' : ''
              }`}
              style={
                active
                  ? { backgroundColor: 'var(--accent)' }
                  : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }
              }
            >
              {g} ({cnt})
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            if (grantMethod === '66.4') {
              setGrantMethod('ALL');
            } else {
              setMineGroup('ALL');
              setGrantMethod('66.4');
            }
          }}
          className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer transition ${
            grantMethod === '66.4'
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30'
          }`}
        >
          Mỏ đặc thù 66.4 ({special664Total})
        </button>
      </div>

      {/* Live Aggregated KPI Cards */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div
            className="p-3.5 rounded-2xl border"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Hồ sơ đang hiển thị
            </div>
            <div className="text-2xl font-bold mt-1">{fmtNum(data.summary.total)}</div>
            <div className="text-xs mt-1 flex flex-wrap gap-x-2 gap-y-0.5" style={{ color: 'var(--text-muted)' }}>
              <span className="text-emerald-600 dark:text-emerald-400">
                HĐ: {data.summary.activeCount}
              </span>
              <span className="text-amber-600 dark:text-amber-400">
                Chưa HĐ: {data.summary.notStartedCount}
              </span>
              <span className="text-rose-600 dark:text-rose-400">
                Dừng/Khác: {data.summary.stoppedCount}
              </span>
            </div>
          </div>

          <div
            className="p-3.5 rounded-2xl border"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Tổng diện tích (m²)
            </div>
            <div className="text-xl sm:text-2xl font-bold mt-1 truncate" title={fmtNum(data.summary.totalAreaM2)}>
              {fmtNum(data.summary.totalAreaM2)}
            </div>
            <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              ≈ {fmtNum(Math.round((data.summary.totalAreaM2 / 10000) * 100) / 100)} ha
            </div>
          </div>

          <div
            className="p-3.5 rounded-2xl border"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Tổng trữ lượng KT (m³)
            </div>
            <div className="text-xl sm:text-2xl font-bold mt-1 truncate" title={fmtNum(data.summary.totalReserveM3)}>
              {fmtNum(data.summary.totalReserveM3)}
            </div>
            <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              Cộng dồn các mỏ theo bộ lọc
            </div>
          </div>

          <div
            className="p-3.5 rounded-2xl border"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Công suất dự kiến 2027
            </div>
            <div
              className="text-xl sm:text-2xl font-bold mt-1 text-blue-700 dark:text-blue-300 truncate"
              title={fmtNum(data.summary.totalCapacity2027)}
            >
              {fmtNum(data.summary.totalCapacity2027)}
            </div>
            <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              CS GP/năm: {fmtNum(data.summary.totalCapacityYear)} m³
            </div>
          </div>

          <div
            className="p-3.5 rounded-2xl border col-span-2 lg:col-span-1"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-xs font-medium flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
              <IconAlert size={14} className="text-amber-500" /> Cảnh báo thời hạn GP
            </div>
            <div className="mt-1.5 flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() =>
                  setExpiryFilter(expiryFilter === 'EXPIRING_SOON' ? 'ALL' : 'EXPIRING_SOON')
                }
                className={`px-2 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                  expiryFilter === 'EXPIRING_SOON'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                }`}
              >
                ≤ 6 tháng: {data.summary.expiringSoon}
              </button>
              <button
                type="button"
                onClick={() =>
                  setExpiryFilter(expiryFilter === 'EXPIRED' ? 'ALL' : 'EXPIRED')
                }
                className={`px-2 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                  expiryFilter === 'EXPIRED'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                }`}
              >
                Hết hạn: {data.summary.expired}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Multi-dimensional Filter Bar */}
      <div
        className="p-3.5 rounded-2xl border space-y-3"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[240px]">
            <IconSearch
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên đơn vị, số GP/QĐ, địa chỉ mỏ, xã, huyện cũ, loại KS, ghi chú..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border text-sm"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => setShowAdvancedFilters((v) => !v)}
            className="px-3 py-2 rounded-xl border text-sm font-medium flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <IconFilter size={15} />
            <span>Bộ lọc ({activeFilterCount})</span>
          </button>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="px-3 py-2 rounded-xl border text-sm font-medium text-rose-600 dark:text-rose-400 border-rose-500/30 bg-rose-500/10 cursor-pointer flex items-center gap-1"
            >
              <IconX size={14} /> Xóa bộ lọc
            </button>
          )}
        </div>

        {showAdvancedFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Loại khoáng sản cụ thể
              </label>
              <select
                value={mineralType}
                onChange={(e) => setMineralType(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <option value="ALL">Tất cả loại khoáng sản</option>
                {(data?.facets.mineralTypes ?? []).map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.value} ({f.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Huyện, thị xã cũ
              </label>
              <select
                value={oldDistrict}
                onChange={(e) => {
                  setOldDistrict(e.target.value);
                  setCommune('ALL');
                }}
                className="w-full px-2.5 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <option value="ALL">Tất cả huyện, thị xã cũ</option>
                {(data?.facets.oldDistricts ?? []).map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.value} ({f.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Địa bàn theo xã (mới)
              </label>
              <select
                value={commune}
                onChange={(e) => setCommune(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <option value="ALL">Tất cả xã / phường</option>
                {(data?.facets.communes ?? []).map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.value} ({f.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Tình trạng hoạt động
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <option value="ALL">Tất cả tình trạng</option>
                {MINE_STATUS_OPTIONS.map((opt) => {
                  const cnt = data?.facets.statuses.find((s) => s.value === opt.value)?.count ?? 0;
                  return (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} ({cnt})
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Hình thức cấp phép / Cơ chế
              </label>
              <select
                value={grantMethod}
                onChange={(e) => setGrantMethod(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <option value="ALL">Tất cả hình thức / cơ chế</option>
                {(data?.facets.grantMethods ?? []).map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.value} ({f.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Loại hồ sơ pháp lý
              </label>
              <select
                value={recordType}
                onChange={(e) => setRecordType(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <option value="ALL">Tất cả (GP khai thác + Thu hồi)</option>
                {MINE_RECORD_TYPES.map((rt) => (
                  <option key={rt.value} value={rt.value}>
                    {rt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Thời hạn khai thác
              </label>
              <select
                value={expiryFilter}
                onChange={(e) => setExpiryFilter(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <option value="ALL">Tất cả thời hạn</option>
                <option value="EXPIRING_SOON">Sắp hết hạn (≤ 6 tháng)</option>
                <option value="EXPIRED">Đã quá hạn khai thác</option>
                <option value="EXPIRING_OR_EXPIRED">Cần rà soát (Sắp hết hạn + Quá hạn)</option>
                <option value="VALID">Còn hạn dài (&gt; 6 tháng)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Chuyên viên phụ trách
              </label>
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <option value="ALL">Tất cả chuyên viên</option>
                {staff.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Desktop Data Table (lg+) */}
      <div
        className="hidden lg:block rounded-2xl border overflow-hidden"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr
                className="text-left text-xs font-semibold border-b"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <th className="py-3 px-2.5 w-11 text-center">STT</th>
                <th className="py-3 px-2.5 min-w-[180px]">Giấy phép / Ngày</th>
                <th className="py-3 px-2.5 min-w-[155px]">Loại khoáng sản</th>
                <th className="py-3 px-2.5 min-w-[230px]">Tên đơn vị / Dự án</th>
                <th className="py-3 px-2.5 min-w-[155px]">Địa bàn (Xã / Huyện cũ)</th>
                <th className="py-3 px-2.5 min-w-[130px] text-right">DT (m²) / Trữ lượng</th>
                <th className="py-3 px-2.5 min-w-[135px] text-right">CS năm / DK 2027</th>
                <th className="py-3 px-2.5 min-w-[130px]">Thời hạn GP / Đến</th>
                <th className="py-3 px-2.5 min-w-[165px]">Tình trạng / Cơ chế</th>
                <th className="py-3 px-2.5 w-[132px] text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {loading && (
                <tr>
                  <td colSpan={10}>
                    <LoadingState compact />
                  </td>
                </tr>
              )}
              {!loading && pagedItems.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                    Không tìm thấy hồ sơ mỏ nào khớp với bộ lọc hiện tại.
                  </td>
                </tr>
              )}
              {!loading &&
                pagedItems.map((m, idx) => {
                  const rowNum = pageSize === 0 ? idx + 1 : (page - 1) * pageSize + idx + 1;
                  const statusBadge = STATUS_BADGE_MAP[m.status] ?? {
                    label: m.status,
                    className: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
                  };
                  const colorKey = mineralColorMap.get(m.mineralType) ?? 'slate';
                  const mineralBadge = GROUP_BADGE_COLORS[colorKey] ?? GROUP_BADGE_COLORS.slate;

                  return (
                    <tr
                      key={m.id}
                      className="align-top hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                    >
                      <td className="py-3 px-2.5 text-center text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                        {rowNum}
                      </td>

                      <td className="py-3 px-2.5">
                        <div
                          className="font-medium text-xs leading-snug line-clamp-2"
                          title={m.licenseNo ?? 'Chưa có số giấy phép'}
                        >
                          {m.licenseNo || '—'}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          <span className="text-[10px] px-1.5 py-0.5 rounded-md border bg-black/5 dark:bg-white/5" style={{ borderColor: 'var(--border-subtle)' }}>
                            {m.mineGroup}
                          </span>
                          {m.recordType === 'THU_HOI' && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md border bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                              Thu hồi
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-2.5">
                        <span
                          className={`inline-block text-xs font-medium px-2 py-0.5 rounded-lg border ${mineralBadge}`}
                          title={m.mineralType}
                        >
                          {m.mineralType}
                        </span>
                      </td>

                      <td className="py-3 px-2.5">
                        <div
                          className="font-semibold text-xs leading-snug line-clamp-2"
                          title={m.companyName || m.name}
                        >
                          {m.companyName || m.name}
                        </div>
                        {m.companyName && m.name !== m.companyName && (
                          <div
                            className="text-[11px] mt-0.5 line-clamp-2"
                            style={{ color: 'var(--text-muted)' }}
                            title={m.name}
                          >
                            {m.name}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-2.5 text-xs">
                        <div className="font-medium" title={m.commune}>
                          {m.commune}
                        </div>
                        {m.oldDistrict && (
                          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {m.oldDistrict}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-2.5 text-right text-xs tabular-nums">
                        <div className="font-medium">
                          {m.areaM2 !== null ? `${fmtNum(m.areaM2)} m²` : m.areaHa !== null ? `${fmtNum(m.areaHa * 10000)} m²` : '—'}
                        </div>
                        <div
                          className="text-[11px] mt-0.5 truncate max-w-[140px] ml-auto"
                          style={{ color: 'var(--text-muted)' }}
                          title={m.reserveTotal ?? ''}
                        >
                          TL: {m.reserveTotal || '—'}
                        </div>
                      </td>

                      <td className="py-3 px-2.5 text-right text-xs tabular-nums">
                        <div
                          className="truncate max-w-[140px] ml-auto"
                          title={m.capacityYear ?? ''}
                        >
                          {m.capacityYear || '—'}
                        </div>
                        {m.capacity2027 && (
                          <div className="text-[11px] mt-0.5 font-medium text-blue-700 dark:text-blue-300">
                            2027: {m.capacity2027}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-2.5 text-xs">
                        {m.licenseDuration && (
                          <div
                            className="text-[11px] truncate max-w-[130px]"
                            style={{ color: 'var(--text-muted)' }}
                            title={m.licenseDuration}
                          >
                            {m.licenseDuration}
                          </div>
                        )}
                        <div className="mt-0.5 font-medium">
                          {m.expiryDate ? (
                            <span
                              className={
                                m.isExpired
                                  ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                  : m.isExpiringSoon
                                    ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                    : ''
                              }
                            >
                              {toVietnamDateKey(m.expiryDate)}
                            </span>
                          ) : (
                            m.expiryDateText || '—'
                          )}
                        </div>
                        {m.isExpired && (
                          <span className="inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300">
                            Quá hạn
                          </span>
                        )}
                        {m.isExpiringSoon && (
                          <span className="inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            Còn {m.daysUntilExpiry} ngày
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-2.5 text-xs">
                        <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-lg border ${statusBadge.className}`}>
                          {statusBadge.label}
                        </span>
                        {m.statusDetail && m.statusDetail !== statusBadge.label && (
                          <div
                            className="text-[11px] mt-0.5 line-clamp-2"
                            style={{ color: 'var(--text-muted)' }}
                            title={m.statusDetail}
                          >
                            {m.statusDetail}
                          </div>
                        )}
                        {m.grantMethod && (
                          <div className="mt-1">
                            <span
                              className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                                m.grantMethod === '66.4'
                                  ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30'
                                  : 'bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10'
                              }`}
                            >
                              {m.grantMethod}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-2.5 text-right">
                        <div className="flex items-center justify-end gap-1 flex-wrap">
                          <button
                            type="button"
                            onClick={() => openHistoryModal(m)}
                            title="Xem chi tiết & lịch sử thay đổi"
                            className="px-2 py-1 rounded-lg border text-xs cursor-pointer hover:opacity-80"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            Chi tiết
                          </button>
                          {data?.permissions.canEdit && (
                            <button
                              type="button"
                              onClick={() => openMineModal(m)}
                              title="Chỉnh sửa hồ sơ mỏ"
                              className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <IconEdit size={14} />
                            </button>
                          )}
                          {data?.permissions.canDeleteUndo && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleUndo(m)}
                                title="Hoàn tác lần sửa gần nhất (Trưởng phòng)"
                                className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80 text-amber-600 dark:text-amber-400"
                                style={{ borderColor: 'var(--border-subtle)' }}
                              >
                                <IconUndo size={14} />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDeleteMine(m)}
                                title="Xóa mềm hồ sơ mỏ (Trưởng phòng)"
                                className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80 text-rose-600 dark:text-rose-400"
                                style={{ borderColor: 'var(--border-subtle)' }}
                              >
                                <IconTrash size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile & Tablet Cards (< lg) — Zero data truncation */}
      <div className="lg:hidden space-y-3">
        {loading && (
          <div className="surface-card rounded-2xl">
            <LoadingState compact />
          </div>
        )}
        {!loading && pagedItems.length === 0 && (
          <div
            className="p-6 rounded-2xl border text-center text-sm"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            Không tìm thấy hồ sơ mỏ nào khớp với bộ lọc hiện tại.
          </div>
        )}
        {!loading &&
          pagedItems.map((m, idx) => {
            const rowNum = pageSize === 0 ? idx + 1 : (page - 1) * pageSize + idx + 1;
            const statusBadge = STATUS_BADGE_MAP[m.status] ?? {
              label: m.status,
              className: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
            };
            const colorKey = mineralColorMap.get(m.mineralType) ?? 'slate';
            const mineralBadge = GROUP_BADGE_COLORS[colorKey] ?? GROUP_BADGE_COLORS.slate;

            return (
              <div
                key={m.id}
                className="p-4 rounded-2xl border space-y-2.5"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold opacity-60">#{rowNum}</span>
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-lg border ${mineralBadge}`}>
                        {m.mineralType}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-lg border bg-black/5 dark:bg-white/5" style={{ borderColor: 'var(--border-subtle)' }}>
                        {m.mineGroup}
                      </span>
                      {m.grantMethod && (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                          {m.grantMethod}
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-base leading-snug break-words">
                      {m.companyName || m.name}
                    </h3>
                    {m.companyName && m.name !== m.companyName && (
                      <p className="text-xs break-words" style={{ color: 'var(--text-muted)' }}>
                        {m.name}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm pt-1">
                  <div>
                    <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Giấy phép / Ngày</span>
                    <span className="font-medium break-words">{m.licenseNo || '—'}</span>
                  </div>
                  <div>
                    <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Địa bàn (Xã mới / Huyện cũ)</span>
                    <span className="font-medium break-words">
                      {m.commune}
                      {m.oldDistrict ? ` · ${m.oldDistrict}` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Diện tích &amp; Trữ lượng</span>
                    <span>
                      {m.areaM2 !== null ? `${fmtNum(m.areaM2)} m²` : '—'} · TL: {m.reserveTotal || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Công suất (/năm · DK 2027)</span>
                    <span>
                      {m.capacityYear || '—'}
                      {m.capacity2027 ? ` · 2027: ${m.capacity2027}` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Thời hạn GP / Khai thác đến</span>
                    <span>
                      {m.licenseDuration ? `${m.licenseDuration} · ` : ''}
                      {m.expiryDate ? toVietnamDateKey(m.expiryDate) : m.expiryDateText || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Tình trạng hoạt động</span>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-lg border ${statusBadge.className}`}>
                        {statusBadge.label}
                      </span>
                      {m.statusDetail && m.statusDetail !== statusBadge.label && (
                        <span className="text-xs break-words" style={{ color: 'var(--text-muted)' }}>
                          {m.statusDetail}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={() => openHistoryModal(m)}
                    className="px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    Chi tiết &amp; Lịch sử
                  </button>
                  {data?.permissions.canEdit && (
                    <button
                      type="button"
                      onClick={() => openMineModal(m)}
                      className="px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1 cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <IconEdit size={14} /> Chỉnh sửa
                    </button>
                  )}
                  {(m.isExpiringSoon || m.isExpired) && data?.permissions.canEdit && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleCreateReviewTask(m)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 cursor-pointer"
                    >
                      + Tạo việc rà soát
                    </button>
                  )}
                  {data?.permissions.canDeleteUndo && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleUndo(m)}
                        className="px-3 py-1.5 rounded-xl border text-xs font-medium text-amber-600 dark:text-amber-400 cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        Hoàn tác
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteMine(m)}
                        className="px-3 py-1.5 rounded-xl border text-xs font-medium text-rose-600 dark:text-rose-400 cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        Xóa mềm
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
      </div>

      {/* Pagination Controls */}
      {(() => {
        const totalFiltered = data?.pagination?.total ?? data?.summary.total ?? items.length;
        if (totalFiltered === 0) return null;
        return (
        <div
          className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl border text-sm"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
            <span>
              Hiển thị{' '}
              <strong>
                {pageSize === 0 ? 1 : (page - 1) * pageSize + 1}–
                {pageSize === 0 ? totalFiltered : Math.min(page * pageSize, totalFiltered)}
              </strong>{' '}
              trong tổng số <strong>{totalFiltered}</strong> hồ sơ
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="px-2 py-1 rounded-lg border text-xs"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <option value={25}>25 / trang</option>
              <option value={50}>50 / trang</option>
              <option value={100}>100 / trang</option>
              <option value={0}>Tất cả ({totalFiltered})</option>
            </select>
          </div>

          {pageSize > 0 && totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-xl border text-xs font-medium disabled:opacity-40 cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                Trước
              </button>
              <span className="text-xs px-2 font-medium">
                Trang {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-xl border text-xs font-medium disabled:opacity-40 cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                Sau
              </button>
            </div>
          )}
        </div>
        );
      })()}

      {/* ========================================================
          MODAL 1: QUẢN LÝ DANH MỤC LOẠI KHOÁNG SẢN (THÊM / SỬA / BỚT)
         ======================================================== */}
      {catalogOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-4">
          <div
            className="w-full max-w-4xl max-h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between gap-2"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <IconTag size={18} /> Quản lý Danh mục Loại mỏ khoáng sản
                </h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Thêm mới, chỉnh sửa tên/nhóm/đơn vị (tự đồng bộ sang các mỏ liên quan), hoặc ẩn/xóa loại khoáng sản
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCatalogError(null);
                  setCatalogNotice(null);
                  setCatalogOpen(false);
                }}
                className="p-1.5 rounded-xl border cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <IconX size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {catalogError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl text-sm bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/40 flex items-start justify-between gap-2"
                >
                  <span className="font-medium break-words">{catalogError}</span>
                  <button type="button" onClick={() => setCatalogError(null)} className="cursor-pointer shrink-0">
                    <IconX size={15} />
                  </button>
                </div>
              )}
              {catalogNotice && (
                <div className="p-3 rounded-xl text-sm bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 flex items-start justify-between gap-2">
                  <span className="break-words">{catalogNotice}</span>
                  <button type="button" onClick={() => setCatalogNotice(null)} className="cursor-pointer shrink-0">
                    <IconX size={15} />
                  </button>
                </div>
              )}
              {data?.permissions.canEdit && (
                <form
                  onSubmit={handleSaveMineralType}
                  className="p-4 rounded-xl border space-y-3"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold">
                      {editingTypeId ? 'Chỉnh sửa loại khoáng sản' : 'Thêm loại khoáng sản mới'}
                    </h3>
                    {editingTypeId && (
                      <button
                        type="button"
                        onClick={resetTypeForm}
                        className="text-xs underline cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Hủy sửa
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">
                        Tên loại khoáng sản *
                      </label>
                      <input
                        type="text"
                        required
                        value={typeForm.name}
                        onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })}
                        placeholder="VD: Đá vôi làm VLXDTT, Cát trắng, Quặng crômit..."
                        className="w-full px-3 py-2 rounded-xl border text-sm"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Nhóm phụ lục *
                      </label>
                      <input
                        list="mine-group-datalist"
                        required
                        value={typeForm.groupName}
                        onChange={(e) => setTypeForm({ ...typeForm, groupName: e.target.value })}
                        placeholder="Chọn hoặc nhập nhóm mới"
                        className="w-full px-3 py-2 rounded-xl border text-sm"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      />
                      <datalist id="mine-group-datalist">
                        {availableGroups.map((g) => (
                          <option key={g} value={g} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Đơn vị tính
                      </label>
                      <select
                        value={typeForm.unit}
                        onChange={(e) => setTypeForm({ ...typeForm, unit: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border text-sm"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <option value="m3">m³</option>
                        <option value="tấn">tấn</option>
                        <option value="m3/tấn">m³ / tấn</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">Màu hiển thị</label>
                      <select
                        value={typeForm.color}
                        onChange={(e) => setTypeForm({ ...typeForm, color: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border text-sm"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        {COLOR_OPTIONS.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">Thứ tự sắp xếp</label>
                      <input
                        type="number"
                        min={0}
                        value={typeForm.sortOrder}
                        onChange={(e) =>
                          setTypeForm({ ...typeForm, sortOrder: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-xl border text-sm"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">Ghi chú / Mô tả</label>
                      <input
                        type="text"
                        value={typeForm.description}
                        onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })}
                        placeholder="Mô tả ngắn (không bắt buộc)"
                        className="w-full px-3 py-2 rounded-xl border text-sm"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 rounded-xl text-sm font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                      style={{ backgroundColor: 'var(--accent)' }}
                    >
                      <IconCheck size={15} />
                      {editingTypeId ? 'Lưu cập nhật loại KS' : 'Thêm loại khoáng sản'}
                    </button>
                  </div>
                </form>
              )}

              {/* Filter inside Catalog Modal */}
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Tìm kiếm loại khoáng sản..."
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                  }}
                />
                <select
                  value={catalogGroupFilter}
                  onChange={(e) => setCatalogGroupFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <option value="ALL">Tất cả nhóm phụ lục</option>
                  {availableGroups.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              {/* Catalog List */}
              <div className="rounded-xl border overflow-x-auto" style={{ borderColor: 'var(--border-subtle)' }}>
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr
                      className="text-left text-xs font-semibold border-b"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <th className="py-2.5 px-3">Loại khoáng sản</th>
                      <th className="py-2.5 px-3">Nhóm phụ lục</th>
                      <th className="py-2.5 px-3 text-center">Đơn vị</th>
                      <th className="py-2.5 px-3 text-center">Số mỏ</th>
                      <th className="py-2.5 px-3 text-center">Trạng thái</th>
                      <th className="py-2.5 px-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {filteredCatalog.map((t) => {
                      const badge =
                        GROUP_BADGE_COLORS[t.color ?? 'slate'] ?? GROUP_BADGE_COLORS.slate;
                      return (
                        <tr key={t.id} className={t.isActive ? '' : 'opacity-60'}>
                          <td className="py-2.5 px-3">
                            <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-lg border ${badge}`}>
                              {t.name}
                            </span>
                            {t.description && (
                              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                {t.description}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-xs">{t.groupName}</td>
                          <td className="py-2.5 px-3 text-xs text-center">{t.unit}</td>
                          <td className="py-2.5 px-3 text-xs text-center font-semibold">
                            {t.mineCount}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-center">
                            {t.isActive ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-medium">
                                Đang dùng
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-slate-500/15 text-slate-600 dark:text-slate-400 font-medium">
                                Đã ẩn
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {data?.permissions.canEdit && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingTypeId(t.id);
                                      setTypeForm({
                                        name: t.name,
                                        groupName: t.groupName,
                                        unit: t.unit,
                                        color: t.color ?? 'slate',
                                        sortOrder: t.sortOrder,
                                        description: t.description ?? '',
                                      });
                                    }}
                                    className="px-2 py-1 rounded-lg border text-xs cursor-pointer"
                                    style={{ borderColor: 'var(--border-subtle)' }}
                                  >
                                    Sửa
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleToggleTypeActive(t)}
                                    className="px-2 py-1 rounded-lg border text-xs cursor-pointer"
                                    style={{ borderColor: 'var(--border-subtle)' }}
                                  >
                                    {t.isActive ? 'Ẩn' : 'Bật lại'}
                                  </button>
                                </>
                              )}
                              {data?.permissions.canDeleteUndo && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDeleteMineralType(t)}
                                  className="px-2 py-1 rounded-lg border text-xs text-rose-600 dark:text-rose-400 cursor-pointer"
                                  style={{ borderColor: 'var(--border-subtle)' }}
                                >
                                  Xóa
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 2: THÊM / CHỈNH SỬA HỒ SƠ MỎ KHOÁNG SẢN
         ======================================================== */}
      {editingMine && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-4">
          <div
            className="w-full max-w-4xl max-h-[92vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <h2 className="text-lg font-bold">
                {editingMine === 'NEW' ? 'Thêm mới hồ sơ mỏ khoáng sản' : 'Chỉnh sửa hồ sơ mỏ khoáng sản'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setMineModalError(null);
                  setEditingMine(null);
                }}
                className="p-1.5 rounded-xl border cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <IconX size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveMine} className="p-5 overflow-y-auto space-y-5">
              {/* Section 1: Phân loại & Chủ đầu tư */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                  1. Phân loại mỏ &amp; Đơn vị khai thác
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Loại hồ sơ *</label>
                    <select
                      value={form.recordType}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          recordType: e.target.value as 'GIAY_PHEP' | 'THU_HOI',
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {MINE_RECORD_TYPES.map((rt) => (
                        <option key={rt.value} value={rt.value}>
                          {rt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Nhóm phụ lục *</label>
                    <select
                      value={form.mineGroup}
                      onChange={(e) => setForm({ ...form, mineGroup: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {availableGroups.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Loại khoáng sản *</label>
                    <SearchableCombobox
                      required
                      value={form.mineralType}
                      onChange={(val, opt) =>
                        setForm((prev) => ({
                          ...prev,
                          mineralType: val,
                          mineGroup: opt?.subLabel ? opt.subLabel : prev.mineGroup,
                        }))
                      }
                      options={mineralTypeComboboxOptions}
                      placeholder="Bấm để chọn hoặc gõ tìm loại khoáng sản..."
                      emptyText="Không tìm thấy loại khoáng sản — bạn vẫn có thể nhập mới"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold mb-1">Tên đơn vị (Doanh nghiệp / Chủ đầu tư)</label>
                    <input
                      type="text"
                      value={form.companyName}
                      onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                      placeholder="VD: Công ty cổ phần Hiệp Phát Cẩm Thủy"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold mb-1">Tên mỏ / Địa chỉ dự án chi tiết *</label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="VD: Mỏ đất san lấp xã Cẩm Tú hoặc Dự án Cụm công nghiệp..."
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Địa bàn & Thông số kỹ thuật */}
              <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                  2. Địa bàn &amp; Thông số kỹ thuật
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Địa chỉ theo xã (mới) *</label>
                    <SearchableCombobox
                      required
                      value={form.commune}
                      onChange={(val, opt) =>
                        setForm((prev) => ({
                          ...prev,
                          commune: val,
                          oldDistrict:
                            !prev.oldDistrict.trim() && opt?.subLabel
                              ? opt.subLabel
                              : prev.oldDistrict,
                        }))
                      }
                      options={communeComboboxOptions}
                      placeholder="Bấm để chọn hoặc gõ tìm xã/phường..."
                      emptyText="Không tìm thấy xã/phường trong danh sách"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Huyện, thị xã cũ</label>
                    <SearchableCombobox
                      value={form.oldDistrict}
                      onChange={(val) => setForm((prev) => ({ ...prev, oldDistrict: val }))}
                      options={oldDistrictComboboxOptions}
                      placeholder="Bấm để chọn hoặc gõ tìm huyện, thị xã cũ..."
                      emptyText="Không tìm thấy huyện/thị xã trong danh sách"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Diện tích (m²)
                      {form.areaM2 && Number(form.areaM2) > 0 && (
                        <span className="font-normal ml-1 opacity-70">
                          (≈ {(Number(form.areaM2) / 10000).toFixed(2)} ha)
                        </span>
                      )}
                    </label>
                    <input
                      type="number"
                      step="any"
                      min={0}
                      value={form.areaM2}
                      onChange={(e) => setForm({ ...form, areaM2: e.target.value })}
                      placeholder="VD: 140000"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Trữ lượng khai thác (m³ / tấn)</label>
                    <input
                      type="text"
                      value={form.reserveTotal}
                      onChange={(e) => setForm({ ...form, reserveTotal: e.target.value })}
                      placeholder="VD: 2.988.135 m³"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Công suất (m³/năm)</label>
                    <input
                      type="text"
                      value={form.capacityYear}
                      onChange={(e) => setForm({ ...form, capacityYear: e.target.value })}
                      placeholder="VD: 700.000 m³/năm"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Công suất dự kiến năm 2027</label>
                    <input
                      type="text"
                      value={form.capacity2027}
                      onChange={(e) => setForm({ ...form, capacity2027: e.target.value })}
                      placeholder="VD: 500.000 m³"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Trữ lượng còn lại</label>
                    <input
                      type="text"
                      value={form.reserveRemaining}
                      onChange={(e) => setForm({ ...form, reserveRemaining: e.target.value })}
                      placeholder="VD: 1.500.000 m³"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Tọa độ VN-2000</label>
                    <input
                      type="text"
                      value={form.coordsVn2000}
                      onChange={(e) => setForm({ ...form, coordsVn2000: e.target.value })}
                      placeholder="Tọa độ khép góc VN-2000 (nếu có)"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Pháp lý & Tình trạng hoạt động */}
              <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                  3. Giấy phép, Thời hạn &amp; Tình trạng hoạt động
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Giấy phép / Giấy xác nhận &amp; Ngày</label>
                    <input
                      type="text"
                      value={form.licenseNo}
                      onChange={(e) => setForm({ ...form, licenseNo: e.target.value })}
                      placeholder="VD: 104/GP-UBND, ngày 20/6/2024, điều chỉnh số 409/QĐ-UBND..."
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Cơ quan cấp</label>
                    <input
                      type="text"
                      value={form.issuer}
                      onChange={(e) => setForm({ ...form, issuer: e.target.value })}
                      placeholder="UBND tỉnh Thanh Hóa / Bộ TN&MT"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Thời hạn GP (năm / tháng)</label>
                    <input
                      type="text"
                      value={form.licenseDuration}
                      onChange={(e) => setForm({ ...form, licenseDuration: e.target.value })}
                      placeholder="VD: 08 năm 9 tháng"
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Thời hạn khai thác đến</label>
                    <input
                      type="date"
                      value={form.expiryDate}
                      onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Hình thức / Cơ chế cấp phép</label>
                    <select
                      value={form.grantMethod}
                      onChange={(e) => setForm({ ...form, grantMethod: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <option value="">— Chưa phân loại —</option>
                      {MINE_GRANT_METHODS.map((gm) => (
                        <option key={gm} value={gm}>
                          {gm}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Tình trạng hoạt động *</label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {MINE_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Chi tiết tình trạng hoạt động</label>
                    <input
                      type="text"
                      value={form.statusDetail}
                      onChange={(e) => setForm({ ...form, statusDetail: e.target.value })}
                      placeholder="VD: Chưa hoạt động (chưa thuê đất), Dừng hoạt động đo đạc hiện trạng..."
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Chuyên viên phụ trách</label>
                    <select
                      value={form.ownerId}
                      onChange={(e) => setForm({ ...form, ownerId: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <option value="">— Chưa phân công —</option>
                      {staff.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({u.officialTitle})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Ghi chú bổ sung</label>
                    <input
                      type="text"
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      placeholder="Ghi chú khác..."
                      className="w-full px-3 py-2 rounded-xl border text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>
                </div>
              </div>

              {mineModalError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl text-sm bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/40 flex items-start justify-between gap-2"
                >
                  <span className="font-medium break-words">{mineModalError}</span>
                  <button type="button" onClick={() => setMineModalError(null)} className="cursor-pointer shrink-0">
                    <IconX size={15} />
                  </button>
                </div>
              )}

              <div
                className="pt-4 border-t flex items-center justify-end gap-2"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMineModalError(null);
                    setEditingMine(null);
                  }}
                  className="px-4 py-2 rounded-xl border text-sm font-medium cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl text-sm font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  {busy ? 'Đang lưu...' : 'Lưu hồ sơ mỏ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 3: CHI TIẾT HỒ SƠ MỎ & LỊCH SỬ THAY ĐỔI
         ======================================================== */}
      {historyMine && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-4">
          <div
            className="w-full max-w-3xl max-h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between gap-2"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <h2 className="text-lg font-bold break-words">
                  {historyMine.companyName || historyMine.name}
                </h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {historyMine.mineGroup} · {historyMine.mineralType} · {historyMine.commune}
                  {historyMine.oldDistrict ? ` (${historyMine.oldDistrict})` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDetailError(null);
                  setDetailNotice(null);
                  setHistoryMine(null);
                }}
                className="p-1.5 rounded-xl border cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <IconX size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {detailError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl text-sm bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/40 flex items-start justify-between gap-2"
                >
                  <span className="font-medium break-words">{detailError}</span>
                  <button type="button" onClick={() => setDetailError(null)} className="cursor-pointer shrink-0">
                    <IconX size={15} />
                  </button>
                </div>
              )}
              {detailNotice && (
                <div className="p-3 rounded-xl text-sm bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 flex items-start justify-between gap-2">
                  <span className="break-words">{detailNotice}</span>
                  <button type="button" onClick={() => setDetailNotice(null)} className="cursor-pointer shrink-0">
                    <IconX size={15} />
                  </button>
                </div>
              )}
              <div
                className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl border text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Giấy phép / Giấy xác nhận</span>
                  <span className="font-medium break-words">{historyMine.licenseNo || '—'}</span>
                </div>
                <div>
                  <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Hình thức / Cơ chế</span>
                  <span className="font-medium">{historyMine.grantMethod || '—'}</span>
                </div>
                <div>
                  <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Địa chỉ mỏ / Dự án</span>
                  <span className="break-words">{historyMine.name}</span>
                </div>
                <div>
                  <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Diện tích</span>
                  <span>
                    {historyMine.areaM2 !== null
                      ? `${fmtNum(historyMine.areaM2)} m² (≈ ${fmtNum(historyMine.areaHa)} ha)`
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Trữ lượng khai thác</span>
                  <span>{historyMine.reserveTotal || '—'}</span>
                </div>
                <div>
                  <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Công suất (/năm · DK 2027)</span>
                  <span>
                    {historyMine.capacityYear || '—'}
                    {historyMine.capacity2027 ? ` · 2027: ${historyMine.capacity2027}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Thời hạn GP / Khai thác đến</span>
                  <span>
                    {historyMine.licenseDuration ? `${historyMine.licenseDuration} · ` : ''}
                    {historyMine.expiryDate
                      ? toVietnamDateKey(historyMine.expiryDate)
                      : historyMine.expiryDateText || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Tình trạng hoạt động</span>
                  <span>
                    {STATUS_BADGE_MAP[historyMine.status]?.label ?? historyMine.status}
                    {historyMine.statusDetail ? ` — ${historyMine.statusDetail}` : ''}
                  </span>
                </div>
                {historyMine.notes && (
                  <div className="sm:col-span-2">
                    <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>Ghi chú</span>
                    <span>{historyMine.notes}</span>
                  </div>
                )}
              </div>

              {(historyMine.isExpiringSoon || historyMine.isExpired) && data?.permissions.canEdit && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCreateReviewTask(historyMine, true)}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 cursor-pointer"
                  >
                    + Tạo nhanh nhiệm vụ rà soát gia hạn / đóng cửa mỏ
                  </button>
                </div>
              )}

              <div>
                <h3 className="text-sm font-bold mb-2">
                  Lịch sử cập nhật ({loadingHistory ? '...' : historyMine.history.length})
                </h3>
                {loadingHistory ? (
                  <div className="text-xs py-3" style={{ color: 'var(--text-muted)' }}>
                    Đang tải lịch sử thay đổi...
                  </div>
                ) : (
                  <div className="space-y-2">
                    {historyMine.history.map((h, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-xl border text-xs space-y-0.5"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span>{h.actorName}</span>
                          <span style={{ color: 'var(--text-muted)' }}>
                            {new Date(h.at).toLocaleString('vi-VN')}
                          </span>
                        </div>
                        <div className="break-words">{h.summary}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
