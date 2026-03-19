/**
 * Test data for DemoQA Text Box (/text-box).
 * Import this file in specs — never hardcode form values inline.
 */

export interface TextBoxData {
  fullName: string;
  email: string;
  currentAddress: string;
  permanentAddress: string;
}

/** Named valid submissions. */
export const validTextBox = {
  /** Full form submission with all fields */
  complete: {
    fullName: 'John Doe',
    email: 'john@example.com',
    currentAddress: '123 Main St, Springfield',
    permanentAddress: '456 Side St, Shelbyville',
  },
} satisfies Record<string, TextBoxData>;

/** Edge-case datasets for future negative / boundary tests. */
export const edgeCaseTextBox = {
  /** Invalid email format */
  invalidEmail: {
    fullName: 'Test User',
    email: 'not-an-email',
    currentAddress: '1 Test Ave',
    permanentAddress: '1 Test Ave',
  },
  /** Very long address strings */
  longAddress: {
    fullName: 'Long Address User',
    email: 'long@example.com',
    currentAddress: '999 Very Long Street Name Avenue, Suite 1000, New York, NY 10001',
    permanentAddress: '888 Another Long Boulevard, Apartment 2B, Los Angeles, CA 90001',
  },
} satisfies Record<string, TextBoxData>;
