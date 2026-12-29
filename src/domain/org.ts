import { hashString, pick, rngFor, shuffle } from './prng';

export const DEPARTMENTS = [
  'Clinical',
  'Front Desk',
  'Billing & Revenue Cycle',
  'Care Coordination',
  'HR',
  'Finance',
  'IT',
  'Leadership',
] as const;
export type Department = (typeof DEPARTMENTS)[number];

export const LOCATIONS = [
  'Asheville NC (HQ)',
  'Charlotte NC',
  'Durham NC',
  'Greenville SC',
  'Knoxville TN',
  'Roanoke VA',
  'Chattanooga TN',
  'Spartanburg SC',
  'Boone NC',
  'Remote',
] as const;
export type Location = (typeof LOCATIONS)[number];

export const CLINICS: readonly Location[] = LOCATIONS.filter((l) => l !== 'Remote');

/** Head count per department. Sums to 162. */
export const HEADCOUNT: Record<Department, number> = {
  Clinical: 72,
  'Front Desk': 24,
  'Billing & Revenue Cycle': 22,
  'Care Coordination': 16,
  HR: 6,
  Finance: 8,
  IT: 3,
  Leadership: 11,
};

const ROLES: Record<Department, readonly string[]> = {
  Clinical: ['Physician', 'Nurse Practitioner', 'Registered Nurse', 'Medical Assistant', 'Medical Assistant'],
  'Front Desk': ['Patient Access Rep', 'Front Desk Lead', 'Scheduler'],
  'Billing & Revenue Cycle': ['Billing Specialist', 'Coding Specialist', 'Claims Analyst', 'AR Specialist'],
  'Care Coordination': ['Care Coordinator', 'Referral Coordinator', 'Social Worker'],
  HR: ['HR Generalist', 'Recruiter', 'HR Manager'],
  Finance: ['Staff Accountant', 'AP Specialist', 'Controller'],
  IT: ['IT Lead', 'Systems Administrator', 'Service Desk Analyst'],
  Leadership: ['Clinic Manager', 'Clinic Manager', 'Medical Director', 'COO', 'CEO'],
};

const FIRST = [
  'Aaliyah',
  'Abena',
  'Adrian',
  'Aisha',
  'Alejandro',
  'Amara',
  'Ana',
  'Andre',
  'Anika',
  'Beatriz',
  'Brandon',
  'Caleb',
  'Camila',
  'Carmen',
  'Chloe',
  'Darius',
  'Deepa',
  'Diego',
  'Elena',
  'Elijah',
  'Emeka',
  'Esther',
  'Fatima',
  'Gabriel',
  'Grace',
  'Hana',
  'Hector',
  'Imani',
  'Isaac',
  'Jamal',
  'Jasmine',
  'Jonah',
  'Jun',
  'Kai',
  'Kateri',
  'Keisha',
  'Kenji',
  'Laila',
  'Leah',
  'Liam',
  'Lucia',
  'Malik',
  'Maya',
  'Mei',
  'Miguel',
  'Naomi',
  'Nadia',
  'Noah',
  'Olivia',
  'Omar',
  'Owen',
  'Priya',
  'Rafael',
  'Rania',
  'Rosa',
  'Ruth',
  'Samuel',
  'Sana',
  'Sofia',
  'Tariq',
  'Tessa',
  'Thanh',
  'Valeria',
  'Wesley',
  'Xavier',
  'Yara',
  'Yusuf',
  'Zoe',
  'Hannah',
  'Marcus',
  'Ines',
  'Tobias',
  'Wren',
  'Celine',
];
const LAST = [
  'Abernathy',
  'Adeyemi',
  'Alvarez',
  'Banerjee',
  'Becker',
  'Bianchi',
  'Brooks',
  'Castillo',
  'Chen',
  'Coleman',
  'Dang',
  'Delgado',
  'Douglas',
  'Ellison',
  'Esposito',
  'Farouk',
  'Fischer',
  'Flores',
  'Fujita',
  'Garcia',
  'Greene',
  'Haddad',
  'Hale',
  'Holloway',
  'Ibarra',
  'Iyer',
  'Jackson',
  'Jensen',
  'Kaur',
  'Kim',
  'Kowalski',
  'Lambert',
  'Le',
  'Lindqvist',
  'Lopez',
  'Mbeki',
  'McAllister',
  'Mendez',
  'Moreau',
  'Nakamura',
  'Nguyen',
  'Novak',
  'Okafor',
  'Oyelaran',
  'Park',
  'Patel',
  'Pereira',
  'Quinn',
  'Ramirez',
  'Reyes',
  'Rossi',
  'Santos',
  'Sato',
  'Schmidt',
  'Shah',
  'Silva',
  'Sullivan',
  'Tanaka',
  'Thompson',
  'Torres',
  'Tran',
  'Underwood',
  'Vasquez',
  'Walker',
  'Washington',
  'Whitaker',
  'Yilmaz',
  'Young',
  'Zhang',
  'Zimmerman',
  'Osei',
  'Begay',
  'Hernandez',
  'Mwangi',
];

export interface Staff {
  id: string;
  name: string;
  email: string;
  department: Department;
  role: string;
  location: Location;
  /** Stable, non reversible pseudonym used everywhere individual data is shown by default. */
  pseudonym: string;
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function pseudonymFor(staffId: string): string {
  let h = hashString(`pseudonym|${staffId}`);
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += CROCKFORD[h % 32];
    h = Math.floor(h / 32);
  }
  return `Staff ${out}`;
}

function locationFor(dept: Department, index: number, rng: () => number): Location {
  switch (dept) {
    case 'Billing & Revenue Cycle':
      return index < 16 ? 'Remote' : 'Asheville NC (HQ)';
    case 'HR':
    case 'Finance':
    case 'IT':
      return 'Asheville NC (HQ)';
    case 'Leadership':
      // Two executives at HQ plus one clinic manager or director per clinic.
      return index < 2 ? 'Asheville NC (HQ)' : (CLINICS[(index - 2) % CLINICS.length] as Location);
    case 'Care Coordination':
      return index < 4 ? 'Remote' : pick(rng, CLINICS);
    default:
      return CLINICS[index % CLINICS.length] as Location;
  }
}

/** Builds the 162 person roster. Pure and deterministic for a given seed. */
export function buildRoster(seed = 'cedarline'): Staff[] {
  const rng = rngFor(seed, 'roster');
  const usedNames = new Set<string>();
  const staff: Staff[] = [];
  const firsts = shuffle(rng, FIRST);
  const lasts = shuffle(rng, LAST);
  let n = 0;
  for (const dept of DEPARTMENTS) {
    const count = HEADCOUNT[dept];
    for (let i = 0; i < count; i++) {
      let name: string;
      let attempt = 0;
      do {
        const f = firsts[(n * 7 + attempt * 3) % firsts.length] as string;
        const l = lasts[(n * 11 + attempt * 5 + Math.floor(n / lasts.length)) % lasts.length] as string;
        name = `${f} ${l}`;
        attempt++;
      } while (usedNames.has(name));
      usedNames.add(name);
      const id = `S${String(n + 1).padStart(3, '0')}`;
      const roles = ROLES[dept];
      const role =
        dept === 'Leadership' && i === 0
          ? 'CEO'
          : dept === 'Leadership' && i === 1
            ? 'COO'
            : dept === 'IT' && i === 0
              ? 'IT Lead'
              : (pick(
                  rng,
                  roles.filter((r) => r !== 'CEO' && r !== 'COO' && r !== 'IT Lead'),
                ) ?? roles[0]);
      const [first, last] = name.split(' ') as [string, string];
      staff.push({
        id,
        name,
        email: `${first.toLowerCase()}.${last.toLowerCase()}@cedarlinehealth.example`,
        department: dept,
        role: role as string,
        location: locationFor(dept, i, rng),
        pseudonym: pseudonymFor(id),
      });
      n++;
    }
  }
  return staff;
}
