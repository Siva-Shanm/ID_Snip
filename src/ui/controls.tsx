import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './icons';

/** A row of equal tools, icon over label. `long` is the full name for screen readers when the label is cut short. */
export const Tools = ({ children }: { children: ReactNode }) => <div className="tools">{children}</div>;
export const Tool = ({ icon, label, long, ...rest }: { icon: IconName; label: string; long?: string } & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" aria-label={long} {...rest}><Icon name={icon} /><span>{label}</span></button>
);
export function Choice<T extends string>({ legend, name, value, options, onChange }: { legend: string; name: string; value: T; options: { value: T; label: string; help?: string; disabled?: boolean }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      {options.map((o) => (
        <label key={o.value}><input type="radio" name={name} checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} aria-describedby={o.help && `${name}-${o.value}`} />
          <span>{o.label}{o.help && <><br /><span className="muted small" id={`${name}-${o.value}`}>{o.help}</span></>}</span></label>
      ))}
    </fieldset>
  );
}
export const Heading = ({ title, how }: { title: string; how?: string }) => <div><h2>{title}</h2>{how && <p className="muted small how">{how}</p>}</div>;
export const Steps = ({ items, children }: { items: string[]; children?: ReactNode }) => <ol className="steps">{items.map((s) => <li key={s}>{s}</li>)}{children}</ol>;
