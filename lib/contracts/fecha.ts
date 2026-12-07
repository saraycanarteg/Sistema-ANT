// Todos usan hoy() en vez de new Date(): DEMO_FECHA fija el día del sistema para la demo
// y conserva la hora real. Solo en el servidor.
export function hoy(): Date {
  const real = new Date();
  const demo = process.env.DEMO_FECHA;
  if (!demo) return real;
  const [anio, mes, dia] = demo.split("-").map(Number);
  return new Date(anio, mes - 1, dia, real.getHours(), real.getMinutes(), real.getSeconds());
}

export const fechaISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const hoyISO = () => fechaISO(hoy());
