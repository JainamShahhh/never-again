// Incident memory: postmortem pages in Confluence (label "never-again-postmortem").
// Falls back to the bundled demo corpus when no pages exist yet.
import demo from './demo-data.js';
import { listPostmortemPages } from './confluence.js';

export async function loadPostmortems() {
  try {
    const pages = await listPostmortemPages();
    if (pages.length) return pages;
  } catch (e) {
    console.warn(`Confluence read failed, using bundled demo corpus: ${e.message}`);
  }
  return demo;
}
