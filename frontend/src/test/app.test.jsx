import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import { applicationFormSchema } from '../schemas/applicationSchema';
import { mockStore } from '../api/mocks/mockStore';
import { setMockModeOverride } from '../api/client';
import { loginWithGoogle } from '../api/auth';
import { createAndSubmitApplication } from '../api/applications';
import { createSyntheticPdfFile } from '../api/mocks/presets';

describe('LoanFlow Tracker — Simple UI, Dark Mode & Backend Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    setMockModeOverride(true);
    window.history.pushState({}, '', '/apply');
    mockStore.resetDemoData();
    mockStore.setRole('applicant');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('toggles dark mode and switches demo roles cleanly', async () => {
    render(<App />);

    const logo = await screen.findByAltText('LoanFlow Tracker logo');
    expect(logo).toHaveAttribute('src', '/loanflow-logo.png');

    // Toggle Dark Mode ON
    fireEvent.click(screen.getByRole('button', { name: /Dark mode/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');

    // Toggle Day Mode ON
    fireEvent.click(screen.getByRole('button', { name: /Day mode/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');

    // Switch roles
    const switcher = screen.getByLabelText('Demo Role Switcher');
    fireEvent.change(switcher, { target: { value: 'reviewer' } });
    expect(await screen.findByText(/Reviewer Desk/i)).toBeInTheDocument();

    fireEvent.change(switcher, { target: { value: 'admin' } });
    expect(await screen.findByText(/Bank Insights & Audit Trail/i)).toBeInTheDocument();
  });

  it('shows simplified 2-column Case Review without duplicate cards', async () => {
    mockStore.setRole('reviewer');
    window.history.pushState({}, '', '/review/APP-2026-001');
    render(<App />);

    expect(await screen.findByText(/Document Comparison/i)).toBeInTheDocument();
    expect(await screen.findByText(/Final Decision/i)).toBeInTheDocument();
    expect(await screen.findByText(/All checks passed/i)).toBeInTheDocument();
  });

  it('populates and submits Missing Bank Statement preset into Action Needed with 4-step tracker', async () => {
    render(<App />);

    const missingBtn = await screen.findByRole('button', { name: /Missing Bank Statement/i });
    fireEvent.click(missingBtn);

    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    await waitFor(() => expect(screen.getByText(/Employer Name/i)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    await waitFor(() => expect(screen.getByText(/Submit Application/i)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Submit Application/i }));

    expect(await screen.findByText(/Action Needed/i)).toBeInTheDocument();
    expect(await screen.findByText(/Where Your Application Stands/i)).toBeInTheDocument();
  });

  it('rejects underage applicants and dummy all-zero Tax IDs in form schema', () => {
    const result = applicationFormSchema.safeParse({
      full_name: 'Test Applicant',
      date_of_birth: '2015-01-01',
      email: 'test@northwind.demo',
      phone: '+1-555-0100',
      address: '100 Main Street, Northwind',
      tax_id: '000000000',
      employer_name: 'Northwind Logistics Ltd',
      declared_annual_income: 48000,
      loan_amount_requested: 10000,
      loan_purpose: 'Home repair',
    });

    expect(result.success).toBe(false);
    const messages = result.error.issues.map((i) => i.message).join(' ');
    expect(messages).toMatch(/18 years old/i);
    expect(messages).toMatch(/all-zero Tax IDs/i);
  });

  it('calls exact FastAPI /api/v1 endpoints when live mode is active', async () => {
    setMockModeOverride(false);
    const fetchMock = vi.fn(async (url) => {
      if (url.endsWith('/api/v1/auth/google')) {
        return new Response(
          JSON.stringify({
            user: { id: 'u1', email: 'a@b.com', name: 'Test', role: 'applicant' },
            message: 'ok',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/applications')) {
        return new Response(
          JSON.stringify({ application_id: 'app-123', status: 'submitted', message: 'ok' }),
          { status: 201, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/v1/applications/app-123/documents')) {
        return new Response(
          JSON.stringify({
            document_id: 'doc-1',
            doc_type: 'photo_id',
            s3_key: 'applications/app-123/photo_id/x.pdf',
            file_size: 100,
            uploaded_at: '2026-11-30T00:00:00Z',
            message: 'ok',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          application_id: 'app-123',
          status: 'submitted',
          created_at: '2026-11-30T00:00:00Z',
          documents_uploaded: ['photo_id'],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    await loginWithGoogle('sample-google-id-token');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/auth/google'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ id_token: 'sample-google-id-token' }),
      })
    );

    const pdf = createSyntheticPdfFile('id.pdf', ['Name: Ananya Verma']);
    const result = await createAndSubmitApplication({
      form: {
        full_name: 'Ananya Verma',
        date_of_birth: '1994-05-14',
        email: 'ananya@northwind.demo',
        phone: '+1-555-0101',
        address: '42 Maple Ave, Northwind',
        tax_id: 'SYNTH9012A',
        employer_name: 'Microsoft',
        declared_annual_income: 62400,
        loan_amount_requested: 15000,
        loan_purpose: 'Workspace',
      },
      documents: [{ doc_type: 'photo_id', file: pdf }],
    });

    expect(result.application_id).toBe('app-123');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/applications/app-123/documents'),
      expect.objectContaining({ method: 'POST' })
    );
  });
});
