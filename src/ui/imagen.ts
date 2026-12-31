const MAXIMO = 380_000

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
    for (const lado of [1400, 1100, 800, 600]) {
      const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight))
      const lienzo = document.createElement('canvas')
      lienzo.width = Math.max(1, Math.round(img.naturalWidth * escala))
      lienzo.height = Math.max(1, Math.round(img.naturalHeight * escala))
      const ctx = lienzo.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, lienzo.width, lienzo.height)
      ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height)
      const imagen = lienzo.toDataURL('image/jpeg', 0.75)
      if (imagen.length <= MAXIMO) return { imagen, huella }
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
