# DTLX360 — FE Requirement Alignment (working audit, 2026-12-07)

Branch: `feat/frontend-workflow-completion`. Only FE changed; no backend writes, commit, push, deploy or production data changes.

## Scope and provenance
- [D] Hướng dẫn sử dụng DTLX 360, 11/2026, 46 pages, especially §19.2–19.3 (pp. 42–45).
- [C] DTLX 360 — Giới thiệu phần mềm quản lý trung tâm đào tạo lái xe, 25/11/2026, 3 pages.
- [B] MeU_DTLX360_Bao_cao_Tien_do, §I/IV/V; DTLX360_Ra_soat_va_chinh_sua_Plan_V2(1), 04/12/2026, §§4–11.
- Historical BC-00/01/02/03/05/06 reports and recovered RTM IDs; FE docs/openapi.yaml and generated API models/hooks. Backend BUSINESS_RULES_PENDING.md consulted read-only.
- **Limitation:** Original REQUIREMENT_TRACEABILITY_MATRIX.md and BUSINESS_CORRECTION_BACKLOG.md not found in current FE/BE checkout; technical Plan V2 original not located. This is a reconstructed working audit, not an assertion of 68/68 coverage. Source evidence means implementation exists, not new browser/API UAT. No fabricated IDs or original totals. Extra rows use document/BC references rather than invented RTM IDs. Lines are from the current working tree; admin filenames below are under `src/components/features/admin/` unless full path is specified.

Status: OK = source provides the scoped functionality; PARTIAL = incomplete behavior/verification; MISSING = UI flow absent; DIVERGED = verified mismatch; BLOCKED = pending external rule/API/test input. A source OK is not a production acceptance result.

## Recovered RTM entries (41, not the full original matrix)

| RTM | BC/source | Requirement | Status | Source evidence | Remaining evidence/condition |
|---|---|---|---|---|---|
| 2.1 | BC-01 / D §4 | Settings registry | OK | SettingsPage.tsx:1182–1297 | Typed setting card + get/upsert/list; UAT actual values pending. |
| 2.2 | BC-01 / D §4 | Định mức theo hạng | PARTIAL | SettingsPage.tsx:199–369,835–979; CoursesPage.tsx:125–287 | UI cấu hình/snapshot; giá trị chính thức, điểm đạt và công thức chờ duyệt. |
| 2.3 | BC-00 / D §1,5 | RBAC 12 vai trò | PARTIAL | src/auth/permissions.ts:7–23,79–109; portal-scope.ts:7–20 | Guard nguồn thật; chưa UAT đủ 12 vai trò/cross-scope trong lượt này. |
| 2.5 | BC-00/01 / D §7 | Xét xe 5 trạng thái | PARTIAL | VehiclesPage.tsx:401–507; OperationsPages.tsx:47–278 | Trang thật; điều kiện chuyển/lùi bước cần xác nhận F2. |
| 2.6 | BC-01 / D §7 | Hồ sơ xe, DAT, bảo dưỡng | OK | VehiclesPage.tsx:147–400,508–835 | Form, checklist, tài liệu, bảo dưỡng. |
| 2.7 | BC-01 / D §6 | Nhà đầu tư | OK | InvestorsPage.tsx:48–202,203–439,440–608 | CRUD, xe, GV, tổng quan. |
| 2.8 | BC-01 / D §8 | Giáo viên, checklist | OK | InstructorsPage.tsx:123–324,325–540 | Form, giấy tờ, lịch sử, checklist. |
| 2.9 | BC-00 / D §5 | Tài khoản, reset mật khẩu | OK | UsersPage.tsx:96–381,382–449 | Liên kết hồ sơ, form tài khoản, reset. |
| 3.2 | BC-02 / D §9 | Kế hoạch tự động | PARTIAL | CoursesPage.tsx:325–496 | Generator + chỉnh kế hoạch; lịch nghỉ/phân bổ ngày cần xác nhận. |
| 3.3 | BC-02 / D §10 | Điểm lưu lượng | PARTIAL | CoursesPage.tsx:497–662; AllocationPage.tsx:14–61 | Preview/confirm; hệ số và làm tròn phụ thuộc cấu hình chính thức. |
| 3.5 | BC-02 / D §10 | Chốt lưu lượng | OK | CoursesPage.tsx:497–662 | Preview/list/confirm có API. |
| 3.6 | BC-02 / D §11 | Tiếp nhận QR CCCD/ghi danh | PARTIAL | StudentsPage.tsx:272–591; student-intake.ts:1–24 | Tạo/ghi danh lại có chống trùng; NĐT chưa có luồng tiếp nhận riêng, thiếu course:read; không tự cấp quyền. |
| 3.7 | BC-02 / D §11 | Hồ sơ giấy | PARTIAL | StudentsPage.tsx:628–779 | Đánh dấu/upload/dossier; danh mục bắt buộc theo hạng và giới hạn file cần xác nhận. |
| 3.9 | BC-02 / D §9 | Báo cáo 1 | PARTIAL | CoursesPage.tsx:663–908 | Preview, submit, approve, file; đối chiếu mẫu chính thức và khóa/bổ sung. |
| 4.2 | BC-03 / D §12–13 | Đủ điều kiện 5 chỉ số | OK | StudentsPage.tsx:592–627; CoursesPage.tsx:909–1015; ProgressDomains.tsx:1–105 | Hiển thị tiến độ theo snapshot; không thay kết quả XTN. |
| 4.3 | BC-03 / D §13 | Lịch Cabin từ GV đầu mối | PARTIAL | SchedulesPage.tsx:91–379,456–698 | Preview/confirm; sức chứa và lịch thật chưa nghiệm thu. |
| 4.4 | BC-03 / D §13 | Lịch DAT GV/xe/HV | PARTIAL | SchedulesPage.tsx:91–455 | Preview/confirm; kiểm tra hợp đồng API và giới hạn phân trang cho picker. |
| 4.8 | BC-03 / D §12 | Cảnh báo học viên | PARTIAL | AlertsPage.tsx:194–271; StudentsPage.tsx:1136–1372 | Nguồn cảnh báo thật; cần xác nhận vắng thi/bảo lưu và điều kiện xử lý. |
| 4.10 | BC-01/03 / D §7,12 | Import xe/hồ sơ Sở | PARTIAL | CoursesPage.tsx:1016–1159; VehiclesPage.tsx:836–1133 | Import LT/DAT/C08 có; cần kiểm tra importer xe và file mẫu chính thức. |
| 5.1 | BC-04 / D §14 | Kỳ xét TN, DS đủ điều kiện | OK | GraduationPages.tsx:70–172; ExamsPages.tsx:633–836 | Eligibility preview và thêm thí sinh. |
| 5.5 | BC-04 / D §16 | Kỳ sát hạch | OK | ExamsPages.tsx:160–342,917–1360,1361–1464 | Form, danh sách, kết quả, phí. |
| 5.7 | BC-04 / D §16 | Ý nghĩa reg_date | BLOCKED | ExamsPages.tsx:160–342 | BRP B2: xác nhận ngày đăng ký/hạn đăng ký; không đặt quy tắc mới. |
| 5.8 | BC-04 / D §16 | Thi tuần tự L/H/Đ | PARTIAL | ExamsPages.tsx:343–527,528–632 | UI nhập kết quả/import; công thức đạt và thứ tự phải theo API/chính sách đã duyệt. |
| 5.9 | BC-04 / D §16 | Vắng thi | PARTIAL | ExamsPages.tsx:343–527,917–1360 | Màn hình kết quả; phí vắng theo cấu hình; cần E2E. |
| 5.11 | BC-04 / D §16 | Phí thi theo tổ hợp | PARTIAL | SettingsPage.tsx:835–979; ExamsPages.tsx:837–916,917–1360 | UI phí; biểu phí chính thức chờ duyệt. |
| 5.12 | BC-04 / D §15 | Báo cáo 2 | PARTIAL | GraduationPages.tsx:202–349 | Preview/submit; mẫu chính thức và gửi cơ quan quản lý cần xác nhận. |
| 5.13 | BC-04 / D §15 | Chứng chỉ khi in | PARTIAL | GraduationPages.tsx:350–453,454–556 | Preview/print/list; phôi và quy tắc số chính thức chờ duyệt. |
| 5.14 | BC-05 / D §11,17 | Phiếu nhiều khoản | OK | BillingPages.tsx:230–586,587–704; PortalScopedLists.tsx:185–end | NĐT lập phiếu scoped, preview API, xem lịch sử; không tự ghi nhận thu tiền. |
| 5.15 | BC-05 / D §17 | Hóa đơn, duyệt chi | PARTIAL | BillingPages.tsx:930–1518 | Form, duyệt, chi; hạn mức, loại và VAT cần UAT theo cấu hình. |
| 5.16 | BC-05 / D §17 | Phương thức thanh toán | PARTIAL | BillingPages.tsx:113–210; format.ts:20–30 | Các phương thức theo enum; quy tắc tài chính cần xác nhận. |
| 5.17 | BC-05 / D §16 | Tập sân thu phí | PARTIAL | BillingPages.tsx:1519–1924; PortalPages.tsx:306–480 | Đăng ký/thu hộ/nộp; giá tập sân chưa cấu hình, API từ chối khi thiếu. |
| 6.1 | BC-06 / D §18 | Tài liệu và văn bản | PARTIAL | DocumentsPages.tsx:118–646,647–755 | CRUD/metadata/download; giới hạn file/mốc quy định cần xác nhận. |
| 6.3 | BC-06 / D §18.3 | Tỷ lệ đạt lần đầu | PARTIAL | DocumentsPages.tsx:767–917 | Dashboard thật, data limitations; D8 lịch sử thiếu chưa chốt. |
| 6.4 | BC-06 / D §18.3 | Chỉ tiêu chất lượng | BLOCKED | SettingsPage.tsx:1035–1137; DocumentsPages.tsx:767–917 | D5/D6: giá trị mục tiêu và ngưỡng hài lòng phải được xác nhận; không tự gán. |
| 6.5 | BC-06 / D §18.3 | Đánh giá HV | PARTIAL | DocumentsPages.tsx:918–1036; PortalPages.tsx:561–709 | Score 1–5; chính sách cập nhật sau gửi D7 chưa duyệt. |
| 6.6 | BC-06 / D §19.1 | OWNER tổng hợp | PARTIAL | FinancePages.tsx:166–384,840–976; src/auth/permissions.ts:79–109 | Không mở danh sách quản trị; kiểm tra đủ UAT OWNER theo năm. |
| 6.7 | BC-06 / D §19.2 | Portal NĐT | PARTIAL | PortalPages.tsx:108–243; PortalScopedLists.tsx:115–end; BillingPages.tsx:230–704 | Đã bổ sung học viên, ghi danh, phiếu, công nợ. Thiếu kỳ sát hạch gần nhất toàn nhóm và cảnh báo chi tiết; chưa E2E. |
| 6.8 | BC-06 / D §19.3 | Portal GV | PARTIAL | PortalPages.tsx:244–540; PortalScopedLists.tsx:22–184 | Danh sách HV/tiến độ, lịch, tài liệu, tập sân; ảnh/thẻ, xe và kỳ thi, quyền nhập buổi học chưa hoàn tất. |
| 6.9 | BC-06 / D §19.3 | Portal HV | PARTIAL | PortalPages.tsx:541–end | Tiến độ chính thức, việc còn thiếu, lịch, SBD/kết quả/lệ phí; xác nhận UAT, chi tiết kỳ thi sắp tới. |
| 6.10 | BC-06 / D §19.3 | Luyện thi độc lập | OK | PortalPages.tsx:561–709 | Link /practice và chú thích không cộng giờ học chính thức. |
| 7.1 | BC-00/07 | Xét xe step 0 | PARTIAL | OperationsPages.tsx:47–119; VehiclesPage.tsx:406–507 | FE có thao tác; hồi quy API step 0 cần kiểm thử trực tiếp. |

Counts for recovered entries only: OK=11, PARTIAL=28, BLOCKED=2. Do not calculate whole-system coverage from this subset.

## Additional explicit gaps and BC-07 acceptance checks

| Requirement reference | Requirement | Status | Evidence | Reason / remaining action |
|---|---|---|---|---|
| D §11.1 / §19.2 | Tiếp nhận NĐT | PARTIAL | StudentsPage.tsx:272–591; src/auth/permissions.ts:79–99 | NĐT hiện chỉ portal riêng, cần nguồn khóa scoped và quy tắc gán; không mở admin. |
| D §19.3 | GV chụp giấy tờ/tải ảnh/in thẻ | MISSING | PortalPages.tsx:482–540; PortalScopedLists.tsx:22–184 | Chưa có thao tác trong portal; kiểm tra quyền API và mẫu thẻ trước khi triển khai. |
| BC-06 pending | GV ghi nhận kết quả buổi học | BLOCKED | src/auth/backend-permissions.ts; PortalPages.tsx:482–540 | Quy tắc và quyền ghi chưa duyệt; không cấp schedule:manage. |
| BC-07.1 / BRP-C3 | Reversal/hoàn tiền | BLOCKED | BillingPages.tsx:587–704; FinancePages.tsx:385–696 | Chưa có quy tắc/API reversal được xác nhận; không chỉnh/xóa giao dịch. |
| BC-07.2 / BRP-C10 | Bảng payments riêng | BLOCKED | BillingPages.tsx:587–704 | Phụ thuộc yêu cầu kế toán và backend; chỉ đọc history hiện có. |
| BC-07 | Vi phạm C08, xét xe, audit | OK | OperationsPages.tsx:120–278,324–506,534–664 | Source thật thay mock lịch sử; chưa thực hiện UAT mới. |
| BC-07 | UAT 12 vai trò + file mẫu | BLOCKED | tests/unit/auth/permissions.test.ts; tests/e2e/ | Cần dữ liệu fixture/DEV đã duyệt, tài khoản theo vai trò, mẫu chính thức. |
| API contract | Giới hạn phân trang picker | DIVERGED | SchedulesPage.tsx:393; ExamsPages.tsx:115; BillingPages.tsx:1520–1560 | Một số listStudents per_page=500 trong khi ListStudentsParams max=100. Cần xử lý phân trang thật, không chỉ hạ limit làm mất dữ liệu. |
| BC-00.5 / D §18.1 | Giới hạn/nén ảnh | BLOCKED | StudentsPage.tsx:628–779; DocumentsPages.tsx:185–288 | Tài liệu ghi 1,5 MB; giới hạn theo loại ảnh/file chưa được thống nhất. |
| BC-07 | Quality Gate / E2E | PARTIAL | package.json; tests/unit/; tests/e2e/ | Chạy lại typecheck/lint/test/build; gate không đồng nghĩa UAT. |

## Implemented in this session
- PortalScopedLists.tsx: scoped searchable/paginated student list for investor and teacher; scoped enrollment lookup and lazy progress detail; investor submissions list and read-only detail with payment history.
- BillingPages.tsx: reuse submission create dialog with investor quota options, no unrestricted course query for investor, mandatory preview, fixed investor; no payment action in scoped detail. Existing staff workflow preserved.
- portal-scope.ts: role, linked entity, required permissions; quota course deduplication and reject mismatched investor. Unit tests in tests/unit/components/features/admin/portal-scope.test.ts.
- PortalPages.tsx: student missing training domains and missing configuration warnings, upcoming schedule filter. Preserve earlier teacher shift/validation and nine-step label changes.
- No mock API fallback, no new package, no official attendance credit from practice.

## Verification
Run required commands on the final working tree; capture exit codes in session report. Unit tests and build alone do not establish live RBAC/portal workflow UAT. Do not mark completionAllowed=true without genuine Quality Gate result.
