import { useTranslation } from 'react-i18next'
import { TransactionTableDetailProps } from '../types'
import { parser } from './parser'

export const TableDetail = ({
  instructions,
}: TransactionTableDetailProps<ReturnType<typeof parser>>) => {
  const { t } = useTranslation()
  const { AcceptedCredentials: acceptedCredentials, domainID } = instructions
  return (
    <div className="permissionedDomainSet">
      {domainID && (
        <div data-testid="domain-id">
          <span className="label">{t('domain_id')}: </span>
          <span className="case-sensitive">{domainID}</span>
        </div>
      )}
      {acceptedCredentials.map((credential) => (
        <div
          key={`${credential.Credential.Issuer}-${credential.Credential.CredentialType}`}
        >
          <div data-testid="cred-type">
            <span className="label">{t('credential_type')}: </span>
            <span className="case-sensitive">
              {credential.Credential.CredentialType}
            </span>
          </div>
          <div data-testid="cred-issuer">
            <span className="label">{t('credential_issuer')}: </span>
            <span className="case-sensitive">
              {credential.Credential.Issuer}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}
