import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  DEFAULT_PORTAL_PRESETS,
  DEFAULT_VIETNAM_BANKS,
  buildDefaultDeadlinesForYear,
} from '../data/vietnamBanks';

export interface LocalStoreData {
  accounts: any[];
  companies: any[];
  taxTypes: any[];
  taxFilings: any[];
  taxDeadlines: any[];
  vietnamBanks: any[];
  bankAccounts: any[];
  loanAccounts: any[];
  portalPresets: any[];
  portalCredentials: any[];
  dataEntries: any[];
  dailyTasks: any[];
  taskAttachments: any[];
  agencyContacts: any[];
  activityLogs: any[];
  integrationKeys: any[];
  integrationWebhooks: any[];
  webhookLogs: any[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'accwork_store.json');

export function hashWithSalt(password: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${password.trim()}`).digest('hex');
}

export function generateRandomSalt(bytes = 16): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function genId(prefix = 'id'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createInitialStore(): LocalStoreData {
  const defaultDeadlines = [
    ...buildDefaultDeadlinesForYear(2025),
    ...buildDefaultDeadlinesForYear(2026),
    ...buildDefaultDeadlinesForYear(2027),
  ];
  return {
    accounts: [],
    companies: [],
    taxTypes: [],
    taxFilings: [],
    taxDeadlines: defaultDeadlines,
    vietnamBanks: [...DEFAULT_VIETNAM_BANKS],
    bankAccounts: [],
    loanAccounts: [],
    portalPresets: [...DEFAULT_PORTAL_PRESETS],
    portalCredentials: [],
    dataEntries: [],
    dailyTasks: [],
    taskAttachments: [],
    agencyContacts: [],
    activityLogs: [],
    integrationKeys: [
      {
        id: 'key_default_internal',
        name: 'Cổng kết nối nội bộ mặc định',
        keyPrefix: 'accw_live_',
        apiKey: 'accw_live_' + crypto.randomBytes(16).toString('hex'),
        scopes: [
          'companies:read',
          'companies:write',
          'tax:read',
          'tax:write',
          'banks:read',
          'data-entry:read',
          'tasks:write',
          'contacts:read',
        ],
        active: true,
        createdAt: new Date().toISOString(),
      },
    ],
    integrationWebhooks: [],
    webhookLogs: [],
  };
}

let cachedStore: LocalStoreData | null = null;

export function readStore(): LocalStoreData {
  if (cachedStore) return cachedStore;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
      const initial = createInitialStore();
      cachedStore = {
        accounts: parsed.accounts ?? initial.accounts,
        companies: parsed.companies ?? initial.companies,
        taxTypes: parsed.taxTypes ?? initial.taxTypes,
        taxFilings: parsed.taxFilings ?? initial.taxFilings,
        taxDeadlines:
          parsed.taxDeadlines && parsed.taxDeadlines.length > 0
            ? parsed.taxDeadlines
            : initial.taxDeadlines,
        vietnamBanks:
          parsed.vietnamBanks && parsed.vietnamBanks.length > 0
            ? parsed.vietnamBanks
            : initial.vietnamBanks,
        bankAccounts: parsed.bankAccounts ?? initial.bankAccounts,
        loanAccounts: parsed.loanAccounts ?? initial.loanAccounts,
        portalPresets:
          parsed.portalPresets && parsed.portalPresets.length > 0
            ? parsed.portalPresets
            : initial.portalPresets,
        portalCredentials: parsed.portalCredentials ?? initial.portalCredentials,
        dataEntries: parsed.dataEntries ?? initial.dataEntries,
        dailyTasks: parsed.dailyTasks ?? initial.dailyTasks,
        taskAttachments: parsed.taskAttachments ?? initial.taskAttachments,
        agencyContacts: parsed.agencyContacts ?? initial.agencyContacts,
        activityLogs: parsed.activityLogs ?? initial.activityLogs,
        integrationKeys:
          parsed.integrationKeys && parsed.integrationKeys.length > 0
            ? parsed.integrationKeys
            : initial.integrationKeys,
        integrationWebhooks: parsed.integrationWebhooks ?? [],
        webhookLogs: parsed.webhookLogs ?? [],
      };
      return cachedStore;
    }
  } catch (err) {
    console.warn('[LocalStore] Lỗi đọc file kho lưu trữ, khởi tạo mới:', err);
  }
  cachedStore = createInitialStore();
  writeStore(cachedStore);
  return cachedStore;
}

export function writeStore(store: LocalStoreData): void {
  cachedStore = store;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.warn('[LocalStore] Lỗi ghi file kho lưu trữ:', err);
  }
}

export async function dispatchWebhooks(event: string, payload: unknown): Promise<void> {
  const store = readStore();
  const activeHooks = store.integrationWebhooks.filter(
    (w) => w.active && (w.events.includes('*') || w.events.includes(event))
  );
  if (activeHooks.length === 0) return;

  for (const hook of activeHooks) {
    const bodyStr = JSON.stringify({
      event,
      timestamp: new Date().toISOString(),
      data: payload,
    });
    const signature = crypto
      .createHmac('sha256', hook.secret || 'accwork-secret')
      .update(bodyStr)
      .digest('hex');

    let statusText = 'DELIVERED';
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(hook.targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-AccWork-Event': event,
          'X-AccWork-Signature': signature,
        },
        body: bodyStr,
        signal: controller.signal,
      });
      clearTimeout(timer);
      statusText = `HTTP ${res.status}`;
    } catch (err: any) {
      statusText = `ERROR: ${err?.message || 'Timeout'}`;
    }

    hook.lastStatus = statusText;
    hook.lastTriggeredAt = new Date().toISOString();
    store.webhookLogs.unshift({
      id: genId('whlog'),
      webhookId: hook.id,
      webhookName: hook.name,
      event,
      status: statusText,
      createdAt: new Date().toISOString(),
    });
    if (store.webhookLogs.length > 200) {
      store.webhookLogs = store.webhookLogs.slice(0, 200);
    }
  }
  writeStore(store);
}
