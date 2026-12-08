// Mismos nombres que el SRS del repo de investigación (ant-sistema/especificacion).
export const CODIGOS = {
  VALIDACION_INVALIDA: 400,
  NO_AUTENTICADO: 401,
  OTP_INVALIDO: 401,
  ACCESO_DENEGADO: 403,
  NO_TITULAR: 403,
  RECURSO_NO_ENCONTRADO: 404,
  TRANSICION_INVALIDA: 409,
  BLOQUEO_VIGENTE: 409,
  PREVALIDACION_PENDIENTE: 409,
  PAGO_NO_VERIFICADO: 409,
  CUPO_AGOTADO: 409,
  TURNO_DUPLICADO: 409,
  REPROGRAMACIONES_AGOTADAS: 409,
  TOKEN_INVALIDO_O_CONSUMIDO: 409,
  SEGREGACION_FUNCIONES_VIOLADA: 409,
  AUTOAPROBACION_PROHIBIDA: 409,
  LIMITE_TASA_EXCEDIDO: 429,
  ERROR_INTERNO: 500,
  FUENTE_SIN_RESPUESTA: 503,
  SUIT_NO_DISPONIBLE: 503,
  SERVICIO_NO_DISPONIBLE: 503,
} as const;
export type CodigoError = keyof typeof CODIGOS;

export interface CuerpoError {
  error: { codigo: CodigoError; mensaje: string };
}

export class ErrorDominio extends Error {
  constructor(
    public readonly codigo: CodigoError,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

export const apiError = (codigo: CodigoError, mensaje: string) =>
  Response.json({ error: { codigo, mensaje } } satisfies CuerpoError, {
    status: CODIGOS[codigo],
  });
