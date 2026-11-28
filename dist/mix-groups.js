// Mix Groups, after Pro Tools (Track > Group / Groups list / Group ID indicator):
// - a group has an ID letter (a–z), a name, member tracks, an active switch and
//   attributes: main volume (relative: members keep their offsets), mute, solo and
//   automation mode;
// - moving a member's control moves the other members; Alt (Option) suspends the
//   link for that gesture, as in Pro Tools.
// Projects without `groups` are unchanged.
export const GROUP_ATTRS=[['volume','Volume'],['mute','Mute'],['solo','Solo'],['automation','Mode d’automation']];
export const MAX_GROUPS=26;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

export const projectGroups=project=>Array.isArray(project?.groups)?project.groups:[];
export function normaliseGroups(project){
  if(project.groups===undefined)return project;
  if(!Array.isArray(project.groups)){delete project.groups;return project;}
  const ids=new Set((project.tracks||[]).map(t=>t.id)),used=new Set();
  project.groups=project.groups.filter(g=>g&&typeof g.id==='string').slice(0,MAX_GROUPS).map(g=>{
    let letter=/^[a-z]$/.test(g.letter)&&!used.has(g.letter)?g.letter:nextLetter([...used]);used.add(letter);
    const attrs={};for(const [k] of GROUP_ATTRS)attrs[k]=g.attrs?.[k]!==false;
    return {id:g.id,letter,name:String(g.name||'Groupe').slice(0,40),active:g.active!==false,attrs,members:[...new Set((g.members||[]).filter(id=>ids.has(id)))]};
  });
  if(!project.groups.length)delete project.groups;
  return project;
}
export function nextLetter(used){for(let i=0;i<26;i++){const l=String.fromCharCode(97+i);if(!used.includes(l))return l;}return null;}
export function createGroup(project,{id,name,members,attrs={}}){
  project.groups??=[];if(project.groups.length>=MAX_GROUPS)throw Error('26 groupes maximum (a–z).');
  const valid=members.filter(m=>project.tracks.some(t=>t.id===m));if(valid.length<2)throw Error('Choisis au moins deux pistes.');
  const letter=nextLetter(project.groups.map(g=>g.letter));
  const group={id,letter,name:String(name||'Groupe '+letter.toUpperCase()).slice(0,40),active:true,attrs:Object.fromEntries(GROUP_ATTRS.map(([k])=>[k,attrs[k]!==false])),members:[...new Set(valid)]};
  project.groups.push(group);return group;
}
export function removeGroup(project,id){project.groups=projectGroups(project).filter(g=>g.id!==id);if(!project.groups.length)delete project.groups;}
export function groupsOf(project,trackId){return projectGroups(project).filter(g=>g.members.includes(trackId));}
// Other tracks that follow `trackId` for `attr` (active groups only).
export function peers(project,trackId,attr){
  const out=new Set();for(const g of projectGroups(project))if(g.active&&g.attrs[attr]&&g.members.includes(trackId))for(const m of g.members)if(m!==trackId)out.add(m);
  return project.tracks.filter(t=>out.has(t.id));
}
export function linkVolume(project,track,delta,min=-48,max=12){const moved=[];if(!delta)return moved;for(const t of peers(project,track.id,'volume')){const v=clamp(t.volume+delta,min,max);if(v!==t.volume){t.volume=v;moved.push(t);}}return moved;}
export function linkState(project,track,key){const attr=key==='mute'?'mute':key==='solo'?'solo':null;if(!attr)return [];const list=peers(project,track.id,attr);for(const t of list)t[key]=track[key];return list;}
export function linkAutomationMode(project,track){const list=peers(project,track.id,'automation');for(const t of list){t.automation??={mode:'off',curves:{}};t.automation.mode=track.automation?.mode||'off';}return list;}
