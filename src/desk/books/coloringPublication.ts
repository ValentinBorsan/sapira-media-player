import type { SapiraBookProject } from './booksStore';
import { calculateBookDesignGeometry } from './bookDesign';
import { computeColoringPagePhysicalMetrics, emptyColoringStudioData, getBlankRole, isSpecialTextPageKind, makeDefaultColoringDesign, sha256HexBytes } from './coloringModel';
import { evaluateColoringExportPreflight } from './coloringPdfExport';

export const profiles = {
  custom: {version:1}, digital:{version:1}, proof:{version:1},
  kdp:{version:1, trim:[210000,297000], min:24, max:780, paper:'white', ink:'black',
    checked:'2026-12-28', source:'https://kdp.amazon.com/en_US/help/topic/G201857950/'}
};
export type Target = keyof typeof profiles;
function freeze<T>(value:T):T {
  if(value && typeof value === 'object' && !Object.isFrozen(value)){
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
}

export function publicationPlan(input:SapiraBookProject, target:Target, ids:string[], locale:string) {
  const project = structuredClone(input);
  const data = project.coloringStudio ??= emptyColoringStudioData();
  const design = project.publicationDesign ??= makeDefaultColoringDesign('a4');
  if(target==='digital') design.bleed={innerUm:0,outerUm:0,topUm:0,bottomUm:0};
  const chapters = [...(data.chapters||[])].sort((a,b)=>a.order-b.order);
  const pages = data.pages = [...(data.pages||[])].sort((a,b)=>a.order-b.order);
  const materials = new Map(data.materials.map(m=>[m.id,m]));
  const all = pages.map((page,i)=>{
    const mat = page.materialId ? materials.get(page.materialId):undefined;
    const asset = mat && data.assets[mat.assetRef];
    const metrics = computeColoringPagePhysicalMetrics(page,data,design,i);
    const geometry = calculateBookDesignGeometry(design,metrics.parity);
    const left = metrics.parity==='recto'?design.bleed.innerUm:design.bleed.outerUm;
    return {page,physicalIndex:i+1,folio:page.showPageNumber && page.kind!=='blank'?i+1:null,
      origin:page.kind==='blank'?getBlankRole(page):null,metrics,geometry,
      media:[0,0,geometry.extendedWidthUm,geometry.extendedHeightUm],
      trim:[left,design.bleed.bottomUm,left+design.trimWidthUm,design.bleed.bottomUm+design.trimHeightUm],
      assetId:asset?.id,hash:asset?.sha256,dpi:asset?.declaredDpiX,recipe:mat?.editRecipe,revision:mat?.recipeRevision};
  });
  const selected = new Set(ids);
  const rows = all.filter(r=>target!=='proof'||(r.page.chapterId && selected.has(r.page.chapterId)));
  const report = evaluateColoringExportPreflight(project,new Set(rows.map(r=>r.page.id)));
  const issues:string[]=[];
  if(!Object.hasOwn(profiles,target)) issues.push('profile');
  if(new Set(pages.map(p=>p.id)).size!==pages.length || new Set(chapters.map(c=>c.id)).size!==chapters.length ||
    pages.some((p,i)=>!p.id || !Number.isFinite(p.order) || (i>0 && pages[i-1].order===p.order))) issues.push('structure');
  if(target==='proof' && ids.some(id=>!chapters.some(c=>c.id===id)||!rows.some(r=>r.page.chapterId===id))) issues.push('scope');
  if(rows.some(({page:p,recipe})=> !['blank','illustration','color-test'].includes(p.kind) && !isSpecialTextPageKind(p.kind) || recipe && recipe.version!==1)) issues.push('unsupported');
  if(rows.some(({geometry:g,page:p})=>![g.textWidthUm,g.textHeightUm,design.trimWidthUm,design.trimHeightUm].every(n=>Number.isFinite(n)&&n>0)
    || ![p.offsetXMm,p.offsetYMm,p.scalePct].every(Number.isFinite)) || Object.values(design.bleed).some(n=>!Number.isFinite(n)||n<0)) issues.push('geometry');
  if(target==='kdp'){
    const {min,max,trim}=profiles.kdp;
    if(pages.length<min || pages.length>max) issues.push('count');
    if(design.binding==='hardcover'||design.trimWidthUm!==trim[0]||design.trimHeightUm!==trim[1]||Object.values(design.bleed).some(Boolean)) issues.push('format');
    const inside=pages.length<=150?9525:pages.length<=300?12700:pages.length<=500?15875:pages.length<=700?19050:22225;
    const g=calculateBookDesignGeometry(design,'recto');
    if(g.textXUm<inside || Math.min(g.textYUm,design.trimWidthUm-g.textXUm-g.textWidthUm,design.trimHeightUm-g.textYUm-g.textHeightUm)<6350) issues.push('geometry');
  }
  const mapping=rows.map(({page,physicalIndex,folio,origin,metrics,media,trim,assetId,hash,revision},i)=>({
    outputIndex:i+1,physicalIndex,pageId:page.id,chapterId:page.chapterId,kind:page.kind,origin,folio,media,trim,assetId,hash,revision,ppi:[metrics.effectivePpiX,metrics.effectivePpiY]}));
  const signature=JSON.stringify({engine:'coloring-2',project:project.id,revision:project.revision,title:project.title,author:project.author,
    locale,design,cover:project.coverDesign,chapters,all,target,profile:profiles[target],mapping,report,issues});
  const fingerprint=sha256HexBytes(new TextEncoder().encode(signature));
  return freeze({project,data,design,chapters,all,rows,report,issues,target,mapping,fingerprint,
    placements:rows.filter(r=>r.assetId).length,unique:new Set(rows.map(r=>r.assetId).filter(Boolean)).size});
}
export type PublicationPlan=ReturnType<typeof publicationPlan>;
