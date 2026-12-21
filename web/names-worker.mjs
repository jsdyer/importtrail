import { createReader } from './names.mjs';

const reader=createReader(result=>self.postMessage(result));
self.onmessage=event=>reader.lookup(event.data);
