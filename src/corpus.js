// Incident memory source. For now: the bundled demo corpus.
// Next step: read Confluence postmortem pages (label "never-again-postmortem") and cache them.
import demo from './demo-data.js';

export async function loadPostmortems() {
  return demo;
}
