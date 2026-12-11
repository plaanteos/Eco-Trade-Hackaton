# Informe de cambios y correcciones – EcoTrade

Este documento resume el desarrollo del nuevo actor **Centro de Acopio** y la corrección de la emisión de recibos en **Solana**, junto con los errores encontrados y cómo se resolvieron.

---

## 1. Nuevo actor: Centro de Acopio

### 1.1 Requerimiento
Agregar un tercer actor, además de Usuario y Operador, con:
- Panel propio para crear y configurar sus centros de acopio.
- Credenciales (correo y contraseña) creadas directamente en la base de datos, con las que inicia sesión.

### 1.2 Implementación

| Área | Cambio |
|---|---|
| Base de datos | Nuevo rol `'Centro de Acopio'` en `profiles`. Columna `owner_id` en `collection_points`. Función `is_acopio()`. Políticas RLS para que cada centro gestione solo sus puntos (`supabase/acopio_role.sql`, `supabase/schema.sql`). |
| Tipos | `UserRole` incluye `'Centro de Acopio'` (`types.ts`). |
| Acceso a datos | `src/lib/acopio.ts`: listar, crear, editar y eliminar centros propios. |
| Panel | `src/app/pages/AcopioPanel.tsx`, ruta `/acopio`: alta, edición, activar/desactivar y eliminación de centros (nombre, dirección, horario, materiales, instrucciones, límites). |
| Navegación | `Root.tsx`: el Centro de Acopio ve solo "Mis Centros" y se redirige siempre a `/acopio`; los demás roles no pueden entrar a esa ruta. |
| Login | `Login.tsx`: tres botones (Google, operador, punto de acopio). Operador conserva sus credenciales de demo. La redirección tras el login depende del rol real del perfil. |
| Horarios | Selector con los 7 días siempre visible, con horas de apertura y cierre cada 30 min. Valida que haya al menos un día y que el cierre sea posterior a la apertura. Se guarda como texto (`Lunes 08:00–18:00 \| Martes 09:00–14:00`). |

### 1.3 Errores encontrados y solución

| # | Error | Causa | Solución |
|---|---|---|---|
| 1 | El usuario de acopio entraba al dashboard de **Usuario** (el encabezado decía "USUARIO"). | El perfil en Supabase tenía el rol por defecto `Usuario`. El `UPDATE` de rol no se aplicó: faltaba actualizar la restricción `CHECK` y el correo usado no coincidía. | Actualizar la restricción de `profiles.role` y ejecutar `UPDATE ... WHERE email ILIKE 'acopiosanvicente%'`. Verificar con un `SELECT`. |
| 2 | `column collection_points.owner_id does not exist`. | La migración no se había ejecutado en la base. | Ejecutar `ALTER TABLE ... ADD COLUMN owner_id` y su índice. |
| 3 | `new row violates row-level security policy for table "collection_points"`. | Faltaban las políticas RLS del Centro de Acopio, por lo que el `INSERT` era rechazado. | Crear `is_acopio()` y las políticas de SELECT, INSERT, UPDATE y DELETE basadas en `owner_id = auth.uid()`. |
| 4 | Campo de horario de texto libre, propenso a errores de formato. | Diseño inicial. | Reemplazado por el selector de días y horas. |

**Lección:** los cambios de código dependían de migraciones SQL manuales. Conviene ejecutar `acopio_role.sql` completo y verificar rol, columna y políticas antes de probar la interfaz.

---

## 2. Corrección de la emisión de recibos en Solana

### 2.1 Síntoma
Al pulsar **"Aprobar y emitir en Solana"** como operador, la aplicación mostraba `FUNCTION_INVOCATION_FAILED`.

### 2.2 Diagnóstico y correcciones (en orden)

| # | Error (log de Vercel) | Causa | Solución |
|---|---|---|---|
| 1 | `ERR_MODULE_NOT_FOUND: Cannot find module '/var/task/shared/emit-solana-handler'` | El paquete es ESM (`"type": "module"`) y el import relativo no tenía extensión. Además, el handler vivía en `shared/`, fuera de la carpeta desplegada. | Añadir la extensión `.js` al import. |
| 2 | Persistía el error aunque estaba activada la opción de incluir archivos fuera del Root Directory. | Vercel no empaquetaba `shared/` con la función. | Mover el handler a `EcoTradeApp/api/_lib/emit-solana-handler.ts` y importarlo desde `./_lib/emit-solana-handler.js`. |
| 3 | `Cannot find module '@solana/web3.js'` | Con el handler en `shared/`, Node buscaba las dependencias donde no están instaladas. | Resuelto por el movimiento anterior: desde `EcoTradeApp/api/_lib/` las dependencias de `EcoTradeApp/package.json` sí se resuelven. |
| 4 | `Simulation failed. Message: Transaction simulation failed. Logs: []` | La función ya ejecutaba, pero Solana rechazaba la transacción. Causa más probable: la wallet del operador (que paga la comisión) no tiene SOL en la red configurada, o hay desajuste entre `SOLANA_NETWORK` y el RPC. | El handler ahora verifica el saldo antes de enviar también en `mainnet-beta`, con un mínimo de 1.000.000 lamports (configurable con `SOLANA_MIN_BALANCE_LAMPORTS`). Si falta saldo, el error indica la dirección de la wallet y su balance. |

### 2.3 Acción pendiente fuera del código
- Fondear con SOL la wallet del operador (unos 0,01 SOL bastan en mainnet; cada emisión cuesta unos 0,000005 SOL).
- Confirmar que `SOLANA_NETWORK` en Vercel coincide con la red donde se fondeó.

### 2.4 Estado
Los errores 1 a 3 quedaron resueltos y desplegados. El error 4 queda con diagnóstico claro y depende del saldo de la wallet; la emisión completa de punta a punta no se verificó en esta sesión.

---

## 3. Archivos modificados o creados

- `supabase/acopio_role.sql` (nuevo), `supabase/schema.sql`
- `Sesión de Reciclaje EcoTrade/src/app/types.ts`
- `Sesión de Reciclaje EcoTrade/src/lib/acopio.ts` (nuevo)
- `Sesión de Reciclaje EcoTrade/src/app/pages/AcopioPanel.tsx` (nuevo)
- `Sesión de Reciclaje EcoTrade/src/app/pages/Login.tsx`, `Root.tsx`, `src/app/routes.ts`
- `EcoTradeApp/api/emit-solana.ts`
- `EcoTradeApp/api/_lib/emit-solana-handler.ts` (movido desde `shared/`)
