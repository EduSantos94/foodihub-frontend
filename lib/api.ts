import axios, { AxiosError } from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3333';

export const api = axios.create({ baseURL: API_URL, timeout: 15000 });

let onUnauthorized: (() => void) | null = null;

/** The AuthProvider registers what happens when the API answers 401 (expired/invalid token). */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('userToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401 && onUnauthorized) onUnauthorized();
    return Promise.reject(error);
  }
);

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface Page<T> {
  data: T[];
  pagination: Pagination;
}

export async function listPage<T>(endpoint: string, page = 1, limit = 10): Promise<Page<T>> {
  const res = await api.get(endpoint, { params: { page, limit } });
  return {
    data: res.data.data ?? [],
    pagination: res.data.pagination ?? { page, limit, total: (res.data.data ?? []).length, total_pages: 1 },
  };
}

// API messages (English) that reach the user, in Portuguese
const API_MESSAGES: Record<string, string> = {
  'Integration has imported orders; deactivate it instead of deleting':
    'Esta integração já tem pedidos importados. Desative-a em vez de excluir.',
  'Active aiqfome integration not found': 'Não há uma integração aiqfome ativa nesta loja.',
  'An order of this file was saved at the same time by another request; import again':
    'Um pedido do arquivo foi salvo ao mesmo tempo por outra ação. Importe de novo.',
  'Orders imported from aiqfome are updated by importing the file again':
    'Pedidos do aiqfome são corrigidos pelo botão “Corrigir” da tela de Vendas.',
  'Store not found': 'Loja não encontrada.',
  'Not inside another store': 'Você já está na sua loja.',
  'Cancelled sales cannot be changed': 'Venda cancelada não pode ser alterada.',
  'Only orders imported from the aiqfome file can be changed here': 'Só pedidos importados do aiqfome podem ser alterados aqui.',
  'Customer with this email already exists in this store': 'Já existe um cliente com este e-mail nesta loja.',
  'A payout is already registered for this week': 'Já existe um repasse registrado para esta semana.',
  'Payout not found': 'Repasse não encontrado.',
  'week_start must be a Sunday': 'A semana precisa começar num domingo.',
  'from must not be after to': 'A data inicial precisa ser antes da final.',
  'Period too long (max 366 days)': 'O período pode ter no máximo 366 dias.',
};

/** Messages that carry a name: [pattern, Portuguese text with $1] */
const API_PATTERNS: [RegExp, string][] = [
  [/^Insufficient stock for product "(.*)"$/, 'Estoque insuficiente de “$1”.'],
  [/^card_(debit|credit)_days must be a whole number from 0 to 365$/, 'O prazo da maquininha deve ser um número inteiro de 0 a 365 dias.'],
  [/^card_(debit|credit)_fee_percent must be a number from 0 to 100$/, 'A taxa da maquininha deve ser um número de 0 a 100%.'],
];

const translate = (message: string): string => {
  if (API_MESSAGES[message]) return API_MESSAGES[message];
  for (const [pattern, text] of API_PATTERNS) if (pattern.test(message)) return message.replace(pattern, text);
  return message;
};

/** Human readable message from an API/network error. */
export function errorMessage(err: unknown, fallback = 'Algo deu errado. Tente novamente.'): string {
  const e = err as AxiosError<{ error?: string; message?: string }>;
  if (e?.response?.data?.error) return translate(e.response.data.error);
  if (e?.response?.data?.message) return e.response.data.message;
  if (e?.code === 'ECONNABORTED') return 'O servidor demorou para responder.';
  if (e?.request && !e.response) return 'Não foi possível conectar ao servidor.';
  return fallback;
}
