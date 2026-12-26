import ApprovalCc from '@/components/ApprovalCc';
import type { Field, Input as FieldValue } from '@/services/aiTypes';
import { Button, Input, Radio, Select, Switch } from 'antd';
export function Control({
  f,
  value,
  change,
  disabled,
}: {
  f: Field;
  value: FieldValue | undefined;
  change: (v: FieldValue) => void;
  disabled: boolean;
}) {
  const common = { 'aria-label': f.label, disabled: disabled || f.readOnly };
  if (f.key === 'ccUserIds' && f.kind === 'text') {
    return <ApprovalCc disabled={common.disabled}
      value={typeof value==='string' && value ? value.split(',').map(Number) : []}
      onChange={ids=>change(ids.join(','))} />;
  }
  if (f.kind === 'select') {
    if (f.appearance === 'segmented')
      return (
        <Radio.Group
          {...common}
          className="aui-segment"
          optionType="button"
          options={f.options}
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      );
    if (f.appearance === 'rows' || f.appearance === 'chips') {
      if (f.multiple) {
        const selected = Array.isArray(value) ? value : [];
        const allSelected = selected.length === f.options.length;
        return (
          <div className="ai-multi-select">
            <div className="ai-selection-count">
              <span>
                已选 {selected.length} / {f.options.length}
              </span>
              <Button
                type="link"
                size="small"
                disabled={common.disabled}
                onClick={() =>
                  change(allSelected ? [] : f.options.map((o) => o.value))
                }
              >
                {allSelected ? '取消全选' : '全选'}
              </Button>
            </div>
            {selected.length > 20 && ['ids', 'targets'].includes(f.key) && (
              <div className="aui-batch-note">
                已选择 {selected.length} 条，将分{' '}
                {Math.ceil(selected.length / 20)} 批办理，每批需单独确认。
              </div>
            )}
            <div
              className="ai-checkbox-options"
              role="group"
              aria-label={f.label}
            >
              {f.options.map((option) => (
                <label className="ai-checkbox-row" key={option.value}>
                  <input
                    type="checkbox"
                    checked={selected.includes(option.value)}
                    disabled={common.disabled}
                    onChange={(event) =>
                      change(
                        event.target.checked
                          ? [...selected, option.value]
                          : selected.filter((v) => v !== option.value),
                      )
                    }
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </div>
        );
      }
      return (
        <Radio.Group
          {...common}
          className={
            f.options.length > 3 &&
            f.options.every((o) => !o.description && o.label.length <= 6)
              ? 'aui-options'
              : undefined
          }
          value={value}
          onChange={(e) => change(e.target.value)}
        >
          {f.options.map((o) => (
            <Radio key={o.value} value={o.value}>
              {o.label}
              {o.description && <small>{o.description}</small>}
            </Radio>
          ))}
        </Radio.Group>
      );
    }
    return (
      <Select
        {...common}
        mode={f.multiple ? 'multiple' : undefined}
        value={value ?? undefined}
        options={f.options}
        onChange={change}
        placeholder="请选择"
      />
    );
  }
  if (f.kind === 'boolean' && f.appearance === 'checkbox')
    return (
      <label className="ai-checkbox-row aui-check">
        <input
          {...common}
          type="checkbox"
          checked={value === true}
          onChange={(e) => change(e.target.checked)}
        />
        <span>{f.label}</span>
      </label>
    );
  if (f.kind === 'boolean')
    return <Switch {...common} checked={value === true} onChange={change} />;
  if (f.kind === 'textarea')
    return (
      <Input.TextArea
        {...common}
        value={String(value ?? '')}
        maxLength={f.maxLength}
        onChange={(e) => change(e.target.value)}
      />
    );
  return (
    <Input
      {...common}
      type={
        f.kind === 'number'
          ? 'number'
          : f.kind === 'datetime'
          ? 'datetime-local'
          : f.kind === 'date'
          ? 'date'
          : f.kind === 'tel'
          ? 'tel'
          : 'text'
      }
      value={String(value ?? '')}
      onChange={(e) =>
        change(
          f.kind === 'number' && e.target.value !== ''
            ? Number(e.target.value)
            : e.target.value,
        )
      }
    />
  );
}
