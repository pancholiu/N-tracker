import { type ReactNode, useEffect, useId, useRef } from "react";

interface FormDialogProps {
  title: string;
  submitLabel: string;
  danger?: boolean;
  pending: boolean;
  error: Error | null;
  onSubmit: (fields: FormData) => void;
  onClose: () => void;
  children: ReactNode;
}

/** Modal with a form, its error, and Cancel / submit buttons. Open for as long as it is
 * rendered. The native <dialog> traps focus and closes on Esc. */
export function FormDialog(props: FormDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    // StrictMode runs effects twice in development.
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="dialog" aria-labelledby={titleId} onClose={props.onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          props.onSubmit(new FormData(event.currentTarget));
        }}
      >
        <h2 id={titleId}>{props.title}</h2>
        {props.children}
        {props.error && (
          <p role="alert" className="error">
            {props.error.message}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button className={props.danger ? "danger" : "primary"} disabled={props.pending}>
            {props.submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
