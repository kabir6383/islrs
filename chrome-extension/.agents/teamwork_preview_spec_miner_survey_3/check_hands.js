const fs = require('fs');
const path = require('path');
const handsPath = path.resolve(__dirname, '../../libs/hands.js');
const content = fs.readFileSync(handsPath, 'utf8');

const regex = /createElement\(['"]script['"]\)/g;
let match;
while ((match = regex.exec(content)) !== null) {
  console.log('--- createElement(script) match at index', match.index);
  console.log(content.slice(Math.max(0, match.index - 100), Math.min(content.length, match.index + 350)));
}
