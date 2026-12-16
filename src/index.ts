import prepareOptions from './prepareOptions.js'
import connect from './connect.js'
import send from './send.js'
import listen from './listen.js'
import stopListening from './stopListening.js'
import disconnect from './disconnect.js'
import type { Transporter } from 'integreat'

export { createSftpServer } from './sftpServer.js'
export type {
  ErrorContext,
  ErrorHandler,
  FileItem,
  IncomingAccess,
  IncomingOptions,
  Login,
  SessionOptions,
} from './types.js'

/**
 * FTP Transporter for Integreat
 */
const ftpTransporter: Transporter = {
  authentication: 'asObject',

  authenticateBeforeListen: false,

  prepareOptions,

  connect: connect(),

  send,

  listen,

  stopListening,

  disconnect,
}

export default ftpTransporter
