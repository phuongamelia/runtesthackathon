import type { CreateTaskInput, Task, UpdateTaskInput } from '../types/task';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Request failed with status ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export const taskApi = {
  list: (): Promise<Task[]> => request<Task[]>('/tasks'),
  create: (payload: CreateTaskInput): Promise<Task> =>
    request<Task>('/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: UpdateTaskInput): Promise<Task> =>
    request<Task>(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: string): Promise<void> => request<void>(`/tasks/${id}`, { method: 'DELETE' }),
};
