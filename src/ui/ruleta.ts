import { soles } from '../dominio/dinero'
import { fechaCorta } from '../dominio/fechas'
import type { Ronda } from '../dominio/fondos'
import type { Reglas } from '../dominio/tipos'
import { BASE } from '../rutas'
import { mesTexto } from './dibujo'

// La ruleta del sorteo: una rueda de auto dibujada en un lienzo, que se graba en video mientras gira.
// Todo sale del tiempo transcurrido, así que el mismo sorteo se puede volver a grabar igual.

export const ANCHO = 720
export const ALTO = 1280
const CX = ANCHO / 2
const CY = 610
const RADIO = 262
const LLANTA = 322
const INICIO = 3.4
const GIRO = 6.2
const MUESTRA = 3.2
const RONDA = GIRO + MUESTRA
const FINAL = 6
const TITULO = "'Exo 2 Variable', sans-serif"
const TEXTO = "'Figtree Variable', sans-serif"
const ORO = '#ffc94d'
const SUAVE = '#a9b8cf'
const GAJOS = ['#0077d4', '#0a2c52', '#00a3e6', '#123f73']

export interface Escena { reglas: Reglas; rondas: Ronda[]; /** Una prueba: no vale y lo dice en todo el video. */ ensayo: boolean }

const mes = (fecha: string) => mesTexto(fecha.slice(0, 7))
const acotar = (x: number) => Math.min(1, Math.max(0, x))
const entrada = (x: number) => 1 - (1 - acotar(x)) ** 3
/** Número fijo entre 0 y 1 para cada `n`: adorna sin cambiar de una grabación a otra. */
const fijo = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }

type Letra = { tam: number; peso?: number; color?: string; titulo?: boolean; cabe?: number; lado?: CanvasTextAlign }
function escribir(x: CanvasRenderingContext2D, t: string, px: number, py: number, o: Letra) {
  let tam = o.tam
  const letra = () => { x.font = `${o.titulo ? 'italic ' : ''}${o.peso ?? (o.titulo ? 800 : 500)} ${tam}px ${o.titulo ? TITULO : TEXTO}` }
  letra()
  while (o.cabe && tam > 14 && x.measureText(t).width > o.cabe) { tam--; letra() }
  x.fillStyle = o.color ?? '#f2f6fb'
  x.textAlign = o.lado ?? 'center'
  x.textBaseline = 'middle'
  x.fillText(t, px, py)
}

function hojaNueva(ancho: number, alto: number) {
  const h = document.createElement('canvas')
  h.width = ancho
  h.height = alto
  return [h, h.getContext('2d')!] as const
}

function fondo(logo: HTMLImageElement) {
  const [h, x] = hojaNueva(ANCHO, ALTO)
  x.fillStyle = '#050a14'
  x.fillRect(0, 0, ANCHO, ALTO)
  const luz = x.createRadialGradient(CX, CY, 60, CX, CY, 760)
  luz.addColorStop(0, 'rgb(0 120 214 / .55)')
  luz.addColorStop(1, 'rgb(0 40 90 / 0)')
  x.fillStyle = luz
  x.fillRect(0, 0, ANCHO, ALTO)
  // Franja de taxi, arriba y abajo
  for (const y of [0, ALTO - 20]) for (let i = 0; i < ANCHO / 10; i++) {
    x.fillStyle = (i + 1) % 2 ? ORO : '#0a0f18'
    x.fillRect(i * 10, y, 10, 10)
    x.fillStyle = i % 2 ? ORO : '#0a0f18'
    x.fillRect(i * 10, y + 10, 10, 10)
  }
  // El logo viene sobre negro: así se funde con el fondo
  x.globalCompositeOperation = 'lighten'
  x.drawImage(logo, 28, 40, 116, 116)
  x.globalCompositeOperation = 'source-over'
  return h
}

/** La rueda de una ronda. Con pocos nombres se repiten todos por igual, para que la suerte no cambie. */
function rueda({ opciones, cual }: Ronda, logo: HTMLImageElement) {
  const veces = Math.max(1, Math.ceil(6 / opciones.length))
  const nombres = Array.from({ length: veces }, () => opciones).flat()
  const n = nombres.length
  const a = Math.PI * 2 / n
  const lado = LLANTA * 2 + 8
  const [h, x] = hojaNueva(lado, lado)
  x.translate(lado / 2, lado / 2)
  const disco = (r: number, color: string | CanvasGradient) => { x.fillStyle = color; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fill() }
  disco(LLANTA, '#0b0e14')
  // Dibujo de la llanta
  x.strokeStyle = '#2a303b'
  x.lineWidth = 7
  for (let i = 0; i < 60; i++) {
    const t = i * Math.PI / 30
    x.beginPath()
    x.moveTo(Math.cos(t) * (LLANTA - 3), Math.sin(t) * (LLANTA - 3))
    x.lineTo(Math.cos(t + .05) * (LLANTA - 24), Math.sin(t + .05) * (LLANTA - 24))
    x.stroke()
  }
  const aro = x.createLinearGradient(-RADIO, -RADIO, RADIO, RADIO)
  aro.addColorStop(0, '#f4f8fd'); aro.addColorStop(.45, '#7f8ea3'); aro.addColorStop(.55, '#dfe8f2'); aro.addColorStop(1, '#5d6b7f')
  disco(RADIO + 18, aro)
  nombres.forEach((nombre, i) => {
    x.beginPath()
    x.moveTo(0, 0)
    x.arc(0, 0, RADIO, i * a, (i + 1) * a)
    x.closePath()
    // El último no repite el color del primero
    x.fillStyle = GAJOS[i === n - 1 && i % 4 === 0 ? 1 : i % 4]
    x.fill()
    x.strokeStyle = 'rgb(255 255 255 / .5)'
    x.lineWidth = 2.5
    x.stroke()
    x.save()
    x.rotate((i + .5) * a)
    escribir(x, nombre, RADIO - 18, 0, { tam: Math.min(31, RADIO * a * .5), titulo: true, cabe: RADIO - 104, lado: 'right', color: '#fff' })
    x.restore()
  })
  // Tuercas del aro, una por gajo
  for (let i = 0; i < n; i++) {
    x.fillStyle = '#1b2433'
    x.beginPath()
    x.arc(Math.cos(i * a) * (RADIO + 9), Math.sin(i * a) * (RADIO + 9), 4.5, 0, Math.PI * 2)
    x.fill()
  }
  const [centro, c] = hojaNueva(160, 160)
  c.fillStyle = '#04070d'
  c.beginPath(); c.arc(80, 80, 74, 0, Math.PI * 2); c.fill()
  c.save(); c.clip(); c.drawImage(logo, 14, 14, 132, 132); c.restore()
  c.strokeStyle = aro
  c.strokeStyle = '#dfe8f2'
  c.lineWidth = 7
  c.beginPath(); c.arc(80, 80, 74, 0, Math.PI * 2); c.stroke()
  return { h, centro, a, n, cual: cual + opciones.length * Math.floor(veces / 2) }
}

/** Dónde para: el nombre que salió bajo la aguja, sin quedar siempre al centro del gajo. */
const llegada = (r: { a: number; cual: number }, i: number) =>
  Math.PI * 2 * 7 - Math.PI / 2 - (r.cual + .5 + (fijo(i + 1) - .5) * .6) * r.a
const frenado = (t: number) => { const u = acotar((t - .6) / (GIRO - 1)); return 1 - (1 - u) ** 3.6 }

export function armarRuleta(e: Escena, logo: HTMLImageElement) {
  const atras = fondo(logo)
  const ruedas = e.rondas.map((r) => rueda(r, logo))
  const dura = INICIO + e.rondas.length * RONDA + FINAL
  const anio = e.rondas[0].turno.fecha.slice(0, 4)
  /** Qué ronda va en ese segundo y cuánto lleva. */
  const momento = (t: number) => {
    const i = Math.min(e.rondas.length - 1, Math.floor((t - INICIO) / RONDA))
    return { i, en: t - INICIO - i * RONDA }
  }
  const angulo = (i: number, en: number) => llegada(ruedas[i], i) * frenado(en)

  function dibujar(x: CanvasRenderingContext2D, t: number) {
    x.drawImage(atras, 0, 0)
    escribir(x, 'Sorteo de cumpleaños', 164, 82, { tam: 44, titulo: true, lado: 'left', cabe: 520 })
    if (e.ensayo) {
      // En todo el video, sin tapar los nombres
      x.fillStyle = '#e0101a'
      x.beginPath(); x.roundRect(164, 108, 330, 46, 12); x.fill()
      escribir(x, 'ENSAYO, NO VALE', 329, 133, { tam: 32, titulo: true })
    } else escribir(x, `${e.reglas.nombre} ESYSVA`, 164, 128, { tam: 27, color: '#5cc8ff', peso: 700, lado: 'left', cabe: 520 })
    if (t < INICIO) portada(x, t)
    else if (t >= dura - FINAL) cierre(x, t - dura + FINAL)
    else ronda(x, t)
  }

  function portada(x: CanvasRenderingContext2D, t: number) {
    const r = ruedas[0]
    x.save()
    // Visible desde el primer cuadro: es la imagen que muestra WhatsApp antes de abrir el video
    x.translate(CX, CY)
    x.scale(.86 + .14 * entrada(t / .9), .86 + .14 * entrada(t / .9))
    x.drawImage(r.h, -r.h.width / 2, -r.h.height / 2)
    x.drawImage(r.centro, -80, -80)
    x.restore()
    escribir(x, '¿Quién pasa a un mes vacío?', CX, 226, { tam: 42, titulo: true, cabe: 640 })
    const meses = [...new Set(e.rondas.map((y) => mes(y.turno.fecha)))]
    escribir(x, meses.length === 1 ? 'Hay un mes por llenar' : `Hay ${meses.length} meses por llenar`, CX, 1014, { tam: 34, color: SUAVE })
    escribir(x, meses.join(', '), CX, 1074, { tam: 46, titulo: true, color: ORO, cabe: 640 })
    escribir(x, 'Todos los nombres tienen la misma suerte', CX, 1168, { tam: 28, color: SUAVE, cabe: 640 })
  }

  function aguja(x: CanvasRenderingContext2D, golpe: number) {
    x.save()
    x.translate(CX, CY - LLANTA - 8)
    x.rotate(-golpe * .3)
    x.shadowColor = 'rgb(0 0 0 / .6)'
    x.shadowBlur = 14
    x.fillStyle = '#f01018'
    x.beginPath()
    x.moveTo(-24, -14); x.lineTo(24, -14); x.lineTo(4, 78); x.lineTo(-4, 78)
    x.closePath()
    x.fill()
    x.shadowBlur = 0
    x.fillStyle = '#f4f8fd'
    x.beginPath(); x.arc(0, -8, 15, 0, Math.PI * 2); x.fill()
    x.restore()
  }

  function ronda(x: CanvasRenderingContext2D, t: number) {
    const { i, en } = momento(t)
    const r = ruedas[i]
    const { turno, de } = e.rondas[i]
    const giro = angulo(i, en)
    const salio = en - GIRO
    const a = entrada(en / .45)
    escribir(x, `Giro ${i + 1} de ${e.rondas.length}`, CX, 190, { tam: 27, color: SUAVE })
    escribir(x, `¿Quién pasa a ${mes(turno.fecha).toLowerCase()}?`, CX, 238, { tam: 46, titulo: true, cabe: 650 })
    x.save()
    x.globalAlpha = i === 0 ? 1 : .3 + .7 * a
    x.translate(CX, CY)
    x.save()
    x.rotate(giro)
    x.drawImage(r.h, -r.h.width / 2, -r.h.height / 2)
    if (salio > 0) {
      // El gajo que salió queda encendido y los demás se apagan
      x.beginPath()
      x.moveTo(0, 0)
      x.arc(0, 0, RADIO, (r.cual + 1) * r.a, r.cual * r.a + Math.PI * 2)
      x.closePath()
      x.fillStyle = `rgb(3 8 16 / ${.68 * entrada(salio / .4)})`
      x.fill()
      x.beginPath()
      x.moveTo(0, 0)
      x.arc(0, 0, RADIO, r.cual * r.a, (r.cual + 1) * r.a)
      x.closePath()
      x.strokeStyle = ORO
      x.lineWidth = 8
      x.stroke()
    }
    x.restore()
    x.drawImage(r.centro, -80, -80)
    x.restore()
    // La aguja rebota cada vez que pasa un nombre, y se calma al frenar
    const paso = ((-Math.PI / 2 - giro) / r.a) % 1
    const girando = en > .6 && salio < -.2
    aguja(x, girando ? 1 - Math.abs(paso) : 0)
    if (salio > 0) {
      confeti(x, salio, i)
      const s = entrada(salio / .35)
      x.save()
      x.translate(CX, 1032)
      x.scale(.8 + .2 * s, .8 + .2 * s)
      x.globalAlpha = s
      const placa = x.createLinearGradient(-320, 0, 320, 0)
      placa.addColorStop(0, '#ffe7a3'); placa.addColorStop(.5, ORO); placa.addColorStop(1, '#eb9f1c')
      x.fillStyle = placa
      x.beginPath(); x.roundRect(-320, -72, 640, 144, 28); x.fill()
      escribir(x, turno.nombre, 0, -20, { tam: 62, titulo: true, color: '#291900', cabe: 590 })
      escribir(x, `Pasa de ${mes(de).toLowerCase()} a ${mes(turno.fecha).toLowerCase()}. Recibe el ${fechaCorta(turno.fecha)}`, 0, 38, { tam: 27, peso: 700, color: '#4a3000', cabe: 590 })
      x.restore()
    }
    tira(x, salio > .5 ? i + 1 : i, i)
  }

  /** Los meses por llenar, que se van completando. */
  function tira(x: CanvasRenderingContext2D, hechos: number, actual: number) {
    const n = e.rondas.length
    const porFila = n > 4 ? Math.ceil(n / 2) : n
    const w = Math.min(210, (ANCHO - 60 - 12 * (porFila - 1)) / porFila)
    const alto = n > 4 ? 56 : 84
    e.rondas.forEach(({ turno }, i) => {
      const fila = Math.floor(i / porFila)
      const enFila = Math.min(porFila, n - fila * porFila)
      const px = CX - (enFila * w + (enFila - 1) * 12) / 2 + (i % porFila) * (w + 12)
      const py = 1136 + fila * (alto + 8)
      const listo = i < hechos
      x.fillStyle = listo ? 'rgb(255 201 77 / .2)' : 'rgb(150 200 250 / .1)'
      x.beginPath(); x.roundRect(px, py, w, alto, 16); x.fill()
      if (listo || i === actual) { x.strokeStyle = listo ? ORO : '#38bdf8'; x.lineWidth = 2.5; x.stroke() }
      escribir(x, mes(turno.fecha), px + w / 2, py + alto * .3, { tam: n > 4 ? 19 : 23, color: SUAVE, cabe: w - 16 })
      escribir(x, listo ? turno.nombre.split(' ')[0] : '?', px + w / 2, py + alto * .68, { tam: n > 4 ? 24 : 30, titulo: true, color: listo ? ORO : '#f2f6fb', cabe: w - 16 })
    })
  }

  function confeti(x: CanvasRenderingContext2D, t: number, semilla: number) {
    for (let k = 0; k < 70; k++) {
      const f = (q: number) => fijo(semilla * 1000 + k * 7 + q)
      const px = CX + (f(1) - .5) * 1100 * (1 - Math.exp(-t * 1.9))
      const py = CY - 130 - f(2) * 560 * (1 - Math.exp(-t * 2.6)) + 250 * t * t * (.6 + f(3) * .6)
      if (py > ALTO) continue
      x.save()
      x.translate(px, py)
      x.rotate(f(4) * 6 + t * (f(5) - .5) * 14)
      x.fillStyle = [ORO, '#38bdf8', '#f01018', '#23be78', '#ffffff'][k % 5]
      x.fillRect(-8, -5 * Math.abs(Math.cos(t * 6 + k)), 16, 10 * Math.abs(Math.cos(t * 6 + k)) + 1)
      x.restore()
    }
  }

  function cierre(x: CanvasRenderingContext2D, t: number) {
    escribir(x, 'Así quedó el sorteo', CX, 236, { tam: 56, titulo: true, color: ORO })
    const n = e.rondas.length
    const paso = Math.min(190, 760 / n)
    const alto = paso - 18
    const y0 = 300 + (760 - paso * n) / 2
    e.rondas.forEach(({ turno, de }, i) => {
      const s = entrada((t - .15 - i * .22) / .45)
      const y = y0 + i * paso
      x.save()
      x.globalAlpha = s
      x.translate((1 - s) * 90, 0)
      x.fillStyle = 'rgb(20 44 80 / .92)'
      x.beginPath(); x.roundRect(40, y, ANCHO - 80, alto, 24); x.fill()
      x.fillStyle = ORO
      x.beginPath(); x.roundRect(40, y, 10, alto, 5); x.fill()
      escribir(x, turno.nombre, 78, y + alto * .36, { tam: Math.min(46, alto * .36), titulo: true, lado: 'left', cabe: 350 })
      escribir(x, `Su mes era ${mes(de).toLowerCase()}`, 78, y + alto * .73, { tam: Math.min(26, alto * .22), color: SUAVE, lado: 'left', cabe: 350 })
      escribir(x, 'Recibe el', ANCHO - 70, y + alto * .28, { tam: Math.min(24, alto * .2), color: SUAVE, lado: 'right' })
      escribir(x, fechaCorta(turno.fecha), ANCHO - 70, y + alto * .64, { tam: Math.min(48, alto * .38), titulo: true, color: ORO, lado: 'right', cabe: 220 })
      x.restore()
    })
    x.globalAlpha = entrada((t - .9) / .5)
    escribir(x, 'Los demás se quedan en su mes', CX, 1120, { tam: 30, color: '#f2f6fb' })
    escribir(x, `Cada uno pone ${soles(e.reglas.cumple)} para esa fecha de ${anio}`, CX, 1172, { tam: 30, color: SUAVE, cabe: 640 })
    x.globalAlpha = 1
    if (t < 3.5) confeti(x, t, 99)
  }

  return {
    dura, dibujar,
    /** Lo que suena en ese instante: cuántos nombres pasaron bajo la aguja y qué resultados ya salieron. */
    pulso(t: number) {
      if (t < INICIO) return { pasos: 0, salieron: 0 }
      if (t >= dura - FINAL) return { pasos: -1, salieron: e.rondas.length }
      const { i, en } = momento(t)
      return { pasos: i * 1000 + Math.floor(Math.abs(angulo(i, en)) / ruedas[i].a), salieron: en >= GIRO ? i + 1 : i }
    },
  }
}

/** El formato que WhatsApp abre como video; si el navegador no lo sabe grabar, el que tenga. */
export function formatoVideo(): { tipo: string; sonido: boolean; sirve: boolean } | undefined {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return undefined
  const opciones = [
    ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', true, true], ['video/mp4;codecs=avc1.4D401F,mp4a.40.2', true, true],
    ['video/mp4;codecs=avc1.42E01F', false, true], ['video/mp4;codecs=avc1.4D401F', false, true],
    ['video/webm;codecs=vp9,opus', true, false], ['video/webm', true, false],
  ] as const
  const o = opciones.find(([tipo]) => MediaRecorder.isTypeSupported(tipo))
  return o && { tipo: o[0], sonido: o[1], sirve: o[2] }
}

/** Ruidos hechos en el momento: el tic de la aguja y unas notas al salir cada nombre. */
function sonidos(audio: AudioContext) {
  const salida = audio.createGain()
  salida.gain.value = .9
  salida.connect(audio.destination)
  // Un sonido inaudible y continuo: sin él, los silencios no se graban y el audio se adelanta a la imagen
  const hilo = audio.createConstantSource()
  hilo.offset.value = .00001
  hilo.connect(salida)
  hilo.start()
  const nota = (hz: number, cuando: number, largo: number, fuerza: number, onda: OscillatorType) => {
    const o = audio.createOscillator()
    const g = audio.createGain()
    const t = audio.currentTime + cuando
    o.type = onda
    o.frequency.value = hz
    g.gain.setValueAtTime(fuerza, t)
    g.gain.exponentialRampToValueAtTime(.001, t + largo)
    o.connect(g).connect(salida)
    o.start(t)
    o.stop(t + largo)
  }
  return {
    salida,
    cerrar: () => { hilo.stop(); salida.disconnect() },
    tic: () => nota(1150, 0, .045, .35, 'square'),
    gano: () => [523, 659, 784, 1047].forEach((hz, i) => nota(hz, i * .11, i === 3 ? .8 : .25, .4, 'triangle')),
    fin: () => [392, 523, 659, 784, 1047, 1319].forEach((hz, i) => nota(hz, i * .13, i === 5 ? 1.4 : .3, .4, 'triangle')),
  }
}

/** Gira en `hoja` y a la vez se graba. Si se va a otra app, espera; al volver, sigue donde quedó. */
export async function correrRuleta(hoja: HTMLCanvasElement, e: Escena, audio: AudioContext | undefined, corte: AbortSignal, alSalir: (cuantos: number) => void): Promise<File | undefined> {
  const logo = new Image()
  logo.src = `${BASE}logo.webp`
  await Promise.all([
    logo.decode(), document.fonts.load(`italic 800 40px ${TITULO}`),
    ...[500, 700].map((p) => document.fonts.load(`${p} 30px ${TEXTO}`, '¿Señalado? S/ 0123')),
  ])
  if (corte.aborted) return undefined
  const x = hoja.getContext('2d')!
  const r = armarRuleta(e, logo)
  r.dibujar(x, 0)
  const ruido = audio && sonidos(audio)
  const formato = formatoVideo()
  let graba: MediaRecorder | undefined
  const partes: Blob[] = []
  if (formato) try {
    const pista = hoja.captureStream(30)
    if (ruido && formato.sonido) {
      const destino = audio.createMediaStreamDestination()
      ruido.salida.connect(destino)
      destino.stream.getAudioTracks().forEach((a) => pista.addTrack(a))
    }
    graba = new MediaRecorder(pista, { mimeType: formato.tipo, videoBitsPerSecond: 3_000_000, audioBitsPerSecond: 96_000 })
    graba.ondataavailable = (d) => { if (d.data.size > 0) partes.push(d.data) }
    graba.start()
  } catch { graba = undefined }

  const alOcultar = () => {
    if (document.hidden) { if (graba?.state === 'recording') graba.pause(); void audio?.suspend() }
    else { if (graba?.state === 'paused') graba.resume(); void audio?.resume() }
  }
  document.addEventListener('visibilitychange', alOcultar)
  try {
    await new Promise<void>((si) => {
      let t = 0
      let antes = performance.now()
      let pulso = r.pulso(0)
      const cuadro = (ahora: number) => {
        if (corte.aborted) return si()
        // Un salto largo es que estuvo en otra app: no cuenta
        const paso = (ahora - antes) / 1000
        antes = ahora
        if (paso > 0 && paso < 1) t += paso
        r.dibujar(x, Math.min(t, r.dura - .01))
        const p = r.pulso(t)
        if (p.salieron > pulso.salieron) { ruido?.gano(); navigator.vibrate?.(60); alSalir(p.salieron) }
        else if (p.pasos === -1 && pulso.pasos !== -1) ruido?.fin()
        else if (p.pasos > pulso.pasos && p.pasos % 1000 > 0) ruido?.tic()
        pulso = p
        if (t >= r.dura) si()
        else requestAnimationFrame(cuadro)
      }
      requestAnimationFrame(cuadro)
    })
  } finally {
    document.removeEventListener('visibilitychange', alOcultar)
    if (graba && graba.state !== 'inactive') {
      const cerrada = new Promise<void>((si) => { graba!.onstop = () => si(); graba!.onerror = () => si() })
      graba.stop()
      await cerrada
      graba.stream.getTracks().forEach((p) => p.stop())
    }
    ruido?.cerrar()
  }
  if (corte.aborted || !formato || partes.length === 0) return undefined
  const tipo = formato.tipo.split(';')[0]
  return new File([new Blob(partes, { type: tipo })], `${e.ensayo ? 'ensayo' : 'sorteo'}-cumpleanos-${e.rondas[0].turno.fecha.slice(0, 4)}.${tipo.split('/')[1]}`, { type: tipo })
}
