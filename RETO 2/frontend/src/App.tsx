import { FormEvent, useCallback, useMemo, useState } from 'react';
import './App.css';

// Vacío por defecto para usar el proxy Nginx (/v1 -> rutas-backend:8081) en Docker/EC2
const API_BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

const SESSION_TOKEN_KEY = 'rutas_jwt_token';
const SESSION_USER_KEY = 'rutas_jwt_user';

interface OptimalRouteResponse {
  fromDepot: string;
  to: string;
  path: string[];
  distance: number;
}

interface AuthLoginResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}

interface ApiErrorPayload {
  statusCode?: number;
  error?: string;
  message?: string;
  details?: string[];
}

interface ExamplePreset {
  key: string;
  label: string;
  payload: Record<string, unknown>;
}

const LIMA_GRAPH = {
  Miraflores: { 'San Isidro': 7, Barranco: 3 },
  'San Isidro': { Miraflores: 7, Lince: 4 },
  Barranco: { Miraflores: 3, Surco: 5 },
  Lince: { 'San Isidro': 4, Surco: 6 },
  Surco: { Barranco: 5, Lince: 6, Ate: 10 },
  Ate: { Surco: 10 },
};

const EXAMPLE_PRESETS: ExamplePreset[] = [
  {
    key: 'lima-ejemplo',
    label: 'Ejemplo Lima — Miraflores / Ate → San Isidro (200 OK)',
    payload: {
      accidentLocation: 'San Isidro',
      depots: ['Miraflores', 'Ate'],
      graph: LIMA_GRAPH,
    },
  },
  {
    key: 'empate',
    label: 'Empate de distancia — gana la primera base (200 OK)',
    payload: {
      accidentLocation: 'Lince',
      depots: ['Barranco', 'San Isidro'],
      graph: {
        Barranco: { Surco: 2 },
        Surco: { Lince: 2 },
        'San Isidro': { Lince: 4 },
        Lince: {},
      },
    },
  },
  {
    key: 'accidente-en-base',
    label: 'Accidente en una base — distancia 0 (200 OK)',
    payload: {
      accidentLocation: 'Ate',
      depots: ['Miraflores', 'Ate'],
      graph: LIMA_GRAPH,
    },
  },
  {
    key: 'error-422',
    label: 'Error 422 — Destino inalcanzable desde todas las bases',
    payload: {
      accidentLocation: 'Ate',
      depots: ['Miraflores', 'Barranco'],
      graph: {
        Miraflores: { Barranco: 3 },
        Barranco: { Miraflores: 3 },
        Ate: { 'Santa Anita': 4 },
        'Santa Anita': { Ate: 4 },
      },
    },
  },
  {
    key: 'error-400-negativa',
    label: 'Error 400 — Grafo con distancia negativa',
    payload: {
      accidentLocation: 'San Isidro',
      depots: ['Miraflores', 'Ate'],
      graph: {
        Miraflores: { 'San Isidro': -5, Barranco: 3 },
        'San Isidro': { Miraflores: 7 },
        Barranco: { Miraflores: 3 },
        Ate: { Barranco: 10 },
      },
    },
  },
  {
    key: 'error-400-nodo',
    label: 'Error 400 — Nodo inexistente ("Callao")',
    payload: {
      accidentLocation: 'Callao',
      depots: ['Miraflores', 'Ate'],
      graph: LIMA_GRAPH,
    },
  },
];

function BrandLogo() {
  return (
    <div className="brand-lockup">
      <span className="brand-mark" aria-hidden="true">
        <span className="brand-mark-inner" />
      </span>
      <span className="brand-wordmark">Rutas Óptimas</span>
      <span className="brand-divider" aria-hidden="true" />
      <span className="brand-tag">DESPACHO DE GRÚAS</span>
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

  const [selectedExample, setSelectedExample] = useState<string>(
    EXAMPLE_PRESETS[0].key,
  );
  const [inputText, setInputText] = useState<string>(() =>
    JSON.stringify(EXAMPLE_PRESETS[0].payload, null, 2),
  );
  const [resultData, setResultData] = useState<OptimalRouteResponse | null>(
    null,
  );
  const [outputText, setOutputText] = useState<string>('');
  const [statusCode, setStatusCode] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [showHelp, setShowHelp] = useState<boolean>(false);

  const apiDisplayBase = API_BASE_URL || window.location.origin;
  const swaggerUrl = `${API_BASE_URL}/documentation/`;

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
    setResultData(null);
    setOutputText('');
    setStatusCode(null);
    setErrorMessage(null);
    setErrorDetails([]);
    if (reason) {
      setLoginError(reason);
    }
  }, []);

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault();
    setLoginError(null);

    if (!loginUsername.trim() || !loginPassword.trim()) {
      setLoginError('Ingresa usuario y contraseña para continuar.');
      return;
    }

    setLoginLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/v1/auth/login`, {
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

      const authData = data as AuthLoginResponse;
      sessionStorage.setItem(SESSION_TOKEN_KEY, authData.accessToken);
      sessionStorage.setItem(SESSION_USER_KEY, loginUsername.trim());
      setAuthUser(loginUsername.trim());
      setToken(authData.accessToken);
      setLoginPassword('');
    } catch {
      setLoginError(
        `No se pudo conectar con la API en ${apiDisplayBase}. Verifica que el backend esté ejecutándose.`,
      );
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSelectExample = (key: string) => {
    setSelectedExample(key);
    const preset = EXAMPLE_PRESETS.find((item) => item.key === key);
    if (preset) {
      setInputText(JSON.stringify(preset.payload, null, 2));
    }
    setResultData(null);
    setOutputText('');
    setStatusCode(null);
    setErrorMessage(null);
    setErrorDetails([]);
    setCopied(false);
  };

  const handleCalculate = async () => {
    setErrorMessage(null);
    setErrorDetails([]);
    setCopied(false);

    let parsedPayload: unknown;
    try {
      parsedPayload = JSON.parse(inputText);
    } catch (err) {
      setStatusCode(null);
      setResultData(null);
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
      const response = await fetch(`${API_BASE_URL}/v1/routes/optimal`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(parsedPayload),
      });

      if (response.status === 401) {
        clearSession(
          'Tu sesión expiró o el token es inválido. Inicia sesión nuevamente.',
        );
        return;
      }

      setStatusCode(response.status);
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const apiError = (data ?? {}) as ApiErrorPayload;
        setResultData(null);
        setOutputText('');
        setErrorMessage(
          apiError.message ||
            `La API respondió con error HTTP ${response.status}.`,
        );
        if (Array.isArray(apiError.details) && apiError.details.length > 0) {
          setErrorDetails(apiError.details);
        }
        return;
      }

      const routeResult = data as OptimalRouteResponse;
      setResultData(routeResult);
      setOutputText(JSON.stringify(routeResult, null, 2));
    } catch {
      setStatusCode(null);
      setResultData(null);
      setOutputText('');
      setErrorMessage(
        `No se pudo conectar con la API en ${apiDisplayBase}. Verifica que el backend esté ejecutándose.`,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleFormatInput = () => {
    setErrorMessage(null);
    setErrorDetails([]);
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
                href={swaggerUrl}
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

              <div className="showcase-badge">API v1 · GO + DIJKSTRA</div>
              <h1 className="showcase-title">
                Calcula la ruta óptima de grúas en Lima al instante
              </h1>
              <p className="showcase-copy">
                Determina automáticamente la base más cercana al distrito del
                accidente mediante Dijkstra multiorigen con cola de prioridad.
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
                  <span>Dijkstra multiorigen con container/heap en Go</span>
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
                  <span>Desempate determinístico por orden de bases</span>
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
                  <span>Acceso autenticado con tokens JWT Bearer</span>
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
                  <div className="alert-icon" aria-hidden="true">
                    !
                  </div>
                  <div className="alert-content">
                    <div className="alert-title">Error de autenticación</div>
                    <p>{loginError}</p>
                  </div>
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
                  API: <code>{apiDisplayBase}/v1/auth/login</code>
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
              href={swaggerUrl}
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
          <span>DESPACHO DE GRÚAS</span>
          <span className="breadcrumb-sep">›</span>
          <span className="breadcrumb-current">RUTAS ÓPTIMAS</span>
        </div>
      </div>

      <section className="hero-banner">
        <div className="hero-orb hero-orb-1" aria-hidden="true" />
        <div className="hero-orb hero-orb-2" aria-hidden="true" />
        <div className="hero-inner">
          <div className="hero-copy">
            <h1>Rutas Óptimas de Grúas</h1>
            <p>
              Calcula la ruta más corta entre la base de grúas más cercana y el
              distrito del accidente mediante Dijkstra multiorigen.
            </p>
          </div>

          <div className="hero-stats">
            <div className="hero-stat-pill" title="Endpoint de cálculo">
              <span className="method-chip">POST</span>
              <code>{apiDisplayBase}/v1/routes/optimal</code>
            </div>
            <div className="hero-stat-row">
              <span className="hero-metric">
                <span className="status-dot" aria-hidden="true" />
                Dijkstra · container/heap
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
              {errorDetails.length > 0 && (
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
                  <h2>Entrada JSON (grafo)</h2>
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
                  <strong>Guía rápida de entrada (POST /v1/routes/optimal)</strong>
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
                    <strong>Campos obligatorios (400):</strong>{' '}
                    <code>accidentLocation</code> (distrito destino),{' '}
                    <code>depots</code> (lista no vacía de bases) y{' '}
                    <code>graph</code> (mapa de adyacencia con distancias{' '}
                    <code>≥ 0</code>).
                  </li>
                  <li>
                    <strong>Regla de empate:</strong> si dos o más bases
                    alcanzan el accidente con la misma distancia mínima, gana la{' '}
                    <strong>primera base</strong> que aparece en{' '}
                    <code>depots</code>.
                  </li>
                  <li>
                    <strong>Errores esperados:</strong> <code>400</code> por JSON
                    inválido, distancias negativas o nodos inexistentes;{' '}
                    <code>422</code> si ninguna base puede alcanzar el accidente;{' '}
                    <code>401</code> si el token JWT falta o expiró.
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
                disabled={loading}
              >
                {EXAMPLE_PRESETS.map((preset) => (
                  <option key={preset.key} value={preset.key}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>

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
                Envía la solicitud a <code>/v1/routes/optimal</code>
              </span>
              <button
                type="button"
                className="btn-primary"
                onClick={handleCalculate}
                disabled={loading}
              >
                {loading ? (
                  'Calculando...'
                ) : (
                  <>
                    CALCULAR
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
                  <h2>Resultado óptimo</h2>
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

            {resultData && (
              <div className="route-summary" aria-label="Resumen de la ruta óptima">
                <div className="route-kpis">
                  <div className="route-kpi">
                    <span className="kpi-label">Base asignada</span>
                    <span className="kpi-value" title={resultData.fromDepot}>
                      {resultData.fromDepot}
                    </span>
                  </div>
                  <div className="route-kpi">
                    <span className="kpi-label">Accidente</span>
                    <span className="kpi-value" title={resultData.to}>
                      {resultData.to}
                    </span>
                  </div>
                  <div className="route-kpi route-kpi-highlight">
                    <span className="kpi-label">Distancia total</span>
                    <span className="kpi-value">{resultData.distance}</span>
                  </div>
                </div>

                <div className="route-path-box">
                  <span className="route-path-label">Recorrido óptimo</span>
                  <div className="route-path-chain">
                    {resultData.path.map((node, index) => {
                      const isOrigin = index === 0;
                      const isTarget = index === resultData.path.length - 1;
                      const nodeClass = isTarget
                        ? 'path-node path-node-target'
                        : isOrigin
                          ? 'path-node path-node-origin'
                          : 'path-node';

                      return (
                        <span key={`${node}-${index}`} className="route-path-chain">
                          <span className={nodeClass}>{node}</span>
                          {!isTarget && (
                            <span className="path-arrow" aria-hidden="true">
                              →
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div className="editor-frame editor-frame-dark">
              <div className="editor-topbar editor-topbar-dark">
                <span className="editor-lang">
                  <span
                    className={`code-dot ${outputText ? 'code-dot-active' : ''}`}
                    aria-hidden="true"
                  />
                  RESPONSE · optimal route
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
                  'Haz clic en "CALCULAR" para encontrar la base más cercana y la ruta óptima.'}
              </pre>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

export default App;
