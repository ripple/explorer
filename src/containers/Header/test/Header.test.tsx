import { render, cleanup, act } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { BrowserRouter as Router } from 'react-router'
import { QueryClientProvider } from 'react-query'
import i18n from '../../../i18n/testConfigEnglish'
import SocketContext from '../../shared/SocketContext'
import MockWsClient from '../../test/mockWsClient'
import { Header } from '../index'
import { queryClient } from '../../shared/QueryClient'

describe('Header component', () => {
  let client: MockWsClient

  const renderHeader = () =>
    render(
      <I18nextProvider i18n={i18n}>
        <Router>
          <SocketContext.Provider value={client as any}>
            <QueryClientProvider client={queryClient}>
              <Header />
            </QueryClientProvider>
          </SocketContext.Provider>
        </Router>
      </I18nextProvider>,
    )

  beforeEach(() => {
    client = new MockWsClient()
  })

  afterEach(() => {
    client.close()
    cleanup()
  })

  it('renders without crashing', () => {
    renderHeader()
  })

  it('renders all parts', () => {
    const { container } = renderHeader()
    expect(container.querySelectorAll('.search').length).toEqual(1)
    expect(container.querySelectorAll('.navbar-brand').length).toEqual(1)
    expect(container.querySelectorAll('.network').length).toEqual(1)
  })

  it('closes the mobile menu when the location changes', () => {
    const { container } = renderHeader()
    const toggle = container.querySelector<HTMLInputElement>(
      '.navbar-toggle-state',
    )!
    toggle.checked = true

    act(() => {
      window.history.pushState({}, '', '/transactions/abc')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })

    expect(toggle.checked).toBe(false)
  })
})
