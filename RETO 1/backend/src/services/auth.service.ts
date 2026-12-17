import crypto from 'crypto';
import Jwt from '@hapi/jwt';
import { AuthConfig } from '../config/env';
import { DOMAIN_ERRORS } from '../constants/messages';
import {
  AuthTokenRequestDto,
  AuthTokenResponseDto,
} from '../entities/auth.dto';

export class InvalidCredentialsError extends Error {
  public readonly statusCode = 401;

  constructor() {
    super(DOMAIN_ERRORS.invalidCredentials);
    this.name = 'InvalidCredentialsError';
  }
}

const safeEqual = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
};

export class AuthService {
  constructor(private readonly authConfig: AuthConfig) {}

  issueToken(credentials: AuthTokenRequestDto): AuthTokenResponseDto {
    const validUser = safeEqual(credentials.username, this.authConfig.user);
    const validPass = safeEqual(credentials.password, this.authConfig.password);

    if (!validUser || !validPass) {
      throw new InvalidCredentialsError();
    }

    const accessToken = Jwt.token.generate(
      { user: credentials.username },
      { key: this.authConfig.jwtSecret, algorithm: 'HS256' },
      { ttlSec: this.authConfig.jwtExpiresInSec },
    );

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: this.authConfig.jwtExpiresInSec,
    };
  }
}
