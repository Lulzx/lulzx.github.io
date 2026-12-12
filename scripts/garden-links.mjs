// Refresh the direct-entry pages from the same relationships used by Vue.
import {readFileSync,writeFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {strict as assert} from 'node:assert';
const root = new URL('../',import.meta.url);
const source = readFileSync(new URL('index.html',root),'utf8');
const block = (start,end) => source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
const {notes,paths,projects} = runInNewContext([
  block('const notesData =','function allNotes'),
  block('function allNotes','const TOPIC_COLORS'),
  block('const PROJECT_LINES =','const PROJECT_GROUPS'),
  block('const paths =','const Garden ='),
  '({notes:allNotes(),paths,projects:PROJECT_LINES})'
].join('\n'));
for(const path of paths){
  for(const id of path.notes) assert(notes.some(n=>n.id===id),id);
  for(const name of path.projects) assert(projects.some(p=>p.name===name),name);
}
const escape = s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
for(const note of notes){
  const file = new URL('learn/'+note.id+'.html',root);
  const page = readFileSync(file,'utf8');
  const links = paths.filter(p=>p.notes.includes(note.id))
    .map(p=>`<a href="/#path-${p.id}">${escape(p.question)} →</a>`);
  assert(links.length,note.id);
  for(const n of notes){
    const related = note.relatedNotes?.includes(n.id);
    if(related || n.relatedNotes?.includes(note.id))
      links.push(`<a href="/learn/${n.id}">${related?'Related':'Linked from'} · ${escape(n.title)}</a>`);
  }
  const nav = '<nav class="connections" aria-label="Garden paths">\n'+links.join('\n')+'\n</nav>';
  const next = page.replace(/\n<nav class="connections"[\s\S]*?<\/nav>/,'')
    .replace('</article>','</article>\n'+nav)
    .replace('<a href="/learn">Writing</a><a href="/gallery/">','<a href="/learn">Writing</a><a href="/story/">Story</a><a href="/gallery/">');
  assert(next.includes(nav),note.id);
  if(next!==page) writeFileSync(file,next);
}

// Chapters are also entry points into the projects discussed there.
const storyFile = new URL('story/index.html',root);
const story = readFileSync(storyFile,'utf8');
const next = story.replace(/\n      <nav class="connections chapter-links"[\s\S]*?<\/nav>/g,'')
  .replace(/(<section id="era-(\d+)"[\s\S]*?)(\n    <\/section>)/g, (section,body,id,end)=>{
    const links = paths.filter(p=>p.chapter===Number(id))
      .map(p=>`<a href="/#path-${p.id}">${escape(p.question)} →</a>`);
    if(id==='11') links.push('<a href="/gallery/">The Long Way Round · Travel photographs →</a>');
    return links.length ? body+'\n      <nav class="connections chapter-links" aria-label="Garden paths">'+links.join('\n')+'</nav>'+end : section;
  });
if(next!==story) writeFileSync(storyFile,next);
