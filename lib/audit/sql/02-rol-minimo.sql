-- Plan de seguridad P0.2: permisos mínimos sobre el esquema auditoria.
--
-- auditoria_escritor es un rol de GRUPO (sin login). El rol con el que se conecte la app
-- en producción lo recibe con:  GRANT auditoria_escritor TO <rol_de_la_app>;
-- Ese rol de la app NO debe ser dueño de las tablas: solo el dueño puede ejecutar
-- ALTER TABLE ... DISABLE TRIGGER, y así la bitácora deja de poder alterarse desde la app
-- (lo que hoy muestra la demo de alteración, que corre con el dueño).
--
-- Se puede ejecutar más de una vez: crea el rol si falta y rehace los permisos desde cero.
SET client_min_messages = warning;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'auditoria_escritor') THEN
    CREATE ROLE auditoria_escritor NOLOGIN;
  END IF;
END
$$;

REVOKE ALL ON ALL TABLES IN SCHEMA auditoria FROM auditoria_escritor;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA auditoria FROM auditoria_escritor;
REVOKE ALL ON SCHEMA auditoria FROM auditoria_escritor;

GRANT USAGE ON SCHEMA auditoria TO auditoria_escritor;

-- Bitácora: solo agregar y leer. Sin UPDATE, DELETE ni TRUNCATE (además de los triggers).
GRANT SELECT, INSERT ON auditoria.eventos TO auditoria_escritor;

-- Bóveda: se borra solo por una eliminación LOPDP atendida (art. 15). Nunca se edita.
GRANT SELECT, INSERT, DELETE ON auditoria.boveda TO auditoria_escritor;

-- Antifraude: el intento bloqueado se marca (UPDATE) y la eliminación LOPDP lo borra.
GRANT SELECT, INSERT, UPDATE, DELETE ON auditoria.intentos TO auditoria_escritor;
GRANT USAGE ON SEQUENCE auditoria.intentos_id_seq TO auditoria_escritor;
GRANT SELECT, INSERT, UPDATE ON auditoria.alertas TO auditoria_escritor;

-- LOPDP y seguimiento de la conciliación.
GRANT SELECT, INSERT, UPDATE ON auditoria.solicitudes_derechos TO auditoria_escritor;
GRANT SELECT, INSERT, UPDATE, DELETE ON auditoria.anulaciones_conciliacion TO auditoria_escritor;
