// Load environment variables from backend/.env so tests use local config
require('dotenv').config({ path: __dirname + '/../.env' });
const { sendIssueStatusUpdateEmail } = require('../utils/email');

(async () => {
  try {
  const to = 'haacnipaturi@gmail.com';
    const username = 'Rupa';
    const issueTitle = 'Test Issue Email - Delivery Check';
    const status = 'Resolved';

    console.log('Sending test issue status email to', to);
    const result = await sendIssueStatusUpdateEmail(to, username, issueTitle, status);
    console.log('Result:', result);
  } catch (err) {
    console.error('Error sending test email:', err);
    process.exit(1);
  }
})();