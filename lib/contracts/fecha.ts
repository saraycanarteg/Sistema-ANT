// Todos usan hoy() en vez de new Date(): DEMO_FECHA fija el día del sistema para la demo
// y conserva la hora real. En el navegador se usa NEXT_PUBLIC_DEMO_FECHA (mismo valor).
export function hoy(): Date {
  const real = new Date();
  if (process.env.ANT_ENTORNO === "produccion" &&
      (process.env.DEMO_FECHA || process.env.NEXT_PUBLIC_DEMO_FECHA)) {
    throw new Error("DEMO_FECHA no está permitido en producción");
  }
  const demo = process.env.DEMO_FECHA || process.env.NEXT_PUBLIC_DEMO_FECHA;
  if (!demo) return real;
  const [anio, mes, dia] = demo.split("-").map(Number);
  return new Date(anio, mes - 1, dia, real.getHours(), real.getMinutes(), real.getSeconds());
}

export const fechaISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const hoyISO = () => fechaISO(hoy());
