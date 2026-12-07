type Props = {
  open: boolean;
  description: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function SaveConfirmDialog({ open, description, busy, onConfirm, onCancel }: Props) {
  if (!open) {
    return null;
  }

  return (
    <div className="bp-kt-confirmation-block" role="dialog" aria-labelledby="bp-kt-save-confirm-title">
      <h2 id="bp-kt-save-confirm-title" className="bp-kt-confirmation-title">
        Подтвердите действие
      </h2>
      <p className="bp-kt-confirmation-description">{description}</p>
      <button type="button" className="bp-kt-confirmation-button-confirm" onClick={onConfirm} disabled={busy}>
        Подтвердить
      </button>
      <button type="button" className="bp-kt-confirmation-button-cancel" onClick={onCancel} disabled={busy}>
        Отмена
      </button>
    </div>
  );
}
