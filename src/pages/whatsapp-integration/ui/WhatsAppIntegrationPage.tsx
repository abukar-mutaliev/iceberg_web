import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Empty,
  Form,
  Grid,
  Input,
  Row,
  Select,
  Space,
  Statistic,
  Switch,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { formatDate, getApiMessage } from '@/shared/lib';
import {
  clearWhatsAppCredentials,
  getWhatsAppDeliveries,
  getWhatsAppDelivery,
  getWhatsAppGroups,
  getWhatsAppQr,
  getWhatsAppSourceRooms,
  getWhatsAppStatus,
  logoutWhatsApp,
  retryWhatsAppDelivery,
  saveWhatsAppCredentials,
  updateWhatsAppGroup,
  updateWhatsAppSettings,
  type WhatsAppDelivery,
  type WhatsAppQueueCounts,
} from '../api/whatsapp-api';

const { Title, Text } = Typography;

function queueCount(value: number | undefined) {
  return Number.isFinite(value) ? Number(value) : 0;
}

function formatQueueState(counts: WhatsAppQueueCounts | null | undefined) {
  if (!counts) return 'Нет данных по этой очереди.';

  const waiting = queueCount(counts.waiting);
  const active = queueCount(counts.active);
  const delayed = queueCount(counts.delayed);
  const failed = queueCount(counts.failed);
  const completed = queueCount(counts.completed);

  if (waiting + active + delayed + failed === 0) {
    return completed > 0
      ? `Сейчас задач нет. Уже обработано: ${completed}.`
      : 'Очередь пуста: задач в ожидании, в работе и с ошибками нет.';
  }

  const parts = [
    `ожидают ${waiting}`,
    `в работе ${active}`,
    `отложены ${delayed}`,
    `ошибки ${failed}`,
    `завершены ${completed}`,
  ];
  return parts.join(', ') + '.';
}

const STATUS_COLORS: Record<string, string> = {
  not_configured: 'default',
  disconnected: 'orange',
  error: 'red',
  ready: 'green',
  PENDING: 'gold',
  PROCESSING: 'blue',
  DELIVERED: 'green',
  FAILED: 'orange',
  SKIPPED: 'default',
  DEAD: 'red',
};

export function WhatsAppIntegrationPage() {
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.md;
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string | undefined>();
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<number | null>(null);

  const statusQuery = useQuery({
    queryKey: ['admin', 'whatsapp', 'status'],
    queryFn: getWhatsAppStatus,
    refetchInterval: 15000,
  });
  const roomsQuery = useQuery({
    queryKey: ['admin', 'whatsapp', 'source-rooms'],
    queryFn: getWhatsAppSourceRooms,
  });
  const groupsQuery = useQuery({
    queryKey: ['admin', 'whatsapp', 'groups'],
    queryFn: getWhatsAppGroups,
  });
  const deliveriesQuery = useQuery({
    queryKey: ['admin', 'whatsapp', 'deliveries', page, statusFilter],
    queryFn: () => getWhatsAppDeliveries({ page, limit: 20, status: statusFilter }),
  });
  const deliveryDetailQuery = useQuery({
    queryKey: ['admin', 'whatsapp', 'delivery', selectedDeliveryId],
    queryFn: () => getWhatsAppDelivery(selectedDeliveryId as number),
    enabled: selectedDeliveryId != null,
  });
  const connectionStatus = statusQuery.data?.connection?.status;
  const credentialsConfigured = Boolean(statusQuery.data?.connection?.credentialsConfigured);
  const showQr = credentialsConfigured && connectionStatus !== 'ready';
  const qrQuery = useQuery({
    queryKey: ['admin', 'whatsapp', 'qr'],
    queryFn: getWhatsAppQr,
    enabled: showQr,
    refetchInterval: showQr ? 8000 : false,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin', 'whatsapp'] });

  const settingsMutation = useMutation({
    mutationFn: updateWhatsAppSettings,
    onSuccess: () => {
      message.success('Настройки сохранены');
      invalidate();
    },
    onError: (error) => message.error(getApiMessage(error)),
  });
  const groupMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) => updateWhatsAppGroup(id, enabled),
    onSuccess: () => invalidate(),
    onError: (error) => message.error(getApiMessage(error)),
  });
  const retryMutation = useMutation({
    mutationFn: retryWhatsAppDelivery,
    onSuccess: () => {
      message.success('Повторная обработка поставлена в очередь');
      invalidate();
    },
    onError: (error) => message.error(getApiMessage(error)),
  });
  const credentialsMutation = useMutation({
    mutationFn: saveWhatsAppCredentials,
    onSuccess: () => {
      message.success('Доступ GREEN-API сохранён. Авторизуйте номер по QR-коду.');
      invalidate();
    },
    onError: (error) => message.error(getApiMessage(error)),
  });
  const logoutMutation = useMutation({
    mutationFn: logoutWhatsApp,
    onSuccess: () => {
      message.success('Сессия WhatsApp завершена');
      invalidate();
    },
    onError: (error) => message.error(getApiMessage(error)),
  });
  const clearCredentialsMutation = useMutation({
    mutationFn: clearWhatsAppCredentials,
    onSuccess: () => {
      message.success('Доступ GREEN-API удалён');
      invalidate();
    },
    onError: (error) => message.error(getApiMessage(error)),
  });

  const connection = statusQuery.data?.connection;
  const settings = statusQuery.data?.settings;
  const stats = statusQuery.data?.stats;
  const queue = statusQuery.data?.queue;
  const groups = groupsQuery.data?.groups ?? [];
  const rooms = roomsQuery.data ?? [];
  const deliveries = deliveriesQuery.data?.items ?? [];

  const selectedSourceRoomIds = settings?.sourceRoomIds?.length
    ? settings.sourceRoomIds
    : (settings?.sourceRoomId ? [settings.sourceRoomId] : []);
  const canEnable = Boolean(connection?.ready && selectedSourceRoomIds.length > 0);

  const deliveryColumns: ColumnsType<WhatsAppDelivery> = useMemo(() => [
    { title: 'ID', dataIndex: 'id', width: 80 },
    {
      title: 'Сообщение',
      key: 'message',
      render: (_, row) => row.message ? `#${row.message.id} · ${row.message.type}` : `#${row.messageId}`,
    },
    {
      title: 'Группа',
      key: 'group',
      render: (_, row) => row.group?.title || row.group?.externalGroupId || row.groupId,
    },
    {
      title: 'Статус',
      dataIndex: 'status',
      render: (status: string) => <Tag color={STATUS_COLORS[status] || 'default'}>{status}</Tag>,
    },
    { title: 'Попытки', dataIndex: 'attemptCount', width: 100 },
    {
      title: 'Ошибка',
      dataIndex: 'lastError',
      ellipsis: true,
      render: (value: string | null) => value || '—',
    },
    {
      title: 'Обновлено',
      dataIndex: 'updatedAt',
      render: (value: string) => formatDate(value),
    },
    {
      title: '',
      key: 'actions',
      render: (_, row) => (
        <Space>
          <Button size="small" onClick={() => setSelectedDeliveryId(row.id)}>Детали</Button>
          {row.status !== 'DELIVERED' && (
            <Button
              size="small"
              onClick={() => retryMutation.mutate(row.id)}
              loading={retryMutation.isPending}
            >
              Повторить
            </Button>
          )}
        </Space>
      ),
    },
  ], [retryMutation]);

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Title level={isMobile ? 4 : 3} style={{ margin: 0 }}>Интеграции → WhatsApp</Title>

      {statusQuery.isError && (
        <Alert type="error" message={getApiMessage(statusQuery.error)} />
      )}

      <Card title="Состояние подключения" loading={statusQuery.isLoading}>
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="GREEN-API — неофициальный linked-device шлюз для уже существующих групп"
          description="Cloud API не умеет писать в заранее созданные пользовательские группы. GREEN-API подключает отдельный номер как связанное устройство. WhatsApp может ограничить или заблокировать этот номер. Успешная отправка не имитируется: статус ready появляется только после реальной авторизации инстанса."
        />
        <Descriptions column={isMobile ? 1 : 2} size="small">
          <Descriptions.Item label="Статус">
            <Tag color={STATUS_COLORS[connection?.status || 'not_configured']}>
              {connection?.status || 'not_configured'}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="Провайдер">{connection?.provider || 'не выбран'}</Descriptions.Item>
          <Descriptions.Item label="Инстанс">{connection?.idInstance || '—'}</Descriptions.Item>
          <Descriptions.Item label="Номер">{connection?.phone || '—'}</Descriptions.Item>
          <Descriptions.Item label="Отправка">{connection?.canSend ? 'доступна' : 'недоступна'}</Descriptions.Item>
          <Descriptions.Item label="Список групп">{connection?.canListGroups ? 'доступен' : 'недоступен'}</Descriptions.Item>
          {connection?.lastError && (
            <Descriptions.Item label="Ошибка">{connection.lastError}</Descriptions.Item>
          )}
        </Descriptions>
      </Card>

      <Card title="Подключение GREEN-API">
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <Text type="secondary">
            Создайте инстанс в консоли GREEN-API, скопируйте idInstance, apiTokenInstance и при необходимости apiUrl/mediaUrl.
            Номер должен уже состоять в целевых группах. Токен хранится только в зашифрованном виде и в интерфейс не возвращается.
          </Text>
          <Form
            layout="vertical"
            onFinish={(values) => credentialsMutation.mutate({
              idInstance: values.idInstance,
              apiTokenInstance: values.apiTokenInstance,
              apiUrl: values.apiUrl || undefined,
              mediaUrl: values.mediaUrl || undefined,
            })}
          >
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="idInstance"
                  label="idInstance"
                  rules={[{ required: true, message: 'Укажите idInstance' }]}
                >
                  <Input placeholder="1101..." autoComplete="off" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="apiTokenInstance"
                  label="apiTokenInstance"
                  rules={[{ required: true, message: 'Укажите apiTokenInstance' }]}
                >
                  <Input.Password placeholder="токен из консоли GREEN-API" autoComplete="new-password" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="apiUrl" label="apiUrl">
                  <Input placeholder="https://api.green-api.com" autoComplete="off" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="mediaUrl" label="mediaUrl">
                  <Input placeholder="https://media.green-api.com" autoComplete="off" />
                </Form.Item>
              </Col>
            </Row>
            <Space wrap>
              <Button type="primary" htmlType="submit" loading={credentialsMutation.isPending}>
                Сохранить доступ
              </Button>
              {connection?.credentialsConfigured && (
                <Button onClick={() => logoutMutation.mutate()} loading={logoutMutation.isPending}>
                  Выйти из WhatsApp
                </Button>
              )}
              {connection?.credentialsConfigured && (
                <Button danger onClick={() => clearCredentialsMutation.mutate()} loading={clearCredentialsMutation.isPending}>
                  Удалить доступ
                </Button>
              )}
            </Space>
          </Form>

          {showQr && (
            <div>
              <Text>Отсканируйте QR в WhatsApp: Связанные устройства → Привязка устройства.</Text>
              {qrQuery.data?.qrImage ? (
                <div style={{ marginTop: 12 }}>
                  <img src={qrQuery.data.qrImage} alt="QR-код GREEN-API" width={240} height={240} />
                </div>
              ) : (
                <Alert
                  style={{ marginTop: 12 }}
                  type={qrQuery.isError ? 'error' : 'info'}
                  message={qrQuery.isError
                    ? getApiMessage(qrQuery.error)
                    : (qrQuery.data?.message || 'QR-код появится, когда инстанс будет готов к авторизации')}
                />
              )}
            </div>
          )}
        </Space>
      </Card>

      <Card title="Автоматическая публикация" loading={statusQuery.isLoading}>
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <div>
            <Text>Каналы Iceberg</Text>
            <Select
              mode="multiple"
              allowClear
              style={{ width: '100%', marginTop: 8 }}
              placeholder="Выберите каналы: ассортимент и маршруты"
              value={selectedSourceRoomIds}
              options={rooms.map((room) => ({
                value: room.id,
                label: `${room.title || `Канал #${room.id}`}${room.purpose ? ` · ${room.purpose}` : ''}`,
              }))}
              onChange={(sourceRoomIds) => settingsMutation.mutate({ sourceRoomIds })}
            />
            <Text type="secondary">
              Можно выбрать несколько каналов. В WhatsApp уходят текст, фото, голосовые и остановки.
            </Text>
          </div>
          <Space>
            <Switch
              checked={Boolean(settings?.enabled)}
              disabled={!canEnable && !settings?.enabled}
              onChange={(enabled) => settingsMutation.mutate({ enabled })}
            />
            <Text>Автопубликация после сохранения сообщения</Text>
          </Space>
          {!connection?.ready && (
            <Text type="secondary">
              Включить автопубликацию можно только после авторизации номера в GREEN-API.
            </Text>
          )}
        </Space>
      </Card>

      <Card title="Выбранные группы WhatsApp" loading={groupsQuery.isLoading}>
        {groups.length === 0 ? (
          <Empty description="Группы появятся после авторизации номера GREEN-API. Фиктивный список не показывается." />
        ) : (
          <Table
            rowKey="id"
            pagination={false}
            dataSource={groups}
            columns={[
              { title: 'Название', dataIndex: 'title', render: (value: string | null, row) => value || row.externalGroupId },
              { title: 'Внешний ID', dataIndex: 'externalGroupId' },
              {
                title: 'Публикация',
                dataIndex: 'enabled',
                render: (enabled: boolean, row) => (
                  <Switch
                    checked={enabled}
                    onChange={(next) => groupMutation.mutate({ id: row.id, enabled: next })}
                  />
                ),
              },
            ]}
          />
        )}
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={12} md={6}><Card><Statistic title="Доставлено" value={stats?.deliveries?.DELIVERED || 0} /></Card></Col>
        <Col xs={12} md={6}><Card><Statistic title="Ошибки" value={(stats?.deliveries?.FAILED || 0) + (stats?.deliveries?.DEAD || 0)} /></Card></Col>
        <Col xs={12} md={6}><Card><Statistic title="В очереди outbox" value={stats?.pendingOutbox || 0} /></Card></Col>
        <Col xs={12} md={6}><Card><Statistic title="Активные группы" value={stats?.groupsEnabled || 0} /></Card></Col>
      </Row>

      <Card title="Состояние очереди">
        {queue?.available ? (
          <Descriptions column={1} size="small">
            <Descriptions.Item label="Исходящие (outbox)">{formatQueueState(queue.outbox)}</Descriptions.Item>
            <Descriptions.Item label="Доставка">{formatQueueState(queue.delivery)}</Descriptions.Item>
            <Descriptions.Item label="Ошибки без повтора (DLQ)">{formatQueueState(queue.dlq)}</Descriptions.Item>
          </Descriptions>
        ) : (
          <Alert type="info" message="Очередь Redis сейчас недоступна. События сохраняются в outbox и будут обработаны после восстановления." />
        )}
      </Card>

      <Card
        title="История отправленных сообщений"
        extra={(
          <Select
            allowClear
            placeholder="Статус"
            style={{ width: 160 }}
            value={statusFilter}
            onChange={(value) => {
              setStatusFilter(value);
              setPage(1);
            }}
            options={['PENDING', 'PROCESSING', 'DELIVERED', 'FAILED', 'SKIPPED', 'DEAD'].map((value) => ({ value, label: value }))}
          />
        )}
      >
        <Table
          rowKey="id"
          loading={deliveriesQuery.isLoading}
          columns={deliveryColumns}
          dataSource={deliveries}
          scroll={{ x: 900 }}
          pagination={{
            current: page,
            pageSize: 20,
            total: deliveriesQuery.data?.total ?? 0,
            onChange: setPage,
          }}
        />
      </Card>

      {selectedDeliveryId != null && (
        <Card
          title={`Ошибки и попытки доставки #${selectedDeliveryId}`}
          extra={<Button onClick={() => setSelectedDeliveryId(null)}>Закрыть</Button>}
          loading={deliveryDetailQuery.isLoading}
        >
          <Table
            rowKey="id"
            pagination={false}
            dataSource={deliveryDetailQuery.data?.attempts ?? []}
            columns={[
              { title: 'Попытка', dataIndex: 'attemptNo' },
              { title: 'Статус', dataIndex: 'status' },
              { title: 'Ошибка', dataIndex: 'error', render: (value: string | null) => value || '—' },
              { title: 'Время', dataIndex: 'createdAt', render: (value: string) => formatDate(value) },
            ]}
          />
        </Card>
      )}
    </Space>
  );
}
