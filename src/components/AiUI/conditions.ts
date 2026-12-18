import type { Block, Condition, Message, Values } from '@/services/aiTypes';
export function leaves(blocks: Block[]) {
  return blocks.flatMap((b) => (b.type === 'group' ? b.children : [b]));
}
export function visible(
  rule: Condition | undefined,
  values: Record<string, Values>,
) {
  if (!rule) return true;
  const actual = values[rule.formId]?.[rule.field],
    empty = actual == null || String(actual).trim() === '';
  switch (rule.operator) {
    case 'eq':
      return actual === rule.value;
    case 'ne':
      return actual !== rule.value;
    case 'in':
      return Array.isArray(rule.value) && rule.value.includes(String(actual));
    case 'empty':
      return empty;
    case 'notEmpty':
      return !empty;
    default:
      return false;
  }
}
export function compatible(msg: Message, registry: object) {
  const all = [
    ...msg.blocks,
    ...msg.blocks.flatMap((b) => (b.type === 'group' ? b.children : [])),
  ];
  return (
    msg.schemaVersion === 1 &&
    all.every(
      (b) =>
        Object.hasOwn(registry, b.type) &&
        (!b.visibleWhen ||
          ['eq', 'ne', 'in', 'empty', 'notEmpty'].includes(
            b.visibleWhen.operator,
          )) &&
        (b.type !== 'form' ||
          b.fields.every((f) =>
            [
              'text',
              'textarea',
              'tel',
              'number',
              'date',
              'datetime',
              'boolean',
              'select',
            ].includes(f.kind),
          )) &&
        (b.type !== 'records' ||
          !b.appearance ||
          ['table', 'list', 'compact', 'editable', 'card'].includes(
            b.appearance,
          )),
    ) &&
    msg.actions.every(
      (a) =>
        ['navigate', 'command', 'compose', 'local'].includes(a.kind) &&
        (a.kind !== 'local' || ['toggle', 'copy'].includes(a.operation)),
    )
  );
}
