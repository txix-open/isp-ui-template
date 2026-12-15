import { DatabaseOutlined } from '@ant-design/icons'
import { AdminBase } from 'isp-admin-ui-kit'
import type { ComponentProps } from 'react'

import { PageAccessGuard } from '../components/PageAccessGuard'
import { permissions } from '../constants/permissions'
import { ItemsRoute } from '../pages/ItemsPage/ItemsRoute'

export const routes: NonNullable<
  ComponentProps<typeof AdminBase>['customRouters']
> = [
  {
    key: 'example-items',
    label: 'Справочник',
    route: '/example-items',
    permissions: [permissions.view],
    icon: <DatabaseOutlined />,
    element: (
      <PageAccessGuard permission={permissions.view}>
        <ItemsRoute />
      </PageAccessGuard>
    )
  }
]
