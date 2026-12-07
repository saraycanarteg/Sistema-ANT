-- La bitácora es de solo inserción: la base rechaza cualquier cambio o borrado,
-- aunque venga de código con errores o de alguien con acceso a la aplicación.
-- Idempotente: se puede ejecutar varias veces (pnpm db:push lo corre siempre).

-- Calla los NOTICE de "DROP TRIGGER IF EXISTS" en una base nueva (solo esta sesión).
SET client_min_messages = warning;

CREATE OR REPLACE FUNCTION auditoria.rechazar_modificacion() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'auditoria.eventos es de solo inserción: % rechazado', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

-- Fila por fila: UPDATE y DELETE.
DROP TRIGGER IF EXISTS eventos_sin_update_delete ON auditoria.eventos;
CREATE TRIGGER eventos_sin_update_delete
  BEFORE UPDATE OR DELETE ON auditoria.eventos
  FOR EACH ROW EXECUTE FUNCTION auditoria.rechazar_modificacion();

-- TRUNCATE no dispara triggers de fila: necesita su propio trigger de sentencia.
DROP TRIGGER IF EXISTS eventos_sin_truncate ON auditoria.eventos;
CREATE TRIGGER eventos_sin_truncate
  BEFORE TRUNCATE ON auditoria.eventos
  FOR EACH STATEMENT EXECUTE FUNCTION auditoria.rechazar_modificacion();
