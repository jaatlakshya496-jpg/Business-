export const OWNER_GITHUB_LOGIN = 'jaatlakshya496-jpg';

export function isOwnerGitHubLogin(login: unknown): boolean {
  return typeof login === 'string' && login.trim().toLowerCase() === OWNER_GITHUB_LOGIN;
}
