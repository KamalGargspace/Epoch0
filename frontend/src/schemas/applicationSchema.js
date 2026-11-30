import { z } from 'zod';

export const REQUIRED_DOC_TYPES = ['photo_id', 'tax_id', 'bank_statement', 'salary_slip'];

export const DOC_TYPE_LABELS = {
  photo_id: 'Government Photo ID',
  tax_id: 'Tax ID Document',
  bank_statement: 'Bank Statement (Last 3 Months)',
  salary_slip: 'Latest Salary Slip',
};

export function calculateAge(dobString) {
  if (!dobString) return 0;
  const dob = new Date(dobString);
  if (Number.isNaN(dob.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age;
}

export const applicationFormSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required (2–120 chars)').max(120),
  date_of_birth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format')
    .refine((val) => calculateAge(val) >= 18, {
      message: 'Applicant must be at least 18 years old.',
    }),
  email: z.string().trim().email('Valid email address is required'),
  phone: z
    .string()
    .trim()
    .min(7, 'Phone number must be 7–20 characters')
    .max(20, 'Phone number must be 7–20 characters'),
  address: z.string().trim().min(5, 'Address is required (at least 5 characters)').max(300),
  tax_id: z
    .string()
    .trim()
    .min(4, 'Tax ID must be 4–30 characters')
    .max(30)
    .refine((val) => !/^0+$/.test(val.replace(/[-\s]/g, '')), {
      message: 'Dummy all-zero Tax IDs are not permitted',
    }),
  employer_name: z.string().trim().min(2, 'Employer name is required').max(120),
  declared_annual_income: z.coerce
    .number({ invalid_type_error: 'Declared annual income must be a number' })
    .positive('Declared annual income must be greater than 0'),
  loan_amount_requested: z.coerce
    .number({ invalid_type_error: 'Loan amount must be a number' })
    .min(1000, 'Minimum loan amount is $1,000')
    .max(500000, 'Maximum loan amount is $500,000'),
  loan_purpose: z.string().trim().min(3, 'Loan purpose is required').max(200),
});

export const reviewerDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject', 'needs_action'], {
    required_error: 'Select a decision action',
  }),
  reason: z
    .string()
    .trim()
    .min(10, 'Written reason must be at least 10 characters (backend requirement)')
    .max(1000),
  email_to_send: z.string().optional(),
});
