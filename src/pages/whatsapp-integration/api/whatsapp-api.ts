import { apiClient } from '@/shared/api';

export type WhatsAppConnectionStatus = 'not_configured' | 'disconnected' | 'error' | 'ready';

export interface WhatsAppConnection {
  status: WhatsAppConnectionStatus;
  provider: string | null;
  canListGroups: boolean;
  canSend: boolean;
  ready: boolean;
  credentialsConfigured: boolean;
  idInstance: string | null;
  phone: string | null;
  lastError: string | null;
}

export interface WhatsAppQrPayload {
  type: string;
  message: string | null;
  qrImage: string | null;
}

export interface WhatsAppSourceRoom {
  id: number;
  title: string | null;
  purpose: string | null;
  createdAt?: string;
}

export interface WhatsAppSettings {
  enabled: boolean;
  sourceRoomIds: number[];
  sourceRooms: WhatsAppSourceRoom[];
  sourceRoomId: number | null;
  sourceRoom: WhatsAppSourceRoom | null;
  updatedAt: string;
}

export interface WhatsAppGroup {
  id: number;
  externalGroupId: string;
  title: string | null;
  enabled: boolean;
}

export interface WhatsAppDelivery {
  id: number;
  messageId: number;
  groupId: number;
  status: string;
  attemptCount: number;
  lastError: string | null;
  providerMessageId: string | null;
  createdAt: string;
  updatedAt: string;
  group?: { id: number; title: string | null; externalGroupId: string; enabled: boolean };
  message?: { id: number; type: string; content: string | null; createdAt: string; roomId: number };
  attempts?: Array<{ id: number; attemptNo: number; status: string; error: string | null; createdAt: string }>;
}

export interface WhatsAppQueueCounts {
  waiting?: number;
  active?: number;
  delayed?: number;
  failed?: number;
  completed?: number;
}

export interface WhatsAppStatusPayload {
  connection: WhatsAppConnection;
  settings: WhatsAppSettings;
  stats: {
    deliveries: Record<string, number>;
    groupsTotal: number;
    groupsEnabled: number;
    pendingOutbox: number;
  };
  queue: {
    available: boolean;
    outbox: WhatsAppQueueCounts | null;
    delivery: WhatsAppQueueCounts | null;
    dlq: WhatsAppQueueCounts | null;
  };
}

async function unwrap<T>(promise: Promise<{ data: { status?: string; message?: string; data?: T } }>, fallback: string): Promise<T> {
  const { data } = await promise;
  if (data.status !== 'success' || data.data === undefined) {
    throw new Error(data.message ?? fallback);
  }
  return data.data;
}

export function getWhatsAppStatus() {
  return unwrap<WhatsAppStatusPayload>(
    apiClient.get('/api/admin/integrations/whatsapp/status'),
    'Не удалось загрузить статус WhatsApp',
  );
}

export function saveWhatsAppCredentials(payload: {
  idInstance: string;
  apiTokenInstance: string;
  apiUrl?: string;
  mediaUrl?: string;
}) {
  return unwrap<WhatsAppConnection>(
    apiClient.post('/api/admin/integrations/whatsapp/credentials', payload),
    'Не удалось сохранить доступ GREEN-API',
  );
}

export function clearWhatsAppCredentials() {
  return unwrap<WhatsAppConnection>(
    apiClient.delete('/api/admin/integrations/whatsapp/credentials'),
    'Не удалось удалить доступ GREEN-API',
  );
}

export function getWhatsAppQr() {
  return unwrap<WhatsAppQrPayload>(
    apiClient.get('/api/admin/integrations/whatsapp/qr'),
    'Не удалось получить QR-код GREEN-API',
  );
}

export function logoutWhatsApp() {
  return unwrap<WhatsAppConnection>(
    apiClient.post('/api/admin/integrations/whatsapp/logout'),
    'Не удалось выйти из WhatsApp',
  );
}

export function getWhatsAppSourceRooms() {
  return unwrap<WhatsAppSourceRoom[]>(
    apiClient.get('/api/admin/integrations/whatsapp/source-rooms'),
    'Не удалось загрузить каналы Iceberg',
  );
}

export function updateWhatsAppSettings(payload: {
  enabled?: boolean;
  sourceRoomIds?: number[];
  sourceRoomId?: number | null;
}) {
  return unwrap<WhatsAppSettings>(
    apiClient.patch('/api/admin/integrations/whatsapp/settings', payload),
    'Не удалось сохранить настройки WhatsApp',
  );
}

export function getWhatsAppGroups() {
  return unwrap<{ connection: WhatsAppConnection; groups: WhatsAppGroup[]; syncedFromProvider: boolean }>(
    apiClient.get('/api/admin/integrations/whatsapp/groups'),
    'Не удалось загрузить группы WhatsApp',
  );
}

export function updateWhatsAppGroup(id: number, enabled: boolean) {
  return unwrap<WhatsAppGroup>(
    apiClient.patch(`/api/admin/integrations/whatsapp/groups/${id}`, { enabled }),
    'Не удалось обновить группу WhatsApp',
  );
}

export function getWhatsAppDeliveries(params: { page: number; limit?: number; status?: string }) {
  return unwrap<{ items: WhatsAppDelivery[]; total: number; page: number; limit: number }>(
    apiClient.get('/api/admin/integrations/whatsapp/deliveries', { params }),
    'Не удалось загрузить журнал доставок',
  );
}

export function getWhatsAppDelivery(id: number) {
  return unwrap<WhatsAppDelivery>(
    apiClient.get(`/api/admin/integrations/whatsapp/deliveries/${id}`),
    'Не удалось загрузить доставку',
  );
}

export function retryWhatsAppDelivery(id: number) {
  return unwrap<WhatsAppDelivery>(
    apiClient.post(`/api/admin/integrations/whatsapp/deliveries/${id}/retry`),
    'Не удалось повторить доставку',
  );
}
