import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import { applicationFormSchema } from '../schemas/applicationSchema';
import { mockStore } from '../api/mocks/mockStore';

describe('LoanFlow Frontend — Role Switcher, Presets & Edge Cases', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.pushState({}, '', '/apply');
    mockStore.resetDemoData();
    mockStore.setRole('applicant');
  });

  it('switches demo roles via the Demo Role Switcher and navigates to Reviewer and Admin portals', async () => {
    render(<App />);

    const switcher = await screen.findByLabelText('Demo Role Switcher');
    expect(switcher.value).toBe('applicant');
    expect(await screen.findByText(/Personal Loan Onboarding Application/i)).toBeInTheDocument();

    fireEvent.change(switcher, { target: { value: 'reviewer' } });
    expect(await screen.findByText(/Reviewer & Officer Queue/i)).toBeInTheDocument();

    fireEvent.change(switcher, { target: { value: 'admin' } });
    expect(await screen.findByText(/Admin KPIs & Tamper-Evident Audit/i)).toBeInTheDocument();
    expect(await screen.findByText(/Hash Chain Verified Intact/i)).toBeInTheDocument();
  });

  it('populates and submits Missing Bank Statement preset into NEEDS_ACTION (non-fraud edge path)', async () => {
    render(<App />);

    const missingBtn = await screen.findByRole('button', { name: /Missing Bank Statement/i });
    fireEvent.click(missingBtn);

    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));
    await waitFor(() => expect(screen.getByText(/Employer Name/i)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));
    await waitFor(() => expect(screen.getByText(/Submit & Verify/i)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Submit & Verify/i }));

    expect(await screen.findByText(/Clarification Needed/i)).toBeInTheDocument();
    expect(
      await screen.findByText(/Missing documents are treated as inconclusive until provided/i)
    ).toBeInTheDocument();
    expect(await screen.findByText(/13-Stage Verification Pipeline/i)).toBeInTheDocument();
  });

  it('rejects underage applicants and dummy all-zero Tax IDs in form schema', () => {
    const result = applicationFormSchema.safeParse({
      fullName: 'Test Applicant',
      dob: '2015-01-01',
      phone: '+1-555-0100',
      taxId: '000000000',
      employerName: 'Northwind Logistics Ltd',
      declaredIncome: 4000,
      loanAmount: 10000,
      loanPurpose: 'Test',
    });

    expect(result.success).toBe(false);
    const messages = result.error.issues.map((i) => i.message).join(' ');
    expect(messages).toMatch(/18 years old/i);
    expect(messages).toMatch(/all-zero Tax IDs/i);
  });
});
