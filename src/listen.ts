import type { Connection as SshConnection } from 'ssh2'
import debugFn from 'debug'
import type {
  Dispatch,
  Response,
  AuthenticateExternal,
  Authentication,
} from 'integreat'
import { createSftpServer } from './sftpServer.js'
import type { Connection, Login, SessionOptions } from './types.js'

const debug = debugFn('integreat:transporter:ftp')

const loginWithAuthenticate =
  (options: SessionOptions, authenticate: AuthenticateExternal): Login =>
  async (username, password) => {
    if (typeof authenticate !== 'function') {
      return options
    }
    const authentication: Authentication = {
      status: 'granted',
      key: username,
      secret: password,
    }
    const response = await authenticate(authentication)
    return { ...options, ident: response.access?.ident }
  }

const trackClient =
  (clients: Set<SshConnection>) => (client: SshConnection) => {
    clients.add(client)
    client.on('close', () => clients.delete(client))
  }

export default async function listen(
  dispatch: Dispatch,
  connection: Connection | null,
  authenticate: AuthenticateExternal,
): Promise<Response> {
  if (!connection) {
    return {
      status: 'badrequest',
      error: 'FTP transporter cannot listen without a connection',
    }
  }

  debug('Start listening to ftp ...')
  const { host, port, privateKey, access } = connection.incoming || {}

  if (
    typeof host !== 'string' ||
    typeof port !== 'number' ||
    typeof privateKey !== 'string'
  ) {
    return {
      status: 'badrequest',
      error:
        'FTP transporter cannot listen without a host, a port, and a private key',
    }
  }

  const login = loginWithAuthenticate(
    { dispatch, host, port, access },
    authenticate,
  )
  const clients = new Set<SshConnection>()
  const server = createSftpServer(privateKey, login).on(
    'connection',
    trackClient(clients),
  )

  return new Promise((resolve, _reject) => {
    server.listen(port, host, function () {
      debug('SFTP Listening on port ' + port)
      connection.server = server
      connection.clients = clients
      resolve({ status: 'ok' })
    })
  })
}
