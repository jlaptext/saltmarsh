// Server-only campaign content. book.js is private (gitignored); scripts copy book.stub.js into place when it is missing.
import * as BOOK from './book.js';
export const CONTENT = BOOK;
export const contentLoaded = () => !!BOOK.BOOK_LOADED;
