"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Gauge,
  QrCode,
  RefreshCw,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { type CuerpoError, type ResultadoRTV, SEDES } from "@/lib/contracts";
import type { AtencionRtvDto } from "@/lib/rtv/types";

class ErrorSolicitud extends Error {
  constructor(
    public readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

async function pedirJson<T>(ruta: string, init?: RequestInit): Promise<T> {
  const res = await fetch(ruta, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const cuerpo = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (cuerpo as CuerpoError | null)?.error;
    throw new ErrorSolicitud(err?.codigo ?? "ERROR_INTERNO", err?.mensaje ?? "Error inesperado");
  }
  return cuerpo as T;
}

interface DiaResponse {
  fecha: string;
  items: AtencionRtvDto[];
}

const ETIQUETA_ESTADO: Record<
  string,
  { texto: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  rtv_en_curso: { texto: "En revisión", variant: "secondary" },
  rtv_aprobada: { texto: "Aprobada", variant: "default" },
  rtv_condicionada: { texto: "Condicionada", variant: "outline" },
  rtv_rechazada: { texto: "Rechazada", variant: "destructive" },
};

const NOMBRE_SEDE = new Map(SEDES.map((s) => [s.id, s.nombre]));

function extraerError(err: unknown): { codigo?: string; mensaje: string } {
  if (err instanceof ErrorSolicitud) {
    return { codigo: err.codigo, mensaje: err.message };
  }
  return { mensaje: "No se pudo completar la operación" };
}

export default function StaffRtvPage() {
  const [fecha, setFecha] = useState<string>("");
  const [items, setItems] = useState<AtencionRtvDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<{ codigo?: string; mensaje: string } | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [ultimoResultado, setUltimoResultado] = useState<ResultadoRTV | null>(null);

  const [token, setToken] = useState("");
  const [placa, setPlaca] = useState("");
  const [sedeId, setSedeId] = useState(SEDES[0]?.id ?? "quito-norte");
  const [enviandoCheckin, setEnviandoCheckin] = useState(false);
  const [accionTurnoId, setAccionTurnoId] = useState<string | null>(null);

  const cargarDia = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await pedirJson<DiaResponse>("/api/rtv/dia");
      setFecha(data.fecha);
      setItems(data.items);
    } catch (err) {
      setError(extraerError(err));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    let cancelado = false;
    pedirJson<DiaResponse>("/api/rtv/dia")
      .then((data) => {
        if (cancelado) return;
        setFecha(data.fecha);
        setItems(data.items);
      })
      .catch((err) => {
        if (cancelado) return;
        setError(extraerError(err));
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });
    return () => {
      cancelado = true;
    };
  }, []);

  async function handleCheckin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setExito(null);
    setEnviandoCheckin(true);
    try {
      const creada = await pedirJson<AtencionRtvDto>("/api/rtv/checkin", {
        method: "POST",
        body: JSON.stringify({
          token: token.trim(),
          placa: placa.trim().toUpperCase(),
          sedeId,
        }),
      });
      setToken("");
      setPlaca("");
      setExito(`Check-in registrado para el turno ${creada.turnoId}. Trámite en revisión técnica.`);
      await cargarDia();
    } catch (err) {
      setError(extraerError(err));
    } finally {
      setEnviandoCheckin(false);
    }
  }

  async function handleRecibirResultado(turnoId: string) {
    setError(null);
    setExito(null);
    setAccionTurnoId(turnoId);
    try {
      const res = await pedirJson<ResultadoRTV>(`/api/rtv/${encodeURIComponent(turnoId)}/resultado`, {
        method: "POST",
      });
      setUltimoResultado(res);
      setExito(`Resultado recibido del equipo: ${res.resultado.toUpperCase()}.`);
      await cargarDia();
    } catch (err) {
      setError(extraerError(err));
    } finally {
      setAccionTurnoId(null);
    }
  }

  async function handleReRevision(turnoId: string) {
    setError(null);
    setExito(null);
    setAccionTurnoId(turnoId);
    try {
      await pedirJson<AtencionRtvDto>(`/api/rtv/${encodeURIComponent(turnoId)}/re-revision`, {
        method: "POST",
      });
      setExito(`Re-revisión gratuita iniciada para el turno ${turnoId}.`);
      await cargarDia();
    } catch (err) {
      setError(extraerError(err));
    } finally {
      setAccionTurnoId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Centro de Revisión Técnica (RTV)</h1>
          <p className="text-sm text-muted-foreground">
            Check-in por QR de un solo uso, lectura directa desde equipos y re-revisión sin nuevo pago.
            {fecha ? ` Fecha operativa: ${fecha}.` : ""}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void cargarDia()} disabled={cargando}>
          <RefreshCw className="mr-2 size-4" />
          Actualizar
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>{error.codigo ?? "Error"}</AlertTitle>
          <AlertDescription>{error.mensaje}</AlertDescription>
        </Alert>
      )}

      {exito && (
        <Alert>
          <CheckCircle2 className="size-4" />
          <AlertTitle>Operación registrada</AlertTitle>
          <AlertDescription>{exito}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <QrCode className="size-4" />
            Check-in de turno RTV
          </CardTitle>
          <CardDescription>
            Escanea o pega el token QR del ciudadano y verifica la placa física del vehículo.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCheckin} className="grid gap-4 md:grid-cols-4 md:items-start">
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="rtv-token">Token QR</Label>
              <Input
                id="rtv-token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Pega el token firmado del turno"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rtv-placa">Placa verificada</Label>
              <Input
                id="rtv-placa"
                value={placa}
                onChange={(e) => setPlaca(e.target.value.toUpperCase())}
                placeholder="PDA-1005"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rtv-sede">Sede</Label>
              <Select value={sedeId} onValueChange={(v) => v && setSedeId(v)}>
                <SelectTrigger id="rtv-sede" className="w-full">
                  <SelectValue>{NOMBRE_SEDE.get(sedeId) ?? sedeId}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {SEDES.map((sede) => (
                    <SelectItem key={sede.id} value={sede.id}>
                      {sede.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="md:col-span-4">
              <Button type="submit" disabled={enviandoCheckin}>
                {enviandoCheckin ? "Validando QR..." : "Registrar check-in RTV"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {ultimoResultado && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              {ultimoResultado.resultado === "aprobada" ? (
                <CheckCircle2 className="size-4 text-emerald-600" />
              ) : ultimoResultado.resultado === "condicionada" ? (
                <AlertTriangle className="size-4 text-amber-600" />
              ) : (
                <XCircle className="size-4 text-destructive" />
              )}
              Último informe de equipos · Trámite {ultimoResultado.tramiteId}
            </CardTitle>
            <CardDescription>
              Turno {ultimoResultado.turnoId} · Resultado automático sin digitación:{" "}
              <span className="font-medium uppercase">{ultimoResultado.resultado}</span>
              {ultimoResultado.reRevision ? " (Re-revisión)" : ""}
            </CardDescription>
          </CardHeader>
          {ultimoResultado.defectos.length > 0 && (
            <CardContent>
              <p className="mb-2 text-sm font-medium">Defectos reportados por la línea RTV:</p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {ultimoResultado.defectos.map((defecto) => (
                  <li key={defecto}>{defecto}</li>
                ))}
              </ul>
            </CardContent>
          )}
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Atenciones RTV del día</CardTitle>
          <CardDescription>
            El resultado proviene del simulador de equipos de línea (sin digitación manual).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {cargando ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : items.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No hay atenciones RTV registradas para hoy.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Turno</TableHead>
                  <TableHead>Trámite</TableHead>
                  <TableHead>Placa</TableHead>
                  <TableHead>Sede</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Defectos</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const badge = ETIQUETA_ESTADO[item.estado] ?? {
                    texto: item.estado,
                    variant: "secondary" as const,
                  };
                  const ocupado = accionTurnoId === item.turnoId;
                  return (
                    <TableRow key={item.turnoId}>
                      <TableCell className="font-mono text-xs">{item.turnoId}</TableCell>
                      <TableCell className="font-mono text-xs">{item.tramiteId}</TableCell>
                      <TableCell className="font-medium">{item.placa}</TableCell>
                      <TableCell>{NOMBRE_SEDE.get(item.sedeId) ?? item.sedeId}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <Badge variant={badge.variant}>{badge.texto}</Badge>
                          {item.reRevision && <Badge variant="secondary">Re-revisión</Badge>}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-xs whitespace-normal text-xs text-muted-foreground">
                        {item.defectos.length > 0 ? item.defectos.join(" · ") : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          {item.estado === "rtv_en_curso" && (
                            <Button
                              size="sm"
                              onClick={() => void handleRecibirResultado(item.turnoId)}
                              disabled={ocupado}
                            >
                              <Gauge className="mr-1.5 size-3.5" />
                              {ocupado ? "Leyendo..." : "Recibir resultado"}
                            </Button>
                          )}
                          {item.estado === "rtv_condicionada" && item.reRevisionesUsadas < 1 && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleReRevision(item.turnoId)}
                              disabled={ocupado}
                            >
                              <RotateCcw className="mr-1.5 size-3.5" />
                              {ocupado ? "Iniciando..." : "Re-revisión gratis"}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
