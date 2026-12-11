type PdfLibrary = typeof import('reading-pdfjs');
declare const __READING_PDF_ASSETS__: string;
const resources = new URL(import.meta.env.BASE_URL + __READING_PDF_ASSETS__, document.baseURI).href;
let library: Promise<PdfLibrary> | undefined;

export function loadReadingPdfLibrary(): Promise<PdfLibrary> {
  if (!library) {
    const url = resources + 'legacy/build/pdf.min.mjs';
    library = import(/* @vite-ignore */ url).then((pdf: PdfLibrary) => {
      pdf.GlobalWorkerOptions.workerSrc = resources + 'legacy/build/pdf.worker.min.mjs';
      return pdf;
    }).catch(error => { library = undefined; throw error; });
  }
  return library;
}

export function openReadingPdf(pdf: PdfLibrary, data: ArrayBuffer) {
  return pdf.getDocument({
    data,
    cMapUrl: resources + 'cmaps/', cMapPacked: true,
    wasmUrl: resources + 'wasm/', standardFontDataUrl: resources + 'standard_fonts/', iccUrl: resources + 'iccs/',
  });
}
