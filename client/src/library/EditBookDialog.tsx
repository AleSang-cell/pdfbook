import { updateBookSchema, validate, type Book, type UpdateBookInput } from '@pdfbook/shared';
import { useState } from 'react';
import { saveTags } from '../api/tags';
import { Dialog } from '../components/Dialog';
import { Form } from '../components/Form';
import { getTagNames, toTagDraft } from './tag-draft';
import { TagField } from './TagField';

interface EditBookDialogProps {
  book: Book;
  onSave: (input: UpdateBookInput) => Promise<void>;
  onClose: () => void;
}

export function EditBookDialog({ book, onSave, onClose }: EditBookDialogProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [initialTags] = useState(() => toTagDraft(book.tags));
  const [tagDraft, setTagDraft] = useState(initialTags);

  async function handleSubmit(input: UpdateBookInput) {
    setIsSaving(true);
    try {
      const names = getTagNames(tagDraft);
      const hasSameTags = names.join('\n') === initialTags.names.join('\n');
      await onSave(hasSameTags ? input : { ...input, tagIds: await saveTags(names) });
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
      >
        <TagField draft={tagDraft} isDisabled={isSaving} onChange={setTagDraft} />
      </Form>
    </Dialog>
  );
}
