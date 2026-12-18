import type { Block } from '@/services/aiTypes';
import { CheckOutlined } from '@ant-design/icons';

type Steps = Extract<Block, { type: 'steps' }>;
const labels: Record<Steps['state'], string> = {
  waiting: '待继续',
  editing: '待补充',
  review: '待核对',
  done: '已完成',
  cancelled: '已取消',
};
export function TaskProgress({ block }: { block: Steps }) {
  const { items, completed, state } = block;
  if (
    !Array.isArray(items) ||
    !Number.isInteger(completed) ||
    completed < 0 ||
    completed > items.length
  )
    return <p>{block.fallback}</p>;
  return (
    <section className="aui-task-progress" aria-label="办理进度">
      <div>
        <strong>办理进度</strong>
        <span>
          已完成 {completed} / {items.length}
        </span>
      </div>
      <ol>
        {items.map((title, i) => {
          const done = i < completed;
          const current = i === completed && state !== 'cancelled';
          return (
            <li
              key={i}
              className={done ? 'is-done' : current ? 'is-current' : ''}
              aria-current={current ? 'step' : undefined}
            >
              <span aria-hidden="true">{done ? <CheckOutlined /> : i + 1}</span>
              <span>{title}</span>
              <small>
                {done
                  ? labels.done
                  : current
                  ? labels[state] || '待处理'
                  : state === 'cancelled'
                  ? labels.cancelled
                  : '待办理'}
              </small>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
