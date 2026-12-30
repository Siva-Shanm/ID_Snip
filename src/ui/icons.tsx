// One small line set, 24 × 24, drawn for this app.
const paths = {
  back: 'M15 5l-7 7 7 7', settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', undo: 'M8 5L4 9l4 4M4 9h10a6 6 0 010 12h-3', redo: 'M16 5l4 4-4 4M20 9H10a6 6 0 000 12h3',
  size: 'M7 2v15h15M2 7h15v15', adjust: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 3v18', export: 'M12 3v12M7 10l5 5 5-5M4 20h16', turn: 'M19 12a7 7 0 11-3-5.7M16 2v5h-5', flip: 'M12 3v18M9 7L3 17h6zM15 7l6 10h-6z',
};
export const Icon = ({ name }: { name: keyof typeof paths }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
);
