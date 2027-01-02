# Ahorro ESYSVA

App web para el ahorro grupal (el nombre, las fechas y los montos se cambian en Control > Reglas; vienen los de 2027): aportes, mora, comprobantes de pago, préstamos, canastas, cumpleaños, balance y cierre.

## Probar en esta computadora

```
npm install
npm run dev
```

- http://localhost:5173: ingreso del coordinador y de los participantes. Según el usuario, cada uno cae en su lado.
- http://localhost:5173/super: solo super administrador. También puede entrar por el link de todos.

En esta computadora siempre funciona en modo demostración, con personas inventadas. Solo la versión publicada usa los datos reales.

## Pruebas

- `npm test`: cálculos de aporte, mora y deuda.
- `npm run test:reglas`: permisos de la base de datos (usa Java 21 solo para el emulador).
- `npm run emuladores` y `npm run dev:emulador`: la app completa contra un Firebase simulado.

## Publicar

1. En https://console.firebase.google.com crea un proyecto (plan Spark, gratuito).
2. Authentication > Método de acceso: activa **Correo electrónico/contraseña**.
3. Firestore Database: crea la base en modo producción.
4. Configuración del proyecto > Tus apps > Web: registra la app y copia sus datos en `src/datos/config.ts`.
5. Super administrador, una sola vez:
   - Authentication > Usuarios > Agregar usuario, con tu correo y una contraseña. Copia el UID.
   - Firestore > Iniciar colección `accesos`, con ese UID como ID del documento y estos campos:
     `nombre` (texto), `correo` (texto), `rol` (texto: `super`), `activo` (booleano: `true`).
6. Publica los permisos de la base de datos:

```
npx firebase-tools@15 login
npx firebase-tools@15 deploy --only firestore:rules --project ID_DEL_PROYECTO
```

   La página se publica sola en GitHub Pages con cada cambio en `main` (`.github/workflows/publicar.yml`): https://esysva.github.io/Ahorro_APP/. Para usar Firebase Hosting en su lugar, agrega `,hosting` después de `firestore:rules`.

7. Entra a https://esysva.github.io/Ahorro_APP/super con tu cuenta, revisa las reglas en Control y guárdalas. Crea ahí el usuario del coordinador. Él agrega a cada persona y crea su usuario desde su ficha.

El link `/super` no es lo que protege la cuenta: la protegen la contraseña y el rol en `accesos`. El coordinador no entra por ahí aunque conozca el link.

## Usuarios

- El coordinador crea el usuario de cada persona; la app genera una contraseña temporal y arma el mensaje de WhatsApp para enviársela.
- Al entrar por primera vez, cada uno crea su propia contraseña.
- Si alguien la olvida, el coordinador le da una nueva desde su ficha y la anterior deja de servir. La del coordinador la cambia el super administrador en Control > Accesos. El super administrador recupera la suya por correo.
- Quien coordina y también ahorra tiene un solo usuario. Al agregarlo en Control > Accesos se elige su nombre de la lista, y arriba de la pantalla cambia entre «Coordinador» y «Mi ahorro». El super administrador que también ahorra cambia igual, entre «Super admin» y «Mi ahorro», con cualquiera de sus dos cuentas. Para eso, en Firestore, los dos documentos de `accesos` llevan `rol: super` y la misma `clave` de su persona; desde la app no se puede dar ese rol.
- «Ver como» en la ficha de una persona, solo para el super administrador: muestra su cuenta tal como la ve, en solo lectura.

## Cómo se calcula

- Cada pago cubre primero el día más antiguo sin pagar.
- Un día cuesta S/5, o S/7 si se paga después de la medianoche de ese día (o del domingo, si en Control se elige el corte semanal). Lo que no alcanza para un día queda como saldo a favor.
- Vale la fecha del pago que confirma quien aprueba, no la fecha en que se subió el comprobante.
- Cambiar las reglas recalcula todas las cuentas, también lo ya pagado.
- Cada participación es un código: con 2 se aporta S/10 al día y se recibe el doble.
- Quien entra tarde paga los días que faltan, sin mora hasta el plazo que se le ponga (un mes por defecto).
- Préstamo: interés único según las cuotas mensuales: 15% en una, 20% de 2 a 6 y 25% desde 7 (`interesPct`, `cuotasPct`, `cuotasLargasPct`). La última cuota vence dentro del ahorro. Cada cuota tiene una semana de tolerancia; después se suma, una sola vez, el mismo porcentaje de lo que falte de ella (cuenta la fecha del pago). Con más de un mes de atraso en una cuota, la app avisa que toca retirar a la persona. Lo pagado de más adelanta la cuota siguiente. Se presta desde el primer día del cuarto mes (1 de abril; `prestaMes` en las reglas), hasta el 80% de lo aportado menos lo que deba, y solo a quien no debe nada: ni aportes, ni préstamos vencidos, ni cumpleaños que ya pasaron (haber pagado mora antes no importa; lo que falta nivelar no cuenta). Quien debe puede pedir un préstamo especial, que en la misma operación paga toda su deuda y entrega lo que sobra; con más de un mes sin aportar o con una cuota vencida ya no se le presta. Nadie puede pasar ese tope desde la app. Lo pagado cubre primero el capital.
- Préstamo extraordinario: se puede pedir antes, desde el primer día del segundo mes (1 de febrero; `extraMes`), con 20% de interés como mínimo (`extraPct`; desde 7 cuotas, 25%). La persona elige el tipo al pedir, el pedido llega al coordinador y este sube el voucher del desembolso, que la persona ve en su cuenta. Tope, plazos y deuda se tratan igual que en el normal.
- Canasta: aporte libre desde S/15 al mes por canasta, sin deuda ni mora; cada mes muestra lo que se puso en ese mes. Cumpleaños: S/30 por persona, aunque tenga varios códigos; el cumpleañero no pone, y solo participa quien está en el ahorro. Si en un mes se juntan varios, en Cumpleaños > Repetidos y sorteo hay un sorteo que pasa a los que sobran a los meses vacíos; se guarda apenas sale, queda en Actividad y se puede deshacer mientras nadie haya recibido. Quien no está en la canasta puede mandar su primer pago y el coordinador lo anota al aprobarlo. Ninguno se puede prestar.
- Proyectado (en Cuentas): cuánto habría al terminar cada mes si todos aportan completo. Solo aportes, sin moras, intereses, canastas ni cumpleaños.
- Retiro: se devuelven los aportes menos 10%, sin moras ni intereses. Ese 10% queda para el grupo. Lo que deba de préstamos se cobra de sus aportes y, si ya recibió su cumpleaños, también lo que le falta poner en los de los demás; ese dinero pasa al festejado. Su canasta se le devuelve completa, o puede seguir pagándola sin ahorrar.
- Cierre: a moras, intereses y aportes se les descuenta 10% y el resto se divide en partes iguales por código, como en el Excel de 2025.

## Antes de empezar y al cambiar de año

- **Dónde pagar:** en Control > Pagos van los números de Yape o Plin (hasta dos), el QR (se sube la captura completa y se recorta sola) y las cuentas bancarias con su CCI, que se valida. Aparece al subir un comprobante; el aviso por WhatsApp lleva los números y dice si hay QR o transferencia.
- **Reporte del mes:** en Cuentas > Mes, «Reporte para el grupo» arma dos imágenes: los totales con cómo le fue a cada persona, y el cuadro día por día. El último día del mes y la semana siguiente, el Resumen ofrece enviarlo. Lo ven el coordinador y el super administrador. Abre el menú de compartir y ahí se elige el grupo de WhatsApp (su nombre y enlace van en Control > Pagos); una página no puede enviar sola a un grupo.
- **Cerrar el año:** en Control > Años, cuando terminó el ahorro y no quedan comprobantes, pedidos ni préstamos pendientes. Eliges quiénes siguen y todos empiezan en cero con el mismo usuario. Las cuentas anteriores quedan guardadas y se descargan en Excel desde ahí.
