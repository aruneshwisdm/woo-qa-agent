import type { ElementSignature } from '../core/types.js';

export function computeSignature(element: {
  tagName: string;
  role?: string;
  name?: string;
  textContent?: string;
  ariaLabel?: string;
  testId?: string;
  classList?: string[];
  boundingBox?: { x: number; y: number; width: number; height: number };
  parentRole?: string;
}): ElementSignature {
  return {
    tag: element.tagName.toLowerCase(),
    role: element.role ?? undefined,
    name: element.name ?? undefined,
    text: element.textContent?.slice(0, 100) ?? undefined,
    ariaLabel: element.ariaLabel ?? undefined,
    testId: element.testId ?? undefined,
    classes: element.classList?.filter(isSemanticClass) ?? undefined,
    positionHash: element.boundingBox
      ? computePositionHash(element.boundingBox)
      : undefined,
    parentContext: element.parentRole ?? undefined,
  };
}

export function matchSignatures(a: ElementSignature, b: ElementSignature): number {
  let score = 0;

  if (a.role && b.role && a.role === b.role) score += 0.3;
  if (a.name && b.name && a.name === b.name) score += 0.25;
  if (a.text && b.text && fuzzyMatch(a.text, b.text)) score += 0.2;
  if (a.tag === b.tag) score += 0.1;
  if (a.parentContext && b.parentContext && a.parentContext === b.parentContext) score += 0.1;
  if (a.positionHash && b.positionHash && a.positionHash === b.positionHash) score += 0.05;

  return score;
}

function isSemanticClass(cls: string): boolean {
  const noise = /^(wp-block-|wp-element-|is-|has-|alignwide|alignfull|entry-|post-|page-|hentry)/;
  return !noise.test(cls);
}

function computePositionHash(box: { x: number; y: number; width: number; height: number }): string {
  const xBucket = Math.floor(box.x / 100);
  const yBucket = Math.floor(box.y / 100);
  return `${xBucket}:${yBucket}`;
}

function fuzzyMatch(a: string, b: string): boolean {
  const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const na = normalize(a);
  const nb = normalize(b);
  return na === nb || na.includes(nb) || nb.includes(na);
}
