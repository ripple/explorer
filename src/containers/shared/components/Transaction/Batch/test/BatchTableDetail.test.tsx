import { render, waitFor } from '@testing-library/react'
import i18n from '../../../../../../i18n/testConfigEnglish'
import * as rippled from '../../../../../../rippled/lib/rippled'
import { TableDetail } from '../TableDetail'
import Batch from './mock_data/Batch.json'
import InnerTransaction from './mock_data/InnerTxSuccessful.json'
import MockWsClient from '../../../../../test/mockWsClient'
import summarizeTransaction from '../../../../../../rippled/lib/txSummary'
import { QuickHarness } from '../../../../../test/utils'
import SocketContext from '../../../../SocketContext'

function renderComponent(tx: any, socketMock: any = {}) {
  const data = summarizeTransaction(tx, true)
  return render(
    <QuickHarness i18n={i18n}>
      <SocketContext.Provider value={socketMock}>
        <TableDetail instructions={data.details!.instructions} />
      </SocketContext.Provider>
    </QuickHarness>,
  )
}

jest.mock('../../../../../../rippled/lib/rippled', () => ({
  __esModule: true,
  getTransaction: jest.fn(),
}))

const mockedGetTransaction = rippled.getTransaction as jest.Mock

describe('Batch: TableDetail', () => {
  let client

  beforeEach(() => {
    client = new MockWsClient()
  })
  afterEach(() => {
    client.close()
    mockedGetTransaction.mockReset()
  })
  it('renders', async () => {
    mockedGetTransaction.mockImplementation((_, txId) => {
      if (
        txId ===
        'EB5933399A49541B65552C5B5959AEECC520D10B946EC30F5A39B9EAA16C7D56'
      ) {
        return Promise.resolve(InnerTransaction)
      }
      return Promise.reject(new Error('transaction not found'))
    })
    const { container } = renderComponent(Batch)
    await waitFor(() => {
      expect(container).toHaveTextContent(
        'Batch 3 transactions' +
          'Applied Inner Transactions: ' +
          'EB5933399A49541B65552C5B5959AEECC520D10B946EC30F5A39B9EAA16C7D56',
      )
    })
  })
  it('does not list an inner tx applied by another Batch', async () => {
    mockedGetTransaction.mockImplementation((_, txId) =>
      Promise.resolve({
        ...InnerTransaction,
        meta: {
          ...InnerTransaction.meta,
          // only the second inner tx was applied by the Batch being shown
          ParentBatchID: txId.startsWith('FD62') ? Batch.hash : 'ANOTHER_BATCH',
        },
      }),
    )
    const { container } = renderComponent(Batch)
    await waitFor(() => {
      expect(container).toHaveTextContent('FD62E8028755E60A')
    })
    expect(container.querySelectorAll('a.hash')).toHaveLength(1)
  })
})
