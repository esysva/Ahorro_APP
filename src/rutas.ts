/** Carpeta donde está publicada la app: `/` en un dominio propio, `/Ahorro_APP/` en GitHub Pages. */
export const BASE = import.meta.env.BASE_URL

/** Link que se envía por WhatsApp, sin barra final. */
export const ENLACE = (location.origin + BASE).replace(/\/$/, '')
