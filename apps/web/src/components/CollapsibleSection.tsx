import { useState, type ReactNode } from 'react';

export interface CollapsibleSectionProps {
  title: string;
  badge?: ReactNode;
  defaultOpen?: boolean;
  headerRight?: ReactNode;
  children: ReactNode;
}

export function CollapsibleSection({
  title,
  badge,
  defaultOpen = true,
  headerRight,
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="cl-list-item cl-stack" style={{ gap: open ? 10 : 0 }}>
      <div className="cl-row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="cl-row"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          style={{
            background: 'none',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            color: 'inherit',
            gap: 8,
            alignItems: 'center',
            textAlign: 'left',
          }}
        >
          <span className="cl-muted" aria-hidden="true" style={{ width: 12, display: 'inline-block' }}>
            {open ? '▾' : '▸'}
          </span>
          <strong>{title}</strong>
          {badge}
        </button>
        {headerRight && (
          <div className="cl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {headerRight}
          </div>
        )}
      </div>
      {open && children}
    </section>
  );
}
