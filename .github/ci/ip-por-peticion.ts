// Solo CI: cada petición del verificador de rutas sale con otra IP (rango TEST-NET-2), para
// que la regla antifraude de 5 por minuto por IP no frene la batería. La app debe correr
// con TRUSTED_PROXY=1 para leer X-Forwarded-For.
const original = globalThis.fetch;
let n = 0;

globalThis.fetch = (input, init = {}) => {
  n += 1;
  const headers = new Headers(init.headers);
  headers.set("x-forwarded-for", `198.51.100.${(n % 250) + 1}`);
  return original(input, { ...init, headers });
};
