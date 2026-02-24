const fs = require('fs');
const path = require('path');
const MLR = require('ml-regression-multivariate-linear');

const MODEL_DIR = path.join(__dirname, 'severityModel');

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

function generateRow() {
  const categories = ['pothole','streetlight','water','waste','traffic','other'];
  const locationTypes = ['hospital','school','residential','highway','market','other'];
  const category = categories[Math.floor(Math.random()*categories.length)];
  const locationType = locationTypes[Math.floor(Math.random()*locationTypes.length)];
  const userSeverity = Math.ceil(Math.random()*5);
  const reportsCount = Math.ceil(Math.random()*15);
  const ageDays = Math.floor(Math.random()*30);
  const isResolved = Math.random() < 0.2;

  let score = 0;
  if (category==='pothole') score += 15;
  if (category==='streetlight') score += 25;
  if (category==='water') score += 20;
  if (category==='waste') score += 10;
  if (category==='traffic') score += 30;
  if (locationType==='hospital') score += 25;
  if (locationType==='school') score += 20;
  if (locationType==='highway') score += 15;
  if (locationType==='residential') score += 10;
  score += (userSeverity/5)*30;
  score += Math.min(20, reportsCount*1.5);
  score += Math.max(0, 10 - ageDays*0.3);
  if (isResolved) score *= 0.3;
  score = Math.max(0, Math.min(100, Math.round(score)));

  const features = [...oneHotCategory(category), ...oneHotLocationType(locationType), userSeverity, reportsCount, ageDays, isResolved ? 1 : 0];
  return { features, score };
}

function train() {
  console.log('Generating mock dataset...');
  const rows = [];
  for (let i=0;i<2000;i++) rows.push(generateRow());

  const X = rows.map(r=>r.features);
  const Y = rows.map(r=>[r.score]);

  console.log('Training linear regression model...');
  const mlr = new MLR(X, Y);

  if (!fs.existsSync(MODEL_DIR)) fs.mkdirSync(MODEL_DIR, { recursive: true });
  const modelData = { coefficients: mlr.toJSON() };
  fs.writeFileSync(path.join(MODEL_DIR, 'model.json'), JSON.stringify(modelData, null, 2));
  console.log('Model saved to', path.join(MODEL_DIR, 'model.json'));
}

if (require.main === module) train();

module.exports = { train };
