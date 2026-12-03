// The seed plan's identity, shared by seed.ts (which loads it) and
// quality-check.ts (which reviews it).
import type { NewPlanRow } from '../src/db/schema.ts'

export const TEXT_PATH = 'seed/seberang-perai.txt'

export const SEED_PLAN = {
  pbtName: 'Majlis Bandaraya Seberang Perai',
  title: 'Pelan Pengurusan Bencana (main text)',
  year: 2018,
  missingDocuments: [
    'Lampiran A–V',
    'Perintah Tetap Operasi (PTO) Banjir',
    'Pelan bencana daerah',
  ],
} satisfies Omit<NewPlanRow, 'planText'>
