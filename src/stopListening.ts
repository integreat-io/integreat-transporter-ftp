import debugFn from 'debug'
import type { Server } from 'ssh2'
import type { Response } from 'integreat'
import type { Connection } from './types.js'

const debug = debugFn('integreat:transporter:ftp')

const closeServer = (server: Server) =>
  new Promise<void>((resolve) => server.close(() => resolve()))

export default async function stopListening(
  connection: Connection | null,
): Promise<Response> {
  if (!connection?.server) {
    return { status: 'noaction', error: 'FTP transporter is not listening' }
  }

  debug('Stop listening to ftp ...')
  connection.clients?.forEach((client) => client.end())
  await closeServer(connection.server)
  delete connection.server
  delete connection.clients
  debug('Stopped listening to ftp')

  return { status: 'ok' }
}
