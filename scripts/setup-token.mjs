import {randomBytes,createHash} from 'node:crypto';
const token=randomBytes(32).toString('base64url');
console.log('Keep this setup token for the /admin/setup/ page (not a password):\n'+token);
console.log('\nAdd this environment variable to Render:\nADMIN_SETUP_TOKEN_HASH='+createHash('sha256').update(token).digest('hex'));
console.log('\nThe hash cannot be used as the setup token. Setup closes after the first account is created. Remove the environment variable after successful setup.');
