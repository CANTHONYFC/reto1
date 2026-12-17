export const SWAGGER_INFO = {
  title: 'Servicio Traductor de Endosos API',
  version: '1.0.0',
  description:
    'API versionada (/v1) que traduce endosos en JSON plano al formato estructurado del core según plantillas configuradas en PostgreSQL. Requiere token JWT (obtenido en POST /v1/auth/token) mediante el botón Authorize.',
} as const;

export const SWAGGER_SECURITY = {
  securityDefinitions: {
    jwt: {
      type: 'apiKey' as const,
      name: 'Authorization',
      in: 'header' as const,
      description: 'Ingresa el token JWT con el formato: Bearer <token>',
    },
  },
  security: [{ jwt: [] as string[] }] as [{ jwt: string[] }],
};

export const HEALTH_SWAGGER = {
  tags: ['api', 'health'],
  description: 'Verifica que el servicio está activo (endpoint público)',
};

export const AUTH_SWAGGER = {
  tags: ['api', 'auth'],
  description: 'Genera un token JWT de acceso',
  notes: [
    'Valida usuario y contraseña contra las variables de entorno configuradas (AUTH_USER y AUTH_PASSWORD) y retorna un token JWT con expiración.',
    'Copia el valor de accessToken y úsalo en el botón Authorize con el formato: Bearer <accessToken>.',
  ],
  payloadLabel: 'AuthTokenRequest',
  payloadDescription: 'Credenciales para obtener un token JWT.',
  responseLabel: 'AuthTokenResponse',
  responses: {
    200: 'Token JWT generado correctamente.',
    400: 'Entrada inválida (faltan username o password).',
    401: 'Credenciales inválidas.',
  },
  fields: {
    username: {
      description: 'Obligatorio (string). Usuario autorizado.',
      example: '<usuario>',
    },
    password: {
      description: 'Obligatorio (string). Contraseña del usuario.',
      example: '<contraseña>',
    },
  },
} as const;

export const ENDORSE_SWAGGER = {
  tags: ['api', 'endosos'],
  description: 'Traduce un endoso plano al formato estructurado del core',
  aliasDescription:
    'Traduce un endoso plano al formato estructurado del core (alias de POST /v1/endorse/translate)',
  notes: [
    'Transforma el JSON plano enviado por una aplicación cliente al formato estructurado y ordenado del core según la plantilla configurada en BD.',
    'Plantillas disponibles precargadas (consultables dinámicamente en GET /v1/templates): Rumbo/CambioFrecuencia, Rumbo/CambioMoneda, Rumbo/CambioPlan y VidaFlex/CambioFrecuencia.',
    'Ejemplo mínimo de esquema (devuelve 422 si la plantilla exige más campos requeridos sin default_value): { "policyNumber": "08200000049", "producto": "Rumbo", "tipoEndoso": "CambioFrecuencia" }',
  ],
  payloadLabel: 'EndorseTranslateRequest',
  payloadDescription:
    'Payload plano del endoso. Obligatorios: policyNumber, producto y tipoEndoso. Permite campos adicionales.',
  responses: {
    200: {
      description: 'JSON estructurado del core generado según la plantilla.',
    },
    400: {
      description:
        'Entrada inválida (faltan campos obligatorios o tipos/formatos incorrectos).',
    },
    401: {
      description: 'No autorizado (falta token JWT o es inválido/expirado).',
    },
    404: {
      description:
        'No existe plantilla registrada para la combinación producto y tipoEndoso.',
    },
    422: {
      description:
        'Entidad no procesable: faltan campos requeridos por la plantilla (sin default_value) o la plantilla tiene configuración incompleta.',
    },
    503: {
      description:
        'Base de datos no disponible temporalmente (error de conexión o timeout).',
    },
  },
  fields: {
    policyNumber: {
      description:
        'Obligatorio (string). Número de póliza en formato texto; conserva ceros a la izquierda.',
      example: '08200000049',
    },
    producto: {
      description:
        'Obligatorio (string). Nombre del producto de la póliza. Plantilla disponible: "Rumbo".',
      example: 'Rumbo',
    },
    tipoEndoso: {
      description:
        'Obligatorio (string). Tipo de endoso a traducir. Plantilla disponible: "CambioFrecuencia".',
      example: 'CambioFrecuencia',
    },
    idEnvio: {
      description:
        'Opcional (number). Identificador numérico del envío. Si se omite se devuelve "".',
      example: 5984,
    },
    frecuencia: {
      description:
        'Opcional (string). Frecuencia de pago mapeada a financialPlansEntity.description.',
      example: 'Semestral',
    },
    plan: {
      description:
        'Opcional (string). Nombre del plan mapeado a riskUnitEntities[0].plansEntity.description.',
      example: 'PlanRumbo',
    },
    moneda: {
      description:
        'Opcional (string). Descripción de la moneda mapeada a currency.description.',
      example: 'Nuevo Sol',
    },
    usuario: {
      description:
        'Opcional (string). Usuario solicitante mapeado al campo dinámico NombreUsuario.',
      example: 'interface.servicios',
    },
    fechaSolicitud: {
      description:
        'Opcional (string). Fecha de solicitud del endoso en formato AAAA-MM-DD.',
      example: '2025-08-27',
    },
    fechaCliente: {
      description:
        'Opcional (string). Fecha del cliente en formato AAAA-MM-DD.',
      example: '2025-08-27',
    },
    fechaEfectiva: {
      description:
        'Opcional (string). Fecha efectiva del endoso en formato AAAA-MM-DD.',
      example: '2025-09-01',
    },
  },
} as const;

export const TEMPLATE_SWAGGER = {
  tags: ['api', 'templates'],
  list: {
    description: 'Lista todas las plantillas de endosos disponibles',
    notes: [
      'Devuelve todas las plantillas almacenadas en PostgreSQL junto con sus campos dinámicos (ordenados por orden ASC, incluyendo la bandera required) y eventos (ordenados por orderEvent ASC).',
    ],
    responseDescription: 'Listado de plantillas con sus campos y eventos.',
    responseLabel: 'TemplateListResponse',
    responses: {
      401: 'No autorizado (falta token JWT o es inválido/expirado).',
      503: 'Base de datos no disponible temporalmente (error de conexión o timeout).',
    },
  },
  create: {
    description:
      'Crea una nueva plantilla completa de endoso en una transacción',
    notes: [
      'Crea en una sola transacción la cabecera de la plantilla, sus campos dinámicos (incluyendo si son requeridos) y sus eventos.',
      'Valida que no se repita la combinación producto + tipoEndoso, ni las etiquetas ni el orden ("orden" en dynamicFields y "orderEvent" en events) dentro de la misma plantilla.',
      'Requiere autenticación JWT (header Authorization: Bearer <token>).',
    ],
    payloadLabel: 'CreateTemplateRequest',
    payloadDescription:
      'Plantilla completa de endoso (cabecera única por producto + tipoEndoso, campos dinámicos sin orden ni etiqueta repetidos y eventos sin orderEvent repetido).',
    dynamicFieldLabel: 'CreateTemplateDynamicField',
    eventLabel: 'CreateTemplateEvent',
    responseLabel: 'TemplateResponse',
    responses: {
      201: 'Plantilla creada correctamente.',
      400: 'Entrada inválida (campos obligatorios ausentes, tipos incorrectos, etiquetas repetidas, orden u orderEvent repetidos).',
      401: 'No autorizado (falta token JWT o es inválido/expirado).',
      409: 'Conflicto: ya existe una plantilla para la combinación producto + tipoEndoso.',
      503: 'Base de datos no disponible temporalmente (error de conexión o timeout).',
    },
  },
  fields: {
    producto: {
      description: 'Obligatorio (string). Nombre del producto de la plantilla.',
      example: 'VidaAhorro',
    },
    tipoEndoso: {
      description:
        'Obligatorio (string). Tipo de endoso único para el producto.',
      example: 'CambioBeneficiario',
    },
    eventDescription: {
      description:
        'Obligatorio (string). Descripción principal para eventEntity.description.',
      example: 'SolicitarEndoso',
    },
    dynamicFields: {
      description:
        'Obligatorio (array). Lista de campos dinámicos; ni "orden" ni "etiqueta" pueden repetirse dentro de la misma plantilla.',
      example: [
        {
          orden: 1,
          etiqueta: 'ProductosVida',
          sourceField: 'producto',
          defaultValue: null,
          required: true,
        },
        {
          orden: 2,
          etiqueta: 'NumeroPolizaEndoso',
          sourceField: 'policyNumber',
          defaultValue: null,
          required: true,
        },
        {
          orden: 3,
          etiqueta: 'ResponsableAtencion',
          sourceField: null,
          defaultValue: 'SAC',
          required: false,
        },
      ],
    },
    events: {
      description:
        'Obligatorio (array). Lista de eventos aplicados; el valor de "orderEvent" no puede repetirse.',
      example: [
        { orderEvent: 1, description: 'SolicitarEndoso' },
        { orderEvent: 2, description: 'AprobarEndoso' },
      ],
    },
    dynamicField: {
      orden: {
        description:
          'Obligatorio (integer >= 1). Posición de ordenamiento del campo dinámico; no puede repetirse dentro de la misma plantilla.',
        example: 1,
      },
      etiqueta: {
        description:
          'Obligatorio (string). Nombre único de la etiqueta en eventEntity.dynamicData dentro de la plantilla.',
        example: 'ProductosVida',
      },
      sourceField: {
        description:
          'Opcional (string | null). Campo del JSON plano de entrada de donde se toma el valor.',
        example: 'producto',
      },
      defaultValue: {
        description:
          'Opcional (string | null). Valor por defecto si sourceField es null o está ausente en la entrada.',
        example: null as string | null,
      },
      required: {
        description:
          'Opcional (boolean, default false). Indica si el campo de entrada es obligatorio cuando no existe defaultValue.',
        example: true,
      },
    },
    event: {
      orderEvent: {
        description:
          'Obligatorio (integer >= 1). Orden de ejecución del evento; no puede repetirse dentro de la misma plantilla.',
        example: 1,
      },
      description: {
        description: 'Obligatorio (string). Descripción del evento aplicado.',
        example: 'SolicitarEndoso',
      },
    },
  },
} as const;
