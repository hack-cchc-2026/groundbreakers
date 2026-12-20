// Sesión de OneDrive con MSAL. Solo lectura (Files.Read) y caché en memoria: el token nunca se guarda en el navegador.
// La renovación es silenciosa mientras la pestaña siga abierta; si Microsoft pide interacción, se solicita reconectar.
import {simulated} from './oneDriveGraph.js'

const env = import.meta.env || {}
const clientId = env.VITE_ONEDRIVE_CLIENT_ID
export const SCOPES = ['Files.Read']
export const configured = Boolean(clientId) || simulated
let authReady
let account = null
const listeners = new Set()
const changed = () => listeners.forEach(listener => listener())
export const onAuthChange = listener => (listeners.add(listener), () => listeners.delete(listener))

export function prepareAuth() {
  authReady ??= import('@azure/msal-browser').then(async ({PublicClientApplication}) => {
    const app = new PublicClientApplication({
      auth: {
        clientId,
        authority: 'https://login.microsoftonline.com/common',
        redirectUri: new URL(env.BASE_URL + 'onedrive-redirect.html', window.location.origin).href,
      },
      cache: {cacheLocation: 'memoryStorage'},
    })
    await app.initialize()
    return app
  }).catch(error => {
    authReady = undefined
    throw error
  })
  return authReady
}

export class ReconnectError extends Error {
  constructor(message = 'Reconecta OneDrive para seguir sincronizando.') {
    super(message)
    this.reconnect = true
  }
}

// Inicio de sesión explícito (ventana de Microsoft). Lo usan el selector de archivos y el botón Reconectar.
export async function connect() {
  if (simulated) {
    account = {simulated: true}
    changed()
    return 'simulado'
  }
  const app = await prepareAuth()
  const response = await app.acquireTokenPopup({scopes: SCOPES, prompt: 'select_account'})
  account = response.account
  changed()
  return response.accessToken
}

export const connected = () => Boolean(account)

export async function accessToken() {
  if (simulated && account) return 'simulado'
  if (!account) throw new ReconnectError()
  const app = await prepareAuth()
  try {
    return (await app.acquireTokenSilent({scopes: SCOPES, account})).accessToken
  } catch (error) {
    if (/interaction_required|login_required|consent_required|no_tokens_found|InteractionRequired/i.test(error.errorCode + ' ' + error.name)) {
      account = null
      changed()
      throw new ReconnectError()
    }
    throw error
  }
}

export function forgetSession() {
  account = null
  changed()
}
