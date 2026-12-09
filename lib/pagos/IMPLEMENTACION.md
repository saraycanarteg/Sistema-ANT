# Módulo de Alexander Toapanta — prevalidación y pagos

Rama: `feat/alexandert-pagos`. Los archivos se copian sobre la raíz del repositorio original; no reemplazar `.git` ni `lib/contracts`. No se requieren nuevas dependencias.

## Preparación en Windows (PowerShell)

```powershell
 git branch --show-current
 pnpm install
 if (-not (Test-Path .env)) { Copy-Item .env.example .env }
 pnpm db:up
 pnpm db:push
 pnpm db:seed
 pnpm dev
```

Docker Desktop debe estar abierto. Si es una base local de demo que se puede borrar, `pnpm db:reset` reemplaza los tres comandos `db:up`, `db:push` y `db:seed` (borra el volumen). PostgreSQL se configura en `.env` (el ZIP original usa 5434).

## Módulo

- `lib/externos`: cinco fuentes simuladas, fixtures, latencias y timeouts.
- `lib/pagos/schema.ts`: tablas de fuentes, obligaciones, prevalidación, órdenes, recibos y avisos en el esquema `pagos`.
- `lib/pagos/index.ts`: las cuatro firmas congeladas del puerto y servicios internos adicionales.
- `app/api/pagos`: seis rutas con Zod, `conErrores`, sesión y titularidad donde corresponden.
- `app/staff/pagos`: panel de recaudación, estado y latencia de las fuentes. Solo supervisor modifica fuentes; supervisor y auditor consultan recaudación.

### API

| Método | Ruta | Entrada | Respuesta |
|---|---|---|---|
| GET | `/api/pagos/prevalidar?tramiteId=...` | ID trámite | `Prevalidacion` |
| GET | `/api/pagos/calendario?placa=PDA-1005` | placa | `Calendario` |
| POST | `/api/pagos/ordenes` | `{ "tramiteId": "..." }` | `OrdenPago` + `items` |
| POST | `/api/pagos/ordenes/:id/pagar` | `{}` o `{"optIn":{"sms":true,"whatsapp":true}}` | `Recibo` |
| GET | `/api/pagos/dia` | `fecha` opcional YYYY-MM-DD | `{fecha,totalUsd,cantidad,recibos,fuentes}` |
| POST | `/api/pagos/fuentes` | `{"fuente":"SRI","caida":true}`; `latenciaMs` opcional | configuración |

### Pruebas

```powershell
pnpm exec tsx --test lib/pagos/reglas.test.ts
# Usar exclusivamente base de demo recién reiniciada. Este test crea datos.
pnpm db:reset
node --env-file-if-exists=.env --import tsx --test lib/pagos/integracion.test.ts
pnpm check
```

Prueba manual E3: acceder al panel `http://localhost:3000/staff/pagos` como supervisor, tumbar SRI, crear trámite de PDE-5005 y consultar prevalidación. Debe quedar `prevalidacion_pendiente`. Restablecer SRI y repetir GET (el frontend de Saray lo hace cada 10 s); debe pasar a `prevalidado`. Para E2, PDB-2003 incluye multas y PDC-3007 impide emitir orden. Para idempotencia, enviar dos POST de pago de la misma orden y comparar el ID de recibo. La prueba directa de integración usa el puerto de trámites; las rutas ciudadanas completas dependen de que Pablo y Saray las publiquen.

## Decisiones y límites del prototipo

- Los importes de los fixtures son ficticios, algunos siguen el stub y otros se eligieron para los escenarios. No son valores oficiales. Para el caso "todo al día" se cobra únicamente la orden corriente; no se generan multas o bloqueos. La fuente SRI comienza operativa; E3 se activa desde el panel, tal como describe el guion.
- El contrato `ItemPrevalidacion.valorUsd` es `number` obligatorio: `-1` representa un importe desconocido, nunca una deuda negativa. Se excluye de totales y la orden queda bloqueada. Saray debe mostrar "Desconocido" en vez de `-1` cuando `estado === "sin_respuesta"`. Si se decide usar `null`, Saray debe ampliar el contrato.
- Se conserva la máquina de estados de Pablo: el bloqueo se regulariza en su módulo; la recuperación de fuente se dispara al consultar nuevamente `GET /prevalidar` (el sondeo del frontend pertenece a Saray). Si hay bloqueo conocido y una fuente sin respuesta, prevalece el bloqueo.
- La pasarela no conecta con bancos ni mueve dinero. Las notificaciones son registros persistidos en `pagos.avisos`; no envían mensajes reales. El opt-in se simula en el cuerpo de pago; no hay un servicio de consentimiento externo.
- Se aplica una restricción única por orden y por trámite, una transacción y bloqueo de fila para evitar cobros duplicados. El estado del trámite y el evento de auditoría se escriben a través de puertos de otros módulos, no dentro de la transacción local; no hay garantía de atomicidad distribuida. Repetir el pago recupera el estado si el recibo ya existe; la entrega de auditoría no tiene outbox en este prototipo.
- En el ZIP original el stub de identidad admite cualquier petición, el de trámites usa memoria y los puertos de auditoría/antifraude no aplican controles reales. No modificar dichos archivos; probar integración después de mergear los módulos reales. El panel no concede privilegios por sí mismo; los permisos se validan en la API mediante `identity.requireSession`.
- El documento asigna además una presentación de 8 a 10 diapositivas; no está incluida en este paquete de código.
- Se ejecutaron localmente las cinco pruebas de reglas con un transpilador TypeScript. No se ejecutó la integración contra PostgreSQL ni `pnpm check` porque el entorno de trabajo no tiene las dependencias del proyecto instaladas ni el entorno Docker preparado. Validar ambos antes del PR.

## Git

```powershell
git status --short
git add lib/pagos lib/externos app/api/pagos app/staff/pagos
git commit -m "pagos: implementar prevalidacion, ordenes y simuladores"
git fetch origin
git merge origin/main
pnpm check
git push -u origin feat/alexandert-pagos
```

Abrir el PR hacia `main`; solo Saray lo mergea. Si los contratos de integración evolucionaron, coordinar sus cambios con Saray.
