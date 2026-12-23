import { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu, Button, Typography, Space, Grid, ConfigProvider, Badge } from 'antd';
import {
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  HomeOutlined,
  AppstoreOutlined,
  SwapOutlined,
  MessageOutlined,
  UserOutlined,
  BankOutlined,
  TeamOutlined,
  AuditOutlined,
  CalculatorOutlined,
  InboxOutlined,
  ShoppingOutlined,
  RobotOutlined,
  ApiOutlined,
} from '@ant-design/icons';
import { logout } from '@/features/auth';
import { useQuery, useQueries } from '@tanstack/react-query';
import { getProfile } from '@/entities/user';
import { getStaffApplicationStats, userManagementKeys } from '@/features/user-management';
import { getOrders, orderAdminKeys } from '@/features/order-admin';
import logo from '@/assets/logo/logo.png';

const { Header, Sider, Content } = Layout;

const SIDEBAR_BG = '#d7eefb';
const SIDEBAR_HOVER_BG = '#b9e0f5';
const SIDEBAR_SELECTED_BG = '#9fd0ef';
const SIDEBAR_TEXT = '#16324f';
const SIDEBAR_SELECTED_TEXT = '#0b3d66';

// Весовые ждут взвешивания (AWAITING_CONFIRMATION). Обычные после оплаты
// почти сразу уходят в PICKING; PENDING остаётся, если автопостановка не сработала.
const ORDER_BADGE_STATUSES = ['AWAITING_CONFIRMATION', 'PENDING', 'PICKING'] as const;

const BASE_MENU = [
  { key: '/',          label: 'Кабинет',  icon: <HomeOutlined /> },
  { key: '/products',  label: 'Продукты', icon: <AppstoreOutlined /> },
  { key: '/returns',   label: 'Возвраты', icon: <SwapOutlined /> },
  { key: '/feedbacks', label: 'Отзывы',   icon: <MessageOutlined /> },
  { key: '/profile',   label: 'Профиль',  icon: <UserOutlined /> },
];

export function MainLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.md;
  const navigate  = useNavigate();
  const location  = useLocation();

  const { data: user } = useQuery({
    queryKey: ['profile'],
    queryFn: getProfile,
  });

  const isAdmin = user?.role === 'ADMIN';
  const isEmployee = user?.role === 'EMPLOYEE';
  const isSuperAdmin = user?.admin?.isSuperAdmin === true;

  const { data: applicationStats } = useQuery({
    queryKey: userManagementKeys.applicationStats(),
    queryFn: getStaffApplicationStats,
    enabled: isSuperAdmin,
    staleTime: 60_000,
  });

  const pendingApplications = applicationStats?.pending ?? 0;

  const orderBadgeQueries = useQueries({
    queries: ORDER_BADGE_STATUSES.map((status) => ({
      queryKey: orderAdminKeys.list({ status, page: 1, limit: 1 }),
      queryFn: () => getOrders({ status, page: 1, limit: 1 }),
      enabled: isAdmin,
      staleTime: 30_000,
      refetchInterval: 30_000,
    })),
  });

  const orderBadgeCount = orderBadgeQueries.reduce(
    (sum, query) => sum + (query.data?.pagination.total ?? 0),
    0,
  );

  const menuItems = isAdmin
    ? [
        ...BASE_MENU,
        {
          key: '/orders',
          label: 'Заказы',
          icon: (
            <Badge count={orderBadgeCount} size="small" offset={[4, 0]}>
              <ShoppingOutlined style={{ color: 'inherit' }} />
            </Badge>
          ),
        },
        { key: '/accounting', label: 'Бухгалтерия', icon: <CalculatorOutlined /> },
        { key: '/warehouses', label: 'Склады', icon: <BankOutlined /> },
        { key: '/users', label: 'Пользователи', icon: <TeamOutlined /> },
        { key: '/ai-monitoring', label: 'Мониторинг ИИ', icon: <RobotOutlined /> },
        ...(isSuperAdmin
          ? [
              {
                key: '/integrations/whatsapp',
                label: 'Интеграции',
                icon: <ApiOutlined />,
              },
              {
                key: '/staff-applications',
                label: 'Заявки',
                icon: (
                  <Badge count={pendingApplications} size="small" offset={[4, 0]}>
                    <AuditOutlined style={{ color: 'inherit' }} />
                  </Badge>
                ),
              },
            ]
          : []),
      ]
    : isEmployee
      ? [
          ...BASE_MENU,
          { key: '/accounting/supplies', label: 'Поставки', icon: <InboxOutlined /> },
          { key: '/accounting/inventory', label: 'Инвентаризация', icon: <AuditOutlined /> },
        ]
      : BASE_MENU;

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const displayName =
    user?.supplier?.companyName ??
    user?.employee?.name ??
    user?.admin?.name ??
    user?.email ??
    'Пользователь';

  const effectiveCollapsed = isMobile ? true : collapsed;
  const siderWidth = isMobile ? 50 : (effectiveCollapsed ? 80 : 200);

  // Highlight the first path segment, e.g. "/warehouses/5" → "/warehouses"
  const segments = location.pathname.split('/').filter(Boolean);
  const selectedKey = location.pathname === '/'
    ? '/'
    : location.pathname.startsWith('/integrations/')
      ? '/integrations/whatsapp'
      : (isEmployee && segments[0] === 'accounting' && (segments[1] === 'supplies' || segments[1] === 'inventory'))
        ? `/accounting/${segments[1]}`
        : `/${segments[0] ?? ''}`;

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        trigger={null}
        collapsible
        collapsed={effectiveCollapsed}
        width={siderWidth}
        collapsedWidth={siderWidth}
        style={{
          position: 'fixed',
          height: '100vh',
          left: 0,
          top: 0,
          bottom: 0,
          zIndex: 100,
          overflow: 'auto',
          background: SIDEBAR_BG,
        }}
      >
        <div
          style={{
            height: effectiveCollapsed ? 40 : 64,
            margin: effectiveCollapsed ? '8px 6px' : '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            transition: 'all 0.2s',
          }}
        >
          <img
            src={logo}
            alt="Iceberg"
            style={{
              width: effectiveCollapsed ? (isMobile ? 20 : 28) : 80,
              objectFit: 'contain',
              transition: 'width 0.2s',
            }}
          />
        </div>
        <ConfigProvider
          theme={{
            components: {
              Menu: {
                itemHeight: isMobile ? 44 : 40,
                itemBorderRadius: isMobile ? 12 : 8,
                itemMarginInline: isMobile ? 6 : 4,
                itemMarginBlock: isMobile ? 6 : 4,
                iconMarginInlineEnd: isMobile ? 0 : 10,
                itemBg: SIDEBAR_BG,
                itemColor: SIDEBAR_TEXT,
                itemHoverColor: SIDEBAR_TEXT,
                itemSelectedColor: SIDEBAR_SELECTED_TEXT,
                itemSelectedBg: SIDEBAR_SELECTED_BG,
                itemHoverBg: SIDEBAR_HOVER_BG,
              },
            },
          }}
        >
          <Menu
            theme="light"
            mode="inline"
            selectedKeys={[selectedKey]}
            items={menuItems}
            onClick={({ key }) => navigate(key)}
            style={{
              background: SIDEBAR_BG,
              paddingRight: isMobile ? 0 : undefined,
              textAlign: isMobile ? 'center' : undefined,
            }}
            inlineIndent={isMobile ? 0 : 24}
          />
        </ConfigProvider>
      </Sider>

      <Layout style={{ marginLeft: siderWidth, transition: 'margin-left 0.2s' }}>
        <Header
          style={{
            padding: '0 16px',
            background: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            position: 'sticky',
            top: 0,
            zIndex: 99,
          }}
        >
          <Space>
            <Button
              type="text"
              icon={effectiveCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setCollapsed(!collapsed)}
              disabled={isMobile}
            />
            {!isMobile && <Typography.Text type="secondary">{displayName}</Typography.Text>}
          </Space>
          <Button type="text" danger icon={<LogoutOutlined />} onClick={handleLogout}>
            {!isMobile && 'Выйти'}
          </Button>
        </Header>

        <Content
          style={{
            margin: isMobile ? 10 : 24,
            padding: isMobile ? 12 : 24,
            background: '#fff',
            borderRadius: 8,
          }}
        >
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
