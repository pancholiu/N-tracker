import { FormDialog } from "./FormDialog";

interface ConfirmDeleteDialogProps {
  /** What is being deleted, e.g. "ABC" or "Dec 1 lot". */
  name: string;
  /** What the database will delete along with it, e.g. ["2 lots"]. */
  alsoDeletes?: string[];
  pending: boolean;
  error: Error | null;
  onConfirm: () => void;
  onClose: () => void;
}

/** Asked before every delete, since deletes are permanent. */
export function ConfirmDeleteDialog({
  name,
  alsoDeletes = [],
  onConfirm,
  ...dialog
}: ConfirmDeleteDialogProps) {
  return (
    <FormDialog
      title={`Delete ${name}?`}
      submitLabel="Delete"
      danger
      onSubmit={onConfirm}
      {...dialog}
    >
      {alsoDeletes.length > 0 && (
        <>
          <p>This will also delete:</p>
          <ul>
            {alsoDeletes.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </>
      )}
      <p className="muted">This can’t be undone.</p>
    </FormDialog>
  );
}
