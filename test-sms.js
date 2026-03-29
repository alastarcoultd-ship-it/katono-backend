require('dotenv').config();
const sms = require('./services/sms');

sms.sendSMS('256774537435', 'Test from Katono Bundles - ALASTAR IT')
  .then(r => console.log('Result:', r))
  .catch(e => console.error('Error:', e.message));
