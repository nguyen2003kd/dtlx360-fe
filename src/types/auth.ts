export interface AuthUser {
  id: string;
  name: string;
  username?: string;
  role?: string;
  linkedEntityId?: string | null;
  extraPermissions?: string[];
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface AuthSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  mustChangePassword?: boolean;
  user?: AuthUser;
}

export interface LoginInput {
  username: string;
  password: string;
}

export interface ChangePasswordInput {
  current_password: string;
  new_password: string;
}
