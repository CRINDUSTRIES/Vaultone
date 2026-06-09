import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;
const TOKEN_KEY = 'vaultbiz_token';

async function getToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  }
  return await SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setToken(token: string | null) {
  if (Platform.OS === 'web') {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {}
    return;
  }
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export async function getStoredToken() {
  return await getToken();
}

async function request(method: string, path: string, body?: any) {
  const token = await getToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = (data && data.detail) || `HTTP ${res.status}`;
    throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
  return data;
}

export const api = {
  // auth
  register: (email: string, password: string, name: string) => request('POST', '/auth/register', { email, password, name }),
  login: (email: string, password: string) => request('POST', '/auth/login', { email, password }),
  me: () => request('GET', '/auth/me'),
  // dashboard
  dashboard: () => request('GET', '/dashboard'),
  // transactions
  listTransactions: () => request('GET', '/transactions'),
  createTransaction: (t: any) => request('POST', '/transactions', t),
  deleteTransaction: (id: string) => request('DELETE', `/transactions/${id}`),
  // budgets
  listBudgets: () => request('GET', '/budgets'),
  createBudget: (b: any) => request('POST', '/budgets', b),
  deleteBudget: (id: string) => request('DELETE', `/budgets/${id}`),
  // invoices
  listInvoices: () => request('GET', '/invoices'),
  createInvoice: (i: any) => request('POST', '/invoices', i),
  updateInvoiceStatus: (id: string, status: string) => request('PATCH', `/invoices/${id}/status?status=${status}`),
  deleteInvoice: (id: string) => request('DELETE', `/invoices/${id}`),
  // documents
  listDocuments: () => request('GET', '/documents'),
  getDocument: (id: string) => request('GET', `/documents/${id}`),
  createDocument: (d: any) => request('POST', '/documents', d),
  deleteDocument: (id: string) => request('DELETE', `/documents/${id}`),
  summarizeDocument: (id: string) => request('POST', `/ai/summarize-document/${id}`),
  // tasks
  listTasks: () => request('GET', '/tasks'),
  createTask: (t: any) => request('POST', '/tasks', t),
  toggleTask: (id: string) => request('PATCH', `/tasks/${id}/toggle`),
  deleteTask: (id: string) => request('DELETE', `/tasks/${id}`),
  // ai
  aiCategorize: (title: string, note?: string) => request('POST', '/ai/categorize', { title, note }),
  aiSummarize: (text: string) => request('POST', '/ai/summarize', { text }),
};
