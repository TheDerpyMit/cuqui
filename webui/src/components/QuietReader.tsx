import { useState } from 'react';

export function QuietReader() {
  const [solidPaper, setSolidPaper] = useState(false);

  return (
    <div
      className="cuqui-theme-transition"
      style={{
        height: '100%',
        padding: '24px 48px 36px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '22px',
        overflowY: 'auto',
        backgroundColor: solidPaper ? 'var(--bg-canvas)' : 'transparent',
      }}
    >
      <div style={{ width: '100%', display: 'flex', justifyContent: 'flex-end' }}>
        <div
          className="cuqui-inset"
          style={{
            display: 'flex',
            gap: '4px',
            padding: '4px',
            borderRadius: 'var(--radius-pill)',
          }}
        >
          <button
            type="button"
            onClick={() => setSolidPaper(false)}
            style={{
              padding: '6px 14px',
              borderRadius: 'var(--radius-pill)',
              fontSize: '12px',
              fontWeight: !solidPaper ? 600 : 500,
              background: !solidPaper ? 'var(--accent-soft)' : 'transparent',
              color: !solidPaper ? 'var(--ink-primary)' : 'var(--ink-secondary)',
            }}
          >
            Glass Reader
          </button>
          <button
            type="button"
            onClick={() => setSolidPaper(true)}
            style={{
              padding: '6px 14px',
              borderRadius: 'var(--radius-pill)',
              fontSize: '12px',
              fontWeight: solidPaper ? 600 : 500,
              background: solidPaper ? 'var(--accent-soft)' : 'transparent',
              color: solidPaper ? 'var(--ink-primary)' : 'var(--ink-secondary)',
            }}
          >
            Solid Paper
          </button>
        </div>
      </div>

      <article style={{ width: '100%', maxWidth: '660px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <header style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingBottom: '16px', borderBottom: '1px solid var(--border-glass-subtle)' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '0.08em', color: 'var(--accent-primary)' }}>
            ESSAY · QUIET WEB · 4 MIN READ
          </span>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '36px', fontWeight: 600, lineHeight: '42px', letterSpacing: '-0.025em' }}>
            Designing a Quieter Browser
          </h1>
          <span style={{ fontSize: '13px', color: 'var(--ink-muted)' }}>
            By Cuqui Editorial · December 14, 2026
          </span>
        </header>

        <p style={{ fontSize: '16px', lineHeight: '28px', color: 'var(--ink-secondary)' }}>
          Most web browsers treat attention like an infinite resource. Rigid chrome toolbars, harsh contrast lines, and competing notification badges crowd the edges of every page we read.
        </p>

        <blockquote
          className="cuqui-card"
          style={{
            display: 'flex',
            gap: '14px',
            padding: '14px 18px',
            borderRadius: 'var(--radius-card)',
          }}
        >
          <div style={{ width: '3px', flexShrink: 0, borderRadius: '999px', background: 'var(--accent-primary)' }} />
          <p style={{ fontFamily: 'var(--font-display)', fontSize: '17px', fontStyle: 'italic', lineHeight: '26px' }}>
            When browser chrome softens into frosted depth and warm neutral edges, the content in front of you feels calm, deliberate, and unhurried.
          </p>
        </blockquote>

        <p style={{ fontSize: '16px', lineHeight: '28px', color: 'var(--ink-secondary)' }}>
          Cuqui pairs Chromium speed and Rust-powered pre-Blink tracker filtering with slow-drifting shaders behind the shell. Whether you work in the Vertical Sidebar or Compact Top Bar, typography and comfort always take center stage.
        </p>
      </article>
    </div>
  );
}
