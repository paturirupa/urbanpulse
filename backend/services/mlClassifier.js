const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

const ML_API_URL = process.env.ML_API_URL || 'http://localhost:5001';

// ── Label mappings ────────────────────────────────────────────────────────────
// Maps the ML model's output labels to the Issue schema's category enum
const LABEL_TO_CATEGORY = {
  road:            'Infrastructure',
  electricity:     'Utilities',
  garbage:         'Environment',
  water:           'Utilities',
  drainage:        'Infrastructure',
  traffic:         'Transportation',
  public_facility: 'Infrastructure',
};

// Maps the ML model's output labels to aiClassification.issueType
// Values must match CATEGORY_SCORES keys in priorityScore.js so that
// computePriorityScore picks up the correct base score.
const LABEL_TO_ISSUE_TYPE = {
  road:            'road',
  electricity:     'electricity',
  garbage:         'garbage',
  water:           'water',
  drainage:        'drainage',
  traffic:         'traffic',
  public_facility: 'public_facility',
};

/**
 * Calls the Flask /predict endpoint: text classification.
 *
 * @param {string} description - The issue description text from req.body
 * @returns {{ issueType: string, category: string, confidence: number, uncertain: boolean }}
 * @throws Will throw if the ML API is unreachable or returns a non-2xx status
 */
const classifyIssue = async (description) => {
  const response = await axios.post(
    `${ML_API_URL}/predict`,
    { description },
    { timeout: 5000 }
  );

  const { category: label, confidence, uncertain } = response.data;

  return {
    issueType:  LABEL_TO_ISSUE_TYPE[label] || 'other',
    category:   LABEL_TO_CATEGORY[label]   || 'Other',
    confidence,
    uncertain:  uncertain || false,
  };
};

/**
 * Calls the Flask /predict-image endpoint: CLIP zero-shot image classification.
 * Reads the saved file from disk (multer path) and sends it as multipart/form-data.
 *
 * @param {string} filePath - Absolute path to an image file already saved by multer
 * @returns {{ issueType: string, category: string, confidence: number, uncertain: boolean }}
 * @throws Will throw if the ML API is unreachable, file is missing, or non-2xx response
 */
const classifyImage = async (filePath) => {
  const form = new FormData();
  form.append('image', fs.createReadStream(filePath), {
    filename: path.basename(filePath),
  });

  const response = await axios.post(
    `${ML_API_URL}/predict-image`,
    form,
    {
      headers: form.getHeaders(),
      timeout: 15000,  // CLIP inference on CPU is slower than text classification
    }
  );

  // Flask returns a label that is already a CATEGORY_SCORES key (e.g. 'road', 'water')
  const { category: label, confidence, uncertain } = response.data;

  return {
    issueType: LABEL_TO_ISSUE_TYPE[label] ?? label ?? 'other',
    category:  LABEL_TO_CATEGORY[label]   ?? 'Other',
    confidence,
    uncertain: uncertain || false,
  };
};

module.exports = { classifyIssue, classifyImage };
