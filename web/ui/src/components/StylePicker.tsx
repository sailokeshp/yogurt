import { Label, ListBox, Select } from '@heroui/react';
import { STYLE_OPTIONS, type Style } from '../lib/api';

export function StylePicker({
  label, value, onChange, isDisabled, className,
}: { label: string; value: Style; onChange: (s: Style) => void; isDisabled?: boolean; className?: string }) {
  return (
    <Select className={className} fullWidth isDisabled={isDisabled} value={value} onChange={(k) => k && onChange(k as Style)} aria-label={label}>
      <Label className="mb-1 block text-sm font-semibold">{label}</Label>
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {STYLE_OPTIONS.map((o) => (
            <ListBox.Item key={o.id} id={o.id} textValue={o.label}>
              <span className="font-semibold">{o.label}</span> <span className="text-muted">· {o.hint}</span>
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}
