import * as ExcelJS from 'exceljs';

export interface ParsedMineRow {
  recordType: 'GIAY_PHEP' | 'THU_HOI';
  mineGroup: string;
  name: string;
  mineralType: string;
  companyName: string | null;
  commune: string;
  oldDistrict: string | null;
  areaM2: number | null;
  areaHa: number | null;
  licenseNo: string | null;
  issuer: string | null;
  issueDate: Date | null;
  licenseDuration: string | null;
  expiryDate: Date | null;
  expiryDateText: string | null;
  reserveTotal: string | null;
  reserveTotalNum: number | null;
  capacityYear: string | null;
  capacityYearNum: number | null;
  capacity2027: string | null;
  capacity2027Num: number | null;
  grantMethod: string | null;
  status: string;
  statusDetail: string | null;
  notes: string | null;
}

export function slugifyMineralCode(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72);
}

export function extractCellString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return '';
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (Array.isArray(obj.richText)) {
      return obj.richText
        .map((x: any) => String(x?.text ?? ''))
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
    }
    if (obj.result !== undefined) {
      return extractCellString(obj.result);
    }
    if (typeof obj.text === 'string') {
      return obj.text.replace(/\s+/g, ' ').trim();
    }
  }
  return String(val).replace(/\s+/g, ' ').trim();
}

export function parseNumericValue(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const str = extractCellString(raw);
  if (!str) return null;
  // Ignore multi-component strings like "Đồng kim loại: 762,6 tấn, quặng sắt: 37620 tấn"
  if (/[a-zA-ZÀ-ỹ]{3,}/.test(str.replace(/\b(m3|m2|tấn|tan|ha|năm|nam)\b/gi, ''))) {
    return null;
  }
  // Extract first clean number token
  const cleaned = str.replace(/\s+/g, '').replace(/(m3|m2|tấn|tan|ha).*$/i, '');
  if (!cleaned) return null;
  // Vietnamese dot thousands vs comma decimal handling:
  // e.g. "872.157" -> 872157, "115,286" -> 115286 (if 3 digits after separator), "108951.8" -> 108951.8
  let normalized = cleaned;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    normalized = cleaned.replace(/,/g, '');
  } else if (/^\d+,\d{1,2}$/.test(cleaned)) {
    normalized = cleaned.replace(',', '.');
  } else if (/^\d+\.\d{3}$/.test(cleaned)) {
    // e.g. "872.157" in VN mine spreadsheets means 872,157 m3
    normalized = cleaned.replace('.', '');
  }
  const num = Number(normalized);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function formatVnNumber(num: number | null | undefined): string | null {
  if (num === null || num === undefined || !Number.isFinite(num)) return null;
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(num);
}

export function parseVietnameseDate(raw: unknown): Date | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return new Date(Date.UTC(raw.getUTCFullYear(), raw.getUTCMonth(), raw.getUTCDate()));
  }
  if (typeof raw === 'object' && raw !== null && 'result' in raw) {
    return parseVietnameseDate((raw as { result: unknown }).result);
  }
  const s = extractCellString(raw);
  if (!s) return null;

  const iso = s.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    const d = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const dmy = s.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})\b/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      return new Date(Date.UTC(year, month - 1, day));
    }
  }
  return null;
}

export function normalizeMineralTypeName(raw: string, fallbackGroup: string): string {
  const s = raw.replace(/\s+/g, ' ').trim();
  if (!s) return fallbackGroup;
  const lower = s.toLowerCase();
  if (lower === 'cát' || lower === 'cat') return 'Cát xây dựng';
  if (lower === 'đất, đá' || lower === 'dat, da') return 'Đất, đá thu hồi';
  if (lower === 'đá bazaan làm vlxdtt') return 'Đá bazan làm VLXDTT';
  if (lower === 'đá bazan làm vlxd') return 'Đá bazan làm VLXDTT';
  if (lower === 'đất làm phụ gía phân bón') return 'Đất làm phụ gia phân bón';
  if (lower === 'đá bazan làm vlxdtt') return 'Đá bazan làm VLXDTT';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function normalizeStatusFromExcel(raw: string, noteRaw = ''): {
  status: string;
  statusDetail: string | null;
} {
  const s = raw.replace(/\s+/g, ' ').trim();
  const n = noteRaw.replace(/\s+/g, ' ').trim();
  const lower = `${s} ${n}`.toLowerCase();

  if (!s) {
    if (lower.includes('trả lại gp') || lower.includes('trả giấy phép')) {
      return { status: 'TRA_GIAY_PHEP', statusDetail: n || 'Đang thực hiện trả lại GP' };
    }
    return { status: 'DANG_HOAT_DONG', statusDetail: null };
  }

  if (lower.includes('đóng cửa mỏ')) {
    return { status: 'DONG_CUA_MO', statusDetail: s };
  }
  if (lower.includes('trả giấy phép') || lower.includes('trả lại gp')) {
    return { status: 'TRA_GIAY_PHEP', statusDetail: s };
  }
  if (lower.includes('hết trữ lượng') || lower.includes('hêt trữ lượng')) {
    return { status: 'HET_TRU_LUONG', statusDetail: s };
  }
  if (lower.includes('dừng hoạt động') || lower.includes('tạm dừng')) {
    return { status: 'DUNG_HOAT_DONG', statusDetail: s };
  }
  if (
    lower.includes('chưa hoạt động') ||
    lower.includes('chưa thuê đất') ||
    lower.includes('chưa được thuê đất')
  ) {
    return { status: 'CHUA_HOAT_DONG', statusDetail: s };
  }
  if (lower.includes('đang hoạt động')) {
    return { status: 'DANG_HOAT_DONG', statusDetail: s === 'Đang hoạt động' ? null : s };
  }
  return { status: 'DANG_HOAT_DONG', statusDetail: s };
}

export function normalizeGrantMethod(raw: string, recordType: 'GIAY_PHEP' | 'THU_HOI'): {
  grantMethod: string | null;
  notes: string | null;
} {
  const s = raw.replace(/\s+/g, ' ').trim();
  if (recordType === 'THU_HOI') {
    return { grantMethod: 'Thu hồi dự án', notes: s || null };
  }
  if (!s) return { grantMethod: null, notes: null };
  const lower = s.toLowerCase();
  if (lower === '66.4' || lower.includes('66.4')) {
    return { grantMethod: '66.4', notes: s === '66.4' ? 'Cơ chế chính sách đặc thù (66.4)' : s };
  }
  if (lower === 'kđg' || lower.includes('không đấu giá')) {
    return { grantMethod: 'Không đấu giá', notes: s === 'Không đấu giá' || lower === 'kđg' ? null : s };
  }
  if (lower === 'đấu giá') {
    return { grantMethod: 'Đấu giá', notes: null };
  }
  return { grantMethod: 'Khác', notes: s };
}

export function cleanCommune(raw: string): string {
  const s = raw.replace(/\s+/g, ' ').trim();
  if (!s) return 'Chưa cập nhật';
  return s.replace(/^xã\s+/i, 'Xã ').replace(/^phường\s+/i, 'Phường ');
}

export function cleanDistrict(raw: string): string | null {
  const s = raw.replace(/\s+/g, ' ').trim();
  return s || null;
}

/**
 * Parses an official Thanh Hoa Mines Excel workbook (.xlsx) matching the multi-sheet template:
 * - "Đất san lấp"
 * - "Cát"
 * - "Đá xây dựng"
 * - "Khoáng sản khác"
 * - "thu hồi đất san lấp"
 * - "thu hồi đá"
 * (Skips summary sheet "Bản sao..." and subset sheet "Mỏ 66.4" whose rows already live in Đất san lấp / Cát with grantMethod="66.4".)
 */
export async function parseMinesExcelWorkbook(buffer: Buffer | ArrayBuffer): Promise<ParsedMineRow[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as any);

  const rows: ParsedMineRow[] = [];

  for (const ws of wb.worksheets) {
    const sheetLower = ws.name.trim().toLowerCase();
    if (
      sheetLower.includes('bản sao') ||
      sheetLower.includes('sheet1') ||
      sheetLower === 'mỏ 66.4' ||
      sheetLower === 'mo 66.4'
    ) {
      continue;
    }

    const isRecoverySoil = sheetLower.includes('thu hồi đất') || sheetLower.includes('thu hoi dat');
    const isRecoveryStone = sheetLower.includes('thu hồi đá') || sheetLower.includes('thu hoi da');
    const isOtherMinerals = sheetLower.includes('khoáng sản khác') || sheetLower.includes('khoang san khac');

    let mineGroup = ws.name.trim();
    if (isRecoverySoil) mineGroup = 'Thu hồi đất san lấp';
    else if (isRecoveryStone) mineGroup = 'Thu hồi đá';
    else if (sheetLower.includes('đất san lấp')) mineGroup = 'Đất san lấp';
    else if (sheetLower === 'cát' || sheetLower.includes('mỏ cát')) mineGroup = 'Cát';
    else if (sheetLower.includes('đá xây dựng')) mineGroup = 'Đá xây dựng';
    else if (isOtherMinerals) mineGroup = 'Khoáng sản khác';

    for (let r = 4; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const stt = extractCellString(row.getCell(1).value);
      if (!/^\d+$/.test(stt)) continue;

      if (isRecoverySoil) {
        // Columns: 1=STT, 2=Giấy xác nhận/Ngày, 3=Tên đơn vị, 4=Địa chỉ mỏ(dự án), 5=Xã, 6=Huyện cũ, 7=Trữ lượng, 8=Thời hạn, 9=Ghi chú
        const licenseNo = extractCellString(row.getCell(2).value) || null;
        const companyName = extractCellString(row.getCell(3).value) || null;
        const projectAddr = extractCellString(row.getCell(4).value);
        const commune = cleanCommune(extractCellString(row.getCell(5).value));
        const oldDistrict = cleanDistrict(extractCellString(row.getCell(6).value));
        const reserveRaw = row.getCell(7).value;
        const reserveNum = parseNumericValue(reserveRaw);
        const reserveTotal = reserveNum !== null ? `${formatVnNumber(reserveNum)} m³` : extractCellString(reserveRaw) || null;
        const expiryRaw = row.getCell(8).value;
        const expiryDate = parseVietnameseDate(expiryRaw);
        const expiryDateText = expiryDate ? null : extractCellString(expiryRaw) || null;
        const noteRaw = extractCellString(row.getCell(9).value);
        const { grantMethod, notes } = normalizeGrantMethod(noteRaw, 'THU_HOI');

        rows.push({
          recordType: 'THU_HOI',
          mineGroup,
          name: projectAddr || `Thu hồi đất san lấp - ${commune}${companyName ? ` (${companyName})` : ''}`,
          mineralType: 'Đất san lấp thu hồi',
          companyName,
          commune,
          oldDistrict,
          areaM2: null,
          areaHa: null,
          licenseNo,
          issuer: 'UBND tỉnh Thanh Hóa',
          issueDate: parseVietnameseDate(licenseNo),
          licenseDuration: expiryDateText,
          expiryDate,
          expiryDateText,
          reserveTotal,
          reserveTotalNum: reserveNum,
          capacityYear: null,
          capacityYearNum: null,
          capacity2027: null,
          capacity2027Num: null,
          grantMethod,
          status: 'DANG_HOAT_DONG',
          statusDetail: null,
          notes,
        });
        continue;
      }

      if (isRecoveryStone) {
        // Columns: 1=STT, 2=Giấy XN/Ngày, 3=Loại KS, 4=Tên đơn vị, 5=Địa chỉ mỏ(dự án), 6=Xã, 7=Huyện cũ, 8=Trữ lượng Đá VLXD, 9=Thời hạn
        const licenseNo = extractCellString(row.getCell(2).value) || null;
        const mineralType = normalizeMineralTypeName(
          extractCellString(row.getCell(3).value),
          'Đá xây dựng thu hồi',
        );
        const companyName = extractCellString(row.getCell(4).value) || null;
        const projectAddr = extractCellString(row.getCell(5).value);
        const commune = cleanCommune(extractCellString(row.getCell(6).value));
        const oldDistrict = cleanDistrict(extractCellString(row.getCell(7).value));
        const reserveRaw = row.getCell(8).value;
        const reserveNum = parseNumericValue(reserveRaw);
        const reserveTotal = reserveNum !== null ? `${formatVnNumber(reserveNum)} m³` : extractCellString(reserveRaw) || null;
        const expiryRaw = row.getCell(9).value;
        const expiryDate = parseVietnameseDate(expiryRaw);
        const expiryDateText = expiryDate ? null : extractCellString(expiryRaw) || null;

        rows.push({
          recordType: 'THU_HOI',
          mineGroup,
          name: projectAddr || `Thu hồi ${mineralType} - ${commune}${companyName ? ` (${companyName})` : ''}`,
          mineralType,
          companyName,
          commune,
          oldDistrict,
          areaM2: null,
          areaHa: null,
          licenseNo,
          issuer: 'UBND tỉnh Thanh Hóa',
          issueDate: parseVietnameseDate(licenseNo),
          licenseDuration: expiryDateText,
          expiryDate,
          expiryDateText,
          reserveTotal,
          reserveTotalNum: reserveNum,
          capacityYear: null,
          capacityYearNum: null,
          capacity2027: null,
          capacity2027Num: null,
          grantMethod: 'Thu hồi dự án',
          status: 'DANG_HOAT_DONG',
          statusDetail: null,
          notes: null,
        });
        continue;
      }

      // Standard licensed mines sheets:
      // Đất san lấp / Cát / Đá xây dựng: 1=STT, 2=GP/Ngày, 3=Loại KS, 4=Tên đơn vị, 5=Xã, 6=Huyện cũ, 7=DT(m2), 8=Trữ lượng, 9=Công suất/năm, 10=CS 2027, 11=Thời hạn GP, 12=Thời hạn đến, 13=Tình trạng, 14=Ghi chú
      // Khoáng sản khác (no CS 2027 column): 1..9 same, 10=Thời hạn GP, 11=Thời hạn đến, 12=Tình trạng, 13=Ghi chú
      const licenseNo = extractCellString(row.getCell(2).value) || null;
      const mineralType = normalizeMineralTypeName(
        extractCellString(row.getCell(3).value),
        mineGroup,
      );
      const companyName = extractCellString(row.getCell(4).value) || null;
      const commune = cleanCommune(extractCellString(row.getCell(5).value));
      const oldDistrict = cleanDistrict(extractCellString(row.getCell(6).value));
      const areaM2 = parseNumericValue(row.getCell(7).value);
      const areaHa = areaM2 !== null ? Math.round((areaM2 / 10000) * 10000) / 10000 : null;

      const reserveRaw = row.getCell(8).value;
      const reserveNum = parseNumericValue(reserveRaw);
      const reserveStr = extractCellString(reserveRaw);
      const reserveTotal =
        reserveNum !== null && !/[a-zA-ZÀ-ỹ]/.test(reserveStr)
          ? `${formatVnNumber(reserveNum)} m³`
          : reserveStr || null;

      const capRaw = row.getCell(9).value;
      const capNum = parseNumericValue(capRaw);
      const capStr = extractCellString(capRaw);
      const capacityYear =
        capNum !== null && !/[a-zA-ZÀ-ỹ]/.test(capStr)
          ? `${formatVnNumber(capNum)} m³/năm`
          : capStr || null;

      let cap2027: string | null = null;
      let cap2027Num: number | null = null;
      let durationIdx = 10;
      let expiryIdx = 11;
      let statusIdx = 12;
      let noteIdx = 13;

      if (!isOtherMinerals) {
        const c27Raw = row.getCell(10).value;
        cap2027Num = parseNumericValue(c27Raw);
        const c27Str = extractCellString(c27Raw);
        cap2027 =
          cap2027Num !== null && !/[a-zA-ZÀ-ỹ]/.test(c27Str)
            ? `${formatVnNumber(cap2027Num)} m³`
            : c27Str || null;
        durationIdx = 11;
        expiryIdx = 12;
        statusIdx = 13;
        noteIdx = 14;
      }

      const licenseDuration = extractCellString(row.getCell(durationIdx).value) || null;
      const expiryRaw = row.getCell(expiryIdx).value;
      const expiryDate = parseVietnameseDate(expiryRaw) ?? parseVietnameseDate(licenseDuration);
      const expiryDateText = expiryDate ? null : extractCellString(expiryRaw) || null;

      const statusRaw = extractCellString(row.getCell(statusIdx).value);
      const noteRaw = extractCellString(row.getCell(noteIdx).value);
      const { status, statusDetail } = normalizeStatusFromExcel(statusRaw, noteRaw);
      const { grantMethod, notes } = normalizeGrantMethod(noteRaw, 'GIAY_PHEP');

      const mineDisplayName = `Mỏ ${mineralType} – ${commune}${oldDistrict ? ` (${oldDistrict})` : ''}`;

      rows.push({
        recordType: 'GIAY_PHEP',
        mineGroup,
        name: mineDisplayName,
        mineralType,
        companyName,
        commune,
        oldDistrict,
        areaM2,
        areaHa,
        licenseNo,
        issuer: licenseNo?.toUpperCase().includes('BTNMT') ? 'Bộ TN&MT' : 'UBND tỉnh Thanh Hóa',
        issueDate: parseVietnameseDate(licenseNo),
        licenseDuration,
        expiryDate,
        expiryDateText,
        reserveTotal,
        reserveTotalNum: reserveNum,
        capacityYear,
        capacityYearNum: capNum,
        capacity2027: cap2027,
        capacity2027Num: cap2027Num,
        grantMethod,
        status,
        statusDetail,
        notes,
      });
    }
  }

  return rows;
}
