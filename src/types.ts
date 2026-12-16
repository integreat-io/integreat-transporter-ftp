import FtpClient from 'ssh2-sftp-client'
import type { Server, Connection as SshConnection } from 'ssh2'
import type { Connection as BaseConnection, Dispatch, Ident } from 'integreat'

export interface IncomingAccess {
  GET?: boolean
  SET?: boolean
  DELETE?: boolean
}

export interface SessionOptions {
  dispatch: Dispatch
  host?: string
  port?: number
  ident?: Ident
  access?: IncomingAccess
}

/**
 * Returns the options for the SFTP session of a user, or `undefined` to
 * reject the login.
 */
export type Login = (
  username: string,
  password: string,
) => Promise<SessionOptions | undefined>

export interface ErrorContext {
  ip: string
  username?: string
}

/**
 * Receives errors from SFTP connections and sessions. The original error is
 * set as `cause` on `error`.
 */
export type ErrorHandler = (error: Error, context: ErrorContext) => void

export interface IncomingOptions extends Record<string, unknown> {
  host?: string
  port?: number
  path?: string
  privateKey?: string
  access?: IncomingAccess
}

export interface ServiceOptions extends Record<string, unknown> {
  uri?: string
  host?: string
  baseUri?: string // Alias of host
  port?: number | string
  path?: string
  incoming?: IncomingOptions
}

export interface Connection extends BaseConnection {
  connect?: (auth: Record<string, unknown> | null) => Promise<FtpClient>
  incoming?: IncomingOptions
  server?: Server
  clients?: Set<SshConnection>
}

export interface FileItem {
  id: string | null
  filename: string
  content: string
  createdAt: Date
  updatedAt: Date
}
