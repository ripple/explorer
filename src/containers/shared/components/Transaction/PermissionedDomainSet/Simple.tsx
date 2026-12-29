import { useTranslation } from 'react-i18next'
import { TransactionSimpleComponent, TransactionSimpleProps } from '../types'
import { SimpleRow } from '../SimpleRow'
import { parser } from './parser'

const Simple: TransactionSimpleComponent = (
  props: TransactionSimpleProps<ReturnType<typeof parser>>,
) => {
  const { t } = useTranslation()
  const { data } = props
  const { AcceptedCredentials: acceptedCredentials, domainID } =
    data.instructions

  return (
    <>
      {domainID && (
        <SimpleRow label={t('domain_id')} data-testid="domain-id">
          {domainID}
        </SimpleRow>
      )}
      <SimpleRow
        label={t('accepted_credentials')}
        data-testid="accepted-credentials"
      >
        {acceptedCredentials.map((credential) => (
          <div
            key={`${credential.Credential.Issuer}-${credential.Credential.CredentialType}`}
          >
            <SimpleRow label={t('credential_type')} data-testid="cred-type">
              {credential.Credential.CredentialType}
            </SimpleRow>
            <SimpleRow label={t('credential_issuer')} data-testid="cred-issuer">
              {credential.Credential.Issuer}
            </SimpleRow>
          </div>
        ))}
      </SimpleRow>
    </>
  )
}

export { Simple }
