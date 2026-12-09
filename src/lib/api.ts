import { auth } from './firebase'

export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

interface Options extends Omit<RequestInit, 'body'> {
  json?: unknown
  /** Send the logged-in user's token. Default true. */
  authed?: boolean
}

/** Calls the Python API. Adds the Firebase login token and turns error replies into ApiError. */
export async function apiFetch<T = unknown>(path: string, { json, authed = true, headers, ...init }: Options = {}): Promise<T> {
  const h = new Headers(headers)
  if (json !== undefined) h.set('Content-Type', 'application/json')
  if (authed) {
    const token = await auth?.currentUser?.getIdToken()
    if (token) h.set('Authorization', `Bearer ${token}`)
  }

  let res: Response
  try {
    res = await fetch(path, { ...init, headers: h, body: json === undefined ? undefined : JSON.stringify(json) })
  } catch {
    throw new ApiError(0, 'auth/network-request-failed', 'No connection.')
  }

  if (!res.ok) {
    let code = 'http_' + res.status
    let message = `Request failed (${res.status})`
    try {
      const body = await res.json()
      if (body?.detail?.code) {
        code = body.detail.code
        message = body.detail.message ?? message
      } else if (res.status === 422) {
        code = 'invalid_input'
        message = 'Some of the details are not valid. Check them and try again.'
      }
    } catch {
      /* body was not JSON */
    }
    throw new ApiError(res.status, code, message)
  }
  return (await res.json()) as T
}
