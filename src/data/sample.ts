// SAMPLE DATA ONLY. Scores, quotes and actions are illustrative,
// not taken from the real Seberang Perai plan. Replaced by the database in build step 2
// and by real Gemini output in build step 4.
import type { Score } from '../scoring'
import { ALL_ITEMS } from '../rubric'
import type { Action, CriterionScore, Plan, QuoteCheck, Review, ScoreStatus } from './types'
import { TO_BE_CONFIRMED } from './types'

type AiDraft = {
  score: Score
  quote?: string
  location?: string
  note: string
  linked?: string
  check?: QuoteCheck
  checkNote?: string
}

const NOT_EVIDENCED = 'Not evidenced in documents reviewed.'

// Sample AI draft for each of the 28 sub-criteria.
export const SAMPLE_AI: Record<string, AiDraft> = {
  '1.1': { score: 2, quote: 'Banjir kilat dan banjir monsun sering berlaku di kawasan rendah.', location: 'Bahagian 2, p.4', note: 'Flash and monsoon floods named; urban/drainage flooding not addressed.' },
  '1.2': { score: 1, quote: 'Kawasan berisiko banjir akan dikenal pasti oleh jabatan berkaitan.', location: 'Bahagian 2.1, p.5', note: 'Statement of intent only; no named localities or map.' },
  '1.3': { score: 0, note: NOT_EVIDENCED },
  '1.4': { score: 1, quote: 'Banjir besar pernah melanda Seberang Perai pada tahun-tahun lepas.', location: 'Bahagian 2, p.4', note: 'Past floods mentioned without dates, extent or lessons.' },
  '1.5': { score: 0, note: NOT_EVIDENCED },
  '2.1': { score: 3, quote: 'Majlis bertanggungjawab menyelaras tindakan awal bencana di kawasan pentadbirannya.', location: 'Bahagian 1.3, p.3', note: 'PBT duties stated and linked to the national directive.' },
  '2.2': { score: 2, quote: 'Jabatan Kejuruteraan dan Jabatan Perkhidmatan Bandar membantu operasi pembersihan.', location: 'Bahagian 3.2, p.7', note: 'Some departments named; most functions have no named lead.' },
  '2.3': { score: 2, quote: 'Majlis bekerjasama dengan APM, JKM, JPS, PDRM dan Bomba semasa bencana.', location: 'Bahagian 3.1, p.6', note: 'Agencies listed; roles and contact points not described.' },
  '2.4': { score: 1, quote: 'Pelan ini diaktifkan apabila berlaku bencana.', location: 'Bahagian 3.3, p.8', note: 'No triggers or escalation levels.' },
  '2.5': { score: 0, note: NOT_EVIDENCED },
  '3.1': { score: 1, quote: 'Persediaan menghadapi musim tengkujuh hendaklah dibuat lebih awal oleh semua jabatan.', location: 'Bahagian 4, p.9', note: 'General statement of intent; no tasks, owners or dates.' },
  '3.2': { score: 2, quote: 'Pusat pemindahan sementara diuruskan oleh JKM berdasarkan senarai PPS daerah.', location: 'Bahagian 5.2, p.11', note: 'Names JKM and refers to the district PPS list. Capacities and routes not evidenced in documents reviewed.', linked: 'JKM' },
  '3.3': { score: 2, quote: 'Amaran banjir daripada JPS dan MetMalaysia akan disebarkan kepada ketua-ketua jabatan.', location: 'Bahagian 5.3, p.12', note: 'Warning source named; channels to residents not described.', linked: 'JPS / MetMalaysia', check: 'page-mismatch', checkNote: 'Page mismatch: quote found on p.13' },
  '3.4': { score: 1, quote: 'Senarai peralatan seperti bot, pam dan jentera hendaklah dikemas kini.', location: 'Bahagian 4.3, p.10', note: 'Mentions equipment types only; no inventory, locations or check dates.' },
  '3.5': { score: 0, note: NOT_EVIDENCED },
  '3.6': { score: 0, note: NOT_EVIDENCED },
  '4.1': { score: 1, quote: 'Golongan rentan akan diberi perhatian semasa pemindahan.', location: 'Bahagian 5.4, p.13', note: 'Intent only; no register or locations.', linked: 'JKM' },
  '4.2': { score: 0, note: NOT_EVIDENCED },
  '4.3': { score: 1, quote: 'Program kesedaran awam akan diadakan dari semasa ke semasa.', location: 'Bahagian 6, p.14', note: 'No dates or target areas.' },
  '4.4': { score: 2, quote: 'JKKK dan persatuan penduduk membantu menyebarkan maklumat.', location: 'Bahagian 6.1, p.14', note: 'Structures named; no contacts or defined roles.' },
  '5.1': { score: 0, note: NOT_EVIDENCED },
  '5.2': { score: 0, note: NOT_EVIDENCED },
  '5.3': { score: 1, quote: 'Laporan tindakan dikemukakan kepada mesyuarat jawatankuasa.', location: 'Bahagian 7, p.15', note: 'Reporting mentioned; frequency and owner not stated.' },
  '5.4': { score: 0, note: NOT_EVIDENCED },
  '6.1': { score: 2, quote: 'Latihan simulasi banjir diadakan bersama agensi berkaitan.', location: 'Bahagian 8, p.16', note: 'Drills mentioned; no schedule or record of the last one.' },
  '6.2': { score: 1, quote: 'Pengajaran daripada kejadian lepas akan diambil kira.', location: 'Bahagian 8.1, p.16', note: 'Intent only; no lessons recorded.' },
  '6.3': { score: 1, quote: 'Pelan ini akan dikaji semula apabila perlu.', location: 'Bahagian 9, p.17', note: 'No review frequency or owner.' },
  '6.4': { score: 0, note: NOT_EVIDENCED },
}

export function scoresFromAi(reviewId: string, statusFor: (id: string) => ScoreStatus): CriterionScore[] {
  return ALL_ITEMS.map((item) => {
    const ai = SAMPLE_AI[item.id]
    const status = statusFor(item.id)
    const hasQuote = !!ai.quote
    return {
      reviewId,
      criterionId: item.id,
      aiScore: ai.score,
      aiQuote: ai.quote ?? '',
      aiLocation: ai.location ?? '—',
      aiNote: ai.note,
      linkedAgency: ai.linked ?? null,
      quoteCheck: ai.check ?? (hasQuote ? 'found' : 'none'),
      quoteCheckNote: ai.checkNote ?? (hasQuote ? `Quote found on ${ai.location?.split(', ').pop()}` : 'No quote (score 0)'),
      finalScore: status === 'pending' ? undefined : ai.score,
      finalNote: status === 'pending' ? '' : ai.note,
      status,
    }
  })
}

const SAMPLE_TEXT = `[p.1]
PELAN PENGURUSAN BENCANA
MAJLIS BANDARAYA SEBERANG PERAI
(sample placeholder — the real plan text is loaded in build step 2)
[p.2]
...
[p.17]
...`

export const SAMPLE_PLANS: Plan[] = [
  {
    id: 'seberang-perai-2018',
    pbtName: 'Majlis Bandaraya Seberang Perai',
    title: 'Pelan Pengurusan Bencana (main text)',
    year: 2018,
    planText: SAMPLE_TEXT,
    missingDocuments: ['Lampiran A–V', 'Perintah Tetap Operasi (PTO) Banjir', 'Pelan bencana daerah'],
    createdAt: '2026-12-01T09:00:00+08:00',
  },
  {
    id: 'dummy-training-2025',
    pbtName: 'Dummy PBT (training)',
    title: 'Training plan, flood chapter',
    year: 2025,
    planText: '[p.1]\nDUMMY TRAINING PLAN\n...',
    missingDocuments: [],
    createdAt: '2026-12-02T09:00:00+08:00',
  },
]

const reviewBase = {
  planId: 'seberang-perai-2018',
  rubricVersion: 'v2.8',
  promptVersion: 'review-v1',
  modelName: 'sample (no AI yet)',
  aiMissingDocuments: ['Lampiran A–V'],
  aiPolicyReference: 'Arahan MKN No. 20',
  policyReferenceLocation: 'p.2',
}

export const SAMPLE_REVIEWS: Review[] = [
  { ...reviewBase, id: 'r1', createdAt: '2026-12-01T10:00:00+08:00', policyConfirmed: true },
  { ...reviewBase, id: 'r2', createdAt: '2026-12-02T10:00:00+08:00', policyConfirmed: false },
]

// Review r2 is part-way through verification: 19 of 28 done.
const R2_PENDING = new Set(['3.2', '3.3', '3.4', '3.6', '5.4', '6.1', '6.2', '6.3', '6.4'])

export const SAMPLE_SCORES: CriterionScore[] = [
  ...scoresFromAi('r1', () => 'accepted'),
  ...scoresFromAi('r2', (id) => (R2_PENDING.has(id) ? 'pending' : 'accepted')),
]

export function draftActions(reviewId: string): Action[] {
  const rows: [string[], string, string, string, string, Action['status'], boolean][] = [
    [['4.1', '4.2', '4.3', '4.4'], 'With JKM, build a register of vulnerable residents per flood-prone area and name assisted-evacuation arrangements and community contacts.', 'Disaster Management Unit', '2027-08-31', 'Register covers all listed flood-prone areas', 'In progress', true],
    [['3.6'], 'Survey drains in flood-prone areas; publish a maintenance schedule with KPIs.', 'Engineering Department', '2027-06-30', '% of drains inspected; schedule published', 'Not started', true],
    [['1.1', '1.2', '1.3', '1.5'], 'Map flood-prone localities, count people and key facilities at risk, and set a review date.', TO_BE_CONFIRMED, '', 'Updated map and exposure table', 'Not started', false],
    [['2.2', '2.3', '2.4', '2.5'], 'Define activation triggers and escalation; assign named lead units; refresh the inter-agency contact directory.', TO_BE_CONFIRMED, '', 'Triggers approved; directory dated within 12 months', 'Not started', false],
    [['3.1', '3.4', '3.5', '5.1'], 'Dated pre-monsoon task list with owners, equipment inventory with check dates, and a budget line.', TO_BE_CONFIRMED, '', 'Task list issued; inventory checked', 'Not started', false],
    [['3.2', '3.3'], 'Confirm the PPS list with JKM / APM and warning channels to residents with JPS / MetMalaysia.', TO_BE_CONFIRMED, '', 'Linked arrangements referenced in plan', 'Not started', false],
    [['5.2', '5.3', '5.4'], 'Set measurable indicators, a reporting line and follow-up for late actions.', TO_BE_CONFIRMED, '', 'Quarterly progress report issued', 'Not started', false],
    [['1.4', '6.1', '6.2', '6.3', '6.4'], 'Schedule an annual drill, record post-event lessons, set a plan review cycle and add recovery arrangements.', TO_BE_CONFIRMED, '', 'Drill held; plan reviewed within 12 months', 'Not started', false],
  ]
  return rows.map(([criteria, description, owner, deadline, indicator, status, confirmed], i) => ({
    id: `${reviewId}-a${i + 1}`,
    reviewId,
    criteriaAddressed: criteria,
    description,
    owner,
    deadline,
    resources: '',
    indicator,
    status,
    confirmed,
    sortOrder: i + 1,
  }))
}

export const SAMPLE_ACTIONS: Action[] = draftActions('r1')
