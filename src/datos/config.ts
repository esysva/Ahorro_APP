/**
 * Configuración web de Firebase (Consola > Configuración del proyecto > Tus apps).
 * No es secreta: la protección está en firestore.rules.
 * Mientras apiKey empiece con TU_, la app funciona en modo demostración.
 */
export const firebaseConfig = {
  apiKey: 'TU_API_KEY',
  authDomain: 'TU_PROYECTO.firebaseapp.com',
  projectId: 'TU_PROYECTO',
  appId: 'TU_APP_ID',
}

export const EMULADOR = import.meta.env.MODE === 'emulador'
export const ES_DEMO = !EMULADOR && firebaseConfig.apiKey.startsWith('TU_')
