// Curated by Sergey; unselected/private projects stay out.
const order = {
  work: ['local-agent-gateway', 'dharma-ai', 'qa-quest', 'psy-ai-admin', 'beatdancer', 'photo-meta-editor', 'praktikum-testing', 'ai-agent-service-lab', 'voki-toki', 'ai-router', 'ashennote'],
  games: ['beatdancer', 'black-ice', 'afterflow-prism', 'acid-uno', 'pythonio', 'qa-quest', 'neon-lines', 'tetcolor', 'puzzle-quest', 'odin-udar', 'pulse-arena', 'sdvig-21', 'stealth', 'technomagic', 'voidwing', 'nochnaya-smena', 'kinetic', 'gromolesye', 'snos', 'noxi', 'pauk', 'kick-boom', 'fight-body', 'glubina']
};
export function selectProjects(projects, section) {
  const ids = order[section];
  if (!ids) throw new Error(`Unknown section: ${section}`);
  return ids.flatMap(id => projects.filter(project => project.id === id));
}
