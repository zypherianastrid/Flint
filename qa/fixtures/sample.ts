// Sample TypeScript fixture for NotepadPeak QA
export interface UserProfile {
  id: number;
  name: string;
  role: 'admin' | 'editor' | 'viewer';
}

export function greetUser(user: UserProfile): string {
  const label = `${user.name} (${user.role})`;
  return `Hello, ${label}!`;
}

export class CounterService {
  private count = 0;

  increment(step = 1): number {
    this.count += step;
    return this.count;
  }
}
