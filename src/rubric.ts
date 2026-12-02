// AI-DPRT rubric — single source of truth (BRIEF.md section 7).
// Used to build the Gemini prompt, check AI output and draw the screens.
export const RUBRIC_VERSION = 'v2.8'

export type SubCriterion = {
  id: string
  title: string
  fourLooksLike: string
  criticalGap?: string
}

export type Dimension = {
  id: number
  title: string
  shortTitle: string
  weight: number
  items: SubCriterion[]
}

export const DIMENSIONS: Dimension[] = [
  {
    id: 1,
    title: 'Hazard identification and risk assessment',
    shortTitle: 'Hazard and risk',
    weight: 20,
    items: [
      { id: '1.1', title: 'Flood types identified', fourLooksLike: 'Monsoon, flash and urban/drainage floods each addressed where relevant' },
      { id: '1.2', title: 'Flood-prone areas mapped', fourLooksLike: 'Named localities with map or list, updated within 3 years', criticalGap: 'CG1' },
      { id: '1.3', title: 'Exposure quantified', fourLooksLike: 'People, households and key facilities at risk counted per area' },
      { id: '1.4', title: 'Historical events used', fourLooksLike: 'Past flood dates, depth or extent, and lessons recorded' },
      { id: '1.5', title: 'Climate and development change considered', fourLooksLike: 'New development, drainage capacity or rainfall trends noted, with a review date' },
    ],
  },
  {
    id: 2,
    title: 'Roles, responsibilities and coordination',
    shortTitle: 'Roles and coordination',
    weight: 20,
    items: [
      { id: '2.1', title: 'PBT role defined', fourLooksLike: 'PBT duties stated and consistent with the national directive and district committee' },
      { id: '2.2', title: 'Named lead units', fourLooksLike: 'Each function assigned to a named department or post', criticalGap: 'CG2' },
      { id: '2.3', title: 'Inter-agency links', fourLooksLike: 'Roles of APM, JKM, JPS, PDRM, Bomba, KKM and the District Disaster Management Committee, with contact points' },
      { id: '2.4', title: 'Activation and escalation', fourLooksLike: 'Clear triggers for who activates what, and when to escalate', criticalGap: 'CG3' },
      { id: '2.5', title: 'Contact list current', fourLooksLike: 'Contact directory dated within 12 months' },
    ],
  },
  {
    id: 3,
    title: 'Preparedness actions and resources',
    shortTitle: 'Preparedness and resources',
    weight: 20,
    items: [
      { id: '3.1', title: 'Pre-monsoon actions listed', fourLooksLike: 'Specific tasks with owners and target dates' },
      { id: '3.2', title: 'Evacuation centres and routes', fourLooksLike: 'Centres with capacity, manager and inspection date; routes identified', criticalGap: 'CG4' },
      { id: '3.3', title: 'Early warning and dissemination', fourLooksLike: 'How warnings reach the PBT and then residents, by which channels', criticalGap: 'CG5' },
      { id: '3.4', title: 'Equipment and supplies', fourLooksLike: 'Inventory with location and condition-check date' },
      { id: '3.5', title: 'Budget and funding', fourLooksLike: 'Allocated budget or funding source' },
      { id: '3.6', title: 'Drainage adequacy', fourLooksLike: 'Blocked, missing or undersized drains in flood-prone areas identified, with a maintenance schedule and KPIs', criticalGap: 'CG8' },
    ],
  },
  {
    id: 4,
    title: 'Community engagement and vulnerable groups',
    shortTitle: 'Community and vulnerable groups',
    weight: 15,
    items: [
      { id: '4.1', title: 'Vulnerable groups identified', fourLooksLike: 'Elderly, disabled, bedridden, children, low-income located per area, with register owner', criticalGap: 'CG6' },
      { id: '4.2', title: 'Assisted evacuation', fourLooksLike: 'Named arrangements for people who cannot evacuate alone', criticalGap: 'CG7' },
      { id: '4.3', title: 'Community awareness', fourLooksLike: 'Scheduled activities with dates and target areas' },
      { id: '4.4', title: 'Community structures involved', fourLooksLike: "Roles for JKKK, residents' associations or volunteers, with named contacts" },
    ],
  },
  {
    id: 5,
    title: 'Implementation timelines and indicators',
    shortTitle: 'Timelines and indicators',
    weight: 15,
    items: [
      { id: '5.1', title: 'Action timelines', fourLooksLike: 'Every preparedness action dated against the monsoon calendar' },
      { id: '5.2', title: 'Performance indicators', fourLooksLike: 'Measurable indicators with targets' },
      { id: '5.3', title: 'Progress reporting', fourLooksLike: 'Who reports, to whom, how often' },
      { id: '5.4', title: 'Accountability for slippage', fourLooksLike: 'What happens when actions are late, and who follows up' },
    ],
  },
  {
    id: 6,
    title: 'Monitoring, exercises and plan review',
    shortTitle: 'Exercises and plan review',
    weight: 10,
    items: [
      { id: '6.1', title: 'Exercises and drills', fourLooksLike: 'Annual exercise scheduled, with record of the last one' },
      { id: '6.2', title: 'Post-event review', fourLooksLike: 'Lessons from the last flood season recorded and acted on' },
      { id: '6.3', title: 'Plan review cycle', fourLooksLike: 'Review frequency, owner, and last review within 12 months' },
      { id: '6.4', title: 'Recovery', fourLooksLike: 'Recovery arrangements beyond clean-up and repairs, with lead agency and support for affected residents' },
    ],
  },
]

export const ALL_ITEMS: (SubCriterion & { dimensionId: number })[] = DIMENSIONS.flatMap((d) =>
  d.items.map((item) => ({ ...item, dimensionId: d.id })),
)

export function findItem(id: string) {
  return ALL_ITEMS.find((i) => i.id === id)
}
