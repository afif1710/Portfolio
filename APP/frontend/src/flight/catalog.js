import projects from '../data/projects.json';
import profile from '../data/profile.json';
import studio from '../data/craftedweb.json';
import experience from '../data/experiences.json';
import studioHome from '../assets/craftedweb/01.homepage.png';
import studioTwo from '../assets/craftedweb/02.png';
import studioThree from '../assets/craftedweb/03.png';
import studioFour from '../assets/craftedweb/04.png';
import studioFive from '../assets/craftedweb/05.png';
import { homePoint, racePoint, scenicSites } from './region';

export const studioImages = [studioHome, studioTwo, studioThree, studioFour, studioFive];
export { profile, studio, experience };
export const skills = ['React', 'TypeScript', 'Django', 'DevOps', 'Tailwind CSS', 'UI/UX', 'React Native', 'Web Development/Design', 'Mobile App Development', 'Desktop Application'];

const architecture = {
  AlgoSort: ['algosort', 'Freight Exchange', -490, 325],
  TypeHue: ['typehue', 'Print Atelier', 490, 230],
  BillDesk: ['billdesk', 'Trade Quay', 730, -165],
  CalcHub: ['calchub', 'Survey Station', -700, -205],
  'Prompt to Layout': ['prompt-to-layout', 'Design Foundry', 220, -570],
};
export const stops = [
  { id: 'about', kind: 'Profile', title: profile.name, location: 'Departure Terminal', x: -185, z: 585, image: '/assets/profile.jpg' },
  ...projects.map(project => {
    const [id, location, x, z] = architecture[project.title];
    return { id, kind: 'Project', title: project.title, location, x, z, image: project.images[0], project };
  }),
  { id: 'craftedweb', kind: 'Studio', title: 'CraftedWeb Studio', location: 'Market Pavilion', x: -355, z: -610, image: studioImages[0] },
  { id: 'experience', kind: 'Timeline', title: 'My journey', location: 'Ridge Observatory', x: 540, z: -510 },
  { id: 'contact', kind: 'Contact', title: 'Get in touch', location: 'Signal Relay', x: 360, z: 570 },
];
export const byId = Object.fromEntries(stops.map(stop => [stop.id, stop]));
export const destinations=[homePoint,...stops,...scenicSites,racePoint];
export const destinationById=Object.fromEntries(destinations.map(stop=>[stop.id,stop]));
