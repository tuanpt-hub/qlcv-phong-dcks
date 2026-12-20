import { BadRequestException, Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  calendarDaysDiff,
  computeQuickUpdateColor,
  computeTaskVisualState,
  REPORT_OFFICIAL_TITLES,
  TaskStatus as SharedTaskStatus,
  toVietnamDateKey,
} from '@qlcv/shared';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../common/prisma/prisma.service';
import { sanitizeExcelCell } from '../../common/utils/excel.util';

const ALLOWED_TITLES = new Set<string>(REPORT_OFFICIAL_TITLES);
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Normalizes any staff title strictly to one of the 3 official administrative titles:
 * 'Trưởng phòng' | 'Phó trưởng phòng' | 'Chuyên viên' (NEVER 'Tổ trưởng').
 */
function normalizeReportTitle(systemRole: string, officialTitle: string): string {
  if (ALLOWED_TITLES.has(officialTitle)) return officialTitle;
  if (systemRole === 'TP') return 'Trưởng phòng';
  if (systemRole === 'PP') return 'Phó trưởng phòng';
  return 'Chuyên viên';
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Builds role-scoped periodic & annual evaluation report (PRD Sections 2.1, 3.1 & M09).
   * - TP / PP / PP_DEL / LDS / ADMIN: all 12 department staff.
   * - TT (CV leading team): ONLY members in led team(s) + self.
   * - CV (non-leader): ONLY self.
   * - Annual table strictly displays ONLY 3 official titles: Trưởng phòng, Phó trưởng phòng, Chuyên viên.
   */
  async getSummary(actor: AuthenticatedUser, from?: string, to?: string) {
    if (from && !DATE_KEY_RE.test(from)) {
      throw new BadRequestException('Ngày bắt đầu (from) phải theo định dạng YYYY-MM-DD.');
    }
    if (to && !DATE_KEY_RE.test(to)) {
      throw new BadRequestException('Ngày kết thúc (to) phải theo định dạng YYYY-MM-DD.');
    }
    const fromDate = from ? new Date(`${from}T00:00:00+07:00`) : null;
    const toDate = to ? new Date(`${to}T23:59:59+07:00`) : null;
    if (
      (fromDate && Number.isNaN(fromDate.getTime())) ||
      (toDate && Number.isNaN(toDate.getTime()))
    ) {
      throw new BadRequestException('Khoảng thời gian báo cáo không hợp lệ.');
    }

    let allowedUserIds: Set<string> | null = null;
    if (actor.systemRole === 'CV') {
      allowedUserIds = new Set([actor.id]);
      if (actor.ledTeamIds.length > 0) {
        const members = await this.prisma.teamMember.findMany({
          where: { teamId: { in: actor.ledTeamIds } },
          select: { userId: true },
        });
        for (const m of members) allowedUserIds.add(m.userId);
      }
    }

    const [allDepartmentUsers, tasks] = await Promise.all([
      this.prisma.user.findMany({
        where: {
          isActive: true,
          systemRole: { in: ['TP', 'PP', 'CV'] },
        },
        orderBy: [{ systemRole: 'asc' }, { fullName: 'asc' }],
        select: {
          id: true,
          username: true,
          fullName: true,
          systemRole: true,
          officialTitle: true,
          areaSummary: true,
        },
      }),
      this.prisma.task.findMany({
        where: {
          status: { not: 'CANCELED' },
          ...(fromDate || toDate
            ? {
                createdAt: {
                  ...(fromDate ? { gte: fromDate } : {}),
                  ...(toDate ? { lte: toDate } : {}),
                },
              }
            : {}),
        },
        select: {
          id: true,
          ownerId: true,
          coOwnerIds: true,
          status: true,
          dueDate: true,
          reportSubmittedAt: true,
          completedAt: true,
          qualityRating: true,
          returnedCount: true,
          lastProgressUpdatedAt: true,
        },
      }),
    ]);

    const scopedUsers = allowedUserIds
      ? allDepartmentUsers.filter((u) => allowedUserIds!.has(u.id))
      : allDepartmentUsers;

    const now = new Date();
    const staffMetrics = scopedUsers.map((u) => {
      const owned = tasks.filter((t) => t.ownerId === u.id);
      const coOwned = tasks.filter(
        (t) => t.ownerId !== u.id && t.coOwnerIds.includes(u.id),
      );
      const completed = owned.filter((t) => t.status === 'COMPLETED');

      // PRD Section 4.1: On-time is evaluated at reportSubmittedAt <= dueDate (never penalizing TT/TP wait time)
      const onTimeCompleted = completed.filter((t) => {
        const refDate = t.reportSubmittedAt ?? t.completedAt;
        if (!refDate) return true;
        return calendarDaysDiff(t.dueDate, refDate) >= 0;
      });

      const overdueActive = owned.filter(
        (t) =>
          computeTaskVisualState(
            { status: t.status as SharedTaskStatus, dueDate: t.dueDate },
            now,
          ) === 'OVERDUE',
      );

      const ratings = completed
        .map((t) => t.qualityRating)
        .filter((r): r is number => typeof r === 'number');
      const avgQuality =
        ratings.length > 0
          ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2))
          : null;

      const totalReturned = owned.reduce((acc, t) => acc + t.returnedCount, 0);
      const activeOwn = owned.filter(
        (t) => t.status === 'NOT_STARTED' || t.status === 'IN_PROGRESS',
      );
      const updatedTodayCount = activeOwn.filter(
        (t) => computeQuickUpdateColor(t.lastProgressUpdatedAt, now) === 'GREEN',
      ).length;

      return {
        userId: u.id,
        fullName: u.fullName,
        // Strictly 3 official administrative titles (NEVER 'Tổ trưởng')
        officialTitle: normalizeReportTitle(u.systemRole, u.officialTitle),
        areaSummary: u.areaSummary,
        totalOwned: owned.length,
        totalCoOwned: coOwned.length,
        completedCount: completed.length,
        onTimeCount: onTimeCompleted.length,
        onTimeRatePct:
          completed.length > 0
            ? Math.round((onTimeCompleted.length / completed.length) * 100)
            : 100,
        overdueCount: overdueActive.length,
        avgQualityRating: avgQuality,
        returnedCount: totalReturned,
        activeCount: activeOwn.length,
        updatedTodayCount,
      };
    });

    const totals = {
      staffCount: staffMetrics.length,
      totalTasks: staffMetrics.reduce((a, s) => a + s.totalOwned, 0),
      completedTasks: staffMetrics.reduce((a, s) => a + s.completedCount, 0),
      onTimeTasks: staffMetrics.reduce((a, s) => a + s.onTimeCount, 0),
      overdueTasks: staffMetrics.reduce((a, s) => a + s.overdueCount, 0),
    };

    return {
      generatedAt: now.toISOString(),
      period: { from: from ?? null, to: to ?? null },
      disclaimer:
        'Số liệu định lượng chỉ mang tính chất tham khảo phục vụ đánh giá, xếp loại công chức cuối năm theo Quy chế Phòng ĐCKS (không thay thế quyết định xếp loại hành chính).',
      allowedTitles: [...REPORT_OFFICIAL_TITLES],
      totals,
      staffMetrics,
    };
  }

  async exportExcel(actor: AuthenticatedUser, from?: string, to?: string): Promise<Buffer> {
    const report = await this.getSummary(actor, from, to);
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Đánh giá cuối năm');

    ws.mergeCells('A1:I1');
    ws.getCell('A1').value = `BÁO CÁO SỐ LIỆU THAM KHẢO ĐÁNH GIÁ CÔNG CHỨC – PHÒNG ĐCKS (${toVietnamDateKey(new Date())})`;
    ws.getCell('A1').font = { name: 'Be Vietnam Pro', size: 12, bold: true };

    const headers = [
      'Họ và tên',
      'Chức danh chính thức',
      'Chủ trì',
      'Phối hợp',
      'Hoàn thành',
      'Đúng hạn',
      'Tỷ lệ đúng hạn (%)',
      'Quá hạn',
      'Điểm CL TB (★)',
    ];
    const hRow = ws.addRow(headers);
    hRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } };
    ws.columns = [
      { width: 26 },
      { width: 22 },
      { width: 12 },
      { width: 12 },
      { width: 13 },
      { width: 12 },
      { width: 18 },
      { width: 12 },
      { width: 16 },
    ];

    for (const s of report.staffMetrics) {
      ws.addRow([
        sanitizeExcelCell(s.fullName),
        sanitizeExcelCell(s.officialTitle),
        s.totalOwned,
        s.totalCoOwned,
        s.completedCount,
        s.onTimeCount,
        s.onTimeRatePct,
        s.overdueCount,
        s.avgQualityRating ?? '—',
      ]);
    }

    const buf = await wb.xlsx.writeBuffer();
    return Buffer.from(buf);
  }

  async exportDocx(actor: AuthenticatedUser, from?: string, to?: string): Promise<Buffer> {
    const report = await this.getSummary(actor, from, to);
    const dateStr = toVietnamDateKey(new Date());

    const headerCells = [
      'Họ và tên',
      'Chức danh',
      'Chủ trì',
      'Hoàn thành',
      'Đúng hạn (%)',
      'Quá hạn',
      'Chất lượng TB',
    ].map(
      (text) =>
        new TableCell({
          children: [
            new Paragraph({
              children: [new TextRun({ text, bold: true, size: 20 })],
            }),
          ],
        }),
    );

    const bodyRows = report.staffMetrics.map(
      (s) =>
        new TableRow({
          children: [
            s.fullName,
            s.officialTitle,
            String(s.totalOwned),
            String(s.completedCount),
            `${s.onTimeRatePct}%`,
            String(s.overdueCount),
            s.avgQualityRating !== null ? `${s.avgQualityRating}/5` : '—',
          ].map(
            (val) =>
              new TableCell({
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: val, size: 20 })],
                  }),
                ],
              }),
          ),
        }),
    );

    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({
                  text: 'SỞ CÔNG THƯƠNG TỈNH THANH HÓA',
                  bold: true,
                  size: 24,
                }),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({
                  text: 'PHÒNG ĐỊA CHẤT VÀ KHOÁNG SẢN',
                  bold: true,
                  size: 24,
                }),
              ],
            }),
            new Paragraph({ text: '' }),
            new Paragraph({
              heading: HeadingLevel.HEADING_1,
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({
                  text: 'BÁO CÁO TỔNG HỢP KẾT QUẢ THỰC HIỆN NHIỆM VỤ',
                  bold: true,
                  size: 28,
                }),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({
                  text: `Ngày trích xuất: ${dateStr} · Tổng nhiệm vụ: ${report.totals.totalTasks} · Hoàn thành: ${report.totals.completedTasks} · Quá hạn: ${report.totals.overdueTasks}`,
                  italics: true,
                  size: 20,
                }),
              ],
            }),
            new Paragraph({ text: '' }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [new TableRow({ children: headerCells }), ...bodyRows],
            }),
            new Paragraph({ text: '' }),
            new Paragraph({
              children: [
                new TextRun({
                  text: `Ghi chú: ${report.disclaimer}`,
                  italics: true,
                  size: 18,
                }),
              ],
            }),
          ],
        },
      ],
    });

    return Packer.toBuffer(doc);
  }
}
