import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { AxiosError, CanceledError, type AxiosResponse } from 'axios'

const send = vi.fn()
vi.mock('@/api/errorApi', () => ({ sendErrorReport: (...a: unknown[]) => send(...a) }))

import { reportError, resetErrorReports, isChunkLoadError } from './reportError'

const axiosError = (status?: number) =>
  new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, undefined, status ? ({ status, data: {} } as AxiosResponse) : undefined)

describe('reportError', () => {
  const reload = vi.fn()
  const originalLocation = window.location

  beforeEach(() => {
    resetErrorReports()
    send.mockReset().mockResolvedValue(undefined)
    reload.mockReset()
    sessionStorage.clear()
    window.history.replaceState(null, '', '/entdecken?stadt=Berlin#karte')
    Object.defineProperty(window, 'location', { configurable: true, value: { ...originalLocation, pathname: '/entdecken', reload } })
  })
  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation })
  })

  it('sends message, stack and the path without query or hash', () => {
    reportError(new Error('Kaputt'), { source: 'boundary' })
    expect(send).toHaveBeenCalledTimes(1)
    const body = send.mock.calls[0][0]
    expect(body.message).toBe('Kaputt')
    expect(body.path).toBe('/entdecken')
    expect(typeof body.stack).toBe('string')
  })

  it('reports the same message only once per page load', () => {
    reportError(new Error('Doppelt'))
    reportError(new Error('Doppelt'), { source: 'window' })
    reportError('Doppelt')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('sends at most 10 reports per page load', () => {
    for (let i = 0; i < 25; i += 1) reportError(new Error(`Fehler ${i}`))
    expect(send).toHaveBeenCalledTimes(10)
  })

  it('never throws, even when sending fails', async () => {
    send.mockRejectedValue(new Error('offline'))
    expect(() => reportError(new Error('A'))).not.toThrow()
    send.mockImplementation(() => {
      throw new Error('sync boom')
    })
    expect(() => reportError(new Error('B'))).not.toThrow()
    expect(() => reportError(undefined)).not.toThrow()
    await Promise.resolve()
  })

  it('ignores noise: ResizeObserver, aborted requests and axios 4xx', () => {
    reportError(new Error('ResizeObserver loop completed with undelivered notifications.'))
    reportError(new CanceledError())
    reportError(new DOMException('The user aborted a request.', 'AbortError'))
    reportError(axiosError(404))
    reportError(axiosError(401))
    reportError(axiosError()) // offline: no response
    expect(send).not.toHaveBeenCalled()
    reportError(axiosError(500))
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('reloads once on a chunk-load error after a deploy, never in a loop', () => {
    const err = new TypeError('Failed to fetch dynamically imported module: https://x/assets/Page-abc.js')
    expect(isChunkLoadError(err)).toBe(true)
    reportError(err)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(send).not.toHaveBeenCalled()

    // The page came back and the chunk still fails: no second reload, report it instead.
    resetErrorReports()
    reportError(err)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledTimes(1)
  })
})
