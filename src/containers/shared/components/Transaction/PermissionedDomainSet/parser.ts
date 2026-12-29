import type { PermissionedDomainSet, TransactionMetadata } from 'xrpl'
import { findNode, SUCCESSFUL_TRANSACTION } from '../../../transactionUtils'

export const parser = (
  tx: PermissionedDomainSet,
  meta: TransactionMetadata,
): PermissionedDomainSet & { domainID?: string } => {
  const createdDomainID: string | undefined =
    !tx.DomainID &&
    meta?.TransactionResult === SUCCESSFUL_TRANSACTION &&
    Array.isArray(meta?.AffectedNodes)
      ? findNode(meta, 'CreatedNode', 'PermissionedDomain')?.LedgerIndex
      : undefined

  return {
    ...tx,
    domainID: tx.DomainID || createdDomainID,
  }
}
