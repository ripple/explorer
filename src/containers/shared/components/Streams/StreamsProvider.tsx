import {
  FC,
  PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import axios from 'axios'
import type { LedgerStream, ValidationStream } from 'xrpl'
import { AnyJson } from 'xrpl-client'
import { useQuery } from 'react-query'
import SocketContext from '../../SocketContext'
import { getLedger } from '../../../../rippled/lib/rippled'
import { convertRippleDate } from '../../../../rippled/lib/convertRippleDate'
import { summarizeLedger } from '../../../../rippled/lib/summarizeLedger'
import Log from '../../log'
import { getNegativeUNL, getQuorum } from '../../../../rippled'
import { XRP_BASE } from '../../transactionUtils'
import { StreamsContext } from './StreamsContext'
import { Ledger, LedgerHash, RunningMetrics } from './types'
import { StreamValidator } from '../../vhsTypes'

const THROTTLE = 200
const MAX_LEDGERS_SHOWN = 50
// Validations are signed as a ledger closes, so a few can legitimately arrive
// before the connected node reports that ledger as closed.
const MAX_LEDGER_LOOKAHEAD = 50

/**
 * Whether a ledger index is plausible for the network we are connected to.
 *
 * The `validations` stream carries untrusted validations, which are not
 * necessarily for ledgers of this network: a node cannot tell a validation
 * relayed from another network apart from one signed by a validator it simply
 * does not know, because validations carry no network identifier. (The
 * `network_id` on a stream message is the serving node's own id, so it is the
 * same for every message on a connection and cannot be used to tell them
 * apart.) Anchoring on the index the connected node itself reports keeps the
 * feed to ledgers this network has actually produced.
 *
 * @param index The ledger index a stream message refers to.
 * @param current The latest ledger index reported by the connected node, or 0
 * when we have not heard from it yet.
 */
const isLedgerIndexInWindow = (index: number, current: number) => {
  if (!Number.isFinite(index)) {
    return false
  }
  if (!current) {
    return true
  }
  return (
    index >= current - MAX_LEDGERS_SHOWN &&
    index <= current + MAX_LEDGER_LOOKAHEAD
  )
}

const fetchMetrics = () =>
  axios
    .get('/api/v1/metrics')
    .then((result) => result.data)
    .catch((e) => Log.error(e))

const fetchNegativeUNL = async (rippledSocket) =>
  getNegativeUNL(rippledSocket)
    .then((data) => {
      if (data === undefined) throw new Error('undefined nUNL')

      return data
    })
    .catch((e) => {
      Log.error(e)
      return []
    })

const fetchQuorum = async (rippledSocket): Promise<string> =>
  getQuorum(rippledSocket)
    .then((data) => {
      if (data === undefined) throw new Error('undefined quorum')
      return data
    })
    .catch((e) => Log.error(e))

const pruneOutOfWindowLedgers = (
  ledgers: Record<string, Ledger>,
  current: number,
) =>
  Object.entries(ledgers).reduce((accumulator, [index, ledger]) => {
    if (isLedgerIndexInWindow(Number(index), current)) {
      accumulator[index] = ledger
    }
    return accumulator
  }, {})

const truncateLedgers = (ledgers: Record<string, Ledger>, count) =>
  Object.entries(ledgers)
    .sort((a, b) => parseInt(b[0], 10) - parseInt(a[0], 10))
    .slice(0, count)
    .reduce((accumulator, [index, ledger]) => {
      accumulator[index] = ledger
      return accumulator
    }, {})

export const computeRunningMetrics = (
  ledgers: Record<number, Ledger>,
): RunningMetrics => {
  const ledgerChain = Object.values(ledgers)
    .sort((a, b) => a.index - b.index)
    .slice(-MAX_LEDGERS_SHOWN)

  let time = 0
  let fees = 0
  let timeCount = 0
  let txCount = 0
  let txWithFeesCount = 0
  let ledgerCount = 0

  ledgerChain.forEach((d, i) => {
    const next = ledgerChain[i + 1]
    if (next && next.seen && d.seen) {
      time += next.seen - d.seen
      timeCount += 1
    }

    if (d.totalFees) {
      fees += d.totalFees
      txWithFeesCount += d.txCount ?? 0
    }
    if (d.txCount) {
      txCount += d.txCount
    }
    ledgerCount += 1
  })

  return {
    txn_ledger: ledgerCount ? (txCount / ledgerCount).toFixed(2) : undefined,
    txn_sec: time ? ((txCount / time) * 1000).toFixed(2) : undefined,
    avg_fee: txWithFeesCount
      ? (fees / txWithFeesCount).toPrecision(4)
      : undefined,
    ledger_interval: timeCount
      ? (time / timeCount / 1000).toFixed(3)
      : undefined,
  }
}

export const StreamsProvider: FC<PropsWithChildren> = ({ children }) => {
  // In custom mode we populate metrics from ledgers loaded into memory
  const useServerMetrics = process.env.VITE_ENVIRONMENT !== 'custom'
  const [ledgers, setLedgers] = useState<Record<number, Ledger>>({})
  const ledgersRef = useRef<Record<number, Ledger>>(ledgers)
  // The latest ledger index the connected node has reported, from the `ledger`
  // stream and from our own `ledger` requests. Only those node-authoritative
  // sources move it: a validation must never be able to establish the anchor
  // it is checked against.
  const currentLedgerRef = useRef<number>(0)
  const [validators, setValidators] = useState<Record<number, StreamValidator>>(
    {},
  )
  const validationQueue = useRef<ValidationStream[]>([])
  const socket = useContext(SocketContext)

  // metrics
  const runningMetrics = useMemo(
    () => (useServerMetrics ? {} : computeRunningMetrics(ledgers)),
    [useServerMetrics, ledgers],
  )
  const [loadFee, setLoadFee] = useState<string>()
  const { data: quorum, refetch: refetchQuorum } = useQuery(
    'quorum',
    () => fetchQuorum(socket),
    { enabled: socket.getState().online },
  )
  const { data: nUnl, refetch: refetchNUnl } = useQuery<string[]>(
    'nUnl',
    () => fetchNegativeUNL(socket),
    { enabled: socket.getState().online },
  )
  const { data: serverRunningMetrics, refetch: refetchServerRunningMetrics } =
    useQuery<string[]>('runningMetrics', () => fetchMetrics(), {
      enabled: useServerMetrics,
    })

  function addLedger(index: number | string) {
    Log.trace(`Processing ledger index: ${index}`, 'StreamsProvider.addLedger')

    setLedgers((previousLedgers) => {
      if (index in previousLedgers) {
        return previousLedgers
      }
      return {
        [index]: {
          index: Number(index),
          seen: Date.now(),
          hashes: [],
          transactions: undefined,
          txCount: undefined,
        },
        ...truncateLedgers(previousLedgers, MAX_LEDGERS_SHOWN - 1),
      }
    })
  }

  function onLedger(data: LedgerStream) {
    Log.trace(
      `Processing ledger data: ${JSON.stringify(data)}`,
      'StreamsProvider.onLedger',
    )
    if (!Number.isFinite(Number(data.ledger_index))) {
      Log.error(
        `Unable to typecast ledger-index to number type: ${data.ledger_index}`,
        'StreamsProvider.onLedger',
      )
      return
    }
    const isNewAnchor = Number(data.ledger_index) > currentLedgerRef.current
    currentLedgerRef.current = Math.max(
      currentLedgerRef.current,
      Number(data.ledger_index),
    )
    setLedgers((previousLedgers) => {
      const retained = isNewAnchor
        ? pruneOutOfWindowLedgers(previousLedgers, currentLedgerRef.current)
        : previousLedgers
      if (!retained[data.ledger_index]) {
        // The ledger closed, but we did not have an existing entry likely because the page just loaded and its
        // validations came in before we connected to the websocket.
        return {
          [data.ledger_index]: {
            index: Number(data.ledger_index),
            seen: Date.now(),
            hashes: [],
            transactions: undefined,
            txCount: undefined,
          },
          ...truncateLedgers(retained, MAX_LEDGERS_SHOWN - 1),
        }
      }
      return retained
    })

    if (useServerMetrics) {
      refetchServerRunningMetrics()
    }

    setLoadFee((data.fee_base / XRP_BASE).toString())

    // After each flag ledger we should check the UNL and quorum which are correlated and can only update every flag ledger.
    if (data.ledger_index % 256 === 0 || !quorum) {
      refetchNUnl()
      refetchQuorum()
    }

    // use ledger_hash to fetch the complete ledger info from the rippled server.
    // other fields (like close_time) can be obtained from the response of the `ledger` RPC.
    getLedger(socket, { ledger_hash: data.ledger_hash })
      .then(populateFromLedgerResponse)
      .catch((error) => {
        Log.error(error)
      })
  }

  const populateFromLedgerResponse = (ledger: any) => {
    Log.trace(
      `Processing ledger: ${JSON.stringify(ledger)}`,
      'StreamsProvider.populateFromLedgerResponse',
    )
    const ledgerSummary = summarizeLedger(ledger)
    let idx: number
    // legacy rippled clients (prior to v1.12.0) populate `seqNum` field instead of `ledger_index`
    if (!Number.isNaN(Number(ledgerSummary.ledger_index))) {
      idx = Number(ledgerSummary.ledger_index)
    } else {
      idx = Number(ledger.seqNum)
    }
    if (Number.isNaN(idx)) {
      Log.error(
        `Unable to typecast ledger-index to number type: ${ledgerSummary.ledger_index}`,
        'StreamsProvider.populateFromLedgerResponse',
      )
      return
    }
    // This is the node answering about its own ledger, so it is authoritative
    // for the window that validations are checked against.
    const isNewAnchor = idx > currentLedgerRef.current
    currentLedgerRef.current = Math.max(currentLedgerRef.current, idx)
    setLedgers((previousLedgers) => {
      // Learning (or advancing) the anchor can reveal entries that were added
      // before we knew what this network's indexes look like.
      const retained = isNewAnchor
        ? pruneOutOfWindowLedgers(previousLedgers, currentLedgerRef.current)
        : previousLedgers
      const newLedger = Object.assign(retained[idx] ?? { hashes: [] }, {
        index: idx,
        txCount: ledgerSummary.transactions.length,
        closeTime: convertRippleDate(ledgerSummary.ledger_time),
        transactions: ledgerSummary.transactions,
        // Note: Ledger.totalFees is of `number` (primitive javascript) type, whereas ledgerSummary.total_fees is of `Number` type.
        // Both of these types are compatible with each other: https://stackoverflow.com/questions/67155108/what-is-the-difference-between-number-and-number-in-typescript
        totalFees: ledgerSummary.total_fees, // fix type
      })
      const matchingHashIndex = newLedger?.hashes.findIndex(
        (hash) => hash.hash === ledgerSummary.ledger_hash,
      )
      const matchingHash = newLedger?.hashes[matchingHashIndex]
      if (matchingHash) {
        matchingHash.validated = true
      }
      if (newLedger && matchingHash) {
        newLedger.hashes[matchingHashIndex] = {
          ...matchingHash,
        }
      }

      return { ...retained, [idx]: newLedger }
    })
  }

  const onValidation = (data: ValidationStream) => {
    Log.trace(
      `Processing validation data: ${JSON.stringify(data)}`,
      'StreamsProvider.onValidation',
    )
    const index = Number(data.ledger_index)
    if (!isLedgerIndexInWindow(index, currentLedgerRef.current)) {
      Log.trace(
        `Ignoring validation for out-of-range ledger index: ${data.ledger_index}`,
        'StreamsProvider.onValidation',
      )
      return
    }

    if (
      !ledgersRef.current[index] &&
      (!currentLedgerRef.current || index > currentLedgerRef.current)
    ) {
      addLedger(index)
    }
    validationQueue.current.push(data)
  }

  // Process validations in chunks to make re-renders more manageable.
  function processValidationQueue() {
    Log.trace(
      `Processing validation queue: ${JSON.stringify(validationQueue.current)}`,
      'StreamsProvider.processValidationQueue',
    )
    setTimeout(processValidationQueue, THROTTLE)

    if (validationQueue.current.length < 1) {
      return
    }
    // copy the queue and clear it, so we aren't adding more while processing
    const queue = [...validationQueue.current].filter((validation) =>
      isLedgerIndexInWindow(
        Number(validation.ledger_index),
        currentLedgerRef.current,
      ),
    )
    validationQueue.current = []
    setLedgers((previousLedgers) => {
      queue.forEach((validation) => {
        const ledger = previousLedgers[Number(validation.ledger_index)]
        if (!ledger) {
          // The ledger was truncated out of state, or pruned as out of range,
          // between this validation being queued and the queue being processed.
          return
        }
        const matchingHashIndex = ledger.hashes.findIndex(
          (hash) => hash.hash === validation.ledger_hash,
        )
        let matchingHash = ledger.hashes[matchingHashIndex] as LedgerHash
        if (!matchingHash) {
          matchingHash = {
            hash: validation.ledger_hash,
            unselected: false,
            validated: false,
            validations: [],
            time: convertRippleDate(validation.signing_time),
            cookie: validation.cookie,
          }
          ledger.hashes.push(matchingHash)
        }
        matchingHash.validations = [...matchingHash.validations, validation]
        ledger.hashes = [...ledger.hashes]
        const hashIndex =
          matchingHashIndex === -1
            ? ledger.hashes.length - 1
            : matchingHashIndex
        ledger.hashes[hashIndex] = {
          ...matchingHash,
        }
      })
      return { ...previousLedgers }
    })
    setValidators((previousValidators) => {
      const newValidators: any = { ...previousValidators }
      queue.forEach((validation) => {
        newValidators[validation.validation_public_key] = {
          ...previousValidators[validation.validation_public_key],
          cookie: validation.cookie,
          ledger_index: Number(validation.ledger_index),
          ledger_hash: validation.ledger_hash,
          pubkey: validation.validation_public_key,
          partial: !validation.full,
          time: convertRippleDate(validation.signing_time),
          last: Date.now(),
        }
      })
      return newValidators
    })
  }

  useEffect(() => {
    const interval = setTimeout(processValidationQueue, THROTTLE)

    if (socket) {
      socket.send({
        command: 'subscribe',
        streams: ['ledger', 'validations'],
      })
      socket.on('ledger', onLedger as (json: AnyJson) => void)
      socket.on('validation', onValidation as (json: AnyJson) => void)

      // Load in the most recent validated ledger to prevent the page from being empty until the next validations come in.
      getLedger(socket, { ledger_index: 'validated' })
        .then(populateFromLedgerResponse)
        .catch((error) => {
          Log.error(error)
        })
    }

    return () => {
      clearTimeout(interval)
      if (socket) {
        socket.send({
          command: 'unsubscribe',
          streams: ['ledger', 'validations'],
        })
        socket.off('ledger', onLedger)
        socket.off('validation', onValidation)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- this should only run when the socket is connected or disconnected
  }, [])

  useEffect(() => {
    ledgersRef.current = ledgers
  }, [ledgers])

  const value = useMemo(
    () => ({
      ledgers,
      validators,
      metrics: {
        ...(useServerMetrics ? serverRunningMetrics : runningMetrics),
        load_fee: loadFee,
        quorum,
        nUnl,
      },
    }),
    [
      useServerMetrics,
      ledgers,
      runningMetrics,
      serverRunningMetrics,
      validators,
      loadFee,
      quorum,
      nUnl,
    ],
  )

  return (
    <StreamsContext.Provider value={value}>{children}</StreamsContext.Provider>
  )
}
