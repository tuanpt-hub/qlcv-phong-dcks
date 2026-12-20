import { canDo, type EffectiveRoleBadge } from '@qlcv/shared';
import type { ApiUser } from './api';

export type GuideIconKey =
  | 'dashboard'
  | 'tasks'
  | 'myTasks'
  | 'quickUpdate'
  | 'tthc'
  | 'teams'
  | 'eoffice'
  | 'schedules'
  | 'mines'
  | 'reports'
  | 'delegations'
  | 'notifications'
  | 'adminUsers'
  | 'audit'
  | 'profile';

export type GuideDiagramType =
  | 'status_7_colors'
  | 'approval_2_level'
  | 'quick_update_3_colors';

export interface GuideScreenshot {
  src: string;
  alt: string;
  caption: string;
}

export interface GuideStep {
  title: string;
  detail: string;
}

export interface GuideSection {
  id: string;
  icon: GuideIconKey;
  category: string;
  title: string;
  summary: string;
  regulationRef?: string;
  badge?: string;
  targetHref?: string;
  targetLabel?: string;
  steps: GuideStep[];
  highlights?: string[];
  cautions?: string[];
  screenshots: GuideScreenshot[];
  diagram?: GuideDiagramType;
}

export interface GuideRoleProfile {
  effectiveRole: EffectiveRoleBadge;
  roleTitle: string;
  roleSubtitle: string;
  regulationBase: string;
  scopeSummary: string;
  allowedPowers: string[];
  strictLimits: string[];
  delegationNotice?: string;
  sections: GuideSection[];
}

function formatDateVi(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function buildSharedAccountSection(
  user: ApiUser,
  includeNotifications: boolean,
): GuideSection {
  const steps: GuideStep[] = [
    ...(includeNotifications
      ? [
          {
            title: 'Theo dõi Thông báo & Nhắc việc tự động',
            detail:
              'Nhấn biểu tượng chuông ở góc trên bên phải hoặc mục "Thông báo & Nhắc việc" để xem cảnh báo nhiệm vụ sắp đến hạn, quá hạn, yêu cầu duyệt hoàn thành và nhắc cập nhật 16h30. Hệ thống đồng thời gửi email nhắc việc định kỳ vào hòm thư công vụ.',
          },
        ]
      : []),
    {
      title: 'Cập nhật ảnh đại diện, số điện thoại/Zalo và đổi mật khẩu',
      detail:
        'Nhấn vào khung tên tài khoản ở góc dưới menu trái (hoặc avatar ở góc trên bên phải) để mở hộp thoại "Tài khoản cá nhân". Tại đây bạn có thể tự tải ảnh đại diện mới, cập nhật số Zalo nhận nhắc việc và chủ động đổi mật khẩu định kỳ.',
    },
    {
      title: 'Chuyển đổi giao diện Sáng / Tối & thu gọn menu dọc',
      detail:
        'Sử dụng nút "Bản Sáng / Bản Tối" ở cuối menu trái (hoặc biểu tượng mặt trăng/mặt trời trên thanh tiêu đề) để đổi giao diện theo môi trường làm việc. Trên máy tính/tablet, nhấn nút thu gọn cạnh logo để thu menu thành thanh biểu tượng giúp mở rộng bảng dữ liệu.',
    },
    {
      title: 'Thao tác trên điện thoại và máy tính bảng',
      detail:
        'Trên điện thoại, thanh điều hướng nhanh nằm ở cạnh dưới màn hình; nhấn nút "Menu" ở góc phải dưới để mở đầy đủ các chuyên mục và mục Hướng dẫn sử dụng. Toàn bộ bảng dữ liệu tự động chuyển sang dạng thẻ đầy đủ nội dung, không bị che khuất chữ.',
    },
  ];

  const screenshots: GuideScreenshot[] = includeNotifications
    ? [
        {
          src: '/guide/notifications.webp',
          alt: 'Màn hình Thông báo và Nhắc việc',
          caption:
            'Trung tâm Thông báo & Nhắc việc tổng hợp cảnh báo hạn, duyệt hoàn thành và trạng thái gửi email.',
        },
        {
          src: '/guide/profile-modal.webp',
          alt: 'Hộp thoại Tài khoản cá nhân',
          caption:
            'Hộp thoại Tài khoản cá nhân cho phép tự thay ảnh đại diện, cập nhật số Zalo và đổi mật khẩu bảo mật.',
        },
      ]
    : [
        {
          src: '/guide/profile-modal.webp',
          alt: 'Hộp thoại Tài khoản cá nhân',
          caption:
            'Hộp thoại Tài khoản cá nhân: tự đổi ảnh đại diện, cập nhật số điện thoại/Zalo và đổi mật khẩu đăng nhập.',
        },
      ];

  return {
    id: 'account-preferences',
    icon: 'profile',
    category: 'Tiện ích & Cá nhân hóa',
    title: includeNotifications
      ? 'Thông báo, Tài khoản cá nhân & Giao diện Sáng/Tối'
      : 'Tài khoản cá nhân, Đổi mật khẩu & Giao diện Sáng/Tối',
    summary: `Quản lý thông tin tài khoản @${user.username}, mật khẩu, thông báo nhắc việc và tối ưu không gian hiển thị trên máy tính, máy tính bảng và điện thoại.`,
    targetHref: includeNotifications ? '/notifications' : '/',
    targetLabel: includeNotifications ? 'Mở Thông báo & Nhắc việc' : 'Về Bảng điều hành',
    steps,
    highlights: [
      'Tùy chọn giao diện Sáng / Tối được đồng bộ tự động ngay từ màn hình đăng nhập và lưu theo tài khoản.',
      'Khi đổi mật khẩu thành công, phiên đăng nhập cũ trên các thiết bị khác sẽ tự động được vô hiệu hóa để đảm bảo an toàn thông tin.',
    ],
    screenshots,
  };
}

function buildEofficeSection(badge?: string): GuideSection {
  return {
    id: 'eoffice-import',
    icon: 'eoffice',
    category: 'Giao việc & Đồng bộ',
    title: 'Nhập nhiệm vụ hàng loạt từ eOffice (Quy trình 4 bước)',
    summary:
      'Chuyển nhanh danh sách văn bản chỉ đạo từ hệ thống eOffice thành nhiệm vụ trong Phòng chỉ trong 1 lần thao tác, tránh nhập tay trùng lặp.',
    regulationRef: 'Điều 5.1, Điều 5.7 Quy chế',
    badge,
    targetHref: '/eoffice-import',
    targetLabel: 'Mở Nhập từ eOffice',
    steps: [
      {
        title: 'Bước 1 – Tải tệp xuất từ eOffice hoặc dán danh sách văn bản',
        detail:
          'Tải lên tệp Excel/CSV xuất từ eOffice (hoặc dán trực tiếp bảng trích yếu văn bản đến). Hệ thống tự động bóc tách Số văn bản đến, Ngày ban hành, Cơ quan gửi và Trích yếu.',
      },
      {
        title: 'Bước 2 – Kiểm tra đối chiếu và phát hiện trùng số văn bản',
        detail:
          'Hệ thống tự đối chiếu Số văn bản đến với các nhiệm vụ đang có trong Phòng để cảnh báo bản ghi trùng, giúp loại bỏ trước khi giao việc.',
      },
      {
        title: 'Bước 3 – Gán Tổ công tác, Người chủ trì, Người phối hợp & Hạn xử lý',
        detail:
          'Chọn nhanh Tổ công tác phụ trách, cán bộ Chủ trì, cán bộ Phối hợp (nếu có) và Hạn hoàn thành cho từng dòng. Nếu để trống hạn, hệ thống tự tính mặc định +07 ngày lịch theo Điều 10.2.',
      },
      {
        title: 'Bước 4 – Xác nhận nhập hàng loạt',
        detail:
          'Nhấn "Xác nhận tạo nhiệm vụ". Hệ thống cấp mã NV-xxxx liên tiếp trong một giao dịch an toàn, ghi nhận nguồn "eOffice" và gửi thông báo ngay cho cán bộ được giao.',
      },
    ],
    highlights: [
      'Không lưu tệp đính kèm nặng từ eOffice – chỉ lưu số hiệu văn bản đến/đi để tuân thủ nguyên tắc tối giản dữ liệu và an toàn văn bản.',
    ],
    screenshots: [
      {
        src: '/guide/eoffice.webp',
        alt: 'Màn hình Nhập nhiệm vụ hàng loạt từ eOffice',
        caption:
          'Giao diện 4 bước nhập hàng loạt văn bản chỉ đạo từ eOffice và phân công ngay cho các Tổ/Chuyên viên.',
      },
    ],
  };
}

function buildAdminUsersSection(badge?: string): GuideSection {
  return {
    id: 'admin-users',
    icon: 'adminUsers',
    category: 'Quản trị hệ thống',
    title: 'Quản trị tài khoản người dùng & Phân quyền chi tiết',
    summary:
      'Tạo mới, chỉnh sửa thông tin công chức, đặt lại mật khẩu, khóa tài khoản nghỉ/chuyển công tác và điều chỉnh ma trận quyền thao tác chi tiết.',
    regulationRef: 'Phụ lục I.1đ Quy chế',
    badge,
    targetHref: '/admin/users',
    targetLabel: 'Mở Quản trị người dùng',
    steps: [
      {
        title: 'Tạo tài khoản cán bộ mới đúng chuẩn tên đăng nhập',
        detail:
          'Nhấn "+ Tạo người dùng", nhập tên đăng nhập theo cấu trúc "tên + chữ cái đầu họ và đệm + .sct" (ví dụ: thanhnv.sct), họ tên, chức danh hành chính (Trưởng phòng / Phó trưởng phòng / Chuyên viên / Lãnh đạo Sở), vai trò hệ thống và email công vụ.',
      },
      {
        title: 'Điều chỉnh phân quyền chi tiết (Permission Overrides)',
        detail:
          'Nhấn nút "Phân quyền" trên dòng cán bộ để xem quyền mặc định theo vai trò. Có thể cấp bổ sung hoặc thu hồi từng thao tác cụ thể; mọi thay đổi có hiệu lực tức thì trên cả giao diện và API.',
      },
      {
        title: 'Đặt lại mật khẩu hoặc tạm khóa tài khoản',
        detail:
          'Khi cán bộ quên mật khẩu hoặc chuyển công tác, sử dụng chức năng "Sửa / Đặt lại mật khẩu" hoặc chuyển trạng thái hoạt động sang "Ngừng hoạt động". Hệ thống tự động thu hồi toàn bộ phiên đăng nhập cũ ngay lập tức.',
      },
    ],
    cautions: [
      'Nguyên tắc phân tách nhiệm vụ (Separation of Duties): Quản trị viên CNTT (ADMIN) không được tự nâng cấp hoặc sửa đổi tài khoản Trưởng phòng (TP) và không trực tiếp can thiệp phê duyệt nghiệp vụ của Phòng.',
      'Mọi thao tác tạo/sửa/khóa người dùng và thay đổi phân quyền đều được ghi bất biến vào Nhật ký hệ thống (AuditLog).',
    ],
    screenshots: [
      {
        src: '/guide/admin-users.webp',
        alt: 'Màn hình Quản trị người dùng và Phân quyền',
        caption:
          'Danh sách tài khoản toàn Phòng kèm nút tạo mới, phân quyền chi tiết theo thao tác và quản lý trạng thái hoạt động.',
      },
    ],
  };
}

function buildAuditSection(badge?: string): GuideSection {
  return {
    id: 'audit-log',
    icon: 'audit',
    category: 'An toàn & Minh bạch',
    title: 'Nhật ký hệ thống bất biến (AuditLog M01)',
    summary:
      'Tra cứu toàn bộ dấu vết đăng nhập, duyệt hoàn thành, hủy nhiệm vụ, thay đổi phân quyền, hoàn tác CSDL Mỏ và các cảnh báo vượt thẩm quyền (HTTP 403).',
    regulationRef: 'Phụ lục I.1đ Quy chế',
    badge,
    targetHref: '/audit',
    targetLabel: 'Mở Nhật ký hệ thống',
    steps: [
      {
        title: 'Lọc theo kết quả xử lý (ALLOWED / DENIED / FAILED)',
        detail:
          'Chọn bộ lọc phía trên bên phải để rà soát nhanh các lần truy cập thành công (ALLOWED), các hành vi vượt thẩm quyền bị hệ thống tự động chặn theo Quy chế (DENIED – HTTP 403) hoặc đăng nhập sai mật khẩu (FAILED).',
      },
      {
        title: 'Đối chiếu thời gian, cán bộ và căn cứ Quy chế',
        detail:
          'Mỗi dòng nhật ký lưu đầy đủ mốc thời gian chính xác đến từng giây, tên cán bộ, vai trò hiệu lực, mã hành động và điều khoản Quy chế liên quan.',
      },
    ],
    highlights: [
      'Nhật ký hệ thống là dữ liệu chỉ ghi thêm (append-only): không ai có thể chỉnh sửa hoặc xóa bản ghi nhật ký, đảm bảo tính minh bạch tuyệt đối trong công tác thanh tra, kiểm tra.',
    ],
    screenshots: [
      {
        src: '/guide/audit.webp',
        alt: 'Màn hình Nhật ký hệ thống bất biến',
        caption:
          'Nhật ký hệ thống bất biến lưu vết toàn bộ thao tác nghiệp vụ, quản trị và các cảnh báo ngăn chặn vượt thẩm quyền.',
      },
    ],
  };
}

function buildMinesSection(canEdit: boolean, canUndoOrDelete: boolean): GuideSection {
  const steps: GuideStep[] = [
    {
      title: 'Lọc nhanh theo nhóm khoáng sản và 8 tiêu chí chuyên sâu',
      detail:
        'Chọn các thẻ nhóm phía trên (Đất san lấp, Cát, Đá xây dựng, Khoáng sản khác, Thu hồi, Mỏ đặc thù 66.4) kết hợp thanh tìm kiếm và bộ lọc mở rộng theo Loại khoáng sản cụ thể, Huyện/Thị xã cũ, Xã/Phường mới, Tình trạng hoạt động, Cơ chế cấp phép, Thời hạn và Chuyên viên phụ trách.',
    },
    {
      title: 'Theo dõi tổng hợp diện tích, trữ lượng và cảnh báo giấy phép sắp hết hạn',
      detail:
        'Các thẻ thống kê tự động cộng dồn Tổng diện tích (m²/ha), Tổng trữ lượng khai thác (m³), Công suất dự kiến 2027 và đếm số mỏ đã hết hạn hoặc còn hạn dưới 6 tháng để chủ động tham mưu gia hạn/đóng cửa mỏ.',
    },
  ];

  if (canEdit) {
    steps.push(
      {
        title: 'Thêm mới hoặc cập nhật hồ sơ mỏ & chọn nhanh Xã mới / Huyện cũ',
        detail:
          'Nhấn "+ Thêm mỏ mới" hoặc nút "Sửa" trên từng dòng. Tại 2 ô "Địa bàn theo xã (mới)" và "Huyện, thị xã cũ", bấm vào ô để mở danh sách chọn sẵn hoặc gõ từ khóa để lọc gợi ý tự động, đảm bảo chuẩn hóa dữ liệu địa danh.',
      },
      {
        title: 'Quản lý danh mục Loại khoáng sản & Nhập/Xuất Excel chuẩn mẫu',
        detail:
          'Nhấn "Loại khoáng sản" để bổ sung hoặc chỉnh sửa danh mục khoáng sản; dùng "Nhập Excel mẫu" để đồng bộ bảng tổng hợp và "Xuất Excel" để xuất đúng tập hồ sơ đang lọc.',
      },
    );
  }

  if (canUndoOrDelete) {
    steps.push({
      title: 'Hoàn tác lịch sử chỉnh sửa (Undo) & Xóa mềm hồ sơ mỏ (Thẩm quyền Trưởng phòng)',
      detail:
        'Mỗi lần cập nhật mỏ đều lưu lịch sử thay đổi. Trưởng phòng có quyền nhấn "Hoàn tác" để khôi phục từng bước về phiên bản trước đó (hỗ trợ hoàn tác liên tiếp nhiều bước) hoặc "Xóa mềm" các hồ sơ nhập nhầm mà không làm mất vết kiểm toán.',
    });
  }

  return {
    id: 'mines',
    icon: 'mines',
    category: 'Cơ sở dữ liệu chuyên ngành',
    title: canUndoOrDelete
      ? 'Quản trị CSDL Mỏ khoáng sản dùng chung (Kèm Hoàn tác & Xóa mềm)'
      : canEdit
        ? 'Tra cứu, thêm mới và cập nhật CSDL Mỏ khoáng sản dùng chung'
        : 'Tra cứu & giám sát CSDL Mỏ khoáng sản toàn tỉnh',
    summary: canEdit
      ? 'Cơ sở dữ liệu chuẩn hóa theo mẫu Tổng hợp danh sách các mỏ (Xã mới – Huyện cũ – Diện tích – Trữ lượng – Công suất – Cơ chế 66.4 – Cảnh báo thời hạn giấy phép).'
      : 'Tra cứu toàn bộ danh sách mỏ khoáng sản, thống kê diện tích, trữ lượng, công suất dự kiến và danh sách giấy phép sắp hết hạn/đã hết hạn.',
    regulationRef: 'Điều 14.2 Quy chế',
    targetHref: '/mines',
    targetLabel: 'Mở CSDL Mỏ khoáng sản',
    steps,
    cautions: !canEdit
      ? ['Tài khoản của bạn ở chế độ chỉ xem và xuất báo cáo tra cứu, không chỉnh sửa trực tiếp bản ghi mỏ.']
      : !canUndoOrDelete
        ? [
            'Mọi chỉnh sửa đều được lưu lịch sử phiên bản kèm tên người sửa. Chỉ Trưởng phòng mới có quyền Hoàn tác phiên bản cũ hoặc Xóa mềm hồ sơ mỏ.',
          ]
        : undefined,
    screenshots: [
      {
        src: '/guide/mines.webp',
        alt: 'Màn hình CSDL Mỏ khoáng sản',
        caption:
          'CSDL Mỏ khoáng sản với thẻ phân nhóm, thống kê diện tích/trữ lượng/cảnh báo giấy phép và bộ lọc đa tiêu chí.',
      },
    ],
  };
}

function buildSchedulesSection(
  canEditOwn: boolean,
  canApprove: boolean,
  badge?: string,
): GuideSection {
  const steps: GuideStep[] = [
    {
      title: 'Theo dõi bảng Lịch công tác tuần đủ 7 ngày (Thứ 2 – Chủ nhật)',
      detail:
        'Bảng lịch hiển thị toàn bộ cán bộ trong Phòng theo từng ngày trong tuần. Cột ngày hiện tại (Hôm nay) được tô nổi bật để dễ theo dõi; trong cùng một ô ngày, công việc có giờ bắt đầu sớm hơn sẽ tự động xếp lên trước.',
    },
  ];

  if (canEditOwn) {
    steps.push({
      title: 'Đăng ký lịch tuần cá nhân trước 16h30 Thứ Sáu hằng tuần',
      detail:
        'Nhấn "+ Đăng ký lịch", chọn Ngày, nhập Giờ bắt đầu (ví dụ 08:00), Nội dung công tác và Địa điểm. Hệ thống hiển thị thanh nhắc những cán bộ chưa đăng ký lịch để kịp phục vụ giao ban sáng Thứ Hai (Điều 13.1, 13.2).',
    });
  }

  if (canApprove) {
    steps.push({
      title: 'Phê duyệt lịch tuần toàn Phòng & kiểm soát phát sinh sau duyệt',
      detail:
        'Sau khi rà soát lịch đăng ký của các cán bộ, nhấn "Duyệt lịch tuần" để chốt lịch chính thức phục vụ giao ban sáng Thứ Hai. Nếu cán bộ sửa hoặc bổ sung lịch sau thời điểm đã duyệt, mục lịch sẽ tự động gắn nhãn "MỚI" và thông báo ngay cho Trưởng phòng.',
    });
  }

  steps.push({
    title: 'In / Xuất PDF Lịch công tác tuần',
    detail:
      'Nhấn nút "PDF" để in hoặc lưu bản Lịch công tác tuần sạch đẹp phục vụ cuộc họp giao ban đầu tuần.',
  });

  return {
    id: 'schedules',
    icon: 'schedules',
    category: 'Điều phối & Giao ban',
    title: canApprove
      ? 'Lịch công tác tuần & Phê duyệt lịch giao ban Thứ Hai'
      : canEditOwn
        ? 'Đăng ký & theo dõi Lịch công tác tuần (Trước 16h30 Thứ Sáu)'
        : 'Xem Lịch công tác tuần toàn Phòng',
    summary:
      'Quản lý lịch công tác 7 ngày của toàn Phòng phục vụ giao ban sáng Thứ Hai, sắp xếp theo giờ bắt đầu và tự động đánh dấu lịch phát sinh sau duyệt.',
    regulationRef: 'Điều 13.1, Điều 13.2 Quy chế',
    badge,
    targetHref: '/schedules',
    targetLabel: 'Mở Lịch công tác tuần',
    steps,
    cautions:
      canEditOwn && !canApprove
        ? [
            'Mọi chỉnh sửa lịch sau khi Trưởng phòng đã chốt duyệt sẽ tự động gắn nhãn "MỚI" và gửi thông báo tới Trưởng phòng để nắm tình hình.',
          ]
        : undefined,
    screenshots: [
      {
        src: '/guide/schedules.webp',
        alt: 'Màn hình Lịch công tác tuần',
        caption:
          'Bảng Lịch công tác tuần đủ 7 ngày, tự động tô sáng cột "Hôm nay", sắp xếp theo giờ bắt đầu và thanh nhắc hạn 16h30 Thứ Sáu.',
      },
    ],
  };
}

function buildTthcSection(isReadOnly: boolean, isTeamScoped: boolean): GuideSection {
  return {
    id: 'tthc',
    icon: 'tthc',
    category: 'Thủ tục hành chính',
    title: isReadOnly
      ? 'Giám sát tiến độ Hồ sơ TTHC toàn Phòng'
      : isTeamScoped
        ? 'Theo dõi & xử lý Hồ sơ TTHC được giao'
        : 'Quản lý Hồ sơ TTHC & Cảnh báo hạn giải quyết',
    summary:
      'Theo dõi riêng các hồ sơ Thủ tục hành chính theo từng bước thẩm định, đếm ngược số ngày làm việc (tự trừ ngày nghỉ lễ) để ngăn ngừa trễ hẹn với doanh nghiệp.',
    regulationRef: 'Điều 10.1 Quy chế',
    targetHref: '/tthc',
    targetLabel: 'Mở Hồ sơ TTHC',
    steps: [
      {
        title: 'Theo dõi thanh tiến độ từng bước & số ngày làm việc còn lại',
        detail:
          'Mỗi hồ sơ TTHC hiển thị mã nhiệm vụ, loại thủ tục, tên doanh nghiệp, cán bộ chủ trì và số ngày làm việc còn lại trước hạn trả kết quả.',
      },
      {
        title: 'Lọc hồ sơ sắp hết hạn hoặc đang tạm dừng bổ sung hồ sơ',
        detail:
          'Sử dụng bộ lọc trạng thái để ưu tiên xử lý các hồ sơ còn <= 03 ngày làm việc hoặc rà soát các hồ sơ đang tạm dừng chờ doanh nghiệp hoàn thiện thành phần hồ sơ.',
      },
      ...(!isReadOnly
        ? [
            {
              title: 'Cập nhật bước thẩm định hoặc tạm dừng đúng quy định',
              detail:
                'Mở chi tiết hồ sơ để đánh dấu hoàn thành các đầu mục checklist, cập nhật tiến độ % hoặc nhập lý do tạm dừng (hệ thống tự động lưu vết thời gian tạm dừng).',
            },
          ]
        : []),
    ],
    screenshots: [
      {
        src: '/guide/tthc.webp',
        alt: 'Màn hình Hồ sơ TTHC',
        caption:
          'Màn hình theo dõi Hồ sơ TTHC tách biệt với nhiệm vụ hành chính, hiển thị tiến độ và hạn giải quyết rõ ràng.',
      },
    ],
  };
}

function buildQuickUpdateSection(): GuideSection {
  return {
    id: 'quick-update',
    icon: 'quickUpdate',
    category: 'Báo cáo tiến độ hằng ngày',
    title: 'Cập nhật nhanh tiến độ hằng ngày (Trước 16h30)',
    summary:
      'Chấm công tiến độ trong 30 giây mỗi chiều theo nguyên tắc 3 màu Xanh – Vàng – Đỏ giúp bản thân kiểm soát việc tồn và giúp Lãnh đạo nắm sát tình hình hằng ngày.',
    regulationRef: 'Điều 12.1 Quy chế',
    targetHref: '/quick-update',
    targetLabel: 'Mở Cập nhật nhanh 16h30',
    diagram: 'quick_update_3_colors',
    steps: [
      {
        title: 'Nhận diện ngay trạng thái cập nhật qua 3 màu trực quan',
        detail:
          'Màu Xanh: đã cập nhật tiến độ trong ngày hôm nay; Màu Vàng: chưa cập nhật trong ngày hôm nay; Màu Đỏ: đã sang ngày làm việc tiếp theo nhưng vẫn chưa cập nhật tiến độ.',
      },
      {
        title: 'Kéo thanh tiến độ %, ghi ngắn gọn kết quả và nhấn Lưu',
        detail:
          'Trên từng thẻ nhiệm vụ đang chủ trì, kéo thanh trượt phần trăm hoàn thành, nhập ngắn gọn nội dung công việc đã làm trong ngày. Nếu gặp khó khăn, tích chọn "Có vướng mắc" để cảnh báo nổi bật lên Bảng điều hành của Lãnh đạo Phòng.',
      },
      {
        title: 'Lưu lại trước mốc 16h30 hằng ngày',
        detail:
          'Nhấn nút "Lưu" trên từng thẻ. Thẻ lập tức chuyển sang viền Xanh lá và ghi nhận thời điểm cập nhật vào lịch sử công việc.',
      },
    ],
    highlights: [
      'Cán bộ tích chọn "Có vướng mắc" sẽ đẩy ngay thẻ cảnh báo lên khu vực "Cần Lãnh đạo phòng xử lý ngay" trên Bảng điều hành để được tháo gỡ kịp thời.',
    ],
    screenshots: [
      {
        src: '/guide/quick-update.webp',
        alt: 'Màn hình Cập nhật nhanh tiến độ 16h30',
        caption:
          'Màn hình Cập nhật nhanh 16h30 hiển thị số đếm 3 màu (Xanh/Vàng/Đỏ), thanh kéo % tiến độ, ô ghi chú nhanh và cờ vướng mắc.',
      },
    ],
  };
}

function buildMyTasksSection(canSelfCreate: boolean): GuideSection {
  return {
    id: 'my-tasks',
    icon: 'myTasks',
    category: 'Thực thi nhiệm vụ',
    title: 'Quản lý "Việc của tôi" (Phân tách Chủ trì & Phối hợp)',
    summary:
      'Tập trung toàn bộ công việc liên quan trực tiếp đến cá nhân theo 3 nhóm rạch ròi: Chủ trì đang xử lý, Phối hợp đang xử lý và Đã hoàn thành.',
    regulationRef: 'Điều 8.1, Điều 8.2, Điều 9.3 Quy chế',
    targetHref: '/my-tasks',
    targetLabel: 'Mở Việc của tôi',
    steps: [
      {
        title: 'Phân biệt rõ trách nhiệm giữa "Chủ trì" và "Phối hợp"',
        detail:
          'Tab "Chủ trì đang xử lý" gồm các nhiệm vụ bạn chịu trách nhiệm chính (được phép cập nhật %, checklist và bấm Báo cáo hoàn thành). Tab "Phối hợp đang xử lý" gồm các việc bạn tham gia phối hợp góp ý; khi nhiệm vụ đã hoàn thành sẽ tự động chuyển sang mục "Đã hoàn thành".',
      },
      {
        title: 'Mở chi tiết nhiệm vụ để đánh dấu Checklist & trao đổi',
        detail:
          'Nhấn vào bất kỳ thẻ nhiệm vụ nào để mở bảng chi tiết bên phải: tích hoàn thành từng bước checklist, ghi trao đổi công việc và theo dõi ý kiến phối hợp/chỉ đạo từ Tổ trưởng, Lãnh đạo Phòng và Lãnh đạo Sở.',
      },
      ...(canSelfCreate
        ? [
            {
              title: 'Tự thêm nhiệm vụ phát sinh cho bản thân (Điều 9.3)',
              detail:
                'Với công việc phát sinh đột xuất theo phân công chuyên môn, bạn có thể nhấn "+ Tạo nhiệm vụ" để tự ghi nhận vào hệ thống (người chủ trì mặc định là chính bạn) nhằm đảm bảo đầy đủ dữ liệu đánh giá cuối năm.',
            },
          ]
        : []),
    ],
    cautions: [
      'Với nhiệm vụ do cấp trên giao, người thực hiện không được tự ý gia hạn "Hạn hoàn thành" hoặc chuyển sang Tổ công tác khác.',
      'Người phối hợp không được bấm Báo cáo hoàn thành thay cho Người chủ trì (Điều 8.1, Điều 11.1).',
    ],
    screenshots: [
      {
        src: '/guide/my-tasks.webp',
        alt: 'Màn hình Việc của tôi',
        caption:
          'Màn hình Việc của tôi phân tách minh bạch 3 tab: Chủ trì đang xử lý, Phối hợp đang xử lý và Đã hoàn thành.',
      },
    ],
  };
}

function buildReportsSection(
  scope: 'ROOM' | 'SELF_ONLY',
  includeDelegationsInfo: boolean,
): GuideSection {
  const steps: GuideStep[] = [
    {
      title:
        scope === 'ROOM'
          ? 'Xem tổng hợp hiệu suất toàn Phòng và từng công chức'
          : 'Theo dõi kết quả thực hiện nhiệm vụ cá nhân',
      detail:
        scope === 'ROOM'
          ? 'Theo dõi tỷ lệ hoàn thành đúng hạn, số việc trễ hạn, điểm chất lượng bình quân (1–5 sao) và khối lượng công việc của từng cán bộ trong kỳ báo cáo.'
          : 'Xem tổng số nhiệm vụ đã hoàn thành, tỷ lệ đúng hạn và điểm chất lượng bình quân (1–5 sao) do Trưởng phòng đánh giá trong kỳ.',
    },
    {
      title: 'Quy chuẩn chức danh trong Tab Báo cáo đánh giá cuối năm',
      detail:
        'Bảng Báo cáo đánh giá cuối năm chuẩn hóa đúng 03 chức danh hành chính theo Quy chế: Trưởng phòng, Phó trưởng phòng và Chuyên viên (không hiển thị chức danh Tổ trưởng vì Tổ trưởng là phân công kiêm nhiệm theo Tổ công tác).',
    },
    {
      title: 'Xuất bảng tổng hợp Excel phục vụ họp giao ban và bình xét thi đua',
      detail:
        'Nhấn nút "Xuất Excel" để tải bảng số liệu chuẩn định dạng, đảm bảo an toàn công thức và sẵn sàng đính kèm hồ sơ đánh giá cuối năm.',
    },
  ];

  const screenshots: GuideScreenshot[] = [
    {
      src: '/guide/reports.webp',
      alt: 'Màn hình Báo cáo và Đánh giá',
      caption:
        'Báo cáo & Đánh giá tổng hợp tỷ lệ hoàn thành đúng hạn, điểm chất lượng 1–5 sao và chuẩn hóa 3 chức danh hành chính.',
    },
  ];

  if (includeDelegationsInfo) {
    steps.push({
      title: 'Theo dõi lịch sử Ủy quyền điều hành (Điều 5.7)',
      detail:
        'Mở mục "Ủy quyền điều hành" để nắm rõ thời điểm Trưởng phòng đi công tác và Phó Trưởng phòng nào đang được ủy quyền điều hành tạm thời cùng phạm vi quyền cụ thể.',
    });
    screenshots.push({
      src: '/guide/delegations.webp',
      alt: 'Màn hình Ủy quyền điều hành',
      caption:
        'Theo dõi minh bạch lịch sử và trạng thái các quyết định Ủy quyền điều hành theo Điều 5.7.',
    });
  }

  return {
    id: 'reports',
    icon: 'reports',
    category: 'Báo cáo & Thi đua',
    title: includeDelegationsInfo
      ? 'Báo cáo, Đánh giá cuối năm & Theo dõi Ủy quyền'
      : scope === 'ROOM'
        ? 'Báo cáo tổng hợp & Đánh giá cuối năm toàn Phòng'
        : 'Báo cáo hiệu suất & Đánh giá cuối năm cá nhân',
    summary:
      scope === 'ROOM'
        ? 'Tổng hợp số liệu hoàn thành đúng hạn, điểm chất lượng 1–5 sao toàn Phòng và xuất báo cáo phục vụ bình xét thi đua cuối năm.'
        : 'Theo dõi kết quả hoàn thành nhiệm vụ, tỷ lệ đúng hạn và điểm đánh giá chất lượng của bản thân theo từng kỳ.',
    regulationRef: 'Điều 12.2, Điều 12.3 Quy chế',
    targetHref: '/reports',
    targetLabel: 'Mở Báo cáo & Đánh giá',
    steps,
    screenshots,
  };
}

function buildTeamLeaderSection(
  isPP: boolean,
  badge?: string,
): GuideSection {
  return {
    id: 'team-leader-ops',
    icon: 'teams',
    category: 'Điều hành Tổ công tác',
    title: 'Điều hành Tổ công tác, Phân công trong Tổ & Duyệt Cấp 1 (Tổ trưởng)',
    summary: isPP
      ? 'Áp dụng cho Tổ công tác bạn được Trưởng phòng giao kiêm nhiệm Tổ trưởng: điều phối thành viên, giao việc trong Tổ và xác nhận hoàn thành Cấp 1.'
      : 'Quản lý danh sách thành viên, cập nhật thông tin Tổ, phân công công việc trong Tổ và thực hiện kiểm soát – duyệt hoàn thành Cấp 1 trước khi trình Trưởng phòng.',
    regulationRef: 'Điều 7.2, Điều 7.4, Điều 11.2 Quy chế',
    badge: badge ?? 'Phạm vi Tổ phụ trách',
    targetHref: '/teams',
    targetLabel: 'Mở Tổ công tác',
    diagram: 'approval_2_level',
    steps: [
      {
        title: 'Chỉnh sửa thông tin và quản lý thành viên trong Tổ phụ trách',
        detail:
          'Tại màn hình "Tổ công tác", mở đúng Tổ bạn làm Tổ trưởng để cập nhật mô tả nhiệm vụ trọng tâm và điều chỉnh danh sách thành viên tham gia Tổ (không thay đổi chức danh Tổ trưởng).',
      },
      {
        title: 'Giao nhiệm vụ trong phạm vi thành viên của Tổ',
        detail:
          'Nhấn "+ Tạo nhiệm vụ", chọn Tổ công tác bạn phụ trách, chỉ định Người chủ trì thuộc danh sách thành viên Tổ, chọn Người phối hợp (nếu cần), nhập Hạn hoàn thành và Checklist các bước thực hiện.',
      },
      {
        title: 'Ghi ý kiến phối hợp / kiểm soát 24h',
        detail:
          'Mở chi tiết các nhiệm vụ thuộc Tổ để theo dõi tiến độ hằng ngày và gửi "Ý kiến phối hợp / kiểm soát" trực tiếp vào luồng trao đổi.',
      },
      {
        title: 'Xác nhận Cấp 1 (Chờ TT duyệt → Chờ TP duyệt) hoặc Trả lại xử lý',
        detail:
          'Khi chuyên viên trong Tổ đã báo cáo hoàn thành kèm số văn bản eOffice, nhiệm vụ chuyển sang trạng thái "Chờ TT duyệt". Bạn rà soát nội dung rồi chọn "Xác nhận trình Trưởng phòng" (chuyển sang "Chờ TP duyệt") hoặc chọn "Trả lại xử lý" kèm lý do cụ thể.',
      },
    ],
    cautions: [
      'Tổ trưởng chỉ được giao việc và chỉnh sửa trong đúng Tổ mình phụ trách; không được can thiệp Tổ khác hoặc tự thay đổi chức danh Tổ trưởng.',
      'Sau khi Tổ trưởng xác nhận Cấp 1, nhiệm vụ vẫn cần Trưởng phòng xác nhận Cấp 2 và chấm điểm 1–5 sao mới chính thức Hoàn thành.',
    ],
    screenshots: [
      {
        src: '/guide/teams.webp',
        alt: 'Màn hình Tổ công tác',
        caption:
          'Màn hình Tổ công tác hiển thị cơ cấu thành viên, Tổ trưởng phụ trách và tỷ lệ hoàn thành công việc của Tổ.',
      },
      {
        src: '/guide/task-detail.webp',
        alt: 'Bảng chi tiết nhiệm vụ và duyệt hoàn thành',
        caption:
          'Bảng chi tiết nhiệm vụ hiển thị checklist, số văn bản kết quả trên eOffice, luồng trao đổi và nút Xác nhận / Trả lại.',
      },
    ],
  };
}

/**
 * Dynamically builds the complete, strictly role-scoped User Guide for the signed-in user.
 * Guarantees that each account ONLY sees instructions matching its effective role,
 * active delegation scope (Điều 5.7), led teams, and explicit permission overrides.
 */
export function buildRoleGuide(user: ApiUser): GuideRoleProfile {
  const role = user.effectiveRole;
  const isTP = user.systemRole === 'TP';
  const isPP = user.systemRole === 'PP';
  const isLDS = user.systemRole === 'LDS';
  const isAdmin = user.systemRole === 'ADMIN';
  const isTeamLeader = user.ledTeamIds.length > 0;
  const del = isPP ? user.activeDelegation : null;

  const canAssignAny = canDo(user, 'assign_any').allowed;
  const canImportEoffice = canDo(user, 'import_eoffice').allowed;
  const canApproveTp = canDo(user, 'approve_tp').allowed;
  const canApproveSchedule = canDo(user, 'approve_schedule').allowed;
  const canAdminSystem = canDo(user, 'admin_system').allowed;
  const canEditMine = canDo(user, 'edit_mine').allowed;
  const canUndoMine = canDo(user, 'undo_mine').allowed;
  const canDeleteMine = canDo(user, 'delete_mine').allowed;
  const canSelfCreate = canDo(user, 'self_create_task').allowed;
  const canEditOwnSchedule = canDo(user, 'edit_own_schedule').allowed;

  // =========================================================================
  // 1. LÃNH ĐẠO SỞ (LDS) — Điều 15 (Strictly Read-Only + Directive Comments)
  // =========================================================================
  if (isLDS) {
    return {
      effectiveRole: 'LDS',
      roleTitle: 'Lãnh đạo Sở (Giám sát & Chỉ đạo)',
      roleSubtitle:
        'Tài liệu hướng dẫn riêng cho tài khoản Lãnh đạo Sở theo Điều 15 Quy chế làm việc.',
      regulationBase: 'Điều 15 Quy chế làm việc Phòng ĐCKS',
      scopeSummary:
        'Xem tổng hợp toàn diện 100% hoạt động của Phòng Địa chất và Khoáng sản và ghi Ý kiến chỉ đạo trực tiếp trên từng nhiệm vụ.',
      allowedPowers: [
        'Xem Bảng điều hành, toàn bộ Danh sách nhiệm vụ và tiến độ 7 màu toàn Phòng.',
        'Ghi "Ý kiến chỉ đạo Lãnh đạo Sở" trực tiếp trong bảng chi tiết nhiệm vụ (gửi thông báo tức thì tới Trưởng phòng và cán bộ chủ trì).',
        'Theo dõi Hồ sơ TTHC, cơ cấu 06 Tổ công tác, Lịch công tác tuần và CSDL Mỏ khoáng sản toàn tỉnh.',
        'Xem Báo cáo tổng hợp, Đánh giá cuối năm và lịch sử Ủy quyền điều hành của Phòng.',
      ],
      strictLimits: [
        'Chế độ chỉ xem và chỉ đạo theo Điều 15: không trực tiếp tạo/giao nhiệm vụ, không chỉnh sửa tiến độ hay checklist thay Phòng.',
        'Không duyệt hoàn thành nhiệm vụ, không đăng ký/duyệt Lịch công tác tuần, không chỉnh sửa CSDL Mỏ khoáng sản.',
        'Không truy cập phân hệ Quản trị người dùng và Nhật ký hệ thống kỹ thuật.',
      ],
      sections: [
        {
          id: 'lds-dashboard',
          icon: 'dashboard',
          category: 'Tổng quan toàn Phòng',
          title: 'Theo dõi Bảng điều hành tổng hợp toàn Phòng',
          summary:
            'Nắm bắt tức thì bức tranh toàn cảnh của Phòng Địa chất và Khoáng sản ngay sau khi đăng nhập: số việc đang xử lý, sắp hạn/quá hạn, vướng mắc nổi bật và tiến độ các Tổ công tác.',
          regulationRef: 'Điều 15 Quy chế',
          targetHref: '/',
          targetLabel: 'Mở Bảng điều hành',
          steps: [
            {
              title: 'Xem 4 chỉ số tổng hợp đầu trang',
              detail:
                'Theo dõi nhanh tổng số nhiệm vụ Đang xử lý, Đã hoàn thành lũy kế, Sắp & Quá hạn và Chờ xác nhận hoàn thành của toàn Phòng.',
            },
            {
              title: 'Rà soát khu vực cảnh báo vướng mắc & giấy phép mỏ',
              detail:
                'Khu vực cảnh báo nổi bật hiển thị các nhiệm vụ có vướng mắc cần tháo gỡ, nhiệm vụ sát hạn và số lượng mỏ khoáng sản sắp hết hạn/đã hết hạn giấy phép.',
            },
            {
              title: 'Đánh giá nhanh tiến độ từng Tổ công tác & lịch tuần',
              detail:
                'Phần dưới màn hình hiển thị tỷ lệ hoàn thành của từng Tổ công tác, biểu đồ phân bổ nhiệm vụ và lịch công tác tuần hiện tại.',
            },
          ],
          screenshots: [
            {
              src: '/guide/dashboard.webp',
              alt: 'Bảng điều hành tổng hợp toàn Phòng',
              caption:
                'Bảng điều hành tổng hợp 4 nhóm chỉ số trọng tâm, cảnh báo vướng mắc, tiến độ Tổ công tác và lịch tuần.',
            },
          ],
        },
        {
          id: 'lds-tasks-directive',
          icon: 'tasks',
          category: 'Giám sát & Chỉ đạo',
          title: 'Tra cứu Danh sách nhiệm vụ & Ghi Ý kiến chỉ đạo Lãnh đạo Sở',
          summary:
            'Lọc nhanh nhiệm vụ theo từng chuyên viên, theo Tổ công tác hoặc 7 trạng thái màu; mở chi tiết để gửi Ý kiến chỉ đạo trực tiếp xuống Phòng.',
          regulationRef: 'Điều 15 Quy chế',
          targetHref: '/tasks',
          targetLabel: 'Mở Danh sách nhiệm vụ',
          diagram: 'status_7_colors',
          steps: [
            {
              title: 'Lọc nhanh 1-click theo 7 trạng thái màu hoặc theo từng cán bộ',
              detail:
                'Nhấn vào các nút trạng thái phía trên (Trong hạn, Sắp hạn, Quá hạn, Tạm dừng, Chờ TT duyệt, Chờ TP duyệt, Hoàn thành) hoặc chọn tên chuyên viên ở cột trái để lọc tức thì.',
            },
            {
              title: 'Mở chi tiết nhiệm vụ và kiểm tra số văn bản eOffice',
              detail:
                'Nhấn vào một dòng nhiệm vụ để mở ngăn chi tiết bên phải, xem rõ Người chủ trì, Người phối hợp, Checklist thực hiện và Số văn bản kết quả trên eOffice.',
            },
            {
              title: 'Gửi "Ý kiến chỉ đạo Lãnh đạo Sở"',
              detail:
                'Tại mục "Trao đổi, Ý kiến phối hợp 24h & Chỉ đạo" ở cuối ngăn chi tiết, nhập nội dung chỉ đạo và nhấn "Gửi". Ý kiến chỉ đạo được đánh dấu nổi bật và thông báo ngay đến Trưởng phòng cùng cán bộ chủ trì.',
            },
          ],
          screenshots: [
            {
              src: '/guide/tasks.webp',
              alt: 'Màn hình Danh sách nhiệm vụ toàn phòng',
              caption:
                'Danh sách nhiệm vụ toàn Phòng với cột lọc theo Chuyên viên bên trái và thanh lọc 7 trạng thái 1-click.',
            },
            {
              src: '/guide/task-detail.webp',
              alt: 'Chi tiết nhiệm vụ và ô ghi ý kiến chỉ đạo',
              caption:
                'Ngăn chi tiết nhiệm vụ hiển thị tiến độ, checklist, văn bản eOffice và khung gửi Ý kiến chỉ đạo.',
            },
          ],
        },
        buildTthcSection(true, false),
        {
          id: 'lds-teams',
          icon: 'teams',
          category: 'Tổ chức & Nhân sự',
          title: 'Theo dõi hoạt động các Tổ công tác chuyên môn',
          summary:
            'Nắm rõ phân công Tổ trưởng, thành viên và khối lượng nhiệm vụ đang thực hiện của từng Tổ công tác trong Phòng.',
          regulationRef: 'Điều 7.1, Điều 15 Quy chế',
          targetHref: '/teams',
          targetLabel: 'Mở Tổ công tác',
          steps: [
            {
              title: 'Xem cơ cấu phân công từng Tổ công tác',
              detail:
                'Mỗi thẻ Tổ công tác hiển thị tên Tổ, lĩnh vực phụ trách, Tổ trưởng điều hành, danh sách thành viên và số lượng nhiệm vụ đang thực hiện/hoàn thành.',
            },
          ],
          screenshots: [
            {
              src: '/guide/teams.webp',
              alt: 'Màn hình Tổ công tác',
              caption:
                'Tổng quan các Tổ công tác, Tổ trưởng phụ trách, thành viên và tiến độ thực hiện nhiệm vụ.',
            },
          ],
        },
        buildSchedulesSection(false, false),
        buildMinesSection(false, false),
        buildReportsSection('ROOM', true),
        buildSharedAccountSection(user, true),
      ],
    };
  }

  // =========================================================================
  // 2. QUẢN TRỊ HỆ THỐNG (ADMIN) — Phụ lục I.1đ (Separation of Duties)
  // =========================================================================
  if (isAdmin) {
    const sections: GuideSection[] = [
      {
        id: 'admin-dashboard',
        icon: 'dashboard',
        category: 'Giám sát hệ thống',
        title: 'Tổng quan trạng thái vận hành trên Bảng điều hành',
        summary:
          'Kiểm tra nhanh tình trạng đồng bộ dữ liệu, lưu lượng nhiệm vụ đang hoạt động và cảnh báo tổng quan toàn hệ thống.',
        regulationRef: 'Phụ lục I.1đ Quy chế',
        targetHref: '/',
        targetLabel: 'Mở Bảng điều hành',
        steps: [
          {
            title: 'Theo dõi tình trạng dữ liệu tổng thể của Phòng',
            detail:
              'Bảng điều hành phản ánh trực tiếp số lượng nhiệm vụ, tiến độ các Tổ công tác và trạng thái CSDL Mỏ giúp Quản trị viên kịp thời kiểm tra khi có phản ánh về dữ liệu hoặc hiệu năng.',
          },
        ],
        screenshots: [
          {
            src: '/guide/dashboard.webp',
            alt: 'Bảng điều hành hệ thống',
            caption:
              'Bảng điều hành tổng hợp giúp kiểm tra nhanh dữ liệu vận hành toàn hệ thống.',
          },
        ],
      },
      buildAdminUsersSection(),
      {
        id: 'admin-notifications',
        icon: 'notifications',
        category: 'Vận hành & Cảnh báo',
        title: 'Giám sát Thông báo, Hàng đợi Email (Resend) & Nhắc việc tự động',
        summary:
          'Kiểm tra trạng thái hàng đợi gửi email nhắc việc hằng ngày, xử lý gửi lại các email lỗi và theo dõi cảnh báo hệ thống.',
        regulationRef: 'Phụ lục I.1đ Quy chế',
        targetHref: '/notifications',
        targetLabel: 'Mở Thông báo & Nhắc việc',
        steps: [
          {
            title: 'Theo dõi danh sách thông báo nội bộ & hàng đợi Email',
            detail:
              'Chuyển sang tab hàng đợi Email để kiểm tra trạng thái gửi thư qua tên miền đã xác minh (`dcks.io.vn`): Đã gửi (SENT), Đang chờ (PENDING) hoặc Lỗi (FAILED).',
          },
          {
            title: 'Chủ động kích hoạt gửi/kiểm thử email khi cần thiết',
            detail:
              'Khi cần xác minh kết nối SMTP/Resend hoặc xử lý hàng đợi tồn đọng, sử dụng nút kiểm tra/gửi hàng đợi để đảm bảo các thông báo nhắc sắp hạn và quá hạn tới đúng hộp thư công vụ.',
          },
        ],
        screenshots: [
          {
            src: '/guide/notifications.webp',
            alt: 'Màn hình Thông báo và Hàng đợi Email',
            caption:
              'Trung tâm Thông báo & Nhắc việc kết hợp theo dõi trạng thái hàng đợi gửi email tự động.',
          },
        ],
      },
      buildAuditSection(),
      {
        id: 'admin-reference',
        icon: 'delegations',
        category: 'Theo dõi danh mục & Ủy quyền',
        title: 'Theo dõi Hồ sơ TTHC, CSDL Mỏ & Trạng thái Ủy quyền',
        summary:
          'Tra cứu các danh mục nghiệp vụ và trạng thái Ủy quyền điều hành để hỗ trợ kỹ thuật khi cán bộ cần kiểm tra quyền truy cập.',
        targetHref: '/delegations',
        targetLabel: 'Mở Ủy quyền điều hành',
        steps: [
          {
            title: 'Kiểm tra trạng thái Ủy quyền khi hỗ trợ cán bộ',
            detail:
              'Mở mục "Ủy quyền điều hành" để kiểm tra một Phó Trưởng phòng có đang trong thời gian ủy quyền hợp lệ hay đã hết hạn/bị thu hồi theo Điều 5.7.',
          },
          {
            title: 'Tra cứu Hồ sơ TTHC & CSDL Mỏ khoáng sản ở chế độ chỉ đọc',
            detail:
              'Hỗ trợ kiểm tra cấu trúc danh mục thủ tục hành chính và đối soát số lượng bản ghi trên CSDL Mỏ khoáng sản khi cần sao lưu hoặc xử lý sự cố.',
          },
        ],
        screenshots: [
          {
            src: '/guide/delegations.webp',
            alt: 'Màn hình Ủy quyền điều hành',
            caption:
              'Theo dõi trạng thái ủy quyền đang hiệu lực để đối chiếu nhanh khi hỗ trợ phân quyền cho lãnh đạo Phòng.',
          },
        ],
      },
    ];

    if (canImportEoffice) {
      sections.push(buildEofficeSection('Phân quyền chi tiết'));
    }
    sections.push(buildSharedAccountSection(user, false));

    return {
      effectiveRole: 'ADMIN',
      roleTitle: 'Quản trị hệ thống (CNTT)',
      roleSubtitle:
        'Tài liệu hướng dẫn dành riêng cho Quản trị viên hệ thống theo nguyên tắc phân tách nhiệm vụ Phụ lục I.1đ.',
      regulationBase: 'Phụ lục I.1đ Quy chế làm việc Phòng ĐCKS',
      scopeSummary:
        'Quản trị tài khoản người dùng, phân quyền chi tiết, giám sát hàng đợi Email/Thông báo và tra cứu Nhật ký hệ thống bất biến.',
      allowedPowers: [
        'Tạo mới, cập nhật thông tin, đặt lại mật khẩu và khóa/mở khóa tài khoản cán bộ (trừ tài khoản Trưởng phòng).',
        'Cấu hình phân quyền chi tiết theo từng mã thao tác (Permission Overrides).',
        'Giám sát trung tâm Thông báo, hàng đợi gửi Email nhắc việc tự động qua Resend.',
        'Tra cứu đầy đủ Nhật ký hệ thống bất biến (AuditLog M01) gồm cả các cảnh báo vượt thẩm quyền (HTTP 403).',
      ],
      strictLimits: [
        'Nguyên tắc phân tách nhiệm vụ: Quản trị viên CNTT không trực tiếp giao việc toàn Phòng, không duyệt hoàn thành nhiệm vụ, không hủy nhiệm vụ và không thiết lập ủy quyền điều hành thay Trưởng phòng.',
        'Không được tự nâng vai trò lên Trưởng phòng (TP) hoặc sửa/khóa tài khoản của Trưởng phòng.',
        'Không thể xóa hay sửa đổi bất kỳ bản ghi nào trong Nhật ký hệ thống bất biến.',
      ],
      sections,
    };
  }

  // =========================================================================
  // 3. TRƯỞNG PHÒNG (TP) — Điều 5 Quy chế (Toàn quyền điều hành Phòng)
  // =========================================================================
  if (isTP) {
    return {
      effectiveRole: 'TP',
      roleTitle: 'Trưởng phòng',
      roleSubtitle:
        'Tài liệu điều hành toàn diện dành cho Trưởng phòng Địa chất và Khoáng sản theo Điều 5 Quy chế làm việc.',
      regulationBase: 'Điều 5, Điều 7, Điều 11, Điều 12, Điều 13, Điều 14 Quy chế',
      scopeSummary:
        'Phụ trách chung và toàn quyền điều hành mọi hoạt động của Phòng: giao việc, nhập eOffice, lập Tổ & chỉ định Tổ trưởng, duyệt Cấp 2 & chấm 1–5 sao, duyệt lịch tuần, quản trị CSDL Mỏ, ủy quyền điều hành và quản trị hệ thống.',
      allowedPowers: [
        'Xem toàn diện 100% nhiệm vụ, Tổ công tác, Hồ sơ TTHC, Lịch tuần, CSDL Mỏ và Báo cáo toàn Phòng.',
        'Giao nhiệm vụ mới (kèm Người chủ trì & nhiều Người phối hợp), nhập hàng loạt từ eOffice (4 bước), hủy nhiệm vụ (khóa mã NV).',
        'Thành lập Tổ công tác mới, chỉnh sửa thành viên và quyền duy nhất chỉ định / thay đổi Tổ trưởng.',
        'Duyệt hoàn thành Cấp 2 (Chờ TP duyệt → Hoàn thành) kèm chấm điểm chất lượng 1–5 sao hoặc trả lại xử lý.',
        'Phê duyệt Lịch công tác tuần toàn Phòng; Hoàn tác phiên bản và Xóa mềm hồ sơ trên CSDL Mỏ khoáng sản.',
        'Thiết lập / thu hồi Ủy quyền điều hành (Điều 5.7) cho Phó Trưởng phòng khi đi công tác; quản trị người dùng & xem Nhật ký bất biến.',
      ],
      strictLimits: [
        'Mọi thao tác duyệt hoàn thành, hủy nhiệm vụ, thay đổi Tổ trưởng, hoàn tác/xóa mỏ và ủy quyền đều được ghi nhận bất biến vào Nhật ký hệ thống.',
        'Khi ủy quyền cho Phó Trưởng phòng theo Điều 5.7, hệ thống luôn khóa các quyền bất khả ủy quyền (không cho phép ủy quyền lại, không đổi Tổ trưởng, không hủy nhiệm vụ).',
      ],
      sections: [
        {
          id: 'tp-dashboard',
          icon: 'dashboard',
          category: 'Điều hành trung tâm',
          title: 'Bảng điều hành tổng hợp toàn Phòng',
          summary:
            'Trung tâm chỉ huy hằng ngày của Trưởng phòng: nắm nhanh 4 chỉ số trọng yếu, xử lý ngay vướng mắc/quá hạn/giấy phép mỏ và bấm tắt vào 3 thao tác thường dùng.',
          regulationRef: 'Điều 5.1 Quy chế',
          targetHref: '/',
          targetLabel: 'Mở Bảng điều hành',
          steps: [
            {
              title: 'Sử dụng 3 nút thao tác nhanh ngay đầu trang',
              detail:
                'Ngay cạnh lời chào đầu ngày có sẵn 3 nút truy cập nhanh: "Nhập eOffice", "Cập nhật 16h30" và "+ Tạo nhiệm vụ" giúp giao việc tức thì mà không cần chuyển nhiều màn hình.',
            },
            {
              title: 'Xử lý khu vực "Cần Lãnh đạo phòng xử lý ngay"',
              detail:
                'Ba thẻ cảnh báo nổi bật hiển thị trực tiếp nhiệm vụ có vướng mắc chuyên viên báo lên, nhiệm vụ sắp/quá hạn và số lượng mỏ khoáng sản sắp hết hạn/đã hết hạn giấy phép (bấm vào để rà soát & giao việc ngay).',
            },
            {
              title: 'Theo dõi tiến độ các Tổ công tác, biểu đồ tròn & lịch tuần',
              detail:
                'Kiểm soát tỷ lệ hoàn thành của từng Tổ công tác, tỷ trọng việc đang xử lý – chờ duyệt – hoàn thành và lịch công tác tuần hiện hành.',
            },
          ],
          screenshots: [
            {
              src: '/guide/dashboard.webp',
              alt: 'Bảng điều hành Trưởng phòng',
              caption:
                'Bảng điều hành Trưởng phòng với 3 nút thao tác nhanh, 4 thẻ KPI, cảnh báo cần xử lý ngay và tiến độ 06 Tổ công tác.',
            },
          ],
        },
        {
          id: 'tp-tasks-assign',
          icon: 'tasks',
          category: 'Giao việc & Kiểm soát',
          title: 'Danh sách nhiệm vụ toàn Phòng, Bộ lọc 1-click & Giao nhiệm vụ mới',
          summary:
            'Quản lý tập trung toàn bộ nhiệm vụ theo 7 màu trạng thái nghiệp vụ, lọc nhanh theo từng chuyên viên và giao việc kèm Người chủ trì – Người phối hợp.',
          regulationRef: 'Điều 5.1, Điều 10.2 Quy chế',
          targetHref: '/tasks',
          targetLabel: 'Mở Danh sách nhiệm vụ',
          diagram: 'status_7_colors',
          steps: [
            {
              title: 'Lọc 1-click theo 7 trạng thái & cột Chuyên viên bên trái',
              detail:
                'Cột "Xem theo Chuyên viên" hiển thị nhanh 3 số đếm (Quá hạn · Sắp hạn · Đang xử lý) bên cạnh từng cán bộ (có nút thu gọn để mở rộng bảng). Thanh tình trạng hiển thị đủ 7 nút 1-click theo đúng thứ tự: Trong hạn, Sắp hạn, Quá hạn, Tạm dừng, Chờ TT duyệt, Chờ TP duyệt, Hoàn thành.',
            },
            {
              title: 'Giao nhiệm vụ mới kèm Người chủ trì và Người phối hợp',
              detail:
                'Nhấn "+ Tạo nhiệm vụ", nhập Tên nhiệm vụ, Loại việc, Mức độ ưu tiên, chọn Tổ công tác (hoặc nhiệm vụ trực tiếp), chọn 01 Người chủ trì và tích chọn nhiều Người phối hợp (nếu có). Để trống Hạn hoàn thành sẽ tự động cộng +07 ngày lịch theo Điều 10.2.',
            },
            {
              title: 'Nhập số văn bản đến eOffice & Checklist các bước',
              detail:
                'Điền Số văn bản đến eOffice, Doanh nghiệp/Đơn vị liên quan và danh sách Checklist (mỗi dòng 01 đầu mục) để cán bộ bám sát tiến độ thực hiện.',
            },
          ],
          screenshots: [
            {
              src: '/guide/tasks.webp',
              alt: 'Danh sách nhiệm vụ toàn phòng',
              caption:
                'Danh sách nhiệm vụ toàn Phòng với cột lọc Chuyên viên có thể thu gọn và 7 nút lọc trạng thái 1-click.',
            },
            {
              src: '/guide/task-modal.webp',
              alt: 'Biểu mẫu Giao nhiệm vụ mới',
              caption:
                'Biểu mẫu Giao nhiệm vụ mới hỗ trợ chọn Tổ công tác, Người chủ trì, nhiều Người phối hợp, hạn xử lý và Checklist.',
            },
          ],
        },
        {
          id: 'tp-approval-2level',
          icon: 'myTasks',
          category: 'Phê duyệt & Đánh giá',
          title: 'Duyệt hoàn thành Cấp 2, Chấm điểm 1–5 sao & Hủy nhiệm vụ',
          summary:
            'Thực hiện chốt hoàn thành nhiệm vụ sau khi Tổ trưởng xác nhận Cấp 1 (hoặc duyệt trực tiếp với nhiệm vụ trực tiếp), chấm điểm chất lượng 1–5 sao làm căn cứ thi đua cuối năm.',
          regulationRef: 'Điều 5.4, Điều 11.2, Điều 12.3 Quy chế',
          targetHref: '/tasks',
          targetLabel: 'Rà soát việc Chờ TP duyệt',
          diagram: 'approval_2_level',
          steps: [
            {
              title: 'Mở nhanh các nhiệm vụ ở trạng thái "Chờ TP duyệt"',
              detail:
                'Bấm nút lọc "Chờ TP duyệt" trên Danh sách nhiệm vụ và chọn từng dòng để mở ngăn chi tiết bên phải.',
            },
            {
              title: 'Đối chiếu Checklist và Số văn bản kết quả trên eOffice',
              detail:
                'Kiểm tra mục "Văn bản kết quả trên eOffice" (số văn bản, ngày ban hành/trình Lãnh đạo Sở) và lịch sử trao đổi, ý kiến phối hợp 24h.',
            },
            {
              title: 'Xác nhận hoàn thành & Chấm điểm 1–5 sao (hoặc Trả lại xử lý)',
              detail:
                'Chọn số sao đánh giá chất lượng (1–5 sao), nhập nhận xét (nếu cần) và nhấn "Xác nhận hoàn thành". Nếu chưa đạt yêu cầu, chọn "Trả lại xử lý" để chuyển về cho chuyên viên hoàn thiện lại.',
            },
            {
              title: 'Hủy nhiệm vụ khi có thay đổi chủ trương (Thẩm quyền riêng của Trưởng phòng)',
              detail:
                'Trường hợp nhiệm vụ không còn hiệu lực hoặc trùng văn bản, Trưởng phòng có quyền "Hủy nhiệm vụ" kèm lý do. Mã nhiệm vụ NV-xxxx được giữ nguyên để lưu vết, không tái sử dụng.',
            },
          ],
          screenshots: [
            {
              src: '/guide/task-detail.webp',
              alt: 'Chi tiết nhiệm vụ và duyệt hoàn thành Cấp 2',
              caption:
                'Ngăn chi tiết nhiệm vụ hiển thị đầy đủ Người chủ trì/phối hợp, Checklist, Số VB eOffice và khu vực trao đổi – duyệt.',
            },
          ],
        },
        buildEofficeSection(),
        buildMyTasksSection(true),
        buildQuickUpdateSection(),
        {
          id: 'tp-teams',
          icon: 'teams',
          category: 'Tổ chức & Nhân sự',
          title: 'Thành lập Tổ công tác, Chỉnh sửa thành viên & Chỉ định Tổ trưởng',
          summary:
            'Quản lý toàn bộ cơ cấu các Tổ công tác thường xuyên và Tổ dự án đột xuất, điều động thành viên và chỉ định/thay đổi Tổ trưởng.',
          regulationRef: 'Điều 5.2, Điều 7.1 Quy chế',
          targetHref: '/teams',
          targetLabel: 'Mở Tổ công tác',
          steps: [
            {
              title: 'Thành lập Tổ công tác mới',
              detail:
                'Nhấn "+ Tạo Tổ công tác", nhập tên Tổ, chọn loại (Tổ thường xuyên / Tổ dự án), mô tả nhiệm vụ trọng tâm, chọn Tổ trưởng phụ trách và danh sách thành viên.',
            },
            {
              title: 'Chỉnh sửa thông tin, thêm/bớt thành viên hoặc thay đổi Tổ trưởng',
              detail:
                'Nhấn "Chỉnh sửa" trên thẻ Tổ để cập nhật danh sách thành viên hoặc chuyển giao vai trò Tổ trưởng. Hệ thống tự động cập nhật ngay phạm vi quyền của Tổ trưởng mới và cũ.',
            },
          ],
          highlights: [
            'Chỉ duy nhất Trưởng phòng có thẩm quyền chỉ định hoặc thay đổi Tổ trưởng (ngay cả khi đang ủy quyền theo Điều 5.7, Phó Trưởng phòng cũng không được đổi Tổ trưởng).',
          ],
          screenshots: [
            {
              src: '/guide/teams.webp',
              alt: 'Quản lý Tổ công tác',
              caption:
                'Màn hình Tổ công tác cho phép tạo mới Tổ, chỉ định Tổ trưởng, cập nhật thành viên và xem tiến độ từng Tổ.',
            },
          ],
        },
        buildTthcSection(false, false),
        buildSchedulesSection(true, true),
        buildMinesSection(true, true),
        buildReportsSection('ROOM', false),
        {
          id: 'tp-delegations',
          icon: 'delegations',
          category: 'Ủy quyền điều hành',
          title: 'Thiết lập & Thu hồi Ủy quyền điều hành (Điều 5.7)',
          summary:
            'Ủy quyền có thời hạn và chọn lọc đúng từng nhóm quyền cho Phó Trưởng phòng khi Trưởng phòng đi công tác, hội họp hoặc nghỉ phép.',
          regulationRef: 'Điều 5.7 Quy chế',
          targetHref: '/delegations',
          targetLabel: 'Mở Ủy quyền điều hành',
          steps: [
            {
              title: 'Tạo quyết định Ủy quyền có thời hạn',
              detail:
                'Nhấn "+ Thiết lập ủy quyền", chọn 01 Phó Trưởng phòng được ủy quyền, chọn ngày bắt đầu – ngày kết thúc và ghi rõ lý do (ví dụ: Đi công tác Bộ Công Thương).',
            },
            {
              title: 'Chọn chi tiết 4 nhóm quyền được ủy quyền',
              detail:
                'Tích chọn chính xác các quyền cần bàn giao tạm thời: (1) Giao việc & Nhập eOffice; (2) Duyệt hoàn thành Cấp 2; (3) Duyệt Lịch công tác tuần; (4) Báo cáo tổng hợp. Nếu đặt ngày tương lai, hệ thống sẽ tự động kích hoạt đúng ngày bắt đầu và tự hết hạn khi kết thúc.',
            },
            {
              title: 'Thu hồi ủy quyền sớm khi kết thúc công tác',
              detail:
                'Nhấn "Thu hồi" ngay trên bản ghi đang hiệu lực nếu bạn trở lại điều hành sớm hơn dự kiến; quyền điều hành lập tức được thu hồi về trạng thái Phó Trưởng phòng thông thường.',
            },
          ],
          cautions: [
            'Các quyền bất khả ủy quyền luôn được hệ thống khóa cứng: Người được ủy quyền không được ủy quyền lại, không thay đổi Tổ trưởng, không hủy nhiệm vụ, không xóa/hoàn tác CSDL Mỏ và không vào Quản trị hệ thống.',
          ],
          screenshots: [
            {
              src: '/guide/delegations.webp',
              alt: 'Màn hình Ủy quyền điều hành',
              caption:
                'Thiết lập và quản lý Ủy quyền điều hành có thời hạn theo Điều 5.7 cho Phó Trưởng phòng.',
            },
          ],
        },
        buildAdminUsersSection(),
        buildAuditSection(),
        buildSharedAccountSection(user, true),
      ],
    };
  }

  // =========================================================================
  // 4. PHÓ TRƯỞNG PHÒNG (PP & PP_DEL) — Điều 6 & Điều 5.7 Quy chế
  // =========================================================================
  if (isPP) {
    const isDelegated = Boolean(del);
    const delPerms = del?.permissions;
    const delegatedItems: string[] = [];
    if (delPerms?.assign) delegatedItems.push('Giao việc toàn Phòng & Nhập eOffice');
    if (delPerms?.approve) delegatedItems.push('Duyệt hoàn thành Cấp 2 & chấm 1–5 sao');
    if (delPerms?.schedule) delegatedItems.push('Phê duyệt Lịch công tác tuần');
    if (delPerms?.reports) delegatedItems.push('Báo cáo điều hành toàn Phòng');

    const sections: GuideSection[] = [
      {
        id: 'pp-dashboard',
        icon: 'dashboard',
        category: 'Tổng quan toàn Phòng',
        title: 'Bảng điều hành & Giám sát hoạt động toàn Phòng',
        summary:
          'Xem đầy đủ 100% thông tin điều hành của Phòng tương tự Trưởng phòng để nắm sát vướng mắc, tiến độ các Tổ công tác và lịch tuần.',
        regulationRef: 'Điều 6.1, Điều 6.2 Quy chế',
        targetHref: '/',
        targetLabel: 'Mở Bảng điều hành',
        steps: [
          {
            title: 'Theo dõi 4 chỉ số tổng quan & thẻ cảnh báo vướng mắc',
            detail:
              'Quan sát số liệu Đang xử lý, Đã hoàn thành, Sắp & Quá hạn, Chờ xác nhận và các thẻ cảnh báo vướng mắc/giấy phép mỏ của toàn Phòng để kịp thời tham mưu phối hợp xử lý.',
          },
          {
            title: 'Kiểm soát tiến độ các Tổ công tác & lịch công tác tuần',
            detail:
              'Xem tiến độ hoàn thành của toàn bộ các Tổ công tác và lịch làm việc trong tuần của cán bộ Phòng.',
          },
        ],
        screenshots: [
          {
            src: '/guide/dashboard.webp',
            alt: 'Bảng điều hành toàn Phòng',
            caption:
              'Bảng điều hành hiển thị đầy đủ chỉ số, cảnh báo vướng mắc và tiến độ các Tổ công tác toàn Phòng.',
          },
        ],
      },
      {
        id: 'pp-tasks-coord',
        icon: 'tasks',
        category: 'Giám sát & Phối hợp',
        title: 'Theo dõi Danh sách nhiệm vụ toàn Phòng & Ghi ý kiến phối hợp 24h',
        summary:
          'Tra cứu toàn bộ nhiệm vụ theo 7 trạng thái màu và theo từng chuyên viên; ghi ý kiến phối hợp, góp ý chuyên môn và kiểm soát chất lượng trong 24h.',
        regulationRef: 'Điều 6.2, Điều 10.3 Quy chế',
        targetHref: '/tasks',
        targetLabel: 'Mở Danh sách nhiệm vụ',
        diagram: 'status_7_colors',
        steps: [
          {
            title: 'Lọc nhiệm vụ toàn Phòng theo Chuyên viên và 7 nút trạng thái',
            detail:
              'Chọn nhanh theo tên chuyên viên ở cột trái hoặc bấm 1-click vào 7 nút trạng thái để rà soát mảng công việc phụ trách.',
          },
          {
            title: 'Gửi Ý kiến phối hợp / kiểm soát 24h trong chi tiết nhiệm vụ',
            detail:
              'Nhấn mở chi tiết nhiệm vụ bất kỳ, tại mục Trao đổi chọn loại "Ý kiến phối hợp / kiểm soát 24h", nhập góp ý chuyên môn và nhấn "Gửi".',
          },
        ],
        cautions: !isDelegated
          ? [
              'Khi không có quyết định Ủy quyền điều hành (Điều 5.7), các nút chức năng riêng của Trưởng phòng (giao việc toàn Phòng, duyệt hoàn thành Cấp 2, hủy nhiệm vụ) sẽ được ẩn để tuân thủ đúng Quy chế.',
            ]
          : undefined,
        screenshots: [
          {
            src: '/guide/tasks.webp',
            alt: 'Danh sách nhiệm vụ toàn phòng',
            caption:
              'Xem đầy đủ danh sách nhiệm vụ toàn Phòng với bộ lọc 7 trạng thái và cột lọc theo chuyên viên.',
          },
          {
            src: '/guide/task-detail.webp',
            alt: 'Ghi ý kiến phối hợp 24h trong chi tiết nhiệm vụ',
            caption:
              'Mở chi tiết nhiệm vụ để xem checklist, số văn bản eOffice và gửi Ý kiến phối hợp / kiểm soát 24h.',
          },
        ],
      },
    ];

    // If PP is currently delegated 'assign' (or granted assign_any override)
    if (canAssignAny) {
      sections.push({
        id: 'pp-delegated-assign',
        icon: 'tasks',
        category: 'Quyền được ủy quyền (Điều 5.7)',
        title: 'Giao nhiệm vụ toàn Phòng & Thành lập Tổ công tác (Đang ủy quyền)',
        summary:
          'Trong thời gian được Trưởng phòng ủy quyền giao việc, bạn được phân công nhiệm vụ cho toàn bộ cán bộ Phòng và thành lập Tổ công tác mới.',
        regulationRef: 'Điều 5.7 Quy chế',
        badge: isDelegated ? 'Đang được ủy quyền' : 'Phân quyền chi tiết',
        targetHref: '/tasks',
        targetLabel: 'Giao nhiệm vụ mới',
        steps: [
          {
            title: 'Tạo và giao nhiệm vụ mới toàn Phòng',
            detail:
              'Nhấn "+ Tạo nhiệm vụ" trên Danh sách nhiệm vụ hoặc Bảng điều hành; chọn Tổ công tác, Người chủ trì, nhiều Người phối hợp, hạn xử lý và Checklist bước thực hiện.',
          },
          {
            title: 'Thành lập Tổ công tác mới (khi cần thiết)',
            detail:
              'Tại mục "Tổ công tác", có thể khởi tạo Tổ mới và thêm thành viên (lưu ý không thay đổi Tổ trưởng của các Tổ hiện hữu).',
          },
        ],
        screenshots: [
          {
            src: '/guide/task-modal.webp',
            alt: 'Biểu mẫu Giao nhiệm vụ mới',
            caption:
              'Biểu mẫu Giao nhiệm vụ mới được mở khóa trong thời gian có hiệu lực Ủy quyền giao việc.',
          },
        ],
      });
    }

    if (canImportEoffice) {
      sections.push(
        buildEofficeSection(isDelegated ? 'Đang được ủy quyền' : 'Phân quyền chi tiết'),
      );
    }

    // If PP is delegated 'approve' (or granted approve_tp override)
    if (canApproveTp) {
      sections.push({
        id: 'pp-delegated-approve',
        icon: 'myTasks',
        category: 'Quyền được ủy quyền (Điều 5.7)',
        title: 'Duyệt hoàn thành Cấp 2 & Chấm điểm 1–5 sao (Thay Trưởng phòng)',
        summary:
          'Xác nhận hoàn thành các nhiệm vụ ở trạng thái "Chờ TP duyệt" và chấm điểm chất lượng 1–5 sao trong thời gian được Trưởng phòng ủy quyền.',
        regulationRef: 'Điều 5.7, Điều 11.2 Quy chế',
        badge: isDelegated ? 'Đang được ủy quyền' : 'Phân quyền chi tiết',
        targetHref: '/tasks',
        targetLabel: 'Mở danh sách Chờ TP duyệt',
        diagram: 'approval_2_level',
        steps: [
          {
            title: 'Lọc các nhiệm vụ "Chờ TP duyệt" và kiểm tra số VB eOffice',
            detail:
              'Bấm nút "Chờ TP duyệt", mở chi tiết nhiệm vụ để rà soát checklist và số văn bản kết quả trên eOffice đã được Tổ trưởng xác nhận.',
          },
          {
            title: 'Xác nhận hoàn thành (chấm 1–5 sao) hoặc Trả lại xử lý',
            detail:
              'Chọn số sao chất lượng phù hợp và nhấn "Xác nhận hoàn thành". Mọi lượt duyệt thay đều ghi rõ danh nghĩa "Phó TP (Ủy quyền TP)" trong Nhật ký hệ thống.',
          },
        ],
        cautions: [
          'Không có quyền Hủy nhiệm vụ (`CANCELED`) – quyền hủy nhiệm vụ chỉ thuộc duy nhất Trưởng phòng.',
        ],
        screenshots: [
          {
            src: '/guide/task-detail.webp',
            alt: 'Duyệt hoàn thành Cấp 2',
            caption:
              'Kiểm tra số văn bản eOffice và xác nhận hoàn thành Cấp 2 kèm chấm điểm chất lượng 1–5 sao.',
          },
        ],
      });
    }

    // If PP is assigned as a Team Leader (e.g., Nguyễn Đức Chung – Tổ trưởng Tổ 3)
    if (isTeamLeader) {
      sections.push(buildTeamLeaderSection(true, 'Kiêm nhiệm Tổ trưởng'));
    }

    // Standard PP operational duties (same execution capabilities as CV for own tasks)
    sections.push(
      buildMyTasksSection(canSelfCreate),
      buildQuickUpdateSection(),
      buildTthcSection(false, false),
      buildSchedulesSection(
        canEditOwnSchedule,
        canApproveSchedule,
        canApproveSchedule && isDelegated ? 'Đang được ủy quyền' : undefined,
      ),
      buildMinesSection(canEditMine, canUndoMine || canDeleteMine),
      buildReportsSection('ROOM', true),
    );

    if (canAdminSystem) {
      sections.push(buildAdminUsersSection('Phân quyền chi tiết'));
      sections.push(buildAuditSection('Phân quyền chi tiết'));
    }
    sections.push(buildSharedAccountSection(user, true));

    return {
      effectiveRole: isDelegated ? 'PP_DEL' : 'PP',
      roleTitle: isDelegated
        ? 'Phó Trưởng phòng (Đang được Ủy quyền TP)'
        : 'Phó Trưởng phòng',
      roleSubtitle: isDelegated
        ? 'Tài liệu hướng dẫn cho Phó Trưởng phòng kèm các quyền điều hành đang được Trưởng phòng ủy quyền theo Điều 5.7.'
        : 'Tài liệu hướng dẫn cho Phó Trưởng phòng theo Điều 6 Quy chế làm việc.',
      regulationBase: isDelegated
        ? 'Điều 5.7, Điều 6, Điều 7 Quy chế làm việc Phòng ĐCKS'
        : 'Điều 6 Quy chế làm việc Phòng ĐCKS',
      scopeSummary: isDelegated
        ? `Xem đầy đủ toàn Phòng, thực hiện các quyền được ủy quyền tạm thời (${delegatedItems.join(', ') || 'theo quyết định'}), xử lý nhiệm vụ cá nhân${isTeamLeader ? ' và điều hành Tổ công tác làm Tổ trưởng' : ''}.`
        : `Xem đầy đủ toàn Phòng và ghi ý kiến phối hợp 24h; thực hiện đầy đủ nghiệp vụ với công việc cá nhân${isTeamLeader ? ' và toàn quyền Tổ trưởng với Tổ công tác được phân công' : ''}.`,
      delegationNotice: del
        ? `Đang trong thời gian Ủy quyền điều hành từ ${formatDateVi(del.startsAt)} đến ${formatDateVi(del.endsAt)} · Phạm vi: ${delegatedItems.join(', ') || 'Xem báo cáo'} · Lý do: ${del.reason}`
        : undefined,
      allowedPowers: [
        'Xem đầy đủ 100% thông tin toàn Phòng: Bảng điều hành, Danh sách nhiệm vụ, Hồ sơ TTHC, tất cả Tổ công tác, Lịch tuần, CSDL Mỏ và Báo cáo tổng hợp.',
        'Ghi Ý kiến phối hợp / kiểm soát 24h trên mọi nhiệm vụ trong Phòng (Điều 6.2).',
        ...(isTeamLeader
          ? [
              'Điều hành, chỉnh sửa thông tin, giao việc trong Tổ và duyệt hoàn thành Cấp 1 đối với Tổ công tác bạn làm Tổ trưởng (Điều 7.2, 7.4).',
            ]
          : []),
        ...(isDelegated && delegatedItems.length > 0
          ? [`Thực thi các quyền được Trưởng phòng ủy quyền (Điều 5.7): ${delegatedItems.join('; ')}.`]
          : []),
        'Quản lý Việc của tôi, tự thêm nhiệm vụ phát sinh, cập nhật nhanh 16h30, đăng ký lịch tuần và thêm/cập nhật CSDL Mỏ khoáng sản.',
      ],
      strictLimits: [
        ...(isDelegated
          ? [
              'Không được ủy quyền lại cho người khác; không thay đổi chức danh Tổ trưởng; không hủy nhiệm vụ (CANCELED).',
            ]
          : [
              'Khi chưa được Ủy quyền (Điều 5.7): không giao việc toàn Phòng, không nhập hàng loạt eOffice, không thành lập Tổ mới, không duyệt hoàn thành Cấp 2 và không duyệt Lịch công tác tuần.',
            ]),
        'Không xóa mềm hoặc hoàn tác phiên bản trên CSDL Mỏ khoáng sản (thẩm quyền riêng của Trưởng phòng).',
        ...(!canAdminSystem
          ? ['Không truy cập phân hệ Quản trị người dùng và Nhật ký hệ thống bất biến.']
          : []),
      ],
      sections,
    };
  }

  // =========================================================================
  // 5. CHUYÊN VIÊN LÀM TỔ TRƯỞNG (TT) — Điều 7 & Điều 8 Quy chế
  // =========================================================================
  if (role === 'TT') {
    const sections: GuideSection[] = [
      {
        id: 'tt-dashboard',
        icon: 'dashboard',
        category: 'Tổng quan Tổ & Cá nhân',
        title: 'Bảng điều hành phạm vi Tổ công tác phụ trách & Cá nhân',
        summary:
          'Hiển thị đúng các số liệu, cảnh báo vướng mắc, tiến độ và nhiệm vụ chờ duyệt thuộc Tổ công tác bạn phụ trách cùng công việc cá nhân của bạn.',
        regulationRef: 'Điều 7.2 Quy chế',
        targetHref: '/',
        targetLabel: 'Mở Bảng điều hành',
        steps: [
          {
            title: 'Theo dõi nhanh số nhiệm vụ "Chờ Tổ trưởng duyệt"',
            detail:
              'Thẻ "Chờ xác nhận" ở góc phải đầu trang báo ngay số lượng nhiệm vụ chuyên viên trong Tổ đã báo cáo hoàn thành và đang chờ bạn rà soát duyệt Cấp 1.',
          },
          {
            title: 'Kiểm soát vướng mắc & hạn xử lý trong Tổ',
            detail:
              'Khu vực cảnh báo chỉ lọc đúng các việc sắp hạn, quá hạn hoặc có vướng mắc thuộc Tổ bạn phụ trách và việc cá nhân, giúp tập trung điều hành không bị nhiễu thông tin từ các Tổ khác.',
          },
        ],
        screenshots: [
          {
            src: '/guide/dashboard.webp',
            alt: 'Bảng điều hành phạm vi Tổ trưởng',
            caption:
              'Bảng điều hành tổng hợp tiến độ, vướng mắc và số việc Chờ Tổ trưởng duyệt trong phạm vi Tổ phụ trách.',
          },
        ],
      },
      buildTeamLeaderSection(false),
      {
        id: 'tt-tasks-filter',
        icon: 'tasks',
        category: 'Kiểm soát tiến độ Tổ',
        title: 'Theo dõi Danh sách nhiệm vụ trong Tổ theo 7 màu trạng thái',
        summary:
          'Rà soát toàn bộ nhiệm vụ thuộc Tổ công tác bạn làm Tổ trưởng và nhiệm vụ cá nhân theo bộ lọc 7 màu 1-click.',
        regulationRef: 'Điều 7.2, Điều 7.3 Quy chế',
        targetHref: '/tasks',
        targetLabel: 'Mở Danh sách nhiệm vụ',
        diagram: 'status_7_colors',
        steps: [
          {
            title: 'Lọc 1-click theo trạng thái để ưu tiên việc Sắp hạn / Quá hạn / Chờ TT duyệt',
            detail:
              'Bấm trực tiếp vào nút "Chờ TT duyệt" để duyệt hồ sơ hoàn thành của thành viên, hoặc bấm "Sắp hạn / Quá hạn" để đôn đốc kịp thời.',
          },
          {
            title: 'Giao nhiệm vụ mới cho thành viên thuộc Tổ',
            detail:
              'Nhấn "+ Tạo nhiệm vụ", chọn đúng Tổ công tác bạn phụ trách và gán Người chủ trì là thành viên trong Tổ cùng các cán bộ phối hợp liên quan.',
          },
        ],
        screenshots: [
          {
            src: '/guide/tasks.webp',
            alt: 'Danh sách nhiệm vụ phạm vi Tổ trưởng',
            caption:
              'Bộ lọc 7 trạng thái 1-click giúp Tổ trưởng lọc ngay việc Quá hạn, Sắp hạn và Chờ TT duyệt trong Tổ.',
          },
          {
            src: '/guide/task-modal.webp',
            alt: 'Biểu mẫu giao việc trong Tổ',
            caption:
              'Biểu mẫu giao nhiệm vụ cho thành viên thuộc Tổ công tác do mình phụ trách.',
          },
        ],
      },
      buildMyTasksSection(canSelfCreate),
      buildQuickUpdateSection(),
      buildTthcSection(false, true),
      buildSchedulesSection(canEditOwnSchedule, canApproveSchedule),
      buildMinesSection(canEditMine, canUndoMine || canDeleteMine),
      buildReportsSection('SELF_ONLY', false),
    ];

    if (canImportEoffice) {
      sections.push(buildEofficeSection('Phân quyền chi tiết'));
    }
    if (canAdminSystem) {
      sections.push(buildAdminUsersSection('Phân quyền chi tiết'));
      sections.push(buildAuditSection('Phân quyền chi tiết'));
    }
    sections.push(buildSharedAccountSection(user, true));

    return {
      effectiveRole: 'TT',
      roleTitle: 'Chuyên viên · Tổ trưởng Tổ công tác',
      roleSubtitle:
        'Tài liệu hướng dẫn cho Chuyên viên được giao kiêm nhiệm Tổ trưởng theo Điều 7 và Điều 8 Quy chế làm việc.',
      regulationBase: 'Điều 7, Điều 8, Điều 11, Điều 12, Điều 13, Điều 14 Quy chế',
      scopeSummary:
        'Quản lý, điều phối và duyệt hoàn thành Cấp 1 cho toàn bộ nhiệm vụ thuộc Tổ công tác phụ trách; đồng thời thực hiện đầy đủ quy trình chuyên viên cho công việc cá nhân.',
      allowedPowers: [
        'Xem toàn bộ nhiệm vụ của Tổ công tác mình làm Tổ trưởng cùng các nhiệm vụ cá nhân chủ trì/phối hợp.',
        'Chỉnh sửa thông tin, quản lý thành viên và giao nhiệm vụ cho thành viên trong đúng Tổ mình phụ trách (Điều 7.2).',
        'Ghi ý kiến phối hợp/kiểm soát 24h và Xác nhận duyệt Cấp 1 (Chờ TT duyệt → Chờ TP duyệt) hoặc Trả lại xử lý (Điều 7.4, 11.2).',
        'Thực hiện Việc của tôi, tự thêm nhiệm vụ phát sinh (Điều 9.3), cập nhật nhanh tiến độ 16h30 (3 màu) và báo cáo hoàn thành bằng số văn bản eOffice.',
        'Đăng ký Lịch công tác tuần trước 16h30 Thứ Sáu và thêm/cập nhật CSDL Mỏ khoáng sản dùng chung.',
      ],
      strictLimits: [
        'Chỉ xem và điều hành đúng Tổ công tác mình phụ trách – không xem hay can thiệp nhiệm vụ và thành viên của Tổ khác không liên quan.',
        'Không tự thay đổi chức danh Tổ trưởng; không duyệt hoàn thành Cấp 2 (thẩm quyền Trưởng phòng); không hủy nhiệm vụ.',
        'Trong Báo cáo đánh giá cuối năm, chức danh hành chính hiển thị là "Chuyên viên" theo đúng Quy chế.',
        'Không xóa mềm/hoàn tác lịch sử CSDL Mỏ; không truy cập Ủy quyền điều hành hay Quản trị hệ thống (trừ khi được phân quyền chi tiết).',
      ],
      sections,
    };
  }

  // =========================================================================
  // 6. CHUYÊN VIÊN (CV) — Điều 8, 9, 11, 12, 13, 14 Quy chế
  // =========================================================================
  const cvSections: GuideSection[] = [
    {
      id: 'cv-dashboard',
      icon: 'dashboard',
      category: 'Tổng quan cá nhân',
      title: 'Bảng điều hành công việc cá nhân',
      summary:
        'Tổng hợp gọn gàng các nhiệm vụ do chính bạn Chủ trì hoặc Phối hợp, cảnh báo hạn gần nhất, tiến độ Tổ công tác bạn tham gia và lịch tuần của Phòng.',
      regulationRef: 'Điều 8.1 Quy chế',
      targetHref: '/',
      targetLabel: 'Mở Bảng điều hành',
      steps: [
        {
          title: 'Kiểm soát nhanh khối lượng công việc của mình mỗi sáng',
          detail:
            'Bốn thẻ tổng quan hiển thị đúng số nhiệm vụ liên quan đến bạn (Đang xử lý, Đã hoàn thành, Sắp & Quá hạn, Chờ xác nhận) và không pha trộn việc không liên quan của cán bộ khác.',
        },
        {
          title: 'Truy cập nhanh "Cập nhật 16h30" và "Tự thêm nhiệm vụ"',
          detail:
            'Sử dụng các nút tắt ngay đầu trang để cập nhật tiến độ hằng ngày hoặc ghi nhận nhiệm vụ phát sinh đột xuất cho bản thân.',
        },
      ],
      screenshots: [
        {
          src: '/guide/dashboard.webp',
          alt: 'Bảng điều hành cá nhân',
          caption:
            'Bảng điều hành được lọc riêng theo phạm vi nhiệm vụ cá nhân và các Tổ công tác bạn là thành viên.',
        },
      ],
    },
    buildMyTasksSection(canSelfCreate),
    buildQuickUpdateSection(),
    {
      id: 'cv-complete-flow',
      icon: 'tasks',
      category: 'Báo cáo kết quả',
      title: 'Báo cáo hoàn thành bằng số văn bản eOffice & Tự thêm việc phát sinh',
      summary:
        'Quy trình chốt kết quả công việc bằng số hiệu văn bản trên eOffice (không tải tệp đính kèm) để trình duyệt 2 cấp qua Tổ trưởng và Trưởng phòng.',
      regulationRef: 'Điều 9.3, Điều 11.1, Điều 11.2 Quy chế',
      targetHref: '/tasks',
      targetLabel: 'Mở Danh sách nhiệm vụ',
      diagram: 'approval_2_level',
      steps: [
        {
          title: 'Bước 1 – Hoàn tất Checklist & mở chi tiết nhiệm vụ bạn Chủ trì',
          detail:
            'Vào "Việc của tôi" hoặc "Danh sách nhiệm vụ", mở nhiệm vụ bạn là Người chủ trì và đánh dấu hoàn thành các đầu mục công việc.',
        },
        {
          title: 'Bước 2 – Nhập Số văn bản kết quả trên eOffice & Gửi báo cáo hoàn thành',
          detail:
            'Nhấn "Báo cáo hoàn thành", nhập Số văn bản đi / Số tờ trình trên eOffice, ngày ban hành, trích yếu ngắn và trạng thái ("Đã trình Lãnh đạo Sở" hoặc "Đã ban hành"). Hệ thống không yêu cầu tải tệp nặng.',
        },
        {
          title: 'Bước 3 – Theo dõi luồng duyệt 2 cấp (Tổ trưởng → Trưởng phòng)',
          detail:
            'Nếu nhiệm vụ thuộc Tổ công tác, trạng thái chuyển sang "Chờ TT duyệt" rồi "Chờ TP duyệt". Nếu là việc trực tiếp Trưởng phòng giao, chuyển thẳng sang "Chờ TP duyệt". Nếu bị trả lại, hệ thống thông báo ngay lý do để bạn hoàn thiện lại.',
        },
        {
          title: 'Tự thêm nhiệm vụ phát sinh của bản thân (Điều 9.3)',
          detail:
            'Khi có việc phát sinh ngoài văn bản giao sẵn, nhấn "+ Tạo nhiệm vụ" để tự ghi nhận (Người chủ trì mặc định là chính bạn) giúp theo dõi tiến độ và tính đầy đủ khối lượng công việc cuối năm.',
        },
      ],
      cautions: [
        'Chỉ Người chủ trì mới có quyền bấm Báo cáo hoàn thành; Người phối hợp chỉ ghi trao đổi/góp ý và theo dõi.',
        'Không tự ý kéo dài Hạn hoàn thành hoặc đổi Tổ công tác đối với các nhiệm vụ do Trưởng phòng/Tổ trưởng đã giao.',
      ],
      screenshots: [
        {
          src: '/guide/task-detail.webp',
          alt: 'Báo cáo hoàn thành bằng số văn bản eOffice',
          caption:
            'Mục Văn bản kết quả trên eOffice trong chi tiết nhiệm vụ – ghi nhận số hiệu văn bản và trình duyệt 2 cấp.',
        },
        {
          src: '/guide/task-modal.webp',
          alt: 'Tự thêm nhiệm vụ phát sinh',
          caption:
            'Biểu mẫu tự thêm nhiệm vụ phát sinh cho bản thân (Điều 9.3) với đầy đủ loại việc, hạn xử lý và checklist.',
        },
      ],
    },
    buildTthcSection(false, true),
    {
      id: 'cv-teams',
      icon: 'teams',
      category: 'Tổ công tác',
      title: 'Theo dõi các Tổ công tác bạn tham gia',
      summary:
        'Xem thông tin Tổ trưởng, danh sách đồng nghiệp phối hợp và tiến độ chung của các Tổ công tác mà bạn là thành viên.',
      regulationRef: 'Điều 7.1 Quy chế',
      targetHref: '/teams',
      targetLabel: 'Mở Tổ công tác',
      steps: [
        {
          title: 'Xem đúng các Tổ công tác bạn là thành viên',
          detail:
            'Màn hình chỉ hiển thị những Tổ công tác có tên bạn trong danh sách thành viên, giúp bạn nắm rõ Tổ trưởng phụ trách và đầu mối phối hợp.',
        },
      ],
      screenshots: [
        {
          src: '/guide/teams.webp',
          alt: 'Tổ công tác thành viên tham gia',
          caption:
            'Xem danh sách thành viên, Tổ trưởng phụ trách và tiến độ các Tổ công tác bạn tham gia.',
        },
      ],
    },
    buildSchedulesSection(canEditOwnSchedule, canApproveSchedule),
    buildMinesSection(canEditMine, canUndoMine || canDeleteMine),
    buildReportsSection('SELF_ONLY', false),
  ];

  if (canImportEoffice) {
    cvSections.push(buildEofficeSection('Phân quyền chi tiết'));
  }
  if (canAdminSystem) {
    cvSections.push(buildAdminUsersSection('Phân quyền chi tiết'));
    cvSections.push(buildAuditSection('Phân quyền chi tiết'));
  }
  cvSections.push(buildSharedAccountSection(user, true));

  return {
    effectiveRole: 'CV',
    roleTitle: 'Chuyên viên',
    roleSubtitle:
      'Tài liệu hướng dẫn thực hiện nhiệm vụ hằng ngày dành riêng cho Chuyên viên theo Điều 8 – Điều 14 Quy chế làm việc.',
    regulationBase: 'Điều 8, Điều 9, Điều 11, Điều 12, Điều 13, Điều 14 Quy chế',
    scopeSummary:
      'Tập trung xử lý các nhiệm vụ do mình Chủ trì và Phối hợp, cập nhật nhanh tiến độ 16h30 hằng ngày, báo cáo hoàn thành bằng số văn bản eOffice, đăng ký lịch tuần và cập nhật CSDL Mỏ dùng chung.',
    allowedPowers: [
      'Xem và xử lý toàn bộ nhiệm vụ do mình Chủ trì và Phối hợp (việc phối hợp đã hoàn thành tự chuyển vào mục Đã hoàn thành).',
      'Cập nhật nhanh tiến độ hằng ngày trước 16h30 (3 màu Xanh – Vàng – Đỏ) và gắn cờ vướng mắc báo Lãnh đạo (Điều 12.1).',
      'Tự thêm nhiệm vụ phát sinh cho chính bản thân (Điều 9.3) và Báo cáo hoàn thành bằng số văn bản eOffice cho việc mình Chủ trì (Điều 11.1).',
      'Xử lý Hồ sơ TTHC được giao, xem Tổ công tác mình là thành viên và đăng ký Lịch công tác tuần trước 16h30 Thứ Sáu (Điều 13.1).',
      'Tra cứu, thêm mới và cập nhật thông tin trên CSDL Mỏ khoáng sản dùng chung (Điều 14.2); xem báo cáo hiệu suất cá nhân.',
    ],
    strictLimits: [
      'Không xem nhiệm vụ không liên quan của cán bộ khác và không xem Tổ công tác mình không phải thành viên.',
      'Không tự ý gia hạn "Hạn hoàn thành" hoặc thay đổi Tổ công tác của nhiệm vụ cấp trên giao.',
      'Người Phối hợp không được bấm Báo cáo hoàn thành thay cho Người Chủ trì.',
      'Không duyệt hoàn thành cấp Tổ trưởng/Trưởng phòng, không xóa/hoàn tác lịch sử CSDL Mỏ, không truy cập Ủy quyền điều hành hay Quản trị hệ thống.',
    ],
    sections: cvSections,
  };
}
