import { BASE } from '../rutas'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { soles } from '../dominio/dinero'
import type { Reglas } from '../dominio/tipos'
import { Icono, type NombreIcono } from './Adornos'
import { fechaCorta } from '../dominio/fechas'
import { prestaDesde } from '../dominio/fondos'

export interface Paso {
  /** Qué se señala, en orden de preferencia. Sin esto, la tarjeta va al centro. */
  donde?: string[]
  /** Botón que se toca antes, para mostrar la sección de la que se habla. */
  tocar?: string
  de: NombreIcono
  titulo: string
  texto: ReactNode
}

/** La guía se abre sola la primera vez en cada equipo; después, con su botón. Con `sola` en falso, ni se abre ni se recuerda. */
export function useGuia(id: string, sola = true) {
  const llave = `guia-${id}`
  const [abierta, setAbierta] = useState(() => { try { return sola && !localStorage.getItem(llave) } catch { return false } })
  return {
    abierta,
    abrir: () => setAbierta(true),
    cerrar: () => { try { if (sola) localStorage.setItem(llave, '1') } catch { /* sin almacenamiento no se recuerda */ } setAbierta(false) },
  }
}

const AIRE = 8
/** El primero que se ve y no ocupa casi toda la pantalla: señalar todo es no señalar nada. */
function buscar(donde: string[] = []) {
  for (const s of donde) for (const e of document.querySelectorAll(s)) {
    const c = e.getBoundingClientRect()
    if (c.width > 0 && c.height > 0 && c.width * c.height < innerWidth * innerHeight * .45) return e
  }
}

/** Recorrido por la app: ilumina cada parte y la explica al lado. */
export function Guia({ pasos, cerrar }: { pasos: Paso[]; cerrar: () => void }) {
  const [n, setN] = useState(0)
  const dialogo = useRef<HTMLDialogElement>(null)
  const foco = useRef<HTMLDivElement>(null)
  const globo = useRef<HTMLDivElement>(null)
  const seguir = useRef<HTMLButtonElement>(null)
  const paso = pasos[n]
  const ultimo = n === pasos.length - 1

  useEffect(() => { if (!dialogo.current!.open) dialogo.current!.showModal() }, [])
  useEffect(() => {
    if (paso.tocar) document.querySelector<HTMLElement>(paso.tocar)?.click()
    seguir.current?.focus({ preventScroll: true })
    let antes = ''
    let visto: Element | undefined
    let id = 0
    // Sigue al elemento cuadro a cuadro: la sección puede estar entrando o cambiar de tamaño al girar el celular.
    const colocar = () => {
      id = requestAnimationFrame(colocar)
      const e = buscar(paso.donde)
      if (e && e !== visto) { visto = e; e.scrollIntoView({ block: 'center' }) }
      const c = e?.getBoundingClientRect()
      const g = globo.current!
      const ancho = g.offsetWidth, alto = g.offsetHeight
      const clave = [c?.left, c?.top, c?.width, c?.height, ancho, alto, innerWidth, innerHeight].join()
      if (clave === antes) return
      antes = clave
      const f = foco.current!
      if (!c) {
        Object.assign(f.style, { left: '50%', top: '50%', width: '0px', height: '0px', opacity: '0' })
        g.dataset.lado = 'centro'
        g.style.translate = `${(innerWidth - ancho) / 2}px ${(innerHeight - alto) / 2}px`
        return
      }
      const izq = Math.max(4, c.left - AIRE), arr = Math.max(4, c.top - AIRE)
      const der = Math.min(innerWidth - 4, c.right + AIRE), aba = Math.min(innerHeight - 4, c.bottom + AIRE)
      Object.assign(f.style, { left: `${izq}px`, top: `${arr}px`, width: `${der - izq}px`, height: `${aba - arr}px`, opacity: '1' })
      const libre = 16
      const cabe = {
        abajo: innerHeight - aba >= alto + libre + 12, arriba: arr >= alto + libre + 12,
        derecha: innerWidth - der >= ancho + libre + 12, izquierda: izq >= ancho + libre + 12,
      }
      const lado = (['abajo', 'arriba', 'derecha', 'izquierda'] as const).find((l) => cabe[l]) ?? 'encima'
      const entre = (x: number, max: number) => Math.max(12, Math.min(x, max - 12))
      const cx = (izq + der) / 2, cy = (arr + aba) / 2
      // Si no cabe a ningún lado, va a la esquina donde menos tape lo que señala.
      const tapa = ([x, y]: number[]) => Math.max(0, Math.min(x + ancho, der) - Math.max(x, izq)) * Math.max(0, Math.min(y + alto, aba) - Math.max(y, arr))
      const [ex, ey] = [12, innerWidth - ancho - 12].flatMap((x) => [12, innerHeight - alto - 12].map((y) => [x, y])).reduce((a, b) => (tapa(b) < tapa(a) ? b : a))
      const x = lado === 'encima' ? ex : lado === 'derecha' ? der + libre : lado === 'izquierda' ? izq - libre - ancho : entre(cx - ancho / 2, innerWidth - ancho)
      const y = lado === 'abajo' ? aba + libre : lado === 'arriba' ? arr - libre - alto
        : lado === 'encima' ? ey : entre(cy - alto / 2, innerHeight - alto)
      g.dataset.lado = lado
      g.style.translate = `${x}px ${y}px`
      g.style.setProperty('--punta', `${lado === 'derecha' || lado === 'izquierda' ? Math.max(24, Math.min(cy - y, alto - 24)) : Math.max(24, Math.min(cx - x, ancho - 24))}px`)
    }
    colocar()
    return () => cancelAnimationFrame(id)
  }, [paso])

  const mover = (d: number) => setN((x) => Math.max(0, Math.min(pasos.length - 1, x + d)))
  return (
    <dialog ref={dialogo} className="guia" aria-label="Guía de la app" onClose={cerrar}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') mover(1); if (e.key === 'ArrowLeft') mover(-1) }}>
      <div ref={foco} className="guia-foco" aria-hidden="true" />
      <div ref={globo} className="guia-globo">
        <div className="guia-cuerpo" key={n} aria-live="polite">
          {n === 0 ? <img src={`${BASE}logo.webp`} width="110" height="110" alt="" /> : <span className="guia-icono"><Icono de={paso.de} /></span>}
          <h2>{paso.titulo}</h2>
          <div className="guia-texto">{paso.texto}</div>
        </div>
        <div className="guia-avance" role="img" aria-label={`Paso ${n + 1} de ${pasos.length}`}>{pasos.map((_, i) => <i key={i} className={i <= n ? 'lleno' : ''} />)}</div>
        <div className="guia-botones">
          {n === 0 ? <button type="button" className="boton secundario" onClick={() => dialogo.current!.close()}>Ahora no</button>
            : <button type="button" className="boton secundario" onClick={() => mover(-1)}>Atrás</button>}
          <button ref={seguir} type="button" className="boton" onClick={() => ultimo ? dialogo.current!.close() : mover(1)}>{n === 0 ? 'Empezar' : ultimo ? 'Listo' : 'Siguiente'}</button>
        </div>
        {n > 0 && !ultimo && <button type="button" className="guia-saltar" onClick={() => dialogo.current!.close()} aria-label="Cerrar la guía">×</button>}
      </div>
    </dialog>
  )
}

const Camino = ({ pasos }: { pasos: [NombreIcono, string][] }) => (
  <ol className="guia-camino">{pasos.map(([de, t]) => <li key={t}><span><Icono de={de} /></span>{t}</li>)}</ol>
)

export const pasosCuenta = (d: { nombre: string; r: Reglas; cuota: number; canasta: boolean; cumples: boolean }): Paso[] => [
  { de: 'resumen', tocar: '.menu .ir-inicio', titulo: `Hola, ${d.nombre}`, texto: <p>Esta es tu cuenta del {d.r.nombre}. Te muestro en un minuto dónde está cada cosa.</p> },
  { de: 'resumen', tocar: '.menu .ir-inicio', donde: ['.saludo .tacometro'], titulo: 'Tu avance del año', texto: <p>La aguja sube con cada aporte aprobado. La marca blanca es por dónde deberías ir hoy.</p> },
  {
    de: 'foto', tocar: '.menu .ir-inicio', donde: ['.dos-botones .claro'], titulo: 'Aquí envías tus pagos',
    texto: <><p>Tu aporte es de {soles(d.cuota)} por día. Sirve también para préstamos, canasta y cumpleaños.</p><Camino pasos={[['prestamo', 'Pagas por tu app'], ['foto', 'Subes la captura'], ['control', 'Te lo aprueban']]} /></>,
  },
  { de: 'ganancia', tocar: '.menu .ir-inicio', donde: ['.boleto'], titulo: 'Lo que llevas ahorrado', texto: <p>Son tus aportes más lo que vas ganando. Tócalo para ver la cuenta renglón por renglón.</p> },
  { de: 'alerta', tocar: '.menu .ir-inicio', donde: ['.avisos li', '.saludo-texto h1'], titulo: 'Tus pendientes', texto: <p>Si te falta pagar algo, aparece aquí. Con «Pagar» se abre el envío con el monto ya puesto.</p> },
  { de: 'cartilla', tocar: '.menu .ir-cartilla', donde: ['.zona-cartilla', '.menu .ir-cartilla'], titulo: 'Tu cartilla', texto: <p>Cada casilla es un día del ahorro. En celeste están los pagados y en rojo los atrasados.</p> },
  { de: 'depositos', tocar: '.menu .ir-depositos', donde: ['.v-depositos', '.menu .ir-depositos'], titulo: 'Tus pagos', texto: <p>Todo lo que enviaste, mes por mes. Toca uno para ver su recibo y si ya lo aprobaron.</p> },
  { de: 'prestamo', tocar: '.menu .ir-prestamos', donde: ['.v-prestamos', '.menu .ir-prestamos'], titulo: 'Tus préstamos', texto: <p>Desde el {fechaCorta(prestaDesde(d.r))}, si no debes nada, puedes pedir hasta el {d.r.prestamoPct}% de lo que aportaste. Si lo necesitas antes, el extraordinario se pide desde el {fechaCorta(prestaDesde(d.r, true))}, con {d.r.extraPct}% de interés. Elige el monto y las cuotas, y mira cuánto pagarías cada mes. El coordinador te responde aquí mismo.</p> },
  ...(d.canasta ? [{ de: 'canasta' as const, tocar: '.menu .ir-canasta', donde: ['.v-canasta', '.menu .ir-canasta'], titulo: 'Tu canasta', texto: <p>Desde {soles(d.r.canastaMes)} al mes por cada canasta; tú eliges cuánto y no lleva mora. Aquí ves lo que pusiste cada mes.</p> }] : []),
  ...(d.cumples ? [{ de: 'cumple' as const, tocar: '.menu .ir-cumples', donde: ['.v-cumples', '.menu .ir-cumples'], titulo: 'Los cumpleaños', texto: <p>Mira quién cumple y pon tus {soles(d.r.cumple)}. En el tuyo, todos ponen para ti.</p> }] : []),
  { de: 'personas', tocar: '.menu .ir-inicio', donde: ['.saludo .somos'], titulo: 'Quiénes participan', texto: <p>Toca aquí para ver los nombres y qué códigos tiene cada uno.</p> },
  { de: 'libro', tocar: '.menu .ir-inicio', donde: ['.dos-botones .secundario'], titulo: 'Las reglas, sin enredos', texto: <p>Cuánto pones, qué pasa si te atrasas y cuánto recibes al final, con ejemplos.</p> },
  { de: 'ayuda', donde: ['.saludo .ayuda'], titulo: 'Eso es todo', texto: <p>Cuando quieras repasar, toca este botón y vuelve a empezar la guía.</p> },
]

const menu = (v: string) => `.menu [data-ir="${v}"]`
const zona = (id: string) => ({ tocar: `.pestanas [data-id="${id}"]`, donde: [`.pestanas [data-id="${id}"]`, `section[data-id="${id}"]`] })
export const pasosPanel = (d: { nombre: string; r: Reglas; propia: boolean; control: boolean; ahorra: boolean }): Paso[] => [
  { de: 'resumen', tocar: menu('resumen'), titulo: d.propia ? `Hola, ${d.nombre}` : 'Tu panel', texto: <p>Desde aquí se lleva todo el {d.r.nombre}. Te muestro en un minuto cómo se usa.</p> },
  ...(d.ahorra ? [{ de: 'ganancia' as const, donde: ['.lados'], titulo: 'Tienes dos lados', texto: <><p>En «{d.control ? 'Super admin' : 'Coordinador'}» llevas las cuentas de todos. En «Mi ahorro» ves lo tuyo y subes tus propios comprobantes, como cualquier participante.</p><p>Cambias cuando quieras, sin cerrar sesión.</p></> }] : []),
  ...(d.propia ? [{ de: 'control' as const, titulo: 'Tu día en tres pasos', texto: <><p>Con esto basta para llevar el ahorro al día:</p><Camino pasos={[['depositos', 'Revisas lo que llegó'], ['control', 'Apruebas cada pago'], ['alerta', 'Avisas a quien debe']]} /></> }] : []),
  { de: 'cuentas', tocar: menu('resumen'), donde: ['.caja .caja-datos', '.caja'], titulo: 'Lo que debe haber en caja', texto: <p>Compáralo con el dinero que tienes. Abajo dice cuánto se puede prestar y cuánto es de canastas y cumpleaños.</p> },
  { de: 'ganancia', donde: ['.ganancia'], titulo: d.propia ? 'Tu ganancia' : 'La ganancia del coordinador', texto: <p>Es el {d.r.comisionPct}% de los aportes. Las moras y los intereses van completos al grupo. Se separa al cerrar el año.</p> },
  { de: 'depositos', ...zona('revisar'), titulo: 'Lo primero de cada día', texto: <><p>Aquí llegan los comprobantes y los préstamos pedidos.</p><Camino pasos={[['depositos', 'Abres el pago'], ['ver', 'Miras la captura'], ['control', 'Apruebas o rechazas']]} /></> },
  { de: 'alerta', ...zona('deben'), titulo: 'Quién debe', texto: <p>Con «Avisar» se abre WhatsApp con el mensaje escrito y el monto exacto. Tú solo lo envías.</p> },
  { de: 'cumple', ...zona('cumples'), titulo: 'Los próximos cumpleaños', texto: <p>Para saber a quién le toca y recordar a los demás que pongan.</p> },
  { de: 'depositos', tocar: menu('depositos'), donde: [menu('depositos')], titulo: 'Depósitos', texto: <p>Todos los comprobantes con su foto, y el historial por mes. Un pago aprobado por error se puede anular con su motivo.</p> },
  { de: 'personas', tocar: menu('personas'), donde: [menu('personas')], titulo: 'Personas', texto: <p>Toca a alguien para abrir su ficha. Ahí le creas su usuario y se lo envías por WhatsApp, registras un pago en efectivo o cambias sus datos.</p> },
  ...(d.propia ? [{ de: 'candado' as const, donde: [menu('personas')], titulo: 'Si alguien olvida su contraseña', texto: <p>En su ficha le das una nueva. La anterior deja de servir y la persona crea la suya al entrar.</p> }] : []),
  { de: 'cumple', tocar: menu('cumple'), donde: [menu('cumple')], titulo: 'Cumpleaños', texto: <p>Ves los de todo el año y entregas lo reunido. En «Repetidos y sorteo» salen los meses con más de uno y haces el sorteo.</p> },
  { de: 'cuentas', tocar: menu('cuentas'), donde: [menu('cuentas')], titulo: 'Cuentas', texto: <p>Aquí das préstamos, ves las canastas, el balance por mes, cuánto se juntaría si todos aportan completo («Proyectado») y cuánto recibiría cada uno si el ahorro cerrara hoy.</p> },
  ...(d.control ? [{ de: 'control' as const, tocar: menu('control'), donde: [menu('control')], titulo: 'Control', texto: <p>Solo tú lo ves. Cambias las reglas, el número donde pagan, los accesos y el año, y revisas quién hizo cada cosa.</p> }] : []),
  { de: 'ayuda', tocar: menu('resumen'), donde: ['.cabecera-fin'], titulo: 'Eso es todo', texto: <p>Aquí quedan las reglas, para explicarlas con ejemplos, y esta guía para cuando quieras repasarla.</p> },
]
