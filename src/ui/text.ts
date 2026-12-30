// Every sentence the app shows lives here, so it can be translated later.
export const text = {
  back: 'Back', settings: 'Settings', cancel: 'Cancel', close: 'Close', retry: 'Try again', privacy: 'Your photos stay on this device.',
  home: {
    title: 'What’s the photo for?', gotPhoto: 'Photo added. What’s it for?', other: 'Use a different photo', custom: 'Custom size', customHint: 'Your own size and file limits',
    remove: 'Delete', details: 'Details and sources', kinds: { px: 'px', upTo: 'up to' }, background: (n: string) => `${n} background`,
  },
  confidence: {
    official: (d?: string) => `Official source, checked ${d}`, 'official-unopened': () => 'Official page, not yet confirmed by us',
    'third-party': () => 'Unofficial source', 'our-default': () => 'No rule found. Our choice',
  },
  field: { size: 'Print size', px: 'Pixels', background: 'Background', formats: 'File type', max: 'Largest file', min: 'Smallest file', head: 'Head height' },
  source: 'Source',
  custom: {
    title: 'Custom size', width: 'Width', height: 'Height', unit: 'Unit', dpi: 'DPI', name: 'Name', namePlaceholder: 'College ID', max: 'Largest file, KB', min: 'Smallest file, KB', optional: 'optional',
    use: 'Use this size', result: (w: number, h: number) => `${w} × ${h} px`, bad: 'Use a size between 16 and 5000 px each way.', badLimits: 'The smallest file has to be under the largest.',
  },
  add: {
    title: 'Add a photo', empty: 'Add a photo to get started.', take: 'Take a photo', choose: 'Choose a photo', drop: 'You can also drop a photo here, or paste one.',
    tips: ['Stand a step away from a plain wall.', 'Face a window. Avoid light from behind.', 'Ask someone else to take it, from about 1.5 metres.'],
    loading: 'Opening the photo…',
  },
  paste: {
    title: 'Paste your photo', button: 'Paste photo', instead: 'Choose from Photos instead',
    empty: 'There’s no photo to paste. Share it to IDSnip again, or choose it from Photos.', denied: 'The browser didn’t allow pasting. Choose the photo instead.',
    unsupported: 'This browser can’t paste photos. Choose the photo instead.',
  },
  errors: {
    unsupported: 'That file type isn’t supported. Use a JPG, PNG, WebP or HEIC photo.', corrupt: 'This photo won’t open. The file may be damaged.',
    heic: 'This HEIC photo won’t open here. Try saving it as a JPG first.', heicOffline: 'This browser needs an extra download to open HEIC photos. Connect to the internet and try again.',
    share: 'The shared photo didn’t arrive. Choose it here instead.', exportFailed: 'The export didn’t work. Try again.',
  },
  notices: {
    several: (n: number) => `${n} photos were shared. Using the first one.`, animated: 'That was an animation. Using the first frame.',
    small: 'This is a small photo, so the result may look soft.',
  },
  editor: { tabs: { size: 'Size', adjust: 'Adjust', export: 'Export' }, undo: 'Undo', redo: 'Redo' },
  crop: {
    stage: 'Photo. Drag to move. Arrow keys move it, plus and minus zoom.', auto: 'Reset to auto', centre: 'Centre photo',
    zoomIn: 'Zoom in', zoomOut: 'Zoom out', straighten: 'Straighten', turn: 'Rotate 90°', flip: 'Flip',
    flipNote: 'Flipped photos show a mirror image. For ID use, keep it the right way round.',
    crownAuto: 'Top of head, approximate', crownAutoShort: 'Top (guess)', crown: 'Top of head', crownShort: 'Top', chin: 'Chin', mark: 'Mark the head myself', refit: 'Fit head to guides',
    crownHelp: 'The top line is a guess. Drag it to the top of the hair or head covering.',
    head: (pct: number, min: number, max: number) => `Head is ${pct}% of the photo. ${pct < min ? `Needs ${min}–${max}%: zoom in.` : pct > max ? `Needs ${min}–${max}%: zoom out.` : `Fits ${min}–${max}%.`}`,
    blank: 'The frame goes past the edge of the photo. Zoom in or move the photo. If the head no longer fits, the photo was taken too close.',
    soft: 'This photo is smaller than the export, so it’ll be enlarged and look soft. Move closer or use a bigger photo.',
    unit: 'mm',
  },
  face: {
    asking: (mb: string) => `Lining up automatically needs a one-time ${mb} download. You’re on mobile data.`, get: 'Download', manual: 'Do it myself',
    downloading: (pct: number) => `Getting the face finder: ${pct}%`, finding: 'Finding the face…',
    none: 'Can’t find a face. Line it up yourself, or try another photo.', failed: 'The face finder didn’t load. Line it up yourself, or try again.',
    several: 'More than one face. Whose photo is this?', person: (n: number) => `Person ${n}`,
  },
  adjust: {
    exposure: 'Exposure', brightness: 'Brightness', contrast: 'Contrast', temperature: 'Warmth', tint: 'Tint', saturation: 'Colour', shadows: 'Shadows', highlights: 'Highlights', sharpen: 'Sharpen',
    reset: 'Reset adjustments', compare: 'Hold to compare', pick: 'Pick a grey or white spot', picking: 'Tap something that should be grey or white. Tap the button again to cancel.',
    official: 'Some offices don’t accept edited photos. Small light fixes are safer than big ones.',
  },
  export: {
    title: 'Export', format: 'File type', anyway: 'Use anyway', notListed: (f: string, p: string) => `${f} isn’t listed for ${p}.`, making: 'Making the file…',
    size: (kb: string, limit?: string) => (limit ? `${kb}. Fits the ${limit} limit.` : `${kb}.`),
    tooBig: (kb: string, limit: string) => `${kb}. That’s over the ${limit} limit, and it can’t go any smaller at this size.`,
    tooBigPng: (kb: string, limit: string) => `${kb}. That’s over the ${limit} limit. JPG will fit.`,
    tooSmall: (kb: string, limit: string) => `${kb}. The limit asks for at least ${limit}, and this is already top quality.`,
    override: 'Save it anyway', low: 'Quality had to drop a lot to fit. Zoom in and check the face.',
    share: 'Save or share', download: 'Download', saved: 'Saved.', facts: (w: number, h: number, dpi: number) => `${w} × ${h} px, ${dpi} DPI, no location or camera details`,
    remember: 'Before you send it', background: (n: string) => `The rules ask for a ${n.toLowerCase()} background. IDSnip can’t change backgrounds yet, so use a wall that colour.`,
    alt: 'The finished photo', disclaimer: 'IDSnip can’t promise a photo will be accepted. Check the current rules before you apply.',
  },
  install: {
    title: 'Put IDSnip on this device', why: 'It opens like an app and works without internet.', button: 'Install', done: 'Installed on this device.',
    ios: ['Open this page in Safari.', 'Tap the Share button.', 'Choose “Add to Home Screen”.'],
    other: ['Open your browser’s menu.', 'Choose “Install app” or “Add to Home screen”.'], android: 'Once installed, IDSnip shows up when you share a photo from your gallery.',
  },
  offline: {
    title: 'Offline use', setup: 'Set up offline use', ready: 'Everything’s saved on this device. No internet needed.', notReady: 'Not fully saved yet.',
    core: 'The app', packs: { face: 'Face finder', heic: 'HEIC photo support' }, saved: 'Saved', missing: 'Not saved', full: 'Not enough space. Free some up and try again. The rest of the app still works.',
    failed: 'The download stopped. Try again to pick up where it left off.', noWorker: 'This browser can’t save the app for offline use.',
  },
  shortcut: {
    title: 'iPhone share menu', intro: 'iPhones need a small shortcut to send photos here. Set it up once.', get: 'Get the shortcut',
    steps: ['Open the Shortcuts app, tap +, and name it IDSnip.', 'Open its details and turn on “Show in Share Sheet”. Accept only Images.', 'Add “Convert Image”: JPEG, best quality, Preserve Metadata off.', 'Add “Copy to Clipboard”.', 'Add “Open URLs” with this address:'],
    use: 'Then in Photos: Share, IDSnip, and tap Paste photo.', note: 'The shortcut opens Safari, which may need internet. For offline use, open IDSnip from your home screen and choose the photo there.',
  },
  prefs: { units: 'Default unit', clear: 'Clear saved data', clearHint: 'Removes your custom sizes and downloaded extras. Photos are never saved.', cleared: 'Cleared.' },
  about: { title: 'About', body: 'IDSnip helps you match published photo rules. It isn’t connected to any government and can’t promise your photo will be accepted. Check the current rules before you apply.', code: 'Source code', licences: 'Licences', version: 'Version', reports: 'The host may receive a report when a page fails to load. It never includes photos.' },
  update: { ready: 'Update ready.', apply: 'Update now' },
};
