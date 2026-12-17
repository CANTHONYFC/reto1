import Jwt from '@hapi/jwt';
import { AuthConfig } from '../src/config/env';
import { AuthService, InvalidCredentialsError } from '../src/services/auth.service';

describe('AuthService', () => {
  const authConfig: AuthConfig = {
    jwtSecret: 'test-jwt-secret-key-32-characters-long',
    jwtExpiresInSec: 1800,
    user: 'admin',
    password: 'SecretPassword123!',
  };

  const service = new AuthService(authConfig);

  it('debe emitir un token JWT válido con expiración cuando las credenciales coinciden', () => {
    const result = service.issueToken({
      username: 'admin',
      password: 'SecretPassword123!',
    });

    expect(result.tokenType).toBe('Bearer');
    expect(result.expiresIn).toBe(1800);
    expect(typeof result.accessToken).toBe('string');

    const decoded = Jwt.token.decode(result.accessToken);
    expect(decoded.decoded.payload).toMatchObject({ user: 'admin' });
    expect(typeof decoded.decoded.payload.exp).toBe('number');
    expect(decoded.decoded.payload.exp).toBeGreaterThan(
      decoded.decoded.payload.iat,
    );
  });

  it('debe lanzar InvalidCredentialsError (401) cuando el usuario o la contraseña son incorrectos', () => {
    expect(() =>
      service.issueToken({ username: 'admin', password: 'wrong' }),
    ).toThrow(InvalidCredentialsError);

    expect(() =>
      service.issueToken({ username: 'otro', password: 'SecretPassword123!' }),
    ).toThrow(InvalidCredentialsError);
  });
});
