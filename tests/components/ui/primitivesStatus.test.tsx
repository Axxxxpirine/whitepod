import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Panel } from '@/components/ui/Panel';
import { Readout } from '@/components/ui/Readout';
import { Light } from '@/components/ui/Light';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StatusTag } from '@/components/ui/StatusTag';
import { Screen } from '@/components/ui/Screen';
import { Kicker } from '@/components/ui/Kicker';
import { Title } from '@/components/ui/Title';
import { Divider } from '@/components/ui/Divider';

describe('Readout', () => {
  it('renders value and unit with the tone and a mono font', () => {
    render(<Readout value="42" unit="/s" tone="amber" data-testid="r" />);
    const el = screen.getByTestId('r');
    expect(el).toHaveTextContent('42');
    expect(el).toHaveTextContent('/s');
    expect(el).toHaveAttribute('data-tone', 'amber');
    expect(el.className).toContain('font-mono');
  });
  it('defaults to the default tone', () => {
    render(<Readout value="1" data-testid="r" />);
    expect(screen.getByTestId('r')).toHaveAttribute('data-tone', 'default');
  });
});

describe('Light', () => {
  it('exposes its label and state', () => {
    render(<Light state="warn" label="Surcharge" />);
    const el = screen.getByRole('img', { name: 'Surcharge' });
    expect(el).toHaveAttribute('data-state', 'warn');
  });
  it('blinks only when asked', () => {
    render(<Light state="error" blink label="Panne" />);
    expect(screen.getByRole('img', { name: 'Panne' }).className).toContain('animate-light-blink');
  });
});

describe('ProgressBar', () => {
  it('clamps the value to 0..100 percent', () => {
    const { rerender } = render(<ProgressBar value={1.4} label="Charge" />);
    expect(screen.getByRole('progressbar', { name: 'Charge' })).toHaveAttribute('aria-valuenow', '100');
    rerender(<ProgressBar value={-1} label="Charge" />);
    expect(screen.getByRole('progressbar', { name: 'Charge' })).toHaveAttribute('aria-valuenow', '0');
    rerender(<ProgressBar value={0.5} label="Charge" />);
    expect(screen.getByRole('progressbar', { name: 'Charge' })).toHaveAttribute('aria-valuenow', '50');
  });
  it('is phosphor by default and takes an amber or red tone', () => {
    const { rerender } = render(<ProgressBar value={0.5} label="Charge" segmented />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('data-tone', 'phosphor');
    rerender(<ProgressBar value={0.1} label="Charge" segmented tone="amber" />);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('data-tone', 'amber');
    expect(bar.firstElementChild?.className).toContain('--color-amber');
    rerender(<ProgressBar value={0.1} label="Charge" tone="red" />);
    expect(screen.getByRole('progressbar').firstElementChild).toHaveClass('bg-red');
  });
  it('treats NaN as empty', () => {
    render(<ProgressBar value={Number.NaN} label="Charge" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });
});

describe('Panel', () => {
  it('defaults to the default variant and keeps legacy props', () => {
    render(<Panel elevated className="custom" data-testid="p">x</Panel>);
    const el = screen.getByTestId('p');
    expect(el).toHaveAttribute('data-variant', 'default');
    expect(el.className).toContain('custom');
    expect(screen.queryByText('DEV')).toBeNull();
  });
  it('shows a DEV tag in the dev variant', () => {
    render(<Panel variant="dev">contenu</Panel>);
    expect(screen.getByText('DEV')).toBeInTheDocument();
  });
  it('frames dev panels with a dashed outline, and only them', () => {
    const { container, rerender } = render(<Panel variant="dev">x</Panel>);
    const frame = container.querySelector('[data-frame="dashed"]');
    expect(frame).not.toBeNull();
    expect(frame!.className).toContain('border-dashed');
    rerender(<Panel>x</Panel>);
    expect(container.querySelector('[data-frame]')).toBeNull();
  });
  it('gives the arrow its own outline and no panel shadow', () => {
    const { container } = render(<Panel variant="floating" arrow="top">x</Panel>);
    const arrow = container.querySelector('[data-arrow="top"]')!;
    expect(arrow.className).not.toContain('shadow-panel');
    expect(arrow.className).toContain('border-t');
  });
  it('clips the arrow to its outer half and follows the panel fill', () => {
    const { container, rerender } = render(<Panel variant="floating" arrow="bottom">x</Panel>);
    let arrow = container.querySelector('[data-arrow="bottom"]')!;
    expect(arrow.className).toContain('clip-path');
    expect(arrow.className).toContain('bg-console');
    rerender(<Panel variant="floating" arrow="top" elevated>x</Panel>);
    arrow = container.querySelector('[data-arrow="top"]')!;
    expect(arrow.className).toContain('clip-path');
    expect(arrow.className).toContain('bg-console-raised');
  });
  it('keeps the DEV tag off the dashed frame line', () => {
    render(<Panel variant="dev">x</Panel>);
    expect(screen.getByText('DEV').className).toContain('top-2');
  });
  it('draws the arrow only on floating panels', () => {
    const { container, rerender } = render(<Panel variant="floating" arrow="bottom">x</Panel>);
    expect(container.querySelector('[data-arrow="bottom"]')).not.toBeNull();
    rerender(<Panel arrow="bottom">x</Panel>);
    expect(container.querySelector('[data-arrow]')).toBeNull();
  });
});

describe('StatusTag', () => {
  it('contains a light in the same state and the text', () => {
    render(<StatusTag state="error">Panne</StatusTag>);
    expect(screen.getByText('Panne')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAttribute('data-state', 'error');
  });
});

describe('Text and surface primitives', () => {
  it('Screen, Divider, Kicker and Title render and spread attributes', () => {
    render(
      <>
        <Screen data-testid="s">a</Screen>
        <Divider data-testid="d" />
        <Kicker tone="phosphor" data-testid="k">Kick</Kicker>
        <Title as="h3" size="tipTitle">Titre</Title>
      </>,
    );
    expect(screen.getByTestId('s')).toHaveTextContent('a');
    expect(screen.getByTestId('d')).toBeInTheDocument();
    expect(screen.getByTestId('k')).toHaveAttribute('data-tone', 'phosphor');
    expect(screen.getByRole('heading', { level: 3, name: 'Titre' })).toBeInTheDocument();
  });

  it('Kicker keeps its size and the tone colour', () => {
    render(
      <>
        <Kicker data-testid="km">a</Kicker>
        <Kicker tone="phosphor" data-testid="kp">b</Kicker>
      </>,
    );
    for (const [id, tone] of [['km', 'text-ink-muted'], ['kp', 'text-phosphor']]) {
      const cls = screen.getByTestId(id).className;
      expect(cls).toContain('text-kicker');
      expect(cls).toContain(tone);
      expect(cls).toContain('uppercase');
      expect(cls).toContain('font-semibold');
    }
  });

  it('Title keeps colour and size, is uppercase and overrides the legacy small caps', () => {
    render(
      <>
        <Title data-testid="t1">a</Title>
        <Title size="tipTitle" data-testid="t2">b</Title>
      </>,
    );
    const t1 = screen.getByTestId('t1').className;
    expect(t1).toContain('text-ink');
    expect(t1).toContain('text-title');
    expect(t1).toContain('uppercase');
    expect(t1).toContain('[font-variant-caps:normal]');
    expect(t1).toContain('font-mono');
    expect(screen.getByTestId('t2').className).toContain('text-tip-title');
  });
});
