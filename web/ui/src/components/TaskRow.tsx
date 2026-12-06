import { Checkbox } from '@heroui/react';
import type { Task } from '../lib/api';

export function TaskRow({ task, onToggle }: { task: Task; onToggle: (done: boolean) => void }) {
  return (
    <Checkbox isSelected={task.done} onChange={onToggle} className="w-full items-start py-2.5">
      <Checkbox.Content className="items-start gap-3">
        <Checkbox.Control className="mt-0.5 shrink-0">
          <Checkbox.Indicator />
        </Checkbox.Control>
        <span className={task.done ? 'text-muted line-through decoration-2' : ''}>{task.text}</span>
      </Checkbox.Content>
    </Checkbox>
  );
}
