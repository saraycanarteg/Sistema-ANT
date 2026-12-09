export interface AtencionRtvDto {
  turnoId: string;
  tramiteId: string;
  placa: string;
  sedeId: string;
  fecha: string;
  estado: string;
  resultado: "aprobada" | "condicionada" | "rechazada" | null;
  defectos: string[];
  operadorId: string;
  reRevision: boolean;
  reRevisionesUsadas: number;
  en: string;
}
