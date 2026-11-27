export type Priority = 'low' | 'normal' | 'high';
export type ThemeMode = 'light' | 'dark';
export type FontMode = 'handwriting' | 'inter' | 'sans' | 'serif';

export const FONT_OPTIONS: {
  id: FontMode;
  label: string;
  shortLabel: string;
  previewFamily: string;
}[] = [
  {
    id: 'handwriting',
    label: 'MyHandwriting',
    shortLabel: 'Handwriting',
    previewFamily: "'MyHandwriting', sans-serif",
  },
  {
    id: 'inter',
    label: 'Inter (Normal)',
    shortLabel: 'Inter (Normal)',
    previewFamily: "'Inter', system-ui, sans-serif",
  },
  {
    id: 'sans',
    label: 'Outfit (Clean)',
    shortLabel: 'Outfit',
    previewFamily: "'Outfit', sans-serif",
  },
  {
    id: 'serif',
    label: 'Lora (Editorial)',
    shortLabel: 'Lora (Serif)',
    previewFamily: "'Lora', Georgia, serif",
  },
];

export interface PlannerSettings {
  displayName: string;
  strictMode: boolean;
  weekStartsOn: number; // 0 = Sunday .. 6 = Saturday (1 = Monday default)
  theme: ThemeMode;
}

export interface Habit {
  id: string;
  name: string;
  targetPerWeek: number; // 1..7
  category: string;
  sortOrder: number;
  createdOn: string; // YYYY-MM-DD
  archivedAt: string | null;
}

export interface HabitLog {
  id: string;
  habitId: string;
  logDate: string; // YYYY-MM-DD
  completed: boolean;
  completedAt: string;
}

export interface WeekMeta {
  id: string;
  weekStart: string; // YYYY-MM-DD
  focus: string;
  reward: string;
  affirmation: string;
  reflection: string;
}

export interface RecurringTemplate {
  id: string;
  title: string;
  priority: Priority;
  daysOfWeek: number[]; // JS getDay(): 0=Sun..6=Sat
  isActive: boolean;
}

export interface Task {
  id: string;
  taskDate: string; // YYYY-MM-DD
  title: string;
  completed: boolean;
  completedAt: string | null;
  priority: Priority;
  sortOrder: number;
  carriedFromDate: string | null;
  recurringTemplateId: string | null;
}

export interface PlannerState {
  settings: PlannerSettings;
  habits: Habit[];
  habitLogs: Record<string, HabitLog>; // keyed by `${habitId}::${logDate}`
  weeks: Record<string, WeekMeta>; // keyed by weekStart YYYY-MM-DD
  tasks: Task[];
  recurringTemplates: RecurringTemplate[];
}

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error';
