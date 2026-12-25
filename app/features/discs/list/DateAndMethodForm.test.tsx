import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DisposalMethod, disposalMethodOptions } from '~/discMethods';
import DateAndMethodForm from './DateAndMethodForm';

type Save = (date: string, method: number | null) => Promise<string | null>;

/** The disc list's sale-or-donation form, with whichever saves the test passes. */
function renderForm({ onSubmit, alternate }: { onSubmit: Save; alternate?: Save }) {
  render(
    <DateAndMethodForm
      title="Merkitse myytäväksi tai lahjoitettavaksi"
      discName="Crave, Fission"
      idPrefix="disposal-test"
      dateLabel="Päivämäärä"
      methodLabel="Tapa"
      options={disposalMethodOptions}
      submitLabel="Merkitse"
      onSubmit={onSubmit}
      alternateSubmit={alternate && { label: 'Merkitse, ei noutolistalle', onSubmit: alternate }}
      onCancel={() => {}}
    />,
  );

  fireEvent.change(screen.getByLabelText('Päivämäärä'), { target: { value: '2026-12-25' } });
  fireEvent.click(screen.getByLabelText('Lahjoitetaan'));
}

/** A save the test lets finish when it chooses, to look at the form meanwhile. */
function heldSave() {
  let release: (message: string | null) => void = () => {};
  const save = vi.fn<Save>(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );

  return { save, release: (message: string | null = null) => release(message) };
}

describe('DateAndMethodForm', () => {
  it('offers one save button when the caller has only one', () => {
    renderForm({ onSubmit: vi.fn<Save>().mockResolvedValue(null) });

    expect(screen.getByRole('button', { name: 'Merkitse' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Merkitse, ei noutolistalle' })).toBeNull();
  });

  it('saves the date and method through the ordinary button', async () => {
    const onSubmit = vi.fn<Save>().mockResolvedValue(null);
    const alternate = vi.fn<Save>().mockResolvedValue(null);
    renderForm({ onSubmit, alternate });

    fireEvent.click(screen.getByRole('button', { name: 'Merkitse' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('2026-12-25', DisposalMethod.Donated));
    expect(alternate).not.toHaveBeenCalled();
  });

  it('saves the same date and method through the second button, and only through it', async () => {
    const onSubmit = vi.fn<Save>().mockResolvedValue(null);
    const alternate = vi.fn<Save>().mockResolvedValue(null);
    renderForm({ onSubmit, alternate });

    fireEvent.click(screen.getByRole('button', { name: 'Merkitse, ei noutolistalle' }));

    await waitFor(() => expect(alternate).toHaveBeenCalledWith('2026-12-25', DisposalMethod.Donated));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('says which button is saving, and holds both while it does', async () => {
    const { save, release } = heldSave();
    renderForm({ onSubmit: vi.fn<Save>().mockResolvedValue(null), alternate: save });

    fireEvent.click(screen.getByRole('button', { name: 'Merkitse, ei noutolistalle' }));

    const saving = await screen.findByRole('button', { name: 'Tallennetaan...' });
    const ordinary = screen.getByRole('button', { name: 'Merkitse' }) as HTMLButtonElement;

    expect((saving as HTMLButtonElement).disabled).toBe(true);
    expect(ordinary.disabled).toBe(true);

    release('Kiekko merkittiin, mutta sen poistaminen noutolistalta epäonnistui.');

    expect(await screen.findByText('Kiekko merkittiin, mutta sen poistaminen noutolistalta epäonnistui.')).toBeTruthy();
    expect(ordinary.disabled).toBe(false);
  });

  it('goes back to the ordinary save after the second one has run', async () => {
    const onSubmit = vi.fn<Save>().mockResolvedValue(null);
    const alternate = vi.fn<Save>().mockResolvedValue('Virhe');
    renderForm({ onSubmit, alternate });

    fireEvent.click(screen.getByRole('button', { name: 'Merkitse, ei noutolistalle' }));
    await screen.findByText('Virhe');

    // A submit with no button pressed first — Enter in the date field.
    fireEvent.submit(screen.getByLabelText('Päivämäärä').closest('form')!);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(alternate).toHaveBeenCalledTimes(1);
  });
});
