export type CalendarTab = 'week' | 'month' | 'tasks' | 'overview';

export type AppMode = 'today' | 'plan';
export type PlanTabId = 'week' | 'month' | 'tasks' | 'overview';

export interface HomeModeRoute {
  mode: AppMode;
  planTab: PlanTabId;
}

export type AppRoute =
  | { kind: 'home' }
  | { kind: 'catalog'; editTaskId?: string }
  | { kind: 'add' }
  | { kind: 'settings' }
  | { kind: 'about' }
  | { kind: 'catch-up' }
  | { kind: 'task'; taskId: string; occurrenceId?: string }
  | { kind: 'move'; occurrenceId: string; targetDate?: string }
  | { kind: 'skip'; occurrenceId: string };

export function serializeRouteHash(route: AppRoute): string {
  switch (route.kind) {
    case 'home':
      return '#/';
    case 'catalog':
      return route.editTaskId
        ? `#/catalog?edit=${encodeURIComponent(route.editTaskId)}`
        : '#/catalog';
    case 'add':
      return '#/add';
    case 'settings':
      return '#/settings';
    case 'about':
      return '#/about';
    case 'catch-up':
      return '#/catch-up';
    case 'task': {
      const base = `#/task/${encodeURIComponent(route.taskId)}`;
      return route.occurrenceId
        ? `${base}?occ=${encodeURIComponent(route.occurrenceId)}`
        : base;
    }
    case 'move': {
      const base = `#/move/${encodeURIComponent(route.occurrenceId)}`;
      return route.targetDate ? `${base}?date=${encodeURIComponent(route.targetDate)}` : base;
    }
    case 'skip':
      return `#/skip/${encodeURIComponent(route.occurrenceId)}`;
  }
}

export function parseRouteHash(hash: string): AppRoute {
  const cleaned = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!cleaned || cleaned === '/') return { kind: 'home' };

  const [pathPart, queryPart] = cleaned.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  if (parts.length === 0) return { kind: 'home' };

  const [head, rawId] = parts;
  if (head === 'catalog') {
    const params = new URLSearchParams(queryPart || '');
    const editTaskId = params.get('edit') || undefined;
    return editTaskId ? { kind: 'catalog', editTaskId } : { kind: 'catalog' };
  }
  if (head === 'add') return { kind: 'add' };
  if (head === 'settings') return { kind: 'settings' };
  if (head === 'about') return { kind: 'about' };
  if (head === 'catch-up') return { kind: 'catch-up' };
  if (head === 'task' && rawId) {
    const params = new URLSearchParams(queryPart || '');
    const occurrenceId = params.get('occ') || undefined;
    return occurrenceId
      ? { kind: 'task', taskId: safeDecode(rawId), occurrenceId }
      : { kind: 'task', taskId: safeDecode(rawId) };
  }
  if (head === 'move' && rawId) {
    const params = new URLSearchParams(queryPart || '');
    const targetDate = params.get('date') || undefined;
    return { kind: 'move', occurrenceId: safeDecode(rawId), targetDate };
  }
  if (head === 'skip' && rawId) {
    return { kind: 'skip', occurrenceId: safeDecode(rawId) };
  }

  return { kind: 'home' };
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

const VALID_PLAN_TABS = new Set<PlanTabId>(['week', 'month', 'tasks', 'overview']);

export function serializeHomeModeHash(mode: AppMode, planTab: PlanTabId): string {
  if (mode === 'today') return '#/today';
  return planTab === 'week' ? '#/plan' : `#/plan/${planTab}`;
}

export function parseHomeModeHash(hash: string): HomeModeRoute | null {
  const cleaned = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!cleaned || cleaned === '/') return null;

  const [pathPart] = cleaned.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  if (parts.length === 0) return null;

  const [head, second] = parts;
  if (head === 'today') {
    return { mode: 'today', planTab: 'week' };
  }
  if (head === 'plan') {
    const planTab =
      second && VALID_PLAN_TABS.has(second as PlanTabId)
        ? (second as PlanTabId)
        : 'week';
    return { mode: 'plan', planTab };
  }

  return null;
}
