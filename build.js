const fs = require('fs');
const path = require('path');

const filesToCopy = {
  'index.html': 'index.html',
  'style.css': 'style.css',
  'script.js': 'script.js',
  'logo.jpg': 'logo.jpg',
  'logo_transparent.png': 'logo_transparent.png',
  'version.json': 'version.json',
  'app-ads.txt': 'app-ads.txt'
};
const destDir = path.join(__dirname, 'www');

// Create www folder if it doesn't exist
if (!fs.existsSync(destDir)) {
  fs.mkdirSync(destDir);
}

// Copy each file
Object.keys(filesToCopy).forEach(srcFile => {
  const destFile = filesToCopy[srcFile];
  const src = path.join(__dirname, srcFile);
  const dest = path.join(destDir, destFile);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
    console.log(`Copied ${srcFile} to www/${destFile}`);
  } else {
    console.warn(`Warning: ${srcFile} not found.`);
  }
});
console.log('Build completed! Static assets are isolated in www/.');
