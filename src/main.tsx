import '@fontsource-variable/figtree'
import '@fontsource-variable/exo-2/wght-italic.css'
import './estilos.css'
import './piel.css'
import './cuenta.css'
import './pagos.css'
import './guia.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { cargarDatos } from './datos'
import { fechaCorta, hoyLima } from './dominio/fechas'
import { ContextoDatos } from './ui/comunes'
import { BASE } from './rutas'
import { Entrada } from './ui/Ingreso'

const raiz = createRoot(document.getElementById('root')!)
// Dos entradas: /super es solo para el super administrador; por la raíz entran todos, también él.
const esSuper = location.pathname.replace(/\/+$/, '') === `${BASE}super`

cargarDatos().then(
  (datos) =>
    raiz.render(
      <StrictMode>
        <ContextoDatos value={datos}>
          {datos.demo && <p className="demo">Demostración con datos inventados al {fechaCorta(hoyLima())}</p>}
          <Entrada puerta={esSuper ? 'super' : 'todos'} />
        </ContextoDatos>
      </StrictMode>,
    ),
  () => raiz.render(<main className="aviso"><h1>No se pudo abrir la app</h1><p>Revisa tu internet y recarga la página.</p></main>),
)
