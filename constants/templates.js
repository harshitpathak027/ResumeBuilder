export const RESUME_TEMPLATES = [
  { id: 1, name: 'Modern Duo', description: 'A clean, contemporary layout.' },
  { id: 2, name: 'Classic Pro', description: 'A traditional, polished layout.', selectable: false },
  { id: 3, name: 'The Sidebar', description: 'A focused layout with a side column.', selectable: false },
  { id: 4, name: 'Vibrant Tech', description: 'A bold layout for technical roles.', selectable: false },
  { id: 5, name: 'Minimalist', description: 'A calm, uncluttered layout with clear spacing.' },
  { id: 6, name: 'Executive', description: 'A confident navy header with a polished hierarchy.' },
  { id: 7, name: 'Academic', description: 'A traditional serif layout for research and education.' },
];

export const SELECTABLE_RESUME_TEMPLATES = RESUME_TEMPLATES.filter((template) => template.selectable !== false);
