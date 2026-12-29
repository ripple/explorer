import { createTableDetailRenderFactory } from '../../test'
import { TableDetail } from '../TableDetail'
import PermissionedDomainSet from './mock_data/PermissionedDomainSet.json'

const renderComponent = createTableDetailRenderFactory(TableDetail)
const EXISTING_DOMAIN_ID =
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'

describe('PermissionedDomainSetTableDetail', () => {
  it('renders PermissionedDomainSetTableDetail with created domain ID', () => {
    const { container, unmount } = renderComponent(PermissionedDomainSet)

    expect(
      container.querySelector('[data-testid="domain-id"]'),
    ).toHaveTextContent(
      'domain_id: 1FF57AD569BC5258A4D3C5AAB77DDEBB68E286F72D8EAB49DEE3DD35C2C5A4AF',
    )
    expect(
      container.querySelector('[data-testid="cred-type"]'),
    ).toHaveTextContent('credential_type: 4964656E74697479446F63756D656E74')
    expect(
      container.querySelector('[data-testid="cred-issuer"]'),
    ).toHaveTextContent('credential_issuer: rUVQzukKnGSw4qNjEvBxLxquaLaMwzVBab')

    unmount()
  })

  it('renders tx DomainID when modifying an existing domain', () => {
    const modifiedTx = {
      ...PermissionedDomainSet,
      tx: {
        ...PermissionedDomainSet.tx,
        DomainID: EXISTING_DOMAIN_ID,
      },
      meta: {
        ...PermissionedDomainSet.meta,
        AffectedNodes: [
          {
            ModifiedNode: {
              LedgerEntryType: 'PermissionedDomain',
              LedgerIndex: EXISTING_DOMAIN_ID,
            },
          },
        ],
      },
    }

    const { container, unmount } = renderComponent(modifiedTx)

    expect(
      container.querySelector('[data-testid="domain-id"]'),
    ).toHaveTextContent(`domain_id: ${EXISTING_DOMAIN_ID}`)

    unmount()
  })

  it('omits domain ID for a failed create transaction', () => {
    const failedTx = {
      ...PermissionedDomainSet,
      meta: {
        ...PermissionedDomainSet.meta,
        TransactionResult: 'tecINSUFFICIENT_RESERVE',
        AffectedNodes: [],
      },
    }

    const { container, unmount } = renderComponent(failedTx)

    expect(
      container.querySelector('[data-testid="domain-id"]'),
    ).not.toBeInTheDocument()

    unmount()
  })
})
