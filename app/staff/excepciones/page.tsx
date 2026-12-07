"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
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
import { Textarea } from "@/components/ui/textarea";
import {
  type CuerpoError,
  type Excepcion,
  type Sesion,
  TIPOS_EXCEPCION,
  type TipoExcepcion,
} from "@/lib/contracts";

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

interface ListaExcepcionesResponse {
  items: Excepcion[];
}

const ETIQUETA_TIPO: Record<TipoExcepcion, string> = {
  anulacion_matricula: "Anulación de matrícula",
  reapertura_cupos: "Reapertura de cupos",
  atencion_fuera_horario: "Atención fuera de horario",
};

const ETIQUETA_ESTADO: Record<
  Excepcion["estado"],
  { texto: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  pendiente: { texto: "Pendiente", variant: "outline" },
  aprobada: { texto: "Aprobada (2/2)", variant: "default" },
  rechazada: { texto: "Rechazada", variant: "destructive" },
  vencida: { texto: "Vencida", variant: "secondary" },
};

function extraerError(err: unknown): { codigo?: string; mensaje: string } {
  if (err instanceof ErrorSolicitud) {
    return { codigo: err.codigo, mensaje: err.message };
  }
  return { mensaje: "No se pudo completar la operación" };
}

export default function StaffExcepcionesPage() {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [items, setItems] = useState<Excepcion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<{ codigo?: string; mensaje: string } | null>(null);
  const [exito, setExito] = useState<string | null>(null);

  const [tipo, setTipo] = useState<TipoExcepcion>("anulacion_matricula");
  const [tramiteId, setTramiteId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await pedirJson<ListaExcepcionesResponse>("/api/excepciones");
      setItems(data.items);
    } catch (err) {
      setError(extraerError(err));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    let cancelado = false;
    Promise.all([
      pedirJson<Sesion>("/api/auth/me"),
      pedirJson<ListaExcepcionesResponse>("/api/excepciones"),
    ])
      .then(([me, lista]) => {
        if (cancelado) return;
        setSesion(me);
        setItems(lista.items);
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

  const esSupervisor = sesion?.roles.includes("supervisor") ?? false;
  const puedeSolicitar =
    sesion?.roles.some((r) => r === "rtv" || r === "ventanilla" || r === "supervisor") ?? false;

  async function handleCrear(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setExito(null);
    setEnviando(true);
    try {
      const creada = await pedirJson<Excepcion>("/api/excepciones", {
        method: "POST",
        body: JSON.stringify({
          tipo,
          tramiteId: tramiteId.trim() ? tramiteId.trim() : null,
          motivo: motivo.trim(),
        }),
      });
      setTramiteId("");
      setMotivo("");
      setExito(
        `Ticket ${creada.id.slice(0, 8)} creado. Requiere aprobación de 2 supervisores distintos del solicitante (vence en 24 h).`,
      );
      await recargar();
    } catch (err) {
      setError(extraerError(err));
    } finally {
      setEnviando(false);
    }
  }

  async function handleResolver(id: string, decision: "aprobar" | "rechazar") {
    setError(null);
    setExito(null);
    setProcesandoId(id);
    try {
      const actualizada = await pedirJson<Excepcion>(`/api/excepciones/${encodeURIComponent(id)}/aprobar`, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      if (decision === "rechazar") {
        setExito(`Excepción ${id.slice(0, 8)} rechazada.`);
      } else if (actualizada.estado === "aprobada") {
        setExito(`Excepción ${id.slice(0, 8)} aprobada con doble firma (2/2).`);
      } else {
        setExito(
          `Primera aprobación registrada (${actualizada.aprobadores.length}/2). Falta un segundo supervisor distinto.`,
        );
      }
      await recargar();
    } catch (err) {
      setError(extraerError(err));
    } finally {
      setProcesandoId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Excepciones controladas</h1>
          <p className="text-sm text-muted-foreground">
            Reemplazan los turnos manuales: exigen ticket con motivo, vigencia de 24 horas y doble
            aprobación de supervisores distintos del solicitante.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {sesion && (
            <Badge variant="secondary">
              {sesion.nombre} ({sesion.roles.join(", ")})
            </Badge>
          )}
          <Button variant="outline" size="sm" onClick={() => void recargar()} disabled={cargando}>
            <RefreshCw className="mr-2 size-4" />
            Actualizar
          </Button>
        </div>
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

      {puedeSolicitar && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PlusCircle className="size-4" />
              Nueva solicitud de excepción
            </CardTitle>
            <CardDescription>
              Toda solicitud queda registrada en la bitácora y no puede ser autoaprobada.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCrear} className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exc-tipo">Tipo de excepción</Label>
                <Select value={tipo} onValueChange={(v) => v && setTipo(v as TipoExcepcion)}>
                  <SelectTrigger id="exc-tipo" className="w-full">
                    <SelectValue>{ETIQUETA_TIPO[tipo]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_EXCEPCION.map((t) => (
                      <SelectItem key={t} value={t}>
                        {ETIQUETA_TIPO[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exc-tramite">ID de trámite (opcional)</Label>
                <Input
                  id="exc-tramite"
                  value={tramiteId}
                  onChange={(e) => setTramiteId(e.target.value)}
                  placeholder="Ej. tramite-1"
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="exc-motivo">Motivo justificado (mínimo 10 caracteres)</Label>
                <Textarea
                  id="exc-motivo"
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Describe la causa operativa o documental que justifica la excepción..."
                  minLength={10}
                  required
                />
              </div>

              <div className="md:col-span-2">
                <Button type="submit" disabled={enviando}>
                  {enviando ? "Registrando..." : "Crear ticket de excepción"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="size-4" />
            Tickets registrados
          </CardTitle>
          <CardDescription>
            Cada aprobación exige rol supervisor distinto al solicitante y al primer aprobador.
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
              No hay excepciones registradas todavía.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ticket</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Trámite</TableHead>
                  <TableHead>Motivo</TableHead>
                  <TableHead>Solicitante</TableHead>
                  <TableHead>Aprobaciones</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Vence</TableHead>
                  {esSupervisor && <TableHead className="text-right">Acciones</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const badge = ETIQUETA_ESTADO[item.estado];
                  const ocupado = procesandoId === item.id;
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-xs">{item.id.slice(0, 8)}</TableCell>
                      <TableCell>{ETIQUETA_TIPO[item.tipo]}</TableCell>
                      <TableCell className="font-mono text-xs">{item.tramiteId ?? "—"}</TableCell>
                      <TableCell className="max-w-xs whitespace-normal text-xs">
                        {item.motivo}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{item.solicitanteId}</TableCell>
                      <TableCell className="text-xs">
                        <span className="font-medium">{item.aprobadores.length}/2</span>
                        {item.aprobadores.length > 0 && (
                          <span className="ml-1 text-muted-foreground">
                            ({item.aprobadores.join(", ")})
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={badge.variant}>{badge.texto}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {item.venceEn.slice(0, 16).replace("T", " ")}
                      </TableCell>
                      {esSupervisor && (
                        <TableCell className="text-right">
                          {item.estado === "pendiente" && (
                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                onClick={() => void handleResolver(item.id, "aprobar")}
                                disabled={ocupado}
                              >
                                <CheckCircle2 className="mr-1 size-3.5" />
                                Aprobar
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void handleResolver(item.id, "rechazar")}
                                disabled={ocupado}
                              >
                                <XCircle className="mr-1 size-3.5" />
                                Rechazar
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      )}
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
