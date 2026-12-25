import { Button, Result, Spin } from 'antd'
import { Component, lazy, Suspense } from 'react'

const ItemsPage = lazy(() => import('./index'))

export class ItemsRoute extends Component {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    if (this.state.failed) {
      return (
        <Result
          status="error"
          title="Не удалось открыть справочник"
          extra={
            <Button onClick={() => window.location.reload()}>
              Обновить страницу
            </Button>
          }
        />
      )
    }
    return (
      <Suspense fallback={<Spin aria-label="Загрузка справочника" />}>
        <ItemsPage />
      </Suspense>
    )
  }
}
