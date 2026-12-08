// The demo school's accounts (made by demo/seed.mjs). Demo-only passwords for
// fake accounts in a database that holds nothing real.
const PASSWORD = 'Klass8-demo-2026';
const KEYS = ['student', 'student_fr', 'teacher', 'teacher_fr', 'parent', 'parent_fr', 'partner', 'partner_special'];
export const demoAccounts = () => Object.fromEntries(KEYS.map((k) => [k, { identifier: `${k.replace(/_/g, '.')}@demo.klass8.test`, password: PASSWORD }]));
