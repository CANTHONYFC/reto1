import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import './App.css';

const API_BASE_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') || 'http://localhost:3000';

const SESSION_TOKEN_KEY = 'endosos_jwt_token';
const SESSION_USER_KEY = 'endosos_jwt_user';

interface TemplateDynamicField {
  id: number;
  orden: number;
  etiqueta: string;
  sourceField: string | null;
  defaultValue: string | null;
  required: boolean;
}

interface TemplateEvent {
  id: number;
  orderEvent: number;
  description: string;
}

interface EndorseTemplateItem {
  id: number;
  producto: string;
  tipoEndoso: string;
  eventDescription: string;
  dynamicFields: TemplateDynamicField[];
  events: TemplateEvent[];
}

interface ExamplePreset {
  key: string;
  label: string;
  payload: Record<string, unknown>;
}

interface ApiErrorPayload {
  statusCode?: number;
  error?: string;
  message?: string;
  details?: string[];
  missingFields?: string[];
}

interface AuthTokenResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}

const SAMPLE_FIELD_VALUES: Record<string, string | number> = {
  policyNumber: '08200000049',
  idEnvio: 5984,
  frecuencia: 'Semestral',
  plan: 'PlanRumbo',
  planNuevo: 'PlanRumboPlus',
  moneda: 'Nuevo Sol',
  usuario: 'interface.servicios',
  fechaSolicitud: '2025-08-27',
  fechaCliente: '2025-08-27',
  fechaEfectiva: '2025-09-01',
};

const STANDARD_OPTIONAL_FIELDS = new Set([
  'policyNumber',
  'producto',
  'tipoEndoso',
  'idEnvio',
  'frecuencia',
  'plan',
  'moneda',
  'usuario',
  'fechaSolicitud',
  'fechaCliente',
  'fechaEfectiva',
]);

const buildCompletePayloadForTemplate = (
  template: EndorseTemplateItem,
): Record<string, unknown> => {
  const payload: Record<string, unknown> = {
    policyNumber: '08200000049',
    idEnvio: 5984,
    frecuencia: 'Semestral',
    tipoEndoso: template.tipoEndoso,
    producto: template.producto,
    plan:
      template.producto === 'Rumbo'
        ? 'PlanRumbo'
        : `Plan${template.producto}`,
    moneda: template.tipoEndoso === 'CambioMoneda' ? 'Dólares' : 'Nuevo Sol',
  };

  for (const field of template.dynamicFields) {
    if (field.sourceField && !(field.sourceField in payload)) {
      payload[field.sourceField] =
        SAMPLE_FIELD_VALUES[field.sourceField] ?? `ejemplo_${field.sourceField}`;
    }
  }

  return payload;
};

const buildExamplesFromTemplates = (
  templates: EndorseTemplateItem[],
): ExamplePreset[] => {
  if (templates.length === 0) {
    return [];
  }

  const examples: ExamplePreset[] = templates.map((template) => ({
    key: `complete:${template.id}`,
    label: `Completo — ${template.producto} / ${template.tipoEndoso}`,
    payload: buildCompletePayloadForTemplate(template),
  }));

  const primary = templates[0];

  examples.push(
    {
      key: `minimal:${primary.id}`,
      label: `Mínimo (Error 422) — ${primary.producto} / ${primary.tipoEndoso} (faltan requeridos de plantilla)`,
      payload: {
        policyNumber: '08200000049',
        producto: primary.producto,
        tipoEndoso: primary.tipoEndoso,
      },
    },
    {
      key: 'error400',
      label: 'Error 400 — sin policyNumber',
      payload: {
        idEnvio: 5984,
        frecuencia: 'Semestral',
        tipoEndoso: primary.tipoEndoso,
        producto: primary.producto,
        plan: `Plan${primary.producto}`,
        moneda: 'Nuevo Sol',
      },
    },
    {
      key: 'error404',
      label: 'Error 404 — producto "NoExiste"',
      payload: {
        policyNumber: '08200000049',
        idEnvio: 5984,
        frecuencia: 'Semestral',
        tipoEndoso: primary.tipoEndoso,
        producto: 'NoExiste',
        plan: 'PlanInexistente',
        moneda: 'Nuevo Sol',
      },
    },
  );

  return examples;
};

function BrandLogo() {
  return (
    <div className="brand-lockup">
      <span className="brand-mark" aria-hidden="true">
        <span className="brand-mark-inner" />
      </span>
      <span className="brand-wordmark">Endosos</span>
      <span className="brand-divider" aria-hidden="true" />
      <span className="brand-tag">SERVICIO TRADUCTOR</span>
    </div>
  );
}

export function App() {
  const [token, setToken] = useState<string>(
    () => sessionStorage.getItem(SESSION_TOKEN_KEY) ?? '',
  );
  const [authUser, setAuthUser] = useState<string>(
    () => sessionStorage.getItem(SESSION_USER_KEY) ?? '',
  );
  const [loginUsername, setLoginUsername] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [loginLoading, setLoginLoading] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [templates, setTemplates] = useState<EndorseTemplateItem[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState<boolean>(false);
  const [templatesError, setTemplatesError] = useState<string | null>(null);
  const [selectedExample, setSelectedExample] = useState<string>('');
  const [inputText, setInputText] = useState<string>('');
  const [outputText, setOutputText] = useState<string>('');
  const [statusCode, setStatusCode] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [showHelp, setShowHelp] = useState<boolean>(false);

  const examples = useMemo(
    () => buildExamplesFromTemplates(templates),
    [templates],
  );

  const extraDynamicSourceFields = useMemo(() => {
    const extras = new Set<string>();
    for (const template of templates) {
      for (const field of template.dynamicFields) {
        if (field.sourceField && !STANDARD_OPTIONAL_FIELDS.has(field.sourceField)) {
          extras.add(field.sourceField);
        }
      }
    }
    return Array.from(extras);
  }, [templates]);

  const inputLineCount = useMemo(
    () => (inputText ? inputText.split('\n').length : 0),
    [inputText],
  );

  const outputLineCount = useMemo(
    () => (outputText ? outputText.split('\n').length : 0),
    [outputText],
  );

  const clearSession = useCallback((reason?: string) => {
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
    sessionStorage.removeItem(SESSION_USER_KEY);
    setToken('');
    setAuthUser('');
    setTemplates([]);
    setSelectedExample('');
    setInputText('');
    setOutputText('');
    setStatusCode(null);
    setErrorMessage(null);
    setErrorDetails([]);
    setMissingFields([]);
    if (reason) {
      setLoginError(reason);
    }
  }, []);

  const loadTemplates = useCallback(
    async (activeToken: string) => {
      if (!activeToken) return;

      setTemplatesLoading(true);
      setTemplatesError(null);
      try {
        const response = await fetch(`${API_BASE_URL}/v1/templates`, {
          headers: {
            Authorization: `Bearer ${activeToken}`,
          },
        });

        if (response.status === 401) {
          clearSession('Tu sesión expiró o el token es inválido. Inicia sesión nuevamente.');
          return;
        }

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = (await response.json()) as EndorseTemplateItem[];
        setTemplates(data);

        const generated = buildExamplesFromTemplates(data);
        if (generated.length > 0) {
          setSelectedExample((current) => {
            const exists = generated.some((item) => item.key === current);
            const nextKey = exists ? current : generated[0].key;
            const chosen =
              generated.find((item) => item.key === nextKey) ?? generated[0];
            setInputText((prev) =>
              prev.trim() === '' || !exists
                ? JSON.stringify(chosen.payload, null, 2)
                : prev,
            );
            return nextKey;
          });
        }
      } catch {
        setTemplatesError(
          `No se pudieron cargar las plantillas desde ${API_BASE_URL}/v1/templates.`,
        );
      } finally {
        setTemplatesLoading(false);
      }
    },
    [clearSession],
  );

  useEffect(() => {
    if (token) {
      void loadTemplates(token);
    }
  }, [token, loadTemplates]);

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault();
    setLoginError(null);

    if (!loginUsername.trim() || !loginPassword.trim()) {
      setLoginError('Ingresa usuario y contraseña para continuar.');
      return;
    }

    setLoginLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/v1/auth/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const apiError = (data ?? {}) as ApiErrorPayload;
        setLoginError(
          apiError.message || `Error al autenticar (HTTP ${response.status}).`,
        );
        return;
      }

      const authData = data as AuthTokenResponse;
      sessionStorage.setItem(SESSION_TOKEN_KEY, authData.accessToken);
      sessionStorage.setItem(SESSION_USER_KEY, loginUsername.trim());
      setAuthUser(loginUsername.trim());
      setToken(authData.accessToken);
      setLoginPassword('');
    } catch {
      setLoginError(
        `No se pudo conectar con la API en ${API_BASE_URL}. Verifica que el backend esté ejecutándose.`,
      );
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSelectExample = (key: string) => {
    setSelectedExample(key);
    const preset = examples.find((item) => item.key === key);
    if (preset) {
      setInputText(JSON.stringify(preset.payload, null, 2));
    }
    setOutputText('');
    setStatusCode(null);
    setErrorMessage(null);
    setErrorDetails([]);
    setMissingFields([]);
    setCopied(false);
  };

  const handleTranslate = async () => {
    setErrorMessage(null);
    setErrorDetails([]);
    setMissingFields([]);
    setCopied(false);

    let parsedPayload: unknown;
    try {
      parsedPayload = JSON.parse(inputText);
    } catch (err) {
      setStatusCode(null);
      setOutputText('');
      setErrorMessage(
        `El texto ingresado no es un JSON válido: ${
          err instanceof Error ? err.message : 'Error de sintaxis'
        }`,
      );
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/v1/endorse/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(parsedPayload),
      });

      if (response.status === 401) {
        clearSession('Tu sesión expiró o el token es inválido. Inicia sesión nuevamente.');
        return;
      }

      setStatusCode(response.status);
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const apiError = (data ?? {}) as ApiErrorPayload;
        setOutputText('');
        setErrorMessage(
          apiError.message ||
            `La API respondió con error HTTP ${response.status}.`,
        );
        if (Array.isArray(apiError.details) && apiError.details.length > 0) {
          setErrorDetails(apiError.details);
        }
        if (
          Array.isArray(apiError.missingFields) &&
          apiError.missingFields.length > 0
        ) {
          setMissingFields(apiError.missingFields);
        }
        return;
      }

      setOutputText(JSON.stringify(data, null, 2));
    } catch {
      setStatusCode(null);
      setOutputText('');
      setErrorMessage(
        `No se pudo conectar con la API en ${API_BASE_URL}. Verifica que el backend esté ejecutándose.`,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleFormatInput = () => {
    setErrorMessage(null);
    setErrorDetails([]);
    setMissingFields([]);
    try {
      const parsed = JSON.parse(inputText);
      setInputText(JSON.stringify(parsed, null, 2));
    } catch (err) {
      setErrorMessage(
        `No se puede formatear porque el JSON es inválido: ${
          err instanceof Error ? err.message : 'Error de sintaxis'
        }`,
      );
    }
  };

  const handleCopy = async () => {
    if (!outputText) return;
    try {
      await navigator.clipboard.writeText(outputText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  if (!token) {
    return (
      <div className="app-shell">
        <div className="topbar-strip" aria-hidden="true" />
        <nav className="navbar">
          <div className="navbar-inner">
            <BrandLogo />
            <div className="navbar-actions">
              <a
                className="btn-blue"
                href={`${API_BASE_URL}/documentation`}
                target="_blank"
                rel="noreferrer"
              >
                <svg
                  className="btn-icon"
                  viewBox="0 0 20 20"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M11 4h5v5M16 4l-7 7M8 5H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-3"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                SWAGGER UI
              </a>
            </div>
          </div>
        </nav>

        <main className="login-stage">
          <div className="login-split-card">
            <aside className="login-showcase">
              <div className="showcase-orb showcase-orb-1" aria-hidden="true" />
              <div className="showcase-orb showcase-orb-2" aria-hidden="true" />

              <div className="showcase-badge">API v1 · JWT SEGURO</div>
              <h1 className="showcase-title">
                Traduce endosos al instante y sin fricción
              </h1>
              <p className="showcase-copy">
                Transforma solicitudes planas en estructuras listas para el core
                usando plantillas dinámicas configuradas en base de datos.
              </p>

              <ul className="showcase-features">
                <li>
                  <span className="feature-icon" aria-hidden="true">
                    <svg viewBox="0 0 20 20" fill="none">
                      <path
                        d="M5 10.5l3.2 3.2L15 7"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <span>Validación automática de campos requeridos</span>
                </li>
                <li>
                  <span className="feature-icon" aria-hidden="true">
                    <svg viewBox="0 0 20 20" fill="none">
                      <path
                        d="M4 6h12M4 10h12M4 14h8"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                  <span>Catálogo dinámico de plantillas y eventos</span>
                </li>
                <li>
                  <span className="feature-icon" aria-hidden="true">
                    <svg viewBox="0 0 20 20" fill="none">
                      <path
                        d="M10 3l6 2.5v4.3c0 3.7-2.5 6.8-6 7.7-3.5-.9-6-4-6-7.7V5.5L10 3z"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <span>Acceso autenticado con tokens JWT</span>
                </li>
              </ul>
            </aside>

            <section className="login-form-panel">
              <div className="login-panel-header">
                <div className="circle-badge" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none">
                    <rect
                      x="5"
                      y="11"
                      width="14"
                      height="9"
                      rx="2.5"
                      fill="#05be50"
                    />
                    <path
                      d="M8.5 11V8.5a3.5 3.5 0 0 1 7 0V11"
                      stroke="#0039a6"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <circle cx="12" cy="15.5" r="1.4" fill="#ffffff" />
                  </svg>
                </div>
                <div>
                  <h2>Iniciar sesión</h2>
                  <p className="subtitle">
                    Ingresa tus credenciales para obtener un token JWT.
                  </p>
                </div>
              </div>

              {loginError && (
                <div className="alert-error" role="alert">
                  <div className="alert-title">Error de autenticación</div>
                  <p>{loginError}</p>
                </div>
              )}

              <form className="login-form" onSubmit={handleLogin}>
                <div className="form-group">
                  <label htmlFor="username">Usuario</label>
                  <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    placeholder="Ingresa tu usuario"
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    disabled={loginLoading}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="password">Contraseña</label>
                  <input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Ingresa tu contraseña"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    disabled={loginLoading}
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="btn-primary btn-full"
                  disabled={loginLoading}
                >
                  {loginLoading ? 'Iniciando sesión...' : 'INICIAR SESIÓN'}
                </button>
              </form>

              <div className="login-footer">
                <span className="endpoint-mini">
                  API: <code>{API_BASE_URL}</code>
                </span>
              </div>
            </section>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div className="topbar-strip" aria-hidden="true" />

      <nav className="navbar">
        <div className="navbar-inner">
          <BrandLogo />

          <div className="navbar-actions">
            <a
              className="btn-blue"
              href={`${API_BASE_URL}/documentation`}
              target="_blank"
              rel="noreferrer"
            >
              <svg
                className="btn-icon"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M11 4h5v5M16 4l-7 7M8 5H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-3"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              SWAGGER UI
            </a>

            <div className="user-pill">
              <span className="user-avatar" aria-hidden="true">
                {(authUser || 'U').charAt(0).toUpperCase()}
              </span>
              <span className="user-name">{authUser || 'Autenticado'}</span>
              <button
                type="button"
                className="btn-logout"
                onClick={() => clearSession()}
                title="Cerrar sesión"
              >
                Salir
              </button>
            </div>
          </div>
        </div>
      </nav>

      <div className="breadcrumb-bar">
        <div className="breadcrumb-inner">
          <span>INICIO</span>
          <span className="breadcrumb-sep">›</span>
          <span>SERVICIO DE ENDOSOS</span>
          <span className="breadcrumb-sep">›</span>
          <span className="breadcrumb-current">TRADUCTOR AL INSTANTE</span>
        </div>
      </div>

      <section className="hero-banner">
        <div className="hero-orb hero-orb-1" aria-hidden="true" />
        <div className="hero-orb hero-orb-2" aria-hidden="true" />
        <div className="hero-inner">
          <div className="hero-copy">
            <h1>Traductor de Endosos</h1>
            <p>
              Convierte un endoso plano a la estructura requerida por el core
              según las plantillas configuradas en base de datos.
            </p>
          </div>

          <div className="hero-stats">
            <div className="hero-stat-pill" title="Endpoint de destino">
              <span className="method-chip">POST</span>
              <code>{API_BASE_URL}/v1/endorse/translate</code>
            </div>
            <div className="hero-stat-row">
              <span className="hero-metric">
                <span className="status-dot" aria-hidden="true" />
                {templatesLoading
                  ? 'Sincronizando plantillas...'
                  : `${templates.length} ${
                      templates.length === 1
                        ? 'plantilla activa'
                        : 'plantillas activas'
                    }`}
              </span>
              <span className="hero-metric">JWT Bearer activo</span>
            </div>
          </div>
        </div>
      </section>

      <div className="page">
        {errorMessage && (
          <div className="alert-error" role="alert">
            <div className="alert-icon" aria-hidden="true">
              !
            </div>
            <div className="alert-content">
              <div className="alert-title">
                {statusCode
                  ? `Error HTTP ${statusCode}`
                  : 'Error de validación o conexión'}
              </div>
              <p>{errorMessage}</p>
              {missingFields.length > 0 && (
                <div className="missing-fields">
                  <strong>Campos faltantes requeridos por la plantilla:</strong>
                  <div className="missing-chips">
                    {missingFields.map((field) => (
                      <code key={field}>{field}</code>
                    ))}
                  </div>
                </div>
              )}
              {errorDetails.length > 1 && (
                <ul>
                  {errorDetails.map((detail, idx) => (
                    <li key={idx}>{detail}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        <main className="grid">
          <section className="card">
            <div className="card-header">
              <div className="card-heading">
                <span className="circle-badge circle-badge-sm" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none">
                    <path
                      d="M7 4h7l4 4v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"
                      fill="#ffffff"
                      stroke="#0039a6"
                      strokeWidth="1.8"
                    />
                    <path
                      d="M9.5 12h5M9.5 15.5h3.5"
                      stroke="#05be50"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <div className="title-with-help">
                  <h2>Entrada JSON (plano)</h2>
                  <button
                    type="button"
                    className={`btn-help ${showHelp ? 'active' : ''}`}
                    onClick={() => setShowHelp((prev) => !prev)}
                    aria-expanded={showHelp}
                    aria-controls="help-panel"
                  >
                    ¿Qué puedo enviar?
                  </button>
                </div>
              </div>

              <div className="card-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void loadTemplates(token)}
                  disabled={templatesLoading || loading}
                  title="Recargar plantillas desde GET /v1/templates"
                >
                  {templatesLoading ? 'Cargando...' : 'Actualizar'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleFormatInput}
                  disabled={loading}
                >
                  Formatear
                </button>
              </div>
            </div>

            {showHelp && (
              <div
                id="help-panel"
                className="help-panel"
                role="region"
                aria-label="Guía de datos aceptados"
              >
                <div className="help-panel-header">
                  <strong>
                    Guía rápida de campos y plantillas (GET /v1/templates)
                  </strong>
                  <button
                    type="button"
                    className="btn-close-help"
                    onClick={() => setShowHelp(false)}
                    aria-label="Cerrar ayuda"
                  >
                    ×
                  </button>
                </div>
                <ul className="help-list">
                  <li>
                    <strong>Obligatorios de esquema (400):</strong>{' '}
                    <code>policyNumber</code> (texto, conserva ceros a la izquierda),{' '}
                    <code>producto</code> y <code>tipoEndoso</code>.
                  </li>
                  <li>
                    <strong>Opcionales:</strong>{' '}
                    <code>idEnvio</code> (número), <code>frecuencia</code>,{' '}
                    <code>plan</code>, <code>moneda</code>, <code>usuario</code>,{' '}
                    <code>fechaSolicitud</code>, <code>fechaCliente</code> y{' '}
                    <code>fechaEfectiva</code> (formato <code>AAAA-MM-DD</code>)
                    {extraDynamicSourceFields.length > 0 && (
                      <>
                        ; además de campos dinámicos detectados en plantillas:{' '}
                        {extraDynamicSourceFields.map((field, idx) => (
                          <span key={field}>
                            {idx > 0 ? ', ' : ''}
                            <code>{field}</code>
                          </span>
                        ))}
                      </>
                    )}
                    .
                  </li>
                  <li>
                    <strong>
                      Plantillas disponibles ({templates.length}):
                    </strong>
                    {templatesLoading ? (
                      <span className="muted"> Cargando desde la API...</span>
                    ) : templatesError ? (
                      <span className="help-error"> {templatesError}</span>
                    ) : templates.length === 0 ? (
                      <span className="muted"> No hay plantillas registradas.</span>
                    ) : (
                      <ul className="template-sublist">
                        {templates.map((tpl) => {
                          const requiredFields = tpl.dynamicFields
                            .filter((f) => f.required && f.sourceField)
                            .map((f) => f.sourceField as string);
                          const eventNames = tpl.events.map((e) => e.description);
                          return (
                            <li key={tpl.id}>
                              <code>{tpl.producto}</code> +{' '}
                              <code>{tpl.tipoEndoso}</code>
                              <span className="template-meta">
                                {' '}
                                · Requeridos (422 si faltan):{' '}
                                {requiredFields.length > 0
                                  ? requiredFields.join(', ')
                                  : 'ninguno'}
                                {' · '}Eventos: {eventNames.join(' → ')}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                </ul>
              </div>
            )}

            <div className="example-bar">
              <label htmlFor="example-selector" className="example-label">
                Ejemplo rápido
              </label>
              <select
                id="example-selector"
                className="example-select"
                value={selectedExample}
                onChange={(e) => handleSelectExample(e.target.value)}
                disabled={loading || templatesLoading || examples.length === 0}
              >
                {examples.length === 0 ? (
                  <option value="">
                    {templatesLoading
                      ? 'Cargando plantillas desde GET /v1/templates...'
                      : 'Sin plantillas disponibles'}
                  </option>
                ) : (
                  examples.map((preset) => (
                    <option key={preset.key} value={preset.key}>
                      {preset.label}
                    </option>
                  ))
                )}
              </select>
            </div>

            {templatesError && !showHelp && (
              <div className="templates-warning">
                <span>{templatesError}</span>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void loadTemplates(token)}
                >
                  Reintentar
                </button>
              </div>
            )}

            <div className="editor-frame">
              <div className="editor-topbar editor-topbar-light">
                <span className="editor-lang">REQUEST · application/json</span>
                <span className="editor-meta">{inputLineCount} líneas</span>
              </div>
              <textarea
                className="json-textarea"
                aria-label="JSON de entrada"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                spellCheck={false}
              />
            </div>

            <div className="card-footer">
              <span className="footer-hint">
                Envía la solicitud a <code>/v1/endorse/translate</code>
              </span>
              <button
                type="button"
                className="btn-primary"
                onClick={handleTranslate}
                disabled={loading}
              >
                {loading ? (
                  'Traduciendo...'
                ) : (
                  <>
                    TRADUCIR ENDOSO
                    <svg
                      className="btn-icon"
                      viewBox="0 0 20 20"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M4 10h12m0 0-4.5-4.5M16 10l-4.5 4.5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </>
                )}
              </button>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div className="card-heading">
                <span className="circle-badge circle-badge-sm" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="8" fill="#05be50" />
                    <path
                      d="M8.5 12.2l2.3 2.3 4.7-4.8"
                      stroke="#ffffff"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <div className="output-title">
                  <h2>JSON traducido (Core)</h2>
                  {statusCode === 200 && (
                    <span className="status-ok">200 OK</span>
                  )}
                </div>
              </div>

              <button
                type="button"
                className={`btn-secondary ${copied ? 'btn-copied' : ''}`}
                onClick={handleCopy}
                disabled={!outputText}
              >
                {copied ? '✓ Copiado' : 'Copiar JSON'}
              </button>
            </div>

            <div className="editor-frame editor-frame-dark">
              <div className="editor-topbar editor-topbar-dark">
                <span className="editor-lang">
                  <span
                    className={`code-dot ${outputText ? 'code-dot-active' : ''}`}
                    aria-hidden="true"
                  />
                  RESPONSE · core payload
                </span>
                <span className="editor-meta">
                  {outputText ? `${outputLineCount} líneas` : 'En espera'}
                </span>
              </div>
              <pre
                className={`json-output ${!outputText ? 'json-output-empty' : ''}`}
                aria-live="polite"
              >
                {outputText ||
                  'Haz clic en "TRADUCIR ENDOSO" para generar el JSON estructurado del core.'}
              </pre>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

export default App;
