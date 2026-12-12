
export enum Category {
  MORNING = 'Morning Routine',
  SUPPLEMENTS = 'Supplements',
  MEDICINE = 'Medicine',
  DIET = 'Diet',
  FITNESS = 'Fitness',
  EDUCATION = 'Education',
  SLEEP = 'Sleep',
  WORK = 'Work',
  MINDFULNESS = 'Mindfulness'
}

export type HabitStatus = 'PENDING' | 'COMPLETED' | 'SKIPPED';

export const HabitStatus = {
  PENDING: 'PENDING' as HabitStatus,
  COMPLETED: 'COMPLETED' as HabitStatus,
  SKIPPED: 'SKIPPED' as HabitStatus
};

export interface User {
  id: string;
  name: string;
  email: string;
  password?: string;
  authType: 'email' | 'google' | 'apple';
  createdAt: number;
  avatar?: string;
}

export interface Habit {
  id: string;
  title: string;
  description?: string;
  time: string;
  category: string; // Changed from enum to string to support dynamic categories
  icon?: string;
  frequency: number[];
  enabled: boolean;
}

export interface DailyLog {
  id?: string;
  date: string;
  habitId: string;
  status: HabitStatus;
  timestamp: number;
  value?: number;
}

export interface QuoteResponse {
  quote: string;
  author: string;
}

// Category Manager Types
export interface SubItemDef {
  id: string;
  name: string;
}

// How habits in a category are logged: a plain Done tap, minutes per session, or a sleep duration.
export type CategoryKind = 'simple' | 'duration' | 'sleep';

export interface CategoryDef {
  id: string;
  name: string;
  items: SubItemDef[];
  isDefault?: boolean;
  kind?: CategoryKind;
}

// 'auto' follows the time of day: light by day, dark at night.
export type ThemeMode = 'auto' | 'light' | 'dark';

export interface AppSettings {
  darkMode: boolean; // last manual choice, kept for older app versions
  themeMode?: ThemeMode;
  notifications: boolean;
  avatar?: string; // small square JPEG as a data URL, synced with the account
  todoLists?: string[]; // the person's to-do lists, in their order
  digest?: DigestSettings;
  trackerGoals?: { water?: number; steps?: number }; // glasses of water, steps per day
  trackers?: { water?: boolean; steps?: boolean; mood?: boolean }; // shown on Today (all on by default)
  weekPlans?: Record<string, WeekPlan>; // keyed by the Monday the week starts on (YYYY-MM-DD)
}

// The plan made in the weekly review for the coming week.
export interface WeekPlan {
  focus: string[]; // habit ids to focus on
  note?: string;
  createdAt: number;
}

// Daily summary notifications: a morning plan and an evening nudge for unfinished tasks.
export interface DigestSettings {
  morning: boolean;
  morningAt: string; // HH:MM
  evening: boolean;
  eveningAt: string; // HH:MM
}

// --- To-do list (one-off and repeating tasks, separate from daily habits) ---
export type TodoPriority = 'none' | 'low' | 'medium' | 'high';
export type TodoRepeat = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';

export interface SubTask {
  id: string;
  title: string;
  done: boolean;
}

export interface Todo {
  id: string;
  title: string;
  notes?: string;
  list: string;
  dueDate?: string;   // YYYY-MM-DD, local
  time?: string;      // HH:MM, local
  remind?: boolean;   // notify at dueDate + time
  repeat?: TodoRepeat;
  starred?: boolean;
  priority?: TodoPriority;
  subtasks?: SubTask[];
  done: boolean;
  doneAt?: number;
  history?: string[]; // dates a repeating task was ticked off (most recent 366)
  order?: number;     // manual position after drag-to-reorder
  photos?: string[];  // storage paths of attached photos
  shared?: string;    // id of the shared list this task belongs to
  focus?: { date: string; minutes: number }[]; // focus-timer sessions
  createdAt: number;
  updatedAt: number;  // newest copy wins when two devices sync
  deleted?: boolean;  // kept briefly so a delete syncs to other devices
}
