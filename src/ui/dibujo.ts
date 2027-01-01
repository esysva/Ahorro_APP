import { soles } from '../dominio/dinero'
import { fechaCorta } from '../dominio/fechas'
import { nombreCodigo } from '../dominio/fondos'
import type { Cumplio, Dia, FilaReporte, Reporte } from '../dominio/reporte'
import type { Reglas } from '../dominio/tipos'
import { BASE } from '../rutas'

const ANCHO = 1080
const LADO = 52
const DERECHA = ANCHO - LADO
const TITULO = "'Exo 2 Variable', sans-serif"
const TEXTO = "'Figtree Variable', sans-serif"
const C = { fondo: '#07090d', papel: '#121925', linea: '#2a3240', texto: '#f2f6fb', suave: '#a3afc2', azul: '#00b0f0', verde: '#4fdc9a', oro: '#ffc94d', rojo: '#ff6b72' }
const COLOR: Record<Cumplio, string> = { bien: C.verde, mora: C.oro, plazo: C.azul, debe: C.rojo }
export const NOMBRES = { aportes: 'Aportes', moras: 'Moras', intereses: 'Intereses', canastas: 'Canastas', cumples: 'Cumpleaños' }
export const mesTexto = (mes: string) => {
  const t = new Date(`${mes}-01T00:00:00Z`).toLocaleDateString('es-PE', { month: 'long', timeZone: 'UTC' })
  return t[0].toUpperCase() + t.slice(1)
}
const dias = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`

/** Cómo le fue, en palabras. */
export const comoLeFue = (f: FilaReporte) => ({
  bien: 'Cumplió',
  mora: `Pagó ${dias(f.diasConMora)} con mora`,
  plazo: f.p.plazo ? `Con plazo hasta el ${fechaCorta(f.p.plazo)}` : 'Con plazo',
  debe: f.deuda > 0 ? `Debe ${soles(f.deuda)}` : 'Le faltan días',
})[f.estado]

function lienzo(alto: number) {
  const hoja = document.createElement('canvas')
  hoja.width = ANCHO
  hoja.height = alto
  const x = hoja.getContext('2d')!
  x.fillStyle = C.fondo
  x.fillRect(0, 0, ANCHO, alto)
  const luz = x.createRadialGradient(ANCHO, 0, 0, ANCHO, 0, 900)
  luz.addColorStop(0, 'rgb(0 134 214 / .38)')
  luz.addColorStop(1, 'transparent')
  x.fillStyle = luz
  x.fillRect(0, 0, ANCHO, Math.min(alto, 900))
  x.textBaseline = 'middle'
  /** `cabe`: achica la letra hasta que entre en ese ancho. */
  const escribir = (t: string, px: number, py: number, o: { tam?: number; peso?: number; color?: string; fin?: boolean; centro?: boolean; titulo?: boolean; cabe?: number } = {}) => {
    let tam = o.tam ?? 30
    const letra = () => { x.font = `${o.titulo ? 'italic ' : ''}${o.peso ?? (o.titulo ? 800 : 500)} ${tam}px ${o.titulo ? TITULO : TEXTO}` }
    letra()
    while (o.cabe && tam > 16 && x.measureText(t).width > o.cabe) { tam--; letra() }
    x.fillStyle = o.color ?? C.texto
    x.textAlign = o.fin ? 'right' : o.centro ? 'center' : 'left'
    x.fillText(t, px, py)
  }
  const caja = (px: number, py: number, w: number, h: number, color: string, radio = 18) => {
    x.fillStyle = color
    x.beginPath()
    x.roundRect(px, py, w, h, radio)
    x.fill()
  }
  return { hoja, x, escribir, caja }
}
type Lienzo = ReturnType<typeof lienzo>

function encabezado({ x, escribir }: Lienzo, logo: HTMLImageElement, r: Reglas, d: Reporte, que: string) {
  // El logo viene sobre negro: así se funde con el fondo.
  x.globalCompositeOperation = 'lighten'
  x.drawImage(logo, LADO, 40, 130, 130)
  x.globalCompositeOperation = 'source-over'
  escribir(`${mesTexto(d.mes)} ${d.mes.slice(0, 4)}`, LADO + 158, 82, { tam: 62, titulo: true })
  escribir(`${que}, ${d.terminado ? 'cierre al' : 'hasta el'} ${fechaCorta(d.corte)}`, LADO + 158, 138, { tam: 30, color: C.suave })
  escribir(`${r.nombre} ESYSVA`, DERECHA, 82, { tam: 28, color: C.azul, peso: 700, fin: true })
}

/** Los totales y cómo le fue a cada persona. */
function resumen(logo: HTMLImageElement, r: Reglas, d: Reporte): HTMLCanvasElement {
  const FILA = 64
  const avisos = [
    d.cumples.length > 0 && `Recibe su cumpleaños en ${mesTexto(d.mes).toLowerCase()}: ${d.cumples.map((c) => c.nombre).join(', ')}`,
    d.proximos.length > 0 && `En ${mesTexto(d.siguiente).toLowerCase()} le toca a ${d.proximos.map((c) => `${c.nombre}, ${fechaCorta(c.fecha)}`).join('; ')}`,
  ].filter((t): t is string => !!t)
  const yTabla = 210
  const altoTabla = 86 + d.totales.length * 54 + 16
  const yCuentas = yTabla + altoTabla + 28
  const yLista = yCuentas + 128 + 28
  const altoLista = d.filas.length * FILA + 24
  const alto = yLista + altoLista + 28 + avisos.length * 46 + 40
  const l = lienzo(alto)
  const { x, escribir, caja } = l
  encabezado(l, logo, r, d, 'Cómo vamos')

  caja(LADO, yTabla, DERECHA - LADO, altoTabla, C.papel)
  escribir('En el mes', 720, yTabla + 46, { tam: 28, color: C.suave, fin: true })
  escribir('En total', DERECHA - 30, yTabla + 46, { tam: 28, color: C.suave, fin: true })
  d.totales.forEach((t, i) => {
    const y = yTabla + 108 + i * 54
    escribir(NOMBRES[t.que], LADO + 30, y, { tam: 32, peso: 600 })
    escribir(soles(t.mes), 720, y, { tam: 32, fin: true })
    escribir(soles(t.total), DERECHA - 30, y, { tam: 36, titulo: true, color: i === 0 ? C.azul : C.texto, fin: true })
  })

  const conPlazo = d.filas.some((f) => f.estado === 'plazo')
  const grupos: [Cumplio, string][] = [['bien', 'Cumplieron'], ['mora', 'Pagaron con mora'], ['debe', 'Deben'], ...(conPlazo ? [['plazo', 'Con plazo'] as [Cumplio, string]] : [])]
  const w = (DERECHA - LADO - 20 * (grupos.length - 1)) / grupos.length
  grupos.forEach(([e, nombre], i) => {
    const px = LADO + i * (w + 20)
    caja(px, yCuentas, w, 128, C.papel)
    caja(px, yCuentas, 8, 128, COLOR[e], 4)
    escribir(String(d.filas.filter((f) => f.estado === e).length), px + 32, yCuentas + 48, { tam: 56, titulo: true, color: COLOR[e] })
    escribir(nombre, px + 32, yCuentas + 98, { tam: 26, color: C.suave, cabe: w - 44 })
  })

  caja(LADO, yLista, DERECHA - LADO, altoLista, C.papel)
  d.filas.forEach((f, i) => {
    const y = yLista + 12 + FILA * (i + .5)
    if (i > 0) { x.fillStyle = C.linea; x.fillRect(LADO + 30, y - FILA / 2, DERECHA - LADO - 60, 1) }
    x.fillStyle = COLOR[f.estado]
    x.beginPath()
    x.arc(LADO + 42, y, 10, 0, Math.PI * 2)
    x.fill()
    escribir(f.p.nombre, LADO + 72, y - 1, { tam: 31, peso: 600, cabe: 340 })
    escribir(nombreCodigo(f.p), LADO + 428, y, { tam: 24, color: C.suave, cabe: 90 })
    escribir(f.puso === 0 && (f.estado === 'bien' || f.estado === 'mora') ? 'Ya adelantado' : `Puso ${soles(f.puso)}`, 720, y, { tam: 27, color: C.suave, fin: true, cabe: 190 })
    escribir(comoLeFue(f), DERECHA - 30, y, { tam: 28, peso: 700, color: COLOR[f.estado], fin: true, cabe: 262 })
  })
  avisos.forEach((t, i) => escribir(t, LADO, yLista + altoLista + 50 + i * 46, { tam: 28, color: C.suave, cabe: DERECHA - LADO }))
  return l.hoja
}

/** El cuadro del mes, como el del Excel: una casilla por persona y por día. */
function diaPorDia(logo: HTMLImageElement, r: Reglas, d: Reporte): HTMLCanvasElement {
  const FILA = 56
  const X0 = LADO + 258
  const n = d.filas[0]?.dias.length ?? 31
  const paso = (DERECHA - X0) / n
  const yDias = 226
  const yFilas = yDias + 28
  const alto = yFilas + d.filas.length * FILA + 110
  const l = lienzo(alto)
  const { escribir, caja } = l
  encabezado(l, logo, r, d, 'Día por día')
  const casilla = (e: Dia, px: number, y: number, w: number) => {
    const fondo = { '': '#0f141d', pagado: C.verde, mora: C.oro, debe: '#5a1a20', falta: '#1f2a3a' }[e]
    caja(px + 1.5, y - 20, w - 3, 40, fondo, 5)
    const letra = { '': '', pagado: '', mora: 'M', debe: '×', falta: '' }[e]
    if (letra) escribir(letra, px + w / 2, y + 1, { tam: 20, peso: 800, color: e === 'mora' ? '#2b1d00' : C.rojo, centro: true })
  }
  for (let i = 0; i < n; i++) escribir(String(i + 1), X0 + paso * (i + .5), yDias, { tam: 17, color: C.suave, centro: true })
  d.filas.forEach((f, i) => {
    const y = yFilas + FILA * (i + .5)
    escribir(f.p.nombre, LADO, y, { tam: 27, peso: 600, cabe: 244 })
    f.dias.forEach((e, k) => casilla(e, X0 + paso * k, y, paso))
  })
  const leyenda: [Dia, string, number][] = [['pagado', 'A tiempo', 0], ['mora', 'Pagó con mora', 190], ['debe', 'No pagó', 440], ['falta', 'Por pagar, sin mora', 630]]
  for (const [e, t, dx] of leyenda) {
    if (e === 'falta' && !d.filas.some((f) => f.dias.includes('falta'))) continue
    casilla(e, LADO + dx, alto - 54, 32)
    escribir(t, LADO + dx + 44, alto - 54, { tam: 26, color: C.suave })
  }
  return l.hoja
}

/** Las dos imágenes, listas para enviar. */
export async function dibujarReporte(r: Reglas, d: Reporte): Promise<File[]> {
  const logo = new Image()
  logo.src = `${BASE}logo.webp`
  await Promise.all([
    logo.decode(), document.fonts.load(`italic 800 40px ${TITULO}`),
    ...[500, 600, 700, 800].map((p) => document.fonts.load(`${p} 30px ${TEXTO}`, 'Señalado S/ 0123')),
  ])
  const nombre = `${mesTexto(d.mes)}-${d.mes.slice(0, 4)}`.toLowerCase()
  return Promise.all(([['resumen', resumen(logo, r, d)], ['dia-por-dia', diaPorDia(logo, r, d)]] as const).map(async ([que, hoja]) => {
    const blob = await new Promise<Blob>((si, no) => hoja.toBlob((b) => (b ? si(b) : no(new Error('No se pudo armar la imagen.'))), 'image/png'))
    return new File([blob], `${nombre}-${que}.png`, { type: 'image/png' })
  }))
}
