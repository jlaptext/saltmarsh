// Copies book.stub.js to book.js if the private content file is missing, so builds never fail.
import { existsSync, copyFileSync } from 'node:fs';
const dir = new URL('.', import.meta.url);
if (!existsSync(new URL('book.js', dir))) { copyFileSync(new URL('book.stub.js', dir), new URL('book.js', dir)); console.log('content: book.js missing — using the stub (no book content).'); }
