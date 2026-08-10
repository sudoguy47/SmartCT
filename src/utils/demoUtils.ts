import { Student } from '../types';
import { storageService } from '../services/storageService';

const FIRST_NAMES = [
  'Alex', 'Jordan', 'Sam', 'Taylor', 'Riley', 'Morgan', 'Avery', 'Dakota',
  'Casey', 'Skyler', 'Quinn', 'Reese', 'Peyton', 'Rowan', 'Emerson', 'Finley',
  'Hayden', 'Kai', 'Logan', 'Parker', 'Sage', 'Tatum', 'Jamie', 'Jesse'
];

const LAST_NAMES = [
  'Morgan', 'Vance', 'Taylor', 'Blake', 'Chen', 'Wright', 'Flynn', 'Harper',
  'Rivera', 'Smith', 'Evans', 'Patel', 'Miller', 'Johnson', 'Williams', 'Davis',
  'Wilson', 'Anderson', 'Thomas', 'Jackson', 'White', 'Harris', 'Martin', 'Thompson'
];

const COURSES = [
  'B.A. English Literature',
  'B.Sc. Computer Science',
  'B.Com. Finance & Accounting',
  'B.A. Journalism & Mass Comm.',
  'B.Sc. Psychology',
  'B.B.A. International Business'
];

/**
 * Generates a randomized demo student object with unique ID, name, roll, and course.
 */
export function generateRandomDemoStudent(): Student {
  const firstName = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
  const lastName = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
  const course = COURSES[Math.floor(Math.random() * COURSES.length)];
  const randomDigits = Math.floor(100000 + Math.random() * 900000); // 6-digit random number
  const student_id = `DEMO-${randomDigits}`;
  const roll = `DM-${Math.floor(100 + Math.random() * 900)}`;

  return {
    id: `st-demo-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    student_id,
    name: `${firstName} ${lastName} (Demo)`,
    roll,
    course,
    has_taken_exam: false,
  };
}

/**
 * Creates and registers a new random demo student into system storage.
 */
export function createAndSaveDemoStudent(): Student {
  const demoStudent = generateRandomDemoStudent();
  // Ensure the student exists in storageService so validation & lookups work
  storageService.addStudent({
    student_id: demoStudent.student_id,
    name: demoStudent.name,
    roll: demoStudent.roll,
    course: demoStudent.course,
    has_taken_exam: false,
  });

// Re-fetch from storage to get exact registered reference
  const found = storageService.findStudentById(demoStudent.student_id);
  return found || demoStudent;
}

/**
 * Checks if a given student ID or student name belongs to a demo mode account.
 */
export function isDemoStudent(student_id: string, name?: string): boolean {
  if (!student_id) return false;
  return (
    student_id.toUpperCase().startsWith('DEMO-') ||
    (name ? name.toLowerCase().includes('(demo)') : false)
  );
}

