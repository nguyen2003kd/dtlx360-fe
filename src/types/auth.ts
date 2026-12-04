export interface AuthUser {
  id: string;
  name: string;
}
export interface AuthSession {
  accessToken: string;
  user?: AuthUser;
}
export interface LoginInput {
  username: string;
  password: string;
}
