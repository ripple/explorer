import { render, waitFor } from '@testing-library/react'
import moxios from 'moxios'
import WS from 'jest-websocket-mock'
import { Route } from 'react-router'
import i18n from '../../../i18n/testConfig'
import SocketContext from '../../shared/SocketContext'
import NetworkContext from '../../shared/NetworkContext'
import MockWsClient from '../../test/mockWsClient'
import { QuickHarness } from '../../test/utils'
import {
  UpgradeStatus,
  aggregateData,
  aggregateNodes,
  aggregateValidators,
  handleNodeVersion,
} from '../UpgradeStatus'
import { UPGRADE_STATUS_ROUTE } from '../../App/routes'

const undefinedValidatorsData = [
  {
    ledger_index: 74661353,
    ledger_hash:
      '613E298A8C0AEB816D16AA61952E0834BBD9B5E5677EA3E9A2413118EE074363',
  },
  {
    master_key: 'nHUakYHufAvdx5XqTS2F4Pu7i8fQqDqpKqXN2kUGHhBFcG38GNqL',
    signing_key: 'n9M38x7Sf7epp3gaxgcFxEtwkSc4w2ePb1SgfLiz9bVCr5Lvzrm8',
    unl: false,
    domain: 'gerty.one',
    ledger_index: 74554449,
    server_version: '1.9.4',
    agreement_1hour: {
      missed: 936,
      total: 936,
      score: '0.00000',
      incomplete: false,
    },
    agreement_24hour: {
      missed: 22338,
      total: 22338,
      score: '0.00000',
      incomplete: false,
    },
    agreement_30day: {
      missed: 263139,
      total: 535427,
      score: '0.50854',
      incomplete: false,
    },
    chain: 'chain.4',
    partial: false,
  },
]

const nodesData = [
  {
    node_public_key: 'n9JoeT8XKeBSR8y4D9aDz2PL1DD1j6LQwkRTbH2eFqeRmWYHj2Nw',
    networks: 'dev',
    complete_ledgers: '22085270-29882772',
    ip: '34.208.12.148',
    port: 2459,
    uptime: 1257336,
    version: '1.11.0-rc3',
    server_state: 'full',
    io_latency_ms: 1,
    load_factor_server: '256',
    inbound_count: 4,
    outbound_count: 9,
    lat: '45.82',
    long: '-119.73',
    country_code: 'US',
    country: 'United States',
    region: 'Oregon',
    region_code: 'OR',
    city: 'Boardman',
    postal_code: '97818',
    timezone: 'America/Los_Angeles',
  },
]

describe('handleNodeVersion', () => {
  it('strips the rippled- prefix', () => {
    expect(handleNodeVersion('rippled-3.1.3')).toEqual('3.1.3')
  })

  it('strips the xrpld- prefix', () => {
    expect(handleNodeVersion('xrpld-3.2.0')).toEqual('3.2.0')
  })

  it('preserves the release suffix', () => {
    expect(handleNodeVersion('xrpld-3.2.0-b7')).toEqual('3.2.0-b7')
    expect(handleNodeVersion('rippled-1.9.4-b1')).toEqual('1.9.4-b1')
  })

  it('strips the build hash after +', () => {
    expect(
      handleNodeVersion(
        'xrpld-3.3.0-b0+9af4fb521e169c056f9eff16779195b7146e8f92.DEBUG',
      ),
    ).toEqual('3.3.0-b0')
    expect(
      handleNodeVersion(
        'rippled-1.9.4+ba3c0e51455a88d76d90b996f20c0f102ac3f5a0.DEBUG',
      ),
    ).toEqual('1.9.4')
  })

  it('leaves an already-clean version untouched', () => {
    expect(handleNodeVersion('3.2.0')).toEqual('3.2.0')
  })
})

describe('UpgradeStatus test functions', () => {
  it('aggregate data works with validators without keys', () => {
    const validatorAggregate = aggregateValidators(undefinedValidatorsData)
    expect(validatorAggregate).toEqual({
      '1.9.4': { validatorCount: 1, validatorPercent: 100 },
    })
    const nodeAggregate = aggregateNodes(nodesData)
    expect(nodeAggregate).toEqual({
      '1.11.0-rc3': { nodeCount: 1, nodePercent: 100 },
    })
    expect(aggregateData(validatorAggregate, nodeAggregate)).toEqual([
      {
        label: '1.9.4',
        validatorCount: 1,
        validatorPercent: 100,
        nodeCount: 0,
        nodePercent: 0,
      },
      {
        label: '1.11.0-rc3',
        validatorCount: 0,
        validatorPercent: 0,
        nodeCount: 1,
        nodePercent: 100,
      },
    ])
  })
})

describe('UpgradeStatus renders', () => {
  let server
  let client
  const WS_URL = 'ws://localhost:1234'
  const renderUpgradeStatus = () =>
    render(
      <SocketContext.Provider value={client}>
        <NetworkContext.Provider value="main">
          <QuickHarness
            i18n={i18n}
            initialEntries={['/network/upgrade-status']}
          >
            <Route
              path={UPGRADE_STATUS_ROUTE.path}
              element={<UpgradeStatus />}
            />
          </QuickHarness>
        </NetworkContext.Provider>
      </SocketContext.Provider>,
    )

  beforeEach(async () => {
    window.ResizeObserver = jest.fn().mockImplementation(() => ({
      observe: jest.fn(),
      unobserve: jest.fn(),
      disconnect: jest.fn(),
    }))
    server = new WS(WS_URL, { jsonProtocol: true })
    client = new MockWsClient(WS_URL)
    await server.connected
    moxios.install()
  })

  afterEach(async () => {
    moxios.uninstall()
    server.close()
    client.close()
    WS.clean()
  })

  it('renders without crashing', async () => {
    renderUpgradeStatus()
  })

  it('renders when nodes request errors', async () => {
    moxios.stubRequest(`${process.env.VITE_DATA_URL}/validators/main`, {
      status: 200,
      response: { validators: undefinedValidatorsData },
    })
    moxios.stubRequest(`${process.env.VITE_DATA_URL}/topology/nodes/main`, {
      status: 502,
    })

    const { container } = renderUpgradeStatus()
    await waitFor(() => {
      expect(container.querySelectorAll('.barchart').length).toEqual(1)
    })
  })

  it('polls on the normal interval after a successful fetch', async () => {
    moxios.stubRequest(`${process.env.VITE_DATA_URL}/validators/main`, {
      status: 200,
      response: { validators: undefinedValidatorsData },
    })
    moxios.stubRequest(`${process.env.VITE_DATA_URL}/topology/nodes/main`, {
      status: 200,
      response: { nodes: nodesData },
    })

    renderUpgradeStatus()
    await new Promise((resolve) => {
      setTimeout(resolve, 1500)
    })

    const requestedUrls = Array.from(
      { length: moxios.requests.count() },
      (_, i) => moxios.requests.at(i).url,
    )
    expect(
      requestedUrls.filter((url) => url.endsWith('/validators/main')).length,
    ).toEqual(1)
  })
})
