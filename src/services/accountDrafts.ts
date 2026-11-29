import { Modal } from 'antd';

const editedForms = new Set<HTMLFormElement>();

function editableForm(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return null;
  const form = target.closest('form');
  if (!form || form.closest('.ant-pro-table-search')) return null;
  const submit = form.querySelector('button[type="submit"]');
  if (
    submit &&
    /^(查询|搜索)$/.test(submit.textContent?.replace(/\s/g, '') || '')
  )
    return null;
  return form;
}

export function watchAccountDrafts() {
  let focusedForm: HTMLFormElement | null = null;
  const focus = (event: FocusEvent) => {
    focusedForm = editableForm(event.target) || focusedForm;
  };
  const input = (event: Event) => {
    const form = editableForm(event.target);
    if (form) editedForms.add(form);
  };
  const click = (event: MouseEvent) => {
    if (!(event.target instanceof HTMLElement)) return;
    if (
      event.target.closest('.ant-select-item-option, .ant-picker-cell-inner') &&
      focusedForm?.isConnected
    ) {
      editedForms.add(focusedForm);
    }
    const button = event.target.closest('button');
    const form = editableForm(button);
    if (
      form &&
      button?.type !== 'submit' &&
      /添加|移除|删除/.test(button?.textContent || '')
    ) {
      editedForms.add(form);
    }
  };
  document.addEventListener('focusin', focus, true);
  document.addEventListener('input', input, true);
  document.addEventListener('change', input, true);
  document.addEventListener('click', click, true);
  return () => {
    document.removeEventListener('focusin', focus, true);
    document.removeEventListener('input', input, true);
    document.removeEventListener('change', input, true);
    document.removeEventListener('click', click, true);
    editedForms.clear();
  };
}

export function clearAccountDraft(formId: string) {
  const form = document.getElementById(formId);
  if (form instanceof HTMLFormElement) editedForms.delete(form);
}

export function confirmAccountDeparture(action: string) {
  for (const form of editedForms) {
    if (!form.isConnected) editedForms.delete(form);
  }
  const hasVisibleEdit = [...editedForms].some(
    (form) => form.getClientRects().length > 0,
  );
  if (!hasVisibleEdit) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    Modal.confirm({
      title: '有未保存的编辑',
      content: '离开当前账号后，未保存的内容会丢失。',
      okText: action,
      cancelText: '继续编辑',
      onOk: () => {
        resolve(true);
      },
      onCancel: () => {
        resolve(false);
      },
    });
  });
}
