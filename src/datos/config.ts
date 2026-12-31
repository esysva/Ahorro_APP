/**
 * Configuración web de Firebase (Consola > Configuración del proyecto > Tus apps).
 * No es secreta: la protección está en firestore.rules.
 * Con `npm run dev` la app usa datos inventados; la versión publicada usa los reales.
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyBOxfx-6qoySp31QUd3uO6JnQNnqtvo1pY',
  authDomain: 'ahorro-esysva.firebaseapp.com',
  projectId: 'ahorro-esysva',
  appId: '1:451503246308:web:520c44acc9f89367ba95f1',
}

export const EMULADOR = import.meta.env.MODE === 'emulador'
export const ES_DEMO = !EMULADOR && import.meta.env.DEV
