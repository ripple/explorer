import { createSimpleRenderFactory, expectSimpleRowText } from '../../test'
import { Simple } from '../Simple'
import PermissionedDomainSet from './mock_data/PermissionedDomainSet.json'

const renderComponent = createSimpleRenderFactory(Simple)
const EXISTING_DOMAIN_ID =
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'

describe('PermissionedDomainSetSimple: Renders', () => {
  it('renders created domain ID', () => {
    const { container, unmount } = renderComponent(PermissionedDomainSet)

    expectSimpleRowText(
      container,
      'domain-id',
      '1FF57AD569BC5258A4D3C5AAB77DDEBB68E286F72D8EAB49DEE3DD35C2C5A4AF',
    )
    expectSimpleRowText(
      container,
      'cred-type',
      '4964656E74697479446F63756D656E74',
    )
    expectSimpleRowText(
      container,
      'cred-issuer',
      'rUVQzukKnGSw4qNjEvBxLxquaLaMwzVBab',
    )

    unmount()
  })

  it('renders tx DomainID once when modifying an existing domain', () => {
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
      container.querySelectorAll('[data-testid="domain-id"]'),
    ).toHaveLength(1)
    expectSimpleRowText(container, 'domain-id', EXISTING_DOMAIN_ID)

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
    expectSimpleRowText(
      container,
      'cred-type',
      '4964656E74697479446F63756D656E74',
    )
    expectSimpleRowText(
      container,
      'cred-issuer',
      'rUVQzukKnGSw4qNjEvBxLxquaLaMwzVBab',
    )

    unmount()
  })
})
