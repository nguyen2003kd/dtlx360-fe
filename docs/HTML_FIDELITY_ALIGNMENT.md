# DTLX360 – HTML Fidelity Alignment

## Source and scope
Reference: `index(2).html`, effective V4 NAV (lines 769–807, 1442–1445, 1495–1496). The default BOARD_MEMBER excludes detailed ledger, payroll and approvals. The 14-role order and 97 menu entries across roles are represented in `src/configs/html-fidelity.ts`. Menu metadata does not grant permissions. Existing OWNER remains supported by the original FE navigation until BE changes its contract.

Preview uses local presentation only, empty/unknown data, disabled persistence and no simulated API success. It is DEV-only and accessible directly at /admin/role-preview, without a login-page link. Real FE groups existing permitted routes under the HTML menu, retains permitted features outside the HTML in a separate group, and keeps workspace/profile utilities. No RBAC, generated API or BE changes.

## Screen-by-screen comparison
P = reference presentation implemented; R = existing real API route retained/grouped; G = unresolved API, permission, interaction or visual fidelity gap. None of these labels constitutes browser/UAT acceptance.

| HTML screen | Source anchor | Preview | Real FE route(s) | Remaining gap |
|---|---|---|---|---|
| Tổng quan HĐQT | vHdqt | P, KPI and chart structure | — | G: 3 new company roles, scoped metrics and authority |
| Tổng quan | vTongquan | P | overview | G: exact KPI ordering/visual comparison |
| Quy trình khoá học | vQuytrinh | P, stage sequence | workflow | G: exact cards/count table parity |
| Cảnh báo hồ sơ | vCanhbao | P | alerts, violations | G: compare filters and import dialog end-to-end |
| Khoá học – báo cáo 1 | vKhoahoc | P | courses, report1 | G: exact plan/form layout |
| Học viên | vHocvien, formHv4 | P | students | G: verify QR and document upload/form parity |
| Chứng chỉ, thẻ học viên | vChungchi | P | certificates, report2 | G: exact tabs; scoped card image, bulk print, dossier export |
| Lịch cabin – DAT | vLichdat | P | cabins, dat | G: original stacked layout vs grouped real tabs; scheduling constraints |
| Kỳ sát hạch | vSathach | P | exams, candidates, graduation, graduation-sessions, graduation-results | G: original tabs, fee/result/retake interaction parity |
| Giờ tập sân sát hạch | vGiotap | P | yard-bookings | G: verify form, eligibility, collection/remittance |
| Giáo viên | vGiaovien (V4) | P | teachers | G: exact form and filters |
| Xe tập lái | vXe | P | vehicles | G: exact document/filter layout |
| Xét xe – giấy phép tập lái | V4 inspection view | P | inspections | G: exact form/status transitions |
| Nhà đầu tư | vNhadautu | P | investors | G: exact table columns and form parity |
| Phân bổ lưu lượng | vLuuluong | P | allocation | G: verify allocation inputs and carry-over |
| Phiếu nộp hồ sơ | phieuForm and submission view | P | submissions | G: verify eligible multi-select, six fee categories and payment |
| Tài chính | vTaichinh | P, KPI/chart structure | finance, reconcile, finance-alerts | G: dashboard permission and full report dimensions |
| Sổ thu chi | vThuchi | P | transactions, expenses | G: generic ledger create/edit/delete contract; invoice actions already exist |
| Lương và bảo hiểm | vLuong | P | — | G: payroll/staff/insurance/monthly posting API |
| Ngân sách | vNgansach | P | — | G: annual estimate, unit price and actual comparison API |
| Duyệt chi | vDuyetchi | P | — | G: general approval by role/amount; vehicle invoice approve/reject is separate |
| Báo cáo | vBaocao | P | — | G: standalone HĐQT report, month/quarter/year dimensions; existing finance report/export retained |
| Nhập và kết nối dữ liệu | vKetnoi | P | Existing imports in corresponding modules | G: separate connection screen, teacher import, integrations; other module import references consolidated in preview; no real DB backup |
| Nhật ký | vNhatky | P | audit | G: exact columns and filtering |
| Giáo án, tài liệu | vTailieu | P | documents, regulations | G: upload constraints, file access and exact layout |
| Nhóm của tôi | vNhom | P, grouped portal | my-group | R: reorganized existing data; G: scoped exam/fee and detailed alerts |
| Hôm nay | vHomnay | P, phone view | my-teaching | R: shared phone layout; G: per-student cards, vehicle/license, exam list, card images |
| Tiến độ của tôi | vTiendo | P, nine stages and progress | my-learning, documents | R: stage timeline/metrics; G: exact block order and center contact API |
| Cài đặt | vCaidat | P | settings | G: exact section/field mappings |
| Tài khoản và phân quyền | vTaikhoan | P | accounts | G: BE still supports 12 existing roles; 3 proposed company roles and flags need new contract |

## Implementation
- Shared mapping: src/configs/html-fidelity.ts.
- Preview: role-preview-model.ts, html-preview-schema.ts, RolePreviewCenter.tsx, RolePreviewScreen.tsx.
- Real FE: TrainingPreview.tsx, PortalPages.tsx; shared PortalPresentation.tsx.
- Tests: role-preview-model.test.ts checks each role's independently transcribed menu order, mapping, restricted portals and RBAC intersection.
- Existing APIs and guards preserved. Where a grouped route is denied it is not linked. Unsupported primary modules are marked as gaps in the workspace.

## Limits
This is a menu/navigation and reference-presentation alignment pass, not pixel-perfect conversion of all original forms and interactions. Existing real pages retain their current implementation; screenshot comparison and role-by-role live API UAT have not been performed. Preview cannot substitute for missing API functionality. Do not deploy or alter permissions to close a visual gap. No commit, push or deployment requested.
