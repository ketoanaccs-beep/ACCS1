import { PeriodType, PortalCategory, PortalPreset, TaxDeadlineConfig, VietnamBank } from '../types/models';

export const DEFAULT_VIETNAM_BANKS: VietnamBank[] = [
  { id: 'vcb', shortName: 'Vietcombank', fullName: 'Ngân hàng TMCP Ngoại thương Việt Nam', binCode: '970436', swiftCode: 'BFTVVNVX', colorHex: '#047857', bgTint: '#ecfdf5' },
  { id: 'ctg', shortName: 'VietinBank', fullName: 'Ngân hàng TMCP Công Thương Việt Nam', binCode: '970415', swiftCode: 'ICBVVNVX', colorHex: '#0369a1', bgTint: '#f0f9ff' },
  { id: 'bidv', shortName: 'BIDV', fullName: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam', binCode: '970418', swiftCode: 'BIDVVNVX', colorHex: '#0f766e', bgTint: '#f0fdfa' },
  { id: 'agri', shortName: 'Agribank', fullName: 'Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam', binCode: '970405', swiftCode: 'VBAAVNVX', colorHex: '#be123c', bgTint: '#fff1f2' },
  { id: 'tcb', shortName: 'Techcombank', fullName: 'Ngân hàng TMCP Kỹ Thương Việt Nam', binCode: '970407', swiftCode: 'VTCBVNVX', colorHex: '#dc2626', bgTint: '#fef2f2' },
  { id: 'mb', shortName: 'MB', fullName: 'Ngân hàng TMCP Quân đội (MBBank)', binCode: '970422', swiftCode: 'MSCBVNVX', colorHex: '#3730a3', bgTint: '#eef2ff' },
  { id: 'acb', shortName: 'ACB', fullName: 'Ngân hàng TMCP Á Châu', binCode: '970416', swiftCode: 'ASCBVNVX', colorHex: '#1d4ed8', bgTint: '#eff6ff' },
  { id: 'vpb', shortName: 'VPBank', fullName: 'Ngân hàng TMCP Việt Nam Thịnh Vượng', binCode: '970432', swiftCode: 'VPBKVNVX', colorHex: '#15803d', bgTint: '#f0fdf4' },
  { id: 'stb', shortName: 'Sacombank', fullName: 'Ngân hàng TMCP Sài Gòn Thương Tín', binCode: '970403', swiftCode: 'SGTTVNVX', colorHex: '#0e7490', bgTint: '#ecfeff' },
  { id: 'hdb', shortName: 'HDBank', fullName: 'Ngân hàng TMCP Phát triển TP. Hồ Chí Minh', binCode: '970437', swiftCode: 'HDBCVNVX', colorHex: '#b45309', bgTint: '#fffbeb' },
  { id: 'tpb', shortName: 'TPBank', fullName: 'Ngân hàng TMCP Tiên Phong', binCode: '970423', swiftCode: 'TPBVVNVX', colorHex: '#6d28d9', bgTint: '#f5f3ff' },
  { id: 'vib', shortName: 'VIB', fullName: 'Ngân hàng TMCP Quốc tế Việt Nam', binCode: '970441', swiftCode: 'VNIBVNVX', colorHex: '#c2410c', bgTint: '#fff7ed' },
  { id: 'shb', shortName: 'SHB', fullName: 'Ngân hàng TMCP Sài Gòn - Hà Nội', binCode: '970443', swiftCode: 'SHBAVNVX', colorHex: '#9a3412', bgTint: '#ffedd5' },
  { id: 'eib', shortName: 'Eximbank', fullName: 'Ngân hàng TMCP Xuất Nhập khẩu Việt Nam', binCode: '970431', swiftCode: 'EBVIVNVX', colorHex: '#0284c7', bgTint: '#e0f2fe' },
  { id: 'msb', shortName: 'MSB', fullName: 'Ngân hàng TMCP Hàng Hải Việt Nam', binCode: '970426', swiftCode: 'MCOBVNVX', colorHex: '#be185d', bgTint: '#fdf2f8' },
  { id: 'ocb', shortName: 'OCB', fullName: 'Ngân hàng TMCP Phương Đông', binCode: '970448', swiftCode: 'ORCOVNVX', colorHex: '#166534', bgTint: '#dcfce7' },
  { id: 'seab', shortName: 'SeABank', fullName: 'Ngân hàng TMCP Đông Nam Á', binCode: '970440', swiftCode: 'SEAVVNVX', colorHex: '#9f1239', bgTint: '#ffe4e6' },
  { id: 'lpb', shortName: 'LPBank', fullName: 'Ngân hàng TMCP Lộc Phát Việt Nam', binCode: '970449', swiftCode: 'LVBKVNVX', colorHex: '#a16207', bgTint: '#fef9c3' },
  { id: 'nab', shortName: 'Nam A Bank', fullName: 'Ngân hàng TMCP Nam Á', binCode: '970428', swiftCode: 'NAMAVNVX', colorHex: '#0369a1', bgTint: '#e0f2fe' },
  { id: 'bab', shortName: 'Bac A Bank', fullName: 'Ngân hàng TMCP Bắc Á', binCode: '970409', swiftCode: 'NASCVNVX', colorHex: '#854d0e', bgTint: '#fef3c7' },
  { id: 'abb', shortName: 'ABBANK', fullName: 'Ngân hàng TMCP An Bình', binCode: '970425', swiftCode: 'ABBKVNVX', colorHex: '#0d9488', bgTint: '#ccfbf1' },
  { id: 'pvcb', shortName: 'PVcomBank', fullName: 'Ngân hàng TMCP Đại Chúng Việt Nam', binCode: '970412', swiftCode: 'WBVNVNVX', colorHex: '#ca8a04', bgTint: '#fefce8' },
  { id: 'vab', shortName: 'VietABank', fullName: 'Ngân hàng TMCP Việt Á', binCode: '970427', swiftCode: 'VNACVNVX', colorHex: '#1e40af', bgTint: '#dbeafe' },
  { id: 'ncb', shortName: 'NCB', fullName: 'Ngân hàng TMCP Quốc Dân', binCode: '970419', swiftCode: 'NVBAVNVX', colorHex: '#2563eb', bgTint: '#eff6ff' },
  { id: 'klb', shortName: 'KienlongBank', fullName: 'Ngân hàng TMCP Kiên Long', binCode: '970452', swiftCode: 'KLBKVNVX', colorHex: '#059669', bgTint: '#d1fae5' },
  { id: 'sgb', shortName: 'Saigonbank', fullName: 'Ngân hàng TMCP Sài Gòn Công Thương', binCode: '970400', swiftCode: 'SBITVNVX', colorHex: '#4338ca', bgTint: '#e0e7ff' },
  { id: 'bvb', shortName: 'BVBank', fullName: 'Ngân hàng TMCP Bản Việt', binCode: '970454', swiftCode: 'VCBCVNVX', colorHex: '#7e22ce', bgTint: '#f3e8ff' },
  { id: 'bvb2', shortName: 'BaoViet Bank', fullName: 'Ngân hàng TMCP Bảo Việt', binCode: '970438', swiftCode: 'BVBVVNVX', colorHex: '#1d4ed8', bgTint: '#dbeafe' },
  { id: 'vietbank', shortName: 'VietBank', fullName: 'Ngân hàng TMCP Việt Nam Thương Tín', binCode: '970433', swiftCode: 'VNTTVNVX', colorHex: '#b91c1c', bgTint: '#fee2e2' },
  { id: 'pgb', shortName: 'PGBank', fullName: 'Ngân hàng TMCP Thịnh vượng và Phát triển', binCode: '970430', swiftCode: 'PGBLVNVX', colorHex: '#047857', bgTint: '#ecfdf5' },
  { id: 'vikki', shortName: 'Vikki Bank', fullName: 'Ngân hàng Số Vikki (tiền thân Đông Á Bank)', binCode: '970406', swiftCode: 'EACBVNVX', colorHex: '#4f46e5', bgTint: '#eef2ff' },
  { id: 'mbv', shortName: 'MBV', fullName: 'Ngân hàng TNHH MTV Việt Nam Hiện Đại (tiền thân OceanBank)', binCode: '970414', swiftCode: 'OJBAVNVX', colorHex: '#0284c7', bgTint: '#f0f9ff' },
  { id: 'gpb', shortName: 'GPBank', fullName: 'Ngân hàng TM TNHH MTV Dầu Khí Toàn Cầu', binCode: '970408', swiftCode: 'GBNKVNVX', colorHex: '#334155', bgTint: '#f1f5f9' },
  { id: 'vcbneo', shortName: 'VCBNeo', fullName: 'Ngân hàng TM TNHH MTV Ngoại thương Công nghệ số (CBBank)', binCode: '970444', swiftCode: 'GTBAVNVX', colorHex: '#15803d', bgTint: '#f0fdf4' },
  { id: 'shinhan', shortName: 'Shinhan Bank', fullName: 'Ngân hàng TNHH MTV Shinhan Việt Nam', binCode: '970424', swiftCode: 'SHBKVNVX', colorHex: '#1e3a8a', bgTint: '#eff6ff' },
  { id: 'hsbc', shortName: 'HSBC', fullName: 'Ngân hàng TNHH MTV HSBC (Việt Nam)', binCode: '458761', swiftCode: 'HSBCVNVX', colorHex: '#b91c1c', bgTint: '#fef2f2' },
  { id: 'scb', shortName: 'Standard Chartered', fullName: 'Ngân hàng TNHH MTV Standard Chartered Việt Nam', binCode: '970410', swiftCode: 'SCBLVNVX', colorHex: '#0f766e', bgTint: '#f0fdfa' },
  { id: 'woori', shortName: 'Woori Bank', fullName: 'Ngân hàng TNHH MTV Woori Việt Nam', binCode: '970457', swiftCode: 'HVBKVNVX', colorHex: '#0369a1', bgTint: '#e0f2fe' },
  { id: 'uob', shortName: 'UOB', fullName: 'Ngân hàng TNHH MTV United Overseas Bank (Việt Nam)', binCode: '970458', swiftCode: 'UOVBVNVX', colorHex: '#1e40af', bgTint: '#eff6ff' },
  { id: 'public', shortName: 'Public Bank', fullName: 'Ngân hàng TNHH MTV Public Việt Nam', binCode: '970439', swiftCode: 'VIDPVNVX', colorHex: '#9f1239', bgTint: '#fff1f2' },
  { id: 'ivb', shortName: 'Indovina Bank', fullName: 'Ngân hàng TNHH Indovina (IVB)', binCode: '970434', swiftCode: 'IABBVNVX', colorHex: '#7c2d12', bgTint: '#ffedd5' },
  { id: 'vrb', shortName: 'VRB', fullName: 'Ngân hàng Liên doanh Việt - Nga', binCode: '970421', swiftCode: 'VRBAVNVX', colorHex: '#4338ca', bgTint: '#eef2ff' },
  { id: 'cimb', shortName: 'CIMB', fullName: 'Ngân hàng TNHH MTV CIMB Việt Nam', binCode: '422589', swiftCode: 'CIBBVNVN', colorHex: '#991b1b', bgTint: '#fef2f2' },
  { id: 'coop', shortName: 'Co-opBank', fullName: 'Ngân hàng Hợp tác xã Việt Nam', binCode: '970446', swiftCode: 'COOPVNVX', colorHex: '#15803d', bgTint: '#f0fdf4' },
  { id: 'vbsp', shortName: 'VBSP (NHCSXH)', fullName: 'Ngân hàng Chính sách xã hội Việt Nam', binCode: '999888', swiftCode: '', colorHex: '#0e7490', bgTint: '#ecfeff' },
  { id: 'cake', shortName: 'Cake by VPBank', fullName: 'Ngân hàng số Cake by VPBank', binCode: '546034', swiftCode: '', colorHex: '#a21caf', bgTint: '#fdf4ff' },
  { id: 'timo', shortName: 'Timo', fullName: 'Ngân hàng số Timo by BVBank', binCode: '963388', swiftCode: '', colorHex: '#6d28d9', bgTint: '#f5f3ff' },
];

export const DEFAULT_PORTAL_PRESETS: PortalPreset[] = [
  { id: 'pr_thuedvc', label: 'Thuế DVC (gdt.gov.vn)', category: 'THUE_DVC', portalName: 'Dịch vụ công Thuế Nhà Nước', urlTemplate: 'https://dichvucong.gdt.gov.vn/tthc/homelogin', colorHex: '#b91c1c', bgTint: '#fef2f2', note: 'Cổng kê khai & nộp thuế điện tử' },
  { id: 'pr_thuedt', label: 'Thuế Điện Tử (thuedientu)', category: 'THUE_DVC', portalName: 'Thuế Điện Tử (eTax)', urlTemplate: 'https://thuedientu.gdt.gov.vn', colorHex: '#9f1239', bgTint: '#fff1f2', note: 'eTax doanh nghiệp / cá nhân' },
  { id: 'pr_hddttct', label: 'HĐĐT Tổng cục Thuế', category: 'HDDT_TCT', portalName: 'Hóa đơn điện tử TCT', urlTemplate: 'https://hoadondientu.gdt.gov.vn', colorHex: '#1d4ed8', bgTint: '#eff6ff', note: 'Tra cứu hóa đơn đầu vào/đầu ra TCT' },
  { id: 'pr_meinvoice', label: 'MISA Meinvoice', category: 'HD_BAN_RA', portalName: 'MISA Meinvoice', urlTemplate: 'https://app.meinvoice.vn/v3/account/login', colorHex: '#0284c7', bgTint: '#f0f9ff', note: 'Hóa đơn điện tử MISA' },
  { id: 'pr_viettel', label: 'Viettel S-Invoice', category: 'HD_BAN_RA', portalName: 'Viettel S-Invoice', urlTemplate: 'https://vinvoice.viettel.vn/auth/login', colorHex: '#dc2626', bgTint: '#fef2f2', note: 'Hóa đơn điện tử Viettel' },
  { id: 'pr_vnpt', label: 'VNPT Invoice', category: 'HD_BAN_RA', portalName: 'VNPT Invoice', urlTemplate: 'https://[MST]-tt78cadmin.vnpt-invoice.com.vn', colorHex: '#0e7490', bgTint: '#ecfeff', note: 'Hóa đơn điện tử VNPT' },
  { id: 'pr_easy', label: 'EasyInvoice', category: 'HD_BAN_RA', portalName: 'EasyInvoice', urlTemplate: 'https://[MST].easyinvoice.com.vn', colorHex: '#047857', bgTint: '#ecfdf5', note: 'Hóa đơn điện tử Softdreams' },
  { id: 'pr_bkav', label: 'BKAV eHoadon', category: 'HD_BAN_RA', portalName: 'BKAV eHoadon', urlTemplate: 'https://van.ehoadon.vn', colorHex: '#b45309', bgTint: '#fffbeb', note: 'Hóa đơn điện tử BKAV' },
  { id: 'pr_fpt', label: 'FPT eInvoice', category: 'HD_BAN_RA', portalName: 'FPT eInvoice', urlTemplate: 'https://einvoice.fpt.com.vn', colorHex: '#c2410c', bgTint: '#fff7ed', note: 'Hóa đơn điện tử FPT' },
  { id: 'pr_cyber', label: 'CyberBill', category: 'HD_BAN_RA', portalName: 'CyberBill', urlTemplate: 'https://hoadon.cyberbill.vn', colorHex: '#4338ca', bgTint: '#eef2ff', note: 'Hóa đơn điện tử CyberLotus' },
  { id: 'pr_hilo', label: 'Hilo Invoice', category: 'HD_BAN_RA', portalName: 'Hilo Invoice', urlTemplate: 'https://[MST]-admin.hilo.com.vn', colorHex: '#0f766e', bgTint: '#f0fdfa', note: 'Hóa đơn điện tử Hilo' },
  { id: 'pr_misa_asp', label: 'MISA ASP', category: 'PHAN_MEM_KT', portalName: 'MISA ASP Kế toán', urlTemplate: 'https://asp.misa.vn', colorHex: '#6d28d9', bgTint: '#f5f3ff', note: 'Nền tảng kế toán dịch vụ MISA ASP' },
  { id: 'pr_fast', label: 'Fast Accounting Online', category: 'PHAN_MEM_KT', portalName: 'Fast Accounting Online', urlTemplate: 'https://online.fast.com.vn', colorHex: '#0369a1', bgTint: '#f0f9ff', note: 'Phần mềm kế toán Fast' },
  { id: 'pr_bhxh_dvc', label: 'BHXH Dịch vụ công', category: 'BHXH', portalName: 'Dịch vụ công BHXH', urlTemplate: 'https://dichvucong.baohiemxahoi.gov.vn', colorHex: '#15803d', bgTint: '#f0fdf4', note: 'Cổng DVC Bảo hiểm xã hội VN' },
  { id: 'pr_bhxh_efy', label: 'BHXH EFY / VNPT IVAN', category: 'BHXH', portalName: 'Kê khai BHXH EFY', urlTemplate: 'https://baohiemxahoidientu.vn', colorHex: '#166534', bgTint: '#dcfce7', note: 'Cổng I-VAN kê khai BHXH' },
  { id: 'pr_dkkd', label: 'Đăng ký kinh doanh', category: 'KHAC', portalName: 'Cổng ĐKKD Quốc gia', urlTemplate: 'https://dangkykinhdoanh.gov.vn', colorHex: '#475569', bgTint: '#f1f5f9', note: 'Tra cứu & nộp hồ sơ sở KHĐT' },
];

const FALLBACK_PALETTE = [
  { colorHex: '#047857', bgTint: '#ecfdf5' },
  { colorHex: '#0369a1', bgTint: '#f0f9ff' },
  { colorHex: '#6d28d9', bgTint: '#f5f3ff' },
  { colorHex: '#b45309', bgTint: '#fffbeb' },
  { colorHex: '#be123c', bgTint: '#fff1f2' },
  { colorHex: '#0e7490', bgTint: '#ecfeff' },
  { colorHex: '#4338ca', bgTint: '#eef2ff' },
  { colorHex: '#15803d', bgTint: '#f0fdf4' },
  { colorHex: '#c2410c', bgTint: '#fff7ed' },
  { colorHex: '#7e22ce', bgTint: '#f3e8ff' },
];

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function normalizeBankText(str: string): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const BANK_ALIAS_TO_ID: Record<string, string> = {
  // Vietcombank
  vcb: 'vcb',
  vietcombank: 'vcb',
  vietcom: 'vcb',
  ngoaithuong: 'vcb',
  nhngoaithuong: 'vcb',
  nhnt: 'vcb',
  // VietinBank
  ctg: 'ctg',
  vietinbank: 'ctg',
  viettinbank: 'ctg',
  viettin: 'ctg',
  vietin: 'ctg',
  congthuong: 'ctg',
  nhcongthuong: 'ctg',
  nhct: 'ctg',
  icb: 'ctg',
  // BIDV
  bidv: 'bidv',
  bid: 'bidv',
  dautuvaphattrien: 'bidv',
  dautuphattrien: 'bidv',
  // Agribank
  agri: 'agri',
  agribank: 'agri',
  agrybank: 'agri',
  agribankvn: 'agri',
  vbard: 'agri',
  nongnghiep: 'agri',
  nhnongnghiep: 'agri',
  // Techcombank
  tcb: 'tcb',
  techcombank: 'tcb',
  techcom: 'tcb',
  tech: 'tcb',
  kythuong: 'tcb',
  // MB
  mb: 'mb',
  mbb: 'mb',
  mbbank: 'mb',
  quandoi: 'mb',
  nhquandoi: 'mb',
  // ACB
  acb: 'acb',
  achau: 'acb',
  nhachau: 'acb',
  // VPBank
  vpb: 'vpb',
  vpbank: 'vpb',
  vp: 'vpb',
  thinhvuong: 'vpb',
  // Sacombank
  stb: 'stb',
  sacombank: 'stb',
  sacom: 'stb',
  saigonthuongtin: 'stb',
  // HDBank
  hdb: 'hdb',
  hdbank: 'hdb',
  hd: 'hdb',
  // TPBank
  tpb: 'tpb',
  tpbank: 'tpb',
  tp: 'tpb',
  tienphong: 'tpb',
  tienphongbank: 'tpb',
  // VIB
  vib: 'vib',
  quocte: 'vib',
  // SHB
  shb: 'shb',
  saigonhanoi: 'shb',
  // Eximbank
  eib: 'eib',
  eximbank: 'eib',
  exim: 'eib',
  xuatnhapkhau: 'eib',
  // MSB
  msb: 'msb',
  hanghai: 'msb',
  maritimebank: 'msb',
  maritime: 'msb',
  // OCB
  ocb: 'ocb',
  phuongdong: 'ocb',
  // SeABank
  seab: 'seab',
  seabank: 'seab',
  sea: 'seab',
  dongnama: 'seab',
  // LPBank
  lpb: 'lpb',
  lpbank: 'lpb',
  lp: 'lpb',
  lienviet: 'lpb',
  lienvietpostbank: 'lpb',
  locphat: 'lpb',
  // Nam A Bank
  nab: 'nab',
  namabank: 'nab',
  nama: 'nab',
  // Bac A Bank
  bab: 'bab',
  bacabank: 'bab',
  baca: 'bab',
  // ABBANK
  abb: 'abb',
  abbank: 'abb',
  anbinh: 'abb',
  // PVcomBank
  pvcb: 'pvcb',
  pvcombank: 'pvcb',
  pvcom: 'pvcb',
  daichung: 'pvcb',
  // VietABank
  vab: 'vab',
  vietabank: 'vab',
  vieta: 'vab',
  // NCB
  ncb: 'ncb',
  quocdan: 'ncb',
  navibank: 'ncb',
  // KienlongBank
  klb: 'klb',
  kienlongbank: 'klb',
  kienlong: 'klb',
  // Saigonbank
  sgb: 'sgb',
  saigonbank: 'sgb',
  saigoncongthuong: 'sgb',
  // BVBank
  bvb: 'bvb',
  bvbank: 'bvb',
  banviet: 'bvb',
  vietcapital: 'bvb',
  // BaoViet Bank
  baovietbank: 'bvb2',
  baoviet: 'bvb2',
  // VietBank
  vietbank: 'vietbank',
  vietnamthuongtin: 'vietbank',
  // PGBank
  pgb: 'pgb',
  pgbank: 'pgb',
  petrolimex: 'pgb',
  // Vikki / DongA
  vikki: 'vikki',
  vikkibank: 'vikki',
  dongabank: 'vikki',
  donga: 'vikki',
  dab: 'vikki',
  // MBV / OceanBank
  mbv: 'mbv',
  oceanbank: 'mbv',
  daiduong: 'mbv',
  // GPBank
  gpb: 'gpb',
  gpbank: 'gpb',
  daukhi: 'gpb',
  // VCBNeo / CBBank
  vcbneo: 'vcbneo',
  cbbank: 'vcbneo',
  xaydung: 'vcbneo',
  // Foreign & Policy banks
  shinhan: 'shinhan',
  shinhanbank: 'shinhan',
  shbvn: 'shinhan',
  hsbc: 'hsbc',
  scb: 'scb',
  standardchartered: 'scb',
  woori: 'woori',
  wooribank: 'woori',
  uob: 'uob',
  public: 'public',
  publicbank: 'public',
  ivb: 'ivb',
  indovina: 'ivb',
  indovinabank: 'ivb',
  vrb: 'vrb',
  vietnga: 'vrb',
  cimb: 'cimb',
  coop: 'coop',
  coopbank: 'coop',
  hoptacxa: 'coop',
  vbsp: 'vbsp',
  nhcsxh: 'vbsp',
  chinhsach: 'vbsp',
  chinhsachxahoi: 'vbsp',
  cake: 'cake',
  timo: 'timo',
};

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      if (a[i - 1] === b[j - 1]) dp[j] = prev;
      else dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[n];
}

export interface BankMatchResult {
  bankName: string;
  matchedBank: VietnamBank | null;
  matchType: 'exact' | 'alias' | 'fuzzy' | 'unknown';
  rawInput: string;
}

export function resolveBankMatch(
  rawName: string,
  catalog: VietnamBank[] = DEFAULT_VIETNAM_BANKS
): BankMatchResult {
  const cleanedRaw = String(rawName || '').replace(/\s+/g, ' ').trim();
  const norm = normalizeBankText(cleanedRaw);
  if (!norm) {
    return { bankName: 'Chưa rõ NH', matchedBank: null, matchType: 'unknown', rawInput: cleanedRaw };
  }

  // Strip common generic prefixes like "nganhang", "nh", "tmcp", "tnhh", "mtv"
  const normCore = norm
    .replace(/^nganhang/, '')
    .replace(/^nh/, '')
    .replace(/tmcp/g, '')
    .replace(/tnhhmtv/g, '')
    .replace(/vietnam$/g, '');

  // 1. Exact shortName / fullName match
  const exact = catalog.find(
    (b) =>
      normalizeBankText(b.shortName) === norm ||
      normalizeBankText(b.fullName) === norm ||
      (normCore.length >= 2 && normalizeBankText(b.shortName) === normCore)
  );
  if (exact) {
    return { bankName: exact.shortName, matchedBank: exact, matchType: 'exact', rawInput: cleanedRaw };
  }

  // 2. Alias map lookup (handles Viettinbank, TP BANK, LP BANK, Á Châu, VCB, NHCSXH, etc.)
  const aliasId = BANK_ALIAS_TO_ID[norm] || (normCore ? BANK_ALIAS_TO_ID[normCore] : undefined);
  if (aliasId) {
    const byId = catalog.find((b) => b.id === aliasId);
    if (byId) {
      return { bankName: byId.shortName, matchedBank: byId, matchType: 'alias', rawInput: cleanedRaw };
    }
  }

  // 3. Substring containment (e.g. "Ngân hàng Techcombank chi nhánh Hà Nam" -> Techcombank)
  const containsCandidates = catalog
    .filter((b) => {
      const bn = normalizeBankText(b.shortName);
      return bn.length >= 3 && (norm.includes(bn) || (norm.length >= 4 && bn.includes(norm)));
    })
    .sort((a, b) => normalizeBankText(b.shortName).length - normalizeBankText(a.shortName).length);
  if (containsCandidates.length > 0) {
    const best = containsCandidates[0];
    return { bankName: best.shortName, matchedBank: best, matchType: 'alias', rawInput: cleanedRaw };
  }

  // 4. Fuzzy Levenshtein similarity against catalog shortNames & known aliases
  let bestBank: VietnamBank | null = null;
  let bestScore = 0;

  const candidateKeys: Array<{ key: string; bank: VietnamBank }> = [];
  catalog.forEach((b) => {
    const sn = normalizeBankText(b.shortName);
    if (sn.length >= 3) candidateKeys.push({ key: sn, bank: b });
  });
  Object.entries(BANK_ALIAS_TO_ID).forEach(([aliasKey, id]) => {
    if (aliasKey.length < 4) return;
    const b = catalog.find((x) => x.id === id);
    if (b) candidateKeys.push({ key: aliasKey, bank: b });
  });

  const target = normCore.length >= 3 ? normCore : norm;
  if (target.length >= 4) {
    for (const item of candidateKeys) {
      const maxLen = Math.max(target.length, item.key.length);
      const dist = levenshtein(target, item.key);
      const similarity = 1 - dist / maxLen;
      if (similarity > bestScore) {
        bestScore = similarity;
        bestBank = item.bank;
      }
    }
  }

  if (bestBank && bestScore >= 0.72) {
    return { bankName: bestBank.shortName, matchedBank: bestBank, matchType: 'fuzzy', rawInput: cleanedRaw };
  }

  return { bankName: cleanedRaw, matchedBank: null, matchType: 'unknown', rawInput: cleanedRaw };
}

export interface ParsedBankEntry {
  rawEntry: string;
  rawBankName: string;
  bankName: string;
  matchedBank: VietnamBank | null;
  matchType: BankMatchResult['matchType'];
  accountNumber: string;
  missingBankName?: boolean;
}

/**
 * Parses combined bank cells like:
 * - "Vietinbank-102010002442152"
 * - "Viettinbank -116002641114"
 * - "Agribank -2904201004381;LP BANK -628632222628;Á Châu-66007888"
 * - "-2213201009759;BIDV-4820785993" (missing bank name before '-')
 * - Or separate rawBankName + fallbackAccountNumber
 */
export function parseBankEntriesFromCell(
  rawBanksCell: string,
  catalog: VietnamBank[] = DEFAULT_VIETNAM_BANKS,
  fallbackAccountNumber = ''
): ParsedBankEntry[] {
  const cleanedCell = String(rawBanksCell || '').trim();
  const cleanFallbackAcc = String(fallbackAccountNumber || '').replace(/\s+/g, '').trim();

  if (!cleanedCell) {
    return [];
  }

  const entries = cleanedCell
    .split(/[;\n|]+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  return entries.map((entry) => {
    let rawBankPart = '';
    let accPart = '';

    // Case 1: Entry starts with "-" / "–" / ":" followed by account number (e.g. "-2213201009759")
    const leadingSepMatch = entry.match(/^[-–:]+\s*([0-9A-Za-z.\s]+)$/);
    if (leadingSepMatch) {
      rawBankPart = '';
      accPart = leadingSepMatch[1].replace(/\s+/g, '').trim();
    } else if (/^\d[\d.\s]{4,}$/.test(entry)) {
      // Case 2: Pure digits (account number only, no bank name)
      rawBankPart = '';
      accPart = entry.replace(/\s+/g, '').trim();
    } else {
      // Case 3: "BankName - AccountNo" or "BankName: AccountNo" (split on separator preceding digits)
      const sepMatch = entry.match(/^(.+?)\s*[-–:]+\s*([0-9][0-9A-Za-z.\s-]*)$/);
      if (sepMatch) {
        rawBankPart = sepMatch[1].trim();
        accPart = sepMatch[2].replace(/\s+/g, '').trim();
      } else {
        // Case 4: Generic hyphen split (when account has letters or no trailing digits pattern)
        const parts = entry.split(/[-–:]+/).map((p) => p.trim()).filter(Boolean);
        if (parts.length >= 2) {
          rawBankPart = parts.slice(0, -1).join(' ');
          accPart = parts[parts.length - 1].replace(/\s+/g, '');
        } else {
          // Case 5: Space-separated bank name + long account digits (e.g., "Vietcombank 0011004567890")
          const spaceAccMatch = entry.match(/^(.+?)\s+(\d{6,})$/);
          if (spaceAccMatch) {
            rawBankPart = spaceAccMatch[1].trim();
            accPart = spaceAccMatch[2].trim();
          } else {
            rawBankPart = entry;
            accPart = cleanFallbackAcc;
          }
        }
      }
    }

    if (!rawBankPart) {
      return {
        rawEntry: entry,
        rawBankName: '',
        bankName: 'Chưa rõ NH',
        matchedBank: null,
        matchType: 'unknown',
        accountNumber: accPart,
        missingBankName: true,
      };
    }

    const match = resolveBankMatch(rawBankPart, catalog);
    return {
      rawEntry: entry,
      rawBankName: rawBankPart,
      bankName: match.bankName,
      matchedBank: match.matchedBank,
      matchType: match.matchType,
      accountNumber: accPart,
      missingBankName: false,
    };
  });
}

export function resolveBankStyle(
  bankName: string,
  catalog: VietnamBank[] = DEFAULT_VIETNAM_BANKS
): { colorHex: string; bgTint: string; fullName?: string; shortName?: string } {
  const clean = bankName.trim().toLowerCase();
  if (!clean) return FALLBACK_PALETTE[0];
  const match = resolveBankMatch(bankName, catalog);
  if (match.matchedBank) {
    return {
      colorHex: match.matchedBank.colorHex,
      bgTint: match.matchedBank.bgTint,
      fullName: match.matchedBank.fullName,
      shortName: match.matchedBank.shortName,
    };
  }
  return FALLBACK_PALETTE[hashString(clean) % FALLBACK_PALETTE.length];
}

export function resolvePortalStyle(
  portalName: string,
  url: string,
  category: PortalCategory,
  presets: PortalPreset[] = DEFAULT_PORTAL_PRESETS,
  explicitColor?: string
): { colorHex: string; bgTint: string } {
  if (explicitColor) {
    return { colorHex: explicitColor, bgTint: `${explicitColor}14` };
  }
  const n = `${portalName} ${url}`.toLowerCase();
  const matched = presets.find((p) => {
    const pName = p.portalName.toLowerCase();
    const pLab = p.label.toLowerCase();
    return (
      n.includes(pLab.split('(')[0].trim()) ||
      n.includes(pName) ||
      (p.urlTemplate && url && url.toLowerCase().includes(p.urlTemplate.replace('https://', '').split('/')[0].replace('[mst]-', '').replace('[mst].', '')))
    );
  });
  if (matched) return { colorHex: matched.colorHex, bgTint: matched.bgTint };

  if (category === 'THUE_DVC') return { colorHex: '#b91c1c', bgTint: '#fef2f2' };
  if (category === 'HDDT_TCT') return { colorHex: '#1d4ed8', bgTint: '#eff6ff' };
  if (category === 'BHXH') return { colorHex: '#15803d', bgTint: '#f0fdf4' };
  if (category === 'PHAN_MEM_KT') return { colorHex: '#6d28d9', bgTint: '#f5f3ff' };
  if (category === 'HD_BAN_RA') return { colorHex: '#0284c7', bgTint: '#f0f9ff' };
  return FALLBACK_PALETTE[hashString(n || 'portal') % FALLBACK_PALETTE.length];
}

/**
 * Tính hạn nộp mặc định cho kỳ kê khai tại Việt Nam (Luật QLXN 38/2019/QH14):
 * - Tháng m của năm Y -> ngày 20 tháng (m+1) (T12 -> 20/01 năm Y+1)
 * - Quý Q1 -> 30/04/Y, Q2 -> 31/07/Y, Q3 -> 31/10/Y, Q4 -> 31/01/(Y+1)
 * - Năm Y -> 31/03/(Y+1)
 */
export function getDefaultDueDate(year: number, periodType: PeriodType, periodKey: string): string {
  if (periodType === 'THANG') {
    const m = Math.max(1, Math.min(12, Number(periodKey.replace(/\D/g, '')) || 1));
    const dueYear = m === 12 ? year + 1 : year;
    const dueMonth = m === 12 ? 1 : m + 1;
    return `${dueYear}-${String(dueMonth).padStart(2, '0')}-20`;
  }
  if (periodType === 'QUY') {
    const q = Math.max(1, Math.min(4, Number(periodKey.replace(/\D/g, '')) || 1));
    if (q === 1) return `${year}-04-30`;
    if (q === 2) return `${year}-07-31`;
    if (q === 3) return `${year}-10-31`;
    return `${year + 1}-01-31`;
  }
  return `${year + 1}-03-31`;
}

export function buildDefaultDeadlinesForYear(year: number): TaxDeadlineConfig[] {
  const list: TaxDeadlineConfig[] = [];
  for (let m = 1; m <= 12; m++) {
    const key = `T${m}`;
    list.push({
      id: `dl_${year}_THANG_${key}`,
      year,
      periodType: 'THANG',
      periodKey: key,
      dueDate: getDefaultDueDate(year, 'THANG', key),
      note: `Hạn nộp tờ khai tháng ${m}/${year} (mặc định ngày 20 tháng sau)`,
    });
  }
  for (let q = 1; q <= 4; q++) {
    const key = `Q${q}`;
    list.push({
      id: `dl_${year}_QUY_${key}`,
      year,
      periodType: 'QUY',
      periodKey: key,
      dueDate: getDefaultDueDate(year, 'QUY', key),
      note: `Hạn nộp tờ khai Quý ${q}/${year} (ngày cuối tháng đầu quý sau)`,
    });
  }
  list.push({
    id: `dl_${year}_NAM_NAM`,
    year,
    periodType: 'NAM',
    periodKey: 'NAM',
    dueDate: getDefaultDueDate(year, 'NAM', 'NAM'),
    note: `Hạn nộp Quyết toán năm / BCTC năm ${year} (31/03/${year + 1})`,
  });
  return list;
}

export function calcDaysRemaining(dueDateIso: string, referenceDateIso?: string): number {
  const ref = referenceDateIso ? new Date(`${referenceDateIso}T00:00:00`) : new Date();
  const refMidnight = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const due = new Date(`${dueDateIso}T00:00:00`);
  if (isNaN(due.getTime())) return 999;
  const diffMs = due.getTime() - refMidnight.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function formatVnDate(isoDate?: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}
