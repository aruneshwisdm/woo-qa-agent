interface A11yNode {
  role: string;
  name?: string;
  value?: string;
  description?: string;
  level?: number;
  children?: A11yNode[];
}

export function parseA11yTree(snapshot: A11yNode, maxDepth = 6): string {
  const lines: string[] = [];
  renderNode(snapshot, 0, maxDepth, lines);
  return lines.join('\n');
}

function renderNode(
  node: A11yNode,
  depth: number,
  maxDepth: number,
  lines: string[],
): void {
  if (depth > maxDepth) return;
  if (shouldSkip(node)) return;

  const indent = '  '.repeat(depth);
  const role = node.role;
  const name = node.name ? ` "${node.name}"` : '';
  const level = node.level ? ` level=${node.level}` : '';
  const value = node.value ? ` value="${node.value}"` : '';

  lines.push(`${indent}[${role}${level}]${name}${value}`);

  if (node.children) {
    for (const child of node.children) {
      renderNode(child, depth + 1, maxDepth, lines);
    }
  }
}

function shouldSkip(node: A11yNode): boolean {
  if (node.role === 'none' || node.role === 'presentation') return true;
  if (node.role === 'generic' && !node.name && !node.children?.length) return true;
  return false;
}
