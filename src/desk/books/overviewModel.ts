import type { SapiraBookProject } from './booksStore';
import { getBlankRole, type ColoringBookPage } from './coloringModel';

export type PublishingSurface = 'design' | 'layout' | 'cover' | 'export';
export type ColoringView = 'coloring' | 'coloring-workshop' | 'coloring-pages' | 'coloring-cover' | 'coloring-export' | 'publishing';
export type JourneyView = ColoringView | 'manuscript' | 'characters' | 'sessions' | 'revisions';
export type Destination = { view: JourneyView; id?: string; surface?: PublishingSurface };

const resumeKey = (id: string) => 'sapira.books.resume.v1:' + id;
export function rememberColoring(projectId: string, view: ColoringView, id?: string) {
  try { localStorage.setItem(resumeKey(projectId), JSON.stringify({view,id})); } catch { /* Optional local preference. */ }
}

export function resumeBook(project: SapiraBookProject): Destination {
  if (project.projectKind !== 'coloring') {
    const chapter = project.chapters.find(c => c.id === project.lastChapterId) ?? project.chapters[0];
    return {view:'manuscript', id:chapter?.id};
  }
  const fallback: Destination = {view:'coloring'};
  try {
    const ref = JSON.parse(localStorage.getItem(resumeKey(project.id)) || 'null');
    const data = project.coloringStudio;
    switch (ref?.view) {
      case 'coloring-pages':
        return !ref.id || data?.pages?.some(p=>p.id === ref.id) ? {view:ref.view,id:ref.id} : fallback;
      case 'coloring':
      case 'coloring-workshop':
        return data?.materials.some(m=>m.id === ref.id) ? {view:ref.view,id:ref.id} : fallback;
      case 'publishing':
      case 'coloring-cover':
      case 'coloring-export':
        return {view:ref.view};
    }
  } catch { /* Old or unavailable UI storage. */ }
  return fallback;
}

export function pageCounts(pages: ColoringBookPage[]) {
  let illustrations = 0, genProtection = 0, manualBlanks = 0, specials = 0;
  for (const p of pages) {
    if (p.kind === 'illustration') illustrations++;
    else if (p.kind !== 'blank') specials++;
    else if (getBlankRole(p) === 'manual') manualBlanks++;
    else genProtection++;
  }
  return {total:pages.length, illustrations, genProtection, manualBlanks, specials};
}

export function overviewMetrics(project: SapiraBookProject) {
  if (project.projectKind === 'coloring') {
    const data = project.coloringStudio;
    const pages = [...(data?.pages ?? [])].sort((a,b)=>a.order-b.order);
    const materials = data?.materials ?? [];
    const ids = new Set(materials.map(m=>m.id));
    const placements = pages.filter(p=>p.kind === 'illustration' && p.materialId && ids.has(p.materialId));
    const used = new Set(placements.map(p=>p.materialId)).size;
    return {kind:'coloring' as const, pages, chapters:data?.chapters?.length ?? 0,
      ...pageCounts(pages), imported:materials.length, used, placements:placements.length, unused:materials.length-used};
  }
  const states = { draft:0, writing:0, review:0, complete:0 };
  for (const c of project.chapters) if (Object.hasOwn(states,c.status)) states[c.status]++;
  const story = project.story;
  const storyCount = [story?.characters,story?.locations,story?.scenes,story?.events,story?.notes]
    .reduce((n,items)=>n+(items?.filter(item=>!item.archived).length ?? 0),0);
  return {kind:'literary' as const, chapters:project.chapters.length, states, storyCount,
    sessions:project.writingStudio?.sessions.length ?? 0, versions:project.revisionStudio?.snapshots.length ?? 0};
}

// Only export history is durable. A receipt is not a fresh preflight.
export function publicationHistory(project: SapiraBookProject, saved: boolean) {
  const coloring = project.projectKind === 'coloring';
  const targets = coloring ? ['custom','digital','kdp','proof'] : ['interior-pdf','cover-pdf','digital-pdf','epub'];
  const prefix = coloring ? 'sapira.coloring.exports.v1.' : 'sapira.books.publishing.history.v1:';
  try {
    const entries = JSON.parse(localStorage.getItem(prefix + project.id) || '[]');
    if (!Array.isArray(entries)) return null;
    return targets.map(target=>{
      const item = entries.find(e=>e?.target === target && (!coloring || e.projectId === project.id) &&
        Number.isInteger(e.revision) && typeof e.fingerprint === 'string' && e.fingerprint &&
        e.status === 'completed' && (!coloring || (e.receiptId && e.postflight?.ok === true)));
      const report = item?.diagnostics;
      const state = !item ? 'absent' : !saved || item.revision !== project.revision ? 'stale'
        : report?.blockers?.length ? 'blocked' : report?.warnings?.length || item.warnings?.length ? 'warning'
        : report?.notRun?.length ? 'unchecked' : 'exported';
      return {target,state,revision:item?.revision as number | undefined};
    });
  } catch { return null; }
}
