import { computeRunningMetrics } from '../StreamsProvider'
import { Ledger } from '../types'

const makeLedger = (overrides: Partial<Ledger> & { index: number }): Ledger =>
  ({
    hashes: [],
    transactions: [],
    closeTime: 0,
    totalFees: 0,
    seen: 0,
    ...overrides,
  }) as Ledger

describe('computeRunningMetrics', () => {
  it('returns undefined metrics when no ledgers are loaded', () => {
    expect(computeRunningMetrics({})).toEqual({
      txn_ledger: undefined,
      txn_sec: undefined,
      avg_fee: undefined,
      ledger_interval: undefined,
    })
  })

  it('computes interval, throughput, and average fee across ledgers', () => {
    const ledgers: Record<number, Ledger> = {
      100: makeLedger({
        index: 100,
        seen: 1000,
        txCount: 10,
        totalFees: 0.01,
      }),
      101: makeLedger({
        index: 101,
        seen: 1400,
        txCount: 20,
        totalFees: 0.02,
      }),
      102: makeLedger({
        index: 102,
        seen: 1800,
        txCount: 30,
        totalFees: 0.03,
      }),
    }

    expect(computeRunningMetrics(ledgers)).toEqual({
      txn_ledger: '20.00',
      txn_sec: '75.00',
      avg_fee: '0.001000',
      ledger_interval: '0.400',
    })
  })

  it('handles zero-transaction ledgers without NaN', () => {
    const ledgers: Record<number, Ledger> = {
      100: makeLedger({ index: 100, seen: 1000, txCount: 0, totalFees: 0 }),
      101: makeLedger({ index: 101, seen: 1350, txCount: 0, totalFees: 0 }),
    }

    expect(computeRunningMetrics(ledgers)).toEqual({
      txn_ledger: '0.00',
      txn_sec: '0.00',
      avg_fee: undefined,
      ledger_interval: '0.350',
    })
  })
})
