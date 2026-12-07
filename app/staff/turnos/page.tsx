"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SEDES, hoyISO, type Turno } from "@/lib/contracts";

async function pedir<T>(ruta: string): Promise<T> {
  const res = await fetch(ruta);
  const datos = await res.json().catch(() => null);
  if (!res.ok) {
    const mensaje = (datos as { error?: { mensaje?: string } } | null)?.error?.mensaje;
    throw new Error(mensaje ?? "No se pudo cargar la información");
  }
  return datos as T;
}

interface FilaTablero {
  sedeId: string;
  sede: string;
  servicio: Turno["servicio"];
  capacidadHoy: number;
  capacidadFranja: number;
  libresHoy: number;
  esperaMin: number;
  proximoLibre: string | null;
}

interface Tablero {
  filas: FilaTablero[];
  actualizadoEn: string;
}

interface TurnoDelDia {
  turnoId: string;
  tramiteId: string;
  placa: string;
  sedeId: string;
  servicio: Turno["servicio"];
  fecha: string;
  hora: string;
  estado: Turno["estado"];
  reprogramaciones: number;
}

const ETIQUETA_SERVICIO: Record<Turno["servicio"], string> = {
  rtv: "Revisión técnica",
  ventanilla: "Ventanilla",
};

const ETIQUETA_ESTADO: Record<Turno["estado"], string> = {
  vigente: "Vigente",
  cancelado: "Cancelado",
  consumido: "Atendido",
};

const VARIANTE_ESTADO: Record<Turno["estado"], "default" | "secondary" | "outline"> = {
  vigente: "default",
  cancelado: "outline",
  consumido: "secondary",
};

const nombreSede = (id: string) => SEDES.find((sede) => sede.id === id)?.nombre ?? id;

function EditorCapacidad({
  fila,
  fecha,
  onGuardado,
}: {
  fila: FilaTablero;
  fecha: string;
  onGuardado: () => void;
}) {
  const [valor, setValor] = useState(String(fila.capacidadFranja));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch("/api/turnos/capacidad", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sedeId: fila.sedeId,
          fecha,
          servicio: fila.servicio,
          capacidad: Number(valor),
        }),
      });
      const datos = await res.json().catch(() => null);
      if (!res.ok) {
        const mensaje = (datos as { error?: { mensaje?: string } } | null)?.error?.mensaje;
        throw new Error(mensaje ?? "No se pudo actualizar la capacidad");
      }
      onGuardado();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo actualizar la capacidad");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form
      className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <label className="text-xs text-muted-foreground" htmlFor={`cap-${fila.sedeId}-${fila.servicio}`}>
        Capacidad por franja
      </label>
      <input
        id={`cap-${fila.sedeId}-${fila.servicio}`}
        type="number"
        min={1}
        max={500}
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        className="h-8 w-20 rounded border bg-background px-2 text-sm tabular-nums"
      />
      <Button type="submit" size="sm" variant="outline" disabled={guardando}>
        {guardando ? "Guardando…" : "Guardar"}
      </Button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </form>
  );
}

export default function TurnosYSedes() {
  const [tablero, setTablero] = useState<Tablero | null>(null);
  const [dia, setDia] = useState<{ fecha: string; items: TurnoDelDia[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [resumen, turnos] = await Promise.all([
        pedir<Tablero>("/api/turnos/tablero"),
        pedir<{ fecha: string; items: TurnoDelDia[] }>("/api/turnos/del-dia"),
      ]);
      setTablero(resumen);
      setDia(turnos);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar la información de turnos");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    let activo = true;

    const iniciar = async () => {
      try {
        const [resumen, turnos] = await Promise.all([
          pedir<Tablero>("/api/turnos/tablero"),
          pedir<{ fecha: string; items: TurnoDelDia[] }>("/api/turnos/del-dia"),
        ]);
        if (!activo) return;
        setTablero(resumen);
        setDia(turnos);
      } catch (e) {
        if (!activo) return;
        setError(e instanceof Error ? e.message : "No se pudo cargar la información de turnos");
      } finally {
        if (activo) setCargando(false);
      }
    };

    void iniciar();
    return () => {
      activo = false;
    };
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Turnos y sedes</h1>
          <p className="text-sm text-muted-foreground">
            Cupos del día, lista de espera y turnos registrados en cada sede.
          </p>
        </div>
        <Button variant="outline" onClick={() => void cargar()} disabled={cargando}>
          <RefreshCw aria-hidden />
          Actualizar
        </Button>
      </div>

      {error && (
        <Card className="ring-destructive/40">
          <CardContent className="text-sm text-destructive">{error}</CardContent>
        </Card>
      )}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {tablero?.filas.map((fila) => (
          <Card key={`${fila.sedeId}-${fila.servicio}`} size="sm">
            <CardHeader>
              <CardTitle>{fila.sede}</CardTitle>
              <CardDescription>{ETIQUETA_SERVICIO[fila.servicio]}</CardDescription>
            </CardHeader>
            <CardContent className="text-sm">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <p className="text-muted-foreground">Cupos</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {fila.libresHoy}/{fila.capacidadHoy}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Espera</p>
                  <p className="text-lg font-semibold tabular-nums">{fila.esperaMin} min</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Próximo</p>
                  <p className="text-lg font-semibold tabular-nums">{fila.proximoLibre ?? "—"}</p>
                </div>
              </div>
              <EditorCapacidad
                fila={fila}
                fecha={dia?.fecha ?? hoyISO()}
                onGuardado={() => void cargar()}
              />
            </CardContent>
          </Card>
        ))}
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Turnos de hoy</CardTitle>
          <CardDescription>
            {dia ? `Fecha ${dia.fecha}` : "Cargando la fecha del sistema…"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {cargando && !dia ? (
            <p className="text-sm text-muted-foreground">Cargando turnos…</p>
          ) : dia && dia.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">Todavía no hay turnos reservados para hoy.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Hora</TableHead>
                  <TableHead>Sede</TableHead>
                  <TableHead>Servicio</TableHead>
                  <TableHead>Trámite</TableHead>
                  <TableHead>Placa</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Reprogramaciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dia?.items.map((turno) => (
                  <TableRow key={turno.turnoId}>
                    <TableCell className="font-mono tabular-nums">{turno.hora}</TableCell>
                    <TableCell>{nombreSede(turno.sedeId)}</TableCell>
                    <TableCell>{ETIQUETA_SERVICIO[turno.servicio]}</TableCell>
                    <TableCell className="font-mono text-xs">{turno.tramiteId}</TableCell>
                    <TableCell className="font-mono">{turno.placa}</TableCell>
                    <TableCell>
                      <Badge variant={VARIANTE_ESTADO[turno.estado]}>
                        {ETIQUETA_ESTADO[turno.estado]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{turno.reprogramaciones}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
