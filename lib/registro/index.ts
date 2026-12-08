import { VEHICULOS } from "@/lib/contracts/seed";
import { Vehiculo, type PuertoRegistro } from "@/lib/contracts";
import { conectar } from "@/lib/servicios";

// STUB de Fase 0 (dueño: Pablo): lee los vehículos del seed común.
export const registro: PuertoRegistro = conectar("registro", {
  async validarTitularidad(placa, cedula) {
    const v = VEHICULOS.find((x) => x.placa === placa);
    if (!v) return { ok: false, relacion: null };
    if (v.propietarioId === cedula) return { ok: true, relacion: "propietario" };
    if (v.representanteCedula === cedula) return { ok: true, relacion: "representante" };
    return { ok: false, relacion: null };
  },
  async vehiculo(placa) {
    const v = VEHICULOS.find((x) => x.placa === placa);
    if (!v) return null;
    return Vehiculo.parse(v); // Zod descarta los campos de demo (caso, escenario)
  },
  async listarDelDia() {
    return [];
  },
});
