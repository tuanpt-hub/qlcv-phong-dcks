import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, TaskPriority, TaskType } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import {
  EofficeCommitRequestSchema,
  EofficeMappingConfig,
  EofficePreviewRequestSchema,
  SaveEofficeMappingSchema,
  toVietnamDateKey,
} from '@qlcv/shared';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { assertActionAllowed } from '../../common/guards/rbac.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { hasXlsxMagicBytes } from '../../common/utils/excel.util';
import { AuditService } from '../audit/audit.service';

const AREA_KEYWORDS: Array<{ keywords: string[]; username: string; teamHint?: string }> = [
  { keywords: ['nghi sơn', 'trường lâm', 'tĩnh gia'], username: 'chungnd.sct', teamHint: 'Tổ 3' },
  { keywords: ['như xuân', 'thường xuân', 'tiền cấp quyền', 'đấu giá'], username: 'tinhnv.sct', teamHint: 'Tổ 4' },
  { keywords: ['vĩnh lộc', 'bá thước', 'thanh tra', 'xử phạt'], username: 'chanhlq.sct', teamHint: 'Tổ 5' },
  { keywords: ['cẩm thủy', 'thiệu hóa', 'quảng xương'], username: 'anhdx.sct', teamHint: 'Tổ 3' },
  { keywords: ['thọ xuân', 'quan sơn', 'quan hóa'], username: 'hailv.sct', teamHint: 'Tổ 3' },
  { keywords: ['thạch thành', 'hậu lộc', 'nga sơn', 'tổng hợp báo cáo'], username: 'lientt.sct', teamHint: 'Tổ 3' },
  { keywords: ['ngọc lặc', 'triệu sơn'], username: 'quyentt.sct', teamHint: 'Tổ 6' },
  { keywords: ['yên định', 'mường lát', 'cát', 'khu vực cấm'], username: 'hungvd.sct', teamHint: 'Tổ 2' },
  { keywords: ['như thanh', 'nông cống'], username: 'thaontp.sct', teamHint: 'Tổ 4' },
  { keywords: ['hà trung', 'hoằng hóa', 'sầm sơn', 'bỉm sơn'], username: 'thuyhtt.sct', teamHint: 'Tổ 2' },
  { keywords: ['403', 'đông sơn', 'lang chánh', 'tp thanh hóa', 'vlxd'], username: 'thanhdv.sct', teamHint: 'Tổ 1' },
];

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseFlexibleDate(raw: unknown): Date | null {
  if (!raw) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;
  const s = String(raw).trim();
  if (!s) return null;
  // DD/MM/YYYY or DD-MM-YYYY
  const vnMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (vnMatch) {
    const [, d, m, y] = vnMatch;
    const dt = new Date(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}T17:00:00+07:00`);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const iso = new Date(s);
  return Number.isNaN(iso.getTime()) ? null : iso;
}

function parseCsvLines(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const delimiter = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  return lines.map((line) => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  });
}

@Injectable()
export class EofficeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async generateSampleWorkbook(): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('VanBanDen_eOffice');
    ws.addRow([
      'Số, ký hiệu',
      'Ngày văn bản',
      'Trích yếu nội dung',
      'Cơ quan ban hành',
      'Hạn xử lý',
      'Độ khẩn',
      'Mã hồ sơ Một cửa',
    ]);
    ws.getRow(1).font = { bold: true };
    ws.addRow([
      '1428/SCT-ĐCKS',
      '18/12/2026',
      'Trùng văn bản đã có trong hệ thống – Kiểm tra phát hiện trùng',
      'UBND Thị xã Nghi Sơn',
      '28/12/2026',
      'Thường',
      'H56.2612-00142',
    ]);
    ws.addRow([
      '2045/UBND-CN',
      '19/12/2026',
      'Kiểm tra thực địa mỏ đất san lấp khu vực Như Xuân phục vụ dự án hạ tầng',
      'UBND tỉnh Thanh Hóa',
      '', // Missing deadline -> auto +7 calendar days (Điều 10.2)
      'Khẩn',
      '',
    ]);
    ws.addRow([
      '2051/SCT-ĐCKS',
      '20/12/2026',
      'Thẩm định hồ sơ gia hạn giấy phép khai thác mỏ cát sông Mã tại Hoằng Hóa',
      'Công ty TNHH Khoáng sản Sông Mã',
      '30/12/2026',
      'Cao',
      'H56.2612-00309',
    ]);
    ws.addRow([
      '2058/UBND-NN',
      '20/12/2026',
      'Rà soát kết quả xử lý tồn đọng theo Kế hoạch 403 tại khu vực Đông Sơn',
      'UBND tỉnh Thanh Hóa',
      '26/12/2026',
      'Hỏa tốc',
      '',
    ]);
    ws.columns.forEach((c) => {
      c.width = 26;
    });
    const arr = await wb.xlsx.writeBuffer();
    return Buffer.from(arr);
  }

  async listMappings() {
    return this.prisma.eofficeColumnMapping.findMany({
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async saveMapping(actor: AuthenticatedUser, rawInput: unknown, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'import_eoffice',
      auditService: this.auditService,
      resourceType: 'eoffice_mapping',
      ipAddress,
    });

    const parsed = SaveEofficeMappingSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Cấu hình mẫu đối chiếu cột không hợp lệ.',
      );
    }

    const { name, mapping, isDefault } = parsed.data;
    if (isDefault) {
      await this.prisma.eofficeColumnMapping.updateMany({
        data: { isDefault: false },
      });
    }

    const existing = await this.prisma.eofficeColumnMapping.findFirst({
      where: { name },
    });

    if (existing) {
      return this.prisma.eofficeColumnMapping.update({
        where: { id: existing.id },
        data: {
          mappingJson: mapping as Prisma.InputJsonValue,
          isDefault,
        },
      });
    }

    return this.prisma.eofficeColumnMapping.create({
      data: {
        name,
        mappingJson: mapping as Prisma.InputJsonValue,
        isDefault,
      },
    });
  }

  private guessMapping(headers: string[]): EofficeMappingConfig {
    const find = (patterns: string[]) =>
      headers.find((h) => {
        const nh = normalizeHeader(h);
        return patterns.some((p) => nh.includes(p));
      }) ?? null;

    return {
      titleCol:
        find(['trích yếu', 'nội dung', 'tên nhiệm vụ', 'vấn đề', 'title']) ??
        headers[0] ??
        '',
      docInNoCol: find(['số, ký hiệu', 'số ký hiệu', 'số văn bản', 'số vb', 'doc']),
      docDateCol: find(['ngày văn bản', 'ngày vb', 'ngày ban hành', 'ngày đến']),
      orgNameCol: find(['cơ quan', 'đơn vị', 'doanh nghiệp', 'nơi gửi', 'org']),
      dueDateCol: find(['hạn xử lý', 'hạn hoàn thành', 'hạn', 'due']),
      priorityCol: find(['độ khẩn', 'ưu tiên', 'mức độ', 'priority']),
      oneStopCodeCol: find(['một cửa', 'mã hồ sơ', 'one_stop', 'tthc']),
    };
  }

  async parseUploadedFile(
    actor: AuthenticatedUser,
    file: Express.Multer.File,
    ipAddress?: string,
  ) {
    await assertActionAllowed({
      actor,
      action: 'import_eoffice',
      auditService: this.auditService,
      resourceType: 'eoffice_import',
      ipAddress,
    });

    if (!file || !file.buffer?.length) {
      throw new BadRequestException('Vui lòng chọn tệp Excel (.xlsx) hoặc CSV từ eOffice.');
    }

    const nameLower = file.originalname.toLowerCase();
    let headers: string[] = [];
    const rows: Array<Record<string, string>> = [];

    if (nameLower.endsWith('.csv') || nameLower.endsWith('.txt')) {
      const grid = parseCsvLines(file.buffer.toString('utf-8'));
      if (grid.length < 2) {
        throw new BadRequestException('Tệp CSV cần có ít nhất 01 dòng tiêu đề và 01 dòng dữ liệu.');
      }
      headers = grid[0].map((h, i) => h || `Cột ${i + 1}`);
      for (let r = 1; r < grid.length; r++) {
        const rowObj: Record<string, string> = {};
        let hasValue = false;
        headers.forEach((h, idx) => {
          const v = grid[r][idx] ?? '';
          if (v) hasValue = true;
          rowObj[h] = v;
        });
        if (hasValue) rows.push(rowObj);
      }
    } else if (nameLower.endsWith('.xlsx')) {
      if (!hasXlsxMagicBytes(file.buffer)) {
        throw new BadRequestException(
          'Tệp không đúng định dạng Excel (.xlsx) hợp lệ.',
        );
      }
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(file.buffer as any);
      const ws = wb.worksheets[0];
      if (!ws || ws.rowCount < 2) {
        throw new BadRequestException('Tệp Excel không có dữ liệu hoặc thiếu dòng tiêu đề.');
      }
      const maxRow = Math.min(ws.rowCount, 2001);
      const headerRow = ws.getRow(1);
      const colCount = Math.min(Math.max(headerRow.cellCount, ws.columnCount), 60);
      for (let c = 1; c <= colCount; c++) {
        const raw = headerRow.getCell(c).text?.trim();
        headers.push(raw || `Cột ${c}`);
      }
      for (let r = 2; r <= maxRow; r++) {
        const excelRow = ws.getRow(r);
        const rowObj: Record<string, string> = {};
        let hasValue = false;
        for (let c = 1; c <= headers.length; c++) {
          const cell = excelRow.getCell(c);
          let val = '';
          if (cell.value instanceof Date) {
            val = toVietnamDateKey(cell.value);
          } else {
            val = cell.text?.trim() ?? '';
          }
          if (val) hasValue = true;
          rowObj[headers[c - 1]] = val;
        }
        if (hasValue) rows.push(rowObj);
      }
    } else {
      throw new BadRequestException(
        'Định dạng chưa hỗ trợ trực tiếp. Vui lòng lưu tệp eOffice dưới dạng .xlsx hoặc .csv (UTF-8).',
      );
    }

    if (rows.length > 2000) {
      throw new BadRequestException(
        'Mỗi lần nhập eOffice tối đa 2.000 dòng để đảm bảo tốc độ và ổn định hệ thống.',
      );
    }

    const savedMappings = await this.listMappings();
    const defaultSaved = savedMappings.find((m) => m.isDefault);
    const guessedMapping = this.guessMapping(headers);
    let suggestedMapping = guessedMapping;
    if (defaultSaved) {
      const savedObj = defaultSaved.mappingJson as unknown as EofficeMappingConfig;
      if (savedObj.titleCol && headers.includes(savedObj.titleCol)) {
        suggestedMapping = savedObj;
      }
    }

    return {
      fileName: file.originalname,
      totalRows: rows.length,
      headers,
      rows,
      suggestedMapping,
      savedMappings,
    };
  }

  async preview(actor: AuthenticatedUser, rawInput: unknown, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'import_eoffice',
      auditService: this.auditService,
      resourceType: 'eoffice_import',
      ipAddress,
    });

    const parsed = EofficePreviewRequestSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Dữ liệu xem trước eOffice không hợp lệ.',
      );
    }

    const { rows, mapping } = parsed.data;

    const [users, teams, existingTasks] = await Promise.all([
      this.prisma.user.findMany({
        where: { isActive: true, systemRole: { in: ['TP', 'PP', 'CV'] } },
        select: { id: true, username: true, fullName: true, officialTitle: true, areaSummary: true },
      }),
      this.prisma.team.findMany({
        where: { isArchived: false },
        select: { id: true, name: true },
      }),
      this.prisma.task.findMany({
        where: { status: { not: 'CANCELED' }, docInNo: { not: null } },
        select: { code: true, docInNo: true, orgName: true, ownerId: true, teamId: true },
      }),
    ]);

    const userByUsername = new Map(users.map((u) => [u.username, u]));
    const existingByDocNo = new Map<string, string>();
    const historyByOrg = new Map<string, { ownerId: string; teamId: string | null }>();
    for (const t of existingTasks) {
      if (t.docInNo) {
        existingByDocNo.set(t.docInNo.trim().toLowerCase(), t.code);
      }
      if (t.orgName) {
        historyByOrg.set(t.orgName.trim().toLowerCase(), {
          ownerId: t.ownerId,
          teamId: t.teamId,
        });
      }
    }

    const defaultOwner = userByUsername.get('thanhdv.sct') ?? users[0];
    const now = new Date();
    const defaultPlus7 = new Date(now.getTime() + 7 * 86_400_000);

    const previewItems = rows.map((row, idx) => {
      const getVal = (col?: string | null) =>
        col && row[col] !== undefined && row[col] !== null
          ? String(row[col]).trim()
          : '';

      const title = getVal(mapping.titleCol);
      const docInNo = getVal(mapping.docInNoCol) || null;
      const orgName = getVal(mapping.orgNameCol) || null;
      const oneStopCode = getVal(mapping.oneStopCodeCol) || null;
      const rawDue = getVal(mapping.dueDateCol);
      const rawPriority = getVal(mapping.priorityCol).toLowerCase();

      const parsedDue = parseFlexibleDate(rawDue);
      const dueDateAutoFilled = !parsedDue;
      const dueDate = toVietnamDateKey(parsedDue ?? defaultPlus7);

      let priority: TaskPriority = 'NORMAL';
      if (rawPriority.includes('hỏa tốc') || rawPriority.includes('khẩn')) {
        priority = 'URGENT';
      } else if (rawPriority.includes('cao') || rawPriority.includes('ưu tiên')) {
        priority = 'HIGH';
      }

      const hay = `${title} ${orgName ?? ''}`.toLowerCase();
      let type: TaskType = 'CHI_DAO';
      if (oneStopCode || hay.includes('thẩm định') || hay.includes('cấp phép') || hay.includes('gia hạn')) {
        type = 'TTHC';
      } else if (hay.includes('báo cáo')) {
        type = 'BAO_CAO';
      } else if (hay.includes('kiểm tra') || hay.includes('thanh tra')) {
        type = 'KIEM_TRA';
      }

      // Duplicate check by docInNo
      const dupCode = docInNo
        ? existingByDocNo.get(docInNo.trim().toLowerCase()) ?? null
        : null;

      // Smart owner suggestion by Phụ lục II địa bàn or historical org match
      let suggestedOwnerId = defaultOwner?.id ?? '';
      let suggestedTeamId: string | null = null;
      let suggestionReason = 'Mặc định theo đầu mối điều phối';

      const matchedArea = AREA_KEYWORDS.find((entry) =>
        entry.keywords.some((kw) => hay.includes(kw)),
      );
      if (matchedArea && userByUsername.has(matchedArea.username)) {
        const u = userByUsername.get(matchedArea.username)!;
        suggestedOwnerId = u.id;
        suggestionReason = `Gợi ý theo địa bàn/chuyên đề Phụ lục II (${u.fullName})`;
        if (matchedArea.teamHint) {
          const team = teams.find((t) => t.name.includes(matchedArea.teamHint!));
          if (team) suggestedTeamId = team.id;
        }
      } else if (orgName && historyByOrg.has(orgName.toLowerCase())) {
        const hist = historyByOrg.get(orgName.toLowerCase())!;
        suggestedOwnerId = hist.ownerId;
        suggestedTeamId = hist.teamId;
        suggestionReason = 'Gợi ý theo lịch sử xử lý đơn vị trước đây';
      }

      return {
        rowIndex: idx + 1,
        title,
        docInNo,
        oneStopCode,
        orgName,
        type,
        priority,
        dueDate,
        dueDateAutoFilled,
        isDuplicate: Boolean(dupCode),
        existingTaskCode: dupCode,
        suggestedOwnerId,
        suggestedTeamId,
        suggestionReason,
        selected: Boolean(title.length >= 3 && !dupCode),
      };
    });

    return {
      items: previewItems,
      summary: {
        total: previewItems.length,
        duplicates: previewItems.filter((i) => i.isDuplicate).length,
        autoFilledDueDates: previewItems.filter((i) => i.dueDateAutoFilled).length,
        readyToImport: previewItems.filter((i) => i.selected).length,
      },
    };
  }

  async commit(actor: AuthenticatedUser, rawInput: unknown, ipAddress?: string) {
    await assertActionAllowed({
      actor,
      action: 'import_eoffice',
      auditService: this.auditService,
      resourceType: 'eoffice_import',
      ipAddress,
    });

    const parsed = EofficeCommitRequestSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Danh sách nhiệm vụ nhập từ eOffice không hợp lệ.',
      );
    }

    const items = parsed.data.items;
    if (items.length > 500) {
      throw new BadRequestException(
        'Mỗi lượt xác nhận nhập tối đa 500 nhiệm vụ để đảm bảo ổn định giao dịch.',
      );
    }

    // Validate all target owners exist, are active, and are operational staff (TP / PP / CV)
    const uniqueOwnerIds = [...new Set(items.map((i) => i.ownerId))];
    const validOwners = await this.prisma.user.findMany({
      where: {
        id: { in: uniqueOwnerIds },
        isActive: true,
        systemRole: { in: ['TP', 'PP', 'CV'] },
      },
      select: { id: true },
    });
    const validOwnerSet = new Set(validOwners.map((u) => u.id));
    if (uniqueOwnerIds.some((uid) => !validOwnerSet.has(uid))) {
      throw new BadRequestException(
        'Danh sách chứa người chủ trì không hợp lệ, đã bị khóa hoặc không thuộc nhóm cán bộ chuyên môn (TP/PP/CV).',
      );
    }

    const onBehalf = Boolean(actor.systemRole === 'PP' && actor.activeDelegation);
    const now = new Date();

    const createdTasks = await this.prisma.$transaction(
      async (tx) => {
        // Allocate N sequence numbers in a single round-trip instead of N sequential queries
        const seqRows = await tx.$queryRaw<Array<{ next_seq: bigint }>>`
          SELECT nextval(pg_get_serial_sequence('tasks', 'seq_no')) AS next_seq
          FROM generate_series(1, ${items.length})
        `;

        const defaultChecklist = [
          { id: 'c1', text: 'Nghiên cứu văn bản đến từ eOffice', done: false },
          { id: 'c2', text: 'Dự thảo văn bản xử lý trên eOffice', done: false },
        ];

        const taskPayloads: Prisma.TaskCreateManyInput[] = [];
        const logPayloads: Prisma.TaskLogCreateManyInput[] = [];
        const notifPayloads: Prisma.NotificationCreateManyInput[] = [];
        const summaryResults: Array<{
          id: string;
          code: string;
          title: string;
          docInNo: string | null;
          dueDate: Date;
          ownerId: string;
          source: 'EOFFICE';
        }> = [];

        for (let idx = 0; idx < items.length; idx++) {
          const item = items[idx];
          const seqNo = Number(seqRows[idx].next_seq);
          const code = `NV-${String(seqNo).padStart(4, '0')}`;
          const taskId = randomUUID();
          const parsedDue = item.dueDate
            ? new Date(`${item.dueDate.slice(0, 10)}T17:00:00+07:00`)
            : null;
          const dueDate =
            parsedDue && !Number.isNaN(parsedDue.getTime())
              ? parsedDue
              : new Date(now.getTime() + 7 * 86_400_000);

          const cleanCoOwners = [...new Set(item.coOwnerIds ?? [])].filter(
            (uid) => uid !== item.ownerId,
          );

          taskPayloads.push({
            id: taskId,
            seqNo,
            code,
            title: item.title,
            type: item.type,
            source: 'EOFFICE',
            priority: item.priority,
            docInNo: item.docInNo ?? null,
            oneStopCode: item.oneStopCode ?? null,
            orgName: item.orgName ?? null,
            ownerId: item.ownerId,
            createdById: actor.id,
            coOwnerIds: cleanCoOwners,
            teamId: item.teamId ?? null,
            startDate: now,
            dueDate,
            status: 'NOT_STARTED',
            progressPct: 0,
            checklist: defaultChecklist as Prisma.InputJsonValue,
          });

          logPayloads.push({
            taskId,
            actorId: actor.id,
            onBehalfOfTp: onBehalf,
            logType: 'ASSIGN',
            content: `${onBehalf ? '[Điều hành thay Trưởng phòng] ' : ''}Nhập tự động từ eOffice (${code}${
              item.docInNo ? ` – VB ${item.docInNo}` : ''
            }).`,
          });

          notifPayloads.push({
            userId: item.ownerId,
            title: `Nhiệm vụ mới từ eOffice: ${code}`,
            body: item.title,
            link: '/tasks',
          });

          summaryResults.push({
            id: taskId,
            code,
            title: item.title,
            docInNo: item.docInNo ?? null,
            dueDate,
            ownerId: item.ownerId,
            source: 'EOFFICE',
          });
        }

        await tx.task.createMany({ data: taskPayloads });
        await tx.taskLog.createMany({ data: logPayloads });
        await tx.notification.createMany({ data: notifPayloads });

        return summaryResults;
      },
      { timeout: 20_000 },
    );

    const allCodes = createdTasks.map((t) => t.code);
    const compactResourceId =
      allCodes.length === 1
        ? allCodes[0]
        : `${allCodes[0]}..${allCodes[allCodes.length - 1]} (${allCodes.length})`.slice(0, 100);

    await this.auditService.log({
      actorId: actor.id,
      actorRole: actor.effectiveRole,
      onBehalfOfTp: onBehalf,
      action: 'import_eoffice',
      resourceType: 'task_batch',
      resourceId: compactResourceId,
      outcome: 'ALLOWED',
      reason: `Nhập hàng loạt ${createdTasks.length} nhiệm vụ từ eOffice`,
      metadata: { count: createdTasks.length, codes: allCodes },
      ipAddress,
    });

    return {
      importedCount: createdTasks.length,
      tasks: createdTasks,
    };
  }
}
