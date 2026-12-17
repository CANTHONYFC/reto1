export interface AuthTokenRequestDto {
  username: string;
  password: string;
}

export interface AuthTokenResponseDto {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}
