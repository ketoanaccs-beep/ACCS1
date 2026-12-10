import { Company, PortalCredential } from '../types/models';

export interface ProviderPreset {
  id: string;
  label: string;
  urlMatches: string[];
  sampleUrl: string;
  taxCodeSelector: string;
  usernameSelector: string;
  passwordSelector: string;
  note: string;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'misa_meinvoice',
    label: 'MISA Meinvoice',
    urlMatches: ['meinvoice.vn', 'misa.vn'],
    sampleUrl: 'https://app.meinvoice.vn',
    taxCodeSelector: 'input[placeholder*="Mã số thuế"], input[name*="tax"], input[id*="TaxCode"]',
    usernameSelector: 'input[placeholder*="Email"], input[placeholder*="Số điện thoại"], input[type="text"], input[name*="user"]',
    passwordSelector: 'input[type="password"]',
    note: 'Trang đăng nhập MISA dùng React/Vue; cần dùng native value setter + phát sự kiện input/change.',
  },
  {
    id: 'viettel_sinvoice',
    label: 'Viettel S-Invoice',
    urlMatches: ['viettel.vn', 'sinvoice', 'vinvoice'],
    sampleUrl: 'https://vinvoice.viettel.vn',
    taxCodeSelector: '',
    usernameSelector: 'input[name="username"], input[formcontrolname="username"], input[placeholder*="Tài khoản"], input[type="text"]',
    passwordSelector: 'input[name="password"], input[formcontrolname="password"], input[type="password"]',
    note: 'Viettel S-Invoice dùng Angular (formcontrolname). Tên đăng nhập thường là Mã số thuế.',
  },
  {
    id: 'vnpt_invoice',
    label: 'VNPT Invoice',
    urlMatches: ['vnpt-invoice.com.vn', 'vnpt.vn'],
    sampleUrl: 'https://0700829787-tt78cadmin.vnpt-invoice.com.vn',
    taxCodeSelector: '',
    usernameSelector: '#username, input[name="username"], input[name="UserName"], input[type="text"]',
    passwordSelector: '#password, input[name="password"], input[name="Password"], input[type="password"]',
    note: 'Mỗi doanh nghiệp có subdomain riêng theo MST (VD: [MST]-tt78cadmin.vnpt-invoice.com.vn).',
  },
  {
    id: 'easyinvoice',
    label: 'EasyInvoice',
    urlMatches: ['easyinvoice.com.vn', 'easyinvoice.vn'],
    sampleUrl: 'https://0700840935.easyinvoice.com.vn',
    taxCodeSelector: '',
    usernameSelector: '#UserName, input[name="UserName"], input[name="username"], input[type="text"]',
    passwordSelector: '#Password, input[name="Password"], input[name="password"], input[type="password"]',
    note: 'Có thể kèm mã captcha hình ảnh sau khi tự điền TK và MK.',
  },
  {
    id: 'thue_dvc',
    label: 'Thuế Điện Tử / DVC Thuế',
    urlMatches: ['dichvucong.gdt.gov.vn', 'thuedientu.gdt.gov.vn'],
    sampleUrl: 'https://dichvucong.gdt.gov.vn/tthc/homelogin',
    taxCodeSelector: '',
    usernameSelector: '#_userName, input[name="username"], input[placeholder*="Mã số thuế"], input[type="text"]',
    passwordSelector: '#_password, input[name="password"], input[type="password"]',
    note: 'Tài khoản thường có định dạng [MST]-QL hoặc [MST]. Captcha cần gõ tay do quy định bảo mật Tổng cục Thuế.',
  },
  {
    id: 'hddt_tct',
    label: 'Hóa đơn điện tử TCT',
    urlMatches: ['hoadondientu.gdt.gov.vn'],
    sampleUrl: 'https://hoadondientu.gdt.gov.vn',
    taxCodeSelector: '',
    usernameSelector: '#username, input[id*="username"], input[placeholder*="Tên đăng nhập"]',
    passwordSelector: '#password, input[type="password"]',
    note: 'Cổng tra cứu hóa đơn Tổng cục Thuế (Ant Design). Sau khi điền TK/MK, chỉ cần nhập mã captcha.',
  },
  {
    id: 'bhxh',
    label: 'Dịch vụ công BHXH',
    urlMatches: ['baohiemxahoi.gov.vn'],
    sampleUrl: 'https://dichvucong.baohiemxahoi.gov.vn',
    taxCodeSelector: '',
    usernameSelector: 'input[placeholder*="Mã đơn vị"], input[name*="username"], input[type="text"]',
    passwordSelector: 'input[type="password"]',
    note: 'Chọn tab Tổ chức trước khi điền mã số thuế / mã đơn vị BHXH.',
  },
];

export function detectProvider(url: string, portalName = ''): ProviderPreset | null {
  const hay = `${url} ${portalName}`.toLowerCase();
  for (const preset of PROVIDER_PRESETS) {
    if (preset.urlMatches.some((m) => hay.includes(m))) {
      return preset;
    }
  }
  return null;
}

export function normalizePortalUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  return `https://${trimmed}`;
}

/**
 * Generates a launch URL with a local-only `#accwork_af=` hash payload
 * consumed by the optional AccWork Chrome Extension (hash fragments are NEVER sent over HTTP to remote servers).
 */
export function buildExtensionLaunchUrl(portal: PortalCredential, taxCode = ''): string {
  const base = normalizePortalUrl(portal.url);
  if (!base) return '';
  const payload = {
    u: portal.username || '',
    p: portal.password || '',
    t: taxCode || '',
  };
  const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
  const cleanBase = base.split('#')[0];
  return `${cleanBase}#accwork_af=${encoded}`;
}

/**
 * Generates a Console / Bookmarklet auto-fill script compatible with React, Vue, Angular, and ASP.NET forms.
 */
export function buildConsoleAutofillScript(portal: PortalCredential, taxCode = ''): string {
  const preset = detectProvider(portal.url, portal.portalName);
  const userSel =
    preset?.usernameSelector ||
    'input[name*="user" i], input[id*="user" i], input[type="email"], input[type="text"]';
  const passSel = preset?.passwordSelector || 'input[type="password"]';
  const taxSel = preset?.taxCodeSelector || '';

  return `(function(){
  function fill(sel, val){
    if(!sel || !val) return false;
    var el = document.querySelector(sel);
    if(!el) return false;
    var setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, val);
    el.dispatchEvent(new Event('input', {bubbles:true}));
    el.dispatchEvent(new Event('change', {bubbles:true}));
    return true;
  }
  ${taxSel && taxCode ? `fill(${JSON.stringify(taxSel)}, ${JSON.stringify(taxCode)});` : ''}
  fill(${JSON.stringify(userSel)}, ${JSON.stringify(portal.username || '')});
  fill(${JSON.stringify(passSel)}, ${JSON.stringify(portal.password || '')});
})();`;
}

/**
 * Exports portals in standard Chrome / Edge Password Manager CSV format:
 * name,url,username,password,note
 */
export function exportChromePasswordsCsv(
  portals: PortalCredential[],
  companiesMap: Map<string, Company>
) {
  const escapeCsv = (val: string) => {
    const s = (val || '').replace(/"/g, '""');
    return `"${s}"`;
  };
  const header = ['name', 'url', 'username', 'password', 'note'].join(',');
  const lines = portals
    .filter((p) => p.url && (p.username || p.password))
    .map((p) => {
      const comp = companiesMap.get(p.companyId);
      const name = `${comp?.internalCode || ''} ${comp?.name || ''} - ${p.portalName}`.trim();
      const note = [
        p.pinCode ? `PIN: ${p.pinCode}` : '',
        p.softwareVersion ? `PM: ${p.softwareVersion}` : '',
        p.note,
      ]
        .filter(Boolean)
        .join(' | ');
      return [
        escapeCsv(name),
        escapeCsv(normalizePortalUrl(p.url)),
        escapeCsv(p.username),
        escapeCsv(p.password),
        escapeCsv(note),
      ].join(',');
    });

  const csvContent = '\uFEFF' + [header, ...lines].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `AccWork_Chrome_Passwords_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}

/**
 * Downloads the two files (`manifest.json` and `content.js`) needed for the local Chrome Extension
 * that auto-fills MISA, Viettel, VNPT, EasyInvoice, Thuế DVC, and HĐĐT TCT directly when launched from AccWork.
 */
export const CHROME_EXTENSION_MANIFEST = JSON.stringify(
  {
    manifest_version: 3,
    name: 'AccWork AutoFill — Kế toán',
    version: '1.0',
    description:
      'Tự động điền tài khoản và mật khẩu cho Thuế DVC, HĐĐT TCT, MISA Meinvoice, Viettel S-Invoice, VNPT Invoice, EasyInvoice khi mở từ AccWork.',
    content_scripts: [
      {
        matches: [
          'https://*.gdt.gov.vn/*',
          'https://*.meinvoice.vn/*',
          'https://*.misa.vn/*',
          'https://*.viettel.vn/*',
          'https://*.vnpt-invoice.com.vn/*',
          'https://*.easyinvoice.com.vn/*',
          'https://*.easyinvoice.vn/*',
          'https://*.baohiemxahoi.gov.vn/*',
        ],
        js: ['content.js'],
        run_at: 'document_idle',
      },
    ],
  },
  null,
  2
);

export const CHROME_EXTENSION_CONTENT_JS = `// AccWork AutoFill Content Script (Chạy hoàn toàn cục bộ trên trình duyệt)
(function () {
  const hash = window.location.hash || '';
  const marker = '#accwork_af=';
  const idx = hash.indexOf(marker);
  if (idx === -1) return;

  let data;
  try {
    const raw = hash.slice(idx + marker.length);
    data = JSON.parse(decodeURIComponent(escape(atob(raw))));
    // Xóa ngay hash chứa thông tin đăng nhập khỏi thanh địa chỉ
    history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch (e) {
    return;
  }

  function setNativeValue(el, val) {
    if (!el || !val) return false;
    const proto = Object.getPrototypeOf(el);
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set ||
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    if (setter) setter.call(el, val);
    else el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }

  function tryFill() {
    const passEl = document.querySelector('input[type="password"]:not([disabled])');
    if (!passEl) return false;

    const host = window.location.hostname.toLowerCase();
    let userEl = null;
    let taxEl = null;

    if (host.includes('meinvoice.vn') || host.includes('misa.vn')) {
      taxEl = document.querySelector('input[placeholder*="Mã số thuế"], input[name*="tax" i]');
      userEl = document.querySelector('input[placeholder*="Email"], input[placeholder*="điện thoại"], input[name*="user" i]');
    } else if (host.includes('viettel.vn')) {
      userEl = document.querySelector('input[formcontrolname="username"], input[name="username"], input[type="text"]');
    } else if (host.includes('vnpt-invoice.com.vn')) {
      userEl = document.querySelector('#username, input[name="username"], input[name="UserName"], input[type="text"]');
    } else if (host.includes('easyinvoice')) {
      userEl = document.querySelector('#UserName, input[name="UserName"], input[name="username"], input[type="text"]');
    } else {
      userEl = document.querySelector('#_userName, #username, input[name*="user" i], input[placeholder*="Mã số thuế"], input[type="text"]');
    }

    if (taxEl && data.t) setNativeValue(taxEl, data.t);
    if (userEl && data.u) setNativeValue(userEl, data.u);
    if (passEl && data.p) setNativeValue(passEl, data.p);
    return true;
  }

  // Thử điền nhiều lần vì trang React/Angular/SPA có thể render form chậm 1-3 giây
  let attempts = 0;
  const timer = setInterval(() => {
    attempts += 1;
    if (tryFill() || attempts >= 20) {
      clearInterval(timer);
    }
  }, 400);
})();
`;

export function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}
