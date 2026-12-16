import util from 'util'
import ssh2, {
  type FileEntry,
  type AcceptSftpConnection,
  type AuthContext,
  type RejectConnection,
  type Server,
  type ServerConnectionListener,
} from 'ssh2'
import debugFn from 'debug'
import type { Dispatch, Ident } from 'integreat'
import type {
  ErrorContext,
  ErrorHandler,
  IncomingAccess,
  Login,
  SessionOptions,
} from './types.js'
import { isObject, isNotEmpty, isValidDate } from './utils/is.js'

const debug = debugFn('integreat:transporter:ftp')

const { STATUS_CODE } = ssh2.utils.sftp

function splitPathAndFilename(path: string) {
  const index = path.lastIndexOf('/')
  return {
    path: index === 0 ? '/' : path.slice(0, index),
    id: path.slice(index + 1),
  }
}

const getRealPath = (path: string) =>
  path === '.' || path === '/.'
    ? '/'
    : path.startsWith('./')
      ? path.slice(1)
      : path.startsWith('/')
        ? path
        : `/${path}`

const getSecondsFromMs = (ms: number) => Math.round(ms / 1000)

// As we only support root paths, the only directory we'll recognize has the
// path '/'
const isDirectory = (path: string) => path === '/'

// The host and port to set on the payload of the actions of a session
type HostAndPort = Pick<SessionOptions, 'host' | 'port'>

const hostAndPortFrom = ({ host, port }: SessionOptions): HostAndPort => ({
  ...(host === undefined ? {} : { host }),
  ...(port === undefined ? {} : { port }),
})

const createGetDirectory = (
  path: string,
  hostAndPort: HostAndPort,
  ident?: Ident,
) => ({
  type: 'GET',
  payload: { path, ...hostAndPort },
  meta: { ident },
})

const createGetFile = (
  path: string,
  hostAndPort: HostAndPort,
  ident?: Ident,
) => ({
  type: 'GET',
  payload: { ...splitPathAndFilename(path), ...hostAndPort },
  meta: { ident },
})

const createDeleteFile = (
  path: string,
  hostAndPort: HostAndPort,
  ident?: Ident,
) => ({
  type: 'DELETE',
  payload: { ...splitPathAndFilename(path), ...hostAndPort },
  meta: { ident },
})

const prepareFtpOptions = (privateKey: string) => ({
  hostKeys: [privateKey],
  // ssh2 offers group exchange by default, but has no server implementation of it
  algorithms: {
    kex: {
      append: [],
      prepend: [],
      remove: ['diffie-hellman-group-exchange-sha256' as const],
    },
  },
})

// `toUTCString()` has the fixed format 'Sun, 19 Mar 2023 13:04:53 GMT'
function formatDateTime(time: Date) {
  const [, , month, , clock] = time.toUTCString().split(' ')
  const day = String(time.getUTCDate()).padStart(2, ' ')
  return `${month} ${day} ${clock.slice(0, 5)}`
}

const generateLongname = (filename: string, size: number, time: Date) =>
  ['-r--r--r--  1 anon  anon ', size, formatDateTime(time), filename].join(' ')

const numberIf = (pred: boolean | undefined, num: number) => (pred ? num : 0)

function generateMode(access: IncomingAccess, isDir = false) {
  const permission =
    numberIf(access.GET, 4) +
    numberIf(access.SET, 2) +
    numberIf(access.DELETE, 1)
  const dirPermissions = isDir ? 0o40000 : 0o100000
  return dirPermissions + 0o100 * permission + 0o10 * permission + permission
}

function contentToFileInfo(item: unknown): FileEntry | undefined {
  if (isObject(item)) {
    const filename = item.id
    const size = typeof item.content === 'string' ? item.content.length : 0
    const time = item.updatedAt

    if (typeof filename === 'string' && isValidDate(time)) {
      return {
        filename,
        longname: generateLongname(filename, size, time),
        attrs: {
          mode: generateMode({ GET: true }), // Default mode for files
          uid: 1000,
          gid: 1000,
          size,
          atime: getSecondsFromMs(time.getTime()),
          mtime: getSecondsFromMs(time.getTime()),
        },
      }
    }
  }
  return undefined
}

async function handleStat(
  reqID: number,
  path: string,
  sftp: ssh2.SFTPWrapper,
  dispatch: Dispatch,
  hostAndPort: HostAndPort,
  ident: Ident | undefined,
  access: IncomingAccess,
) {
  if (isDirectory(path)) {
    const timestampSeconds = getSecondsFromMs(Date.now())
    sftp.attrs(reqID, {
      mode: generateMode(access, true),
      uid: 1000,
      gid: 1000,
      size: 0,
      atime: timestampSeconds,
      mtime: timestampSeconds,
    })
  } else {
    const response = await dispatch(createGetFile(path, hostAndPort, ident))
    if (response.status === 'ok' && isObject(response.data)) {
      const size =
        typeof response.data.content === 'string'
          ? response.data.content.length
          : 0
      const timestamp = getSecondsFromMs(
        isValidDate(response.data.updatedAt)
          ? response.data.updatedAt.getTime()
          : Date.now(),
      )

      sftp.attrs(reqID, {
        mode: generateMode({ GET: true }), // Default mode for files
        uid: 1000,
        gid: 1000,
        size,
        atime: timestamp,
        mtime: timestamp,
      })
    } else if (response.status === 'notfound') {
      sftp.status(reqID, STATUS_CODE.NO_SUCH_FILE)
    } else {
      sftp.status(reqID, STATUS_CODE.FAILURE)
    }
  }
}

type ReportError = (message: string, err: unknown) => void

const logError: ErrorHandler = (error) =>
  console.error(`*** ${error.message}: ${error.cause}`)

const reportError =
  (onError: ErrorHandler, context: ErrorContext): ReportError =>
  (message, err) =>
    onError(new Error(message, { cause: err }), context)

const replyFailureOnError =
  <Args extends unknown[]>(
    sftp: ssh2.SFTPWrapper,
    report: ReportError,
    handler: (reqID: number, ...args: Args) => Promise<void>,
  ) =>
  (reqID: number, ...args: Args) =>
    handler(reqID, ...args).catch((err: unknown) => {
      report(`SFTP request ${reqID} failed`, err)
      sftp.status(reqID, STATUS_CODE.FAILURE)
    })

const startSftpSession = (options: SessionOptions, report: ReportError) =>
  function startSftpSession(
    acceptSftp: AcceptSftpConnection,
    _rejectSftp: RejectConnection,
  ) {
    debug('Client SFTP session')
    const { dispatch, ident, access = { GET: true } } = options
    const hostAndPort = hostAndPortFrom(options)
    const sftp = acceptSftp()

    const status = new Map<string, boolean>()

    sftp
      .on('ready', () => {
        debug('SFTP READY')
      })
      .on('OPEN', (reqID, path, _flags, _attrs) => {
        debug(`SFTP OPEN ${path} (${reqID})`)
        const handle = Buffer.from(getRealPath(path))
        sftp.handle(reqID, handle)
      })
      .on(
        'READ',
        replyFailureOnError(
          sftp,
          report,
          async (reqID, handle, offset, length) => {
            const path = handle.toString()
            debug(`SFTP READ ${path} from ${offset} to ${length} (${reqID})`)

            if (offset === 0) {
              const response = await dispatch(
                createGetFile(path, hostAndPort, ident),
              )
              if (
                response.status === 'ok' &&
                isObject(response.data) &&
                typeof response.data.content === 'string'
              ) {
                const file = Buffer.from(response.data.content)
                sftp.data(reqID, file)
              } else if (response.status === 'notfound') {
                sftp.status(reqID, STATUS_CODE.NO_SUCH_FILE)
              } else {
                sftp.status(reqID, STATUS_CODE.FAILURE)
              }
            } else {
              sftp.status(reqID, STATUS_CODE.EOF)
            }
          },
        ),
      )
      .on('WRITE', (reqID, handle) => {
        const path = handle.toString()
        debug(`SFTP WRITE ${path} (${reqID})`)
        sftp.status(reqID, STATUS_CODE.OP_UNSUPPORTED)
      })
      .on(
        'FSTAT',
        replyFailureOnError(sftp, report, async (reqID, handle) => {
          const path = handle.toString()
          debug(`SFTP FSTAT ${path} (${reqID})`)
          await handleStat(
            reqID,
            getRealPath(path),
            sftp,
            dispatch,
            hostAndPort,
            ident,
            access,
          )
        }),
      )
      .on('FSETSTAT', (reqID, handle, attrs) => {
        const path = handle.toString()
        debug(`SFTP FSETSTAT ${path} (${reqID}) ${util.inspect(attrs)}`)
        sftp.status(reqID, STATUS_CODE.OK)
      })
      .on('CLOSE', (reqID) => {
        debug(`SFTP CLOSE (${reqID})`)
        sftp.status(reqID, STATUS_CODE.OK)
      })
      .on('OPENDIR', (reqID, path) => {
        debug(`SFTP OPENDIR ${path} (${reqID})`)
        const handle = Buffer.from(getRealPath(path))
        sftp.handle(reqID, handle)
      })
      .on(
        'READDIR',
        replyFailureOnError(sftp, report, async (reqID, handle) => {
          const path = handle.toString()
          debug(`SFTP READDIR ${path} (${reqID})`)
          const key = `READDIR|${path}`
          const doneReading = status.get(key)
          status.set(key, !doneReading)

          if (!doneReading) {
            // Dispatch to get directory content
            const response = await dispatch(
              createGetDirectory(path, hostAndPort, ident),
            )
            if (response.status === 'ok' && Array.isArray(response.data)) {
              sftp.name(
                reqID,
                response.data.map(contentToFileInfo).filter(isNotEmpty),
              )
            } else if (response.status === 'notfound') {
              sftp.status(reqID, STATUS_CODE.NO_SUCH_FILE)
            } else {
              sftp.status(reqID, STATUS_CODE.FAILURE)
            }
          } else {
            // We're done reading and return EOF
            sftp.status(reqID, STATUS_CODE.EOF)
          }
        }),
      )
      .on(
        'LSTAT',
        replyFailureOnError(sftp, report, async (reqID, path) => {
          debug(`SFTP LSTAT ${path} (${reqID})`)
          // LSTAT expects stat on the link (not the file it's linking to), but as
          // we don't deal with links, it's the same as STAT for us
          await handleStat(
            reqID,
            getRealPath(path),
            sftp,
            dispatch,
            hostAndPort,
            ident,
            access,
          )
        }),
      )
      .on(
        'STAT',
        replyFailureOnError(sftp, report, async (reqID, path) => {
          debug(`SFTP STAT ${path} (${reqID})`)
          // STAT expects stat on the file a link is linking to, but as we don't
          // deal with links, it's the same as LSTAT for us
          await handleStat(
            reqID,
            getRealPath(path),
            sftp,
            dispatch,
            hostAndPort,
            ident,
            access,
          )
        }),
      )
      .on(
        'REMOVE',
        replyFailureOnError(sftp, report, async (reqID, path) => {
          debug(`SFTP REMOVE ${path} (${reqID})`)

          const response = await dispatch(
            createDeleteFile(getRealPath(path), hostAndPort, ident),
          )
          if (response.status === 'ok') {
            sftp.status(reqID, STATUS_CODE.OK)
          } else if (response.status === 'notfound') {
            sftp.status(reqID, STATUS_CODE.NO_SUCH_FILE)
          } else {
            sftp.status(reqID, STATUS_CODE.FAILURE)
          }
        }),
      )
      .on('RMDIR', (reqID, path) => {
        debug(`SFTP RMDIR ${path} (${reqID})`)
        sftp.status(reqID, STATUS_CODE.OP_UNSUPPORTED)
      })
      .on('REALPATH', (reqID, path) => {
        debug(`SFTP REALPATH ${path} (${reqID})`)
        sftp.name(reqID, [{ filename: getRealPath(path) } as FileEntry]) // Only filename is required, but TS don't know that
      })
      .on('READLINK', (reqID, path) => {
        debug(`SFTP READLINK ${path} (${reqID})`)
        sftp.status(reqID, STATUS_CODE.OP_UNSUPPORTED)
      })
      .on('SETSTAT', (reqID, path, attrs) => {
        debug(`SFTP SETSTAT ${path} (${reqID}) ${util.inspect(attrs)}`)
        sftp.status(reqID, STATUS_CODE.OK)
      })
      .on('MKDIR', (reqID, path) => {
        debug(`SFTP MKDIR ${path} (${reqID})`)
        sftp.status(reqID, STATUS_CODE.OP_UNSUPPORTED)
      })
      .on('RENAME', (reqID, oldPath, newPath) => {
        debug(`SFTP RENAME ${oldPath} to ${newPath} (${reqID})`)
        sftp.status(reqID, STATUS_CODE.OP_UNSUPPORTED)
      })
      .on('SYMLINK', (reqID, targetPath, linkPath) => {
        debug(`SFTP SYMLINK from ${linkPath} to ${targetPath} (${reqID})`)
        sftp.status(reqID, STATUS_CODE.OP_UNSUPPORTED)
      })
      .on('end', () => {
        debug('SFTP END')
        sftp.end()
      })
      .on('error', (err: unknown) => {
        report('SFTP session error occurred', err)
      })
  }

async function loginClient(
  ctx: AuthContext,
  login: Login,
  report: ReportError,
): Promise<SessionOptions | undefined> {
  if (ctx.method !== 'password') {
    ctx.reject(['password'])
    return undefined
  }

  try {
    const options = await login(ctx.username, ctx.password)
    if (options) {
      ctx.accept()
      return options
    }
    debug(`Login rejected for user ${ctx.username}`)
  } catch (err) {
    report(`SFTP login failed for user ${ctx.username}`, err)
  }
  ctx.reject()
  return undefined
}

const setupSftpConnection = (
  login: Login,
  onError: ErrorHandler,
): ServerConnectionListener =>
  function createSftpConnection(client, info) {
    debug(`SFTP connection requested by ${info.ip}`)
    let username: string | undefined = undefined
    let options: SessionOptions | undefined = undefined

    client
      .on('authentication', async function authenticateClient(ctx) {
        debug(
          `User ${ctx.username} attempting to authenticate with method= ${ctx.method}`,
        )
        username = ctx.username
        options = await loginClient(
          ctx,
          login,
          reportError(onError, { ip: info.ip, username }),
        )
      })
      .on('ready', function startListening() {
        debug('SFTP Client authenticated')
        client.on('session', (acceptSession, rejectSession) => {
          if (!options) {
            rejectSession()
            return
          }
          const session = acceptSession()
          if (!session) {
            client.end()
            return
          }

          debug('SFTP session started!')
          session.on(
            'sftp',
            startSftpSession(
              options,
              reportError(onError, { ip: info.ip, username }),
            ),
          )
        })
      })
      .on('close', () => {
        debug('SFTP connection closed')
      })
      .on('rekey', () => {
        debug('SFTP rekey')
      })
      .on('end', async () => {
        // Do some cleanup here
        debug('SFTP client disconnected')
      })
      .on('error', (err) => {
        reportError(onError, { ip: info.ip, username })(
          'SFTP connection error occurred',
          err,
        )
      })
  }

/**
 * Create an SFTP server that serves files through the dispatch function the
 * `login` function returns for each connection. The server is not started.
 * Errors are passed to `onError`, or logged to the console when it is not
 * given.
 */
export function createSftpServer(
  privateKey: string,
  login: Login,
  onError: ErrorHandler = logError,
): Server {
  return new ssh2.Server(
    prepareFtpOptions(privateKey),
    setupSftpConnection(login, onError),
  )
}
