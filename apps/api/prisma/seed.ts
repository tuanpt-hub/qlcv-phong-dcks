import { PrismaClient, SystemRole, TaskPriority, TaskSource, TaskStatus, TaskType, TeamType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

async function main() {
  console.log('Seeding QLCV Phòng Địa chất & Khoáng sản (Quy chế tháng 12/2026)...');
  const passwordHash = await bcrypt.hash('Dcks@2026', 10);

  // 1. Official 13 accounts (Phụ lục I & II Quy chế làm việc)
  const usersData: Array<{
    username: string;
    fullName: string;
    email: string;
    phoneZalo: string;
    systemRole: SystemRole;
    officialTitle: string;
    areaSummary: string;
  }> = [
    {
      username: 'thanhnv.sct',
      fullName: 'Nguyễn Văn Thành',
      email: 'nvthanh@sct.thanhhoa.gov.vn',
      phoneZalo: '0912000101',
      systemRole: 'TP',
      officialTitle: 'Trưởng phòng',
      areaSummary: 'Phụ trách chung toàn Phòng; Tổ trưởng Tổ 1 (KH 403) & Tổ 2 (Cát)',
    },
    {
      username: 'chungnd.sct',
      fullName: 'Nguyễn Đức Chung',
      email: 'ndchung@sct.thanhhoa.gov.vn',
      phoneZalo: '0912000102',
      systemRole: 'PP',
      officialTitle: 'Phó trưởng phòng',
      areaSummary: 'Nghi Sơn (10 xã/phường); Tổ trưởng Tổ 3 (Thăm dò/Trữ lượng/QH); Tổng hợp BC',
    },
    {
      username: 'tinhnv.sct',
      fullName: 'Nguyễn Văn Tĩnh',
      email: 'nvtinh@sct.thanhhoa.gov.vn',
      phoneZalo: '0912000103',
      systemRole: 'PP',
      officialTitle: 'Phó trưởng phòng',
      areaSummary: 'Như Xuân, Thường Xuân; Tổ trưởng Tổ 4 (Tài chính KS, tiền cấp quyền, đấu giá)',
    },
    {
      username: 'chanhlq.sct',
      fullName: 'Lê Quang Chánh',
      email: 'lqchanh@sct.thanhhoa.gov.vn',
      phoneZalo: '0912000104',
      systemRole: 'PP',
      officialTitle: 'Phó trưởng phòng',
      areaSummary: 'Vĩnh Lộc, Bá Thước; Tổ trưởng Tổ 5 (Thanh tra, kiểm tra, pháp chế)',
    },
    {
      username: 'anhdx.sct',
      fullName: 'Đới Xuân Anh',
      email: 'dxanh@sct.thanhhoa.gov.vn',
      phoneZalo: '0912000201',
      systemRole: 'CV',
      officialTitle: 'Chuyên viên',
      areaSummary: 'Cẩm Thủy, Thiệu Hóa, Quảng Xương',
    },
    {
      username: 'hailv.sct',
      fullName: 'Lương Văn Hải',
      email: 'lvhai@sct.thanhhoa.gov.vn',
      phoneZalo: '0912000202',
      systemRole: 'CV',
      officialTitle: 'Chuyên viên',
      areaSummary: 'Thọ Xuân, Quan Sơn, Quan Hóa',
    },
    {
      username: 'lientt.sct',
      fullName: 'Trương Thị Liên',
      email: 'ttlien@sct.thanhhoa.gov.vn',
      phoneZalo: '0912000203',
      systemRole: 'CV',
      officialTitle: 'Chuyên viên',
      areaSummary: 'Thạch Thành, Hậu Lộc, Nga Sơn; Giúp Phó TP tổng hợp BC, thi đua',
    },
    {
      username: 'quyentt.sct',
      fullName: 'Trịnh Thị Quyên',
      email: 'ttquyen@sct.thanhhoa.gov.vn',
      phoneZalo: '0912000204',
      systemRole: 'CV',
      officialTitle: 'Chuyên viên',
      areaSummary: 'Ngọc Lặc, Triệu Sơn',
    },
    {
      username: 'hungvd.sct',
      fullName: 'Vũ Đình Hùng',
      email: 'vdhung@sct.thanhhoa.gov.vn',
      phoneZalo: '0912000205',
      systemRole: 'CV',
      officialTitle: 'Chuyên viên',
      areaSummary: 'Yên Định, Mường Lát; Theo dõi chung Tổ 2 (Cát); Chủ trì Đề án KV cấm HĐKS',
    },
    {
      username: 'thaontp.sct',
      fullName: 'Nguyễn Thị Phương Thảo',
      email: 'ntpthao@sct.thanhhoa.gov.vn',
      phoneZalo: '0912000206',
      systemRole: 'CV',
      officialTitle: 'Chuyên viên',
      areaSummary: 'Như Thanh, Nông Cống',
    },
    {
      username: 'thuyhtt.sct',
      fullName: 'Hoàng Thị Thu Thủy',
      email: 'htthuy@sct.thanhhoa.gov.vn',
      phoneZalo: '0912000207',
      systemRole: 'CV',
      officialTitle: 'Chuyên viên',
      areaSummary: 'Hà Trung, Hoằng Hóa, Sầm Sơn, Bỉm Sơn',
    },
    {
      username: 'thanhdv.sct',
      fullName: 'Đặng Văn Thành',
      email: 'dvthanh@sct.thanhhoa.gov.vn',
      phoneZalo: '0912000208',
      systemRole: 'CV',
      officialTitle: 'Chuyên viên',
      areaSummary: 'TP Thanh Hóa cũ, Đông Sơn, Lang Chánh; Theo dõi chung Tổ 1 (KH 403)',
    },
    {
      username: 'lanhdaoso.sct',
      fullName: 'Lãnh đạo Sở Công Thương',
      email: 'ldso@sct.thanhhoa.gov.vn',
      phoneZalo: '0912000001',
      systemRole: 'LDS',
      officialTitle: 'Lãnh đạo Sở',
      areaSummary: 'Giám đốc / Phó Giám đốc Sở phụ trách lĩnh vực Địa chất & Khoáng sản',
    },
  ];

  const userByUsername: Record<string, { id: string; fullName: string }> = {};
  for (const u of usersData) {
    const saved = await prisma.user.upsert({
      where: { username: u.username },
      update: {
        fullName: u.fullName,
        systemRole: u.systemRole,
        officialTitle: u.officialTitle,
        areaSummary: u.areaSummary,
      },
      create: {
        ...u,
        passwordHash,
        zaloVerified: true,
        isActive: true,
      },
    });
    userByUsername[u.username] = { id: saved.id, fullName: saved.fullName };
  }

  // 2. Official 5 Teams (Phụ lục III) + 1 Project Team led by CV Vũ Đình Hùng (Điều 7.1)
  const teamsSeed = [
    {
      name: 'Tổ 1 – Tổ thực hiện Kế hoạch số 403/KH-UBND',
      type: 'REGULAR' as TeamType,
      description: 'Xử lý vi phạm, tồn đọng trong hoạt động khoáng sản; báo cáo định kỳ trước ngày 15 hằng tháng.',
      leader: 'thanhnv.sct',
      coordinator: 'thanhdv.sct',
      members: ['thanhnv.sct', 'thanhdv.sct', 'anhdx.sct', 'hailv.sct', 'quyentt.sct'],
      progressPct: 74,
    },
    {
      name: 'Tổ 2 – Tổ Khoáng sản cát',
      type: 'REGULAR' as TeamType,
      description: 'Quản lý khai thác, nạo vét, nguồn cung và bình ổn giá cát xây dựng trên địa bàn tỉnh.',
      leader: 'thanhnv.sct',
      coordinator: 'hungvd.sct',
      members: ['thanhnv.sct', 'hungvd.sct', 'thuyhtt.sct', 'thaontp.sct'],
      progressPct: 68,
    },
    {
      name: 'Tổ 3 – Tổ thăm dò, đánh giá trữ lượng, quy hoạch KS',
      type: 'REGULAR' as TeamType,
      description: 'Thẩm định đề án thăm dò, phê duyệt trữ lượng, quy hoạch và đóng cửa mỏ khoáng sản.',
      leader: 'chungnd.sct',
      coordinator: 'lientt.sct',
      members: ['chungnd.sct', 'lientt.sct', 'anhdx.sct', 'hailv.sct', 'quyentt.sct'],
      progressPct: 81,
    },
    {
      name: 'Tổ 4 – Tổ tài chính KS, tiền cấp quyền, đấu giá',
      type: 'REGULAR' as TeamType,
      description: 'Tính tiền cấp quyền khai thác khoáng sản, thẩm định giá khởi điểm và tổ chức đấu giá.',
      leader: 'tinhnv.sct',
      coordinator: 'thaontp.sct',
      members: ['tinhnv.sct', 'thaontp.sct', 'thuyhtt.sct', 'lientt.sct'],
      progressPct: 65,
    },
    {
      name: 'Tổ 5 – Tổ thanh tra, kiểm tra, pháp chế',
      type: 'REGULAR' as TeamType,
      description: 'Kiểm tra chấp hành pháp luật khoáng sản, xử lý phản ánh, kiến nghị và công tác pháp chế.',
      leader: 'chanhlq.sct',
      coordinator: 'thanhdv.sct',
      members: ['chanhlq.sct', 'thanhdv.sct', 'hailv.sct', 'anhdx.sct'],
      progressPct: 70,
    },
    {
      name: 'Tổ 6 – Đề án khoanh định khu vực cấm HĐKS (Điều 7.1)',
      type: 'PROJECT' as TeamType,
      description: 'Tổ công tác chuyên đề theo đợt do Trưởng phòng thành lập, giao Chuyên viên Vũ Đình Hùng làm Tổ trưởng.',
      leader: 'hungvd.sct',
      coordinator: 'hungvd.sct',
      members: ['hungvd.sct', 'quyentt.sct', 'thaontp.sct'],
      progressPct: 55,
    },
  ];

  const teamByIndex: Record<number, string> = {};
  for (let i = 0; i < teamsSeed.length; i++) {
    const t = teamsSeed[i];
    const existing = await prisma.team.findFirst({ where: { name: t.name } });
    const team = existing
      ? await prisma.team.update({
          where: { id: existing.id },
          data: {
            description: t.description,
            leaderId: userByUsername[t.leader].id,
            coordinatorId: userByUsername[t.coordinator].id,
            progressPct: t.progressPct,
          },
        })
      : await prisma.team.create({
          data: {
            name: t.name,
            type: t.type,
            description: t.description,
            leaderId: userByUsername[t.leader].id,
            coordinatorId: userByUsername[t.coordinator].id,
            progressPct: t.progressPct,
          },
        });
    teamByIndex[i + 1] = team.id;

    for (const uname of t.members) {
      await prisma.teamMember.upsert({
        where: { teamId_userId: { teamId: team.id, userId: userByUsername[uname].id } },
        update: {},
        create: { teamId: team.id, userId: userByUsername[uname].id },
      });
    }
  }

  // 3. 6 Standard TTHC Procedures (Phụ lục A)
  const proceduresSeed = [
    {
      name: 'Cấp giấy phép thăm dò khoáng sản',
      totalWorkingDays: 30,
      steps: [
        { order: 1, name: 'Kiểm tra thành phần hồ sơ (Đ10.1)', workingDays: 2 },
        { order: 2, name: 'Kiểm tra thực địa & lấy ý kiến địa phương', workingDays: 12 },
        { order: 3, name: 'Thẩm định Đề án thăm dò', workingDays: 10 },
        { order: 4, name: 'Trình Lãnh đạo Sở & UBND tỉnh', workingDays: 6 },
      ],
    },
    {
      name: 'Phê duyệt trữ lượng khoáng sản',
      totalWorkingDays: 25,
      steps: [
        { order: 1, name: 'Kiểm tra thành phần hồ sơ', workingDays: 2 },
        { order: 2, name: 'Họp Hội đồng thẩm định trữ lượng', workingDays: 13 },
        { order: 3, name: 'Hoàn thiện báo cáo & trình ký', workingDays: 10 },
      ],
    },
    {
      name: 'Cấp giấy phép khai thác khoáng sản',
      totalWorkingDays: 35,
      steps: [
        { order: 1, name: 'Kiểm tra hồ sơ & tính hợp lệ', workingDays: 2 },
        { order: 2, name: 'Kiểm tra thực địa & rà soát quy hoạch', workingDays: 13 },
        { order: 3, name: 'Thẩm định tiền cấp quyền & dự án', workingDays: 12 },
        { order: 4, name: 'Trình UBND tỉnh phê duyệt', workingDays: 8 },
      ],
    },
    {
      name: 'Gia hạn / Điều chỉnh giấy phép khai thác',
      totalWorkingDays: 20,
      steps: [
        { order: 1, name: 'Kiểm tra hồ sơ & nghĩa vụ tài chính', workingDays: 2 },
        { order: 2, name: 'Kiểm tra thực địa mỏ', workingDays: 10 },
        { order: 3, name: 'Tổng hợp & trình ký', workingDays: 8 },
      ],
    },
    {
      name: 'Phê duyệt đề án đóng cửa mỏ',
      totalWorkingDays: 25,
      steps: [
        { order: 1, name: 'Kiểm tra hồ sơ đề án đóng cửa mỏ', workingDays: 2 },
        { order: 2, name: 'Thẩm định Hội đồng & kiểm tra hiện trường', workingDays: 15 },
        { order: 3, name: 'Trình phê duyệt đề án', workingDays: 8 },
      ],
    },
    {
      name: 'Tính tiền cấp quyền khai thác khoáng sản',
      totalWorkingDays: 15,
      steps: [
        { order: 1, name: 'Tiếp nhận & đối chiếu trữ lượng', workingDays: 2 },
        { order: 2, name: 'Tính toán giá trị & thẩm tra', workingDays: 8 },
        { order: 3, name: 'Trình ban hành quyết định', workingDays: 5 },
      ],
    },
  ];

  const procByIndex: Record<number, string> = {};
  for (let i = 0; i < proceduresSeed.length; i++) {
    const p = proceduresSeed[i];
    const existing = await prisma.procedure.findFirst({ where: { name: p.name } });
    const proc =
      existing ??
      (await prisma.procedure.create({
        data: {
          name: p.name,
          totalWorkingDays: p.totalWorkingDays,
          steps: p.steps,
          defaultChecklist: [
            { id: 'c1', text: 'Kiểm tra đủ thành phần hồ sơ trong 02 ngày lịch (Đ10.1)', done: false },
            { id: 'c2', text: 'Đối chiếu quy hoạch & tọa độ VN-2000', done: false },
            { id: 'c3', text: 'Dự thảo văn bản/tờ trình trên eOffice', done: false },
          ],
        },
      }));
    procByIndex[i + 1] = proc.id;
  }

  // 4. Vietnam Public Holidays 2026-2027 (baseline editable via Admin)
  const holidays = [
    { date: '2026-01-01', name: 'Tết Dương lịch 2026', year: 2026 },
    { date: '2026-04-30', name: 'Ngày Giải phóng miền Nam', year: 2026 },
    { date: '2026-05-01', name: 'Ngày Quốc tế Lao động', year: 2026 },
    { date: '2026-09-02', name: 'Ngày Quốc khánh', year: 2026 },
    { date: '2027-01-01', name: 'Tết Dương lịch 2027', year: 2027 },
  ];
  for (const h of holidays) {
    await prisma.holiday.upsert({
      where: { holidayDate: new Date(h.date) },
      update: { name: h.name },
      create: { holidayDate: new Date(h.date), name: h.name, year: h.year },
    });
  }

  // 5. Realistic Tasks (only seed if tasks table is empty so repeat seeds are idempotent)
  const existingTaskCount = await prisma.task.count();
  if (existingTaskCount === 0) {
    const now = new Date();
    const today = new Date(now);
    const yesterday = addDays(now, -1);
    const twoDaysAgo = addDays(now, -2);
    const threeDaysAgo = addDays(now, -3);

    const tasksSeed: Array<{
      title: string;
      type: TaskType;
      source: TaskSource;
      priority: TaskPriority;
      owner: string;
      coOwners?: string[];
      teamIdx?: number;
      procIdx?: number;
      docInNo?: string;
      oneStopCode?: string;
      orgName?: string;
      dueOffsetDays: number;
      status: TaskStatus;
      progressPct: number;
      lastUpdated: Date | null;
      hasBlocker?: boolean;
      blockerNote?: string;
      checklist?: Array<{ id: string; text: string; done: boolean }>;
      resultDoc?: { docNo: string; summary: string };
      qualityRating?: number;
    }> = [
      {
        title: 'Báo cáo định kỳ tháng 12 thực hiện Kế hoạch 403/KH-UBND về xử lý tồn đọng khoáng sản',
        type: 'BAO_CAO',
        source: 'TP_ASSIGN',
        priority: 'URGENT',
        owner: 'thanhdv.sct',
        coOwners: ['anhdx.sct', 'hailv.sct'],
        teamIdx: 1,
        docInNo: '403/KH-UBND',
        dueOffsetDays: 2, // DUE_SOON
        status: 'IN_PROGRESS',
        progressPct: 75,
        lastUpdated: today, // GREEN
        checklist: [
          { id: '1', text: 'Tổng hợp số liệu vi phạm 10 địa bàn trọng điểm', done: true },
          { id: '2', text: 'Đối chiếu kết quả xử phạt với Công an tỉnh', done: true },
          { id: '3', text: 'Hoàn thiện dự thảo báo cáo trình Quyền Trưởng phòng', done: false },
        ],
      },
      {
        title: 'Thẩm định hồ sơ đề nghị cấp phép thăm dò mỏ đất san lấp xã Trường Lâm (Nghi Sơn)',
        type: 'TTHC',
        source: 'EOFFICE',
        priority: 'HIGH',
        owner: 'anhdx.sct',
        coOwners: ['lientt.sct'],
        teamIdx: 3,
        procIdx: 1,
        docInNo: '1428/SCT-ĐCKS',
        oneStopCode: 'H56.2612-00142',
        orgName: 'Công ty TNHH Khoáng sản Lam Sơn',
        dueOffsetDays: 8, // ON_TRACK
        status: 'IN_PROGRESS',
        progressPct: 45,
        lastUpdated: yesterday, // YELLOW
        checklist: [
          { id: '1', text: 'Kiểm tra đủ thành phần hồ sơ trong 02 ngày lịch (Đ10.1)', done: true },
          { id: '2', text: 'Kiểm tra thực địa & đối chiếu tọa độ VN-2000', done: false },
          { id: '3', text: 'Lập biên bản thẩm định & trình Tổ trưởng Tổ 3', done: false },
        ],
      },
      {
        title: 'Rà soát nguồn cung và bình ổn giá cát xây dựng phục vụ cao tốc & dự án trọng điểm',
        type: 'CHI_DAO',
        source: 'EOFFICE',
        priority: 'URGENT',
        owner: 'hungvd.sct',
        coOwners: ['thuyhtt.sct', 'thaontp.sct'],
        teamIdx: 2,
        docInNo: '9820/UBND-CN',
        dueOffsetDays: -2, // OVERDUE
        status: 'IN_PROGRESS',
        progressPct: 60,
        lastUpdated: twoDaysAgo, // RED
        hasBlocker: true,
        blockerNote: '02 đơn vị khai thác sông Mã chưa gửi báo cáo sản lượng tồn kho quý IV.',
        checklist: [
          { id: '1', text: 'Tổng hợp sản lượng 14 mỏ cát đang hoạt động', done: true },
          { id: '2', text: 'Đôn đốc số liệu 02 doanh nghiệp còn thiếu', done: false },
        ],
      },
      {
        title: 'Thẩm định đề án đóng cửa mỏ đá vôi làm VLXD thông thường tại xã Cẩm Vân',
        type: 'TTHC',
        source: 'EOFFICE',
        priority: 'NORMAL',
        owner: 'hailv.sct',
        coOwners: ['anhdx.sct'],
        teamIdx: 3,
        procIdx: 5,
        oneStopCode: 'H56.2611-00984',
        orgName: 'Công ty CP Đá xây dựng Cẩm Thủy',
        dueOffsetDays: 12,
        status: 'PAUSED', // PAUSED
        progressPct: 40,
        lastUpdated: threeDaysAgo,
        checklist: [
          { id: '1', text: 'Kiểm tra thành phần hồ sơ', done: true },
          { id: '2', text: 'Tạm dừng chờ doanh nghiệp bổ sung bản đồ hiện trạng', done: false },
        ],
      },
      {
        title: 'Tính tiền cấp quyền khai thác khoáng sản đợt 4 năm 2026 đối với 05 mỏ đất Như Xuân',
        type: 'TTHC',
        source: 'TP_ASSIGN',
        priority: 'HIGH',
        owner: 'thaontp.sct',
        coOwners: ['thuyhtt.sct'],
        teamIdx: 4,
        procIdx: 6,
        docInNo: '1502/SCT-TCKS',
        orgName: '05 doanh nghiệp khai thác khu vực Như Xuân',
        dueOffsetDays: 4,
        status: 'WAIT_TT', // WAIT_TT -> Phó TP Nguyễn Văn Tĩnh (Tổ trưởng Tổ 4) duyệt!
        progressPct: 100,
        lastUpdated: today,
        checklist: [
          { id: '1', text: 'Đối chiếu trữ lượng còn lại & hệ số K', done: true },
          { id: '2', text: 'Dự thảo tờ trình quyết định trên eOffice', done: true },
        ],
        resultDoc: {
          docNo: '412/TTr-SCT',
          summary: 'Tờ trình phê duyệt tiền cấp quyền khai thác khoáng sản đợt 4/2026 (05 mỏ Như Xuân)',
        },
      },
      {
        title: 'Báo cáo kết quả kiểm tra đột xuất hoạt động khai thác tại khu vực giáp ranh Vĩnh Lộc',
        type: 'KIEM_TRA',
        source: 'TP_ASSIGN',
        priority: 'URGENT',
        owner: 'thanhdv.sct',
        coOwners: ['hailv.sct'],
        teamIdx: 1, // Tổ 1 (TP là Tổ trưởng) -> vào thẳng WAIT_TP
        docInNo: '1495/SCT-TTr',
        dueOffsetDays: 1,
        status: 'WAIT_TP', // WAIT_TP -> Trưởng phòng duyệt!
        progressPct: 100,
        lastUpdated: today,
        checklist: [
          { id: '1', text: 'Lập biên bản kiểm tra hiện trường có xác nhận xã', done: true },
          { id: '2', text: 'Trình báo cáo kết quả xử lý lên eOffice', done: true },
        ],
        resultDoc: {
          docNo: '892/BC-SCT',
          summary: 'Báo cáo kết quả kiểm tra đột xuất khai thác khoáng sản khu vực Vĩnh Lộc',
        },
      },
      {
        title: 'Tổng hợp báo cáo công tác quản lý khoáng sản quý IV/2026 gửi Bộ Tài nguyên & Môi trường',
        type: 'BAO_CAO',
        source: 'TP_ASSIGN',
        priority: 'HIGH',
        owner: 'lientt.sct',
        coOwners: ['anhdx.sct', 'thaontp.sct'],
        teamIdx: 3,
        docInNo: '8120/BTNMT-KSVN',
        dueOffsetDays: -3,
        status: 'COMPLETED', // COMPLETED
        progressPct: 100,
        lastUpdated: threeDaysAgo,
        checklist: [
          { id: '1', text: 'Thu thập số liệu 5 Tổ công tác', done: true },
          { id: '2', text: 'Ban hành văn bản chính thức trên eOffice', done: true },
        ],
        resultDoc: {
          docNo: '3915/SCT-ĐCKS',
          summary: 'Báo cáo tình hình quản lý hoạt động khoáng sản quý IV/2026 tỉnh Thanh Hóa',
        },
        qualityRating: 5,
      },
      {
        title: 'Hoàn thiện bản đồ khoanh định khu vực cấm, tạm thời cấm hoạt động khoáng sản (giai đoạn 2)',
        type: 'CHI_DAO',
        source: 'TT_ASSIGN',
        priority: 'HIGH',
        owner: 'quyentt.sct',
        coOwners: ['thaontp.sct'],
        teamIdx: 6, // Tổ 6 do CV Vũ Đình Hùng làm Tổ trưởng!
        dueOffsetDays: 6, // ON_TRACK
        status: 'IN_PROGRESS',
        progressPct: 50,
        lastUpdated: yesterday, // YELLOW
        checklist: [
          { id: '1', text: 'Rà soát ranh giới di tích & đất quốc phòng tại Ngọc Lặc', done: true },
          { id: '2', text: 'Cập nhật lớp bản đồ số VN-2000 gửi Tổ trưởng Vũ Đình Hùng', done: false },
        ],
      },
      {
        title: 'Trả lời kiến nghị cử tri xã Hoằng Kim về xe vận chuyển vật liệu qua đê sông Mã',
        type: 'PHOI_HOP',
        source: 'EOFFICE',
        priority: 'NORMAL',
        owner: 'thuyhtt.sct',
        coOwners: ['hungvd.sct'],
        teamIdx: 2,
        docInNo: '512/HĐND-VP',
        dueOffsetDays: 3, // DUE_SOON
        status: 'IN_PROGRESS',
        progressPct: 80,
        lastUpdated: today, // GREEN
        checklist: [
          { id: '1', text: 'Phối hợp UBND xã Hoằng Kim xác minh thực tế', done: true },
          { id: '2', text: 'Dự thảo công văn trả lời cử tri', done: false },
        ],
      },
      {
        title: 'Chủ trì Hội đồng thẩm định báo cáo kết quả thăm dò mỏ sét gạch ngói Nghi Sơn',
        type: 'TTHC',
        source: 'TP_ASSIGN',
        priority: 'HIGH',
        owner: 'chungnd.sct',
        coOwners: ['lientt.sct'],
        teamIdx: 3,
        procIdx: 2,
        dueOffsetDays: 5, // ON_TRACK
        status: 'IN_PROGRESS',
        progressPct: 65,
        lastUpdated: today, // GREEN
        checklist: [
          { id: '1', text: 'Mời ủy viên phản biện & chuyên gia địa chất', done: true },
          { id: '2', text: 'Tổng hợp biên bản Hội đồng trình Trưởng phòng', done: false },
        ],
      },
    ];

    for (let idx = 0; idx < tasksSeed.length; idx++) {
      const item = tasksSeed[idx];
      const code = `NV-${String(idx + 1).padStart(4, '0')}`;
      const created = await prisma.task.create({
        data: {
          code,
          title: item.title,
          type: item.type,
          source: item.source,
          priority: item.priority,
          ownerId: userByUsername[item.owner].id,
          createdById: userByUsername['thanhnv.sct'].id,
          coOwnerIds: (item.coOwners ?? []).map((u) => userByUsername[u].id),
          teamId: item.teamIdx ? teamByIndex[item.teamIdx] : null,
          procedureId: item.procIdx ? procByIndex[item.procIdx] : null,
          docInNo: item.docInNo ?? null,
          oneStopCode: item.oneStopCode ?? null,
          orgName: item.orgName ?? null,
          startDate: addDays(now, -5),
          dueDate: addDays(now, item.dueOffsetDays),
          status: item.status,
          progressPct: item.progressPct,
          hasBlocker: item.hasBlocker ?? false,
          blockerNote: item.blockerNote ?? null,
          lastProgressUpdatedAt: item.lastUpdated,
          reportSubmittedAt:
            item.status === 'WAIT_TT' || item.status === 'WAIT_TP' || item.status === 'COMPLETED'
              ? now
              : null,
          completedAt: item.status === 'COMPLETED' ? addDays(now, -3) : null,
          qualityRating: item.qualityRating ?? null,
          checklist: item.checklist ?? [],
        },
      });

      if (item.resultDoc) {
        await prisma.taskResultDoc.create({
          data: {
            taskId: created.id,
            docNo: item.resultDoc.docNo,
            docDate: now,
            summary: item.resultDoc.summary,
            eofficeStatus: item.status === 'COMPLETED' ? 'ISSUED' : 'SUBMITTED_LDS',
          },
        });
      }

      await prisma.taskLog.create({
        data: {
          taskId: created.id,
          actorId: userByUsername['thanhnv.sct'].id,
          logType: 'ASSIGN',
          content: `Khởi tạo nhiệm vụ ${code} và giao ${userByUsername[item.owner].fullName} chủ trì.`,
        },
      });
    }
  }

  // 6. Realistic Shared Mines Database (Phụ lục II địa bàn)
  const existingMineCount = await prisma.mine.count();
  if (existingMineCount === 0) {
    const now = new Date();
    const minesSeed = [
      {
        name: 'Mỏ đất san lấp xã Trường Lâm',
        mineralType: 'Đất làm vật liệu san lấp',
        commune: 'Xã Trường Lâm, thị xã Nghi Sơn',
        areaHa: 12.5,
        coordsVn2000: 'X: 2145210, Y: 578420',
        companyName: 'Công ty TNHH Khoáng sản Lam Sơn',
        licenseNo: '142/GP-UBND',
        issuer: 'UBND tỉnh Thanh Hóa',
        issueDate: addDays(now, -1650),
        expiryDate: addDays(now, 95), // <= 6 months warning!
        reserveTotal: '1.200.000 m3',
        reserveRemaining: '240.000 m3',
        capacityYear: '250.000 m3/năm',
        grantMethod: 'Đấu giá quyền KTKS',
        status: 'DANG_HOAT_DONG',
        owner: 'chungnd.sct',
      },
      {
        name: 'Mỏ đá vôi làm VLXD thông thường Cẩm Vân',
        mineralType: 'Đá vôi làm VLXD thông thường',
        commune: 'Xã Cẩm Vân, huyện Cẩm Thủy',
        areaHa: 18.2,
        coordsVn2000: 'X: 2231400, Y: 549110',
        companyName: 'Công ty CP Đá xây dựng Cẩm Thủy',
        licenseNo: '218/GP-UBND',
        issuer: 'UBND tỉnh Thanh Hóa',
        issueDate: addDays(now, -2200),
        expiryDate: addDays(now, 140), // <= 6 months warning!
        reserveTotal: '3.500.000 m3',
        reserveRemaining: '620.000 m3',
        capacityYear: '180.000 m3/năm',
        grantMethod: 'Không đấu giá',
        status: 'TAM_DUNG_KT',
        owner: 'anhdx.sct',
      },
      {
        name: 'Mỏ cát số 14 sông Mã – Hoằng Kim',
        mineralType: 'Cát xây dựng',
        commune: 'Xã Hoằng Kim, huyện Hoằng Hóa',
        areaHa: 9.8,
        coordsVn2000: 'X: 2198300, Y: 584900',
        companyName: 'Công ty TNHH VLXD Sông Mã',
        licenseNo: '89/GP-UBND',
        issuer: 'UBND tỉnh Thanh Hóa',
        issueDate: addDays(now, -900),
        expiryDate: addDays(now, 620),
        reserveTotal: '850.000 m3',
        reserveRemaining: '510.000 m3',
        capacityYear: '120.000 m3/năm',
        grantMethod: 'Đấu giá quyền KTKS',
        status: 'DANG_HOAT_DONG',
        owner: 'thuyhtt.sct',
      },
      {
        name: 'Mỏ đất san lấp khu vực Bãi Trành – Như Xuân',
        mineralType: 'Đất làm vật liệu san lấp',
        commune: 'Xã Bãi Trành, huyện Như Xuân',
        areaHa: 15.0,
        coordsVn2000: 'X: 2168120, Y: 545200',
        companyName: 'Công ty TNHH Xây dựng Miền Tây',
        licenseNo: '305/GP-UBND',
        issuer: 'UBND tỉnh Thanh Hóa',
        issueDate: addDays(now, -400),
        expiryDate: addDays(now, 1050),
        reserveTotal: '1.800.000 m3',
        reserveRemaining: '1.450.000 m3',
        capacityYear: '300.000 m3/năm',
        grantMethod: 'Đấu giá quyền KTKS',
        status: 'DANG_HOAT_DONG',
        owner: 'tinhnv.sct',
      },
      {
        name: 'Mỏ đá vôi ốp lát Vĩnh Minh – Vĩnh Lộc',
        mineralType: 'Đá ốp lát',
        commune: 'Xã Minh Tân, huyện Vĩnh Lộc',
        areaHa: 7.4,
        coordsVn2000: 'X: 2219800, Y: 569300',
        companyName: 'Công ty CP Khoáng sản Vĩnh Lộc',
        licenseNo: '112/GP-UBND',
        issuer: 'UBND tỉnh Thanh Hóa',
        issueDate: addDays(now, -1100),
        expiryDate: addDays(now, 780),
        reserveTotal: '420.000 m3',
        reserveRemaining: '260.000 m3',
        capacityYear: '45.000 m3/năm',
        grantMethod: 'Không đấu giá',
        status: 'DANG_HOAT_DONG',
        owner: 'chanhlq.sct',
      },
    ];

    for (const m of minesSeed) {
      await prisma.mine.create({
        data: {
          name: m.name,
          mineralType: m.mineralType,
          commune: m.commune,
          areaHa: m.areaHa,
          coordsVn2000: m.coordsVn2000,
          companyName: m.companyName,
          licenseNo: m.licenseNo,
          issuer: m.issuer,
          issueDate: m.issueDate,
          expiryDate: m.expiryDate,
          reserveTotal: m.reserveTotal,
          reserveRemaining: m.reserveRemaining,
          capacityYear: m.capacityYear,
          grantMethod: m.grantMethod,
          status: m.status,
          ownerId: userByUsername[m.owner].id,
          updatedById: userByUsername['thanhnv.sct'].id,
          history: [
            {
              at: now.toISOString(),
              actorId: userByUsername['thanhnv.sct'].id,
              actorName: 'Nguyễn Văn Thành',
              action: 'CREATE',
              summary: 'Khởi tạo hồ sơ mỏ từ danh mục quản lý địa bàn Phụ lục II',
            },
          ],
        },
      });
    }
  }

  console.log('Seed completed cleanly! Default password for all 13 accounts: Dcks@2026');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
