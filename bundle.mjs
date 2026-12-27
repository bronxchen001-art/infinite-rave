// Build the portable HTML using only Node.js built-ins.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = dirname(fileURLToPath(import.meta.url));
const read = (name, format='utf8') => readFileSync(join(root, name), format);
const css = read('style.css').replace('fonts/Unbounded.ttf',
  'data:font/ttf;base64,' + read('fonts/Unbounded.ttf','base64'));
const out = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>'+css+'</style>')
  .replace(/<script src="([\w.-]+)"><\/script>/g, (_, file) =>
    '<script>\n'+read(file)+'\n</script>')
  .replace('</body>', () => '<!--\n'+read('fonts/OFL.txt')+'\n-->\n</body>');
writeFileSync(join(root, 'INFINITE RAVE.html'), out);
