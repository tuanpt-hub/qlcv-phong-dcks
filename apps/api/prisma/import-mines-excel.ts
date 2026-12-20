import * as fs from 'fs';
import { PrismaClient, Prisma } from '@prisma/client';
import {
  parseMinesExcelWorkbook,
  slugifyMineralCode,
} from '../src/modules/mines/mine-excel.util';

const DEFAULT_GROUP_COLORS: Record<string, string> = {
  'Đất san lấp': 'amber',
  'Cát': 'sky',
  'Đá xây dựng': 'slate',
  'Khoáng sản khác': 'purple',
  'Thu hồi đất san lấp': 'emerald',
  'Thu hồi đá': 'indigo',
};

const GROUP_SORT_ORDER: Record<string, number> = {
  'Đất san lấp': 10,
  'Cát': 20,
  'Đá xây dựng': 30,
  'Khoáng sản khác': 40,
  'Thu hồi đất san lấp': 50,
  'Thu hồi đá': 60,
};

async function main() {
  const filePath = process.argv[2];
  if (!filePath || !fs.existsSync(filePath)) {
    console.error('Usage: ts-node prisma/import-mines-excel.ts <path-to-xlsx>');
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const buffer = fs.readFileSync(filePath);
    const parsedRows = await parseMinesExcelWorkbook(buffer);
    console.log(`Parsed ${parsedRows.length} rows from Excel.`);

    const tp = await prisma.user.findFirst({
      where: { systemRole: 'TP', isActive: true },
      select: { id: true, fullName: true },
    });

    // 1. Register all unique MineralTypes
    const typeMap = new Map<string, string>();
    for (const r of parsedRows) {
      if (!typeMap.has(r.mineralType)) {
        typeMap.set(r.mineralType, r.mineGroup);
      }
    }

    let typeCreated = 0;
    for (const [name, groupName] of typeMap.entries()) {
      const existing = await prisma.mineralType.findUnique({ where: { name } });
      if (existing) continue;
      const baseCode = slugifyMineralCode(name) || 'MINERAL';
      let code = baseCode;
      let i = 1;
      while (await prisma.mineralType.findUnique({ where: { code } })) {
        code = `${baseCode}_${i++}`;
      }
      await prisma.mineralType.create({
        data: {
          code,
          name,
          groupName,
          unit: name.toLowerCase().includes('quặng') ? 'tấn' : 'm3',
          color: DEFAULT_GROUP_COLORS[groupName] ?? 'slate',
          sortOrder: GROUP_SORT_ORDER[groupName] ?? 99,
        },
      });
      typeCreated++;
    }
    console.log(`MineralType catalog: ${typeMap.size} types (${typeCreated} newly created).`);

    // 2. Replace unlinked dummy mines cleanly if --replace flag passed
    const replace = process.argv.includes('--replace');
    if (replace) {
      // Remove only mines not referenced by any Task
      const deleted = await prisma.mine.deleteMany({
        where: { tasks: { none: {} } },
      });
      console.log(`Removed ${deleted.count} unlinked existing mine records before fresh import.`);
    }

    // 3. Deduplicate against any remaining active mines
    const existingMines = await prisma.mine.findMany({
      where: { isDeleted: false },
      select: { mineGroup: true, licenseNo: true, companyName: true, commune: true },
    });
    const keys = new Set(
      existingMines.map(
        (m) =>
          `${m.mineGroup.toLowerCase()}|${(m.licenseNo ?? '').toLowerCase()}|${(m.companyName ?? '').toLowerCase()}|${m.commune.toLowerCase()}`,
      ),
    );

    const nowIso = new Date().toISOString();
    const batch: Prisma.MineCreateManyInput[] = [];
    for (const r of parsedRows) {
      const key = `${r.mineGroup.toLowerCase()}|${(r.licenseNo ?? '').toLowerCase()}|${(r.companyName ?? '').toLowerCase()}|${r.commune.toLowerCase()}`;
      if (keys.has(key)) continue;
      keys.add(key);

      batch.push({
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
        ownerId: tp?.id ?? null,
        updatedById: tp?.id ?? null,
        history: [
          {
            at: nowIso,
            actorId: tp?.id ?? 'system',
            actorName: tp?.fullName ?? 'Hệ thống',
            action: 'CREATE',
            summary: 'Nhập dữ liệu chuẩn từ bảng tổng hợp CSDL mỏ mẫu (26.10)',
          },
        ] as unknown as Prisma.InputJsonValue,
      });
    }

    if (batch.length > 0) {
      await prisma.mine.createMany({ data: batch });
    }
    console.log(`Inserted ${batch.length} mines. Total active mines now: ${await prisma.mine.count({ where: { isDeleted: false } })}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
