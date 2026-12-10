/**
 * AccWork PostgreSQL API Client
 * Cung cấp kết nối trực tiếp từ Frontend tới Backend PostgreSQL accwork_db
 */

import {
  ActivityLog,
  AgencyContact,
  AppAccount,
  BankAccount,
  Company,
  DailyTask,
  DataEntry,
  IntegrationApiKey,
  IntegrationWebhook,
  LoanAccount,
  PortalCredential,
  PortalPreset,
  TaskAttachment,
  TaxDeadlineConfig,
  TaxFiling,
  TaxType,
  UserRole,
  VietnamBank,
} from '../types/models';

export function toClientTimestamp(val: any) {
  if (!val) {
    const d = new Date();
    return {
      seconds: Math.floor(d.getTime() / 1000),
      nanoseconds: 0,
      toDate: () => d,
      toMillis: () => d.getTime(),
      toISOString: () => d.toISOString(),
    };
  }
  if (typeof val === 'object' && typeof val.toDate === 'function') {
    return val;
  }
  const d = new Date(val);
  const validDate = isNaN(d.getTime()) ? new Date() : d;
  return {
    seconds: Math.floor(validDate.getTime() / 1000),
    nanoseconds: 0,
    toDate: () => validDate,
    toMillis: () => validDate.getTime(),
    toISOString: () => validDate.toISOString(),
  };
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const response = await fetch(endpoint, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let errorMsg = `HTTP Error ${response.status}`;
    try {
      const errJson = await response.json();
      errorMsg = errJson.error || errJson.message || errorMsg;
    } catch {
      // ignore
    }
    throw new Error(errorMsg);
  }

  return response.json();
}

export const api = {
  // System Health & Auto-Migration & Log Purge
  async checkHealth(): Promise<{
    connected: boolean;
    postgresConnected?: boolean;
    mode?: string;
    version?: string;
    database: string;
    host: string;
    error?: string;
    postgresError?: string;
    readiness?: {
      sqlEngine: string;
      driverInstalled: boolean;
      envDatabaseConfigured: boolean;
      postgresConnected: boolean;
      serverVersion?: string | null;
      files: {
        envFile: boolean;
        envExample: boolean;
        dockerCompose: boolean;
        schemaSql: boolean;
        seedSql: boolean;
        guideMd: boolean;
        excelTemplatesReady: boolean;
      };
    };
    tableCounts: Record<string, number>;
  }> {
    return request('/api/health');
  },

  async getSqlReadiness(): Promise<{
    sqlEngine: string;
    driverInstalled: boolean;
    envDatabaseConfigured: boolean;
    postgresConnected: boolean;
    database: string;
    host: string;
    serverVersion?: string | null;
    error?: string | null;
    files: {
      envFile: boolean;
      envExample: boolean;
      dockerCompose: boolean;
      schemaSql: boolean;
      seedSql: boolean;
      guideMd: boolean;
      excelTemplatesReady: boolean;
    };
  }> {
    return request('/api/sql/readiness');
  },

  async runMigration(): Promise<{
    success: boolean;
    message: string;
    tablesCreated: string[];
  }> {
    return request('/api/migration/run', { method: 'POST' });
  },

  async purgeOldLogs(months = 3): Promise<{
    deletedCount: number;
    message: string;
  }> {
    return request('/api/logs/purge', {
      method: 'POST',
      body: JSON.stringify({ months }),
    });
  },

  // Accounts & In-Project Authentication
  async checkAdmin(): Promise<{ hasAdmin: boolean }> {
    return request('/api/accounts/check-admin');
  },

  async login(username: string, passwordPlain: string): Promise<{ account: AppAccount }> {
    const res = await request<{ account: any }>('/api/accounts/login', {
      method: 'POST',
      body: JSON.stringify({ username, password: passwordPlain }),
    });

    return {
      account: {
        ...res.account,
        createdAt: toClientTimestamp(res.account.createdAt),
        updatedAt: toClientTimestamp(res.account.updatedAt),
      },
    };
  },

  async getAccounts(): Promise<AppAccount[]> {
    const res = await request<{ accounts: any[] }>('/api/accounts');
    return res.accounts.map((a) => ({
      ...a,
      createdAt: toClientTimestamp(a.createdAt),
      updatedAt: toClientTimestamp(a.updatedAt),
    }));
  },

  async createAccount(data: {
    username: string;
    passwordPlain: string;
    displayName: string;
    shortName: string;
    title?: string;
    department?: string;
    role: UserRole;
    isSystemAdmin?: boolean;
    createdBy?: string;
  }): Promise<{ success: boolean; id: string; username: string }> {
    return request('/api/accounts', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateAccount(
    id: string,
    data: {
      displayName?: string;
      shortName?: string;
      title?: string;
      department?: string;
      role?: UserRole;
      active?: boolean;
    }
  ): Promise<{ success: boolean }> {
    return request(`/api/accounts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async changeAccountPassword(
    id: string,
    data: {
      newPasswordPlain: string;
      oldPasswordPlain?: string;
      adminOverride?: boolean;
    }
  ): Promise<{ success: boolean; message: string }> {
    return request(`/api/accounts/${id}/password`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteAccount(id: string): Promise<{ success: boolean }> {
    return request(`/api/accounts/${id}`, {
      method: 'DELETE',
    });
  },

  async resetAdminAccount(newPasswordPlain?: string): Promise<{
    success: boolean;
    message: string;
    username: string;
  }> {
    return request('/api/accounts/reset-admin', {
      method: 'POST',
      body: JSON.stringify({ newPasswordPlain }),
    });
  },

  // Companies
  async getCompanies(): Promise<Company[]> {
    const res = await request<{ companies: any[] }>('/api/companies');
    return res.companies.map((c) => ({
      ...c,
      createdAt: toClientTimestamp(c.createdAt),
      updatedAt: toClientTimestamp(c.updatedAt),
    }));
  },

  async createCompany(company: Partial<Company>): Promise<{ success: boolean; id: string }> {
    return request('/api/companies', {
      method: 'POST',
      body: JSON.stringify(company),
    });
  },

  async updateCompany(id: string, data: Partial<Company>): Promise<{ success: boolean }> {
    return request(`/api/companies/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteCompany(id: string): Promise<{ success: boolean }> {
    return request(`/api/companies/${id}`, {
      method: 'DELETE',
    });
  },

  // Tax Types
  async getTaxTypes(): Promise<TaxType[]> {
    const res = await request<{ taxTypes: any[] }>('/api/tax-types');
    return res.taxTypes.map((t) => ({
      ...t,
      createdAt: toClientTimestamp(t.createdAt),
      updatedAt: toClientTimestamp(t.updatedAt),
    }));
  },

  async createTaxType(taxType: Partial<TaxType> & { companyIds?: string[] }): Promise<{ success: boolean; id: string }> {
    return request('/api/tax-types', {
      method: 'POST',
      body: JSON.stringify(taxType),
    });
  },

  async updateTaxType(id: string, data: Partial<TaxType> & { companyIds?: string[] }): Promise<{ success: boolean }> {
    return request(`/api/tax-types/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteTaxType(id: string): Promise<{ success: boolean }> {
    return request(`/api/tax-types/${id}`, {
      method: 'DELETE',
    });
  },

  // Tax Filings
  async getTaxFilings(year?: number): Promise<TaxFiling[]> {
    const url = year ? `/api/tax-filings?year=${year}` : '/api/tax-filings';
    const res = await request<{ filings: any[] }>(url);
    return res.filings.map((f) => ({
      ...f,
      createdAt: toClientTimestamp(f.createdAt),
      updatedAt: toClientTimestamp(f.updatedAt),
    }));
  },

  async upsertTaxFiling(filing: Partial<TaxFiling>): Promise<{ success: boolean; id: string }> {
    return request('/api/tax-filings', {
      method: 'POST',
      body: JSON.stringify(filing),
    });
  },

  async updateTaxFiling(id: string, data: Partial<TaxFiling>): Promise<{ success: boolean }> {
    return request(`/api/tax-filings/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // Bank Accounts
  async getBankAccounts(year?: number): Promise<BankAccount[]> {
    const url = year ? `/api/bank-accounts?year=${year}` : '/api/bank-accounts';
    const res = await request<{ bankAccounts: any[] }>(url);
    return res.bankAccounts.map((b) => ({
      ...b,
      createdAt: toClientTimestamp(b.createdAt),
      updatedAt: toClientTimestamp(b.updatedAt),
    }));
  },

  async createBankAccount(bank: Partial<BankAccount>): Promise<{ success: boolean; id: string }> {
    return request('/api/bank-accounts', {
      method: 'POST',
      body: JSON.stringify(bank),
    });
  },

  async updateBankAccount(id: string, data: Partial<BankAccount>): Promise<{ success: boolean }> {
    return request(`/api/bank-accounts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteBankAccount(id: string): Promise<{ success: boolean }> {
    return request(`/api/bank-accounts/${id}`, {
      method: 'DELETE',
    });
  },

  async bulkCreateBankAccounts(items: any[]): Promise<{
    success: boolean;
    createdCount: number;
    errors: string[];
    message: string;
  }> {
    return request('/api/bank-accounts/bulk', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
  },

  // Portal Credentials
  async getPortals(): Promise<PortalCredential[]> {
    const res = await request<{ portals: any[] }>('/api/portal-credentials');
    return res.portals.map((p) => ({
      ...p,
      createdAt: toClientTimestamp(p.createdAt),
      updatedAt: toClientTimestamp(p.updatedAt),
    }));
  },

  async createPortal(portal: Partial<PortalCredential>): Promise<{ success: boolean; id: string }> {
    return request('/api/portal-credentials', {
      method: 'POST',
      body: JSON.stringify(portal),
    });
  },

  async updatePortal(id: string, data: Partial<PortalCredential>): Promise<{ success: boolean }> {
    return request(`/api/portal-credentials/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deletePortal(id: string): Promise<{ success: boolean }> {
    return request(`/api/portal-credentials/${id}`, {
      method: 'DELETE',
    });
  },

  // Data Entries
  async getDataEntries(year?: number): Promise<DataEntry[]> {
    const url = year ? `/api/data-entries?year=${year}` : '/api/data-entries';
    const res = await request<{ entries: any[] }>(url);
    return res.entries.map((e) => ({
      ...e,
      createdAt: toClientTimestamp(e.createdAt),
      updatedAt: toClientTimestamp(e.updatedAt),
    }));
  },

  async upsertDataEntry(entry: Partial<DataEntry>): Promise<{ success: boolean; id: string }> {
    return request('/api/data-entries', {
      method: 'POST',
      body: JSON.stringify(entry),
    });
  },

  async updateDataEntry(id: string, data: Partial<DataEntry>): Promise<{ success: boolean }> {
    return request(`/api/data-entries/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // Daily Tasks
  async getDailyTasks(): Promise<DailyTask[]> {
    const res = await request<{ tasks: any[] }>('/api/daily-tasks');
    return res.tasks.map((t) => ({
      ...t,
      createdAt: toClientTimestamp(t.createdAt),
      updatedAt: toClientTimestamp(t.updatedAt),
    }));
  },

  async createDailyTask(task: Partial<DailyTask>): Promise<{ success: boolean; id: string }> {
    return request('/api/daily-tasks', {
      method: 'POST',
      body: JSON.stringify(task),
    });
  },

  async updateDailyTask(id: string, data: Partial<DailyTask>): Promise<{ success: boolean }> {
    return request(`/api/daily-tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteDailyTask(id: string): Promise<{ success: boolean }> {
    return request(`/api/daily-tasks/${id}`, {
      method: 'DELETE',
    });
  },

  async getTaskAttachments(taskId: string): Promise<TaskAttachment[]> {
    const res = await request<{ attachments: any[] }>(`/api/daily-tasks/${taskId}/attachments`);
    return res.attachments.map((a) => ({
      ...a,
      createdAt: toClientTimestamp(a.createdAt),
    }));
  },

  async addTaskAttachment(
    taskId: string,
    attachment: Partial<TaskAttachment>
  ): Promise<{ success: boolean; id: string }> {
    return request(`/api/daily-tasks/${taskId}/attachments`, {
      method: 'POST',
      body: JSON.stringify(attachment),
    });
  },

  async deleteTaskAttachment(attachmentId: string): Promise<{ success: boolean }> {
    return request(`/api/task-attachments/${attachmentId}`, {
      method: 'DELETE',
    });
  },

  // Agency Contacts
  async getAgencyContacts(): Promise<AgencyContact[]> {
    const res = await request<{ contacts: any[] }>('/api/agency-contacts');
    return res.contacts.map((c) => ({
      ...c,
      createdAt: toClientTimestamp(c.createdAt),
      updatedAt: toClientTimestamp(c.updatedAt),
    }));
  },

  async createAgencyContact(contact: Partial<AgencyContact>): Promise<{ success: boolean; id: string }> {
    return request('/api/agency-contacts', {
      method: 'POST',
      body: JSON.stringify(contact),
    });
  },

  async updateAgencyContact(id: string, data: Partial<AgencyContact>): Promise<{ success: boolean }> {
    return request(`/api/agency-contacts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteAgencyContact(id: string): Promise<{ success: boolean }> {
    return request(`/api/agency-contacts/${id}`, {
      method: 'DELETE',
    });
  },

  // Activity Logs
  async getActivityLogs(limit = 200): Promise<ActivityLog[]> {
    const res = await request<{ logs: any[] }>(`/api/activity-logs?limit=${limit}`);
    return res.logs.map((l) => ({
      ...l,
      createdAt: toClientTimestamp(l.createdAt),
    }));
  },

  async createActivityLog(log: Partial<ActivityLog>): Promise<{ success: boolean; id: string }> {
    return request('/api/activity-logs', {
      method: 'POST',
      body: JSON.stringify(log),
    });
  },

  // Batch Sync (supports MERGE and REPLACE)
  async syncBatch(payload: any): Promise<{
    success: boolean;
    stats: any;
    message: string;
  }> {
    return request('/api/sync/batch', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Vietnam Banks Directory
  async getVietnamBanks(): Promise<VietnamBank[]> {
    const res = await request<{ banks: VietnamBank[] }>('/api/vietnam-banks');
    return res.banks;
  },
  async saveVietnamBank(bank: Partial<VietnamBank>): Promise<{ success: boolean; bank: VietnamBank }> {
    return request('/api/vietnam-banks', {
      method: 'POST',
      body: JSON.stringify(bank),
    });
  },
  async deleteVietnamBank(id: string): Promise<{ success: boolean }> {
    return request(`/api/vietnam-banks/${id}`, { method: 'DELETE' });
  },

  // Loan Accounts
  async getLoanAccounts(year?: number): Promise<LoanAccount[]> {
    const url = year ? `/api/loan-accounts?year=${year}` : '/api/loan-accounts';
    const res = await request<{ loans: any[] }>(url);
    return res.loans.map((l) => ({
      ...l,
      createdAt: toClientTimestamp(l.createdAt),
      updatedAt: toClientTimestamp(l.updatedAt),
    }));
  },
  async createLoanAccount(loan: Partial<LoanAccount>): Promise<{ success: boolean; id: string }> {
    return request('/api/loan-accounts', {
      method: 'POST',
      body: JSON.stringify(loan),
    });
  },
  async updateLoanAccount(id: string, data: Partial<LoanAccount>): Promise<{ success: boolean }> {
    return request(`/api/loan-accounts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteLoanAccount(id: string): Promise<{ success: boolean }> {
    return request(`/api/loan-accounts/${id}`, { method: 'DELETE' });
  },

  // Portal Presets (Shared Providers)
  async getPortalPresets(): Promise<PortalPreset[]> {
    const res = await request<{ presets: PortalPreset[] }>('/api/portal-presets');
    return res.presets;
  },
  async savePortalPresets(items: Partial<PortalPreset>[]): Promise<{ success: boolean; createdIds: string[] }> {
    return request('/api/portal-presets', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
  },
  async deletePortalPreset(id: string): Promise<{ success: boolean }> {
    return request(`/api/portal-presets/${id}`, { method: 'DELETE' });
  },

  // Tax Deadlines
  async getTaxDeadlines(year?: number): Promise<TaxDeadlineConfig[]> {
    const url = year ? `/api/tax-deadlines?year=${year}` : '/api/tax-deadlines';
    const res = await request<{ deadlines: TaxDeadlineConfig[] }>(url);
    return res.deadlines;
  },
  async saveTaxDeadlines(deadlines: TaxDeadlineConfig[]): Promise<{ success: boolean; count: number }> {
    return request('/api/tax-deadlines', {
      method: 'PUT',
      body: JSON.stringify({ deadlines }),
    });
  },

  // Integration Gateway & Webhooks
  async getIntegrationConfig(): Promise<{
    keys: IntegrationApiKey[];
    webhooks: IntegrationWebhook[];
    webhookLogs: any[];
  }> {
    return request('/api/integration/config');
  },
  async createIntegrationKey(name: string, scopes: string[]): Promise<{ success: boolean; key: IntegrationApiKey }> {
    return request('/api/integration/keys', {
      method: 'POST',
      body: JSON.stringify({ name, scopes }),
    });
  },
  async deleteIntegrationKey(id: string): Promise<{ success: boolean }> {
    return request(`/api/integration/keys/${id}`, { method: 'DELETE' });
  },
  async createIntegrationWebhook(data: {
    name: string;
    targetUrl: string;
    secret?: string;
    events: string[];
  }): Promise<{ success: boolean; webhook: IntegrationWebhook }> {
    return request('/api/integration/webhooks', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async deleteIntegrationWebhook(id: string): Promise<{ success: boolean }> {
    return request(`/api/integration/webhooks/${id}`, { method: 'DELETE' });
  },
  async testIntegrationWebhook(id: string): Promise<{ success: boolean; status: string }> {
    return request(`/api/integration/webhooks/${id}/test`, { method: 'POST' });
  },
};
