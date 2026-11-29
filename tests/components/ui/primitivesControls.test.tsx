import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Slot } from '@/components/ui/Slot';
import { Toggle } from '@/components/ui/Toggle';
import { Slider } from '@/components/ui/Slider';
import { Button } from '@/components/ui/Button';
import { Tooltip } from '@/components/ui/Tooltip';

describe('Slot', () => {
  it('uses amber for an unaffordable cost and muted ink for idle hotkeys', () => {
    render(
      <>
        <Slot hotkey="4" state="unaffordable" label="Solaire" cost="10" onSelect={() => {}} />
        <Slot hotkey="5" state="idle" label="Stock" onSelect={() => {}} />
      </>,
    );
    expect(screen.getByText('10')).toHaveClass('text-amber');
    expect(screen.getByText('10')).not.toHaveClass('text-red');
    expect(screen.getByText('5')).toHaveClass('text-ink-muted');
    expect(screen.getByText('5')).not.toHaveClass('text-ink-faint');
  });

  it('locked: aria-disabled and never selects', () => {
    const onSelect = vi.fn();
    render(<Slot hotkey="1" state="locked" label="Foreuse" onSelect={onSelect} />);
    const el = screen.getByRole('button', { name: 'Foreuse' });
    expect(el).toHaveAttribute('aria-disabled', 'true');
    expect(el).toHaveAttribute('data-state', 'locked');
    fireEvent.click(el);
    expect(onSelect).not.toHaveBeenCalled();
  });
  it('active: aria-pressed', () => {
    render(<Slot hotkey="2" state="active" label="Convoyeur" onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: 'Convoyeur' })).toHaveAttribute('aria-pressed', 'true');
  });
  it('idle: selects on click and is not pressed', () => {
    const onSelect = vi.fn();
    render(<Slot hotkey="3" state="idle" label="Batterie" onSelect={onSelect} />);
    const el = screen.getByRole('button', { name: 'Batterie' });
    expect(el).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(el);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});

describe('Toggle', () => {
  it('toggles via click', () => {
    const onChange = vi.fn();
    render(<Toggle checked={false} onChange={onChange} label="Musique" />);
    const sw = screen.getByRole('switch', { name: 'Musique' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('Slider', () => {
  it('calls onChange with a number', () => {
    const onChange = vi.fn();
    render(<Slider value={2} min={0} max={10} step={1} onChange={onChange} label="Volume" format={(v) => `${v}%`} />);
    expect(screen.getByText('2%')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Volume'), { target: { value: '7' } });
    expect(onChange).toHaveBeenCalledWith(7);
  });
});

describe('Slider labels', () => {
  it('keeps a distinct accessible name and shows end markers', () => {
    render(
      <Slider value={5} min={0} max={10} onChange={() => {}} label="Volume musique" ariaLabel="Volume de la musique" endMarkers={['0%', '100%']} />,
    );
    expect(screen.getByText('Volume musique')).toBeInTheDocument();
    expect(screen.getByLabelText('Volume de la musique')).toHaveAttribute('type', 'range');
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
  });
});

describe('Button', () => {
  it('exposes its variant and is a native button', () => {
    render(<Button variant="danger">Supprimer</Button>);
    const el = screen.getByRole('button', { name: 'Supprimer' });
    expect(el.tagName).toBe('BUTTON');
    expect(el).toHaveAttribute('data-variant', 'danger');
  });
});

describe('Tooltip', () => {
  it('renders its content as a tooltip', () => {
    render(
      <Tooltip content="Aide" id="t">
        <button>x</button>
      </Tooltip>,
    );
    expect(screen.getByRole('tooltip')).toHaveTextContent('Aide');
  });
});
