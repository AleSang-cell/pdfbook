import { createHash } from 'node:crypto';
import { MAX_PDF_SIZE, type Book } from '@pdfbook/shared';
import { beforeEach, expect, test, vi } from 'vitest';
import { prepareUpload } from '../src/library/prepare-upload';

const analyzePdf = vi.hoisted(() => vi.fn());
// PDF.js necesita un navegador.
vi.mock('../src/pdf/analyze-pdf', () => ({ analyzePdf }));

const content = '%PDF-1.7 prueba';
const analysis = { title: 'Rayuela' };
const signal = new AbortController().signal;

function pdfFile({ name = 'libro.pdf', type = 'application/pdf' } = {}) {
  return new File([content], name, { type });
}

beforeEach(() => {
  analyzePdf.mockReset().mockResolvedValue(analysis);
});

test('analiza un archivo que no está en la biblioteca', async () => {
  const file = pdfFile({ type: '' });

  await expect(prepareUpload(file, { fetchBooks: async () => [], signal })).resolves.toBe(analysis);
  expect(analyzePdf).toHaveBeenCalledWith(expect.any(ArrayBuffer), 'libro.pdf', signal);
});

test('rechaza un archivo demasiado grande sin leerlo', async () => {
  const file = pdfFile();
  Object.defineProperty(file, 'size', { value: MAX_PDF_SIZE + 1 });
  const read = vi.spyOn(file, 'arrayBuffer');
  const fetchBooks = vi.fn();

  await expect(prepareUpload(file, { fetchBooks, signal })).rejects.toThrow('máximo de 100 MB');
  expect(read).not.toHaveBeenCalled();
  expect(fetchBooks).not.toHaveBeenCalled();
});

test('rechaza un archivo que no es PDF', async () => {
  const file = pdfFile({ name: 'foto.png', type: 'image/png' });

  await expect(prepareUpload(file, { fetchBooks: vi.fn(), signal })).rejects.toThrow('no es un PDF');
});

test('avisa que el archivo ya está en la biblioteca sin analizarlo', async () => {
  const fileHash = createHash('sha256').update(content).digest('hex');
  const fetchBooks = async () => [{ title: 'Bestiario', fileHash } as Book];

  await expect(prepareUpload(pdfFile(), { fetchBooks, signal })).rejects.toThrow('«Bestiario»');
  expect(analyzePdf).not.toHaveBeenCalled();
});
