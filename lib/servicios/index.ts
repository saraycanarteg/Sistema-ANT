// Infraestructura de servicios (dueña: Saray). Cada módulo envuelve su puerto con conectar().
export { conectar, estadoCola } from "./conectar";
export { esLocal, ETIQUETA_SERVICIO, type Modulo, type NombreServicio, servicioActual, SERVICIOS, urlDe } from "./mapa";
