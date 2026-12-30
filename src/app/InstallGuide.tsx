import { Steps } from '../ui/controls';
import { text } from '../ui/text';
import { installApp, isAndroid, isInstalled, isIos, usePwa } from './pwa';

export function InstallGuide() {
  const ready = usePwa((s) => !!s.install), t = text.install;
  return (
    <section className="stack">
      <h2>{t.title}</h2>
      {isInstalled() ? <p>{t.done}</p> : <>
        <p>{t.why}{isAndroid() && ` ${t.android}`}</p>
        {ready ? <button className="secondary" onClick={() => void installApp()}>{t.button}</button>
          : <Steps items={isIos() ? t.ios : t.other} />}
      </>}
    </section>
  );
}
