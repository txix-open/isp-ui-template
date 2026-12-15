import { Result } from 'antd'
import { createBrowserRouter, Link } from 'react-router-dom'

import { PageAccessGuard } from '../components/PageAccessGuard'
import { SessionGuard } from '../components/SessionGuard'
import { permissions } from '../constants/permissions'
import { AppLayout } from '../layouts/AppLayout'
import HomePage from '../pages/HomePage'
import { ItemsRoute } from '../pages/ItemsPage/ItemsRoute'
import LoginPage from '../pages/LoginPage'

export const router = createBrowserRouter(
  [
    { path: '/login', element: <LoginPage /> },
    {
      element: <SessionGuard />,
      children: [
        {
          element: <AppLayout />,
          children: [
            { index: true, element: <HomePage /> },
            {
              path: '/items',
              element: (
                <PageAccessGuard permission={permissions.view}>
                  <ItemsRoute />
                </PageAccessGuard>
              )
            },
            {
              path: '*',
              element: (
                <Result
                  status="404"
                  title="Страница не найдена"
                  extra={<Link to="/">На главную</Link>}
                />
              )
            }
          ]
        }
      ]
    }
  ],
  { basename: import.meta.env.BASE_URL }
)
