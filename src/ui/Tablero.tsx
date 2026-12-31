import { useEffect, useRef, useState, type ReactNode } from 'react'
import { soles } from '../dominio/dinero'

const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const suave = (k: number) => 1 - (1 - k) ** 3

/** Lleva un número hasta su valor. Con barrido, primero sube al máximo, como un tablero al dar contacto. */
function useAnimado(valor: number, barrido = false) {
  const [v, setV] = useState(() => (quieto() ? valor : 0))
  const actual = useRef(v)
  const encendido = useRef(false)
  useEffect(() => {
    if (quieto()) {
      actual.current = valor
      setV(valor)
      return
    }
    const desde = actual.current
    const contacto = barrido && !encendido.current
    const dura = contacto ? 1900 : 900
    const t0 = performance.now()
    let id = requestAnimationFrame(function paso(t) {
      const k = Math.min(1, Math.max(0, (t - t0) / dura))
      const x = k === 1 ? valor
        : contacto ? (k < 0.42 ? suave(k / 0.42) : 1 + (valor - 1) * suave((k - 0.42) / 0.58))
        : desde + (valor - desde) * suave(k)
      actual.current = x
      setV(x)
      if (k < 1) id = requestAnimationFrame(paso)
      else encendido.current = true
    })
    return () => cancelAnimationFrame(id)
  }, [valor, barrido])
  return v
}

/** Un monto que cuenta hasta su valor; el lector de pantalla recibe solo el final. */
export function Cifra({ monto }: { monto: number }) {
  const v = useAnimado(monto)
  return (
    <span className="cuenta-cifra">
      <span aria-hidden="true">{soles(v === monto ? monto : Math.round(v / 100) * 100)}</span>
      <span className="oculto">{soles(monto)}</span>
    </span>
  )
}

const CX = 170
const CY = 160
const punto = (t: number, r: number) => {
  const a = ((160 + 220 * t) * Math.PI) / 180
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)] as const
}
const linea = (t: number, r1: number, r2: number) => {
  const [x1, y1] = punto(t, r1)
  const [x2, y2] = punto(t, r2)
  return { x1, y1, x2, y2 }
}
const arco = (r: number, desde = 0, hasta = 1) => {
  const [x1, y1] = punto(desde, r)
  const [x2, y2] = punto(hasta, r)
  return `M${x1} ${y1}A${r} ${r} 0 ${(hasta - desde) * 220 > 180 ? 1 : 0} 1 ${x2} ${y2}`
}

/** Tacómetro: la aguja es lo logrado; la zona roja, lo que falta para llegar a donde se debería estar. */
export function Tacometro(p: {
  valor: number
  /** Dónde se debería ir hoy, de 0 a 1 */
  esperado?: number
  cortes: number[]
  marcas: { en: number; texto: string }[]
  texto: string
  children: ReactNode
}) {
  const valor = Math.min(1, Math.max(0, p.valor))
  const v = useAnimado(valor, true)
  const falta = p.esperado !== undefined && p.esperado - valor > 0.004
  return (
    <div className="tacometro" role="img" aria-label={p.texto}>
      <svg viewBox="0 0 340 232" aria-hidden="true">
        <defs>
          <linearGradient id="brillo" x1="0" x2="1"><stop stopColor="#0086d6" /><stop offset=".6" stopColor="#00b0f0" /><stop offset="1" stopColor="#8be0ff" /></linearGradient>
          <radialGradient id="cubo"><stop stopColor="#3c4656" /><stop offset="1" stopColor="#0b0e13" /></radialGradient>
        </defs>
        <path className="t-aro" d={arco(152)} />
        <path className="t-pista" d={arco(128)} />
        {falta && <path className="t-falta" d={arco(128, valor, p.esperado)} />}
        <path className="t-logrado" d={arco(128)} pathLength={100} strokeDasharray={`${v * 100} 200`} style={{ opacity: v > 0.002 ? 1 : 0 }} />
        {p.cortes.map((c) => <line key={c} className="t-corte" {...linea(c, 137, 147)} />)}
        {p.marcas.map((m, i) => {
          // La última queda sola si el mes final tiene pocos días
          if (i > 0 && m.en - p.marcas[i - 1].en < 0.06 && i === p.marcas.length - 1) return null
          const [x, y] = punto(m.en, 104)
          return <text key={i} x={x} y={y + 4.500} className={m.en <= valor + 0.001 ? 'encendida' : ''}>{m.texto}</text>
        })}
        {p.esperado !== undefined && p.esperado > 0 && <line className="t-hoy" {...linea(p.esperado, 116, 150)} />}
        <g style={{ transform: `rotate(${160 + 220 * v}deg)`, transformOrigin: `${CX}px ${CY}px` }}>
          <path className="t-aguja" d={`M${CX - 14} ${CY - 4}L${CX + 88} ${CY - 1}V${CY + 1}L${CX - 14} ${CY + 4}Z`} />
        </g>
        <circle cx={CX} cy={CY} r="13" fill="url(#cubo)" stroke="#56637a" />
      </svg>
      <div className="tacometro-centro" aria-hidden="true">{p.children}</div>
    </div>
  )
}

/** Aportes de cada mes del año. La tabla completa está en Balance y cierre. */
export function BarrasMes({ meses, actual }: { meses: { nombre: string; monto: number; futuro?: boolean }[]; actual: number }) {
  const [activo, setActivo] = useState<number>()
  const max = Math.max(1, ...meses.map((m) => m.monto))
  const visto = activo ?? actual
  return (
    <figure className="barras">
      <figcaption><strong>{soles(meses[visto].monto)}</strong> en {meses[visto].nombre}</figcaption>
      <div role="list" onPointerLeave={() => setActivo(undefined)}>
        {meses.map((m, i) => (
          <button type="button" role="listitem" key={m.nombre} className={`${i === visto ? 'vista-barra' : ''} ${m.futuro ? 'futuro' : ''}`} aria-label={`${m.nombre}: ${soles(m.monto)}`}
            onPointerEnter={() => setActivo(i)} onFocus={() => setActivo(i)} onBlur={() => setActivo(undefined)} onClick={() => setActivo(i)}>
            <i style={{ height: `${(m.monto / max) * 100}%`, '--n': i } as React.CSSProperties} />
            <span>{m.nombre.slice(0, 3)}</span>
          </button>
        ))}
      </div>
    </figure>
  )
}

export function Sello({ children }: { children: ReactNode }) {
  return (
    <p className="con-sello" role="status">
      <span className="sello-enviado"><svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path pathLength={1} d="m5 12.500 4.500 4.500L19 7.500" /></svg></span>
      <span>{children}</span>
    </p>
  )
}
