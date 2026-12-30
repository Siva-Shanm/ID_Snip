// One small line set, 24 × 24, drawn for this app.
const paths = {
  back: 'M15 5l-7 7 7 7', settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', undo: 'M8 5L4 9l4 4M4 9h10a6 6 0 010 12h-3', redo: 'M16 5l4 4-4 4M20 9H10a6 6 0 000 12h3',
  size: 'M7 2v15h15M2 7h15v15', adjust: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', export: 'M12 3v12M7 10l5 5 5-5M4 20h16', save: 'M12 3v12M7 10l5 5 5-5M4 20h16', check: 'M9 5h11M9 12h11M9 19h11M3 5l1.5 1.5L7 4M3 12l1.5 1.5L7 11M3 19l1.5 1.5L7 18',
  backdrop: 'M4 4h16v16H4zM12 8a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM7 20c.5-3 2.5-4 5-4s4.5 1 5 4M4 9l5-5M4 14l4-4M15 4l5 5',
  coat: 'M9 3L4 6v15h16V6l-5-3M9 3l3 7 3-7M12 10v11M9 3l-1.5 5L10 10M15 3l1.5 5L14 10', forward: 'M9 5l7 7-7 7', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7',
  crop: 'M7 2v15h15M2 7h15v15', clean: 'M4 17c3-9 6-12 7-9s-4 8-1 8 4-5 6-5 0 5 4 5M4 21h16', compress: 'M4 4l6 6M10 5v5H5M20 20l-6-6M14 19v-5h5M14 4h6v6M10 20H4v-6',
  minus: 'M5 12h14', plus: 'M5 12h14M12 5v14', auto: 'M12 4a4 4 0 014 4.5c0 3-1.8 5.5-4 5.5s-4-2.5-4-5.5A4 4 0 0112 4zM2 4h3M2 14h3M19 4h3M19 14h3M5 21c1-3 3.5-4 7-4s6 1 7 4', reset: 'M4 5v5h5M4.5 10a8 8 0 111 6', compare: 'M12 3v18M4 6h5M4 12h5M4 18h5M15 6h5v12h-5', pick: 'M14 4l6 6-2.5 2.5-6-6zM12.5 7.5L4 16v4h4l8.5-8.5', turn: 'M19 12a7 7 0 11-3-5.7M16 2v5h-5', flip: 'M12 3v18M9 7L3 17h6zM15 7l6 10h-6z',
};
export type IconName = keyof typeof paths;
export const Icon = ({ name }: { name: IconName }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
);
