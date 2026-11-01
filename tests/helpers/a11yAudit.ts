/**
 * Finds interactive elements a screen reader can't name: buttons, links, switches, radios,
 * checkboxes and tabs without a label or text, and text fields without a label.
 */
type JsonNode = {
  type: string;
  props: Record<string, unknown>;
  children: (JsonNode | string)[] | null;
};

const INTERACTIVE = new Set([
  'button',
  'link',
  'switch',
  'radio',
  'checkbox',
  'tab',
  'menuitem',
  'imagebutton',
  'togglebutton',
]);

function textOf(node: JsonNode | string): string {
  if (typeof node === 'string') return node;
  return (node.children ?? []).map(textOf).join('');
}

function roleOf(node: JsonNode): string | undefined {
  return (node.props.role ?? node.props.accessibilityRole) as string | undefined;
}

function labelOf(node: JsonNode): string {
  return String(node.props['aria-label'] ?? node.props.accessibilityLabel ?? '').trim();
}

export function unlabelledControls(tree: unknown): string[] {
  const problems: string[] = [];
  const visit = (n: unknown) => {
    if (Array.isArray(n)) return n.forEach(visit);
    if (!n || typeof n !== 'object') return;
    const node = n as JsonNode;
    const role = roleOf(node);
    const pressable =
      typeof node.props.onClick === 'function' || typeof node.props.onPress === 'function';
    if (node.type === 'TextInput') {
      if (!labelOf(node))
        problems.push(
          `TextInput testID=${String(node.props.testID ?? '?')} placeholder="${String(node.props.placeholder ?? '')}"`,
        );
    } else if ((role && INTERACTIVE.has(role)) || (pressable && node.props.accessible)) {
      if (!labelOf(node) && !textOf(node).trim()) {
        problems.push(
          `${node.type} role=${role ?? 'none'} testID=${String(node.props.testID ?? '?')}`,
        );
      }
    } else if (pressable && !role && node.props.accessible !== false) {
      problems.push(
        `pressable without role: ${node.type} testID=${String(node.props.testID ?? '?')} text="${textOf(node).slice(0, 30)}"`,
      );
    }
    (node.children ?? []).forEach(visit);
  };
  visit(tree);
  return problems;
}
