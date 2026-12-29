/**
 * Mensajes de error centralizados para la capa de aplicación.
 * Se usan en handlers, services, y lógica de negocio.
 */

export const APPLICATION_ERROR_MESSAGES = {
  // ================ GENERIC ================
  RESOURCE_NOT_FOUND: 'El recurso solicitado no existe',
  UNAUTHORIZED: 'No autorizado',
  FORBIDDEN: 'Acceso prohibido',
  INVALID_FORMAT: 'Invalid format',
  INVALID_DATA: 'Invalid data',

  // ================ AUTH ================
  INVALID_CREDENTIALS: 'Correo electrónico o contraseña inválidos.',
  USER_INACTIVE: 'La cuenta de usuario se encuentra inactiva.',
  USER_ALREADY_EXISTS: (email: string) => `Ya existe un usuario registrado con el correo ${email}.`,
  USER_NOT_FOUND: 'El usuario solicitado no existe.',
  SESSION_REQUIRED: 'Se requiere una sesión autenticada válida.',
  INSUFFICIENT_ROLE: 'No tienes permisos suficientes para ejecutar esta operación.',
  CORPORATE_ACCOUNT_MUST_BE_PRECREATED:
    'Las cuentas corporativas del almacén deben ser habilitadas previamente por Administración.',
  OAUTH_PROVIDER_NOT_CONFIGURED: (provider: string) =>
    `El inicio de sesión con ${provider} aún no está configurado en este entorno.`,
  OAUTH_INVALID_CALLBACK: 'No se pudo validar la respuesta del proveedor de autenticación.',

  // ================ WAREHOUSES ================
  WAREHOUSE_ALREADY_EXISTS: (code: string) =>
    `Ya existe un almacén registrado con el código ${code}.`,
  WAREHOUSE_NOT_FOUND: 'El almacén solicitado no existe.',

  // ================ PORTS ================
  PORT_ALREADY_EXISTS: (code: string) => `Ya existe un puerto registrado con el código ${code}.`,
  PORT_NOT_FOUND: 'El puerto solicitado no existe.',

  // ================ EXPEDIENTES ================
  EXPEDIENTE_NOT_FOUND: 'El expediente solicitado no existe.',
  EXPEDIENTE_MASTER_BL_ALREADY_EXISTS: (masterBl: string) =>
    `Ya existe un expediente registrado en este almacén con el Master BL ${masterBl}.`,
  EXPEDIENTE_HOUSE_BL_ONLY_FOR_CONSOLIDATED:
    'Solo se pueden adjuntar House BL a expedientes de tipo de carga consolidada.',
  EXPEDIENTE_HOUSE_BL_ALREADY_EXISTS: (houseBl: string) =>
    `El House BL ${houseBl} ya está registrado en este expediente.`,
  EXPEDIENTE_CANNOT_REGISTER_SENIAT_IN_STATE:
    'El expediente no se encuentra en un estado válido para registrar el número de trámite SENIAT.',
  EXPEDIENTE_WAREHOUSE_REQUIRED:
    'Debe indicar el almacén operativo (warehouseId) para gestionar expedientes.',

  // ================ CONTAINERS ================
  CONTAINER_NOT_FOUND: 'El contenedor solicitado no existe.',
  CONTAINER_ALREADY_IN_EXPEDIENTE: (siglas: string) =>
    `El contenedor ${siglas} ya está registrado en este expediente.`,
  CONTAINER_ALREADY_RECEIVED: (siglas: string) =>
    `El contenedor ${siglas} ya fue ingresado a patio o se encuentra en un estado que no admite recepción.`,
  CONTAINER_IN_LEGAL_ABANDONMENT: (siglas: string) =>
    `El contenedor ${siglas} está en Abandono Legal (>35 días) y no admite esta operación.`,
  CONTAINER_MUST_BE_IN_YARD_FOR_SIDUNEA:
    'El contenedor debe haber ingresado a patio antes de registrar la relocalización SIDUNEA.',
  CONTAINER_SIDUNEA_REQUIRED_FOR_EXIT:
    'No se puede emitir el Pase de Salida sin relocalización SIDUNEA previa.',
  CONTAINER_PAYMENT_REQUIRED_FOR_EXIT:
    'No se puede emitir el Pase de Salida sin confirmar el pago saldado de la preliquidación.',
  CONTAINER_MUST_BE_RELEASED_FOR_WITHDRAWAL:
    'El contenedor debe contar con Pase de Salida emitido (estatus Liberado) antes de registrar su retiro definitivo.',
  CONTAINER_CANNOT_CANCEL_IN_STATE:
    'No se puede anular un contenedor que ya fue retirado o anulado.',

  // ================ HAULAGES ================
  HAULAGE_NOT_FOUND: 'El acarreo solicitado no existe.',
  HAULAGE_ALREADY_EXISTS_FOR_CONTAINER:
    'Este contenedor ya tiene un acarreo registrado en el sistema.',
  HAULAGE_INVALID_MILESTONE_TRANSITION: (current: string, target: string) =>
    `Transición de hito inválida en acarreo: no se puede pasar de ${current} a ${target}.`,

  // ================ YARD SERVICES ================
  SERVICE_SHEET_NOT_FOUND: 'La Hoja de Servicios solicitada no existe.',
  SERVICE_SHEET_ALREADY_SIGNED: 'La Hoja de Servicios ya cuenta con las 3 firmas requeridas.',
  SERVICE_SHEET_CONTAINER_CLOSED:
    'Solo se pueden registrar o modificar servicios de patio en contenedores que estén En Patio o En Reconocimiento.',
  YARD_SERVICE_CATALOG_NOT_FOUND: 'El servicio del catálogo operativo solicitado no existe.',
  YARD_SERVICE_CATALOG_INACTIVE:
    'El servicio seleccionado se encuentra inactivo en el catálogo y no puede registrarse.',
  YARD_SERVICE_CATALOG_WAREHOUSE_MISMATCH:
    'El servicio seleccionado no pertenece al almacén operativo indicado.',
  YARD_SERVICE_CATALOG_ALREADY_EXISTS: (code: string) =>
    `Ya existe un servicio registrado en el catálogo operativo con el código ${code}.`,

  // ================ BILLING PROJECTION (PRELIQUIDACIONES) ================
  PRELIQUIDATION_NOT_FOUND: 'La preliquidación solicitada no existe.',
  PRELIQUIDATION_ALREADY_SETTLED: 'La preliquidación ya se encuentra saldada.',
  PRELIQUIDATION_ALREADY_CANCELLED: 'La preliquidación ya se encuentra anulada.',
  PRELIQUIDATION_CANNOT_CANCEL_SETTLED: 'No se puede anular una preliquidación que ya fue saldada.',
  PRELIQUIDATION_ALREADY_ACTIVE_FOR_CONTAINER:
    'Este contenedor ya cuenta con una preliquidación activa (emitida o saldada). Anula la existente antes de generar una nueva.',
  PRELIQUIDATION_CONTAINER_NOT_IN_YARD:
    'Solo se puede generar una preliquidación para contenedores que estén En Patio o En Reconocimiento.',
  PRELIQUIDATION_DISCOUNT_EXCEEDS_SUBTOTAL:
    'El descuento autorizado no puede superar el subtotal acumulado de la preliquidación.',
  TARIFF_RATE_NOT_FOUND: 'La tarifa solicitada no existe en el tarifario.',
  TARIFF_RATE_ALREADY_EXISTS: (code: string) =>
    `Ya existe una tarifa registrada con el código ${code}.`,

  // ================ CUSTOMS CHANNEL / POSITIONING ================
  CONTAINER_MUST_BE_IN_YARD_FOR_CHANNEL:
    'El contenedor debe encontrarse en patio para asignar el canal del semáforo aduanero.',
  POSITIONING_FILE_UNPROCESSABLE:
    'No se pudieron extraer siglas válidas del archivo cargado. Verifica que sea Excel (.xlsx), PDF con texto o CSV/TXT.',
  POSITIONING_BATCH_ALREADY_EXISTS_FOR_DATE: (date: string) =>
    `Ya existe un posicionamiento registrado para la fecha ${date} en este almacén.`,
} as const;

export type ApplicationErrorKey = keyof typeof APPLICATION_ERROR_MESSAGES;
