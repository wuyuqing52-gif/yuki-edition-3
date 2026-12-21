export const PROJECTS = [
  {id: 'dual-screen', title: '游戏直播间框架探索', category: '直播体验', cover: '/assets/live-framework/cover-desktop-full-user.webp'},
  {id: 'ai-game', title: '卡牌游戏产品设计', category: '游戏产品', cover: '/assets/scrapbook/card-paper-cover.webp'},
  {id: 'ai-review', title: 'AI走查助手', category: 'AI 工具', cover: '/assets/scrapbook/review-paper-cover.webp'},
  {id: 'spring-gala', title: '抖音游戏新春会', category: '活动设计', cover: '/assets/edition3/spring-main.webp'},
  {id: 'momoyu-ugc', title: '摸摸鱼 UGC 视频专项', category: '体验增长', cover: '/assets/momoyu-ugc/slide-03-960.webp'},
  {id: 'worldbook-growth', title: '世界书增长专项', category: 'B端平台', cover: '/assets/worldbook-growth/cover.webp'},
  {id: 'douyin-esports', title: '抖音游戏赛事能力建设', category: '赛事设计', cover: '/assets/douyin-esports/cover.png'},
] as const;
export type ProjectId = typeof PROJECTS[number]['id'];
export type Visibility = Record<ProjectId, boolean>;
export type Settings = {revision: number; visibility: Visibility; order: ProjectId[]; updatedAt: string | null};
export const DEFAULT_ORDER: ProjectId[] = PROJECTS.map(p => p.id);
export function validOrder(value: unknown): value is ProjectId[] {
  return Array.isArray(value) && value.length === DEFAULT_ORDER.length && new Set(value).size === DEFAULT_ORDER.length && value.every(id => DEFAULT_ORDER.includes(id));
}
// New projects are appended to existing saved orders without changing earlier positions.
export function normalizeOrder(value: unknown): ProjectId[] {
  if (!Array.isArray(value) || value.some(id => typeof id !== 'string') || new Set(value).size !== value.length) throw new Error('Invalid stored order');
  return [...value.filter((id): id is ProjectId => DEFAULT_ORDER.includes(id)), ...DEFAULT_ORDER.filter(id => !value.includes(id))];
}
export const DEFAULT_VISIBILITY = Object.fromEntries(PROJECTS.map(p => [p.id, p.id !== 'worldbook-growth'])) as Visibility;
export function validVisibility(value: unknown): value is Visibility {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length === PROJECTS.length && PROJECTS.every(p => typeof (value as Record<string, unknown>)[p.id] === 'boolean');
}
