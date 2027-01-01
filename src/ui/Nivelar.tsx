import { useState } from 'react'
import { soles, type EstadoCuenta } from '../dominio/dinero'
import { fechaCorta, sumarDias } from '../dominio/fechas'
import { codigosTarde, cuotasNivelar, nombreCodigo } from '../dominio/fondos'
import type { Persona, Reglas } from '../dominio/tipos'
import { Icono } from './Adornos'
import { nombreMes } from './Cuentas'
import { Hoja } from './comunes'

/** Cuadro para elegir cómo ponerse al día con un código que empezó después: todo junto o por mes. */
export function Nivelar(p: { persona: Persona; reglas: Reglas; nivelar: EstadoCuenta['nivelar']; ultimo?: number; hoy: string; pagar: (monto: number) => void; cerrar: () => void }) {
  const { total, pagado, falta } = p.nivelar
  const planes = cuotasNivelar(p.reglas, falta, p.hoy)
  const mayor = planes.length
  // Si ya pagó una parte, se propone seguir con ese mismo ritmo
  const [meses, setMeses] = useState(p.ultimo ? Math.min(mayor, Math.ceil(falta / p.ultimo)) : 1)
  const plan = planes[meses - 1]
  const ultima = falta - plan.cuota * (meses - 1)
  const acaba = new Date(Date.UTC(Number(p.hoy.slice(0, 4)), Number(p.hoy.slice(5, 7)) - 1 + meses - 1, 1)).toISOString().slice(0, 7)
  const codigos = codigosTarde(p.persona)
  return (
    <Hoja titulo={`Nivelar ${codigos.length > 1 ? 'tus códigos' : 'tu código'} ${nombreCodigo({ codigos })}`} cerrar={p.cerrar}>
      <div className="nivelar">
        <p className="nivelar-falta">Te faltan<strong>{soles(falta)}</strong></p>
        <p className="nota">Son los días del {fechaCorta(p.reglas.inicio)} al {fechaCorta(sumarDias(p.persona.tarde!.desde, -1))}, antes de que empezara. No llevan mora.{pagado > 0 && ` Ya pusiste ${soles(pagado)} de ${soles(total)}.`}</p>
        <div className="nivelar-como" role="group" aria-label="Cómo quieres pagarlo">
          <button type="button" aria-pressed={meses === 1} onClick={() => setMeses(1)}><Icono de="ganancia" /><span>Todo de una vez</span><b>{soles(falta)}</b></button>
          {mayor > 1 && <button type="button" aria-pressed={meses > 1} onClick={() => meses === 1 && setMeses(mayor)}><Icono de="cartilla" /><span>Por mes</span><b>{soles(meses > 1 ? plan.cuota : planes[mayor - 1].cuota)}</b></button>}
        </div>
        {meses > 1 && <>
          <p className="etiqueta">¿En cuántos meses?</p>
          <div className="nivelar-meses">{planes.slice(1).map((x) => <button type="button" key={x.meses} aria-pressed={x.meses === meses} aria-label={`${x.meses} meses`} onClick={() => setMeses(x.meses)}>{x.meses}</button>)}</div>
          <p className="cubre">{ultima === plan.cuota ? `${meses} pagos de ${soles(plan.cuota)}` : `${meses - 1} ${meses === 2 ? 'pago' : 'pagos'} de ${soles(plan.cuota)} y el último de ${soles(ultima)}`}. Te nivelas en <strong>{nombreMes(acaba).toLowerCase()}</strong>.</p>
        </>}
        <button type="button" className="boton" onClick={() => p.pagar(plan.cuota)}>Pagar {soles(plan.cuota)}</button>
        <p className="nota">Va aparte de tu aporte de cada día. El próximo mes puedes cambiar de opción.</p>
      </div>
    </Hoja>
  )
}
