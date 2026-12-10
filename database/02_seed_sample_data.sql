-- ============================================================================
-- ACCWORK — DỮ LIỆU MẪU CHUẨN ĐỂ TẠO DATA POSTGRESQL NHANH
-- Chạy file này SAU KHI đã chạy 01_schema_postgresql.sql
-- ============================================================================

BEGIN;

INSERT INTO staff_members (id, workspace_id, display_name, short_name, title, department, role, active)
VALUES
  ('staff_admin', 'main', 'Phạm Văn Quốc', 'Quốc', 'Kế toán trưởng', 'Ban Giám Đốc', 'ADMIN', TRUE),
  ('staff_hvan',  'main', 'Nguyễn Thị Hải Vân', 'H Vân', 'Kế toán tổng hợp', 'Kế toán Thuế', 'FULL_ACCESS', TRUE),
  ('staff_cthuy', 'main', 'Trần Thị Thúy', 'C Thúy', 'Kế toán viên', 'Kế toán Thuế', 'FULL_ACCESS', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO companies (
  id, workspace_id, order_index, internal_code, name, tax_code,
  entity_type, business_type, filing_frequency,
  assigned_staff_id, assigned_staff_name, status,
  has_loan, loan_doc_status, loan_note,
  debt_reconciliation_sent, debt_note, notes
) VALUES
  (
    'comp_dn001', 'main', 1, 'DN001', 'Công ty TNHH Hà Nam Ninh', '0700765685',
    'DOANH_NGHIEP', 'Thương mại VLXD', 'THANG',
    'staff_hvan', 'H Vân', 'DANG_HOAT_DONG',
    TRUE, 'THIEU_HO_SO', 'Thiếu khế ước nhận nợ tháng 08',
    TRUE, 'Đã gửi ĐCCN hết Q3', 'Kê khai theo tháng + Tài nguyên'
  ),
  (
    'comp_hkd001', 'main', 1, 'HKD001', 'Hộ KD Cửa hàng Minh Phát', '8012345678',
    'HO_KINH_DOANH', 'Bán lẻ tạp hóa', 'QUY',
    'staff_cthuy', 'C Thúy', 'DANG_HOAT_DONG',
    FALSE, 'KHONG_VAY', '',
    FALSE, '', 'Xuất hóa đơn máy tính tiền'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO tax_types (id, workspace_id, code, name, default_period_type, apply_to_all)
VALUES
  ('tt_gtgt',      'main', 'GTGT',       'Tờ khai Thuế GTGT (01/GTGT)', 'QUY',   TRUE),
  ('tt_05kk',      'main', '05/KK-TNCN', 'Tờ khai khấu trừ TNCN (05/KK-TNCN)', 'QUY', TRUE),
  ('tt_tainguyen', 'main', 'TAI_NGUYEN', 'Tờ khai Thuế Tài nguyên (01/TAIN)', 'THANG', FALSE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO tax_type_companies (tax_type_id, company_id)
VALUES ('tt_tainguyen', 'comp_dn001')
ON CONFLICT DO NOTHING;

INSERT INTO tax_filings (
  id, workspace_id, company_id, tax_type_id, year, period_type, period_key,
  has_bang_ke, has_to_khai, submitted_pending, accepted, note, updated_by_name
) VALUES
  ('tf_dn001_gtgt_t9', 'main', 'comp_dn001', 'tt_gtgt', 2026, 'THANG', 'T9',
   TRUE, TRUE, FALSE, TRUE, 'Còn khấu trừ chuyển kỳ sau', 'H Vân'),
  ('tf_hkd001_gtgt_q3', 'main', 'comp_hkd001', 'tt_gtgt', 2026, 'QUY', 'Q3',
   TRUE, TRUE, TRUE, FALSE, 'Đã nộp chờ cơ quan thuế chấp nhận', 'C Thúy')
ON CONFLICT (company_id, tax_type_id, year, period_key) DO NOTHING;

INSERT INTO bank_accounts (
  id, workspace_id, company_id, bank_name, account_number, year,
  client_sent_months, entered_months, note
) VALUES
  (
    'bank_dn001_vtb', 'main', 'comp_dn001', 'VietinBank', '102010002442152', 2026,
    ARRAY['T1','T2','T3','T4','T5','T6','T7','T8','T9'],
    ARRAY['T1','T2','T3','T4','T5','T6','T7','T8'],
    'Đã nhập xong T1-T8, còn T9 chờ đối chiếu phí'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO portal_credentials (
  id, workspace_id, company_id, category, portal_name, url, username, password, pin_code
) VALUES
  ('pt_dn001_thue', 'main', 'comp_dn001', 'THUE_DVC', 'Dịch vụ công Thuế',
   'https://dichvucong.gdt.gov.vn/tthc/homelogin', '0700765685-QL', 'AccS2022@@', '123456'),
  ('pt_dn001_misa', 'main', 'comp_dn001', 'HD_BAN_RA', 'MISA Meinvoice',
   'https://app.meinvoice.vn', 'ketoan@hanamninh.vn', 'Misa@2026', '')
ON CONFLICT (id) DO NOTHING;

INSERT INTO data_entries (
  id, workspace_id, company_id, year, software_mode, assigned_staff_name,
  last_completed_month, months, general_note
) VALUES
  (
    'de_dn001_2026', 'main', 'comp_dn001', 2026, 'MISA ASP', 'H Vân', 8,
    '{"T8":{"cm":24,"km":3,"mtt":0,"dauRa":18,"done":true,"note":"Đã khớp bảng kê"}}'::jsonb,
    'Đã khóa sổ nhập liệu hết Tháng 8/2026'
  )
ON CONFLICT (company_id, year) DO NOTHING;

INSERT INTO agency_contacts (
  id, workspace_id, company_id, department, role_label, full_name, phone, zalo_name, note
) VALUES
  (
    'ac_dn001_thue', 'main', 'comp_dn001', 'CAN_BO_THUE',
    'Chuyên quản Thuế Chi cục khu vực', 'Anh Nguyễn Văn Tuấn', '0912345678',
    'Tuấn Thuế Phủ Lý', 'Liên hệ khi cần giải trình tờ khai bổ sung'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO daily_tasks (
  id, workspace_id, request_date, due_date, company_id, company_name,
  title, description, status, priority, assigned_to_staff_id, assigned_to_name,
  assigned_by_name, attention_note
) VALUES
  (
    'task_dn001_01', 'main', CURRENT_DATE, CURRENT_DATE + INTERVAL '3 days',
    'comp_dn001', 'Công ty TNHH Hà Nam Ninh',
    'Lấy khế ước nhận nợ T8 và hạch toán sao kê T9 VietinBank',
    'Nhắc giám đốc chụp ảnh khế ước qua Zalo và gửi bảng sao kê T9',
    'DA_NHAN', 'CAO', 'staff_hvan', 'H Vân', 'Quốc', 'Ưu tiên xử lý trước kỳ báo cáo'
  )
ON CONFLICT (id) DO NOTHING;

COMMIT;
