import { createContext, useContext, useState, type ReactNode } from 'react'

const FORMAS = {
  ganancia: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8 15.500l3-3.500 2 2 3.500-4.500M13.500 9.500h3v3',
  prestamo: 'M3 7h18v11H3ZM12 15.200a2.700 2.700 0 1 0 0-5.400 2.700 2.700 0 0 0 0 5.400M6 10v5M18 10v5',
  banco: 'M3 9.500 12 4l9 5.500ZM5 10v7M10 10v7M14 10v7M19 10v7M3 20h18',
  foto: 'M3 7h4l2-3h6l2 3h4v13H3ZM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  canasta: 'M3 10h18l-2 10H5ZM7 10l4-7M17 10l-4-7M9.500 13.500v3.500M14.500 13.500v3.500',
  cumple: 'M4 21v-8h16v8ZM2 21h20M4 17c2.700 1.600 5.300-1.600 8 0s5.300 1.600 8 0M12 13V9M12 6.500c1.500-1.300.8-2.700 0-3.800-.8 1.100-1.500 2.500 0 3.800',
  alerta: 'M12 3 2 20h20ZM12 9.500v5M12 17.300v.2',
  cartilla: 'M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z',
  resumen: 'M4 20V11M10 20V4M16 20v-7M22 20H2',
  depositos: 'M5 3h14v18l-3.500-2-3.500 2-3.500-2L5 21ZM9 8h6M9 12h6',
  personas: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21v-1a7 7 0 0 1 14 0v1M16 3.500a4 4 0 0 1 0 7M19 14.500a7 7 0 0 1 3 5.500v1',
  cuentas: 'M3 4h18v16H3ZM3 9.500h18M9 4v16M3 14.750h18',
  usuario: 'M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.500 21a7.500 7.500 0 0 1 15 0',
  candado: 'M5 11h14v10H5ZM8 11V7.500a4 4 0 0 1 8 0V11M12 15v2.500',
  encender: 'M12 3v8M7 6.200a8 8 0 1 0 10 0',
  mensaje: 'M4 20l1.300-4A8 8 0 1 1 8.300 19ZM8.500 12h.1M12 12h.1M15.500 12h.1',
  ver: 'M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  oculto: 'M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M4 4l16 16',
  ayuda: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.300 9.500a2.750 2.750 0 1 1 4 2.400c-.9.500-1.300 1-1.300 2M12 17v.1',
  libro: 'M12 6.500C10 5 7 4.500 3 4.500v14c4 0 7 .5 9 2 2-1.500 5-2 9-2v-14c-4 0-7 .5-9 2ZM12 6.500v14',
  salir: 'M10 3H4v18h6M9 12h12M16.500 7.500 21 12l-4.500 4.500',
  control: 'M12 2 4 5v6c0 5 3.400 9 8 11 4.600-2 8-6 8-11V5ZM8.500 12l2.500 2.500 4.500-5',
}
export type NombreIcono = keyof typeof FORMAS
export const Icono = ({ de }: { de: keyof typeof FORMAS }) => (
  <svg className="icono" viewBox="0 0 24 24" aria-hidden="true"><path d={FORMAS[de]} /></svg>
)

export const Titulo = ({ de, children }: { de: keyof typeof FORMAS; children: ReactNode }) => <h2 className="titulo"><Icono de={de} />{children}</h2>

/** Las fotos de todos, por clave. Solo las recibe el panel. */
export const Fotos = createContext<Record<string, string>>({})

/** Con avance, el aro alrededor de las iniciales se va llenando. */
export const Inicial = ({ nombre, avance, clave, foto }: { nombre: string; avance?: number; clave?: string; foto?: string }) => {
  const suya = useContext(Fotos)[clave ?? ''] || foto
  return <span className={avance === undefined ? 'inicial' : 'inicial con-aro'} style={{ '--p': `${Math.round((avance ?? 0) * 100)}%` } as React.CSSProperties} aria-hidden="true">{suya ? <img src={suya} alt="" /> : nombre.split(' ').slice(0, 2).map((x) => x[0]).join('').toUpperCase()}</span>
}

export interface Pestana { id: string; de: keyof typeof FORMAS; nombre: string; corto?: string; aviso?: number; cuerpo: ReactNode }

/** Pestañas donde falta espacio; en pantallas grandes se ven todas las tarjetas a la vez. */
export function Pestanas({ lista, fijas }: { lista: Pestana[]; fijas?: boolean }) {
  const [elegida, setElegida] = useState((lista.find((x) => x.aviso) ?? lista[0]).id)
  const activa = lista.some((x) => x.id === elegida) ? elegida : lista[0].id
  return (
    <div className={fijas ? 'grupo fijas' : 'grupo'}>
      <div className="pestanas">
        {lista.map((x) => (
          <button type="button" key={x.id} data-id={x.id} aria-pressed={x.id === activa} onClick={() => setElegida(x.id)}>
            <Icono de={x.de} /><span>{x.corto ?? x.nombre}</span>{!!x.aviso && <b>{x.aviso}</b>}
          </button>
        ))}
      </div>
      {lista.map((x) => (
        <section key={x.id} data-id={x.id} className={`tarjeta ${x.id === activa ? 'activa' : ''}`}>
          <Titulo de={x.de}>{x.nombre}</Titulo>
          <div className="rueda">{x.cuerpo}</div>
        </section>
      ))}
    </div>
  )
}

export type Lado = 'panel' | 'ahorro'
/** Quien administra o coordina y también ahorra pasa de un lado al otro sin cerrar sesión. */
export function Lados({ panel, lado, cambiar }: { panel: string; lado: Lado; cambiar: (l: Lado) => void }) {
  return (
    <nav className="lados" aria-label="Llevar el grupo o ver mi ahorro">
      <button type="button" aria-pressed={lado === 'panel'} onClick={() => cambiar('panel')}><Icono de="personas" />{panel}</button>
      <button type="button" aria-pressed={lado === 'ahorro'} onClick={() => cambiar('ahorro')}><Icono de="ganancia" />Mi ahorro</button>
    </nav>
  )
}
