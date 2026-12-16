import FtpClient, { type GlobalCallbacks } from 'ssh2-sftp-client'
import debug from 'debug'
import { ServiceOptions, Connection } from './types.js'

const logInfo = debug('integreat:transporter:ftp')

const clientEventCallbacks: GlobalCallbacks = {
  error: (error: Error) => logInfo(`FTP client error: ${error.message}`),
  end: () => logInfo('FTP client connection ended'),
  close: () => logInfo('FTP client connection closed'),
}

const removeKeyAndSecret = ({
  key,
  secret,
  ...auth
}: Record<string, unknown>) => auth

const extractAuth = (auth: Record<string, unknown> | null) =>
  auth
    ? {
        ...removeKeyAndSecret(auth),
        username: auth.key as string | undefined,
        password: auth.secret as string | undefined,
      }
    : {}

const prepareOptions = ({ host, baseUri, port }: ServiceOptions) => ({
  host: host || baseUri,
  port: typeof port === 'string' ? Number.parseInt(port, 10) : port,
})

const createConnectFn =
  (
    Client: typeof FtpClient,
    clientOptions: ReturnType<typeof prepareOptions>,
  ) =>
  async (auth: Record<string, unknown> | null) => {
    const client = new Client(undefined, clientEventCallbacks)
    try {
      await client.connect({ ...extractAuth(auth), ...clientOptions })
      return client
    } catch (error) {
      throw new Error(`Connection failed. ${error}`, { cause: error })
    }
  }

export default (Client = FtpClient) =>
  async function connect(
    options: ServiceOptions,
    _auth: Record<string, unknown> | null,
    connection: Connection | null = null,
  ): Promise<Connection> {
    if (connection?.status === 'ok') {
      return connection
    }

    const clientOptions = prepareOptions(options)
    if (!clientOptions.host || Number.isNaN(clientOptions.port)) {
      return {
        status: 'ok',
        connect: undefined,
        incoming: options.incoming,
      }
    }

    return {
      status: 'ok',
      connect: createConnectFn(Client, clientOptions),
      incoming: options.incoming,
    }
  }
