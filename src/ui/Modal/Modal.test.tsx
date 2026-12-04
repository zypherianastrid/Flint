import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Modal } from './Modal';
import { Popover } from '../Popover/Popover';
import { Tooltip } from '../Tooltip/Tooltip';
import { ToastProvider, useToast } from '../Toast/Toast';
import { Button } from '../Button/Button';

function ToastTrigger() {
  const { push } = useToast();
  return (
    <Button onPress={() => push({ title: 'Saved search.ts', tone: 'success', durationMs: 3000 })}>
      Show Toast
    </Button>
  );
}

describe('Modal, Popover, Tooltip & Toast', () => {
  it('renders Modal with dialog role, no native <dialog> or <button>, and closes on Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Modal
        isOpen={true}
        onClose={onClose}
        title="Save changes to search.ts?"
        footer={<Button variant="primary" onPress={onClose}>Save</Button>}
      >
        Your changes will be lost if you close this tab without saving.
      </Modal>,
    );

    expect(document.querySelector('dialog, button')).toBeNull();
    const dlg = await screen.findByRole('dialog', { name: 'Save changes to search.ts?' });
    expect(dlg).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });

  it('opens Popover and displays Toast notifications cleanly', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <Popover
          trigger={<Button>Open Popover</Button>}
          content={<div>Popover Body</div>}
        />
        <Tooltip content="Helpful tip">
          <span>Hover Target</span>
        </Tooltip>
        <ToastTrigger />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Open Popover' }));
    expect(await screen.findByText('Popover Body')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show Toast' }));
    await waitFor(() => {
      expect(screen.getByText('Saved search.ts')).toBeInTheDocument();
    });
  });
});
