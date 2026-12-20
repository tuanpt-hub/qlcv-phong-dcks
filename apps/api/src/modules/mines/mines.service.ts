import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import {
  calendarDaysDiff,
  canDo,
  CreateMineralTypeSchema,
  DEFAULT_MINE_GROUPS,
  MINE_STATUS_OPTIONS,
  toVietnamDateKey,
  UpdateMineralTypeSchema,
  UpsertMineSchema,
} from '@qlcv/shared';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { assertActionAllowed } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  hasXlsxMagicBytes,
  sanitizeExcelCell,
} from '../../common/utils/excel.util';
import {
  formatVnNumber,
  parseMinesExcelWorkbook,
  parseNumericValue,
  slugifyMineralCode,
} from './mine-excel.util';

const TRACKED_FIELDS = [
  'recordType',
  'mineGroup',
  'name',
  'mineralType',
  'commune',
  'oldDistrict',
  'areaM2',
  'areaHa',
  'coordsVn2000',
  'companyName',
  'licenseNo',
  'issuer',
  'issueDate',
  'licenseDuration',
  'expiryDate',
  'expiryDateText',
  'reserveTotal',
  'reserveTotalNum',
  'reserveRemaining',
  'capacityYear',
  'capacityYearNum',
  'capacity2027',
  'capacity2027Num',
  'grantMethod',
  'status',
  'statusDetail',
  'notes',
  'ownerId',
] as const;

const MINE_LIST_SELECT = {
  id: true,
  recordType: true,
  mineGroup: true,
  name: true,
  mineralType: true,
  commune: true,
  oldDistrict: true,
  areaM2: true,
  areaHa: true,
  coordsVn2000: true,
  companyName: true,
  licenseNo: true,
  issuer: true,
  issueDate: true,
  licenseDuration: true,
  expiryDate: true,
  expiryDateText: true,
  reserveTotal: true,
  reserveTotalNum: true,
  reserveRemaining: true,
  capacityYear: true,
  capacityYearNum: true,
  capacity2027: true,
  capacity2027Num: true,
  grantMethod: true,
  status: true,
  statusDetail: true,
  notes: true,
  ownerId: true,
  updatedById: true,
  updatedAt: true,
  isDeleted: true,
  owner: { select: { id: true, fullName: true, officialTitle: true } },
  updatedBy: { select: { id: true, fullName: true, officialTitle: true } },
} as const;

export interface MineHistoryEntry {
  at: string;
  actorId: string;
  actorName: string;
  action: 'CREATE' | 'UPDATE' | 'UNDO';
  summary: string;
  undone?: boolean;
  changes?: Array<{ field: string; oldVal: unknown; newVal: unknown }>;
  previousSnapshot?: Record<string, unknown>;
}

export interface MineFilterParams {
  search?: string;
  mineGroup?: string;
  mineralType?: string;
  recordType?: string;
  oldDistrict?: string;
  commune?: string;
  status?: string;
  grantMethod?: string;
  expiryFilter?: string;
  expiringOnly?: boolean;
  ownerId?: string;
}

export interface MinePaginationOptions {
  page?: number;
  pageSize?: number;
  includeFacets?: boolean;
}

const STATUS_LABEL_MAP = new Map<string, string>(
  MINE_STATUS_OPTIONS.map((o) => [o.value, o.label]),
);

const DEFAULT_GROUP_COLORS: Record<string, string> = {
  'Đất san lấp': 'amber',
  'Cát': 'sky',
  'Đá xây dựng': 'slate',
  'Khoáng sản khác': 'purple',
  'Thu hồi đất san lấp': 'emerald',
  'Thu hồi đá': 'indigo',
};

@Injectable()
export class MinesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private serializeField(val: unknown): unknown {
    if (val instanceof Date) return toVietnamDateKey(val);
    return val ?? null;
  }

  private enrichMine<
    T extends {
      expiryDate: Date | null;
      history?: Prisma.JsonValue;
    },
  >(mine: T) {
    const now = new Date();
    const daysUntilExpiry = mine.expiryDate
      ? calendarDaysDiff(mine.expiryDate, now)
      : null;
    const isExpired = daysUntilExpiry !== null && daysUntilExpiry < 0;
    const isExpiringSoon =
      daysUntilExpiry !== null && daysUntilExpiry >= 0 && daysUntilExpiry <= 180;
    const history = (
      Array.isArray(mine.history) ? mine.history : []
    ) as unknown as MineHistoryEntry[];

    return {
      ...mine,
      daysUntilExpiry,
      isExpired,
      isExpiringSoon,
      history,
    };
  }

  private buildFacetCounts(values: Array<string | null | undefined>) {
    const map = new Map<string, number>();
    for (const v of values) {
      const key = (v ?? '').trim();
      if (!key) continue;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'))
      .map(([value, count]) => ({ value, count }));
  }

  private applyFilters<
    T extends {
      name: string;
      mineGroup: string;
      mineralType: string;
      recordType: string;
      commune: string;
      oldDistrict: string | null;
      companyName: string | null;
      licenseNo: string | null;
      status: string;
      statusDetail: string | null;
      grantMethod: string | null;
      notes: string | null;
      ownerId: string | null;
      isExpired: boolean;
      isExpiringSoon: boolean;
    },
  >(items: T[], filters: MineFilterParams): T[] {
    let result = items;

    if (filters.mineGroup && filters.mineGroup !== 'ALL') {
      result = result.filter((m) => m.mineGroup === filters.mineGroup);
    }
    if (filters.mineralType && filters.mineralType !== 'ALL') {
      result = result.filter(
        (m) => m.mineralType.toLowerCase() === filters.mineralType!.trim().toLowerCase(),
      );
    }
    if (filters.recordType && filters.recordType !== 'ALL') {
      result = result.filter((m) => m.recordType === filters.recordType);
    }
    if (filters.oldDistrict && filters.oldDistrict !== 'ALL') {
      result = result.filter((m) => (m.oldDistrict ?? '') === filters.oldDistrict);
    }
    if (filters.commune && filters.commune !== 'ALL') {
      result = result.filter((m) => m.commune === filters.commune);
    }
    if (filters.status && filters.status !== 'ALL') {
      result = result.filter((m) => m.status === filters.status);
    }
    if (filters.grantMethod && filters.grantMethod !== 'ALL') {
      result = result.filter((m) => (m.grantMethod ?? '') === filters.grantMethod);
    }
    if (filters.ownerId && filters.ownerId !== 'ALL') {
      result = result.filter((m) => m.ownerId === filters.ownerId);
    }

    const exp = filters.expiringOnly ? 'EXPIRING_OR_EXPIRED' : filters.expiryFilter;
    if (exp === 'EXPIRING_OR_EXPIRED') {
      result = result.filter((m) => m.isExpiringSoon || m.isExpired);
    } else if (exp === 'EXPIRING_SOON') {
      result = result.filter((m) => m.isExpiringSoon);
    } else if (exp === 'EXPIRED') {
      result = result.filter((m) => m.isExpired);
    } else if (exp === 'VALID') {
      result = result.filter((m) => !m.isExpired && !m.isExpiringSoon);
    }

    if (filters.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      result = result.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.commune.toLowerCase().includes(q) ||
          (m.oldDistrict ?? '').toLowerCase().includes(q) ||
          m.mineralType.toLowerCase().includes(q) ||
          m.mineGroup.toLowerCase().includes(q) ||
          (m.companyName ?? '').toLowerCase().includes(q) ||
          (m.licenseNo ?? '').toLowerCase().includes(q) ||
          (m.statusDetail ?? '').toLowerCase().includes(q) ||
          (m.grantMethod ?? '').toLowerCase().includes(q) ||
          (m.notes ?? '').toLowerCase().includes(q),
      );
    }

    return result;
  }

  private normalizeMineNumbers(input: {
    areaM2?: number | null;
    areaHa?: number | null;
    reserveTotal?: string | null;
    reserveTotalNum?: number | null;
    capacityYear?: string | null;
    capacityYearNum?: number | null;
    capacity2027?: string | null;
    capacity2027Num?: number | null;
  }) {
    let areaM2 = input.areaM2 ?? null;
    let areaHa = input.areaHa ?? null;
    if (areaM2 !== null && areaHa === null) {
      areaHa = Math.round((areaM2 / 10000) * 10000) / 10000;
    } else if (areaHa !== null && areaM2 === null) {
      areaM2 = Math.round(areaHa * 10000 * 100) / 100;
    }

    const reserveTotalNum =
      input.reserveTotalNum !== undefined
        ? input.reserveTotalNum
        : parseNumericValue(input.reserveTotal);
    const capacityYearNum =
      input.capacityYearNum !== undefined
        ? input.capacityYearNum
        : parseNumericValue(input.capacityYear);
    const capacity2027Num =
      input.capacity2027Num !== undefined
        ? input.capacity2027Num
        : parseNumericValue(input.capacity2027);

    return { areaM2, areaHa, reserveTotalNum, capacityYearNum, capacity2027Num };
  }

  private async ensureMineralTypeRegistered(
    name: string,
    groupName: string,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const cleanName = name.trim();
    if (!cleanName) return;
    const existing = await db.mineralType.findFirst({
      where: { name: { equals: cleanName, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) return;

    const baseCode = slugifyMineralCode(cleanName) || 'MINERAL';
    let code = baseCode;
    let suffix = 1;
    while (await db.mineralType.findUnique({ where: { code }, select: { id: true } })) {
      code = `${baseCode}_${suffix++}`;
    }

    await db.mineralType.create({
      data: {
        code,
        name: cleanName,
        groupName: groupName.trim() || 'Khoáng sản khác',
        unit: cleanName.toLowerCase().includes('quặng') ? 'tấn' : 'm3',
        color: DEFAULT_GROUP_COLORS[groupName] ?? 'slate',
        sortOrder: 50,
      },
    });
  }

  // ========================================================
  // MINERAL TYPE CATALOG MANAGEMENT (Thêm / Sửa / Bớt loại KS)
  // ========================================================
  async listMineralTypes() {
    const [types, groupedCounts] = await Promise.all([
      this.prisma.mineralType.findMany({
        orderBy: [{ isActive: 'desc' }, { sortOrder: 'asc' }, { groupName: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.mine.groupBy({
        by: ['mineralType'],
        where: { isDeleted: false },
        _count: { _all: true },
      }),
    ]);

    const countMap = new Map(groupedCounts.map((g) => [g.mineralType, g._count._all]));
    const items = types.map((t) => ({
      ...t,
      mineCount: countMap.get(t.name) ?? 0,
    }));

    const groupsSet = new Set<string>(DEFAULT_MINE_GROUPS);
    for (const t of types) {
      if (t.groupName) groupsSet.add(t.groupName);
    }

    return {
      items,
      groups: [...groupsSet],
    };
  }

  async createMineralType(
    actor: AuthenticatedUser,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'edit_mine',
      auditService: this.auditService,
      resourceType: 'mineral_type',
      ipAddress,
    });

    const parsed = CreateMineralTypeSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Thông tin loại khoáng sản không hợp lệ.',
      );
    }
    const input = parsed.data;

    const dup = await this.prisma.mineralType.findFirst({
      where: { name: { equals: input.name, mode: 'insensitive' } },
    });
    if (dup) {
      throw new ConflictException(`Loại khoáng sản "${input.name}" đã tồn tại trong danh mục.`);
    }

    const baseCode = slugifyMineralCode(input.name) || 'MINERAL';
    let code = baseCode;
    let i = 1;
    while (await this.prisma.mineralType.findUnique({ where: { code } })) {
      code = `${baseCode}_${i++}`;
    }

    const created = await this.prisma.mineralType.create({
      data: {
        code,
        name: input.name,
        groupName: input.groupName,
        unit: input.unit,
        color: input.color ?? DEFAULT_GROUP_COLORS[input.groupName] ?? 'slate',
        sortOrder: input.sortOrder,
        description: input.description ?? null,
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'edit_mine',
      resourceType: 'mineral_type',
      resourceId: created.id,
      outcome: 'ALLOWED',
      reason: `Thêm loại khoáng sản mới: "${created.name}" (Nhóm: ${created.groupName})`,
      ipAddress,
    });

    return { ...created, mineCount: 0 };
  }

  async updateMineralType(
    actor: AuthenticatedUser,
    id: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'edit_mine',
      auditService: this.auditService,
      resourceType: 'mineral_type',
      resourceId: id,
      ipAddress,
    });

    const existing = await this.prisma.mineralType.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy loại khoáng sản.');

    const parsed = UpdateMineralTypeSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Thông tin cập nhật loại khoáng sản không hợp lệ.',
      );
    }
    const input = parsed.data;

    if (input.name && input.name.toLowerCase() !== existing.name.toLowerCase()) {
      const dup = await this.prisma.mineralType.findFirst({
        where: { name: { equals: input.name, mode: 'insensitive' }, NOT: { id } },
      });
      if (dup) {
        throw new ConflictException(`Loại khoáng sản "${input.name}" đã tồn tại.`);
      }
    }

    const updated = await this.prisma.mineralType.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.groupName !== undefined ? { groupName: input.groupName } : {}),
        ...(input.unit !== undefined ? { unit: input.unit } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
      },
    });

    // Optional sync of existing mines if mineralType name or groupName changed
    let syncedCount = 0;
    if (
      input.syncMines !== false &&
      ((input.name && input.name !== existing.name) ||
        (input.groupName && input.groupName !== existing.groupName))
    ) {
      const res = await this.prisma.mine.updateMany({
        where: { mineralType: existing.name, isDeleted: false },
        data: {
          ...(input.name ? { mineralType: input.name } : {}),
          ...(input.groupName ? { mineGroup: input.groupName } : {}),
        },
      });
      syncedCount = res.count;
    }

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'edit_mine',
      resourceType: 'mineral_type',
      resourceId: id,
      outcome: 'ALLOWED',
      reason: `Cập nhật loại khoáng sản "${existing.name}" → "${updated.name}" (đồng bộ ${syncedCount} mỏ)`,
      ipAddress,
    });

    const mineCount = await this.prisma.mine.count({
      where: { mineralType: updated.name, isDeleted: false },
    });

    return { ...updated, mineCount, syncedCount };
  }

  async deleteMineralType(
    actor: AuthenticatedUser,
    id: string,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'delete_mine',
      auditService: this.auditService,
      resourceType: 'mineral_type',
      resourceId: id,
      ipAddress,
    });

    const existing = await this.prisma.mineralType.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy loại khoáng sản.');

    const usedCount = await this.prisma.mine.count({
      where: { mineralType: existing.name, isDeleted: false },
    });

    if (usedCount > 0) {
      // Soft deactivate when mines are still referencing it
      await this.prisma.mineralType.update({
        where: { id },
        data: { isActive: false },
      });
      await this.auditService.log({
        actorId: actor.id,
        actorRole: actor.effectiveRole,
        action: 'delete_mine',
        resourceType: 'mineral_type',
        resourceId: id,
        outcome: 'ALLOWED',
        reason: `Ngưng sử dụng loại khoáng sản "${existing.name}" (đang gắn với ${usedCount} mỏ)`,
        ipAddress,
      });
      return {
        deleted: false,
        deactivated: true,
        usedCount,
        message: `Đã ẩn loại "${existing.name}" khỏi danh sách chọn mới (đang có ${usedCount} hồ sơ mỏ sử dụng).`,
      };
    }

    await this.prisma.mineralType.delete({ where: { id } });
    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'delete_mine',
      resourceType: 'mineral_type',
      resourceId: id,
      outcome: 'ALLOWED',
      reason: `Xóa loại khoáng sản "${existing.name}" khỏi danh mục`,
      ipAddress,
    });

    return {
      deleted: true,
      deactivated: false,
      usedCount: 0,
      message: `Đã xóa loại khoáng sản "${existing.name}" khỏi danh mục.`,
    };
  }

  // ========================================================
  // SINGLE MINE DETAIL (WITH FULL HISTORY ON-DEMAND)
  // ========================================================
  async getOne(id: string) {
    const mine = await this.prisma.mine.findFirst({
      where: { id, isDeleted: false },
      include: {
        owner: { select: { id: true, fullName: true, officialTitle: true } },
        updatedBy: { select: { id: true, fullName: true, officialTitle: true } },
      },
    });
    if (!mine) throw new NotFoundException('Không tìm thấy hồ sơ mỏ khoáng sản.');
    return this.enrichMine(mine);
  }

  // ========================================================
  // MINES LIST WITH MULTI-DIMENSIONAL FILTERS, SERVER PAGINATION & OPTIONAL FACETS
  // ========================================================
  async list(
    actor: AuthenticatedUser,
    filters: MineFilterParams = {},
    options: MinePaginationOptions = {},
  ) {
    const includeFacets = options.includeFacets !== false;

    const [mines, catalog] = await Promise.all([
      this.prisma.mine.findMany({
        where: { isDeleted: false },
        orderBy: [
          { mineGroup: 'asc' },
          { oldDistrict: 'asc' },
          { expiryDate: 'asc' },
          { name: 'asc' },
        ],
        select: MINE_LIST_SELECT,
      }),
      includeFacets ? this.listMineralTypes() : Promise.resolve(null),
    ]);

    const allEnriched = mines.map((m) => this.enrichMine(m));

    let facets:
      | {
          mineGroups: Array<{ value: string; count: number }>;
          mineralTypes: Array<{ value: string; count: number }>;
          oldDistricts: Array<{ value: string; count: number }>;
          communes: Array<{ value: string; count: number }>;
          grantMethods: Array<{ value: string; count: number }>;
          statuses: Array<{ value: string; count: number }>;
          locationPairs: Array<{ commune: string; oldDistrict: string }>;
        }
      | undefined;

    if (includeFacets) {
      const pairMap = new Map<string, { commune: string; oldDistrict: string }>();
      for (const m of allEnriched) {
        const c = m.commune?.trim();
        const d = m.oldDistrict?.trim();
        if (c && d) {
          const key = `${c.toLowerCase()}|${d.toLowerCase()}`;
          if (!pairMap.has(key)) pairMap.set(key, { commune: c, oldDistrict: d });
        }
      }

      facets = {
        mineGroups: this.buildFacetCounts(allEnriched.map((m) => m.mineGroup)),
        mineralTypes: this.buildFacetCounts(allEnriched.map((m) => m.mineralType)),
        oldDistricts: this.buildFacetCounts(allEnriched.map((m) => m.oldDistrict)),
        communes: this.buildFacetCounts(allEnriched.map((m) => m.commune)),
        grantMethods: this.buildFacetCounts(allEnriched.map((m) => m.grantMethod)),
        statuses: this.buildFacetCounts(allEnriched.map((m) => m.status)),
        locationPairs: [...pairMap.values()],
      };
    }

    const filtered = this.applyFilters(allEnriched, filters);

    const totalAreaM2 = filtered.reduce(
      (acc, m) => acc + (m.areaM2 ?? (m.areaHa ? m.areaHa * 10000 : 0)),
      0,
    );
    const totalReserveM3 = filtered.reduce((acc, m) => acc + (m.reserveTotalNum ?? 0), 0);
    const totalCapacityYear = filtered.reduce((acc, m) => acc + (m.capacityYearNum ?? 0), 0);
    const totalCapacity2027 = filtered.reduce((acc, m) => acc + (m.capacity2027Num ?? 0), 0);

    // Optional server-side pagination (reduces payload from ~590 KB to ~20 KB!)
    let items = filtered;
    let pagination:
      | { page: number; pageSize: number; total: number; totalPages: number }
      | undefined;
    if (options.page !== undefined && options.pageSize !== undefined && options.pageSize > 0) {
      const safePageSize = Math.min(Math.max(Math.round(options.pageSize), 1), 200);
      const totalPages = Math.max(1, Math.ceil(filtered.length / safePageSize));
      const safePage = Math.min(Math.max(Math.round(options.page), 1), totalPages);
      const start = (safePage - 1) * safePageSize;
      items = filtered.slice(start, start + safePageSize);
      pagination = {
        page: safePage,
        pageSize: safePageSize,
        total: filtered.length,
        totalPages,
      };
    }

    return {
      items,
      ...(pagination ? { pagination } : {}),
      summary: {
        totalAll: allEnriched.length,
        total: filtered.length,
        activeCount: filtered.filter((m) => m.status === 'DANG_HOAT_DONG').length,
        notStartedCount: filtered.filter((m) => m.status === 'CHUA_HOAT_DONG').length,
        stoppedCount: filtered.filter(
          (m) =>
            m.status === 'DUNG_HOAT_DONG' ||
            m.status === 'HET_TRU_LUONG' ||
            m.status === 'DONG_CUA_MO' ||
            m.status === 'TRA_GIAY_PHEP',
        ).length,
        expiringSoon: filtered.filter((m) => m.isExpiringSoon).length,
        expired: filtered.filter((m) => m.isExpired).length,
        special664Count: filtered.filter((m) => m.grantMethod === '66.4').length,
        recoveryCount: filtered.filter((m) => m.recordType === 'THU_HOI').length,
        totalAreaM2: Math.round(totalAreaM2),
        totalReserveM3: Math.round(totalReserveM3),
        totalCapacityYear: Math.round(totalCapacityYear),
        totalCapacity2027: Math.round(totalCapacity2027),
      },
      ...(facets ? { facets } : {}),
      ...(catalog
        ? { mineralTypeCatalog: catalog.items, mineGroups: catalog.groups }
        : {}),
      permissions: {
        canEdit: canDo(actor, 'edit_mine').allowed,
        canDeleteUndo: canDo(actor, 'delete_mine').allowed,
      },
    };
  }

  async create(actor: AuthenticatedUser, rawInput: unknown, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'edit_mine',
      auditService: this.auditService,
      resourceType: 'mine',
      ipAddress,
    });

    const parsed = UpsertMineSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Thông tin mỏ khoáng sản không hợp lệ.',
      );
    }
    const input = parsed.data;
    const now = new Date();
    const nums = this.normalizeMineNumbers(input);

    await this.ensureMineralTypeRegistered(input.mineralType, input.mineGroup);

    const initialHistory: MineHistoryEntry[] = [
      {
        at: now.toISOString(),
        actorId: actor.id,
        actorName: actor.fullName,
        action: 'CREATE',
        summary: `Thêm mới hồ sơ mỏ "${input.name}" (${input.mineralType})`,
      },
    ];

    const created = await this.prisma.mine.create({
      data: {
        recordType: input.recordType,
        mineGroup: input.mineGroup,
        name: input.name,
        mineralType: input.mineralType,
        commune: input.commune,
        oldDistrict: input.oldDistrict ?? null,
        areaM2: nums.areaM2,
        areaHa: nums.areaHa,
        coordsVn2000: input.coordsVn2000 ?? null,
        companyName: input.companyName ?? null,
        licenseNo: input.licenseNo ?? null,
        issuer: input.issuer ?? 'UBND tỉnh Thanh Hóa',
        issueDate: input.issueDate ? new Date(input.issueDate) : null,
        licenseDuration: input.licenseDuration ?? null,
        expiryDate: input.expiryDate ? new Date(input.expiryDate) : null,
        expiryDateText: input.expiryDateText ?? null,
        reserveTotal: input.reserveTotal ?? null,
        reserveTotalNum: nums.reserveTotalNum,
        reserveRemaining: input.reserveRemaining ?? null,
        capacityYear: input.capacityYear ?? null,
        capacityYearNum: nums.capacityYearNum,
        capacity2027: input.capacity2027 ?? null,
        capacity2027Num: nums.capacity2027Num,
        grantMethod: input.grantMethod ?? null,
        status: input.status,
        statusDetail: input.statusDetail ?? null,
        notes: input.notes ?? null,
        ownerId: input.ownerId ?? actor.id,
        updatedById: actor.id,
        history: initialHistory as unknown as Prisma.InputJsonValue,
      },
      include: {
        owner: { select: { id: true, fullName: true, officialTitle: true } },
        updatedBy: { select: { id: true, fullName: true, officialTitle: true } },
      },
    });

    await this.notifyTpOfMineChange(actor, created.name, 'thêm mới');
    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'edit_mine',
      resourceType: 'mine',
      resourceId: created.id,
      outcome: 'ALLOWED',
      reason: `Thêm mới mỏ khoáng sản: ${created.name}`,
      ipAddress,
    });

    return this.enrichMine(created);
  }

  async update(
    actor: AuthenticatedUser,
    id: string,
    rawInput: unknown,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'edit_mine',
      auditService: this.auditService,
      resourceType: 'mine',
      resourceId: id,
      ipAddress,
    });

    const existing = await this.prisma.mine.findFirst({
      where: { id, isDeleted: false },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy hồ sơ mỏ khoáng sản.');

    const parsed = UpsertMineSchema.partial().safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Thông tin cập nhật mỏ không hợp lệ.',
      );
    }

    const input = parsed.data;
    const nextData: Record<string, unknown> = {
      ...(input.recordType !== undefined ? { recordType: input.recordType } : {}),
      ...(input.mineGroup !== undefined ? { mineGroup: input.mineGroup } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.mineralType !== undefined ? { mineralType: input.mineralType } : {}),
      ...(input.commune !== undefined ? { commune: input.commune } : {}),
      ...(input.oldDistrict !== undefined ? { oldDistrict: input.oldDistrict } : {}),
      ...(input.coordsVn2000 !== undefined ? { coordsVn2000: input.coordsVn2000 } : {}),
      ...(input.companyName !== undefined ? { companyName: input.companyName } : {}),
      ...(input.licenseNo !== undefined ? { licenseNo: input.licenseNo } : {}),
      ...(input.issuer !== undefined ? { issuer: input.issuer } : {}),
      ...(input.issueDate !== undefined
        ? { issueDate: input.issueDate ? new Date(input.issueDate) : null }
        : {}),
      ...(input.licenseDuration !== undefined ? { licenseDuration: input.licenseDuration } : {}),
      ...(input.expiryDate !== undefined
        ? { expiryDate: input.expiryDate ? new Date(input.expiryDate) : null }
        : {}),
      ...(input.expiryDateText !== undefined ? { expiryDateText: input.expiryDateText } : {}),
      ...(input.reserveTotal !== undefined
        ? {
            reserveTotal: input.reserveTotal,
            reserveTotalNum:
              input.reserveTotalNum !== undefined
                ? input.reserveTotalNum
                : parseNumericValue(input.reserveTotal),
          }
        : {}),
      ...(input.reserveRemaining !== undefined
        ? { reserveRemaining: input.reserveRemaining }
        : {}),
      ...(input.capacityYear !== undefined
        ? {
            capacityYear: input.capacityYear,
            capacityYearNum:
              input.capacityYearNum !== undefined
                ? input.capacityYearNum
                : parseNumericValue(input.capacityYear),
          }
        : {}),
      ...(input.capacity2027 !== undefined
        ? {
            capacity2027: input.capacity2027,
            capacity2027Num:
              input.capacity2027Num !== undefined
                ? input.capacity2027Num
                : parseNumericValue(input.capacity2027),
          }
        : {}),
      ...(input.grantMethod !== undefined ? { grantMethod: input.grantMethod } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.statusDetail !== undefined ? { statusDetail: input.statusDetail } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.ownerId !== undefined ? { ownerId: input.ownerId } : {}),
    };

    if (input.areaM2 !== undefined || input.areaHa !== undefined) {
      const nums = this.normalizeMineNumbers({
        areaM2: input.areaM2 ?? null,
        areaHa: input.areaHa ?? null,
      });
      nextData.areaM2 = nums.areaM2;
      nextData.areaHa = nums.areaHa;
    }

    if (input.mineralType) {
      await this.ensureMineralTypeRegistered(
        input.mineralType,
        input.mineGroup ?? existing.mineGroup,
      );
    }

    const changes: Array<{ field: string; oldVal: unknown; newVal: unknown }> = [];
    const previousSnapshot: Record<string, unknown> = {};
    for (const f of TRACKED_FIELDS) {
      previousSnapshot[f] = this.serializeField((existing as any)[f]);
      if (f in nextData) {
        const oldVal = this.serializeField((existing as any)[f]);
        const newVal = this.serializeField(nextData[f]);
        if (oldVal !== newVal) {
          changes.push({ field: f, oldVal, newVal });
        }
      }
    }

    const prevHistory = (
      Array.isArray(existing.history) ? existing.history : []
    ) as unknown as MineHistoryEntry[];

    const newEntry: MineHistoryEntry = {
      at: new Date().toISOString(),
      actorId: actor.id,
      actorName: actor.fullName,
      action: 'UPDATE',
      summary:
        changes.length > 0
          ? `Cập nhật ${changes.length} trường (${changes.map((c) => `${c.field}: ${c.oldVal ?? '—'} → ${c.newVal ?? '—'}`).join('; ')})`
          : 'Lưu kiểm tra không thay đổi trường dữ liệu',
      changes,
      previousSnapshot,
    };

    const updated = await this.prisma.mine.update({
      where: { id },
      data: {
        ...nextData,
        updatedById: actor.id,
        history: [newEntry, ...prevHistory].slice(0, 50) as unknown as Prisma.InputJsonValue,
      },
      include: {
        owner: { select: { id: true, fullName: true, officialTitle: true } },
        updatedBy: { select: { id: true, fullName: true, officialTitle: true } },
      },
    });

    await this.notifyTpOfMineChange(actor, updated.name, 'cập nhật');
    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'edit_mine',
      resourceType: 'mine',
      resourceId: updated.id,
      outcome: 'ALLOWED',
      reason: `Cập nhật hồ sơ mỏ "${updated.name}" (${changes.length} trường thay đổi)`,
      ipAddress,
    });
    return this.enrichMine(updated);
  }

  /**
   * Bulk import mines from an official multi-sheet Excel workbook (.xlsx).
   */
  async importExcelWorkbook(
    actor: AuthenticatedUser,
    file: Express.Multer.File | undefined,
    replaceExisting = false,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'edit_mine',
      auditService: this.auditService,
      resourceType: 'mine_import',
      ipAddress,
    });

    if (!file?.buffer) {
      throw new BadRequestException('Vui lòng chọn tệp Excel (.xlsx) theo mẫu CSDL mỏ.');
    }
    if (!hasXlsxMagicBytes(file.buffer)) {
      throw new BadRequestException('Tệp tải lên không đúng định dạng Excel (.xlsx) hợp lệ.');
    }

    if (replaceExisting) {
      await assertActionAllowed({
        actor,
        action: 'delete_mine',
        auditService: this.auditService,
        resourceType: 'mine_import',
        ipAddress,
      });
    }

    const parsedRows = await parseMinesExcelWorkbook(file.buffer);
    if (parsedRows.length === 0) {
      throw new BadRequestException(
        'Không đọc được dòng dữ liệu mỏ hợp lệ nào từ tệp Excel. Vui lòng kiểm tra đúng định dạng mẫu.',
      );
    }

    const nowIso = new Date().toISOString();
    const { insertedCount, skippedDuplicates, registeredTypesCount } =
      await this.prisma.$transaction(
        async (tx) => {
          if (replaceExisting) {
            await tx.mine.updateMany({
              where: { isDeleted: false },
              data: { isDeleted: true, updatedById: actor.id },
            });
          }

          // Deduplicate against existing active mines by mineGroup + licenseNo + companyName + commune
          const existing = await tx.mine.findMany({
            where: { isDeleted: false },
            select: { licenseNo: true, companyName: true, commune: true, mineGroup: true },
          });
          const existingKeys = new Set(
            existing.map((e) =>
              `${(e.mineGroup ?? '').toLowerCase()}|${(e.licenseNo ?? '').toLowerCase()}|${(e.companyName ?? '').toLowerCase()}|${e.commune.toLowerCase()}`,
            ),
          );

          const uniqueTypes = new Map<string, string>();
          const toInsert: Prisma.MineCreateManyInput[] = [];
          let skipped = 0;

          for (const r of parsedRows) {
            uniqueTypes.set(r.mineralType, r.mineGroup);
            const key = `${r.mineGroup.toLowerCase()}|${(r.licenseNo ?? '').toLowerCase()}|${(r.companyName ?? '').toLowerCase()}|${r.commune.toLowerCase()}`;
            if (existingKeys.has(key)) {
              skipped++;
              continue;
            }
            existingKeys.add(key);

            toInsert.push({
              recordType: r.recordType,
              mineGroup: r.mineGroup,
              name: r.name,
              mineralType: r.mineralType,
              companyName: r.companyName,
              commune: r.commune,
              oldDistrict: r.oldDistrict,
              areaM2: r.areaM2,
              areaHa: r.areaHa,
              licenseNo: r.licenseNo,
              issuer: r.issuer,
              issueDate: r.issueDate,
              licenseDuration: r.licenseDuration,
              expiryDate: r.expiryDate,
              expiryDateText: r.expiryDateText,
              reserveTotal: r.reserveTotal,
              reserveTotalNum: r.reserveTotalNum,
              capacityYear: r.capacityYear,
              capacityYearNum: r.capacityYearNum,
              capacity2027: r.capacity2027,
              capacity2027Num: r.capacity2027Num,
              grantMethod: r.grantMethod,
              status: r.status,
              statusDetail: r.statusDetail,
              notes: r.notes,
              ownerId: actor.id,
              updatedById: actor.id,
              history: [
                {
                  at: nowIso,
                  actorId: actor.id,
                  actorName: actor.fullName,
                  action: 'CREATE',
                  summary: `Nhập từ tệp Excel mẫu (${file.originalname})`,
                },
              ] as unknown as Prisma.InputJsonValue,
            });
          }

          for (const [mName, mGroup] of uniqueTypes.entries()) {
            await this.ensureMineralTypeRegistered(mName, mGroup, tx);
          }

          if (toInsert.length > 0) {
            await tx.mine.createMany({ data: toInsert });
          }

          return {
            insertedCount: toInsert.length,
            skippedDuplicates: skipped,
            registeredTypesCount: uniqueTypes.size,
          };
        },
        { timeout: 25_000 },
      );

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'edit_mine',
      resourceType: 'mine_import',
      outcome: 'ALLOWED',
      reason: `Nhập Excel CSDL mỏ (${file.originalname}): thêm mới ${insertedCount}, bỏ qua trùng ${skippedDuplicates}`,
      ipAddress,
    });

    return {
      parsedCount: parsedRows.length,
      insertedCount,
      skippedDuplicates,
      registeredTypesCount,
    };
  }

  /**
   * Undo last non-undone edit on a mine — STRICTLY TP ONLY (PRD Section 3.2).
   */
  async undoLastChange(actor: AuthenticatedUser, id: string, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'undo_mine',
      auditService: this.auditService,
      resourceType: 'mine',
      resourceId: id,
      ipAddress,
    });

    const existing = await this.prisma.mine.findFirst({
      where: { id, isDeleted: false },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy hồ sơ mỏ.');

    const history = (
      Array.isArray(existing.history) ? existing.history : []
    ) as unknown as MineHistoryEntry[];
    const lastUpdateIdx = history.findIndex(
      (h) => h.action === 'UPDATE' && Boolean(h.previousSnapshot) && !h.undone,
    );
    if (lastUpdateIdx < 0) {
      throw new BadRequestException('Không có bản ghi cập nhật trước đó để hoàn tác.');
    }

    const lastUpdate = history[lastUpdateIdx];
    const snap = lastUpdate.previousSnapshot!;
    const markedHistory = history.map((entry, idx) =>
      idx === lastUpdateIdx ? { ...entry, undone: true } : entry,
    );
    const undoEntry: MineHistoryEntry = {
      at: new Date().toISOString(),
      actorId: actor.id,
      actorName: actor.fullName,
      action: 'UNDO',
      summary: `Trưởng phòng hoàn tác lần sửa ngày ${lastUpdate.at.slice(0, 10)} của ${lastUpdate.actorName}`,
    };

    const restored = await this.prisma.mine.update({
      where: { id },
      data: {
        recordType: String(snap.recordType ?? existing.recordType),
        mineGroup: String(snap.mineGroup ?? existing.mineGroup),
        name: String(snap.name ?? existing.name),
        mineralType: String(snap.mineralType ?? existing.mineralType),
        commune: String(snap.commune ?? existing.commune),
        oldDistrict: (snap.oldDistrict as string | null) ?? null,
        areaM2: typeof snap.areaM2 === 'number' ? snap.areaM2 : null,
        areaHa: typeof snap.areaHa === 'number' ? snap.areaHa : null,
        coordsVn2000: (snap.coordsVn2000 as string | null) ?? null,
        companyName: (snap.companyName as string | null) ?? null,
        licenseNo: (snap.licenseNo as string | null) ?? null,
        issuer: (snap.issuer as string | null) ?? null,
        issueDate: snap.issueDate ? new Date(`${snap.issueDate}T00:00:00Z`) : null,
        licenseDuration: (snap.licenseDuration as string | null) ?? null,
        expiryDate: snap.expiryDate ? new Date(`${snap.expiryDate}T00:00:00Z`) : null,
        expiryDateText: (snap.expiryDateText as string | null) ?? null,
        reserveTotal: (snap.reserveTotal as string | null) ?? null,
        reserveTotalNum: typeof snap.reserveTotalNum === 'number' ? snap.reserveTotalNum : null,
        reserveRemaining: (snap.reserveRemaining as string | null) ?? null,
        capacityYear: (snap.capacityYear as string | null) ?? null,
        capacityYearNum: typeof snap.capacityYearNum === 'number' ? snap.capacityYearNum : null,
        capacity2027: (snap.capacity2027 as string | null) ?? null,
        capacity2027Num: typeof snap.capacity2027Num === 'number' ? snap.capacity2027Num : null,
        grantMethod: (snap.grantMethod as string | null) ?? null,
        status: String(snap.status ?? existing.status),
        statusDetail: (snap.statusDetail as string | null) ?? null,
        notes: (snap.notes as string | null) ?? null,
        ownerId: (snap.ownerId as string | null) ?? existing.ownerId,
        updatedById: actor.id,
        history: [undoEntry, ...markedHistory].slice(0, 50) as unknown as Prisma.InputJsonValue,
      },
      include: {
        owner: { select: { id: true, fullName: true, officialTitle: true } },
        updatedBy: { select: { id: true, fullName: true, officialTitle: true } },
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'undo_mine',
      resourceType: 'mine',
      resourceId: id,
      outcome: 'ALLOWED',
      reason: `Hoàn tác dữ liệu mỏ ${restored.name}`,
      ipAddress,
    });

    return this.enrichMine(restored);
  }

  /**
   * Soft delete mine — STRICTLY TP ONLY (PRD Section 3.2 & Section 8.2).
   */
  async softDelete(actor: AuthenticatedUser, id: string, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'delete_mine',
      auditService: this.auditService,
      resourceType: 'mine',
      resourceId: id,
      ipAddress,
    });

    const existing = await this.prisma.mine.findFirst({
      where: { id, isDeleted: false },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy hồ sơ mỏ.');

    await this.prisma.mine.update({
      where: { id },
      data: { isDeleted: true, updatedById: actor.id },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      action: 'delete_mine',
      resourceType: 'mine',
      resourceId: id,
      outcome: 'ALLOWED',
      reason: `Ẩn/xóa mềm hồ sơ mỏ: ${existing.name}`,
      ipAddress,
    });

    return { deleted: true };
  }

  /**
   * Quick-create a linked review task for an expiring mine (<= 6 months).
   * Uses PostgreSQL sequence `tasks.seq_no` inside a transaction to prevent duplicate NV codes.
   */
  async createReviewTask(actor: AuthenticatedUser, mineId: string, ipAddress?: string) {
    const mine = await this.prisma.mine.findFirst({
      where: { id: mineId, isDeleted: false },
      include: { owner: { select: { id: true, fullName: true, isActive: true, systemRole: true } } },
    });
    if (!mine) throw new NotFoundException('Không tìm thấy hồ sơ mỏ.');

    const targetOwnerId =
      mine.owner && mine.owner.isActive && mine.owner.systemRole !== 'LDS' && mine.owner.systemRole !== 'ADMIN'
        ? mine.owner.id
        : actor.id;
    const isSelf = targetOwnerId === actor.id;
    await assertActionAllowed({
      actor,
      action: isSelf ? 'self_create_task' : 'assign_any',
      auditService: this.auditService,
      resourceType: 'task',
      ipAddress,
    });

    const due = new Date();
    due.setUTCDate(due.getUTCDate() + 14);

    const task = await this.prisma.$transaction(async (tx) => {
      const seqResult = await tx.$queryRaw<Array<{ next_seq: bigint }>>`
        SELECT nextval(pg_get_serial_sequence('tasks', 'seq_no')) AS next_seq
      `;
      const seqNo = Number(seqResult[0].next_seq);
      const nextCode = `NV-${String(seqNo).padStart(4, '0')}`;

      const t = await tx.task.create({
        data: {
          seqNo,
          code: nextCode,
          title: `Rà soát hồ sơ gia hạn/đóng cửa mỏ: ${mine.companyName || mine.name}`,
          type: 'TTHC',
          source: isSelf ? 'SELF' : 'TP_ASSIGN',
          orgName: mine.companyName ?? mine.name,
          priority: 'HIGH',
          status: 'IN_PROGRESS',
          progressPct: 0,
          dueDate: due,
          ownerId: targetOwnerId,
          createdById: actor.id,
          mineId: mine.id,
          checklist: [
            { id: '1', text: 'Kiểm tra hiện trạng khai thác và nghĩa vụ tài chính', done: false },
            { id: '2', text: 'Rà soát trữ lượng còn lại & hướng dẫn gia hạn / đóng cửa mỏ', done: false },
          ] as unknown as Prisma.InputJsonValue,
        },
        select: { id: true, code: true, title: true, ownerId: true, mineId: true },
      });

      await tx.taskLog.create({
        data: {
          taskId: t.id,
          actorId: actor.id,
          logType: 'ASSIGN',
          content: `Tạo nhanh nhiệm vụ rà soát từ CSDL Mỏ khoáng sản (${mine.mineGroup} – ${mine.mineralType}, GP: ${mine.licenseNo ?? '—'}, Xã: ${mine.commune}, Huyện cũ: ${mine.oldDistrict ?? '—'}, Hạn KT: ${mine.expiryDate ? toVietnamDateKey(mine.expiryDate) : '—'}).`,
        },
      });
      return t;
    });

    return task;
  }

  async exportExcel(actor: AuthenticatedUser, filters: MineFilterParams = {}): Promise<Buffer> {
    const res = await this.list(actor, filters, { includeFacets: false });
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Phòng Địa chất và Khoáng sản - Sở Công Thương Thanh Hóa';

    const ws = wb.addWorksheet('CSDL Mỏ khoáng sản');
    ws.columns = [
      { header: 'STT', key: 'stt', width: 6 },
      { header: 'Nhóm phụ lục', key: 'mineGroup', width: 18 },
      { header: 'Giấy phép / Giấy xác nhận & Ngày', key: 'licenseNo', width: 34 },
      { header: 'Loại khoáng sản', key: 'mineralType', width: 24 },
      { header: 'Tên đơn vị', key: 'companyName', width: 36 },
      { header: 'Địa chỉ mỏ / Dự án', key: 'name', width: 34 },
      { header: 'Địa bàn (Theo xã mới)', key: 'commune', width: 20 },
      { header: 'Huyện, thị xã cũ', key: 'oldDistrict', width: 20 },
      { header: 'Diện tích (m2)', key: 'areaM2', width: 15 },
      { header: 'Trữ lượng khai thác', key: 'reserveTotal', width: 20 },
      { header: 'Công suất (m3/năm)', key: 'capacityYear', width: 18 },
      { header: 'Công suất dự kiến 2027', key: 'capacity2027', width: 20 },
      { header: 'Thời hạn GP', key: 'licenseDuration', width: 18 },
      { header: 'Thời hạn khai thác đến', key: 'expiryDate', width: 16 },
      { header: 'Tình trạng hoạt động', key: 'status', width: 28 },
      { header: 'Hình thức / Cơ chế', key: 'grantMethod', width: 18 },
      { header: 'Ghi chú', key: 'notes', width: 26 },
    ];

    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E3A8A' },
    };

    res.items.forEach((m, idx) => {
      ws.addRow({
        stt: idx + 1,
        mineGroup: sanitizeExcelCell(m.mineGroup),
        licenseNo: sanitizeExcelCell(m.licenseNo ?? ''),
        mineralType: sanitizeExcelCell(m.mineralType),
        companyName: sanitizeExcelCell(m.companyName ?? ''),
        name: sanitizeExcelCell(m.name),
        commune: sanitizeExcelCell(m.commune),
        oldDistrict: sanitizeExcelCell(m.oldDistrict ?? ''),
        areaM2: m.areaM2 ?? (m.areaHa ? Math.round(m.areaHa * 10000) : ''),
        reserveTotal: sanitizeExcelCell(m.reserveTotal ?? ''),
        capacityYear: sanitizeExcelCell(m.capacityYear ?? ''),
        capacity2027: sanitizeExcelCell(m.capacity2027 ?? ''),
        licenseDuration: sanitizeExcelCell(m.licenseDuration ?? ''),
        expiryDate: sanitizeExcelCell(
          m.expiryDate ? toVietnamDateKey(m.expiryDate) : m.expiryDateText ?? '',
        ),
        status: sanitizeExcelCell(
          m.statusDetail || STATUS_LABEL_MAP.get(m.status) || m.status,
        ),
        grantMethod: sanitizeExcelCell(m.grantMethod ?? ''),
        notes: sanitizeExcelCell(m.notes ?? ''),
      });
    });

    // Summary total row
    const totalRow = ws.addRow({
      stt: '',
      mineGroup: `TỔNG CỘNG: ${res.summary.total} mỏ`,
      licenseNo: '',
      mineralType: '',
      companyName: '',
      name: '',
      commune: '',
      oldDistrict: '',
      areaM2: res.summary.totalAreaM2,
      reserveTotal: formatVnNumber(res.summary.totalReserveM3) ?? '',
      capacityYear: formatVnNumber(res.summary.totalCapacityYear) ?? '',
      capacity2027: formatVnNumber(res.summary.totalCapacity2027) ?? '',
      licenseDuration: '',
      expiryDate: '',
      status: '',
      grantMethod: '',
      notes: '',
    });
    totalRow.font = { bold: true };

    const arrayBuffer = await wb.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }

  private async notifyTpOfMineChange(
    actor: AuthenticatedUser,
    mineName: string,
    verb: string,
  ) {
    if (actor.systemRole === 'TP' || actor.systemRole === 'ADMIN') return;
    const tps = await this.prisma.user.findMany({
      where: { systemRole: 'TP', isActive: true },
      select: { id: true },
    });
    if (tps.length === 0) return;

    await this.prisma.notification.createMany({
      data: tps.map((tp) => ({
        userId: tp.id,
        title: `CSDL Mỏ khoáng sản vừa được ${verb}`,
        body: `${actor.fullName} đã ${verb} hồ sơ "${mineName}". Trưởng phòng có thể xem lịch sử thay đổi hoặc Hoàn tác.`,
        link: '/mines',
      })),
    });
  }
}
