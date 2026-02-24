const fs = require('fs');
const path = require('path');
const MLR = require('ml-regression-multivariate-linear');

const MODEL_DIR = path.join(__dirname, 'severityModel');
let mlr = null;

function oneHotCategory(cat) {
  const cats = ['pothole','streetlight','water','waste','traffic','other'];
  const idx = cats.indexOf(cat) >= 0 ? cats.indexOf(cat) : cats.indexOf('other');
  return cats.map((_,i) => (i===idx?1:0));
}

function oneHotLocationType(loc) {
  const types = ['hospital','school','residential','highway','market','other'];
  const idx = types.indexOf(loc) >= 0 ? types.indexOf(loc) : types.indexOf('other');
  return types.map((_,i) => (i===idx?1:0));
}

function ruleBasedScore(data) {
  let score = 0;
  const catWeights = { pothole:15, streetlight:25, water:20, waste:10, traffic:30, other:10 };
  score += catWeights[(data.category||'other').toLowerCase()] || 10;
  const loc = (data.locationType || 'other').toLowerCase();
  if (loc==='hospital') score += 25;
  if (loc==='school') score += 20;
  if (loc==='highway') score += 15;
  if (loc==='residential') score += 10;
  score += Math.max(0, Math.min(20, (data.reportsCount||0)));
  score += Math.max(0, 10 - (data.ageDays||0)*0.3);
  score += ((data.userSeverity||3)/5)*30;
  if (data.isResolved) score *= 0.3;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function loadModel() {
  if (mlr) return mlr;
  try {
    const file = path.join(MODEL_DIR, 'model.json');
    if (!fs.existsSync(file)) return null;
    const content = JSON.parse(fs.readFileSync(file));
    mlr = MLR.load(content.coefficients);
    return mlr;
  } catch (err) {
    console.warn('Failed to load ml model:', err?.message || err);
    mlr = null;
    return null;
  }
}

function predictSeveritySync(issueData) {
  try {
    const model = loadModel();
    const cat = (issueData.category||'other').toLowerCase();
    const loc = (issueData.locationType||'other').toLowerCase();
    const userSeverity = Number(issueData.userSeverity || issueData.userSeverity === 0 ? issueData.userSeverity : 3);
    const reportsCount = Number(issueData.reportsCount || 0);
    const ageDays = Number(issueData.ageDays || 0);
    const isResolved = issueData.isResolved ? 1 : 0;
    const input = [...oneHotCategory(cat), ...oneHotLocationType(loc), userSeverity, reportsCount, ageDays, isResolved];
    if (!model) return { score: ruleBasedScore(issueData), source: 'rule' };
    const pred = model.predict([input]);
    const val = Array.isArray(pred) ? pred[0][0] : pred[0];
    const score = Math.max(0, Math.min(100, Math.round(val)));
    return { score, source: 'ml' };
  } catch (err) {
    console.error('predictSeveritySync error', err?.message || err);
    return { score: ruleBasedScore(issueData), source: 'rule' };
  }
}

module.exports = { predictSeverity: (d)=>Promise.resolve(predictSeveritySync(d)), ruleBasedScore, loadModel };
