import type { DailyPlanItemSummary, PlanFrequency } from '@/services/crm';
import {
  ArrowRightOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  EditOutlined,
  EllipsisOutlined,
  FlagFilled,
  UndoOutlined,
} from '@ant-design/icons';
import { history, Link } from '@umijs/max';
import { Button, Card, Tag, Typography } from 'antd';
import type { CSSProperties, PointerEvent } from 'react';
import { useEffect, useRef } from 'react';
import styles from './index.less';
import { planCarryoverLabel, planItemPath, priorityLabels } from './planItems';

const mobileLayout = '(max-width: 767px)';
const actionWidth = 84;
const swipeThreshold = 9;

type Gesture = {
  pointerId: number;
  startX: number;
  startY: number;
  distance: number;
  dragging: boolean;
};

export default function PlanListItem({
  period,
  item,
  search,
  priorityStyle,
  open,
  pending,
  onOpenChange,
  onToggleCompletion,
}: {
  period: PlanFrequency;
  item: DailyPlanItemSummary;
  search: string;
  priorityStyle?: { accent: string; fill: string };
  open: boolean;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onToggleCompletion: () => void;
}) {
  const actionTray = useRef<HTMLDivElement>(null);
  const actionToggle = useRef<HTMLButtonElement>(null);
  const gesture = useRef<Gesture>();
  const suppressClick = useRef(false);
  const actionCount =
    Number(Boolean(item.canComplete)) + Number(Boolean(item.canEdit));
  const reveal = actionCount * actionWidth;
  const actionsId = `plan-actions-${item.id}`;

  useEffect(() => {
    if (
      !open &&
      window.matchMedia(mobileLayout).matches &&
      actionTray.current?.contains(document.activeElement)
    ) {
      actionToggle.current?.focus({ preventScroll: true });
    }
  }, [open]);

  const start = (event: PointerEvent<HTMLElement>) => {
    if (!event.isPrimary) return;
    suppressClick.current = false;
    if (
      !reveal ||
      !window.matchMedia(mobileLayout).matches ||
      (event.pointerType !== 'touch' && event.pointerType !== 'pen') ||
      !(event.target instanceof Element) ||
      event.target.closest('button') ||
      !event.target.closest(`.${styles.itemSurface}`)
    )
      return;
    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      distance: 0,
      dragging: false,
    };
  };

  const move = (event: PointerEvent<HTMLElement>) => {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const x = event.clientX - active.startX;
    const y = event.clientY - active.startY;
    if (!active.dragging) {
      if (Math.max(Math.abs(x), Math.abs(y)) < swipeThreshold) return;
      if (Math.abs(y) >= Math.abs(x) || (!open && x > 0)) {
        gesture.current = undefined;
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.dragging = 'true';
      active.dragging = true;
      suppressClick.current = true;
    }
    const position = (open ? -reveal : 0) + x;
    const bounded = Math.max(-reveal, Math.min(0, position));
    const resistance = Math.max(-16, Math.min(16, (position - bounded) * 0.2));
    active.distance = x;
    event.currentTarget.style.setProperty(
      '--daily-drag-x',
      `${bounded + resistance}px`,
    );
  };

  const finish = (event: PointerEvent<HTMLElement>, cancelled = false) => {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    gesture.current = undefined;
    if (!active.dragging) return;
    if (!cancelled) {
      const threshold = Math.max(28, Math.min(58, reveal * 0.32));
      if (active.distance < -threshold) onOpenChange(true);
      else if (active.distance > threshold) onOpenChange(false);
    }
    delete event.currentTarget.dataset.dragging;
    event.currentTarget.style.removeProperty('--daily-drag-x');
  };

  const completionLabel = item.completed ? '标为未完成' : '标为完成';
  const customerName = item.customerName?.trim();
  const priorityLabel = item.priority && priorityLabels[item.priority];
  const assignerLabel = item.assigneeUserId
    ? `指派人：${item.assignerName || '—'}`
    : undefined;
  const carryoverLabel = planCarryoverLabel(period, item);
  const rowLabel = [
    item.name,
    priorityLabel,
    assignerLabel,
    carryoverLabel,
    item.completed && '已完成',
  ]
    .filter(Boolean)
    .join('，');

  return (
    <article
      className={styles.item}
      data-open={open}
      data-swipeable={Boolean(reveal)}
      style={
        {
          '--daily-item-accent': priorityStyle?.accent,
          '--daily-item-fill': priorityStyle?.fill,
          '--daily-swipe-width': `${reveal}px`,
        } as CSSProperties
      }
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={(event) => finish(event, true)}
      onLostPointerCapture={(event) => {
        if (event.target === event.currentTarget) finish(event, true);
      }}
      onClickCapture={(event) => {
        if (suppressClick.current && event.detail > 0) {
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          onOpenChange(false);
          actionToggle.current?.focus({ preventScroll: true });
        }
      }}
    >
      <div className={styles.itemSurface}>
        <Card
          size="small"
          variant="borderless"
          className={styles.itemCard}
          styles={{ body: { padding: 0 } }}
        >
          <div className={styles.itemRow}>
            <Link
              to={planItemPath(period, item.id, search)}
              className={styles.itemLink}
              aria-label={rowLabel}
              aria-describedby={`plan-meta-${item.id}`}
              onClick={(event) => {
                if (
                  open &&
                  event.detail > 0 &&
                  window.matchMedia(mobileLayout).matches
                ) {
                  event.preventDefault();
                  onOpenChange(false);
                }
              }}
            >
              <div className={styles.itemText}>
                <div className={styles.itemHeading}>
                  <span className={styles.itemTitle}>
                    {priorityStyle && (
                      <span className={styles.priorityFlag} aria-hidden="true">
                        <FlagFilled />
                      </span>
                    )}
                    <Typography.Text
                      className={styles.itemName}
                      strong
                      delete={item.completed}
                    >
                      {item.name}
                    </Typography.Text>
                  </span>
                  {assignerLabel && (
                    <Tag color="processing" className={styles.assignerTag}>
                      {assignerLabel}
                    </Tag>
                  )}
                  {carryoverLabel && (
                    <Tag className={styles.carryoverTag}>{carryoverLabel}</Tag>
                  )}
                  {item.completed && (
                    <Tag
                      color="success"
                      className={styles.completionTag}
                      icon={<CheckCircleOutlined aria-hidden="true" />}
                    >
                      已完成
                    </Tag>
                  )}
                </div>
                <div className={styles.itemMeta} id={`plan-meta-${item.id}`}>
                  <span className={styles.metaField}>
                    <span className={styles.metaLabel}>归属人 </span>
                    <strong className={styles.metaValue}>
                      {item.ownerName || '—'}
                    </strong>
                  </span>
                  <span className={styles.metaField}>
                    <span className={styles.metaLabel}>客户 </span>
                    <strong className={styles.metaValue} title={customerName}>
                      {customerName || '—'}
                    </strong>
                  </span>
                  <span className={styles.metaField}>
                    <span className={styles.metaLabel}>协助人 </span>
                    <strong className={styles.metaValue}>
                      {item.collaboratorName || '—'}
                    </strong>
                  </span>
                </div>
              </div>
              <ArrowRightOutlined
                aria-hidden="true"
                className={styles.chevron}
              />
            </Link>
            {actionCount > 0 && (
              <Button
                className={styles.revealButton}
                ref={actionToggle}
                type="text"
                icon={<EllipsisOutlined aria-hidden="true" />}
                aria-label={`${item.name}的操作`}
                aria-expanded={open}
                aria-controls={actionsId}
                onClick={() => onOpenChange(!open)}
              />
            )}
          </div>
        </Card>
      </div>
      {actionCount > 0 && (
        <div ref={actionTray} id={actionsId} className={styles.itemActions}>
          {item.canComplete && (
            <Button
              type="text"
              className={styles.completeAction}
              icon={
                item.completed ? (
                  <UndoOutlined aria-hidden="true" />
                ) : (
                  <CheckOutlined aria-hidden="true" />
                )
              }
              loading={pending}
              onClick={onToggleCompletion}
            >
              {completionLabel}
            </Button>
          )}
          {item.canEdit && (
            <Button
              type="text"
              className={styles.editAction}
              icon={<EditOutlined aria-hidden="true" />}
              onClick={() =>
                history.push(planItemPath(period, item.id, search))
              }
            >
              编辑
            </Button>
          )}
        </div>
      )}
    </article>
  );
}
