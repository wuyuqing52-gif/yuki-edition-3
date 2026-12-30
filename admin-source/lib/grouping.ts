import {PROJECTS,type ProjectId,type Settings} from './projects';
export const GROUPS=[
 {id:'game-live',title:'抖音游戏直播',role:'直播间玩法业务主设计师',tags:['C端看播','主播工具']},
 {id:'worldbook',title:'抖音世界书',role:'AI生成式游戏主设计师',tags:['游戏设计','AI Native','WEB设计']},
 {id:'design',title:'团队提效与视觉设计',role:'',tags:[]},
 {id:'other',title:'其他项目',role:'',tags:[]},
] as const;
export type GroupId=typeof GROUPS[number]['id'];
export type Grouping={order:GroupId[];projects:Record<ProjectId,GroupId>};
export const DEFAULT_GROUPING:Grouping={order:GROUPS.map(g=>g.id),projects:{'dual-screen':'game-live','douyin-esports':'game-live','ai-game':'worldbook','ai-editor':'worldbook','worldbook-growth':'worldbook','ai-review':'design','spring-gala':'design','momoyu-ugc':'other'}};
export function validGrouping(value:unknown):value is Grouping{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const g=value as Grouping;
 return Array.isArray(g.order)&&g.order.length===GROUPS.length&&new Set(g.order).size===GROUPS.length&&g.order.every(id=>GROUPS.some(group=>group.id===id))&&!!g.projects&&typeof g.projects==='object'&&!Array.isArray(g.projects)&&Object.keys(g.projects).length===PROJECTS.length&&PROJECTS.every(p=>GROUPS.some(group=>group.id===g.projects[p.id]));
}
export const groupingOf=(settings:Pick<Settings,'grouping'>):Grouping=>structuredClone(settings.grouping??DEFAULT_GROUPING);
// Keep the existing full project order; only swap positions occupied by this group.
export function moveWithinGroup(order:ProjectId[],groups:Grouping,id:ProjectId,direction:-1|1):ProjectId[]{
 const siblings=order.filter(p=>groups.projects[p]===groups.projects[id]);const index=siblings.indexOf(id),next=index+direction;
 if(index<0||next<0||next>=siblings.length)return order;
 const result=[...order],a=result.indexOf(id),b=result.indexOf(siblings[next]);[result[a],result[b]]=[result[b],result[a]];return result;
}
