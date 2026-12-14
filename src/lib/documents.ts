import { type Slide, normalize } from "./data";

/** Church documents (scripts/build-documents.py): IPB Constitution and Westminster Standards. */
export type DocSection = { ref: string; group: string; title: string; text: string };
export type Doc = { id: string; title: string; short: string; sections: DocSection[] };
export type DocRef = { docId: string; ref: string };

let promise: Promise<Doc[]> | null = null;

export function loadDocuments(): Promise<Doc[]> {
  promise ??= fetch("/data/documents.json")
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => []);
  return promise;
}

export function findSection(docs: Doc[], r: DocRef) {
  const doc = docs.find((d) => d.id === r.docId);
  const section = doc?.sections.find((s) => s.ref === r.ref);
  return doc && section ? { doc, section } : null;
}

export function docRefTitle(docs: Doc[], r: DocRef): string {
  const doc = docs.find((d) => d.id === r.docId);
  return doc ? `${doc.short} ${r.ref}` : r.ref;
}

const MAX = 420;

/** Splits text into slide-sized pieces: by paragraph, then by sentence. */
function chunks(text: string): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let current = "";
    for (const sentence of para.match(/[^.;:!?]+[.;:!?]*\s*/g) ?? [para]) {
      if (current && (current + sentence).length > MAX) {
        out.push(current.trim());
        current = "";
      }
      current += sentence;
    }
    if (current.trim()) {
      const last = out[out.length - 1];
      // Short paragraphs (lettered items) share a slide.
      if (last && (last + "\n" + current).length <= MAX && current.length < 160) out[out.length - 1] = `${last}\n${current.trim()}`;
      else out.push(current.trim());
    }
  }
  return out;
}

export function docSlides(doc: Doc, section: DocSection): Slide[] {
  const parts: string[] = [];
  if (section.title) {
    // Catechism: the question, then the answer.
    const qa = `${section.title}\n\n${section.text}`;
    if (qa.length <= MAX) parts.push(qa);
    else parts.push(section.title, ...chunks(section.text));
  } else {
    parts.push(...chunks(section.text));
  }
  const caption = `${doc.short} ${section.ref}`;
  return parts.map((text, i) => ({
    text,
    caption,
    label: parts.length > 1 ? `${i + 1}/${parts.length}` : section.ref,
    note: parts.length > 1 ? `${i + 1}/${parts.length}` : undefined,
  }));
}

// "ci", "ci/ipb", "constituicao" -> ci-ipb; "bc", "breve catecismo" -> bc; ...
const DOC_ALIASES: [RegExp, string][] = [
  [/^(ci(\/ipb)?|constituicao( da ipb)?)$/, "ci-ipb"],
  [/^(cd(\/ipb)?|codigo de disciplina)$/, "cd-ipb"],
  [/^(pl(\/ipb)?|principios de liturgia)$/, "pl-ipb"],
  [/^(cfw|cf|confissao( de fe)?( de westminster)?)$/, "cfw"],
  [/^(bc|cbw|breve catecismo( de westminster)?)$/, "bc"],
  [/^(cm|cmw|catecismo maior( de westminster)?)$/, "cm"],
];

/**
 * Parses "CI/IPB Art. 14", "CI art 14", "CFW 1.1", "BC 1", "BC P. 1", "Catecismo Maior 5".
 * With `fallback` a bare "Art. 14" or "14" refers to that document.
 */
export function parseDocRef(docs: Doc[], input: string, fallback?: string): DocRef | null {
  const q = normalize(input).replace(/\s+/g, " ").trim();
  const m = q.match(/^(.*?)[\s,]*(?:art(?:igo)?\.?\s*|p(?:ergunta)?\.?\s*)?(\d+(?:\.\d+)?)[ºo°]?$/);
  if (!m) return null;
  const name = m[1].replace(/[,.:]+$/, "").trim();
  const docId = name ? DOC_ALIASES.find(([re]) => re.test(name))?.[1] : fallback;
  const doc = docs.find((d) => d.id === docId);
  if (!doc) return null;
  const num = m[2];
  const ref = doc.id === "cfw" ? num : doc.id === "bc" || doc.id === "cm" ? `P. ${num}` : `Art. ${num}`;
  return doc.sections.some((s) => s.ref === ref) ? { docId: doc.id, ref } : null;
}

export type DocHit = DocRef & { section: DocSection; doc: Doc };

export function searchDocuments(docs: Doc[], input: string, limit = 60): DocHit[] {
  const terms = normalize(input).split(/\s+/).filter((t) => t.length > 1);
  if (!terms.length) return [];
  const hits: DocHit[] = [];
  for (const doc of docs)
    for (const section of doc.sections) {
      if (hits.length >= limit) return hits;
      const n = normalize(`${section.title} ${section.text}`);
      if (terms.every((t) => n.includes(t))) hits.push({ docId: doc.id, ref: section.ref, section, doc });
    }
  return hits;
}
