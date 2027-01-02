const MAXIMO = 380_000

/** Si casi todo es de un solo color, aunque se vea la hora o la batería: una captura bloqueada o dañada. */
export function esLisa(puntos: Uint8ClampedArray): boolean {
  const tonos = new Array<number>(256).fill(0)
  for (let i = 0; i < puntos.length; i += 4) tonos[Math.round((puntos[i] * 3 + puntos[i + 1] * 6 + puntos[i + 2]) / 10)]++
  const comun = tonos.indexOf(Math.max(...tonos))
  const iguales = tonos.slice(Math.max(0, comun - 16), comun + 17).reduce((t, n) => t + n, 0)
  return iguales / (puntos.length / 4) > 0.998
}

/** Reduce la captura en el celular y devuelve también la huella del archivo original. */
export async function prepararImagen(archivo: File): Promise<{ imagen: string; huella: string }> {
  const bytes = await archivo.arrayBuffer()
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  const huella = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')

  const url = URL.createObjectURL(archivo)
  try {
    const img = new Image()
    img.src = url
    await img.decode().catch(() => {
      throw new Error('No se pudo abrir esa imagen. Usa una captura de pantalla en JPG o PNG.')
    })
    let lisa = false
    for (const lado of [1400, 1100, 800, 600]) {
      // Algunos celulares devuelven el lienzo en negro al usar la tarjeta gráfica: el segundo intento va sin ella.
      for (const willReadFrequently of [false, true]) {
        const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight))
        const lienzo = document.createElement('canvas')
        lienzo.width = Math.max(1, Math.round(img.naturalWidth * escala))
        lienzo.height = Math.max(1, Math.round(img.naturalHeight * escala))
        const ctx = lienzo.getContext('2d', { willReadFrequently })!
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, lienzo.width, lienzo.height)
        ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height)
        const imagen = lienzo.toDataURL('image/jpeg', 0.75)
        // Se mira después de convertirla, para revisar lo mismo que se va a guardar.
        lisa = esLisa(ctx.getImageData(0, 0, lienzo.width, lienzo.height).data)
        if (lisa) continue
        if (imagen.length <= MAXIMO) return { imagen, huella }
        break
      }
      if (lisa) throw new Error('Esa imagen sale toda de un solo color y no se puede leer el pago. Abre el pago en la app donde lo hiciste, toca «Compartir», guarda la imagen y elígela aquí.')
    }
    throw new Error('La imagen es demasiado pesada. Usa una captura de pantalla.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Recorta el centro de la foto a un cuadrado pequeño. */
export async function prepararFoto(archivo: File): Promise<string> {
  const url = URL.createObjectURL(archivo)
  try {
    const img = new Image()
    img.src = url
    await img.decode().catch(() => {
      throw new Error('No se pudo abrir esa foto. Usa una en JPG o PNG.')
    })
    const lado = Math.min(img.naturalWidth, img.naturalHeight)
    const lienzo = document.createElement('canvas')
    lienzo.width = lienzo.height = 220
    const ctx = lienzo.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 220, 220)
    // Un poco más arriba del centro, donde suele estar la cara.
    ctx.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) * .4, lado, lado, 0, 0, 220, 220)
    return lienzo.toDataURL('image/jpeg', 0.8)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Busca el QR en la captura y se queda solo con él, sobre fondo blanco. */
export async function prepararQr(archivo: File): Promise<string> {
  const url = URL.createObjectURL(archivo)
  try {
    const { default: leer } = await import('jsqr')
    const img = new Image()
    img.src = url
    await img.decode().catch(() => {
      throw new Error('No se pudo abrir esa imagen. Usa una captura de pantalla en JPG o PNG.')
    })
    for (const lado of [1600, 1000, 600]) {
      const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight))
      const hoja = document.createElement('canvas')
      hoja.width = Math.max(1, Math.round(img.naturalWidth * escala))
      hoja.height = Math.max(1, Math.round(img.naturalHeight * escala))
      const ctx = hoja.getContext('2d', { willReadFrequently: true })!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, hoja.width, hoja.height)
      ctx.drawImage(img, 0, 0, hoja.width, hoja.height)
      const qr = leer(ctx.getImageData(0, 0, hoja.width, hoja.height).data, hoja.width, hoja.height)
      if (!qr) continue
      const { topLeftCorner: a, topRightCorner: b, bottomLeftCorner: c, bottomRightCorner: d } = qr.location
      const xs = [a.x, b.x, c.x, d.x]
      const ys = [a.y, b.y, c.y, d.y]
      const x = Math.min(...xs)
      const y = Math.min(...ys)
      const recorte = document.createElement('canvas')
      recorte.width = recorte.height = 560
      const r = recorte.getContext('2d')!
      r.fillStyle = '#fff'
      r.fillRect(0, 0, 560, 560)
      r.drawImage(hoja, x, y, Math.max(...xs) - x, Math.max(...ys) - y, 50, 50, 460, 460)
      // Se guarda solo si el recorte se sigue leyendo igual.
      if (leer(r.getImageData(0, 0, 560, 560).data, 560, 560)?.data !== qr.data) continue
      return recorte.toDataURL('image/jpeg', 0.9)
    }
    throw new Error('No se encontró un QR legible en esa imagen. Usa una captura completa y nítida.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function nuevaClave(): string {
  const letras = 'abcdefghjkmnpqrstuvwxyz23456789'
  let clave = ''
  while (clave.length < 24) {
    for (const b of crypto.getRandomValues(new Uint8Array(32))) {
      if (b < 248 && clave.length < 24) clave += letras[b % 31]
    }
  }
  return clave
}
