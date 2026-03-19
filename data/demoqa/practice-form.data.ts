/**
 * Test data for DemoQA Practice Form (/automation-practice-form).
 * Import this file in specs — never hardcode form values inline.
 */

export interface PracticeFormData {
  firstName: string;
  lastName: string;
  gender: 'Male' | 'Female' | 'Other';
  mobile: string;
}

/** Named valid submissions — each used by a specific test scenario. */
export const validSubmissions = {
  /** Basic happy-path submission */
  john: { firstName: 'John', lastName: 'Doe', gender: 'Male', mobile: '9876543210' },
  /** Female gender scenario */
  jane: { firstName: 'Jane', lastName: 'Smith', gender: 'Female', mobile: '9876543210' },
  /** Other gender scenario */
  alex: { firstName: 'Alex', lastName: 'Taylor', gender: 'Other', mobile: '8765432109' },
  /** Gender display verification */
  sam: { firstName: 'Sam', lastName: 'Lee', gender: 'Female', mobile: '9876543210' },
  /** Modal close scenario */
  chris: { firstName: 'Chris', lastName: 'Brown', gender: 'Male', mobile: '9876543210' },
} satisfies Record<string, PracticeFormData>;

/** Edge-case datasets for future negative / boundary tests. */
export const edgeCaseSubmissions = {
  /** Minimum-length mobile (10 digits exactly) */
  minMobile: { firstName: 'A', lastName: 'B', gender: 'Male', mobile: '1234567890' },
  /** Name with special characters */
  specialChars: { firstName: "O'Brien", lastName: 'Müller', gender: 'Female', mobile: '9876543210' },
} satisfies Record<string, PracticeFormData>;
