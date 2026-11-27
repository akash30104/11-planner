import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/supabaseClient', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

import App from '../App';

describe('11 Planner App UI', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders brand logo, allows adding habits & tasks, and supports flexible vs strict mode', () => {
    render(<App />);

    expect(screen.getByAltText('11 Planner')).toBeInTheDocument();

    const habitInput = screen.getByLabelText('New habit');
    fireEvent.change(habitInput, { target: { value: 'Meditate 10 mins' } });
    fireEvent.submit(habitInput.closest('form')!);

    expect(screen.getAllByText('Meditate 10 mins').length).toBeGreaterThanOrEqual(2);

    const dayCheckboxes = screen.getAllByRole('button', {
      name: /Meditate 10 mins,/i,
    });
    expect(dayCheckboxes).toHaveLength(7);

    // Flexible by default: can check & uncheck freely
    fireEvent.click(dayCheckboxes[0]);
    expect(dayCheckboxes[0]).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(dayCheckboxes[0]);
    expect(dayCheckboxes[0]).toHaveAttribute('aria-pressed', 'false');

    // Re-check then toggle Strict Mode ON
    fireEvent.click(dayCheckboxes[0]);
    expect(dayCheckboxes[0]).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByTitle('Click to toggle Strict Mode'));
    expect(screen.getByText('Strict')).toBeInTheDocument();
    expect(dayCheckboxes[0]).toBeDisabled();

    // Toggle back to Flexible mode
    fireEvent.click(screen.getByTitle('Click to toggle Strict Mode'));
    expect(dayCheckboxes[0]).not.toBeDisabled();
  });

  it('adds a task and carries it over to the next day', () => {
    render(<App />);

    const addTaskInputs = screen.getAllByPlaceholderText('Add a task');
    fireEvent.change(addTaskInputs[0], { target: { value: 'Finish quarterly brief' } });
    fireEvent.submit(addTaskInputs[0].closest('form')!);

    expect(screen.getByText('Finish quarterly brief')).toBeInTheDocument();

    const carryBtn = screen.getByRole('button', {
      name: 'Carry Finish quarterly brief to next day',
    });
    fireEvent.click(carryBtn);

    expect(screen.getByText(/from \d{2}\.\d{2}\.\d{4}/i)).toBeInTheDocument();
  });

  it('supports recurring templates, theme switching, and settings font toggle', () => {
    render(<App />);

    expect(screen.queryByText('Local mode')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Recurring' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Backup' })).not.toBeInTheDocument();

    // Switch theme to Dark
    fireEvent.click(screen.getByRole('button', { name: 'Toggle color theme' }));
    expect(document.documentElement.dataset.theme).toBe('dark');

    // Quick topbar font selector switches to normal Inter and back
    const fontSelect = screen.getByLabelText('Font style');
    fireEvent.change(fontSelect, { target: { value: 'inter' } });
    expect(document.documentElement.dataset.font).toBe('inter');

    // Open Settings and toggle fonts, then open Recurring tasks from Settings
    fireEvent.click(screen.getByRole('button', { name: /Settings/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Outfit (Clean)' }));
    expect(document.documentElement.dataset.font).toBe('sans');
    fireEvent.click(screen.getByRole('button', { name: 'Lora (Editorial)' }));
    expect(document.documentElement.dataset.font).toBe('serif');
    fireEvent.click(screen.getByRole('button', { name: 'MyHandwriting' }));
    expect(document.documentElement.dataset.font).toBe('handwriting');

    // Open Recurring Tasks from Settings and create an all-week routine
    fireEvent.click(screen.getByRole('button', { name: 'Recurring tasks' }));
    fireEvent.change(screen.getByLabelText('New routine task'), {
      target: { value: 'Daily standup notes' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sat' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sun' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add recurring task' }));
    fireEvent.click(screen.getByRole('button', { name: 'Populate this week' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close Recurring Tasks' }));

    expect(screen.getAllByText('Daily standup notes')).toHaveLength(7);
  });
});
