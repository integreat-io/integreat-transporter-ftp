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

const prepareOptions = (
  { host, baseUri, port }: ServiceOptions,
  auth: Record<string, unknown> | null,
) => ({
  ...extractAuth(auth),
  host: host || baseUri,
  port: typeof port === 'string' ? Number.parseInt(port, 10) : port,
})

export default (Client = FtpClient) =>
  async function connect(
    options: ServiceOptions,
    auth: Record<string, unknown> | null,
    connection: Connection | null = null,
  ): Promise<Connection> {
    if (connection?.status === 'ok') {
      return connection
    }

    const clientOptions = prepareOptions(options, auth)
    if (!clientOptions.host || Number.isNaN(clientOptions.port)) {
      return {
        status: 'ok',
        connect: undefined,
        incoming: options.incoming,
      }
    }

    const connectFn = async () => {
      const client = new Client(undefined, clientEventCallbacks)
      try {
        await client.connect(clientOptions)
        return client
      } catch (error) {
        throw new Error(`Connection failed. ${error}`, { cause: error })
      }
    }

    return { status: 'ok', connect: connectFn, incoming: options.incoming }
  }
