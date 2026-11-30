import { z } from 'zod';

export const REQUIRED_DOC_TYPES = ['PHOTO_ID', 'TAX_ID', 'BANK_STATEMENT', 'SALARY_SLIP'];

export const DOC_TYPE_LABELS = {
  PHOTO_ID: 'Government Photo ID',
  TAX_ID: 'Tax ID Document',
  BANK_STATEMENT: 'Bank Statement (Last 3 Months)',
  SALARY_SLIP: 'Latest Salary Slip',
  OTHER: 'Supporting Proof (.eml / Name Proof)',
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
  fullName: z.string().trim().min(2, 'Full name is required (at least 2 characters)'),
  dob: z
    .string()
    .min(1, 'Date of birth is required')
    .refine((val) => calculateAge(val) >= 18, {
      message: 'Applicant must be at least 18 years old (Policy A3)',
    }),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d][\d\s-]{7,15}$/, 'Enter a valid synthetic phone number'),
  taxId: z
    .string()
    .trim()
    .min(5, 'Tax ID is required (synthetic format, e.g., ABCDE1234F or 123-45-6789)')
    .refine((val) => !/^0+$/.test(val.replace(/[-\s]/g, '')), {
      message: 'Dummy all-zero Tax IDs are not permitted',
    }),
  employerName: z.string().trim().min(2, 'Employer name is required'),
  declaredIncome: z.coerce
    .number({ invalid_type_error: 'Declared monthly net income must be a number' })
    .positive('Declared income must be greater than 0'),
  loanAmount: z.coerce
    .number({ invalid_type_error: 'Loan amount must be a number' })
    .min(1000, 'Minimum personal loan amount is $1,000')
    .max(100000, 'Maximum personal loan amount is $100,000'),
  loanPurpose: z.string().trim().min(3, 'Brief loan purpose is required'),
});

export const reviewerDecisionSchema = z.object({
  decision: z.enum(['PROCEED', 'ASK_APPLICANT', 'BLOCK'], {
    required_error: 'Select a decision action',
  }),
  reason: z
    .string()
    .trim()
    .min(8, 'Please enter a clear written reason (at least 8 characters) for the audit log'),
});
