import { execSync } from 'node:child_process';

export function wpEnvStart(): void {
  execSync('npx wp-env start', { stdio: 'inherit' });
}

export function wpEnvStop(): void {
  execSync('npx wp-env stop', { stdio: 'inherit' });
}

export function wpEnvReset(): void {
  execSync('npx wp-env clean all', { stdio: 'inherit' });
  execSync('npx wp-env start', { stdio: 'inherit' });
}

export function wpEnvStatus(): string {
  try {
    return execSync('npx wp-env status', { encoding: 'utf-8' });
  } catch {
    return 'wp-env is not running';
  }
}

export function wpEnvRun(command: string): string {
  return execSync(`npx wp-env run cli -- ${command}`, { encoding: 'utf-8' });
}
