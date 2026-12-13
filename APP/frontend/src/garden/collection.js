import projects from '../data/projects.json';
import profile from '../data/profile.json';
import studio from '../data/craftedweb.json';
import cover from '../assets/craftedweb/01.homepage.png';
import second from '../assets/craftedweb/02.png';
import third from '../assets/craftedweb/03.png';
import fourth from '../assets/craftedweb/04.png';
import fifth from '../assets/craftedweb/05.png';
import { stops } from './layout';

export const works = projects.map((p) => ({ ...p, id: stops.find((s) => s.title === p.title).id }));
export const studioWork = {
  ...studio,
  title: 'CraftedWeb Studio',
  short: studio.caption,
  long: studio.description,
  categories: studio.stats,
  id: 'craftedweb',
  images: [cover, second, third, fourth, fifth],
};
export const exhibits = Object.fromEntries([...works, studioWork].map((p) => [p.id, p]));
export const portrait = profile.photo;
export const skills = [
  'React',
  'TypeScript',
  'Django',
  'DevOps',
  'Tailwind CSS',
  'UI/UX',
  'React Native',
  'Web Development/Design',
  'Mobile App Development',
  'Desktop Application',
];
export const captions = {
  about: 'Afif Bin Akram',
  cv: 'View or download my résumé',
  skills: 'Design and development',
  typehue: 'Fonts & colour',
  algosort: 'Algorithms in motion',
  billdesk: 'Time & invoices',
  calchub: 'Calculators & conversions',
  'prompt-to-layout': 'From words to interfaces',
  craftedweb: 'Website templates',
  experience: 'Education & milestones',
  contact: 'Write a postcard',
};
