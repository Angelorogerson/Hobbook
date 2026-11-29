import api from './axiosInstance'

export type ErrorSource = 'client' | 'server'
export type ErrorStatus = 'open' | 'resolved'

export interface ErrorReportInput {
  message: string
  stack?: string
  /** App path only: no query string, no hash. */
  path?: string
  release?: string
}

export interface ErrorReportItem {
  _id: string
  source: ErrorSource
  message: string
  stack: string
  path: string
  userAgent: string
  release: string
  count: number
  firstSeen: string
  lastSeen: string
  resolved: boolean
}

/** Send a crash report. Public; the server answers 204. */
export async function sendErrorReport(input: ErrorReportInput): Promise<void> {
  await api.post('/errors', input)
}

export async function listErrorReports(status?: ErrorStatus): Promise<ErrorReportItem[]> {
  const { data } = await api.get('/errors', { params: status ? { status } : {} })
  return data.errors
}

export async function updateErrorReport(id: string, resolved: boolean): Promise<ErrorReportItem> {
  const { data } = await api.patch(`/errors/${id}`, { resolved })
  return data.error
}

export async function deleteErrorReport(id: string): Promise<void> {
  await api.delete(`/errors/${id}`)
}
