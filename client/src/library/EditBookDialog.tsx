import { updateBookSchema, validate, type Book, type UpdateBookInput } from '@pdfbook/shared';
import { useState } from 'react';
import { Dialog } from '../components/Dialog';
import { Form } from '../components/Form';

interface EditBookDialogProps {
  book: Book;
  onSave: (input: UpdateBookInput) => Promise<void>;
  onClose: () => void;
}

export function EditBookDialog({ book, onSave, onClose }: EditBookDialogProps) {
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(input: UpdateBookInput) {
    setIsSaving(true);
    try {
      await onSave(input);
      onClose();
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog title="Editar libro" isBusy={isSaving} onClose={onClose}>
      <Form
        submitLabel="Guardar"
        fields={[
          {
            name: 'title',
            label: 'Título',
            type: 'text',
            autoComplete: 'off',
            defaultValue: book.title,
          },
          {
            name: 'author',
            label: 'Autor (opcional)',
            type: 'text',
            autoComplete: 'off',
            defaultValue: book.author ?? '',
          },
        ]}
        validate={(input) => validate(updateBookSchema, input)}
        onSubmit={handleSubmit}
        actions={
          <button className="button" type="button" disabled={isSaving} onClick={onClose}>
            Cancelar
          </button>
        }
      />
    </Dialog>
  );
}
