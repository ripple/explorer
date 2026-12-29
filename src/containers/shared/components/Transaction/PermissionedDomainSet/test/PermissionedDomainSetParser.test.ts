import type { PermissionedDomainSet, TransactionMetadata } from 'xrpl'
import { parser } from '../parser'
import mockPermissionedDomainSet from './mock_data/PermissionedDomainSet.json'

const CREATED_DOMAIN_ID =
  '1FF57AD569BC5258A4D3C5AAB77DDEBB68E286F72D8EAB49DEE3DD35C2C5A4AF'
const EXISTING_DOMAIN_ID =
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'

describe('PermissionedDomainSet parser', () => {
  const baseTx = mockPermissionedDomainSet.tx as PermissionedDomainSet
  const baseMeta = mockPermissionedDomainSet.meta as TransactionMetadata

  it('extracts CreatedNode LedgerIndex on tesSUCCESS', () => {
    const result = parser(baseTx, baseMeta)
    expect(result.domainID).toBe(CREATED_DOMAIN_ID)
  })

  it('returns undefined domainID on failed create transactions', () => {
    const failedEmptyMeta = {
      ...baseMeta,
      TransactionResult: 'tecINSUFFICIENT_RESERVE',
      AffectedNodes: [],
    }
    expect(parser(baseTx, failedEmptyMeta).domainID).toBeUndefined()

    const failedMissingNodesMeta = {
      TransactionIndex: 0,
      TransactionResult: 'tecINSUFFICIENT_RESERVE',
    } as unknown as TransactionMetadata
    expect(parser(baseTx, failedMissingNodesMeta).domainID).toBeUndefined()

    const failedWithNodeMeta = {
      ...baseMeta,
      TransactionResult: 'tecINSUFFICIENT_RESERVE',
    }
    expect(parser(baseTx, failedWithNodeMeta).domainID).toBeUndefined()
  })

  it('returns tx.DomainID when modifying an existing domain without reading CreatedNode', () => {
    const modifyTx: PermissionedDomainSet = {
      ...baseTx,
      DomainID: EXISTING_DOMAIN_ID,
    }
    expect(parser(modifyTx, baseMeta).domainID).toBe(EXISTING_DOMAIN_ID)
  })

  it('returns undefined domainID on tesSUCCESS without a created PermissionedDomain node', () => {
    const metaWithoutCreatedDomain = {
      ...baseMeta,
      AffectedNodes: baseMeta.AffectedNodes.filter(
        (node) => !('CreatedNode' in node),
      ),
    }
    expect(parser(baseTx, metaWithoutCreatedDomain).domainID).toBeUndefined()
  })
})
