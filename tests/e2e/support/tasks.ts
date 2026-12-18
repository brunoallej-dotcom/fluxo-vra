import type { Page } from '@playwright/test';
import { readStoredDoc, seedStoredDoc } from './emulator.ts';

export const TASK_TEST_IDS = ['tk-client-filter', 'tk-group', 'tk-group-head', 'tk-group-count'] as const;
export type TaskTestId = (typeof TASK_TEST_IDS)[number];
export const tk = (page: Page, id: TaskTestId) => page.getByTestId(id);

export interface Task {
  id: number;
  title: string;
  desc: string;
  date: string;
  time: string;
  duration: string;
  category: string;
  priority: 'urgent' | 'medium' | 'calm';
  owner: string;
  done: boolean;
  clientId: number | null;
  dealId?: string;
  fromMeetingId?: number;
  fromPlanText?: string;
}

export function makeTask(partial: Partial<Task> & { id: number; title: string }): Task {
  return {
    desc: '',
    date: '2026-12-10',
    time: '',
    duration: '',
    category: '',
    priority: 'medium',
    owner: 'Bruno',
    done: false,
    clientId: null,
    ...partial,
  };
}

export async function seedTasks(tasks: Task[]): Promise<void> {
  await seedStoredDoc('fluxo/tasks', tasks);
}

export async function readTasks(): Promise<Task[]> {
  const doc = await readStoredDoc('fluxo/tasks');
  return doc ? (JSON.parse(doc.data) as Task[]) : [];
}

export function makeClientWithPlan(o: {
  id: number;
  name: string;
  meetingId?: number;
  meetingDate?: string;
  actions?: string[];
}) {
  return {
    id: o.id,
    name: o.name,
    segment: '',
    createdAt: '2026-10-01',
    notes: '',
    contracts: [],
    payments: [],
    tasks: [],
    csContacts: [],
    meetings: o.actions
      ? [
          {
            id: o.meetingId ?? 1000,
            date: o.meetingDate ?? '2026-12-10',
            title: 'Reunião',
            start: '',
            end: '',
            tldvUrl: '',
            transcript: '',
            actionPlan: o.actions.map((text) => ({ text, added: false })),
          },
        ]
      : [],
  };
}

export async function seedClient(client: { id: number }): Promise<void> {
  await seedStoredDoc(`fluxo_clients/${client.id}`, client);
}
