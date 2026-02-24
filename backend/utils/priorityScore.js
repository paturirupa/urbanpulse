/**
 * ML-integrated priority scoring for civic issues.
 *
 * Formula (all components normalised 0–100):
 *
 *   mlPriorityScore =  (categoryScore × confidence) × 0.60
 *                    +  urgencyScore                 × 0.30
 *                    +  frequencyScore               × 0.10
 *
 * Component weights:
 *   - Severity × Confidence dominates (60 %) — what the issue IS and how sure we are
 *   - Urgency drives escalation        (30 %) — how long it has gone unresolved
 *   - Community frequency breaks ties  (10 %) — net upvotes
 *
 * Band thresholds:
 *   High   ≥ 65
 *   Medium ≥ 35
 *   Low    < 35
 */

// ── Inherent public-risk score per ML issue type (0–100) ─────────────────────
const CATEGORY_SCORES = {
  water:           90,  // drinking-water contamination / public health
  electricity:     85,  // electrocution / fire risk
  drainage:        80,  // flooding, waterborne disease
  road:            70,  // traffic accidents
  traffic:         65,  // signal failure, congestion
  garbage:         55,  // hygiene, pest attraction
  public_facility: 40,  // inconvenience, accessibility
  other:           35,  // unknown — conservative mid-low
};

// Normalise legacy issueType values (stored before the enum was aligned with
// CATEGORY_SCORES keys) to the closest matching key.
const LEGACY_ISSUE_TYPE_MAP = {
  infrastructure:  'road',
  utilities:       'water',
  environment:     'garbage',
  transportation:  'traffic',
  safety:          'electricity',
  vandalism:       'other',
  graffiti:        'other',
  noise:           'other',
};

/**
 * Compute a dynamic priority score that re-evaluates every time it is called,
 * so daysPending always reflects the current moment.
 *
 * @param {object} params
 * @param {string} params.issueType   - ML-predicted issue type
 * @param {number} params.confidence  - ML confidence 0–1 (default 0.5 = neutral)
 * @param {Date|string} params.createdAt - ISO date string or Date object
 * @param {number} params.upvoteCount - Net upvotes from the community
 * @returns {{ mlPriorityScore: number, priorityBand: 'high'|'medium'|'low' }}
 */
function computePriorityScore({ issueType, confidence, createdAt, upvoteCount = 0 }) {
  // ── Component 1: Category × confidence (0–100) ───────────────────────────
  // Floor confidence at 0.5 so an unclassified issue is not penalised to zero.
  const normalised = LEGACY_ISSUE_TYPE_MAP[issueType] ?? issueType;
  const baseScore    = CATEGORY_SCORES[normalised] ?? CATEGORY_SCORES.other;
  const clampedConf  = Math.max(0.5, Math.min(1, confidence ?? 0.5));
  const categoryComp = baseScore * clampedConf;                    // 0–100

  // ── Component 2: Urgency — linear escalation over 30 days ───────────────
  //    0 days pending →  0   |   30+ days pending → 100
  const msPerDay    = 86_400_000;
  const daysPending = Math.max(0, (Date.now() - new Date(createdAt).getTime()) / msPerDay);
  const urgencyComp = Math.min(100, (daysPending / 30) * 100);    // 0–100

  // ── Component 3: Community frequency — capped at 20 upvotes ────────────
  //    0 upvotes → 0   |   20+ upvotes → 100
  const freqComp = Math.min(100, (Math.max(0, upvoteCount) / 20) * 100);  // 0–100

  // ── Weighted sum ─────────────────────────────────────────────────────────
  const raw = (categoryComp * 0.60) + (urgencyComp * 0.30) + (freqComp * 0.10);
  const mlPriorityScore = Math.round(Math.min(100, Math.max(0, raw)));

  // ── Priority band ─────────────────────────────────────────────────────────
  let priorityBand;
  if      (mlPriorityScore >= 65) priorityBand = 'high';
  else if (mlPriorityScore >= 35) priorityBand = 'medium';
  else                            priorityBand = 'low';

  return { mlPriorityScore, priorityBand };
}

module.exports = { computePriorityScore, CATEGORY_SCORES };
